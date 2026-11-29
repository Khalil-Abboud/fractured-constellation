'use strict';

function duelRoster(){
 const saved=readCampaign()?.data||readStoredCheckpoint();
 if(!saved?.party?.length)return null;
 const items=Object.fromEntries(Object.entries(REMEDIES).map(([id,item])=>[id,saved[item.field]??saved.inventory?.[id]??0]));
 return {party:saved.party.map(({name,level,equipment})=>({name,level,equipment})),items};
}

function duelTeam(roster){
 if(!Array.isArray(roster?.party)||!roster.party.length||roster.party.length>4)return null;
 const party=[];
 for(const hero of roster.party){
  if(!Object.hasOwn(HERO_AR,hero?.name)||party.some(h=>h.name===hero.name)||!Number.isInteger(hero.level)||hero.level<1||hero.level>99)return null;
  const equipment=Object.fromEntries(['weapon','armor','helmet','boots','gloves']
   .filter(slot=>Object.hasOwn(GEAR,hero.equipment?.[slot])).map(slot=>[slot,hero.equipment[slot]]));
  const stats=heroStats({name:hero.name,level:hero.level,equipment});
  party.push({name:hero.name,level:hero.level,equipment,stats,hp:stats.hp,ap:stats.ap});
 }
 const items=Object.fromEntries(Object.keys(REMEDIES).map(id=>[id,Number.isSafeInteger(roster.items?.[id])?Math.max(0,roster.items[id]):0]));
 return {party,items};
}

function duelActions(hero,team){
 const skills=Object.entries(SKILLS).filter(([,s])=>s.hero===hero.name&&s.level<=hero.level&&s.cost<=hero.ap).map(([id])=>id);
 return ['attack','guard',...(hero.name==='Astro'?['focus']:[]),...skills,
  ...Object.keys(REMEDIES).filter(id=>team.items[id]>0).map(id=>'item:'+id)];
}

function duelTurnOrder(teams,random=Math.random){
 const order=teams.flatMap((team,side)=>team.party.flatMap((h,index)=>h.hp>0?[{side,index,speed:h.stats.speed}]:[]))
  .sort((a,b)=>b.speed-a.speed);
 for(let start=0;start<order.length;){
  let end=start+1;
  while(end<order.length&&order[end].speed===order[start].speed)end++;
  for(let i=end-1;i>start;i--){
   const j=start+Math.floor(random()*(i-start+1));
   [order[i],order[j]]=[order[j],order[i]];
  }
  start=end;
 }
 return order;
}

