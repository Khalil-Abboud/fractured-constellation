'use strict';

function duelRoster(){
 const saved=readCampaign()?.data||readStoredCheckpoint();
 const party=saved?.party?.length?saved.party:[{name:'Astro',level:1,equipment:{weapon:'oldStaff'}}];
 return {party:party.map(({name,level,equipment})=>({name,level,equipment}))};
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
 return {party};
}

function duelActions(hero){
 const skills=Object.entries(SKILLS).filter(([,s])=>s.hero===hero.name&&s.level<=hero.level&&s.cost<=hero.ap).map(([id])=>id);
 return ['attack','guard',...(hero.name==='Astro'?['focus']:[]),...skills];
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
  const record=(teamSide,hero,amount,critical=false)=>event.hits.push({side:teamSide,index:teams[teamSide].party.indexOf(hero),hp:hero.hp,ap:hero.ap,amount,critical});
  if(hero.poison?.turns>0){
   const damage=Math.min(hero.hp,hero.poison.damage);
   hero.hp-=damage;hero.poison.turns--;
   record(side,hero,-damage);
   events.push({...event,action:'poisonTick',hits:event.hits.splice(0)});
   if(!hero.hp)continue;
  }
  const plan=orders[side]?.[index];
  let action=duelActions(hero).includes(plan?.action)?plan.action:'attack';
  if(hero.seal>=round&&SKILLS[action])action='attack';
  event.action=action;
  const skill=SKILLS[action];
  const target=rival.party[plan?.target]?.hp>0?rival.party[plan.target]:living[0];
  const targets=skill?.all?living:[target];
  event.targets=targets.map(h=>rival.party.indexOf(h));
  if(skill)hero.ap-=skill.cost;
  if(action==='guard'||action==='focus'){
   hero.guard=true;
   if(action==='focus')hero.ap=Math.min(hero.stats.ap,hero.ap+8+Math.floor(hero.stats.magic*.10));
  }else if(skill?.kind==='shield')team.ward=event.ward=round+1;
  else if(skill?.kind==='analyze')event.analysis={index:rival.party.indexOf(target),success:random()<.90};
  else if(skill?.kind==='steal'){
   event.failed=true;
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
    const hit=Math.max(1,Math.floor((power*(critical?CRIT_MULTIPLIER:1)-defense)*(.5+random()*.5)));
    const damage=Math.min(victim.hp,Math.max(1,Math.floor(hit*(rival.ward>=round?.75:1)*(victim.guard?.5:1))));
    victim.hp-=damage;removed+=damage;
    if(victim.hp&&skill?.poison)victim.poison={turns:skill.poison,damage:Math.max(1,Math.floor(hero.stats.attack*.18))};
    if(victim.hp&&skill?.weaken)victim.weaken=round+2;
    record(1-side,victim,-damage,critical);
   }
   if(skill?.drain){
    const before=hero.hp;
    hero.hp=Math.min(hero.stats.hp,hero.hp+Math.floor(removed*skill.drain));
    record(side,hero,hero.hp-before);
   }
  }
  event.ap=hero.ap;event.guard=!!hero.guard;events.push(event);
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
 if(teams&&!room.ended)return;
 if(!dialog.open)dialog.showModal();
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
  if(room.host&&room.connecting){
   const invite=new URL(location.href);
   invite.hash='duel='+room.code;
   const link=duelElement('input');
   link.value=invite.href;link.readOnly=true;link.dir='ltr';
   link.setAttribute('aria-label',tr('Invitation link','رابط الدعوة'));
   const copyInvite=(field)=>async()=>{
    try{await navigator.clipboard.writeText(field.value);status.textContent=tr('Copied.','تم النسخ.')}
    catch(_){field.focus();field.select()}
   };
   controls.append(duelButton(tr('Copy code','نسخ الرمز'),copyInvite(code)),link,
    duelButton(tr('Copy invitation','نسخ رابط الدعوة'),copyInvite(link)));
  }
  dialog.append(controls);
  return;
 }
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
}

