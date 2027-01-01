import type {Chapter} from '../types.ts';
import {progress,unlockArea} from '../../systems/progression.ts';
import {formallyCompleted} from '../../systems/chapter-access.ts';
import {maps} from './map-config.ts';
import {height,walkable} from './terrain.ts';
import {canEnter,cityOpen,respawnPoint,flags,syncQuest} from './state.ts';
import {begin,goal,interact,action,bossVictory} from './events.ts';
import {hud,modalUI,endingUI} from './ui.ts';
import {enemies} from './enemy-config.ts';
import * as combat from './combat.ts';
import {paintSprite} from './sprites.ts';
const chapter:Chapter={id:'chapter-5',title:'Chapter 5 — 灰に沈む灯',unlockNext:[],maps,enemies,paintSprite,combat,
 start:{area:0,x:0,z:16},returnTo:{area:1,x:0,z:16},respawn:{area:1,x:0,z:16},respawnFor:s=>respawnPoint(s),entry:area=>({...maps[area].spawn}),
 initialize(s){if(!formallyCompleted(s,'chapter-4'))throw Error('Chapter 4の正式クリアが必要です');progress(s.campaign).quests['furnace-flow']??='arrival';unlockArea(s.campaign,0)},
 normalize(s){if(!canEnter(s,s.area))s.area=s.area>=5&&cityOpen(s)?1:0;if(!walkable(s,s.x,s.z))Object.assign(s,maps[s.area].spawn)},
 height,walkable,hasCompanion:()=>true,vegetation:()=>false,goal,begin,
 enter(c){unlockArea(c.state.campaign,c.state.area);if(c.state.area===5)flags(c.state).towerEntered=true;if(c.state.area===6)flags(c.state).corridorEntered=true;if(c.state.area===7)flags(c.state).heartEntered=true;syncQuest(c.state);c.save()},
 interact,action,hud,modalUI,endingUI,objectVisibleInGuide:(c,o)=>o.id!=='tower'||!!flags(c.state).part1Complete,
 onBossVictory:bossVictory,onEnding:()=>{},onDefeat(c){c.talk('ミナ',c.state.area>=5?['分灯塔の入口まで戻れた。HP・MPは回復した。進行も宝箱も失っていないよ。予告では防御、熱が溜まったら分灯弁だね。']:cityOpen(c.state)?['下層区まで戻れた。HP・MPは回復した。進行も宝箱も失っていないよ。']:['灰喰いに押し戻された……。HP・MPは回復した。あの魔物を鎮めるまでは、街へは入れないよ。'])},onRest:()=>{},
 music:{field:[130.81,164.81,196,146.83],night:[130.81,146.83,164.81,196],battle:[146.83,220,196,246.94]},effects:{phaseFog:'#30252b',phaseDensity:.02,phaseSun:'#edbc8b'}
};export default chapter;
