'use strict';
// Local editor and report presentation. Accounting helpers and the storage key stay unchanged.
let billMoreOpen=false;
const expandedBillCategories=new WeakSet();
const memoCategoryBaseline=new WeakMap();
const priorDetailRecordPage=recordPage,priorDetailHeader=header,priorDetailRender=render;
const billArgument=value=>esc(JSON.stringify(value));
const billMemo=t=>typeof t.note==='string'?t.note:typeof t.remark==='string'?t.remark:'';
function billOptions(values,value){return [...new Set(values)].map(v=>`<option ${v===value?'selected':''}>${esc(v)}</option>`).join('');}
detail=function(id){
 if(!data.transactions.some(t=>t.id===id))return;
 if(page==='record'&&recordEditing===id){closeSheet();render();return;}
 billMoreOpen=false;openRecord(id);
};
header=function(){
 if(page!=='record'||!recordEditing)return priorDetailHeader();
 $('#header').classList.remove('calendar-header','report-header');
 $('#header').innerHTML=`<button class="bill-cancel" onclick="go(recordReturn)">返回</button><span class="record-title">账单</span><span class="bill-header-space"></span>`;
};
render=function(){priorDetailRender();document.querySelector('.app').classList.toggle('detail-editor-mode',page==='record'&&!!recordEditing);};
recordPage=function(){return recordEditing?billEditor(drafts[0]):priorDetailRecordPage();};
function billChooseMain(main,i=0){
 const t=drafts[i];
 if(categoryParts(t).main!==main)t.subcategory='';
 t.category=main;t.categoryExplicit=true;
 expandBillCategories(i);
}
function billChooseSub(sub,i=0){
 const t=drafts[i];
 t.category=categoryParts(t).main;t.subcategory=sub;t.categoryExplicit=true;
 renderDraft(i);
}
function expandBillCategories(i){expandedBillCategories.add(drafts[i]);renderDraft(i);}
function billChooseType(type){
 if(drafts[0].type===type)return;
 expandedBillCategories.delete(drafts[0]);draftType(0,type);
}
function billCategoryPicker(t,i){
 registerBillCategory(t);
 const tree=t.type==='income'?incomeTree:expenseTree,{main,sub}=categoryParts(t);
 return `<section class="bill-category"><h2>主分类</h2>${billAddOption(i,'main','新增主分类')}<div class="bill-main-options">${Object.keys(tree).map(name=>`<button class="${main===name?'active':''}" aria-pressed="${main===name}" onclick="billChooseMain(${billArgument(name)},${i})">${esc(name)}</button>`).join('')}</div>${expandedBillCategories.has(t)?`<div class="bill-sub-options" aria-label="子分类">${billAddOption(i,'sub','新增子分类')}${['',...(tree[main]||[])].map(name=>`<button class="${sub===name?'active':''}" aria-pressed="${sub===name}" onclick="billChooseSub(${billArgument(name)},${i})">${esc(name||'未细分')}</button>`).join('')}</div>`:`<button class="bill-current-sub" onclick="expandBillCategories(${i})" aria-label="展开子分类">${esc(sub||'未细分')}</button>`}</section>`;
}
function setBillTitle(i,value){
 const t=drafts[i];t.title=value.trim();t.titleSource='manual';
}
function setBillMemo(i,value,input=null){
 const t=drafts[i];t.note=value;
 if(t.titleSource==='natural-note'){
  const candidate=parseNatural(value)?.title?.trim();
  if(candidate && /[\p{L}]/u.test(candidate)){
   t.title=candidate;
   const titleInput=$('#main [aria-label="账单名称"]');
   if(titleInput)titleInput.value=candidate;
  }
 }
 if(!input || t.categoryExplicit)return;
 const proposal=strongNaturalCategory(value,t.type);
 if(!memoCategoryBaseline.has(t)){
  if(!proposal)return;
  memoCategoryBaseline.set(t,{category:t.category,subcategory:t.subcategory});
 }
 const next=proposal||memoCategoryBaseline.get(t);
 if(next.category===t.category&&next.subcategory===t.subcategory)return;
 Object.assign(t,next);
 const picker=input.closest('.form-panel')?.querySelector('.bill-category');
 if(picker)picker.outerHTML=billCategoryPicker(t,i);
}
function billAllocations(t){
 if(!t.allocations?.length)return '付款当日';
 if(isMonthlyRent(t)){const totals=new Map();t.allocations.forEach(a=>totals.set(a.date.slice(0,7),(totals.get(a.date.slice(0,7))||0)+a.amount));return [...totals].sort(([a],[b])=>a.localeCompare(b)).map(([date,amount])=>`<span>${esc(date)}<b>¥${money(amount)}</b></span>`).join('');}
 return t.allocations.map(a=>`<span>${esc(a.date)}<b>¥${money(a.amount)}</b></span>`).join('');
}
function billEditor(t){
 if(!t)return '<div class="empty">账单不存在</div>';
 const related=data.receivables.filter(r=>r.sourceId===t.id||r.incomeId===t.id);
 return `<article class="bill-editor"><div class="bill-topline"><div class="bill-types">${[['expense','支出'],['income','收入']].map(([type,label])=>`<button aria-pressed="${t.type===type}" class="${t.type===type?'active':''}" onclick="billChooseType('${type}')">${label}</button>`).join('')}</div><input aria-label="账单日期" type="date" max="${TODAY}" value="${t.date}" onchange="drafts[0].date=this.value"></div>
 <label class="bill-amount"><span>¥</span>${amountInput(t,0,'账单金额',true)}</label>
 ${billCategoryPicker(t,0)}
 <label class="bill-memo">名称<input aria-label="账单名称" value="${esc(t.title)}" oninput="setBillTitle(0,this.value)"></label>
 <label class="bill-memo">备注<textarea aria-label="账单备注" rows="2" oninput="setBillMemo(0,this.value)">${esc(billMemo(t))}</textarea></label>
 ${billTagPicker(t,0)}
 <details class="bill-more" ${billMoreOpen?'open':''} ontoggle="billMoreOpen=this.open"><summary><span>更多</span><small>${t.pool==='free'?'自由':'日常'} · ${esc(t.account||'未设置账户')}</small></summary>
 <label class="record-field"><span>${t.type==='income'?'收入去向':'预算归属'}</span><select aria-label="预算归属" onchange="drafts[0].pool=this.value"><option value="daily" ${t.pool==='daily'?'selected':''}>日常</option><option value="free" ${t.pool==='free'?'selected':''}>自由</option></select></label>
 <label class="record-field"><span>账户</span><select aria-label="账户" onchange="drafts[0].account=this.value">${billOptions(['微信','支付宝','银行卡','现金',t.account||'微信'],t.account)}</select></label>
 <label class="record-field"><span>地点／路线</span><input aria-label="地点或路线" value="${esc(t.location||'')}" onchange="drafts[0].location=this.value.trim()"></label>
 ${typeof t.remark==='string'?`<label class="record-field"><span>原附注</span><input aria-label="原附注" value="${esc(t.remark)}" onchange="drafts[0].remark=this.value"></label>`:''}
 ${t.type==='expense'&&!t.externalPayment?`<div class="bill-allocation"><div><span>${isMonthlyRent(t)?'按月分配':'使用分配'}</span><button onclick="${isMonthlyRent(t)?'billRentSplit()':'draftSplit(0)'}">调整</button></div><div class="bill-allocation-values">${billAllocations(t)}</div>${t.allocations?.length?'<button class="bill-link" onclick="delete drafts[0].allocations;render()">恢复到付款日</button>':''}</div>`:''}
 ${t.externalPayment?`<label class="record-field"><span>原价</span><input aria-label="原价" type="number" min="0.01" step="0.01" value="${t.externalPayment.amount/100}" onchange="drafts[0].externalPayment.amount=Math.round(Number(this.value)*100)"></label><label class="record-field"><span>付款人</span><input aria-label="付款人" value="${esc(t.externalPayment.payer)}" onchange="drafts[0].externalPayment.payer=this.value.trim()"></label>`:''}
 ${related.length?`<div class="bill-related">${related.map(r=>`<button onclick="receivableDetail(${billArgument(r.id)})"><span>${esc(r.title)}</span><b>¥${money(r.amount)}</b><small>${r.status==='pending'?'待到账':'已到账'}</small></button>`).join('')}</div>`:''}
 ${t.type==='expense'&&!t.externalPayment?`<button class="bill-link" onclick="receivableForm(${billArgument(t.id)})">关联待收款</button>`:''}
 ${t.attachments?.length?`<div class="bill-attachments">${t.attachments.map((a,i)=>`<div><span>${esc(a.name||'附件')}</span><a href="${esc(a.url||'')}" target="_blank" rel="noopener">查看</a><button onclick="drafts[0].attachments.splice(${i},1);render()">移除</button></div>`).join('')}</div>`:''}
 </details><button class="bill-delete" onclick="billDeleteConfirm()">删除账单</button></article><div class="bill-savebar"><button class="primary" onclick="saveDrafts()">保存</button></div>`;
}
function billRentSplit(){const t=drafts[0],a=allocations(t);sheet('按月分配',`<label class="field">开始月份<input type="month" id="billRentStart" value="${a[0].date.slice(0,7)}"></label><label class="field">结束月份<input type="month" id="billRentEnd" value="${a.at(-1).date.slice(0,7)}"></label><button class="primary" onclick="billApplyRentSplit()">完成</button>`);}
function billApplyRentSplit(){try{const t=drafts[0];t.allocations=rentMonthAllocation(t.amount,$('#billRentStart').value,$('#billRentEnd').value);closeSheet();render();}catch(error){toast(error.message);}}
function billDeleteConfirm(){sheet('删除账单',`<p>删除后，这笔账单和相关分摊会一起移除。</p><button class="primary" onclick="billDeleteConfirmed()">确认删除</button><button class="bill-link" onclick="closeSheet()">保留账单</button>`);}
function billDeleteConfirmed(){const id=recordEditing,back=recordReturn;deleteEntry(id);if(!data.transactions.some(t=>t.id===id)){recordEditing=null;drafts=[];go(back==='record'?'ledger':back);}}

