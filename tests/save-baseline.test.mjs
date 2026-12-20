import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh} from '../app/systems/state.ts';
import {travel} from '../app/debug/debug-actions.ts';
import {decode,encode,readSave,writeSave,swapBackup,recoverSwapJournal,SAVE_KEY,BACKUP_KEY,JOURNAL_KEY} from '../app/systems/save.ts';
import {debugStorage} from '../app/debug/gate.ts';
import {startCase,scan} from '../app/investigations/state.ts';
import {claim} from '../app/investigations/rewards.ts';

// Scenario fixtures use public transitions, then keep distinctive persisted values.
async function fixture(kind){
 let s=kind==='new'?fresh():await travel(fresh(),kind.startsWith('chapter-')?kind:'chapter-4',undefined,'Cleared');
 s.lv=15;s.hp=223;s.mp=77;s.xp=123;s.gold=789;s.potions=8;s.ethers=9;
 if(kind==='trials'||kind==='gear'){s.trials.cleared=[1,2,3,4,5];s.trials.unlockedTrials=[1,2,3,4,5];s.trials.owned=['warden','eternal'];s.trials.slots=['warden','eternal']}
 if(kind==='gear')s.gear={owned:['still-blade','ringkeeper-robes'],weapon:'still-blade',armor:'ringkeeper-robes'};
 if(kind==='investigations-progress'){startCase(s,1);scan(s,0);scan(s,1)}
 if(kind==='investigations-complete')for(let id=0;id<4;id++){startCase(s,id);for(let i=0;i<3;i++)scan(s,i);claim(s,id)}
 return s;
}
for(const kind of ['new','chapter-1','chapter-2','chapter-3','chapter-4','trials','gear','investigations-progress','investigations-complete']){
 test('stable save fixture roundtrip: '+kind,async()=>{
  const s=await fixture(kind),data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  writeSave(storage,s);const normal=data.get('lumenfall-save');
  assert.deepEqual(readSave(storage),s);
  const debug=structuredClone(s);debug.gold++;writeSave(debugStorage(storage),debug);
  assert.deepEqual(readSave(debugStorage(storage)),debug);assert.equal(data.get('lumenfall-save'),normal);
 });
}
test('legacy Chapter 3 completion without investigation/gear namespaces preserves story and inventory',async()=>{
 const s=await fixture('chapter-3');delete s.investigations;delete s.gear;
 const n=decode(JSON.stringify(encode(s)));
 assert.deepEqual(n.campaign.chapters,s.campaign.chapters);
 assert.ok(n.campaign.unlockedChapters.includes('chapter-4'));
 for(const k of ['lv','xp','gold','hp','mp','potions','ethers'])assert.equal(n[k],s[k]);
});

// Swap atomicity: a journal of before/after snapshots guards the two writes.
function swapFixture(fail){
 const current=JSON.stringify(encode(fresh()));
 const older=fresh();older.gold=111;const backup=JSON.stringify(encode(older));
 const data=new Map([[SAVE_KEY,current],[BACKUP_KEY,backup]]);
 let failing=fail;
 const storage={
  getItem:k=>data.get(k)??null,
  setItem:(k,v)=>{if(failing?.(k,v))throw Error('injected write failure');data.set(k,v)},
  removeItem:k=>{if(failing?.(k,null))throw Error('injected write failure');data.delete(k)},
 };
 return {current,backup,data,storage,heal:()=>{failing=null}};
}
test('swap backup succeeds and leaves no journal',()=>{
 const f=swapFixture(null);
 swapBackup(f.storage);
 assert.equal(f.data.get(SAVE_KEY),f.backup);
 assert.equal(f.data.get(BACKUP_KEY),f.current);
 assert.equal(f.data.has(JOURNAL_KEY),false,'journal removed after normal swap');
});
test('second swap write failure rolls back both records and clears journal',()=>{
 let failed=false;
 const f=swapFixture((k,v)=>{if(!failed&&k===BACKUP_KEY&&v===f.current){failed=true;return true}return false});
 assert.throws(()=>swapBackup(f.storage),/今の記録はそのままです/);
 assert.equal(failed,true,'second write was attempted');
 assert.equal(f.data.get(SAVE_KEY),f.current,'current record restored');
 assert.equal(f.data.get(BACKUP_KEY),f.backup,'backup record restored');
 assert.equal(f.data.has(JOURNAL_KEY),false,'journal cleared after rollback');
});
test('journal write failure aborts swap without changing either record',()=>{
 const f=swapFixture(k=>k===JOURNAL_KEY);
 assert.throws(()=>swapBackup(f.storage),/今の記録はそのままです/);
 assert.equal(f.data.get(SAVE_KEY),f.current);
 assert.equal(f.data.get(BACKUP_KEY),f.backup);
 assert.equal(f.data.has(JOURNAL_KEY),false);
});
test('rollback failure keeps journal and next startup recovery restores both records',()=>{
 const f=swapFixture((k,v)=>(k===BACKUP_KEY&&v===f.current)||(k===SAVE_KEY&&v===f.current));
 assert.throws(()=>swapBackup(f.storage),/次回起動時に記録の復旧を試みます/);
 assert.equal(f.data.get(SAVE_KEY),f.backup,'mixed state before recovery');
 assert.equal(f.data.get(BACKUP_KEY),f.backup,'mixed state before recovery');
 assert.equal(f.data.has(JOURNAL_KEY),true,'journal kept for recovery');
 f.heal();
 assert.equal(recoverSwapJournal(f.storage),true);
 assert.equal(f.data.get(SAVE_KEY),f.current,'startup recovery restores current');
 assert.equal(f.data.get(BACKUP_KEY),f.backup,'startup recovery restores backup');
 assert.equal(f.data.has(JOURNAL_KEY),false,'journal cleared after recovery');
 assert.equal(recoverSwapJournal(f.storage),false,'no journal is a no-op');
});
test('debug swap uses debug keys including journal and never touches normal save',()=>{
 const f=swapFixture(null);
 const normalJournal='normal-journal-sentinel';
 f.data.set(JOURNAL_KEY,normalJournal);
 const debugCurrent=JSON.stringify(encode(Object.assign(fresh(),{gold:222})));
 const debugOlder=fresh();debugOlder.gold=333;const debugBackup=JSON.stringify(encode(debugOlder));
 f.data.set('lumenfall-debug-save',debugCurrent);
 f.data.set('lumenfall-debug-save-backup',debugBackup);
 swapBackup(debugStorage(f.storage));
 assert.equal(f.data.get('lumenfall-debug-save'),debugBackup);
 assert.equal(f.data.get('lumenfall-debug-save-backup'),debugCurrent);
 assert.equal(f.data.has('lumenfall-debug-save-swap-journal'),false,'debug journal cleared');
 assert.equal(f.data.get(SAVE_KEY),f.current,'normal save untouched');
 assert.equal(f.data.get(BACKUP_KEY),f.backup,'normal backup untouched');
 assert.equal(f.data.get(JOURNAL_KEY),normalJournal,'normal journal untouched');
});
