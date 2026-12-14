const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const key='yuliang-book-v1', backup=key+'-before-restore';
const old={transactions:[{id:'old1',title:'虚构旧账',date:'2026-12-10',amount:250,type:'expense',category:'旧分类',extra:{keep:true}}],customCategories:['旧分类']};
const raw=JSON.stringify(old),store=new Map([[key,raw]]);
let fail;
const c=vm.createContext({
 KEY:key,raw,data:old,persistedSnapshot:raw,
 seed:()=>({budget:0,opening:0,freeOpening:0,transactions:[],plannedIncome:[],receivables:[]}),
 $:()=>({hidden:false}),registerBillCategory:()=>{},go:()=>{},toast:()=>{},
 localStorage:{getItem:k=>store.get(k)??null,setItem(k,v){if(k===fail)throw Error('quota');store.set(k,v);}}
});
const run=s=>vm.runInContext(s,c);
run(fs.readFileSync('dist/backup-restore.js','utf8'));
assert.equal(run('JSON.stringify(readBookBackup(raw).transactions[0].extra)'), '{"keep":true}');
assert.equal(run('readBookBackup(raw).customCategories[0]'),'旧分类');
for(const bad of ['{','{}','{"transactions":[null]}']){c.bad=bad;assert.throws(()=>run('readBookBackup(bad)'));}
run('jsonRestoreCandidate={book:readBookBackup(\'{"transactions":[]}\')}');
for(const k of [backup,key]){fail=k;run('restoreBookBackup()');assert.equal(store.get(key),raw);assert.equal(c.data,old);}
fail=undefined;run('restoreBookBackup()');
assert.equal(store.get(backup),raw);assert.equal(JSON.parse(store.get(key)).transactions.length,0);
console.log('Passed backup validation, legacy fields and write-failure protection');