// Income reporting always combines both destinations; expense filtering is unchanged.
function categoryReportTransactions(type=reportKind){const range=reportRange();return data.transactions.filter(t=>t.type===type&&t.amount>0&&t.date<=TODAY&&t.date>=range.start&&t.date<=range.end&&(!reportTag||(t.tags||[]).includes(reportTag))&&(type==='income'||reportPool==='all'||t.pool===reportPool));}
function categoryColor(main){if(Object.hasOwn(reportColors,main))return reportColors[main];const colors=['#b2c4dc','#d5adc8','#b7cba3','#e1c193','#b7b3d6','#a5cfc4'];return colors[[...main].reduce((s,c)=>s+c.codePointAt(0),0)%colors.length];}
reportGroups=function(type){const map=new Map();for(const t of categoryReportTransactions(type)){const p=categoryParts(t);if(reportFocus&&reportKind===type&&p.main!==reportFocus)continue;const leaf=reportLevel==='sub'||reportFocus&&reportKind===type,key=leaf?p.main+' / '+(p.sub||'未细分'):p.main;if(!map.has(key))map.set(key,{key,main:p.main,name:leaf?p.sub||'未细分':p.main,amount:0,count:0,color:categoryColor(p.main)});const group=map.get(key);group.amount+=t.amount;group.count++;}const list=[...map.values()].sort((a,b)=>b.amount-a.amount);const counts={};list.forEach(group=>{const n=counts[group.main]||0;counts[group.main]=n+1;group.opacity=Math.max(.45,1-n*.13);});return list;};
reportBills=function(key){const list=categoryReportTransactions().filter(t=>{const p=categoryParts(t),k=reportLevel==='sub'||reportFocus?p.main+' / '+(p.sub||'未细分'):p.main;return k===key;});sheet(esc(key),list.map(t=>row(t)).join('')||'<div class="empty">暂无账单</div>');};
function ringPercent(amount,total){return total?(amount/total*100).toFixed(1)+'%':'0.0%';}
function ringPoint(radius,degrees){const angle=degrees*Math.PI/180;return [180+radius*Math.cos(angle),150+radius*Math.sin(angle)];}
function categoryRing(groups){
 const total=groups.reduce((s,g)=>s+g.amount,0),outer=106,inner=70;let angle=-90;
 const slices=groups.map(group=>{const span=group.amount/total*360,start=angle;angle+=span;return {...group,start,end:angle,mid:start+span/2,span};});
 const arcs=slices.map(group=>{const action=`selectRing('${reportKind}',${billArgument(group.key)})`,label=esc(group.name+' '+ringPercent(group.amount,total));if(slices.length===1)return `<circle role="button" tabindex="0" aria-label="${label}" onclick="${action}" onkeydown="ringKeydown(event,'${reportKind}',${billArgument(group.key)})" cx="180" cy="150" r="88" fill="none" stroke="${group.color}" stroke-width="36"/>`;const gap=Math.min(1.1,group.span*.15),a=group.start+gap,b=group.end-gap,large=b-a>180?1:0,p=ringPoint(outer,a),q=ringPoint(outer,b),r=ringPoint(inner,b),s=ringPoint(inner,a);return `<path role="button" tabindex="0" aria-label="${label}" onclick="${action}" onkeydown="ringKeydown(event,'${reportKind}',${billArgument(group.key)})" fill="${group.color}" fill-opacity="${group.opacity}" d="M${p} A${outer},${outer} 0 ${large} 1 ${q} L${r} A${inner},${inner} 0 ${large} 0 ${s} Z"/>`;}).join('');
 const sides={left:[],right:[]};slices.filter(g=>g.amount/total>=.08&&[...g.name].length<=4).slice(0,4).forEach(g=>{const p=ringPoint(122,g.mid),side=p[0]<180?'left':'right';if(sides[side].length<2)sides[side].push({...g,y:Math.max(42,Math.min(228,p[1]))});});
 const labels=Object.entries(sides).flatMap(([side,list])=>{list.sort((a,b)=>a.y-b.y);list.forEach((g,i)=>{if(i&&g.y-list[i-1].y<48)g.y=Math.min(230,list[i-1].y+48);});return list.map(g=>{const p=ringPoint(109,g.mid),left=side==='left',textX=left?63:297,lineX=left?67:293;return `<g class="ring-label"><polyline points="${p} ${left?70:290},${g.y} ${lineX},${g.y}" fill="none" stroke="${g.color}" stroke-width="1.3"/><text x="${textX}" y="${g.y-5}" text-anchor="${left?'end':'start'}"><tspan>${esc(g.name)}</tspan><tspan x="${textX}" dy="20" class="ring-label-percent">${ringPercent(g.amount,total)}</tspan></text></g>`;});}).join('');
 const selectedGroup=ringSelection?.type===reportKind?groups.find(g=>g.key===ringSelection.key):null;
 return `<figure class="category-ring"><svg data-category-ring viewBox="0 0 360 300" role="group" aria-label="${reportKind==='income'?'收入':'支出'}分类环形图">${total?arcs:'<circle cx="180" cy="150" r="88" fill="none" stroke="#efedf0" stroke-width="36"/>'}${labels}</svg><figcaption class="category-ring-center"><span>${esc(selectedGroup?.name||(reportKind==='income'?'收入':'支出'))}</span><strong>¥${money(selectedGroup?.amount??total)}</strong>${selectedGroup?`<small>${ringPercent(selectedGroup.amount,total)}</small>`:''}</figcaption></figure>`;
}
statsPage=function(){
 const list=categoryReportTransactions(),groups=reportGroups(reportKind),total=groups.reduce((s,g)=>s+g.amount,0),tags=[...new Set(data.transactions.flatMap(t=>t.tags||[]))],daily=list.filter(t=>t.pool!=='free').reduce((s,t)=>s+t.amount,0),free=list.filter(t=>t.pool==='free').reduce((s,t)=>s+t.amount,0);
 return `<section class="category-report"><div class="report-top"><button onclick="go('home')">返回</button><h1>收支统计</h1><span></span></div><div class="report-period">${[['week','周'],['month','月'],['year','年'],['all','总']].map(([period,name])=>`<button class="${reportPeriod===period?'active':''}" onclick="reportUpdate('period','${period}')">${name}</button>`).join('')}</div><div class="report-date"><b>${reportRange().label}</b>${reportPeriod!=='all'?'<div><button onclick="shiftReport(-1)">上期</button><button onclick="shiftReport(1)">下期</button></div>':''}</div><div class="report-controls"><div>${[['expense','支出'],['income','收入']].map(([kind,name])=>`<button class="${reportKind===kind?'active':''}" onclick="reportUpdate('kind','${kind}')">${name}</button>`).join('')}</div><div>${[['main','主分类'],['sub','子分类']].map(([level,name])=>`<button class="${reportLevel===level?'active':''}" onclick="reportUpdate('level','${level}')">${name}</button>`).join('')}</div></div><div class="report-filters">${reportKind==='expense'?`<select aria-label="预算筛选" onchange="reportUpdate('pool',this.value)">${[['all','全部'],['daily','日常'],['free','自由']].map(([pool,name])=>`<option value="${pool}" ${reportPool===pool?'selected':''}>${name}</option>`).join('')}</select>`:`<div class="income-destinations"><span>日常 <b>¥${money(daily)}</b></span><span>自由 <b>¥${money(free)}</b></span></div>`}<select aria-label="标签账本筛选" onchange="reportUpdate('tag',this.value)"><option value="">全部标签</option>${tags.map(tag=>`<option ${tag===reportTag?'selected':''}>${esc(tag)}</option>`).join('')}</select></div>${reportFocus?`<button class="report-breadcrumb" onclick="focusReport('')">全部分类 / ${esc(reportFocus)}</button>`:''}${categoryRing(groups)}<div class="category-stat-list">${groups.map(group=>`<button class="category-stat-row" onclick="${reportLevel==='main'&&!reportFocus?`focusReport(${billArgument(group.main)})`:`reportBills(${billArgument(group.key)})`}"><span class="category-stat-identity"><span class="category-stat-name">${esc(reportLevel==='sub'&&!reportFocus?group.main+' / '+group.name:group.name)}</span><small>${group.count}笔</small></span><em>${ringPercent(group.amount,total)}</em><strong>¥${money(group.amount)}</strong><span class="category-stat-track"><i style="background:${group.color};opacity:${group.opacity};width:${total?group.amount/total*100:0}%"></i></span></button>`).join('')||'<div class="empty">暂无记录</div>'}</div></section>`;
};