function resolveDuelRound(teams,orders,round,random=Math.random){
 const events=[];
 for(const team of teams)for(const hero of team.party)hero.guard=false;
 for(const {side,index} of duelTurnOrder(teams,random)){
  const team=teams[side],rival=teams[1-side],hero=team.party[index];
  const living=rival.party.filter(h=>h.hp>0);
  if(!hero.hp||!living.length)continue;
  const event={side,index,action:'attack',hits:[]};
  const record=(teamSide,hero,amount)=>event.hits.push({side:teamSide,index:teams[teamSide].party.indexOf(hero),hp:hero.hp,ap:hero.ap,amount});
  if(hero.poison?.turns>0){
   const damage=Math.min(hero.hp,hero.poison.damage);
   hero.hp-=damage;hero.poison.turns--;
   record(side,hero,-damage);
   events.push({...event,action:'poisonTick',hits:event.hits.splice(0)});
   if(!hero.hp)continue;
  }
  const plan=orders[side]?.[index];
  let action=duelActions(hero,team).includes(plan?.action)?plan.action:'attack';
  if(hero.seal>=round&&SKILLS[action])action='attack';
  event.action=action;
  const skill=SKILLS[action],itemId=action.startsWith('item:')?action.slice(5):null,item=REMEDIES[itemId];
  const target=rival.party[plan?.target]?.hp>0?rival.party[plan.target]:living[0];
  const targets=skill?.all?living:[target];
  if(skill)hero.ap-=skill.cost;
  if(action==='guard'||action==='focus'){
   hero.guard=true;
   if(action==='focus')hero.ap=Math.min(hero.stats.ap,hero.ap+8+Math.floor(hero.stats.magic*.10));
  }else if(item){
   team.items[itemId]--;
   const eligible=team.party.filter(h=>item.resource==='hp'||h.hp>0);
   for(const ally of item.all?eligible:[eligible.includes(team.party[plan?.target])?team.party[plan.target]:hero]){
    const before=ally[item.resource];
    ally[item.resource]=Math.min(ally.stats[item.resource],before+item.heal);
    record(side,ally,item.resource==='hp'?ally.hp-before:0);
   }
  }else if(skill?.kind==='shield')team.ward=round+1;
  else if(skill?.kind==='analyze')event.analysis={index:rival.party.indexOf(target),success:random()<.90};
  else if(skill?.kind==='steal'){
   const purse=Object.keys(REMEDIES).find(id=>rival.items[id]>0);
   if(purse&&random()<.75){rival.items[purse]--;team.items[purse]++;event.stolen=purse}
  }else if(skill?.kind==='heal'){
   const ally=team.party.filter(h=>h.hp>0).sort((a,b)=>a.hp/a.stats.hp-b.hp/b.stats.hp)[0],before=ally.hp;
   ally.hp=Math.min(ally.stats.hp,ally.hp+Math.floor(hero.stats.magic*1.5));
   record(side,ally,ally.hp-before);
  }else if(skill?.kind==='seal'){
   for(const victim of targets)victim.seal=round+2;
  }else if(skill?.kind==='sabotage')target.sabotage=round+1;
  else{
   const power=(skill?.kind==='magic'?hero.stats.magic:hero.stats.attack)*(hero.weaken>=round?.75:1)*(skill?.power||1);
   let removed=0;
   for(const victim of targets){
    const defense=victim.stats.defense*(victim.sabotage>=round?.70:1)*(1-(skill?.pierce||0));
    const critical=random()<CRIT_CHANCE;
    const hit=Math.max(1,Math.floor((power-defense)*(.5+random()*.5)*(critical?CRIT_MULTIPLIER:1)));
    const damage=Math.min(victim.hp,Math.max(1,Math.floor(hit*(rival.ward>=round?.75:1)*(victim.guard?.5:1))));
    victim.hp-=damage;removed+=damage;
    if(victim.hp&&skill?.poison)victim.poison={turns:skill.poison,damage:Math.max(1,Math.floor(hero.stats.attack*.18))};
    if(victim.hp&&skill?.weaken)victim.weaken=round+2;
    record(1-side,victim,-damage);
   }
   if(skill?.drain){
    const before=hero.hp;
    hero.hp=Math.min(hero.stats.hp,hero.hp+Math.floor(removed*skill.drain));
    record(side,hero,hero.hp-before);
   }
  }
  event.ap=hero.ap;events.push(event);
 }
 return events;
}
let duelRoom=null;
let duelPeerLibrary;

function duelElement(tag,text='',className=''){
 const node=document.createElement(tag);
 node.textContent=text;node.className=className;
 return node;
}
function duelButton(text,click){
 const button=duelElement('button',text,'small-button');
 button.type='button';button.onclick=click;
 return button;
}
function duelActionName(id){
 const basic={attack:['Attack','هجوم'],guard:['Guard','دفاع'],focus:['Focus','تركيز'],poisonTick:['Poison','سم']};
 if(basic[id])return tr(...basic[id]);
 const action=SKILLS[id]||REMEDIES[id.slice(5)];
 return action?tr(action.en,action.ar):id;
}