function closeDuel(){
 const room=duelRoom;
 if(!room)return;
 duelRoom=null;
 clearTimeout(room.timeout);
 room.peer?.destroy();
 room.dialog.remove();
 if(state.battle?.duel){
  stopMusic();
  abortCurrentFlow();
  Object.assign(state,room.previousState,{mode:'title'});
  ui.title.classList.remove('hidden');
  $('game').classList.remove('duel-battle');
  hideSkillTooltip();
  applyLanguage();
 }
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
 if(state.battle?.duel){stopMusic();state.battle.busy=true;renderCommands()}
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
  const peer=room.host?new Peer('fractured-duel-battle-'+room.code):new Peer();
  room.peer=peer;
  peer.on('error',()=>{if(room.peer===peer)duelError(room)});
  peer.on('open',()=>{
   if(duelRoom!==room||room.peer!==peer)return;
   if(room.host){
    clearTimeout(room.timeout);
    room.status=tr('Share the room code with your friend.','شارك رمز الغرفة مع صديقك.');renderDuel();
   }else attachDuel(room,peer.connect('fractured-duel-battle-'+room.code,{reliable:true}));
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
 enterDuelBattle(room);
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
  await playDuelAction(room,event);
 }
 if(duelRoom!==room||room.ended)return;
 room.teams=result.teams;room.round++;
 room.orders=[undefined,room.nextOrders];room.nextOrders=undefined;room.playing=false;
 const alive=room.teams.map(team=>team.party.some(h=>h.hp>0));
 room.ended=!alive.every(Boolean);room.locked=room.ended;
 if(room.ended){
  room.outcome=alive[0]?0:alive[1]?1:null;
  room.status=alive[room.side]?tr('Victory','انتصار'):alive[1-room.side]?tr('Defeat','هزيمة'):tr('Draw','تعادل');
  stopMusic();
  renderDuel();
  if(room.host)tryDuelRematch(room);
 }else beginDuelRound(room);
}

function openFriendDuel(code=''){
 if(duelRoom||state.mode!=='title')return;
 const roster=duelRoster(),dialog=duelElement('dialog','','duel-dialog');
 const status=code?tr('You were invited. Select Join to enter the room.','لقد تلقيت دعوة. اختر انضمام لدخول الغرفة.'):tr('Create a room or enter your friend’s code.','أنشئ غرفة أو أدخل رمز غرفة صديقك.');
 duelRoom={dialog,roster,code,status};
 dialog.setAttribute('aria-label',tr('Challenge a friend','تحدي صديق'));
 dialog.onkeydown=event=>event.stopPropagation();
 dialog.oncancel=event=>{
  event.preventDefault();
  if(state.battle?.duel&&!duelRoom.ended)dialog.close();
  else closeDuel();
 };
 $('game').append(dialog);renderDuel();
 void peerClient().catch(()=>{});
}
$('challenge-friend').addEventListener('click',()=>openFriendDuel());
function openDuelInvitation(){
 const code=/^#duel=([a-f0-9]{12})$/i.exec(location.hash)?.[1];
 if(!code)return;
 const invitation=new URL(location.href);
 invitation.hash='';
 try{history.replaceState(null,'',invitation.href)}catch(_){}
 openFriendDuel(code.toLowerCase());
}

function enterDuelBattle(room){
 room.previousState??={scene:state.scene,party:state.party,battleMenu:state.battleMenu,selected:state.selected,target:state.target};
 room.dialog.close();
 ui.title.classList.add('hidden');
 ui.end.classList.add('hidden');
 ui.map.classList.add('hidden');
 ui.battle.classList.remove('hidden');
 $('status-window').classList.add('party-status');
 $('game').classList.add('duel-battle');
 state.battle={duel:true,kind:'duel',scenario:'duel',round:1,actor:0,enemies:[],healthKnowledge:[],damageNumbers:[]};
 state.mode='battle';state.target=0;
 ui.objective.textContent=tr('Friend duel','تحدي صديق');
 beginDuelRound(room);
 startMusic('battle');
}
function updateDuelBattleTeams(room){
 const b=state.battle;
 state.party=room.teams[room.side].party;
 b.enemies=room.teams[1-room.side].party;
 for(const hero of b.enemies)Object.assign(hero,{ar:HERO_AR[hero.name],color:colors[hero.name],maxHP:hero.stats.hp});
 b.healthKnowledge=b.enemies.map((_,i)=>room.revealed.has(i));
 b.round=room.round;
 b.teamShield=room.teams[room.side].ward>=room.round;
 b.enemyWard=room.teams[1-room.side].ward>=room.round;
}
function beginDuelRound(room){
 updateDuelBattleTeams(room);
 const b=state.battle;
 for(const h of [...state.party,...b.enemies])h.guarding=false;
 room.plans=new Array(state.party.length).fill(null);
 b.busy=false;b.enemyActing=false;b.cinematicFocusUntil=0;b.keyboardTarget=null;
 selectDuelCommander(room);
}
function selectDuelCommander(room){
 const b=state.battle;
 const next=state.party.findIndex((h,i)=>h.hp>0&&!room.plans[i]);
 if(next>=0)b.actor=next;
 state.battleMenu=next<0?'duel-review':'main';
 state.selected=0;
 const round=tr('Round ','الجولة ')+room.round+' · ';
 setBattleMessage(round+(next<0?tr('Confirm your team’s orders or start planning again.','أكّد أوامر الفريق أو أعد اختيارها.'):
  speakerLabel(state.party[next].name)+' · '+tr('Choose an action.','اختر حركة.')));
 updateStats();
 renderCommands();
}
function submitDuelOrders(room){
 if(room.locked||!room.connection?.open)return;
 const b=state.battle;
 room.locked=true;b.busy=true;
 setBattleMessage(tr('Orders confirmed. Waiting for your friend…','تأكدت الأوامر. بانتظار صديقك…'));
 renderCommands();
 if(room.host){room.orders[0]=room.plans;advanceDuel(room)}
 else room.connection.send({type:'orders',match:room.match,round:room.round,orders:room.plans});
}
const duelNormalReturnToMenu=returnToCampaignMenu;
returnToCampaignMenu=function(){
 if(!state.battle?.duel||!duelRoom)return duelNormalReturnToMenu();
 if(duelRoom.ended)closeDuel();
 else if(!duelRoom.dialog.open)confirmDuelExit(duelRoom);
};
function confirmDuelExit(room){
 const dialog=room.dialog;
 dialog.replaceChildren(duelElement('h2',tr('Leave the duel?','هل تغادر التحدي؟')),
  duelElement('p',tr('Leaving ends this match for both players.','مغادرة الغرفة تنهي المباراة للطرفين.')));
 const actions=duelElement('div','','duel-controls');
 actions.append(duelButton(tr('Cancel','إلغاء'),()=>dialog.close()),duelButton(tr('Main menu','القائمة الرئيسية'),closeDuel));
 dialog.append(actions);dialog.showModal();
}
const duelNormalCommands=battleCommandList,duelNormalChoose=chooseCommand,duelNormalNavigate=navigateBattle;
battleCommandList=function(){
 if(!state.battle?.duel)return duelNormalCommands();
 if(state.battleMenu==='item')return [['← BACK','back','رجوع →']];
 if(state.battleMenu==='duel-review')return [
  ['CONFIRM ORDERS','duel-confirm','تأكيد الأوامر'],['REVISE ORDERS','duel-revise','تعديل الأوامر']
 ];
 return duelNormalCommands();
};
navigateBattle=function(key){
 if(state.battle?.duel&&state.battleMenu==='duel-review'){
  state.selected=1-state.selected;battleSfx('menu');renderCommands();return;
 }
 duelNormalNavigate(key);
};
chooseCommand=function(action){
 const b=state.battle,room=duelRoom;
 if(!b?.duel)return duelNormalChoose(action);
 if(!room||b.busy||room.locked||room.ended)return;
 if(b.keyboardTarget){setBattleMessage(b.keyboardTarget.message);b.keyboardTarget=null}
 if(action==='duel-confirm'){submitDuelOrders(room);return}
 if(action==='duel-revise'){beginDuelRound(room);return}
 if(action==='run'){confirmDuelExit(room);return}
 if(action==='magic'||action==='item'){
  state.battleMenu=action;state.selected=0;battleSfx('menu');
  if(action==='item')setBattleMessage(tr('The item bag is empty in this duel.','حقيبة الأغراض فارغة في هذا التحدي.'));
  renderCommands();return;
 }
 if(action==='back'){selectDuelCommander(room);return}
 const target=b.enemies[state.target]?.hp>0?state.target:b.enemies.findIndex(h=>h.hp>0);
 if(target<0)return;
 if(action==='auto'){
  room.plans=state.party.map((h,i)=>h.hp>0?(room.plans[i]||{action:'attack',target}):null);
 }else{
  const hero=activeHero(),command=action==='special'?'focus':action;
  if(!duelActions(hero).includes(command)){
   setBattleMessage(tr('This action is not available or needs more AP.','هذه الحركة غير متاحة أو تحتاج طاقة أكثر.'));return;
  }
  if(hero.seal>=room.round&&SKILLS[command]){
   setBattleMessage(tr('This companion’s skills are sealed.','مهارات هذا الرفيق مختومة.'));return;
  }
  if(command==='pilfer'){
   setBattleMessage(tr('There are no spoils to steal in this duel.','لا توجد غنائم للسرقة في هذا التحدي.'));return;
  }
  if(command==='analysis'&&room.revealed.has(target)){
   setBattleMessage(tr('This enemy’s health is already known.','صحة هذا العدو معروفة بالفعل.'));return;
  }
  room.plans[b.actor]={action:command,target};
 }
 battleSfx('menu');selectDuelCommander(room);
};

function duelAnimationDelay(ms){return new Promise(resolve=>setTimeout(resolve,ms))}
async function playDuelAction(room,event){
 const b=state.battle;
 const hero=room.teams[event.side].party[event.index],enemySide=event.side!==room.side;
 const actorSide=enemySide?'enemy':'hero',skill=SKILLS[event.action];
 const duration=skill?.duration||(skill?860:620);
 const time=combatClock();
 b.enemyActing=enemySide;
 if(enemySide)hero.attackPoseUntil=time+duration;
 else{b.actor=event.index;startHeroActionPose(event.index,duration)}
 const allies=event.hits.filter(hit=>hit.side===event.side&&hit.amount>0).map(hit=>hit.index);
 if(event.ward)allies.push(...room.teams[event.side].party.flatMap((h,i)=>h.hp>0?[i]:[]));
 if(skill||event.action==='poisonTick'){
  const poison=event.action==='poisonTick';
  b.skillFx={id:event.action,actor:event.index,start:time,duration,enemySide,ownTarget:poison,
   targets:poison?[event.index]:['heal','shield'].includes(skill.kind)?[]:event.targets,
   allies,failed:event.failed||event.analysis?.success===false};
  if(skill)skillSound(skill,event.action);
 }else if(event.action==='attack')battleSfx('attack');
 else battleSfx('shield');
 setBattleMessage(speakerLabel(hero.name)+' · '+duelActionName(event.action));
 renderCommands();updateStats();
 await duelAnimationDelay(duration*IMPACT_PHASE);
 if(duelRoom!==room||room.ended||state.battle!==b)return;
 if(event.ap!==undefined)hero.ap=event.ap;
 hero.guarding=event.guard;
 if(event.ward)b[enemySide?'enemyWard':'teamShield']=true;
 if(event.analysis&&!enemySide){
  if(event.analysis.success)room.revealed.add(event.analysis.index);
  b.healthKnowledge[event.analysis.index]=room.revealed.has(event.analysis.index);
  setBattleMessage(event.analysis.success?tr('Health revealed.','كُشفت الصحة.'):tr('Analysis failed.','فشل التحليل.'));
 }
 if(event.failed)setBattleMessage(tr('There are no items to steal in this duel.','لا توجد أغراض للسرقة في هذا التحدي.'));
 const enemyHits=[];
 const impactStart=combatClock();
 for(const hit of event.hits){
  const target=room.teams[hit.side].party[hit.index],side=hit.side===room.side?'hero':'enemy';
  target.hp=hit.hp;target.ap=hit.ap;
  if(hit.amount<0){
   if(side==='hero')triggerHeroDamageFeedback(hit.index,-hit.amount,hit.critical);
   else enemyHits.push({index:hit.index,amount:-hit.amount,critical:hit.critical});
  }else if(hit.amount>0)b.damageNumbers.push({side,index:hit.index,amount:hit.amount,healing:true,start:impactStart,duration:1000});
 }
 if(enemyHits.length)triggerEnemyDamageFeedback(enemyHits,{actor:-1,skill:event.action==='attack'?null:event.action});
 if(event.hits.some(hit=>hit.critical))criticalImpact();
 updateStats();
 await duelAnimationDelay(duration*(1-IMPACT_PHASE)+180);
 if(state.battle===b)b.enemyActing=false;
}
