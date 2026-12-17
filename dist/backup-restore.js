'use strict';
const beforeRestoreKey=KEY+'-before-restore';
let jsonRestoreCandidate=null;

function readBookBackup(raw){
 const book=JSON.parse(raw.replace(/^\uFEFF/,''));
 const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
 const cents=value=>Number.isSafeInteger(value)&&value>=0;
 const date=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
  new Date(value+'T12:00:00Z').toJSON()?.slice(0,10)===value;
 const id=value=>typeof value==='string'&&/^[a-z0-9_.:-]+$/i.test(value);
 const fail=()=>{throw Error('文件不是有效的余量账本备份');};
 if(!object(book)||!Array.isArray(book.transactions))fail();
 const seen=new Set();
 for(const bill of book.transactions){
  if(!object(bill)||!id(bill.id)||seen.has(bill.id)||!date(bill.date)||
   typeof bill.title!=='string'||!cents(bill.amount)||!['income','expense'].includes(bill.type))fail();
  seen.add(bill.id);
  for(const key of ['category','subcategory','account','location','note']){
   if(bill[key]!==undefined&&typeof bill[key]!=='string')fail();
  }
  if(bill.tags===undefined)bill.tags=[];
  if(!Array.isArray(bill.tags)||bill.tags.some(tag=>typeof tag!=='string'))fail();
  if(bill.allocations!=null&&(!Array.isArray(bill.allocations)||
   bill.allocations.some(a=>!object(a)||!date(a.date)||!cents(a.amount))))fail();
  if(bill.attachments!=null&&(!Array.isArray(bill.attachments)||
   bill.attachments.some(a=>!object(a)||typeof a.name!=='string'||typeof a.url!=='string'||
    !/^data:image\/(?:png|jpeg|jpg|webp|gif|bmp|heic|heif|avif|tiff|x-icon);base64,[\w+/=\s]+$/i.test(a.url))))fail();
 }
 const defaults=seed();
 for(const key of ['plannedIncome','receivables']){
  if(book[key]===undefined)book[key]=defaults[key];
  if(!Array.isArray(book[key])||book[key].some(item=>!object(item)||!id(item.id)||
   typeof item.title!=='string'||!cents(item.amount)||!date(key==='plannedIncome'?item.date:item.expectedDate)))fail();
 }
 for(const key of ['budget','opening','freeOpening']){
  if(book[key]===undefined)book[key]=defaults[key];
  if(typeof book[key]!=='number'||!Number.isFinite(book[key]))fail();
 }
 for(const key of ['budgetStart','budgetEnd']){
  if(book[key]!=null&&book[key]!==''&&!date(book[key]))fail();
 }
 return book;
}

async function chooseBookBackup(input){
 const file=input.files?.[0];
 if(!file)return;
 input.value='';
 const request={};
 jsonRestoreCandidate=request;
 try{
  const book=readBookBackup(await file.text());
  if(request!==jsonRestoreCandidate||!input.isConnected||$('#overlay').hidden)return;
  jsonRestoreCandidate={book};
  sheet('确认恢复账本',`<p>已通过校验，共 <b>${book.transactions.length} 笔账单</b>。</p>
   <p>恢复会替换当前本地账本（${data.transactions.length} 笔）。确认后会先保留恢复前备份。</p>
   <button class="primary" onclick="restoreBookBackup()">确认恢复</button>
   <button class="secondary" onclick="jsonRestoreCandidate=null;backupManagement()">取消</button>`);
 }catch{
  if(request===jsonRestoreCandidate&&input.isConnected&&!$('#overlay').hidden)toast('无法读取有效的余量 JSON 备份');
 }
}

function restoreBookBackup(){
 const book=jsonRestoreCandidate?.book;
 if(!book||$('#overlay').hidden)return;
 const next=JSON.stringify(book);
 try{
  localStorage.setItem(beforeRestoreKey,localStorage.getItem(KEY)??JSON.stringify(data));
  localStorage.setItem(KEY,next);
 }catch{
  return toast('恢复失败，当前账本未变更。请检查浏览器存储空间后重试。');
 }
 jsonRestoreCandidate=null;
 data=book;
 persistedSnapshot=next;
 data.transactions.forEach(registerBillCategory);
 go('home');
 toast('账本已恢复');
}

function backupRestoreControls(){
 let previous=false;
 try{previous=localStorage.getItem(beforeRestoreKey)!==null;}catch{}
 return `<button onclick="$('#backupJsonInput').click()">从 JSON 恢复 ${icon('chevron',15)}</button>
  <input hidden id="backupJsonInput" type="file" accept=".json,application/json" onchange="chooseBookBackup(this)">
  ${previous?'<button onclick="downloadBeforeRestore()">导出恢复前备份</button>':''}`;
}

function downloadBeforeRestore(){
 const raw=localStorage.getItem(beforeRestoreKey);
 if(raw!==null)download(raw,'余量-恢复前备份.json','application/json');
}
