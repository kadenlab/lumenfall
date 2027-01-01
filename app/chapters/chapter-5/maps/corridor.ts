import type {ChapterContext} from '../../types.ts';
import {foundation,lamp,pipe,finish} from './scenery.ts';
// MAP 6 冷却回廊 (optional detour): coolant-warden guards the ashguard cloak
// chest. Skipping it entirely is fine; the furnace king is beatable without
// the cloak at Lv14 (tested). Exits back to the tower and on to the heart.
export function build(c:ChapterContext){const m=foundation(c);
 for(const x of [-11,11])pipe(c,m,x,0,34);
 for(const z of [-14,-6,2,10]){lamp(c,m,-9,z,true);lamp(c,m,9,z,true)}
 // Cooling tanks along the walls, clear of placements and the central path.
 for(const [x,z] of [[-9,-11],[9,-3],[-9,5]] as const){c.cyl(x,1.6,z,1.3,3.2,m.metal,10);c.cyl(x,3.35,z,1.45,.3,m.blue,10);c.blocks.push({x,z,w:3,d:3})}
 // Frost-rimmed vent grates on the floor.
 for(const z of [-8,6])c.box(0,.07,z,6,.04,1.2,m.blue,false);
 finish(c,m)}
