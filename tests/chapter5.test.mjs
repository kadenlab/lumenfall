import {migrateTrials} from '../app/trials/state.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh} from '../app/systems/state.ts';
import {progress} from '../app/systems/progression.ts';
import {encode,decode} from '../app/systems/save.ts';
import {prepareChapterSwitch} from '../app/systems/chapter-manager.ts';
import {travel} from '../app/debug/debug-actions.ts';
import {buildEditorScene} from '../app/editor/scene-adapter.ts';
import chapter from '../app/chapters/chapter-5/chapter-config.ts';
import {placements} from '../app/chapters/chapter-5/object-config.ts';
import {flags,canEnter,operate,cityOpen,respawnPoint} from '../app/chapters/chapter-5/state.ts';
function context(){const s=prepareChapterSwitch(decode(JSON.stringify(encode(legacy()))),'chapter-5',chapter.start);chapter.initialize(s);const c={state:s,progress:progress(s.campaign),objects:[],modal:'',save(){c.saved=JSON.stringify(encode(s))},talk(n,l,cb){c.lines=l;c.after=cb},build(){},renderUI(){},notify(){},maxHP:()=>400,maxMP:()=>130,transition:async area=>{s.area=area},finish(){throw Error('Phase 1 must not finish chapter')},startBattle(o){c.enemy=o.id}};return c}
function interact(c,area,id){c.state.area=area;const o=placements[area].find(p=>p.id===id);assert.ok(o,id);chapter.interact(c,o);if(c.after){const cb=c.after;c.after=null;cb()}}
function legacy(){const s=fresh();for(let n=1;n<=4;n++){const id='chapter-'+n;progress(s.campaign,id).completed=true;s.campaign.completedChapters.push(id)}s.campaign.currentChapter='chapter-4';s.gold=1234;s.potions=9;s.ethers=8;migrateTrials(s);return s}
test('C5 requires formal C4 completion, not boss defeat or stale unlock',()=>{const s=fresh();progress(s.campaign,'chapter-4').bosses=['ignas'];s.campaign.unlockedChapters.push('chapter-5');assert.throws(()=>prepareChapterSwitch(s,'chapter-5',chapter.start));s.campaign.currentChapter='chapter-5';assert.throws(()=>chapter.initialize(s))});
test('C4 old save unlocks C5 additively with existing chapters, equipment and inventory intact',()=>{const old=legacy(),s=decode(JSON.stringify(encode(old)));assert.ok(s.campaign.unlockedChapters.includes('chapter-5'));assert.deepEqual(s.campaign.chapters,old.campaign.chapters);for(const k of ['gear','trials','gold','potions','ethers'])assert.deepEqual(s[k],old[k]);const next=prepareChapterSwitch(s,'chapter-5',chapter.start);chapter.initialize(next);assert.equal(progress(next.campaign).completed,false);assert.ok(!next.campaign.unlockedChapters.includes('chapter-6'))});
for(const m of chapter.maps)test('C5 map '+m.id+' loads, Editor displays placements, DEBUG and saved spawn are valid',async()=>{const s=await travel(fresh(),'chapter-5',m.id);assert.equal(s.area,m.id);assert.ok(chapter.walkable(s,s.x,s.z));const ed=await buildEditorScene('chapter-5',m.id);assert.ok(ed.scene.children.length);for(const p of placements[m.id])assert.ok(ed.document.objects.some(o=>o.metadata?.gameId===p.id));const d=decode(JSON.stringify(encode(s)));chapter.normalize(d);assert.equal(d.area,m.id);ed.dispose()});
test('C5 puzzle resets safely, saves intermediate steps and permanently opens mine',()=>{const c=context();interact(c,1,'elna');assert.equal(canEnter(c.state,4),false);interact(c,3,'mine');assert.equal(c.state.area,3);interact(c,3,'cooling');assert.equal(flags(decode(c.saved)).puzzleStep,1);interact(c,3,'power');assert.equal(flags(c.state).puzzleStep,0);assert.equal(c.state.hp,100);for(const id of ['cooling','distribution','power'])interact(c,3,id);assert.equal(canEnter(decode(c.saved),4),true);assert.ok(c.progress.unlockedAreas.includes(4));assert.equal(operate(c.state,'cooling'),'open');assert.equal(flags(c.state).puzzleStep,3)});
for(const order of [[2,4],[4,2]])test('C5 investigation order '+order.join(' → ')+' converges without clearing chapter',()=>{const c=context();interact(c,1,'elna');for(const id of ['cooling','distribution','power'])interact(c,3,id);for(const a of order){if(a===2){interact(c,2,'baldo');interact(c,2,'office-record')}else interact(c,4,'mine-record');interact(c,1,'elna')}assert.equal(flags(c.state).part1Complete,true);assert.equal(flags(c.state).towerClue,true);assert.equal(c.progress.quests['furnace-flow'],'old-tower');assert.equal(c.progress.completed,false);assert.ok(!c.state.campaign.completedChapters.includes('chapter-5'));assert.ok(!c.state.campaign.unlockedChapters.includes('chapter-6'));assert.equal(chapter.endingUI(c),'');const d=decode(c.saved);assert.deepEqual(progress(d.campaign).flags,c.progress.flags);assert.deepEqual(progress(d.campaign).quests,c.progress.quests);interact(c,4,'mine-record');interact(c,2,'office-record');assert.equal(c.progress.quests['furnace-flow'],'old-tower')});
test('C5 main does not require optional letter; letter acquired before request still rewards only once',()=>{const c=context();interact(c,3,'letter');interact(c,1,'letter-owner');const gold=c.state.gold,potions=c.state.potions;interact(c,1,'letter-owner');interact(c,3,'letter');interact(c,1,'letter-owner');assert.equal(c.state.gold,gold);assert.equal(c.state.potions,potions);assert.equal(c.progress.quests['soot-letter'],'complete')});


