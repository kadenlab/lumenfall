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
test('C5 three treasure IDs award exactly once and survive reload',()=>{const c=context();assert.equal(Object.keys(treasures).length,3);for(const [id,t]of Object.entries(treasures)){c.state.area=t.area;chapter.interact(c,{kind:'chest',id});const before=JSON.stringify(encode(c.state));chapter.interact(c,{kind:'chest',id});assert.equal(JSON.stringify(encode(c.state)),before)}assert.deepEqual(progress(decode(c.saved).campaign).chests,c.progress.chests)});
test('C5 enemy placement IDs exactly match definitions and ordinary turn combat is winnable',()=>{assert.deepEqual(Object.values(placements).flat().filter(p=>p.kind==='enemy').map(p=>p.id).sort(),Object.keys(chapter.enemies).sort());for(const [id,e]of Object.entries(chapter.enemies)){const c=context(),s=c.state;s.lv=14;s.hp=maxHealth(s);s.mp=134;awardGear(s,'ring-sword');awardGear(s,'ring-cloak');let hp=e.hp;for(let turn=1;turn<40&&hp>0&&s.hp>0;turn++){const cmd=id==='machine-wolf'&&turn%3===0?'guard':'attack';hp-=cmd==='attack'?17+s.lv*4+weaponBonus(s):0;if(hp>0)s.hp-=incoming(s,enemyAttack(c,id,turn,cmd,e.attack),cmd==='guard',()=>1);regenerate(s)}assert.ok(hp<=0&&s.hp>0,id);assert.ok(!e.boss)}});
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
