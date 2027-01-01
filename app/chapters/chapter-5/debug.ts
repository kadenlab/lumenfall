import type {GameState} from '../../systems/state.ts';
import {progress} from '../../systems/progression.ts';
import {awardGear} from '../../systems/gear.ts';
export const names=['Start','Lower City','Office','Conduit','Mine','Part 1 End','Tower','Cooling Corridor','Before Boss','Cleared'];
export const mapGates:Record<number,string>={1:'Lower City',2:'Office',3:'Conduit',4:'Mine',5:'Tower',6:'Cooling Corridor',7:'Before Boss'};
export function apply(s:GameState,name:string){const p=progress(s.campaign),f=p.flags;if(name==='Start')return 0;
 f.introSeen=f.furnaceFlash=true;p.defeatedEnemies=['ash-eater'];if(name==='Lower City')return 1;
 f.elnaMet=true;if(name==='Office')return 2;if(name==='Conduit')return 3;
 f.puzzleStep=3;f.passageRestored=true;p.unlockedAreas=[0,1,2,3,4];if(name==='Mine')return 4;
 f.baldoMet=f.officeRecord=f.mineRecord=f.towerClue=f.part1Complete=true;p.quests['furnace-flow']='old-tower';
 if(name==='Part 1 End')return 1;
 // Prototype entry points: Lv14 + ordinary C4 gear so the tower is playable at once.
 s.lv=Math.max(s.lv,14);awardGear(s,'ring-sword');awardGear(s,'ring-cloak');
 s.hp=100+(s.lv-1)*24;s.mp=30+(s.lv-1)*8;s.potions=Math.max(s.potions,6);s.ethers=Math.max(s.ethers,4);
 f.towerEntered=true;p.unlockedAreas=[0,1,2,3,4,5,6,7];
 if(name==='Tower')return 5;
 if(name==='Cooling Corridor'){f.corridorEntered=true;return 6}
 p.defeatedEnemies=['ash-eater','machine-wolf','lamp-moth','heat-sentry'];
 if(name==='Before Boss'){f.heartEntered=true;return 7}
 // Artificial fixture only: the real ending runs through the switchover device.
 f.switchoverDone=true;p.bosses=['furnace-king'];p.defeatedEnemies.push('furnace-king');
 p.quests['furnace-flow']='complete';p.completed=true;f.debugArtificialClear=true;return 1;
}
export const placements=()=>import('./object-config.ts');