import {treasures} from '../app/chapters/chapter-5/object-config.ts';
import {enemyAttack,status} from '../app/chapters/chapter-5/enemy-config.ts';
import {maxHealth,incoming,regenerate} from '../app/trials/state.ts';
import {awardGear,weaponBonus} from '../app/systems/gear.ts';
function reachable(s,blocks,start,target){const q=[[start.x,start.z]],seen=new Set();for(let i=0;i<q.length&&i<8000;i++){const [x,z]=q[i];if(Math.hypot(x-target.x,z-target.z)<1.1)return true;for(const [dx,dz]of [[.5,0],[-.5,0],[0,.5],[0,-.5]]){const nx=x+dx,nz=z+dz,key=nx+','+nz;if(!seen.has(key)&&chapter.walkable(s,nx,nz)&&!blocks.some(b=>Math.abs(nx-b.x)<b.w/2+.23&&Math.abs(nz-b.z)<b.d/2+.23)){seen.add(key);q.push([nx,nz])}}}return false}
for(const m of chapter.maps)test('C5 '+m.name+' every NPC/enemy/exit/chest reachable after required gates; scenery bounded',async()=>{const ed=await buildEditorScene('chapter-5',m.id),s=await travel(fresh(),'chapter-5',m.id);for(const p of ed.document.objects){if(m.id===3&&p.metadata?.gameId==='mine')continue;assert.ok(reachable(s,ed.blocks,m.spawn,p),p.name)}assert.ok(ed.scene.children[0].children.length<220);let lights=0,reflectors=0;ed.scene.traverse(o=>{if(o.isPointLight)lights++;if(o.isReflector)reflectors++});assert.equal(lights,0);assert.equal(reflectors,0);ed.dispose()});
test('C5 five treasure IDs award exactly once and survive reload',()=>{const c=context();assert.equal(Object.keys(treasures).length,5);for(const [id,t]of Object.entries(treasures)){c.state.area=t.area;chapter.interact(c,{kind:'chest',id});const before=JSON.stringify(encode(c.state));chapter.interact(c,{kind:'chest',id});assert.equal(JSON.stringify(encode(c.state)),before)}assert.deepEqual(progress(decode(c.saved).campaign).chests,c.progress.chests)});
test('C5 enemy placement IDs exactly match definitions and ordinary turn combat is winnable',()=>{assert.deepEqual(Object.values(placements).flat().filter(p=>p.kind==='enemy').map(p=>p.id).sort(),Object.keys(chapter.enemies).sort());for(const [id,e]of Object.entries(chapter.enemies)){if(e.boss){assert.equal(id,'furnace-king');continue}if(id==='heat-sentry')continue;const c=context(),s=c.state;s.lv=14;s.hp=maxHealth(s);s.mp=134;awardGear(s,'ring-sword');awardGear(s,'ring-cloak');let hp=e.hp;for(let turn=1;turn<40&&hp>0&&s.hp>0;turn++){const cmd=id==='machine-wolf'&&turn%3===0?'guard':'attack';hp-=cmd==='attack'?17+s.lv*4+weaponBonus(s):0;if(hp>0)s.hp-=incoming(s,enemyAttack(c,id,turn,cmd,e.attack),cmd==='guard',()=>1);regenerate(s)}assert.ok(hp<=0&&s.hp>0,id)}});
test('C5 moth drain respects resistance and starfire; wolf telegraph matches attack turn',()=>{const c=context();c.state.mp=20;enemyAttack(c,'lamp-moth',1,'attack',29);assert.equal(c.state.mp,17);enemyAttack(c,'lamp-moth',2,'fire',29);assert.equal(c.state.mp,17);awardGear(c.state,'silent-cloth');enemyAttack(c,'lamp-moth',3,'attack',29);assert.ok(c.state.mp>=15);assert.match(status(c,'machine-wolf',2),/防御/);assert.equal(enemyAttack(c,'machine-wolf',3,'guard',33),58)});
test('C5 artificial Cleared remains DEBUG only; Part 1 End is incomplete',async()=>{const n=await travel(fresh(),'chapter-5',undefined,'Part 1 End');assert.equal(progress(n.campaign).completed,false);assert.equal(flags(n).part1Complete,true);const d=await travel(n,'chapter-5',undefined,'Cleared');assert.equal(d.debugModified,true);assert.equal(flags(d).debugArtificialClear,true);assert.equal(progress(d.campaign).completed,true)});