// Presentation only: stable category colors, compact home strip and ring selection.
const roseFixed={'餐饮':'#D55A89','交通':'#F2B5C8','住房':'#9B487F','购物':'#E58A99','文娱运动':'#B879AC','其他':'#D9D4DB','工资':'#D55A89','额外收入':'#9B487F','通讯':'#DA9CBF'};
function roseHash(s){return [...s].reduce((h,c)=>(Math.imul(h,31)+c.codePointAt(0))>>>0,7);}
function roseColor(key){if(key==='其他'||key.startsWith('其他 / '))return '#D9D4DB';if(roseFixed[key])return roseFixed[key];const h=roseHash(key);return `hsl(${310+h%41} ${40+h%18}% ${h%2?72+h%12:39+h%19}%)`;}
categoryColor=roseColor;
const roseGroups=reportGroups;reportGroups=function(type){return roseGroups(type).map(g=>({...g,color:roseColor(reportLevel==='sub'||reportFocus?g.key:g.main),opacity:1}));};
const roseHome=home;home=function(pool=homePool){const groups=distribution(pool),total=groups.reduce((s,g)=>s+g[1],0);return roseHome(pool).replace(/<div class="color-track">[\s\S]*?<\/div>/,`<div class="color-track">${groups.map(([c,v])=>`<i style="background:${roseColor(c)};width:${v/total*100}%"></i>`).join('')}</div>`).replace(/<div class="category-totals">[\s\S]*?<\/div>/,`<div class="category-totals">${groups.map(([c,v])=>`<button onclick="showCategory(${esc(JSON.stringify(c))},'${pool}')"><i style="background:${roseColor(c)}"></i><span>${esc(c)}</span><b>¥${money(v)}</b></button>`).join('')}</div>`);};
const roseRing=categoryRing;categoryRing=function(groups){let i=0;return roseRing(groups).replace(/<(path|circle) role="button"/g,(m,tag)=>{const g=groups[i++],s=ringSelection?.type===reportKind&&ringSelection.key===g.key;return `<${tag} class="ring-sector${s?' is-selected':''}" data-ring-key="${esc(g.key)}" aria-pressed="${!!s}" role="button"`;});};
const roseStats=statsPage;statsPage=function(){return roseStats().replace(/class="category-stat-row"/g,()=>{const g=reportGroups(reportKind)[roseRowIndex++];return `class="category-stat-row${ringSelection?.type===reportKind&&ringSelection.key===g.key?' is-selected':''}" data-category-key="${esc(g.key)}"`;});};
let roseRowIndex=0;const roseStatsImpl=statsPage;statsPage=function(){roseRowIndex=0;return roseStatsImpl();};
selectRing=function(type,key){const same=ringSelection?.type===type&&ringSelection.key===key;ringSelection=same?null:{type,...reportGroups(type).find(g=>g.key===key)};reportKind=type;const groups=reportGroups(type),total=groups.reduce((s,g)=>s+g.amount,0);let angle=-90;document.querySelectorAll('[data-ring-key]').forEach((el,i)=>{const g=groups[i],span=g.amount/total*360,mid=(angle+span/2)*Math.PI/180;angle+=span;const active=ringSelection?.key===g.key;el.classList.toggle('is-selected',active);el.setAttribute('aria-pressed',String(active));el.style.transform=active?`translate(${Math.cos(mid)*4}px,${Math.sin(mid)*4}px)`:'translate(0px,0px)';el.style.stroke=g.color;el.style.strokeWidth=el.tagName.toLowerCase()==='circle'?(active?'40':'36'):(active?'4':'0');});const center=document.querySelector('.category-ring-center');if(center)center.innerHTML=categoryRing(groups).match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)[1];document.querySelectorAll('[data-category-key]').forEach(el=>el.classList.toggle('is-selected',el.dataset.categoryKey===ringSelection?.key));};

