'use strict';
const CAMPAIGN_SAVE='fractured-campaign-map-v1';
const CAMPAIGN_LANG='fractured-campaign-language';
const campaignFields=[
 'scene','entities','villageEntities','party','level','burning','relic','journey',
 'gold','herbs','blueHerbs','inventory','scoutMet','chestOpened','bossCleared','randomBattles',
 'camera','manorRoom','townReturn','forestReturn','marchReturn','bellRumors','bellWalk',
 'explorationRun','exploration','explorationLast','partOneComplete','harborUnlocked',
 ...Object.keys(chapterFlags())
];
function readCampaign(){
 try{
  const record=JSON.parse(localStorage.getItem(CAMPAIGN_SAVE));
  if(record?.type==='prologue')return record;
  if(['map','battle'].includes(record?.type)&&Array.isArray(record.data?.entities)&&Array.isArray(record.data.party)&&record.data.entities[record.playerIndex])return record;
 }catch(_){}
 return null;
}
function writeCampaign(record){
 try{localStorage.setItem(CAMPAIGN_SAVE,JSON.stringify(record))}catch(_){}
}
function saveCampaignProgress(){
 if(state.battle?.duel)return;
 const inBattle=state.mode==='battle'&&state.battle&&!state.battle.busy&&!state.battle.auto&&!state.battle.enemyActing;
 if((state.mode!=='map'&&!inBattle)||!state.player||state.finalePlaying)return;
 const playerIndex=state.entities.indexOf(state.player);
 if(playerIndex<0)return;
 const data=Object.fromEntries(campaignFields.map(key=>[key,state[key]]));
 const battle=inBattle?copy(state.battle):null;
 if(battle){
  for(const key of ['damageNumbers','skillFx','heroHits','hitTargets','hitStart','hitUntil','actionPoseActor','actionPoseUntil','cinematicFocusUntil','keyboardTarget'])delete battle[key];
  Object.assign(battle,{heroLunge:0,enemyShake:false,magic:false});
 }
 writeCampaign({type:inBattle?'battle':'map',playerIndex,data,battle,target:state.target});
}
let campaignOpening=false;
function requestNewCampaign(){
 if(state.mode!=='title'||campaignOpening)return;
 if(!readCampaign()&&!readStoredCheckpoint()){
  beginNewCampaign();
  return;
 }
 const warning=$('new-game-warning');
 if(warning.open)return;
 $('new-game-warning-title').textContent=tr('Start a new game?','هل تريد بدء لعبة جديدة؟');
 $('new-game-warning-text').textContent=tr('Starting a new game will permanently erase your saved progress.','بدء لعبة جديدة سيمحو تقدمك المحفوظ نهائيًا.');
 $('new-game-cancel').textContent=tr('Cancel','إلغاء');
 $('new-game-confirm').textContent=tr('Start a new game','ابدأ لعبة جديدة');
 warning.showModal();
}
function beginNewCampaign(){
 state.playerName='';
 campaignOpening=true;
 void startGame().finally(()=>{campaignOpening=false});
}
const newGameWarning=$('new-game-warning');
newGameWarning.addEventListener('keydown',event=>event.stopPropagation());
$('new-game-cancel').onclick=()=>newGameWarning.close();
$('new-game-confirm').onclick=()=>{newGameWarning.close();beginNewCampaign()};
const campaignStartPrevious=startGame;
startGame=function(){
 checkpoint=null;
 try{localStorage.removeItem(SAVE_KEY)}catch(_){}
 writeCampaign({type:'prologue'});
 return campaignStartPrevious();
};
async function resumeCampaign(){
 const record=readCampaign();
 if(campaignOpening||(!record&&!readStoredCheckpoint()))return;
 campaignOpening=true;
 try{await unlockAudio()}finally{campaignOpening=false}
 if(state.mode!=='title')return;
 if(record?.type==='prologue'){
  state.playerName='';
  return campaignStartPrevious();
 }
 if(!record)return restoreCheckpoint();
 abortCurrentFlow();
 Object.assign(state,record.data);
 state.playerName='';
 state.player=state.entities[record.playerIndex];
 if(record.type==='battle'&&record.battle){
  state.battle=record.battle;
  state.mode='battle';state.battleMenu='main';state.selected=0;state.target=record.target||0;
  ui.map.classList.add('hidden');
  ui.battle.classList.remove('hidden');
  $('status-window').classList.toggle('party-status',!!state.battle.kind);
  $('stats-button').classList.toggle('available',!!state.battle.kind);
  ui.objective.textContent=tr('Battle','معركة');
  setBattleMessage(tr('Choose your next action.','اختر حركتك التالية.'));
  renderCommands();updateStats();startMusic('battle');
  return;
 }
 if(chapterScene())resumeChapterMap();
 else if(state.journey)returnToJourney();
 else{
  state.mode='map';ui.map.classList.remove('hidden');
  setObjective(state.scene==='shrine'?'shrine':'talk');updatePrompt();
 }
 startMusic('village');
}
function returnToCampaignMenu(){
 if(state.mode==='title')return;
 saveCampaignProgress();
 location.reload();
}
const campaignLanguagePrevious=applyLanguage;
applyLanguage=function(){
 campaignLanguagePrevious();
 $('change-language').textContent=tr('Change language','تغيير اللغة');
 updateContinueButton();
 $('challenge-friend').textContent=tr('Challenge a friend','تحدي صديق');
 $('restart').textContent=tr('Main menu','القائمة الرئيسية');
};
const campaignContinuePrevious=updateContinueButton;
updateContinueButton=function(){
 campaignContinuePrevious();
 const resume=$('continue-game');
 resume.classList.toggle('hidden',state.mode!=='title'||!(readCampaign()||readStoredCheckpoint()));
 resume.textContent=tr('Resume','استئناف');
};
const campaignCheckpointPrevious=saveCheckpoint;
saveCheckpoint=function(id){
 campaignCheckpointPrevious(id);
 if(['part_one_complete','harbor_ready'].includes(id)){
  try{localStorage.removeItem(CAMPAIGN_SAVE)}catch(_){}
 }
 saveCampaignProgress();
};
const campaignMapPrevious=resumeChapterMap;
resumeChapterMap=function(){campaignMapPrevious();saveCampaignProgress()};
const campaignJourneyPrevious=returnToJourney;
returnToJourney=function(){campaignJourneyPrevious();saveCampaignProgress()};
const campaignCommandsPrevious=renderCommands;
renderCommands=function(){campaignCommandsPrevious();if(state.mode==='battle')saveCampaignProgress()};
addEventListener('pagehide',saveCampaignProgress);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveCampaignProgress()});
setInterval(saveCampaignProgress,2000);
let chosenLanguage;
try{chosenLanguage=localStorage.getItem(CAMPAIGN_LANG)}catch(_){}
if(['en','ar'].includes(chosenLanguage))state.lang=chosenLanguage;
else chosenLanguage=null;
const languageDialog=$('language-dialog');
function openLanguageDialog(firstVisit=false){
 if(languageDialog.open)return;
 $('language-dialog-title').textContent=firstVisit?'Choose language · اختر اللغة':tr('Choose language','اختر اللغة');
 $('language-cancel').classList.toggle('hidden',firstVisit);
 $('language-cancel').textContent=tr('Back','رجوع');
 languageDialog.showModal();
}
languageDialog.addEventListener('cancel',event=>{if(!chosenLanguage)event.preventDefault()});
languageDialog.addEventListener('keydown',event=>event.stopPropagation());
$('language-cancel').addEventListener('click',()=>languageDialog.close());
$('change-language').addEventListener('click',()=>openLanguageDialog());
languageDialog.querySelectorAll('[data-lang]').forEach(button=>button.addEventListener('click',()=>{
 chosenLanguage=state.lang=button.dataset.lang;
 try{localStorage.setItem(CAMPAIGN_LANG,chosenLanguage)}catch(_){}
 applyLanguage();
 languageDialog.close();
 openDuelInvitation();
}));
applyLanguage();
updateContinueButton();