test('C5 ash-eater victory gates the city: defeat respawn and normalize cannot bypass it',()=>{
 const c=context(),s=c.state;
 assert.equal(cityOpen(s),false);assert.equal(canEnter(s,1),false);assert.equal(canEnter(s,0),true);
 assert.deepEqual(respawnPoint(s),{area:0,x:0,z:16});assert.deepEqual(chapter.respawnFor(s),{area:0,x:0,z:16});
 // A pre-fix save left inside the city without victory or progress returns to the road, never stuck.
 s.area=1;s.x=0;s.z=16;chapter.normalize(s);assert.equal(s.area,0);assert.ok(chapter.walkable(s,s.x,s.z));
 // The city exit stays shut until the mandatory victory.
 interact(c,0,'city');assert.equal(s.area,0);
 c.progress.defeatedEnemies.push('ash-eater');
 assert.equal(cityOpen(s),true);assert.equal(canEnter(s,1),true);
 assert.deepEqual(respawnPoint(s),{area:1,x:0,z:16});
 s.area=1;s.x=0;s.z=16;chapter.normalize(s);assert.equal(s.area,1);
 interact(c,0,'city');assert.equal(s.area,1);
});
test('C5 pre-fix save that already met Elna past the gate is grandfathered, not sent back',()=>{
 const c=context(),s=c.state;flags(s).elnaMet=true;
 assert.equal(cityOpen(s),true);assert.equal(canEnter(s,1),true);assert.equal(canEnter(s,2),true);assert.equal(canEnter(s,3),true);
 assert.deepEqual(respawnPoint(s),{area:1,x:0,z:16});
 s.area=1;s.x=0;s.z=16;chapter.normalize(s);assert.equal(s.area,1);
 const d=decode(JSON.stringify(encode(s)));assert.equal(canEnter(d,1),true);assert.deepEqual(respawnPoint(d),{area:1,x:0,z:16});
});
test('C5 grandfathered save can leave for the road and re-enter the city without victory',()=>{
 const c=context(),s=c.state;flags(s).elnaMet=true;flags(s).officeRecord=true;
 const before={xp:s.xp,flags:{...flags(s)},defeated:[...c.progress.defeatedEnemies]};
 interact(c,1,'road');assert.equal(s.area,0);
 c.objects=placements[0];assert.equal(chapter.goal(c).id,'city');
 interact(c,0,'city');assert.equal(s.area,1);
 assert.equal(s.xp,before.xp);assert.deepEqual(flags(s),before.flags);assert.deepEqual(c.progress.defeatedEnemies,before.defeated);
 // Without victory or Elna, the road exit and guide still point at the ash-eater.
 const c2=context();c2.objects=placements[0];assert.equal(chapter.goal(c2).id,'ash-eater');
 interact(c2,0,'city');assert.equal(c2.state.area,0);
});