function ringKeydown(event,type,key){if(event.key!=='Enter'&&event.key!==' '&&event.key!=='Spacebar')return;event.preventDefault();if(!event.repeat)selectRing(type,key);}

const overviewHome=home;home=function(pool=homePool){return overviewHome(pool).replace('</div><div class="home-numbers">','<button class="textbutton" style="margin-left:auto" onclick="overviewMore()">更多</button></div><div class="home-numbers">');};


function swipeBillRow(t){
 return `<div class="swipe-bill"><button class="swipe-delete" tabindex="-1" aria-hidden="true" onclick="confirmSwipeDelete(${billArgument(t.id)})">删除</button>${row(t)}</div>`;
}
function confirmSwipeDelete(id){
 if(!$('#overlay').hidden)return;
 sheet('删除账单','<p>删除后，这笔账单和相关分摊会一起移除。</p>'
  +`<button class="primary" onclick="deleteEntry(${billArgument(id)})">确认删除</button>`
  +'<button class="secondary" onclick="closeSheet()">保留账单</button>');
}
function revealSwipeBill(row,open){
 row.classList.toggle('swipe-open',open);
 const button=row.querySelector('.swipe-delete');
 button.tabIndex=open?0:-1;
 button.setAttribute('aria-hidden',String(!open));
}
let billSwipe=null,swipeClick=null;
document.addEventListener('pointerdown',event=>{
 const row=event.target.closest('.swipe-bill');
 const open=document.querySelector('.swipe-bill.swipe-open');
 if(open&&open!==row)revealSwipeBill(open,false);
 swipeClick=null;
 if(!row||event.pointerType==='mouse'||!event.isPrimary)return;
 billSwipe={id:event.pointerId,row,x:event.clientX,y:event.clientY,deleteButton:event.target.closest('.swipe-delete')};
});
document.addEventListener('pointercancel',event=>{
 if(billSwipe?.id===event.pointerId)billSwipe=null;
});
document.addEventListener('pointerup',event=>{
 const gesture=billSwipe;
 if(gesture?.id!==event.pointerId)return;
 billSwipe=null;
 const x=event.clientX-gesture.x,y=event.clientY-gesture.y;
 if(gesture.deleteButton){
  if(Math.hypot(x,y)<12&&event.target===gesture.deleteButton){
   gesture.deleteButton.click();
  }
  return;
 }
 if(Math.abs(x)<36||Math.abs(x)<=Math.abs(y)*1.5)return;
 revealSwipeBill(gesture.row,x>0);
 swipeClick=gesture.row;
});
document.addEventListener('click',event=>{
 if(!swipeClick||!swipeClick.contains(event.target)||!event.target.closest('.row'))return;
 swipeClick=null;
 event.preventDefault();
 event.stopPropagation();
},true);