function renderDuel(){
 const room=duelRoom;
 if(!room)return;
 const {dialog,teams,side}=room;
 dialog.replaceChildren();
 const header=duelElement('header');
 header.append(duelElement('h2',tr('Challenge a friend','تحدي صديق')),duelButton(tr('Back','رجوع'),closeDuel));
 const status=duelElement('p',room.status,'duel-status');
 status.setAttribute('role','status');
 dialog.append(header,status);
 if(!teams){
  const code=duelElement('input');
  code.value=room.code||'';
  code.placeholder=tr('Room code','رمز الغرفة');
  code.setAttribute('aria-label',code.placeholder);
  code.autocomplete='off';code.dir='ltr';code.maxLength=12;
  const controls=duelElement('div','','duel-controls');
  const create=duelButton(tr('Create room','إنشاء غرفة'),()=>connectDuel());
  const join=duelButton(tr('Join room','انضمام'),()=>connectDuel(code.value.trim().toLowerCase()));
  create.disabled=join.disabled=room.connecting||!room.roster;
  controls.append(create,code,join);
  if(room.host&&room.connecting)controls.append(duelButton(tr('Copy code','نسخ الرمز'),async()=>{
   try{await navigator.clipboard.writeText(room.code)}catch(_){code.focus();code.select()}
  }));
  dialog.append(controls);
  return;
 }
 const grid=duelElement('div','','duel-teams');
 for(const teamSide of [side,1-side]){
  const own=teamSide===side,team=teams[teamSide];
  const column=duelElement('section');
  column.append(duelElement('h3',own?tr('Your team','فريقك'):tr('Friend’s team','فريق صديقك')));
  team.party.forEach((hero,index)=>{
   const card=duelElement('article','','duel-card');
   if(hero.hp<=0)card.classList.add('duel-fallen');
   const portrait=duelElement('img');
   portrait.src='assets/portraits/'+hero.name.toLowerCase()+'-stats.png';portrait.alt='';
   const displayName=speakerLabel(hero.name);
   const known=own||room.revealed.has(index)||!hero.hp;
   const vitals=duelElement('span',known?'HP '+hero.hp+'/'+hero.stats.hp+' · AP '+hero.ap+'/'+hero.stats.ap:'HP ?');
   card.append(portrait,duelElement('strong',displayName+' · '+tr('Lv ','مستوى ')+hero.level),vitals,
    duelElement('span',Object.values(hero.equipment).map(id=>tr(GEAR[id].en,GEAR[id].ar)).join(' · '),'duel-gear'));
   if(own&&hero.hp>0&&!room.locked&&!room.ended){
    const action=duelElement('select'),target=duelElement('select');
    action.setAttribute('aria-label',tr('Action for ','أمر ')+displayName);
    target.setAttribute('aria-label',tr('Target for ','هدف ')+displayName);
    for(const id of duelActions(hero,team)){
     const suffix=SKILLS[id]?' · '+SKILLS[id].cost+' AP':id.startsWith('item:')?' ×'+team.items[id.slice(5)]:'';
     const option=duelElement('option',duelActionName(id)+suffix);option.value=id;action.append(option);
    }
    const fillTargets=()=>{
     target.replaceChildren();
     const allies=action.value.startsWith('item:');
     (allies?team:teams[1-side]).party.forEach((candidate,i)=>{
      if(!allies&&candidate.hp<=0)return;
      const option=duelElement('option',speakerLabel(candidate.name));option.value=i;target.append(option);
     });
     target.disabled=['guard','focus','shield','starMend'].includes(action.value)||!!SKILLS[action.value]?.all||!!REMEDIES[action.value.slice(5)]?.all;
    };
    action.onchange=fillTargets;fillTargets();
    card.append(action,target);
    room.inputs[index]={action,target};
   }
   const current=room.event?.hits.find(hit=>hit.side===teamSide&&hit.index===index&&hit.amount!==0);
   if(current)card.append(duelElement('b',(current.amount>0?'+':'')+current.amount,current.amount>0?'duel-heal':'duel-hit'));
   column.append(card);
  });
  grid.append(column);
 }
 dialog.append(grid);
 if(room.outcome!==undefined){
  const result=duelElement('section','','duel-result');
  const draw=room.outcome===null;
  const victor=room.outcome===0?tr('Room host','مضيف الغرفة'):tr('Guest','الضيف');
  result.append(duelElement('h3',draw?tr('Draw','تعادل'):tr('Winner: ','الفائز: ')+victor));
  if(!draw)result.append(duelElement('blockquote',tr('“I set the tempo of this battle.”','«أنا من فرض إيقاع هذه المعركة.»')));
  const actions=duelElement('div','','duel-controls');
  const again=duelButton(tr('Play again','جولة أخرى'),()=>{
   if(!room.connection?.open||room.votes[side])return;
   room.votes[side]=true;
   room.status=tr('Waiting for your friend to accept a rematch…','بانتظار موافقة صديقك على إعادة التحدي…');
   renderDuel();
   if(room.host)tryDuelRematch(room);
   else room.connection.send({type:'rematch',match:room.match});
  });
  again.disabled=!!room.votes[side]||!room.connection?.open;
  actions.append(again,duelButton(tr('Main menu','القائمة الرئيسية'),closeDuel));
  result.append(actions);dialog.append(result);
 }
 if(!room.locked&&!room.ended)dialog.append(duelButton(tr('Lock in orders','تأكيد أوامر الجولة'),()=>{
  const orders=teams[side].party.map((h,i)=>{
   const input=room.inputs[i];
   return h.hp>0&&input?{action:input.action.value,target:Number(input.target.value)}:null;
  });
  room.locked=true;room.status=tr('Waiting for your friend…','بانتظار صديقك…');renderDuel();
  if(room.host){room.orders[0]=orders;advanceDuel(room)}
  else room.connection.send({type:'orders',match:room.match,round:room.round,orders});
 }));
}