// --- Chapter 5 second-half prototype (MAP 5, furnace heat, furnace king) ---
import {completeChapter,recordVictory} from '../app/systems/progression.ts';
import * as heatCombat from '../app/chapters/chapter-5/combat.ts';
import {syncQuest} from '../app/chapters/chapter-5/state.ts';
function part1Context(){
 const c=context(),s=c.state,f=flags(s);
 Object.assign(f,{introSeen:true,furnaceFlash:true,elnaMet:true,baldoMet:true,officeRecord:true,puzzleStep:3,passageRestored:true,mineRecord:true,towerClue:true,part1Complete:true});
 c.progress.defeatedEnemies=['ash-eater','machine-wolf','lamp-moth'];
 c.progress.unlockedAreas=[0,1,2,3,4];syncQuest(s);
 // Round-trip through the save format: a Phase 1 save must carry over as-is.
 const d=decode(JSON.stringify(encode(s)));c.state=d;c.progress=progress(d.campaign);c.transition=async area=>{d.area=area};c.save=()=>{c.saved=JSON.stringify(encode(d))};
 c.objects=placements[5];c.burst=()=>{};c.btn=(id,label)=>`<button data-action=${id}>${label}</button>`;return c;
}
test('C5 prototype tower gate, normalize fallback and defeat respawn',()=>{
 const c=context(),s=c.state;
 assert.equal(canEnter(s,5),false);
 flags(s).elnaMet=true;c.progress.defeatedEnemies.push('ash-eater');
 s.area=5;s.x=0;s.z=16;chapter.normalize(s);assert.equal(s.area,1); // nearest reachable, not the road
 const p=part1Context(),ps=p.state;
 assert.equal(canEnter(ps,5),true);assert.equal(p.progress.quests['furnace-flow'],'old-tower');
 ps.area=5;ps.x=0;ps.z=16;chapter.normalize(ps);assert.equal(ps.area,5);
 assert.deepEqual(respawnPoint(ps),{area:5,x:0,z:16}); // boss retry at tower entrance
 ps.area=1;assert.deepEqual(respawnPoint(ps),{area:1,x:0,z:16});
 interact(p,1,'tower');assert.equal(ps.area,5);
 interact(p,5,'lower');assert.equal(ps.area,1); // return route always open
});
function heatBattle(id,policy){
 const c=part1Context(),s=c.state,e=chapter.enemies[id];
 s.lv=14;s.hp=maxHealth(s);s.mp=134;s.potions=6;s.ethers=4;
 awardGear(s,'ring-sword');awardGear(s,'ring-cloak');
 c.battle={id,hp:e.hp,max:e.hp,phase:1,turn:0};
 heatCombat.start();let heals=0,vents=0,guards=0;
 for(let turn=1;turn<60;turn++){
  c.battle.turn=turn;c.battle.phase=e.boss&&c.battle.hp<=e.hp/2?2:1;
  const big=id==='furnace-king'?turn%4===3:turn%3===0;
  let cmd;
  if(s.hp<=120&&s.mp>=5)cmd='heal';
  else if(s.hp<=120&&s.potions>0)cmd='potion';
  else if(policy==='spam')cmd=heatCombat.currentHeat()>0?'vent':s.mp>=6?'fire':'attack';
  else if(big)cmd='guard';
  else if(policy!=='novent'&&heatCombat.currentHeat()>=3)cmd='vent';
  else if(policy==='sword')cmd='attack';
  else cmd=s.mp>=6?'fire':'attack';
  let dmg=cmd==='attack'?17+s.lv*4+weaponBonus(s):cmd==='fire'?33+s.lv*6:0;
  if(cmd==='fire')s.mp-=6;if(cmd==='heal'){s.mp-=5;s.hp=Math.min(maxHealth(s),s.hp+58);heals++}
  if(cmd==='potion'){s.potions--;s.hp=Math.min(maxHealth(s),s.hp+65)}
  if(cmd==='vent')vents++;if(cmd==='guard')guards++;
  heatCombat.onCommand(c,id,turn,cmd);
  dmg=heatCombat.damage(c,id,turn,cmd,dmg);
  c.battle.hp-=dmg;
  if(c.battle.hp<=0)return{win:true,turns:turn,hp:s.hp,mp:s.mp,heals,vents,guards};
  const raw=heatCombat.enemyAttack(c,id,turn,cmd,e.attack);
  s.hp-=incoming(s,raw,cmd==='guard',()=>1);
  if(s.hp<=0)return{win:false,turns:turn,enemyHp:c.battle.hp};
 }
 return{win:false,turns:60,enemyHp:c.battle.hp,hp:s.hp};
}
test('C5 prototype furnace king is beatable at Lv14 with fixed healing by reading heat',()=>{
 const smart=heatBattle('furnace-king','smart');
 assert.ok(smart.win,JSON.stringify(smart));assert.ok(smart.turns<=20,JSON.stringify(smart));
 assert.ok(smart.heals<=2,JSON.stringify(smart));assert.ok(smart.vents>=1&&smart.guards>=1);
 const sword=heatBattle('furnace-king','sword');
 assert.ok(sword.win,JSON.stringify(sword));assert.ok(sword.turns<=40,JSON.stringify(sword));
 const sentry=heatBattle('heat-sentry','smart');
 assert.ok(sentry.win&&sentry.turns<=8,JSON.stringify(sentry));
});
test('C5 prototype high-heat vent clearly beats guard-only, vent spam is not optimal',()=>{
 // Dot review baseline at Lv14/ordinary gear: guard+starfire only was
 // 14 turns / 2 heals, and venting without a high-heat payoff was worse.
 const novent=heatBattle('furnace-king','novent');
 const smart=heatBattle('furnace-king','smart');
 assert.ok(novent.win&&smart.win,JSON.stringify({novent,smart}));
 assert.ok(smart.turns<novent.turns,JSON.stringify({novent,smart}));
 assert.ok(smart.heals<novent.heals,JSON.stringify({novent,smart}));
 assert.ok(smart.hp>novent.hp,JSON.stringify({novent,smart}));
 // Spamming the vent at heat 1 never reaches the high-heat payoff.
 const spam=heatBattle('furnace-king','spam');
 assert.ok(!spam.win||spam.turns>smart.turns*2,JSON.stringify({spam,smart}));
});
test('C5 prototype heat rises, vent resets and exposes, telegraph matches big hit',()=>{
 const c=part1Context();c.battle={id:'furnace-king',hp:1050,max:1050,phase:1,turn:0};
 heatCombat.start();
 assert.equal(heatCombat.commands(c)[0].disabled,true); // nothing to vent yet
 assert.equal(heatCombat.enemyAttack(c,'furnace-king',1,'attack',28),28);
 assert.equal(heatCombat.currentHeat(),1);
 assert.match(heatCombat.status(c,'furnace-king',2),/防御/); // next action is the big hit
 assert.equal(heatCombat.pattern('furnace-king',3,1),88);
 // Low-heat vent: only the small +25% exposure, no membrane.
 heatCombat.onCommand(c,'furnace-king',3,'vent');
 assert.equal(heatCombat.currentHeat(),0);assert.equal(heatCombat.isExposed(),true);
 assert.equal(heatCombat.exposedBonus(),.25);assert.equal(heatCombat.hasMembrane(),false);
 assert.equal(heatCombat.damage(c,'furnace-king',4,'fire',100),125);
 assert.equal(heatCombat.damage(c,'furnace-king',5,'fire',100),100); // exposure consumed once
 for(let t=1;t<=9;t++)heatCombat.enemyAttack(c,'furnace-king',t,'attack',28);
 assert.equal(heatCombat.currentHeat(),5); // capped, never runaway
});
test('C5 prototype high-heat vent gives +75% exposure and a membrane halving the next big hit',()=>{
 const c=part1Context();c.battle={id:'furnace-king',hp:1050,max:1050,phase:1,turn:0};
 heatCombat.start();
 for(let t=1;t<=3;t++)heatCombat.enemyAttack(c,'furnace-king',t,'attack',28);
 assert.equal(heatCombat.currentHeat(),3); // high heat
 assert.match(heatCombat.commands(c)[0].label,/高炉熱/);
 assert.match(heatCombat.status(c,'furnace-king',4),/高炉熱/);
 heatCombat.onCommand(c,'furnace-king',4,'vent');
 assert.equal(heatCombat.currentHeat(),0);
 assert.equal(heatCombat.exposedBonus(),.75);assert.equal(heatCombat.hasMembrane(),true);
 assert.equal(heatCombat.damage(c,'furnace-king',5,'fire',100),175);
 // Vent turn itself: vent halving only (28 -> 14), membrane not consumed.
 assert.equal(heatCombat.enemyAttack(c,'furnace-king',4,'vent',28),14);
 assert.equal(heatCombat.hasMembrane(),true);
 // Normal hit does not consume the membrane; the big hit is halved once.
 assert.equal(heatCombat.enemyAttack(c,'furnace-king',5,'attack',28),28+3);
 assert.equal(heatCombat.hasMembrane(),true);
 heatCombat.enemyAttack(c,'furnace-king',6,'attack',28); // telegraph, heat 2 -> 3
 assert.equal(heatCombat.enemyAttack(c,'furnace-king',7,'guard',28),Math.ceil((88+9)/2));
 assert.equal(heatCombat.hasMembrane(),false);
});
test('C5 prototype vent and membrane halving never stack, membrane survives a vent turn',()=>{
 const c=part1Context();c.battle={id:'furnace-king',hp:1050,max:1050,phase:1,turn:0};
 heatCombat.start();
 for(let t=1;t<=3;t++)heatCombat.enemyAttack(c,'furnace-king',t,'attack',28);
 heatCombat.onCommand(c,'furnace-king',4,'vent'); // high heat: membrane raised
 assert.equal(heatCombat.hasMembrane(),true);
 assert.equal(heatCombat.enemyAttack(c,'furnace-king',4,'vent',28),14);
 assert.equal(heatCombat.currentHeat(),1);
 // Membrane still up, heat 1: venting into the big hit halves once only
 // (88 -> 44, not 22) and does not consume the membrane.
 heatCombat.onCommand(c,'furnace-king',7,'vent');
 assert.equal(heatCombat.currentHeat(),0);assert.equal(heatCombat.exposedBonus(),.25);
 assert.equal(heatCombat.enemyAttack(c,'furnace-king',7,'vent',28),44);
 assert.equal(heatCombat.hasMembrane(),true);
 // The preserved membrane still halves the next big hit (88+3 heat -> 46).
 assert.equal(heatCombat.enemyAttack(c,'furnace-king',11,'attack',28),46);
 assert.equal(heatCombat.hasMembrane(),false);
});
test('C5 prototype part1 save reaches switchover ending idempotently, no Chapter 6 unlock',()=>{
 const c=part1Context(),s=c.state;let finishes=0;
 c.finish=()=>{finishes++;completeChapter(s.campaign,chapter.unlockNext)};
 // Device refuses before the king falls; nothing is consumed.
 interact(c,7,'switchover');assert.equal(finishes,0);assert.equal(flags(s).switchoverDone,undefined);
 recordVictory(s.campaign,'heat-sentry',false);recordVictory(s.campaign,'furnace-king',true);
 chapter.onBossVictory(c,'furnace-king');
 assert.equal(c.progress.quests['furnace-flow'],'switchover');
 assert.equal(chapter.endingUI(c),''); // not complete until the switchover
 // Baldo has not consented in person on this route: his conditions and
 // consent must be heard over the pipe communication before his order.
 assert.equal(flags(s).baldoConsent,undefined);
 let saves=0;const realSave=c.save;c.save=()=>{saves++;realSave()};
 interact(c,7,'switchover');
 assert.equal(saves,0); // no intermediate save before finish()'s own save
 assert.ok(c.lines.some(l=>l.includes('バルド')&&l.includes('切替を認める')),c.lines.join('\n'));
 assert.ok(c.lines.findIndex(l=>l.includes('切替を認める'))<c.lines.findIndex(l=>l.includes('バルドの号令')));
 assert.equal(finishes,1);assert.equal(flags(s).switchoverDone,true);
 assert.equal(flags(s).baldoConsent,true);
 assert.equal(c.progress.completed,true);
 assert.ok(s.campaign.completedChapters.includes('chapter-5'));
 assert.ok(!s.campaign.unlockedChapters.includes('chapter-6'));
 assert.equal(c.progress.quests['furnace-flow'],'complete');
 assert.match(chapter.endingUI(c),/CHAPTER 5 COMPLETE/);
 assert.match(chapter.endingUI(c),/Chapter 6/);
 // Re-running the device and boss victory must not re-finish or duplicate.
 interact(c,7,'switchover');chapter.onBossVictory(c,'furnace-king');
 assert.equal(finishes,1);
 assert.deepEqual(c.progress.bosses,['furnace-king']);
 const d=decode(JSON.stringify(encode(s)));
 assert.equal(progress(d.campaign).completed,true);
 assert.equal(flags(d).part1Complete,true);assert.equal(flags(d).switchoverDone,true);
});
test('C5 prototype mid-switchover save (switched, chapter incomplete) resumes and finishes once',()=>{
 const c=part1Context(),s=c.state;let finishes=0;
 c.finish=()=>{finishes++;completeChapter(s.campaign,chapter.unlockNext)};
 recordVictory(s.campaign,'heat-sentry',false);recordVictory(s.campaign,'furnace-king',true);
 // The stuck state Dot reproduced: first save landed, chapter completion did not.
 flags(s).switchoverDone=true;syncQuest(s);
 assert.equal(c.progress.completed,false);
 assert.equal(c.progress.quests['furnace-flow'],'complete');
 // It must survive a reload and still be resumable at the device.
 const d=decode(JSON.stringify(encode(s)));c.state=d;c.progress=progress(d.campaign);
 c.save=()=>{c.saved=JSON.stringify(encode(d))};
 c.finish=()=>{finishes++;completeChapter(d.campaign,chapter.unlockNext)};
 interact(c,7,'switchover');
 assert.equal(finishes,1);
 assert.equal(c.progress.completed,true);
 assert.equal(flags(d).switchoverDone,true);assert.equal(flags(d).baldoConsent,true);
 assert.ok(d.campaign.completedChapters.includes('chapter-5'));
 assert.ok(!d.campaign.unlockedChapters.includes('chapter-6'));
 interact(c,7,'switchover'); // idempotent after rescue
 assert.equal(finishes,1);
});
test('C5 prototype prior in-person Baldo consent is confirmed, not re-asked, at switchover',()=>{
 const c=part1Context(),s=c.state;let finishes=0;
 c.finish=()=>{finishes++;completeChapter(s.campaign,chapter.unlockNext)};
 flags(s).baldoConsent=true;
 recordVictory(s.campaign,'heat-sentry',false);recordVictory(s.campaign,'furnace-king',true);
 interact(c,7,'switchover');
 assert.equal(finishes,1);assert.equal(c.progress.completed,true);
 assert.ok(c.lines.some(l=>l.includes('約束どおり')),c.lines.join('\n'));
 assert.ok(!c.lines.some(l=>l.includes('切替を認める')));
});
test('C5 prototype DEBUG Tower and Before Boss presets are immediately playable',async()=>{
 const tower=await travel(fresh(),'chapter-5',undefined,'Tower');
 assert.equal(tower.area,5);assert.ok(tower.lv>=14);
 assert.equal(progress(tower.campaign).completed,false);
 assert.equal(flags(tower).part1Complete,true);
 const before=await travel(fresh(),'chapter-5',undefined,'Before Boss');
 assert.equal(before.area,7);assert.ok(before.lv>=14);
 assert.ok(progress(before.campaign).defeatedEnemies.includes('heat-sentry'));
 assert.ok(!progress(before.campaign).bosses.includes('furnace-king'));
 assert.equal(progress(before.campaign).completed,false);
 const cleared=await travel(before,'chapter-5',undefined,'Cleared');
 assert.equal(progress(cleared.campaign).completed,true);
 assert.equal(flags(cleared).debugArtificialClear,true);
});

