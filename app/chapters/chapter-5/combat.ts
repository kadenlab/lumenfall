import type {ChapterContext} from '../types.ts';
import {damage as baseDamage,enemyAttack as baseAttack,status as baseStatus,enemyLabel as baseLabel} from './enemy-config.ts';

// Furnace heat (prototype): battle-local state only, never saved.
// Heat rises by 1 after every enemy action (cap 5) and adds heat*3 raw damage.
// The vent command (分灯弁を開く) resets heat and halves that turn's enemy raw
// damage. Venting at low heat (1-2) exposes the core for +25% on the next
// damaging attack. Venting at high heat (>=3, 高炉熱) is the rewarding play:
// the next damaging attack deals +75% and a distribution membrane halves the
// next big hit (pattern >= 50) after the vent turn. The vent's own halving
// and the membrane's halving never stack on the same hit: if the vent is
// opened while a membrane is up, only the vent halving applies that turn and
// the membrane stays up for a later big hit. Vent spam therefore stays
// weak (it only ever vents at heat 1), while reading the gauge and waiting
// for high heat beats guard-only play in both turns and heals (tested).
// Guard still quarters incoming damage via the shared incoming() rule, so
// reading the telegraph and guarding the big hit is the other half of the loop.
export const heatEnemies=['heat-sentry','coolant-warden','furnace-king'];
export const HIGH_HEAT=3;
export type HeatFight={heat:number;exposed:number;membraneFrom:number};
export const createFight=():HeatFight=>({heat:0,exposed:0,membraneFrom:-1});
let fight=createFight();
export function start(){fight=createFight()}
export const currentHeat=()=>fight.heat;
export const isExposed=()=>fight.exposed>0;
export const exposedBonus=()=>fight.exposed;
export const hasMembrane=()=>fight.membraneFrom>=0;
// 耐熱の外套 (optional MAP 6 reward) halves the heat bonus only; the base
// pattern, vent/membrane halving and healing are unchanged.
export const heatBonus=(c:ChapterContext)=>c.state.gear?.armor==='ashguard-cloak'?Math.ceil(fight.heat*3/2):fight.heat*3;

// Raw enemy damage before armor/guard. King: 4-action cycle
// normal / telegraph / big / normal; phase 2 adds +4 (big +8).
// Sentry (tutorial): 3-action cycle normal / telegraph / big.
export function pattern(id:string,turn:number,phase=1){
 if(id==='furnace-king'){const base=[28,28,16,88][turn%4];return base+(phase===2?(turn%4===3?8:4):0)}
 if(id==='heat-sentry')return [54,26,14][turn%3];
 if(id==='coolant-warden')return [56,27,14][turn%3];
 return 0;
}
export function commands(c:ChapterContext){
 if(!c.battle||!heatEnemies.includes(c.battle.id))return [];
 const label=fight.heat>=HIGH_HEAT
  ?'分灯弁を開く<small>高炉熱！ 次の攻撃 +75%・次の大技を半減する膜</small>'
  :'分灯弁を開く<small>炉熱を逃がし、次の攻撃 +25%（炉熱3以上で強化）</small>';
 return [{id:'vent',label,disabled:fight.heat===0}];
}
export function onCommand(c:ChapterContext,id:string,turn:number,cmd:string){
 if(cmd!=='vent'||!heatEnemies.includes(id))return;
 const high=fight.heat>=HIGH_HEAT;
 fight.heat=0;fight.exposed=high?.75:.25;
 if(high)fight.membraneFrom=turn;
 c.burst(0,2,-6,high?'#ffd9a5':'#a5d9e8',high?90:60);
}
export function damage(c:ChapterContext,id:string,turn:number,cmd:string,base:number){
 if(heatEnemies.includes(id)&&base>0&&fight.exposed>0){const bonus=fight.exposed;fight.exposed=0;return Math.round(base*(1+bonus))}
 return baseDamage(c,id,turn,cmd,base);
}
export function enemyAttack(c:ChapterContext,id:string,turn:number,cmd:string,base:number){
 if(!heatEnemies.includes(id))return baseAttack(c,id,turn,cmd,base);
 const basePattern=pattern(id,turn,c.battle?.phase??1);
 let raw=basePattern+heatBonus(c);
 const ventHalved=cmd==='vent';
 if(ventHalved)raw=Math.ceil(raw/2);
 // Halving applies once per hit: the membrane covers the next big hit after
 // the turn it was raised, but if the vent is opened again while it is up,
 // the vent's halving is the one that applies and the membrane is NOT
 // consumed, so it still covers a later big hit.
 if(!ventHalved&&fight.membraneFrom>=0&&turn>fight.membraneFrom&&basePattern>=50){raw=Math.ceil(raw/2);fight.membraneFrom=-1}
 fight.heat=Math.min(5,fight.heat+1);
 return raw;
}
export function status(c:ChapterContext,id:string,turn:number){
 if(!heatEnemies.includes(id))return baseStatus(c,id,turn);
 const next=turn+1;
 const forecast=id==='furnace-king'
  ?(next%4===3?'炉心が白熱する。次の大技は防御！':next%4===2?'炉心が息を吸う。次は予告、その次に大技。':'炉心の腕がうなる。通常攻撃に備える。')
  :(next%3===0?'番犬の喉が光る。次の大技は防御！':next%3===2?'番犬が身を低くする。次は予告、その次に大技。':'炉熱の爪。熱が溜まるほど重くなる。');
 const gauge='●'.repeat(fight.heat)+'○'.repeat(5-fight.heat);
 const ventHint=fight.heat>=HIGH_HEAT?'高炉熱！ 今弁を開くと次の攻撃 +75%＋大技半減の膜':'炉熱3以上で弁が強化される';
 const state=[fight.exposed>0?`核が露出中！ 次の攻撃 +${Math.round(fight.exposed*100)}%`:'',fight.membraneFrom>=0?'分灯の膜：次の大技を半減（弁の半減と重ならない）':''].filter(Boolean).join('／');
 return `炉熱 ${gauge}（攻撃 +${heatBonus(c)}）${ventHint}${state?'／'+state:''}<br>${forecast}`;
}
export function enemyLabel(c:ChapterContext,id:string,turn:number){
 if(id==='furnace-king')return turn%4===3?'炉心崩落！':turn%4===2?'炉心が息を吸う！':'灰燼の腕！';
 if(id==='heat-sentry')return turn%3===0?'炉熱の咆哮！':turn%3===2?'番犬が身を低くする！':'炉熱の爪！';
 if(id==='coolant-warden')return turn%3===0?'冷却管の破裂！':turn%3===2?'守り手が管を締める！':'冷却管の打撃！';
 return baseLabel(c,id,turn);
}
export function onPhase(c:ChapterContext){
 if(c.battle?.id==='furnace-king')c.burst(0,3,-8,'#ffb465',120);
}