function closeDuel(){
 const room=duelRoom;
 if(!room)return;
 duelRoom=null;
 clearTimeout(room.timeout);
 room.peer?.destroy();
 room.dialog.remove();
 if(state.mode==='duel'){state.mode='title';stopMusic()}
 $('challenge-friend').focus();
}
function duelError(room){
 if(duelRoom!==room)return;
 clearTimeout(room.timeout);
 const peer=room.peer;
 room.peer=null;room.connection=null;room.connecting=false;
 peer?.destroy();
 if(room.ended){room.status=tr('Your friend left the room.','غادر صديقك الغرفة.');renderDuel();return}
 room.ended=!!room.teams;
 room.status=tr('Room connection lost. Check the code or try again.','تعذّر اتصال الغرفة. تحقق من الرمز أو حاول مجددًا.');
 if(state.mode==='duel')stopMusic();
 renderDuel();
}
function peerClient(){
 if(globalThis.Peer)return Promise.resolve(globalThis.Peer);
 if(!duelPeerLibrary)duelPeerLibrary=new Promise((resolve,reject)=>{
  const script=duelElement('script');
  script.src='https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
  script.onload=()=>globalThis.Peer?resolve(globalThis.Peer):reject(Error('PeerJS unavailable'));
  script.onerror=()=>{script.remove();reject(Error('PeerJS unavailable'))};
  document.head.append(script);
 }).catch(error=>{duelPeerLibrary=null;throw error});
 return duelPeerLibrary;
}
async function connectDuel(code){
 const room=duelRoom;
 if(!room||room.connecting||!room.roster)return;
 if(code!==undefined&&!/^[a-f0-9]{12}$/.test(code)){
  room.status=tr('Enter the 12-character room code.','أدخل رمز الغرفة المكوّن من 12 خانة.');renderDuel();return;
 }
 void unlockAudio();
 room.connecting=true;room.host=code===undefined;
 room.code=code||Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>n.toString(16).padStart(2,'0')).join('');
 room.status=tr('Opening connection…','جارٍ فتح الاتصال…');renderDuel();
 const attempt={};room.attempt=attempt;
 room.timeout=setTimeout(()=>duelError(room),25000);
 try{
  const Peer=await peerClient();
  if(duelRoom!==room||!room.connecting||room.attempt!==attempt)return;
  const peer=room.host?new Peer('fractured-duel-'+room.code):new Peer();
  room.peer=peer;
  peer.on('error',()=>{if(room.peer===peer)duelError(room)});
  peer.on('open',()=>{
   if(duelRoom!==room||room.peer!==peer)return;
   if(room.host){
    clearTimeout(room.timeout);
    room.status=tr('Share the room code with your friend.','شارك رمز الغرفة مع صديقك.');renderDuel();
   }else attachDuel(room,peer.connect('fractured-duel-'+room.code,{reliable:true}));
  });
  peer.on('connection',conn=>{
   if(duelRoom!==room||room.peer!==peer||!room.host||room.connection){conn.close();return}
   attachDuel(room,conn);
  });
 }catch(_){if(room.attempt===attempt)duelError(room)}
}
function attachDuel(room,conn){
 room.connection=conn;
 clearTimeout(room.timeout);
 room.timeout=setTimeout(()=>duelError(room),25000);
 conn.on('close',()=>{if(room.connection===conn)duelError(room)});
 conn.on('error',()=>{if(room.connection===conn)duelError(room)});
 conn.on('open',()=>{
  if(duelRoom===room&&room.connection===conn&&!room.host)conn.send({type:'roster',data:room.roster});
 });
 conn.on('data',msg=>{
  if(duelRoom!==room||room.connection!==conn||!msg)return;
  if(room.host&&msg.type==='roster'&&!room.teams){
   const local=duelTeam(room.roster),remote=duelTeam(msg.data);
   if(!local||!remote){duelError(room);return}
   const teams=[local,remote];
   conn.send({type:'start',teams});
   startDuel(room,teams,0);
  }else if(!room.host&&msg.type==='start'&&!room.teams&&Array.isArray(msg.teams)&&msg.teams.length===2){
   startDuel(room,msg.teams,1);
  }else if(room.host&&msg.type==='rematch'&&room.teams&&msg.match===room.match){
   room.votes[1]=true;
   tryDuelRematch(room);
  }else if(!room.host&&msg.type==='rematch-start'&&room.ended&&room.votes[1]&&msg.match===room.match+1){
   startDuel(room,copy(room.initialTeams),1,msg.match);
  }else if(room.host&&msg.type==='orders'&&room.teams&&!room.ended&&msg.match===room.match&&Array.isArray(msg.orders)){
   const expected=room.round+(room.playing?1:0);
   if(msg.round!==expected)return;
   if(room.playing)room.nextOrders??=msg.orders;
   else if(!room.orders[1]){room.orders[1]=msg.orders;advanceDuel(room)}
  }else if(!room.host&&msg.type==='result'&&room.locked&&msg.match===room.match&&msg.round===room.round&&!room.playing&&Array.isArray(msg.events)){
   void playDuelRound(room,msg);
  }
 });
}
function tryDuelRematch(room){
 if(!room.ended||room.outcome===undefined||!room.connection?.open||!room.votes.every(Boolean)||room.votes.length!==2)return;
 const match=room.match+1;
 room.connection.send({type:'rematch-start',match});
 startDuel(room,copy(room.initialTeams),0,match);
}
function startDuel(room,teams,side,match=1){
 clearTimeout(room.timeout);
 room.initialTeams??=copy(teams);
 Object.assign(room,{teams,side,match,round:1,orders:[],locked:false,playing:false,ended:false,
  outcome:undefined,event:null,nextOrders:undefined,votes:[false,false],revealed:new Set()});
 state.mode='duel';
 startMusic('battle');
 room.status=tr('Choose an order for each companion.','اختر أمرًا لكل رفيق.');
 renderDuel();
}
function advanceDuel(room){
 if(!room.orders[0]||!room.orders[1]||room.playing||room.ended)return;
 const teams=copy(room.teams);
 const result={type:'result',match:room.match,round:room.round,teams,events:resolveDuelRound(teams,room.orders,room.round)};
 room.connection.send(result);
 void playDuelRound(room,result);
}
async function playDuelRound(room,result){
 room.playing=true;
 for(const event of result.events){
  if(duelRoom!==room||room.ended)return;
  room.event=event;
  const hero=room.teams[event.side].party[event.index];
  if(event.ap!==undefined)hero.ap=event.ap;
  for(const hit of event.hits){
   const target=room.teams[hit.side].party[hit.index];
   target.hp=hit.hp;target.ap=hit.ap;
  }
  room.status=speakerLabel(hero.name)+' · '+duelActionName(event.action);
  if(event.analysis&&event.side===room.side){
   if(event.analysis.success)room.revealed.add(event.analysis.index);
   room.status+=event.analysis.success?tr(' · Health revealed',' · كُشفت الصحة'):tr(' · Failed',' · فشل');
  }
  if(event.stolen)room.status+=' · '+duelActionName('item:'+event.stolen);
  if(SKILLS[event.action])skillSound(SKILLS[event.action],event.action);
  if(event.hits.some(hit=>hit.amount<0))soundBattleContact(impactStyle(hero.name,event.action==='attack'?null:event.action),false);
  else if(event.hits.some(hit=>hit.amount>0))battleSfx('shield');
  renderDuel();
  await new Promise(resolve=>setTimeout(resolve,520));
 }
 if(duelRoom!==room||room.ended)return;
 room.teams=result.teams;room.event=null;room.round++;
 room.orders=[undefined,room.nextOrders];room.nextOrders=undefined;room.playing=false;
 const alive=room.teams.map(team=>team.party.some(h=>h.hp>0));
 room.ended=!alive.every(Boolean);room.locked=room.ended;
 room.status=room.ended?(alive[room.side]?tr('Victory','انتصار'):alive[1-room.side]?tr('Defeat','هزيمة'):tr('Draw','تعادل')):tr('Round ','الجولة ')+room.round;
 if(room.ended){
  room.outcome=alive[0]?0:alive[1]?1:null;
  stopMusic();
 }
 renderDuel();
 if(room.host&&room.ended)tryDuelRematch(room);
}
$('challenge-friend').addEventListener('click',()=>{
 if(duelRoom||state.mode!=='title')return;
 const roster=duelRoster(),dialog=duelElement('dialog','','duel-dialog');
 const status=roster?tr('Create a room or enter your friend’s code.','أنشئ غرفة أو أدخل رمز غرفة صديقك.'):tr('Save your party in the story to unlock friend battles.','احفظ فريقك في القصة لفتح تحدي الأصدقاء.');
 duelRoom={dialog,roster,status,inputs:[],revealed:new Set()};
 dialog.setAttribute('aria-label',tr('Challenge a friend','تحدي صديق'));
 dialog.onkeydown=event=>event.stopPropagation();
 dialog.oncancel=event=>{event.preventDefault();closeDuel()};
 $('game').append(dialog);renderDuel();dialog.showModal();
});