function billAddOption(i,kind,label){
 return `<details class="bill-add-option"><summary>${label}</summary><div><input aria-label="${label}" maxlength="40"><button type="button" onclick="addBillOption(${i},'${kind}',this.previousElementSibling.value)">添加并选中</button></div></details>`;
}
function knownBillTags(){
 return [...new Set(data.transactions.flatMap(t=>t.tags||[]))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
}
function billTagPicker(t,i){
 const selected=t.tags||[];
 return `<section class="bill-tag-picker"><h2>标签</h2><div class="tag-cloud">${[...new Set([...selected,...knownBillTags()])].map(tag=>`<button type="button" aria-pressed="${selected.includes(tag)}" onclick="toggleBillTag(${i},${billArgument(tag)},this)"># ${esc(tag)}</button>`).join('')}</div>${billAddOption(i,'tag','新增标签')}</section>`;
}
function toggleBillTag(i,tag,button){
 const t=drafts[i],current=t.tags||[];
 t.tags=current.includes(tag)?current.filter(value=>value!==tag):[...current,tag];
 button.setAttribute('aria-pressed',String(t.tags.includes(tag)));
}
function addBillOption(i,kind,value){
 const t=drafts[i],name=value.trim();
 if(!name||name.length>40||['__proto__','constructor','prototype'].includes(name))return toast('请输入有效名称');
 if(kind==='tag'){
  t.tags=[...new Set([...(t.tags||[]),name])];
 }else{
  if(kind==='main'){
   if(categoryParts(t).main!==name)t.subcategory='';
   t.category=name;
  }else{
   t.category=categoryParts(t).main;t.subcategory=name;
  }
  t.categoryExplicit=true;
  expandedBillCategories.add(t);
 }
 renderDraft(i);
}
function tagManagement(){
 const tags=knownBillTags();
 sheet('标签管理',`<div class="settings-group">${tags.map(tag=>`<button onclick="renameTagForm(${billArgument(tag)})"># ${esc(tag)} ${icon('chevron',15)}</button>`).join('')||'<p>可在编辑账单时新增标签。</p>'}</div>`);
}
function renameTagForm(tag){
 sheet('重命名标签',`<form onsubmit="event.preventDefault();renameBookTag(${billArgument(tag)},this.elements.tagName.value)"><label class="field">标签名称<input name="tagName" value="${esc(tag)}" maxlength="40" required></label><button class="primary">保存改名</button></form>`);
}
function renameBookTag(oldName,value){
 const name=value.trim();
 if(!name||name.length>40)return toast('请输入有效标签名称');
 if(name===oldName)return tagManagement();
 if(knownBillTags().includes(name))return toast('已有同名标签');
 const rename=tags=>[...new Set(tags.map(tag=>tag===oldName?name:tag))];
 data.transactions.forEach(t=>{if(t.tags?.includes(oldName))t.tags=rename(t.tags);});
 if(oldName===(data.travelImportTag||'旅行')||(!data.travelImportTag&&oldName==='旅游')){
  data.travelImportTag=name;
 }
 if(!persist())return;
 drafts.forEach(t=>{if(t.tags?.includes(oldName))t.tags=rename(t.tags);});
 if(tagFilter===oldName)tagFilter=name;
 if(reportTag===oldName){reportTag=name;ringSelection=null;}
 render();
 tagManagement();
}
