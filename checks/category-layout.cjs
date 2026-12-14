const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),XLSX=require('../dist/vendor/xlsx.full.min.js');
const fields={},storage={};const c=vm.createContext({Intl,Date,XLSX,localStorage:{getItem:k=>storage[k]||null,setItem:(k,v)=>storage[k]=v},document:{querySelector:s=>fields[s],addEventListener:()=>{}},window:{XLSX,addEventListener:()=>{}},structuredClone,console,Promise});const run=s=>vm.runInContext(s,c);
for(const f of ['app','interface','calendar','reports','spreadsheet','recognition','budget-period','detail-reports','natural']){let s=fs.readFileSync('dist/'+f+'.js','utf8');run(s.replace(/^render\(\);?\s*$/gm,''));}
run(`TODAY='2026-12-08';data=seed();data.opening=1000;data.budget=1000;render=()=>{};closeSheet=()=>{};toast=()=>{};sheet=(title,content)=>{globalThis.lastSheet=content;};`);
run(`var testRows=[['账单日期','记账分类','分类子类','收支类型','备注','金额'],['2026-12-06','餐饮','早中晚餐','支出','示例午餐',25],['2026-12-06','购物','服饰运动','支出','示例衣服',80],['2026-12-06','自定义','自定义子类','支出','示例',10],['2026-12-06','旅行','酒店住宿','支出','示例住宿',100]];var result=spreadsheetDrafts(testRows,0,spreadsheetMapping(testRows[0]));`);
assert.equal(run('result.list[0].subcategory'),'早中晚餐');assert.equal(run('result.list[1].subcategory'),'服饰运动');assert.equal(run('result.list[2].category'),'自定义');assert.equal(run("draftForm(result.list[0],0).includes('早中晚餐</option>')"),true);assert.equal(run("result.list[3].tags.includes('旅行')"),true);assert.equal(run('result.list[3].category'),'住房');
assert.equal(run("categoryParts({category:'约稿',type:'income',title:'约稿'}).main"),'额外收入','legacy natural language income remains mapped');
run(`data.transactions=result.list;selected=new Set([result.list[0].id,result.list[1].id]);selecting=true;var beforeCash=balance();var beforeBudget=remaining();batchCategory();`);
assert.equal(run('lastSheet.includes("savedBatchMain")&&lastSheet.includes("savedBatchSub")'),true);
fields['#savedBatchMain']={value:'餐饮'};fields['#savedBatchSub']={value:'咖啡奶茶'};fields['#savedBatchTag']={value:''};run('applySavedBatch()');
assert.equal(run('data.transactions[0].subcategory'),'咖啡奶茶');assert.equal(run('data.transactions[1].subcategory'),'咖啡奶茶');assert.equal(run('data.transactions[2].category'),'自定义');assert.equal(run('balance()===beforeCash&&remaining()===beforeBudget'),true);
assert.equal(JSON.parse(storage['yuliang-book-v1']).transactions[1].subcategory,'咖啡奶茶');
run("var saved=JSON.parse(localStorage.getItem(KEY));delete expenseTree['自定义'];saved.transactions.forEach(registerBillCategory);");assert.equal(run("expenseTree['自定义'].includes('自定义子类')"),true);
run("selected=new Set([data.transactions[0].id]);selecting=true");assert.equal(run('ledgerPage().includes("批量分类")'),false);assert.equal(run('ledgerPage().includes("batchCategory()")'),true);assert.match(run('row(data.transactions[0])'), /aria-checked="true"/);
console.log('Passed synthetic import categories, batch subset edits, persistence and unchanged totals');
