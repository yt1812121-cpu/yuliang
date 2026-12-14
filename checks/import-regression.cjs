'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),XLSX=require('../dist/vendor/xlsx.full.min.js');
const KEY='yuliang-book-v1',storage=new Map(),fields={};
const oldBill={id:'legacy-fixture',title:'虚构旧账单',amount:900,date:'2026-01-01',category:'通讯',subcategory:'话费',pool:'daily',type:'expense',account:'微信',tags:['虚构旧标签'],extra:'preserve'};
const original={budget:500,opening:1000,freeOpening:0,transactions:[oldBill],plannedIncome:[],receivables:[]};storage.set(KEY,JSON.stringify(original));
function context(){const c=vm.createContext({Intl,Date,XLSX,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},document:{querySelector:s=>fields[s],addEventListener:()=>{}},window:{XLSX,addEventListener:()=>{},scrollTo:()=>{}},structuredClone,console,Promise});const run=s=>vm.runInContext(s,c);for(const file of ['app','interface','calendar','reports','spreadsheet','recognition','budget-period','detail-reports','natural'])run(fs.readFileSync('dist/'+file+'.js','utf8').replace(/^render\(\);?\s*$/gm,''));run(`render=()=>{};closeSheet=()=>{};go=p=>{page=p;};toast=message=>{globalThis.notice=message;};sheet=(title,content)=>{globalThis.sheetTitle=title;globalThis.sheetContent=content;};`);return {c,run};}
const {c,run}=context();assert.equal(storage.get(KEY),JSON.stringify(original),'Startup must not rewrite or clear old data');
const headers=['账单日期','记账分类','分类子类','收支类型','备注','金额'];
const rows=[headers,['2026-01-02','餐饮','早中晚餐','支出','虚构短账单',11],['2026-01-02','购物','虚构自定义子类','支出','虚构长账单名称用于布局验证'.repeat(12),22],['2026-01-02','虚构自定义主类','虚构子类','支出','虚构保留项',33]];
function fileFor(values,name='synthetic.xlsx'){const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(values),'虚构测试');const bytes=XLSX.write(book,{type:'buffer',bookType:'xlsx'});return {name,type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',size:bytes.length,arrayBuffer:async()=>bytes};}
function parse(values){c.rows=values;return JSON.parse(run('JSON.stringify(spreadsheetDrafts(rows,0,spreadsheetMapping(rows[0])))'));}
(async()=>{
 c.testFile=fileFor(rows);run('drafts=[freshDraft()]');await run('recordFiles([testFile])');assert.equal(run('drafts.length'),3);assert.equal(run('drafts[0].subcategory'),'早中晚餐');assert.equal(run('drafts[2].category'),'虚构自定义主类');assert.equal(run('data.transactions.length'),1,'Import stages drafts, never saves automatically');
 run('saveDrafts()');assert.equal(run('data.transactions.length'),4);assert.equal(storage.get(KEY).includes('legacy-fixture'),true);
 // Manually picked duplicates remain selected and are saved as picked.
 run('drafts=[freshDraft()]');await run('recordFiles([testFile])');assert.equal(run('drafts.length'),3);assert.equal(run('drafts.every(t=>t.checked&&t.duplicate)'),true);run('saveDrafts()');assert.equal(run('data.transactions.length'),7);
 const noSub=parse([['日期','主分类','名称','金额'],['2026-01-02','购物','虚构无子类',1]]);assert.equal(noSub.list[0].category,'购物');assert.equal(noSub.list[0].subcategory,'');
 const childOnly=parse([['日期','子分类','名称','金额'],['2026-01-02','咖啡奶茶','虚构饮品',2]]);assert.equal(childOnly.list[0].category,'餐饮');assert.equal(childOnly.list[0].subcategory,'咖啡奶茶');
 const unmatchedChild=parse([['日期','子分类','名称','金额'],['2026-01-02','虚构无法匹配子类','虚构保留子类',3]]);assert.equal(unmatchedChild.list[0].category,'其他');assert.equal(unmatchedChild.list[0].subcategory,'虚构无法匹配子类');
 const noCategory=parse([['日期','名称','金额'],['2026-01-02','虚构无分类',4]]);assert.equal(noCategory.list[0].category,'其他');
 assert.equal(run(`spreadsheetMapping([' 账单\\n日期 ','一级分类','二级分类','金额（元）']).date`),0);assert.equal(run(`spreadsheetMapping(['账单日期','一级分类','二级分类','金额（元）']).amount`),3);
 c.unknownRows=[['日期','名称','金额','类别说明','明细说明'],['2026-01-03','虚构映射',5,'虚构映射主类','虚构映射子类']];c.unmatched=fileFor(c.unknownRows,'unmatched.xlsx');run('drafts=[freshDraft()]');await run('recordFiles([unmatched])');assert.equal(run('sheetTitle'),'导入表格');assert.equal(run('drafts[0].amount'),0,'Unmatched headers must wait for user mapping');
 for(const [name,value] of Object.entries({date:0,title:1,amount:2,category:3,subcategory:4,type:-1}))fields['#spreadsheet-'+name]={value:String(value)};
 run('confirmSpreadsheet()');assert.equal(run('drafts[0].category'),'虚构映射主类');assert.equal(run('drafts[0].subcategory'),'虚构映射子类');
 c.missing=fileFor([['名称','主分类'],['虚构缺必要列','餐饮']],'missing.xlsx');const beforeInvalid=run('JSON.stringify(data.transactions)');await run('recordFiles([missing])');for(const key of ['date','amount','title','type','category','subcategory'])fields['#spreadsheet-'+key]={value:'-1'};run('confirmSpreadsheet()');assert.equal(run('notice'),'请选择不同的日期列和金额列');assert.equal(run('JSON.stringify(data.transactions)'),beforeInvalid);
 // Change exactly two stored bills; then load every script again from saved storage.
 run(`selected=new Set(data.transactions.slice(0,2).map(t=>t.id));var untouched=JSON.stringify(data.transactions.filter(t=>!selected.has(t.id)));var cashBefore=balance();var budgetBefore=remaining();`);
 fields['#savedBatchMain']={value:'餐饮'};fields['#savedBatchSub']={value:'咖啡奶茶'};fields['#savedBatchTag']={value:''};run('applySavedBatch()');assert.equal(run('JSON.stringify(data.transactions.slice(2))'),run('untouched'));assert.equal(run('balance()===cashBefore&&remaining()===budgetBefore'),true);
 const reloaded=context().run;assert.equal(reloaded('data.transactions[0].subcategory'),'咖啡奶茶');assert.equal(reloaded('data.transactions[1].subcategory'),'咖啡奶茶');assert.equal(reloaded('data.transactions.length'),7);assert.equal(JSON.stringify(JSON.parse(storage.get(KEY)).transactions.find(t=>t.id==='legacy-fixture')),JSON.stringify(oldBill));
 // Existing one-sentence flow still stages and saves normally.
 fields['#sharedText']={value:'虚构午餐25元'};run('drafts=[freshDraft()]');run('parseShared(true)');assert.equal(run('drafts[0].amount'),2500);run('saveDrafts()');assert.equal(run('data.transactions.length'),8);
 console.log('Passed synthetic XLSX entry/save, missing/unmatched columns, manual duplicate policy, batch subset and refresh persistence, old data/key and one-sentence flow');
})().catch(error=>{console.error(error);process.exitCode=1;});
