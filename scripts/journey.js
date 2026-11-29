'use strict';
// Party journey, items, equipment, shops, and extended adventure systems.
// Journey extension: original raid remains a deliberately unwinnable tutorial.
// Each new dialogue line stores both languages together, with identical meaning.
const D=(speaker,text,ar)=>({speaker,text,ar});
const raidStatusHTML=$('status-window').innerHTML;
const old={reset,applyLanguage,blocked,update,updatePrompt,interact,drawBattle,startBattle,renderCommands,updateStats,chooseCommand,showRaymondEnding};
const baseStats={Shadow:{hp:104,ap:24,attack:22,defense:9,magic:12,speed:12},Astro:{hp:84,ap:36,attack:5.5,defense:5,magic:20,speed:8}};
const CRIT_CHANCE=.20,CRIT_MULTIPLIER=2,HERB_HEAL=50;
const nextEncounterDistance=()=>186+Math.random()*186;
function newHero(name){return{name,level:1,xp:0,hp:baseStats[name].hp,ap:baseStats[name].ap}}
function heroStats(h){const stats={...baseStats[h.name]},factor=1.1**(h.level-1);for(const key of Object.keys(stats))stats[key]=Math.floor(stats[key]*factor+1e-9);return stats}
function healParty(){state.party.forEach(h=>{const s=heroStats(h);h.hp=s.hp;h.ap=s.ap})}
function journeyObjective(){ui.objective.textContent=state.scene==='forest'?tr('MISTWOOD · FOLLOW THE NORTH ROAD','غابة الضباب · اتبع الطريق الشمالي'):tr('GREY PASS · BREAK THE CHECKPOINT','الممر الرمادي · تجاوز نقطة التفتيش')}
function returnToJourney(){state.mode='map';$('stats-button').classList.add('available');state.keys={};ui.dialogue.classList.add('hidden');ui.battle.classList.add('hidden');ui.map.classList.remove('hidden');state.encounterDistance=0;state.nextEncounter=nextEncounterDistance();state.trail=[];journeyObjective();updatePrompt()}
function showStats(){
 if(!['map','battle','end'].includes(state.mode)||(state.mode==='battle'&&(!state.battle?.kind||state.battle.busy)))return;
 state.statsReturn=state.mode;state.mode='stats';state.keys={};$('stats-title').textContent=tr('Party statistics','إحصائيات الرفاق');$('stats-close').textContent=tr('Close','إغلاق');
 const labels=[['level','Level','المستوى'],['xp','EXP / next level','الخبرة / المستوى التالي'],['hp','HP','الصحة'],['ap','AP','الطاقة'],['attack','Attack','الهجوم'],['defense','Defense','الدفاع'],['magic','Magic','السحر'],['speed','Speed','السرعة']];
 $('stats-content').innerHTML='<div class="team-wallet">'+tr('Party gold','ذهب الفريق')+': <strong>'+state.gold+'</strong> · '+tr('Healing herbs','أعشاب الشفاء')+': '+state.herbs+'</div><div class="stats-grid">'+state.party.map(h=>{const s=heroStats(h),values={...s,level:h.level,xp:h.xp+' / '+h.level*20,hp:h.hp+' / '+s.hp,ap:h.ap+' / '+s.ap};return '<section class="stats-sheet"><h3 dir="ltr">'+h.name+'</h3><dl>'+labels.map(([k,en,ar])=>'<dt>'+tr(en,ar)+'</dt><dd>'+values[k]+'</dd>').join('')+'</dl></section>'}).join('')+'</div><p class="stats-tip">'+tr('Every statistic grows by 10% per level. Fractions accumulate; displayed values round down. All equipment bonuses grow with levels. Critical chance: 20%; critical power: ×2. Speed orders each side separately.','تنمو جميع الخصائص 10% لكل مستوى. تتراكم الكسور ويُقرّب الرقم المعروض للأسفل. تنمو زيادات جميع التجهيزات مع المستوى. فرصة الضربة الحرجة: 20%، وقوتها: ×2. السرعة ترتب الأدوار داخل كل فريق.')+'</p>';
 $('stats-screen').classList.remove('hidden');
}
function closeStats(){$('stats-screen').classList.add('hidden');if(state.mode==='stats')state.mode=state.statsReturn;state.keys={}}
reset=function(){$('status-window').innerHTML=raidStatusHTML;state.journey=false;old.reset();state.session=(state.session||0)+1;state.party=[newHero('Astro')];state.herbs=2;state.gold=0;state.scoutMet=false;state.encounterDistance=0;state.nextEncounter=nextEncounterDistance();state.randomBattles=0;state.trail=[];state.chestOpened=false;state.bossCleared=false;state.target=0;state.statsReturn=null;$('status-window').classList.remove('party-status');document.querySelector('#battle-hero-banner .battle-portrait').classList.remove('shadow-portrait');$('stats-screen').classList.add('hidden');$('viewport').classList.remove('critical-shake');$('stats-button').classList.remove('available');$('enemy-targets')?.remove();$('command-window').classList.remove('spells-open')};
applyLanguage=function(){old.applyLanguage();$('stats-button').textContent=tr('Stats','إحصائيات');if(state.journey&&state.mode==='map')journeyObjective();if(state.battle?.kind)updateStats();if(state.journey&&state.mode==='end')setJourneyEndingCopy()};
function setJourneyEndingCopy(){$('end-title').textContent=tr('Beyond Grey Pass','خلف الممر الرمادي');$('end-copy').textContent=tr('Shadow and Astro have broken the checkpoint. A recovered map points to Blackglass Observatory. Atrox still carries the key—and Raymond is waiting. Your next adventure begins there.','تجاوز شادو وأسترو نقطة التفتيش. تشير الخريطة المستعادة إلى مرصد الزجاج الأسود. ما زال أتروكس يحمل المفتاح، ورايموند ينتظر. تبدأ المغامرة القادمة هناك.')}
startBattle=function(){$('status-window').innerHTML=raidStatusHTML;$('status-window').classList.remove('party-status');old.startBattle()};
const forestObstacles=[[50,28,64,83],[216,28,72,83],[380,146,76,87],[50,132,45,48],[232,204,58,46]];
const passObstacles=[[30,30,95,98],[202,30,88,55],[300,207,85,55],[44,139,52,48]];
let lastPartyLeader=null,lastPartyTrail=null,lastPartyScene=null;
function preparePartyFormation(){
 const leader=state.player;
 if(lastPartyLeader===leader && lastPartyScene===state.scene && lastPartyTrail===state.trail)return;
 if(lastPartyLeader!==leader || lastPartyScene!==state.scene)state.trail=[];
 lastPartyLeader=leader;lastPartyScene=state.scene;lastPartyTrail=state.trail;
 const placed=[leader];
 for(const actor of state.entities.filter(e=>e.follower && e.visible)){
  const prev=placed[placed.length-1];
  const open=(x,y)=>!blocked(x,y) && placed.every(p=>Math.hypot(x-p.x,y-p.y)>12);
  if(!open(actor.x,actor.y) || Math.hypot(prev.x-actor.x,prev.y-actor.y)>PARTY_SPACING*1.65){
   for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
    const x=prev.x+dx*PARTY_SPACING,y=prev.y+dy*PARTY_SPACING;
    if(open(x,y)&&!blocked((prev.x+x)/2,(prev.y+y)/2)){actor.x=x;actor.y=y;break;}
   }
  }
  placed.push(actor);
 }
}
// Sample the route by distance so turning, sprinting and frame rate do not
// change the spacing between companions. Seed it with the current formation.
const PARTY_SPACING=23;
function followPartyRoute(fromX,fromY) {
 const leader=state.player;
 const followers=state.party.map(h=>find(h.name)).filter(e=>e && e!==leader && e.follower && e.visible);
 if(!followers.length)return;
 const trail=state.trail;
 function append(x,y) {
  const last=trail[trail.length-1];
  const distance=last?Math.hypot(x-last.x,y-last.y):0;
  if(last && distance<.001)return;
  trail.push({x,y,s:(last?.s||0)+distance});
 }
 if(!trail.length){
  for(let i=followers.length-1;i>=0;i--)append(followers[i].x,followers[i].y);
  append(fromX,fromY);
 }
 append(leader.x,leader.y);
 const end=trail[trail.length-1].s, placed=[leader];
 const step=Math.hypot(leader.x-fromX,leader.y-fromY);
 let j=trail.length-1;
 for(let i=0;i<followers.length;i++){
  const at=end-PARTY_SPACING*(i+1);
  while(j>0 && trail[j-1].s>=at)j--;
  if(!j)continue;
  const a=trail[j-1],b=trail[j],t=(at-a.s)/(b.s-a.s);
  const actor=followers[i],dx=b.x-a.x,dy=b.y-a.y;
  let x=a.x+dx*t,y=a.y+dy*t;
  // A reversal doubles back over the same trail. Pass beside the leader
  // when there is floor space, and ease back into line after the crossing.
  const gap=Math.min(...placed.map(p=>Math.hypot(p.x-x,p.y-y)));
  if(gap<18){
   const normalX=-dy/(b.s-a.s),normalY=dx/(b.s-a.s);
   const offset=Math.sqrt(18*18-gap*gap);
   for(const side of [1,-1]){
    const xx=x+side*normalX*offset,yy=y+side*normalY*offset;
    if(!blocked(xx,yy)&&placed.every(p=>Math.hypot(xx-p.x,yy-p.y)>gap)){
     x=xx;y=yy;break;
    }
   }
  }
  const travel=Math.hypot(x-actor.x,y-actor.y);
  const pace=Math.min(1,step*1.8/Math.max(.001,travel));
  const nx=actor.x+(x-actor.x)*pace,ny=actor.y+(y-actor.y)*pace;
  if(!blocked(nx,ny))moveMapActor(actor,nx,ny);
  else {
   // Rejoin the recorded route when easing toward it cuts across a corner.
   const routeX=a.x+dx*t,routeY=a.y+dy*t;
   if(!blocked(routeX,routeY))moveMapActor(actor,routeX,routeY);
  }
  placed.push(actor);
 }
 if(j>1)trail.splice(0,j-1);
}
function tree(x,y){drawTreeSprite(x,y,48)}
function drawJourneyMap(){const pass=state.scene==='pass';groundMaterial(pass?'scree':'meadow',0,0,512,288,pass?'#526463':'#344f45');ctx.strokeStyle=materialPattern('dirt')||(pass?'#8a8876':'#767b62');ctx.lineWidth=38;ctx.lineJoin="round";ctx.lineCap="round";ctx.beginPath();const path=pass?[[35,240],[175,240],[175,142],[390,142],[390,54],[480,54]]:[[35,242],[172,242],[172,162],[340,162],[340,52],[480,52]];path.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();if(!pass){for(const [gx,gy] of [[30,56],[113,135],[223,201],[412,100],[363,222],[60,208],[267,64],[470,233]])paintProp('ferns',gx,gy,21,13);paintProp('log',253,272,43,22)}const obstacles=pass?passObstacles:forestObstacles;obstacles.forEach(([x,y,w,h])=>{if(pass){paintProp('boulders',x+w/2,y+h,w,h)}else for(let ty=y+27;ty<y+h;ty+=30)for(let tx=x+18;tx<x+w;tx+=26)tree(tx,ty)});if(pass){paintProp('checkpoint',470,110,58,90);if(state.chestOpened)paintProp('chest-open',253,198,24,26);else paintProp('chest',253,198,24,20)}else{paintProp('campfire',78,244,32,30+Math.sin(state.time/135));paintProp('arch',450,58,54,45)}state.entities.slice().sort((a,b)=>a.y-b.y).forEach(drawSprite);for(let i=0;i<3;i++)rect((i*190+state.time/80)%650-100,67+i*76,180,17,'#b1c8bd14');ctx.fillStyle='#e1dfb8';ctx.font='8px monospace';ctx.textAlign='left';ctx.fillText(pass?'GREY PASS':'MISTWOOD',13,15)}
blocked=function(x,y){if(!['forest','pass'].includes(state.scene))return old.blocked(x,y);if(x<12||x>500||y<25||y>272)return true;const obstacles=state.scene==='forest'?forestObstacles:passObstacles;return obstacles.some(b=>footHitsRect(x,y,...b))||actorsBlockFeet(x,y)};
function journeyNear(){if(!state.journey||state.mode!=='map')return null;const p=state.player,near=(x,y,r=30)=>Math.hypot(p.x-x,p.y-y)<r;if(state.scene==='forest'){if(near(80,225,39))return'camp';if(near(478,52,37))return'pass'}if(state.scene==='pass'){if(near(22,240,28))return'forest';if(!state.chestOpened&&near(253,190))return'chest'}return null}
updatePrompt=function(){old.updatePrompt();if(!state.journey)return;const npc=nearbyTalker(),near=journeyNear();if(npc){ui.prompt.textContent=npc.boss?tr('A  Confront Commander TMRH','A  واجه القائد تمره'):tr(`A  Talk to ${npc.name}`,'A  تحدث مع الكشاف')}else if(near){ui.prompt.classList.remove('hidden');ui.prompt.textContent={camp:tr('A  Rest at the fire','A  استرح عند النار'),pass:tr('A  Enter Grey Pass','A  ادخل الممر الرمادي'),forest:tr('A  Return to Mistwood','A  عُد إلى غابة الضباب'),chest:tr('A  Open chest','A  افتح الصندوق')}[near]}};
update=function(){const now=performance.now();state.frameScale=state.lastMovementAt==null?1:Math.min(3,Math.max(0,(now-state.lastMovementAt)/(1000/60)));state.lastMovementAt=now;const p=state.player,x=p?.x,y=p?.y;old.update();if(state.mode!=='map'||!state.journey||!p)return;const distance=Math.hypot(p.x-x,p.y-y);if(distance>.05){state.encounterDistance+=distance;followPartyRoute(x,y)}const near=journeyNear(),npc=nearbyTalker();if(distance>0&&!near&&!npc&&state.encounterDistance>=state.nextEncounter)startEncounter('random')};
interact=function(){if(state.mode==='map'&&state.journey){const npc=nearbyTalker();if(npc)faceConversation(npc,state.player);if(npc?.boss){confrontVarek();return}if(npc?.name==='Scout'){talkToScout();return}const near=journeyNear();if(!npc&&near){if(near==='pass')enterPass();if(near==='forest')returnToForest();if(near==='camp')restAtCamp();if(near==='chest')openTrailChest();return}}old.interact()};
async function returnToForest(){const token=state.session;state.mode='cutscene';await fadeScene('forest');if(token!==state.session)return;state.entities=[entity('Shadow',463,52,colors.Shadow,{dir:'left'}),entity('Astro',490,52,colors.Astro,{follower:true}),entity('Scout',133,212,'#879568',{talk:[D('Scout','The watchfire is still safe. Rest here before you face TMRH.','ما زالت نار الحراسة آمنة. استريحا هنا قبل مواجهة تمره.')]})];state.player=find('Shadow');returnToJourney()}
async function beginJourney(){const token=state.session;state.journey=true;state.burning=false;state.party=[state.party.find(h=>h.name==='Shadow')||newHero('Shadow'),state.party.find(h=>h.name==='Astro')||newHero('Astro')];healParty();await fadeScene('forest');if(token!==state.session)return;state.entities=[entity('Shadow',38,242,colors.Shadow,{dir:'right'}),entity('Astro',18,242,colors.Astro,{dir:'right',follower:true}),entity('Scout',133,212,'#879568',{talk:[D('Scout','I escaped the checkpoint. Commander TMRH has three soldiers and orders to detain anyone from Elaris.','هربت من نقطة التفتيش. لدى القائد تمره ثلاثة جنود وأوامر باعتقال كل قادم من إيلاريس.'),D('Scout','Rest at this fire whenever you need to. The stone arch to the northeast leads to Grey Pass.','استريحا عند هذه النار كلما احتجتما. القوس الحجري في الشمال الشرقي يؤدي إلى الممر الرمادي.')]})];state.player=find('Shadow');$('stats-button').classList.add('available');await say([D('Narrator','Beyond Elaris, the north road disappeared beneath a forest of pale mist. Shadow stopped beside an abandoned watchfire.','خلف إيلاريس، اختفى الطريق الشمالي تحت غابة من الضباب الباهت. توقف شادو قرب نار حراسة مهجورة.'),D('Shadow','Sit. Bind the wound.','اجلس. ضمّد الجرح.'),D('Astro','You carry bandages. That is unexpectedly reassuring for someone whose shadow ignores causality.','أنت تحمل ضمادات. هذا مطمئن بصورة غير متوقعة لشخص يتجاهل ظله قوانين السببية.'),D('Shadow','Save your breath for spells.','وفّر أنفاسك للتعاويذ.'),D('Astro','My name is Astro. I study celestial anomalies. Apparently I now qualify as a field researcher.','اسمي أسترو. أدرس الظواهر السماوية الشاذة. يبدو أنني أصبحت الآن مؤهلًا كباحث ميداني.'),D('Shadow','Shadow. Stay close.','شادو. ابقَ قريبًا.'),D('Narrator','Shadow joined Astro. The watchfire restored their strength; their supplies were carried in one shared pack. Creatures stirred in the mist.','انضم شادو إلى أسترو. أعادت نار الحراسة قوتهما، وحُمِلت مؤنهما في حقيبة مشتركة. تحركت مخلوقات داخل الضباب.'),D('Astro','If we encounter anything hostile, I can aim at it first, then choose a spell. In theory.','إذا واجهنا شيئًا عدائيًا، أستطيع تحديده أولًا ثم اختيار تعويذة. نظريًا.'),D('Shadow','In practice, too.','وعمليًا أيضًا.')]);if(token===state.session){startMusic('village');returnToJourney()}}
showRaymondEnding=function(){state.battle=null;return beginJourney()};
async function restAtCamp(){const token=state.session;state.mode='cutscene';healParty();battleSfx('shield');await say([D('Narrator','The watchfire warms the mist. The whole party recovers all HP and AP.','تدفئ نار الحراسة الضباب. يستعيد الفريق كامل الصحة والطاقة.'),D('Astro','A repeatable recovery point. Finally, a system I understand.','نقطة تعافٍ يمكن استخدامها مرارًا. أخيرًا، نظام أفهمه.')]);if(token===state.session)returnToJourney()}
async function enterPass(){const token=state.session;state.mode='cutscene';await fadeScene('pass');if(token!==state.session)return;state.entities=[entity('Shadow',35,240,colors.Shadow,{dir:'right'}),entity('Astro',15,240,colors.Astro,{follower:true}),entity('TMRH',411,82,'#a86c43',{boss:true,talk:true}),entity('Guard A',382,102,colors.Soldier),entity('Guard B',439,113,colors.Soldier),entity('Guard C',467,87,colors.Soldier)];state.player=find('Shadow');await say([D('Narrator','Grey Pass narrowed between weathered stones. The banner of the Brotherhood of Dawn hung over its only exit.','ضاق الممر الرمادي بين الحجارة المتآكلة. عُلّقت راية أخوية الفجر فوق مخرجه الوحيد.'),D('Astro','The tracks continue through that checkpoint. Four armed men. That is four more than my preferred number.','آثار الأقدام تمر عبر نقطة التفتيش تلك. أربعة رجال مسلحين. هذا يزيد بأربعة عن العدد الذي أفضّله.'),D('Shadow','We go through.','سنعبر.'),D('Astro','Naturally. Why allow arithmetic to discourage us?','بالطبع. لماذا نسمح للحساب بإحباطنا؟')]);if(token===state.session)returnToJourney()}
async function openTrailChest(){const token=state.session;state.mode='cutscene';state.chestOpened=true;state.herbs+=3;battleSfx('menu');await say([D('Narrator','An abandoned supply chest contains three healing herbs.','يحتوي صندوق مؤن مهجور على ثلاثة أعشاب شفاء.')]);if(token===state.session)returnToJourney()}
async function confrontVarek(){const token=state.session;state.mode='cutscene';ui.map.classList.add('hidden');await say([D('TMRH','Two travelers from the south. One with a scholar\'s coat, one who casts the wrong kind of shadow. Convenient.','مسافران من الجنوب. أحدهما يرتدي معطف باحث، والآخر يلقي ظلًا من النوع الخطأ. يا لها من مصادفة مفيدة.'),D('Astro','We would like to file a complaint about the Brotherhood of Dawn\'s archaeological methods.','نود تقديم شكوى بشأن أساليب أخوية الفجر الأثرية.'),D('TMRH','Commander Atrox sent the relic ahead. He left me to collect the witnesses.','أرسل القائد أتروكس الأثر إلى الأمام. وتركني هنا لأجمع الشهود.'),D('Shadow','Move.','ابتعد.'),D('TMRH','Raymond wants the marked man alive. The scholar is optional. Soldiers, surround them.','يريد رايموند الرجل الموسوم حيًا. أما الباحث فليس ضروريًا. أيها الجنود، حاصروهما.'),D('Astro','Marked man? Shadow, is there a footnote you forgot to mention?','الرجل الموسوم؟ شادو، هل هناك ملاحظة هامشية نسيت ذكرها؟'),D('Shadow','Behind me. Cast when I strike.','خلفي. ألقِ تعويذتك عندما أضرب.')]);if(token===state.session)startEncounter('boss')}
function makeEnemy(name,ar,hp,attack,defense,color,xp,speed=6,gold=2){return{name,ar,hp,maxHP:hp,attack,defense,color,xp,speed,gold}}
function startEncounter(kind){if(!state.journey)return;const enemies=kind==='boss'?[bossLoot(makeEnemy('Commander TMRH','القائد تمره',220,31,13,'#a86c43',60,9,0),16,24),...[1,2,3].map(i=>bossLoot(makeEnemy('Soldier '+i,'جندي '+i,68,21,9,colors.Soldier,18,6,0),3,5))]:regionalEnemies();state.battle={kind,enemies,actor:0,acted:[],round:1,busy:false,heroLunge:0,enemyShake:false,magic:false};state.target=0;state.battleMenu='main';state.selected=0;state.mode='battle';state.keys={};ui.map.classList.add('hidden');ui.dialogue.classList.add('hidden');ui.battle.classList.remove('hidden');$('status-window').classList.add('party-status');startMusic('battle');ui.objective.textContent=kind==='boss'?tr('BATTLE · TMRH AND THREE SOLDIERS','معركة · تمره وثلاثة جنود'):tr('BATTLE · '+REGION_NAMES[encounterRegion()][0],'معركة · '+REGION_NAMES[encounterRegion()][1]);setBattleMessage(kind==='boss'?tr('TMRH seals the pass. Select a target, then a command.','تمره يغلق الممر. حدد عدوًا ثم اختر أمرًا.'):tr('Creatures emerge from the mist! Select a target, then a command.','تخرج مخلوقات من الضباب! حدد عدوًا ثم اختر أمرًا.'));beginPartyRound()}
function activeHero(){return state.party[state.battle.actor]}
function beginPartyRound(){const b=state.battle;b.acted=[];state.party.forEach(h=>{h.guarding=false});if(b.teamShield&&b.round>b.teamShield.expiresRound)b.teamShield=null;b.actor=state.party.map((h,i)=>({h,i,speed:heroStats(h).speed})).filter(x=>x.h.hp>0).sort((a,c)=>c.speed-a.speed)[0].i;b.busy=false;state.mode='battle';renderCommands();updateStats()}
function renderTargets(){let panel=$('enemy-targets');if(!panel){panel=document.createElement('div');panel.id='enemy-targets';ui.battle.appendChild(panel)}panel.replaceChildren();const b=state.battle;if(!b?.kind){panel.remove();return}if(!b.enemies[state.target]||b.enemies[state.target].hp<=0)state.target=b.enemies.findIndex(e=>e.hp>0);b.enemies.forEach((enemy,i)=>{if(enemy.hp<=0)return;const button=document.createElement('button');button.type='button';button.className='enemy-target'+(i===state.target?' selected':'');button.disabled=b.busy;button.textContent=tr(enemy.name,enemy.ar);const hp=document.createElement('small');hp.textContent=`HP ${enemy.hp} / ${enemy.maxHP}`;button.appendChild(hp);button.addEventListener('click',()=>{if(b.busy)return;state.target=i;battleSfx('menu');renderTargets()});panel.appendChild(button)})}
const astroSpells=[['STAR BOLT · 5 AP','starbolt','سهم نجمي · 5 طاقة'],['ORBIT SHIELD · 6 AP','shield','درع مداري · 6 طاقة'],['ASTRAL FLARE · 12 AP · ALL','flare','وهج نجمي · 12 طاقة · جماعي'],['← BACK','back','رجوع →']];
const SPELL_LEVEL={starbolt:1,shield:3,flare:5};
function knownSpells(hero){return hero?.name==='Astro'?astroSpells.filter(([label,action])=>action==='back'||hero.level>=SPELL_LEVEL[action]):[['← BACK','back','رجوع →']]}
function battleCommandList(){
 if(state.battleMenu==='item')return [[tr('HEALING HERB ×'+state.herbs,'عشب شفاء ×'+state.herbs),'herb',tr('HEALING HERB ×'+state.herbs,'عشب شفاء ×'+state.herbs)],['← BACK','back','رجوع →']];
 if(state.battleMenu==='magic')return knownSpells(state.battle?.kind?activeHero():state.party[0]);
 return mainCommands;
}
renderCommands=function(){
 const b=state.battle,list=battleCommandList(),submenu=state.battleMenu!=='main';ui.commands.classList.toggle('magic-menu',submenu);ui.commands.classList.toggle('item-menu',state.battleMenu==='item');$('command-window').classList.toggle('spells-open',submenu);$('command-window').classList.toggle('items-open',state.battleMenu==='item');$('command-window').classList.toggle('skill-grid',state.battleMenu==='magic');ui.commands.replaceChildren();
 list.forEach(([label,action,ar],i)=>{const button=document.createElement('button');button.type='button';button.className='command'+(i===state.selected?' selected':'');button.textContent=tr(label,ar);button.dataset.action=action;
 const hero=b.kind?activeHero():state.party[0],noSkill=(action==='magic'&&knownSpells(hero).length<=1)||(action==='special'&&hero.name!=='Astro'),skill=SKILLS[action];if(skill)button.title=skillDescription(skill);button.disabled=b.busy||noSkill||(action==='herb'&&state.herbs===0)||(REMEDIES[action]&&remedyCount(action)===0);button.addEventListener('click',()=>chooseCommand(action));ui.commands.appendChild(button)});
 if(b.kind)renderTargets();
};
function battleCard(p,stats,active,raid=false){
 const hp=Math.max(0,p.hp),ap=p.ap,portrait='portrait-'+p.name.toLowerCase();
 const value=(id,text)=>raid?' id="'+id+'"':'';
 return '<div class="party-card'+(active?' active':'')+(hp<=0?' fallen':'')+'" data-hero="'+p.name+'"><div class="battle-portrait '+portrait+'" aria-hidden="true"></div><div class="card-details"><div class="card-heading"><strong>'+speakerLabel(p.name)+'</strong><small>LV '+p.level+'</small></div><div class="mini-row"><span'+value('hp-label','')+'>HP</span><span'+value('hp-text','')+'>'+hp+'/'+stats.hp+'</span></div><div class="meter"><span'+value('hp-meter','')+' class="hp" style="width:'+hp/stats.hp*100+'%"></span></div><div class="mini-row ap-row"><span'+value('ap-label','')+'>AP</span><span'+value('ap-text','')+'>'+ap+'/'+stats.ap+'</span></div><div class="meter"><span'+value('ap-meter','')+' class="ap" style="width:'+ap/stats.ap*100+'%"></span></div></div></div>'
}
updateStats=function(){
 const b=state.battle;if(!b)return;
 if(!b.kind){$('status-window').innerHTML=battleCard({name:'Astro',level:state.party[0]?.level||1,hp:b.hp,ap:b.ap},{hp:84,ap:36},true,true);return}
 const h=activeHero();$('astro-status-name').textContent=speakerLabel(h.name).toUpperCase();$('level-text').textContent=h.level;
 $('status-window').innerHTML=state.party.map((p,i)=>battleCard(p,heroStats(p),i===b.actor)).join('');renderTargets()
};
function battleDelay(callback,ms){const battle=state.battle,token=state.session;setTimeout(()=>{if(token===state.session&&state.battle===battle&&state.mode!=='title')callback()},ms)}
function rollDamage(power,defense){const critical=Math.random()<CRIT_CHANCE,factor=.5+Math.random()*.5;return{amount:Math.max(1,Math.floor((power*(critical?CRIT_MULTIPLIER:1)-defense)*factor)),critical,factor}}
function offensivePower(hero,action){const s=heroStats(hero);return action==='flare'?s.magic*1.1*1.25:action==='starbolt'?s.magic*1.1:s.attack}
function criticalImpact(){const viewport=$('viewport');viewport.classList.remove('critical-shake');void viewport.offsetWidth;viewport.classList.add('critical-shake');if(!audio.ctx||audio.ctx.state!=='running')return;tone(155,.12,'square',.46,audio.sfxGain);tone(62,.26,'sawtooth',.42,audio.sfxGain,.035);tone(330,.09,'triangle',.28,audio.sfxGain,.08)}
function combatClock(){return typeof battleNow==='function'?battleNow():performance.now()}
function startHeroActionPose(actor,duration=620){const b=state.battle;if(!b)return;const now=combatClock();b.actionPoseActor=actor;b.actionPoseUntil=Math.max(b.actionPoseUntil||0,now+duration)}
function triggerEnemyDamageFeedback(entries,{actor=state.battle?.actor??0,duration=620,skill=null}={}){
 const b=state.battle;if(!b||!entries?.length)return;const now=combatClock(),valid=entries.filter(hit=>Number.isFinite(hit.index)&&hit.amount>0);if(!valid.length)return;
 b.hitTargets=valid.map(hit=>hit.index);b.hitStart=now;b.hitUntil=now+390;b.damageNumbers=(b.damageNumbers||[]).filter(item=>now-item.start<item.duration);
 const hero=b.kind?state.party[actor>=0?actor:b.actor]?.name:'Astro';
 const contact=impactStyle(hero,skill);
 valid.forEach(hit=>b.damageNumbers.push({...hit,contact,start:now,duration:780}));
 if(actor>=0)startHeroActionPose(actor,duration);
 soundBattleContact(contact,valid.some(hit=>hit.critical));
}
function enemyDamageActive(b,index,now=state.time){return now<(b.hitUntil||0)&&b.hitTargets?.includes(index)}
function enemyDamageFlash(b,index,now=state.time){return enemyDamageActive(b,index,now)&&Math.floor(Math.max(0,now-(b.hitStart||0))/55)%2===0}
function drawDamageNumbers(b){
 const now=state.time,positions=b.kind?battleEnemyPositions(b):[[160,142]];b.damageNumbers=(b.damageNumbers||[]).filter(item=>now-item.start<item.duration);
 b.damageNumbers.forEach(item=>{const pos=positions[item.index]||positions[0];if(!pos)return;const t=Math.max(0,Math.min(1,(now-item.start)/item.duration)),y=pos[1]-48-t*22;ctx.save();ctx.globalAlpha=Math.min(1,(1-t)*1.6);ctx.textAlign='center';ctx.font=(item.critical?'bold 14px':'bold 12px')+' monospace';ctx.lineWidth=3;ctx.strokeStyle='#17101d';ctx.fillStyle=item.critical?'#ffe36e':'#ffffff';ctx.strokeText(String(item.amount),pos[0],y);ctx.fillText(String(item.amount),pos[0],y);ctx.restore()})
}
function shieldedDamage(b,damage){if(!b.teamShield)return damage;if(b.round>b.teamShield.expiresRound){b.teamShield=null;return damage}return Math.max(1,Math.floor(damage*.75))}
chooseCommand=function(action){
 const b=state.battle;if(!b||b.busy||state.mode!=='battle')return;
 const h=b.kind?activeHero():state.party[0];
 if(SPELL_LEVEL[action]&&(h.name!=='Astro'||h.level<SPELL_LEVEL[action])){setBattleMessage(tr('This spell unlocks at level '+SPELL_LEVEL[action]+'.','تُفتح هذه المهارة عند المستوى '+SPELL_LEVEL[action]+'.'));return}
 if(h.name!=='Astro'&&['magic','starbolt','flare','shield','special'].includes(action)){setBattleMessage(tr(h.name+' has not learned any special skills yet.','لم يتعلم '+HERO_AR[h.name]+' أي مهارات خاصة بعد.'));return}
 if(['magic','item','back'].includes(action)){state.battleMenu=action==='back'?'main':action;state.selected=0;battleSfx('menu');renderCommands();return}
 if(!b.kind){raidCommand(action);return}
 const s=heroStats(h),e=b.enemies[state.target],cost={starbolt:5,flare:12,shield:6}[action]||0;
 if(h.ap<cost){setBattleMessage(tr('Not enough AP.','لا توجد طاقة كافية.'));return}
 if(action==='herb'&&!state.herbs){setBattleMessage(tr('No healing herbs left.','لم تبقَ أعشاب شفاء.'));return}
 if(action==='run'&&b.kind==='boss'){setBattleMessage(tr('The enemy blocks your escape.','يسد العدو طريق الهرب.'));battleSfx('menu');return}
 b.busy=true;state.battleMenu='main';h.ap-=cost;let msg='';const name=tr(h.name,HERO_AR[h.name]||h.name);
 if(action==='run'){
  if(Math.random()<.75){setBattleMessage(tr('The party slips away into the mist.','يفلت الفريق إلى الضباب.'));battleDelay(()=>{state.battle=null;returnToJourney();startMusic('village')},650);renderCommands();return}
  msg=tr('The creatures cut off the escape!','تقطع المخلوقات طريق الهرب!');
 }else if(action==='herb'){
  state.herbs--;const target=state.party.find(p=>p.hp<=0)||state.party.slice().sort((a,c)=>a.hp/heroStats(a).hp-c.hp/heroStats(c).hp)[0],before=target.hp;target.hp=Math.min(heroStats(target).hp,target.hp+HERB_HEAL);showBattleHealing(state.party.indexOf(target),target.hp-before);battleSfx('shield');
  msg=tr(name+' uses a healing herb on '+target.name+'. +'+(target.hp-before)+' HP.',name+' يستخدم عشب شفاء على '+(HERO_AR[target.name]||target.name)+'. +'+(target.hp-before)+' صحة.');
 }else if(action==='special'){
  h.hp=Math.min(s.hp,h.hp+16+h.level*4);h.guarding=true;battleSfx('shield');msg=tr(name+' gathers resolve and guards this round.',name+' يستجمع عزيمته ويحتمي هذا الدور.');
 }else if(action==='shield'){
  b.teamShield={expiresRound:b.round+1};battleSfx('shield');msg=tr('Orbit Shield: 25% less damage for two complete rounds, regardless of the number of incoming attacks.','درع مداري: يخفف الضرر 25% لجولتين كاملتين، مهما كان عدد الهجمات الواردة.');
 }else if(action==='flare'){
  const results=b.enemies.filter(target=>target.hp>0).map(target=>{const hit=rollDamage(offensivePower(h,'flare'),target.defense);target.hp=Math.max(0,target.hp-hit.amount);return{target,hit}});b.magicTargets=results.map(r=>b.enemies.indexOf(r.target));b.magic=true;b.enemyShake=true;battleSfx('magic');triggerEnemyDamageFeedback(results.map(r=>({index:b.enemies.indexOf(r.target),amount:r.hit.amount,critical:r.hit.critical})),{actor:b.actor,duration:560});if(results.some(r=>r.hit.critical))criticalImpact();flash('#bfa7ff');msg=tr(name+' casts Astral Flare on all enemies: '+results.map(r=>r.target.name+' '+r.hit.amount+(r.hit.critical?' CRIT':'')).join(' · '),name+' يلقي وهجًا نجميًا على جميع الأعداء: '+results.map(r=>r.target.ar+' '+r.hit.amount+(r.hit.critical?' حرجة':'')).join(' · '));battleDelay(()=>{b.enemyShake=false;b.magic=false;b.magicTargets=null},390);
 }else if(['attack','auto','starbolt'].includes(action)){
  const spell=['starbolt','flare'].includes(action),hit=rollDamage(offensivePower(h,action),e.defense);e.hp=Math.max(0,e.hp-hit.amount);b.heroLunge=-34;b.enemyShake=true;b.magic=spell;battleSfx(spell?'magic':'attack');triggerEnemyDamageFeedback([{index:state.target,amount:hit.amount,critical:hit.critical}],{actor:b.actor});if(hit.critical)criticalImpact();flash(spell?'#bfa7ff':'#fff0c2');
  const skill=action==='flare'?tr('Astral Flare','الوهج النجمي'):tr('Star Bolt','السهم النجمي');msg=(hit.critical?tr('CRITICAL! ','ضربة حرجة! '):'')+tr(name+' '+(spell?'casts '+skill:'attacks')+' '+e.name+': '+hit.amount+' damage.'+(e.hp===0?' Defeated!':''),name+' '+(spell?'يلقي '+skill:'يهاجم')+' '+e.ar+': '+hit.amount+' ضرر.'+(e.hp===0?' سقط العدو!':''));
  battleDelay(()=>{b.heroLunge=0;b.enemyShake=false;b.magic=false},260);
 }
 setBattleMessage(msg);renderCommands();updateStats();battleDelay(afterHeroAction,800);
};
function raidCommand(action){
 const b=state.battle,h=state.party[0],cost={starbolt:5,flare:12,shield:6}[action]||0;
 if(b.ap<cost){setBattleMessage(tr('Not enough AP.','لا توجد طاقة كافية.'));return}
 if(action==='herb'&&!state.herbs){setBattleMessage(tr('No healing herbs left.','لم تبقَ أعشاب شفاء.'));return}
 b.busy=true;state.battleMenu='main';b.ap-=cost;let msg='';
 if(['attack','auto','starbolt','flare'].includes(action)){const hit=rollDamage(offensivePower(h,action),22);b.enemyHP-=hit.amount;b.heroLunge=-75;b.enemyShake=true;b.magic=['starbolt','flare'].includes(action);battleSfx(b.magic?'magic':'attack');const hits=[{index:0,amount:hit.amount,critical:hit.critical}];if(b.magic)scheduleSkillImpact(hits,SKILLS[action].duration||860,action);else{triggerEnemyDamageFeedback(hits,{actor:0});if(hit.critical)criticalImpact();flash('#bfa7ff')}msg=(hit.critical?tr('CRITICAL! ','ضربة حرجة! '):'')+tr('Astro strikes Atrox for '+hit.amount+' damage. Atrox does not step back.','يصيب أسترو أتروكس ويسبب '+hit.amount+' ضررًا. لا يتراجع أتروكس.');battleDelay(()=>{b.heroLunge=0;b.enemyShake=false;b.magic=false},390)}
 else if(action==='shield'){b.teamShield={expiresRound:(b.round||1)+1};battleSfx('shield');msg=tr('Orbit Shield forms around Astro.','يتشكل الدرع المداري حول أسترو.')}
 else if(action==='herb'){state.herbs--;const before=b.hp;b.hp=Math.min(heroStats(h).hp,b.hp+HERB_HEAL);showBattleHealing(0,b.hp-before);battleSfx('shield');msg=tr('Astro uses a healing herb.','يستخدم أسترو عشب شفاء.')}
 else if(action==='special'){battleSfx('menu');msg=tr('ANALYZE — Atrox vastly outmatches Astro.','تحليل — قوة أتروكس تفوق أسترو بفارق هائل.')}
 else if(action==='run'){msg=tr('Atrox has closed every escape route.','أغلق أتروكس كل مسارات الهرب.')}
 b.turn++;b.round=b.turn;setBattleMessage(msg);updateStats();renderCommands();scheduleAtroxTurn();
}
function scheduleAtroxTurn(){
 const b=state.battle;
 battleDelay(()=>{b.attackPoseReady=true},710);
 battleDelay(()=>{
  b.attackPoseReady=false;
  b.attackPoseUntil=combatClock()+620;
  enemyTurn();
 },950);
}
enemyTurn=function(){const b=state.battle;if(b.turn>=3){setBattleMessage(tr("Atrox uses COMMANDER'S VERDICT. Astro falls.",'يستخدم أتروكس حكم القائد. يسقط أسترو.'));battleSfx('defeat');flash('#e8ebff');b.hp=0;updateStats();battleDelay(finishBattle,1250);return}const hit=rollDamage(b.turn===1?33:45,heroStats(state.party[0]).defense),damage=shieldedDamage(b,hit.amount);b.hp=Math.max(1,b.hp-damage);battleSfx('enemy');if(hit.critical)criticalImpact();flash('#d75b63');setBattleMessage((hit.critical?tr('CRITICAL! ','ضربة حرجة! '):'')+tr('Atrox strikes for '+damage+' damage.','يضرب أتروكس ويسبب '+damage+' ضررًا.'));updateStats();b.busy=false;renderCommands()};
function afterHeroAction(){const b=state.battle;if(b.enemies.every(e=>e.hp<=0)){winEncounter();return}b.acted.push(b.actor);const next=state.party.map((h,i)=>({h,i,speed:heroStats(h).speed})).filter(x=>x.h.hp>0&&!b.acted.includes(x.i)).sort((a,c)=>c.speed-a.speed)[0];if(next){b.actor=next.i;b.busy=false;state.selected=0;renderCommands();updateStats();return}partyEnemyPhase(0)}
function partyEnemyPhase(index){
 const b=state.battle,queue=b.enemies.filter(e=>e.hp>0).sort((a,c)=>c.speed-a.speed);if(index>=queue.length){b.round++;beginPartyRound();return}
 const alive=state.party.filter(h=>h.hp>0);if(!alive.length){loseEncounter();return}
 const e=queue[index],h=alive[Math.floor(Math.random()*alive.length)],hit=rollDamage(e.attack,heroStats(h).defense);let damage=shieldedDamage(b,hit.amount);if(h.guarding)damage=Math.max(1,Math.floor(damage*.5));h.hp=Math.max(0,h.hp-damage);
 battleSfx('enemy');if(hit.critical)criticalImpact();flash('#d75b63');setBattleMessage((hit.critical?tr('CRITICAL! ','ضربة حرجة! '):'')+tr(e.name+' strikes '+h.name+' for '+damage+' damage.',e.ar+' يضرب '+(HERO_AR[h.name]||h.name)+' ويسبب '+damage+' ضررًا.'));updateStats();
 if(state.party.every(p=>p.hp<=0)){battleDelay(loseEncounter,700);return}battleDelay(()=>partyEnemyPhase(index+1),650);
}
function awardExperience(amount){const gains=[];state.party.forEach(h=>{const previous=h.level;h.xp+=amount;while(h.xp>=h.level*20){h.xp-=h.level*20;h.level++}if(h.level>previous)gains.push(h.name+' → LV '+h.level);});state.level=state.party.find(h=>h.name==='Astro').level;return gains}
async function winEncounter(){const b=state.battle,token=state.session;b.busy=true;const xp=b.enemies.reduce((n,e)=>n+e.xp,0),gold=battleGold(b.enemies),levels=awardExperience(xp);state.gold+=gold;state.randomBattles+=b.kind==='random'?1:0;state.mode='cutscene';ui.battle.classList.add('hidden');$('enemy-targets')?.remove();startMusic('village');const lines=[D('Narrator',`Victory. Each companion gains ${xp} EXP. The party collects ${gold} gold.`,`انتصار. يحصل كل رفيق على ${xp} نقطة خبرة، ويجمع الفريق ${gold} عملات ذهبية.`)];if(levels.length)lines.push(D('Narrator',`Level up! ${levels.join(' · ')}. All combat statistics increased; HP and AP fully restored.`,`ارتفع المستوى! ${levels.join(' · ')}. ارتفعت جميع إحصائيات القتال واستُعيدت الصحة والطاقة بالكامل.`));if(b.kind==='random'&&state.randomBattles===1)lines.push(D('Astro','Empirical correction: having you in front substantially improves my survival rate.','تصحيح تجريبي: وجودك في المقدمة يحسّن احتمال نجاتي بدرجة كبيرة.'),D('Shadow','Keep your eyes on the road.','أبقِ عينيك على الطريق.'));await say(lines);if(token!==state.session)return;state.battle=null;if(b.kind==='boss'){state.bossCleared=true;await finishCheckpoint()}else returnToJourney()}
async function loseEncounter(){const token=state.session;state.mode='cutscene';ui.battle.classList.add('hidden');$('enemy-targets')?.remove();startMusic('village');await say([D('Narrator','The companions fall back into the mist. The scout finds them and brings them to the watchfire. No experience is lost.','يتراجع الرفيقان إلى الضباب بعد سقوطهما. يعثر عليهما الكشاف ويعيدهما إلى نار الحراسة. لا تضيع أي خبرة.')]);if(token!==state.session)return;state.battle=null;healParty();state.scene='forest';state.entities=[entity('Shadow',110,243,colors.Shadow),entity('Astro',85,243,colors.Astro,{follower:true}),entity('Scout',133,212,'#879568',{talk:[D('Scout','The pass is still guarded. Rest here, then try again.','ما زال الممر محروسًا. استريحا هنا، ثم حاولا مجددًا.')]})];state.player=find('Shadow');returnToJourney()}
async function finishCheckpoint(){const token=state.session;find('TMRH').down=true;['Guard A','Guard B','Guard C'].forEach(n=>{find(n).down=true});await say([D('TMRH','That mark... Raymond said it would answer the key. He never said it could fight.','تلك العلامة... قال رايموند إنها ستستجيب للمفتاح. لم يقل قط إنها تستطيع القتال.'),D('Shadow','Where did they take it?','إلى أين أخذوه؟'),D('TMRH','The observatory at Blackglass Ridge. Atrox is already beyond the pass.','إلى المرصد عند مرتفع الزجاج الأسود. أتروكس تجاوز الممر بالفعل.'),D('Astro','An observatory, a missing star, and a lock. That is either a coherent hypothesis or a spectacularly bad coincidence.','مرصد ونجمة مفقودة وقفل. هذه إما فرضية متماسكة أو مصادفة سيئة بشكل استثنائي.'),D('TMRH','You do not understand. Raymond does not pray to a god. He waits for something to answer.','أنتما لا تفهمان. رايموند لا يصلي لإله. إنه ينتظر أن يجيبه شيء ما.'),D('Shadow','Stay down.','ابقَ على الأرض.'),D('Narrator','Shadow took a sealed route map from the checkpoint. Beyond the pass, an abandoned observatory waited on the ridge.','أخذ شادو خريطة طريق مختومة من نقطة التفتيش. خلف الممر، كان مرصد مهجور ينتظر فوق المرتفع.'),D('Astro','I still have approximately forty-seven questions.','ما زال لدي سبعة وأربعون سؤالًا تقريبًا.'),D('Shadow','Walk.','امشِ.')]);if(token!==state.session)return;await old.showRaymondEnding();if(token!==state.session)return;$('end-title').textContent=tr('Beyond Grey Pass','خلف الممر الرمادي');$('end-copy').textContent=tr('Shadow and Astro have broken the checkpoint. A recovered map points to Blackglass Observatory. Atrox still carries the key—and Raymond is waiting. Your next adventure begins there.','تجاوز شادو وأسترو نقطة التفتيش. تشير الخريطة المستعادة إلى مرصد الزجاج الأسود. ما زال أتروكس يحمل المفتاح، ورايموند ينتظر. تبدأ المغامرة القادمة هناك.');$('stats-button').classList.add('available')}
drawBattle=function(){
 if(!state.battle?.kind){old.drawBattle();return}
 const b=state.battle,positions=battleEnemyPositions(b);drawEncounterBackdrop(b);
 const enemiesInDepthOrder=b.enemies.map((e,i)=>({e,i,pos:positions[i]})).sort((a,c)=>a.pos[1]-c.pos[1]);
 for(const {e,i,pos} of enemiesInDepthOrder){
  let opacity=1;
  if(e.hp<=0&&!b.duel){
   const f=b.skillFx;
   if(!f?.targets.includes(i)||!SKILLS[f.id]?.power)continue;
   opacity=1-fxUnit(((state.time-f.start)/f.duration-IMPACT_PHASE)/.19);
   if(opacity<=0)continue;
  }
  const maxWidth=battleSpriteWidth(pos[0],true),hit=enemyDamageActive(b,i),shake=(b.enemyShake||hit)&&hit?Math.sin(state.time/15)*5:0;
  ctx.save();ctx.globalAlpha*=opacity;ctx.translate(pos[0]+shake,pos[1]);if(enemyDamageFlash(b,i))ctx.filter='brightness(4) saturate(0)';
  const hasBattleArt=b.duel||e.name==='Michou'||e.name==='Venom';
  if(hasBattleArt){
   const pose=state.time<(e.attackPoseUntil||0)?'action':e.attackPoseReady?'ready':'idle';
   if(b.duel&&e.hp>0){
    const radius=heroBattleHeights[e.name].idle*.25;
    ctx.fillStyle='#11152345';
    ctx.beginPath();ctx.ellipse(0,10,radius,3,0,0,Math.PI*2);ctx.fill();
   }
   drawBattleHero(e.name,0,0,pose,e.hp<=0,true,maxWidth);
   if(e.hp>0&&b.enemyWard)drawOrbitWard(e.name,0,0,state.time);
  }else if(!paintBattleEnemy(e,i,maxWidth)){
   ctx.scale(1.5,1.5);
   if(e.name.includes('Wolf')||e.name.includes('Hound')){rect(-12,-9,24,13,e.color);rect(-17,-15,12,11,e.color);rect(-17,-21,4,9,'#687683');rect(-9,-21,4,8,'#687683');rect(-10,2,4,10,'#34414e');rect(7,2,4,10,'#34414e');rect(-18,-13,3,2,'#dc7b6b')}
   else if(e.name.includes('Wisp')){ctx.fillStyle=e.color;ctx.beginPath();ctx.arc(0,-8,12+Math.sin(state.time/200)*2,0,Math.PI*2);ctx.fill();rect(-6,-12,3,3,'#fff1c4');rect(3,-12,3,3,'#fff1c4')}
   else if(e.name.includes('Crawler')){rect(-14,-10,28,14,e.color);for(let k=0;k<4;k++){rect(-18+k*10,-15,3,6,'#b5c879');rect(-18+k*10,3,3,8,'#32462e')}}
   else drawBody(0,0,entity(e.name,0,0,e.color));
  }
  ctx.restore();
  if(e.hp>0&&i===state.target&&(!b.duel||!b.busy)){const markerY=pos[1]-(b.duel?enemyArtHeight(e):hasBattleArt?54:enemyArtHeight(e)+6);ctx.fillStyle='#f9da6f';ctx.beginPath();ctx.moveTo(pos[0]-5,markerY);ctx.lineTo(pos[0]+5,markerY);ctx.lineTo(pos[0],markerY+7);ctx.fill()}
  if(b.magic&&(i===state.target||b.magicTargets?.includes(i))){ctx.strokeStyle='#ddd0ff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(pos[0],pos[1]-7,26,0,Math.PI*2);ctx.stroke()}
 }
 const partyInDepthOrder=state.party.map((h,i)=>({h,i,point:heroBattlePoint(i)})).sort((a,c)=>a.point[1]-c.point[1]);
 for(const {h,i,point} of partyInDepthOrder){
  const hit=b.heroHits?.[i],age=state.time-(hit?.start??-10000),impact=age>=0&&age<480;
  const [baseX,y]=point,down=h.hp<=0;
  const x=baseX+(!down&&impact?Math.sin(age/16)*4:0);ctx.save();
  if(!down&&impact&&Math.floor(age/65)%2===0)ctx.filter='brightness(4) saturate(0)';
  drawBattleHero(h.name,x,y,battleHeroPose(b,i,down),down,false,battleSpriteWidth(baseX,false));
  if(!down&&b.teamShield)drawOrbitWard(h.name,x,y,state.time);else if(!down&&h.guarding){ctx.strokeStyle='#efcf83';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(x-7,y-8,14,20,0,2.5,3.9);ctx.stroke()}ctx.restore()
 }
};

async function talkToScout(){
 const token=state.session;state.mode='cutscene';ui.map.classList.add('hidden');
 if(!state.scoutMet){await say([D('Scout','I escaped the checkpoint. Commander TMRH has three soldiers and orders to detain anyone from Elaris.','هربت من نقطة التفتيش. لدى القائد تمره ثلاثة جنود وأوامر باعتقال كل قادم من إيلاريس.'),D('Scout','They are stronger than the creatures here. Train in the mist before you challenge them.','إنهم أقوى من مخلوقات هذه الغابة. تدربا في الضباب قبل مواجهتهم.'),D('Scout','Rest at this fire whenever you need to. The stone arch to the northeast leads to Grey Pass.','استريحا عند هذه النار كلما احتجتما. القوس الحجري في الشمال الشرقي يؤدي إلى الممر الرمادي.'),D('Scout','I salvaged a few blades, staves, and blue herbs. Better tools matter against the patrols. Ask to see my camp equipment.','أنقذت بعض النصال والعصي والأعشاب الزرقاء. تفيد الأدوات الأفضل ضد الدوريات. اطلبا رؤية تجهيزات المعسكر.'),D('Scout','I also have healing herbs to sell if you need any. Eight gold each.','لدي أيضًا أعشاب شفاء أبيعها إن احتجتما إليها. ثماني قطع ذهبية للعشبة.')]);if(token!==state.session)return;state.scoutMet=true;returnToJourney();return}
 await say([D('Scout','Need supplies? My healing herbs cost eight gold each.','هل تحتاجان مؤنًا؟ أعشاب الشفاء لدي تكلف ثماني قطع ذهبية للعشبة.')]);if(token!==state.session)return;openScoutShop();
}
function openScoutShop(){openMarket('supplies')}

