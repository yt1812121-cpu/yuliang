const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const next=fs.readFileSync('dist/recognition.js','utf8');
function setup(code){
 let now=0,n=0;const timers=new Map(),progress=[];
 const set=(fn,ms)=>{timers.set(++n,{fn,at:now+ms});return n;};
 const clear=id=>timers.delete(id);
 const c=vm.createContext({Promise,URL,openRecord(){},recordPage(){return''},recordFiles(){},saveDrafts(){},render(){},document:{baseURI:'https://example.test/yuliang/',querySelector:()=>({set textContent(s){progress.push(s);}})},window:{Tesseract:{}},setTimeout:set,clearTimeout:clear});
 const run=s=>vm.runInContext(s,c);
 run(code);run("ocrBusy=true;");
 const flush=async()=>{for(let i=0;i<32;i++)await Promise.resolve();};
 async function advance(until){await flush();for(;;){const task=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!task||task[1].at>until)break;now=task[1].at;timers.delete(task[0]);task[1].fn();await flush();}now=until;await flush();}
 const start=s=>{const state={};run(s).then(x=>{state.value=x},e=>{state.error=e.message});return state;};
 return {c,run,progress,advance,start,set};
}
function slow(code,mode='finish'){
 const t=setup(code);
 t.c.window.Tesseract.createWorker=(_a,_b,{logger})=>new Promise(resolve=>{
  t.set(()=>logger({status:'loading language traineddata',progress:.5}),1000);
  if(mode==='finish')t.set(()=>{logger({status:'loading language traineddata',progress:1});resolve({setParameters:async()=>{},terminate:async()=>{}})},35000);
  if(mode==='trickle')for(const i of [40,80,119])t.set(()=>logger({status:'loading language traineddata',progress:.5+i/300}),i*1000);
 });
 return [t,t.start('getOCRWorker()')];
}
(async()=>{
 let [t,s]=slow(next);await t.advance(22000);assert.equal(s.error,undefined);assert(t.progress.includes('正在加载识别字库 50%'));await t.advance(35000);assert(s.value);console.log('50% 后再等 34 秒：旧版超时，修复版初始化成功');
 [t,s]=slow(next,'stall');await t.advance(51000);assert.match(s.error,/初始化超时/);console.log('完全卡住仍退出');
 [t,s]=slow(next,'trickle');await t.advance(120000);assert.match(s.error,/初始化超时/);console.log('持续缓慢加载仍有总时限');
 {
  t=setup(next);t.run("let n=0;ocrWorker={recognize:()=>++n===1?Promise.resolve({data:{}}):new Promise(()=>{}),terminate(){}};decodeOCRImage=async()=>({});enhanceBillImage=()=>({});parseBillOCR=()=>[{amount:500}];");
  s=t.start('recognizeBill({})');await t.advance(25000);
  assert.equal(s.value[0].amount,500);
 }
 console.log('核对日期超时：旧版丢首轮，新版保留首轮');
})().catch(e=>{console.error(e);process.exitCode=1;});