test('C5 MAP6 optional corridor and MAP7 heart gates, respawn and routing',()=>{
 const p=part1Context(),s=p.state;
 assert.equal(canEnter(s,6),true);assert.equal(canEnter(s,7),true);
 const c=context();assert.equal(canEnter(c.state,6),false);assert.equal(canEnter(c.state,7),false);
 c.state.area=7;c.state.x=0;c.state.z=16;flags(c.state).elnaMet=true;c.progress.defeatedEnemies.push('ash-eater');
 chapter.normalize(c.state);assert.equal(c.state.area,1);
 // Tower -> corridor (optional) -> heart, and tower -> heart directly.
 interact(p,5,'corridor');assert.equal(s.area,6);
 interact(p,6,'heart');assert.equal(s.area,7);
 interact(p,7,'tower');assert.equal(s.area,5);
 interact(p,5,'heart');assert.equal(s.area,7);
 // Defeat anywhere in the second half respawns at the tower entrance.
 for(const a of [5,6,7]){s.area=a;assert.deepEqual(respawnPoint(s),{area:5,x:0,z:16})}
});
test('C5 MAP6 cloak chest awards ashguard once and halves heat bonus only',()=>{
 const p=part1Context(),s=p.state;
 chapter.interact(p,{kind:'chest',id:'cooling-cache'});
 assert.ok(s.gear.owned.includes('ashguard-cloak'));assert.equal(s.gear.armor,'ashguard-cloak');
 const before=JSON.stringify(encode(s));
 chapter.interact(p,{kind:'chest',id:'cooling-cache'});
 assert.equal(JSON.stringify(encode(s)),before);
 // Heat bonus halved, base pattern and vent halving unchanged.
 p.battle={id:'furnace-king',hp:1050,max:1050,phase:1,turn:0};
 heatCombat.start();
 for(let t=1;t<=3;t++)heatCombat.enemyAttack(p,'furnace-king',t,'attack',28);
 assert.equal(heatCombat.currentHeat(),3);assert.equal(heatCombat.heatBonus(p),5); // ceil(9/2)
 assert.equal(heatCombat.enemyAttack(p,'furnace-king',4,'attack',28),28+5);
 // Without the cloak the full bonus applies (king still beatable, tested above).
 awardGear(s,'ring-cloak');assert.equal(heatCombat.heatBonus(p),12);
});
test('C5 coolant warden is beatable at Lv14 and optional for the king',()=>{
 const w=heatBattle('coolant-warden','smart');
 assert.ok(w.win&&w.turns<=10,JSON.stringify(w));
 // King remains beatable without corridor gear/XP (Lv14 floor, no grinding).
 const k=heatBattle('furnace-king','smart');
 assert.ok(k.win&&k.heals<=2,JSON.stringify(k));
});
