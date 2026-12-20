import {validateGear} from './gear.ts';
import {migrateTrials,maxHealth} from '../trials/state.ts';
import {migrateChapterUnlocks} from './chapter-unlocks.ts';
import {fresh} from './state.ts';
import type {GameState} from './state.ts';
import {migrateV1} from '../chapters/chapter-1/migrate.ts';
export const SAVE_VERSION=2, SAVE_KEY='lumenfall-save', LEGACY_KEY='lumenfall-v1', BACKUP_KEY='lumenfall-save-backup', JOURNAL_KEY='lumenfall-save-swap-journal';
export function encode(s:GameState){const {campaign,area,x,z,time,...player}=s;return {version:SAVE_VERSION,campaign,location:{area,x,z},player,playTime:time}}
function validObject(v:any){return v&&typeof v==='object'&&!Array.isArray(v)}
export function decode(raw:string):GameState{
 const d=JSON.parse(raw);if(d?.version> SAVE_VERSION)throw Error('この記録は新しいバージョンで作成されています');
 let s:GameState;
 if(d?.version===1)s=migrateV1(d);
 else if(d?.version===2){
 if(!validObject(d.campaign)||!validObject(d.player)||!validObject(d.location))throw Error('記録が破損しています');
 s={...fresh(),...d.player,...d.location,time:d.playTime,campaign:d.campaign};
 }else throw Error('対応していない記録です');
 const c=s.campaign;if(typeof c.currentChapter!=='string'||!Array.isArray(c.completedChapters)||!Array.isArray(c.unlockedChapters)||!validObject(c.chapters)||!c.chapters[c.currentChapter])throw Error('チャプター記録が破損しています');
 for(const p of Object.values(c.chapters)){if(!validObject(p)||!validObject(p.flags)||!validObject(p.quests)||!['bosses','defeatedEnemies','chests','unlockedAreas'].every(k=>Array.isArray((p as any)[k])))throw Error('進行記録が破損しています')}
 for(const key of ['area','x','z','hp','mp','lv','xp','gold','potions','ethers','time'] as const)if(!Number.isFinite(s[key]))throw Error('ステータスの記録が破損しています');
 validateGear(s);migrateTrials(s);migrateChapterUnlocks(s);s.lv=Math.max(1,Math.min(999,Math.floor(s.lv)));s.hp=Math.max(1,Math.min(maxHealth(s),s.hp));s.mp=Math.max(0,Math.min(30+(s.lv-1)*8,s.mp));
 for(const k of ['xp','gold','potions','ethers'] as const)s[k]=Math.max(0,Math.floor(s[k]));s.x=Math.max(-21,Math.min(21,s.x));s.z=Math.max(-21,Math.min(21,s.z));s.sword=!!s.sword;s.armor=!!s.armor;return s;
}
export function readSave(storage:Pick<Storage,'getItem'>){const raw=storage.getItem(SAVE_KEY)??storage.getItem(LEGACY_KEY);if(!raw)throw Error('読み込める記録がありません');return decode(raw)}
export const RECOVERY_PENDING='記録の復旧が完了していないため保存できません。「復旧を再試行」してください';
export function writeSave(storage:Pick<Storage,'getItem'|'setItem'>,s:GameState){if(hasPendingSwapJournal(storage))throw Error(RECOVERY_PENDING);storage.setItem(SAVE_KEY,JSON.stringify(encode(s)))}
export function hasSave(storage:Pick<Storage,'getItem'>){return !!(storage.getItem(SAVE_KEY)||storage.getItem(LEGACY_KEY))}
export function hasBackup(storage:Pick<Storage,'getItem'>){return !!storage.getItem(BACKUP_KEY)}
export function backupSave(storage:Pick<Storage,'getItem'|'setItem'|'removeItem'>){recoverSwapJournal(storage);const raw=storage.getItem(SAVE_KEY)??storage.getItem(LEGACY_KEY);if(raw)storage.setItem(BACKUP_KEY,raw);return !!raw}
// Swap journal: before/after snapshots of the three save keys, written before
// swapping so a failed write can roll back immediately or on next startup.
type RawSave={save:string|null,legacy:string|null,backup:string|null};
type SwapStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const UNCHANGED='前の記録を復元できませんでした。今の記録はそのままです';
const RECOVER_LATER='前の記録を復元できませんでした。次回起動時に記録の復旧を試みます';
function snapshot(storage:SwapStorage):RawSave{return {save:storage.getItem(SAVE_KEY),legacy:storage.getItem(LEGACY_KEY),backup:storage.getItem(BACKUP_KEY)}}
function sameRaw(a:RawSave,b:RawSave){return a.save===b.save&&a.legacy===b.legacy&&a.backup===b.backup}
function writeRaw(storage:SwapStorage,key:string,value:string|null){if(value===null)storage.removeItem(key);else storage.setItem(key,value)}
function restoreRaw(storage:SwapStorage,raw:RawSave){const cur=snapshot(storage);if(cur.backup!==raw.backup)writeRaw(storage,BACKUP_KEY,raw.backup);if(cur.save!==raw.save)writeRaw(storage,SAVE_KEY,raw.save);if(cur.legacy!==raw.legacy)writeRaw(storage,LEGACY_KEY,raw.legacy)}
function validRaw(v:any):v is RawSave{return validObject(v)&&[v.save,v.legacy,v.backup].every(x=>x===null||typeof x==='string')}
// A journal that still needs recovery blocks normal saves: writing progress
// now would be rolled back by the next startup recovery. A done marker only
// needs cleanup, so it never blocks.
export function hasPendingSwapJournal(storage:Pick<Storage,'getItem'>){
 // Only a missing key means no journal; an empty string is a corrupt journal.
 const raw=storage.getItem(JOURNAL_KEY);if(raw===null)return false;
 try{const journal=JSON.parse(raw);return !(journal?.version===1&&journal.done===true)}catch{return true}
}
export function recoverSwapJournal(storage:SwapStorage){
 const raw=storage.getItem(JOURNAL_KEY);if(raw===null)return false;
 let journal:any;try{journal=JSON.parse(raw)}catch{throw Error(RECOVER_LATER)}
 if(journal?.version!==1||!(journal.done===true||(validRaw(journal.before)&&validRaw(journal.after))))throw Error(RECOVER_LATER);
 if(journal.done===true){try{storage.removeItem(JOURNAL_KEY)}catch{}return true}
 const cur=snapshot(storage);if(!sameRaw(cur,journal.before)&&!sameRaw(cur,journal.after))restoreRaw(storage,journal.before);
 try{storage.removeItem(JOURNAL_KEY)}catch{
  // Records are consistent again; if the journal itself cannot be removed,
  // downgrade it to a done marker so later saves are not rolled back.
  try{storage.setItem(JOURNAL_KEY,JSON.stringify({version:1,done:true}))}catch{throw Error(RECOVER_LATER)}
 }
 return true;
}
export function swapBackup(storage:SwapStorage){
 try{recoverSwapJournal(storage)}catch{throw Error(RECOVER_LATER)}
 const before=snapshot(storage);
 if(!before.backup)throw Error('復元できる記録がありません');
 try{decode(before.backup)}catch{throw Error(UNCHANGED)}
 const current=before.save??before.legacy;
 const after:RawSave={save:before.backup,legacy:before.legacy,backup:current};
 try{storage.setItem(JOURNAL_KEY,JSON.stringify({version:1,before,after}))}catch{throw Error(UNCHANGED)}
 let swapped=false;
 try{
  storage.setItem(SAVE_KEY,before.backup);
  writeRaw(storage,BACKUP_KEY,current);
  swapped=true;
  storage.removeItem(JOURNAL_KEY);
 }catch{
  if(swapped){
   // Swap itself landed; only journal cleanup failed. Mark the journal done
   // so next startup just clears it instead of rolling the swap back.
   try{storage.setItem(JOURNAL_KEY,JSON.stringify({version:1,done:true}));try{storage.removeItem(JOURNAL_KEY)}catch{}return}catch{}
  }
  try{restoreRaw(storage,before)}catch{throw Error(RECOVER_LATER)}
  try{storage.removeItem(JOURNAL_KEY)}catch{try{storage.setItem(JOURNAL_KEY,JSON.stringify({version:1,done:true}))}catch{}}
  throw Error(UNCHANGED);
 }
}
