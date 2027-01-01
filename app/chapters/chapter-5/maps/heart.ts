import type {ChapterContext} from '../../types.ts';
import {foundation,lamp,pipe,finish} from './scenery.ts';
// MAP 7 炉心の間: furnace king arena with the switchover device at the north
// end. Rest point at the entrance side; return exit to the tower stays open.
export function build(c:ChapterContext){const m=foundation(c);
 // Furnace silhouette beyond the north wall, district lamps either side.
 c.cyl(0,10,-28,6,20,m.dark,12);c.cyl(0,20.4,-28,7,.8,m.metal,12);c.box(0,7,-21.8,4.4,6,.2,m.warm);
 for(const x of [-10,10]){c.cyl(x,5,-24,1.1,10,m.dark);c.box(x,10.4,-24,1.6,.5,1.6,m.warm)}
 for(const x of [-12,12])pipe(c,m,x,0,34);
 for(const z of [-14,-6,2,10]){lamp(c,m,-10,z,true);lamp(c,m,10,z)}
 // Distribution pipes converging on the switchover device.
 for(const x of [-6,6]){const p=c.cyl(x,.5,-13,.22,7,m.metal);p.rotation.z=Math.PI/2;c.cyl(x,1.1,-13,.16,1,m.blue)}
 c.box(0,.25,-13,5,.5,2.4,m.dark);
 // Ember channels flanking the arena, clear of placements and the path.
 for(const x of [-5,5])c.box(x,.07,-6,.7,.04,16,m.warm,false);
 finish(c,m)}
