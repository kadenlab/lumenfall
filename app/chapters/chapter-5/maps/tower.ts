import type {ChapterContext} from '../../types.ts';
import {foundation,lamp,pipe,finish} from './scenery.ts';
// MAP 5 旧分灯塔 (prototype, one district): entrance/rest at the south,
// heat-sentry tutorial in the middle, furnace king before the switchover
// device at the north end. Return exit to the lower city stays open.
export function build(c:ChapterContext){const m=foundation(c);
 // Tower silhouette beyond the north wall, district lamps either side.
 c.cyl(0,9,-27,5,18,m.dark,10);c.cyl(0,18.4,-27,5.8,.8,m.metal,10);c.box(0,6,-22.4,3.4,5,.2,m.blue);
 for(const x of [-9,9]){c.cyl(x,5,-24,1.1,10,m.dark);c.box(x,10.4,-24,1.6,.5,1.6,m.warm)}
 for(const x of [-11,11])pipe(c,m,x,0,34);
 for(const z of [-14,-6,2,10]){lamp(c,m,-9,z,true);lamp(c,m,9,z)}
 // Distribution pipes converging on the switchover device.
 for(const x of [-6,6]){const p=c.cyl(x,.5,-13,.22,7,m.metal);p.rotation.z=Math.PI/2;c.cyl(x,1.1,-13,.16,1,m.blue)}
 c.box(0,.25,-13,5,.5,2.4,m.dark);
 // Side machinery blocks, clear of every placement and the central path.
 for(const [x,z] of [[-9,-2],[9,6],[-9,14]] as const){c.box(x,.9,z,2.6,1.8,2.6,m.dark);c.box(x,1.9,z,2.7,.18,2.7,m.ash);c.blocks.push({x,z,w:2.9,d:2.9})}
 finish(c,m)}
