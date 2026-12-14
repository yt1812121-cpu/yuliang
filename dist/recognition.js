'use strict';
let ocrWorker=null,ocrBusy=false,ocrStatus='',recordLoadQueue=Promise.resolve();
function updateOCR(status){ocrStatus=status;const el=document.querySelector('#ocrProgress');if(el)el.textContent=status;}
let retryImage=null,ocrRecordSession=0;
const originalOCROpenRecord=openRecord;
openRecord=function(...args){ocrRecordSession++;retryImage=null;return originalOCROpenRecord(...args);};
function withOCRTimeout(operation,ms,message){
 let timer;
 const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms);});
 return Promise.race([Promise.resolve().then(operation),timeout]).finally(()=>clearTimeout(timer));
}
async function loadOCRLibrary(root){
 if(window.Tesseract)return;
 let script;
 try{
  await withOCRTimeout(()=>new Promise((resolve,reject)=>{
   script=document.createElement('script');script.src=root+'tesseract.min.js';script.onload=resolve;
   script.onerror=()=>reject(Error('文字识别组件未能加载'));document.head.appendChild(script);
  }),12000,'文字识别组件加载超时');
  if(!window.Tesseract)throw Error('文字识别组件未能加载');
 }finally{script?.remove();}
}
function disposeOCR(w){if(w)Promise.resolve(w.terminate()).catch(()=>{});}
async function getOCRWorker(){
 if(ocrWorker)return ocrWorker;
 const root=new URL('./ocr/',document.baseURI).href;
 await loadOCRLibrary(root);
 let worker,active=true,rejectInitialization;
 const failed=new Promise((_,reject)=>{rejectInitialization=reject;});
 let initializing=true,idleTimer,hardTimer,lastStatus='',lastProgress=-1;
 const timeout=()=>rejectInitialization(Error('文字识别初始化超时'));
 const resetIdle=()=>{clearTimeout(idleTimer);idleTimer=setTimeout(timeout,50000);};
 resetIdle();
 hardTimer=setTimeout(timeout,120000);
 try{
  const starting=window.Tesseract.createWorker('chi_sim+eng',1,{
   workerPath:root+'worker.min.js',corePath:root+'core',langPath:root+'lang',workerBlobURL:false,
   // The application also works when a mobile browser blocks IndexedDB.
   cacheMethod:'none',
   logger:m=>{
    if(!active||!ocrBusy)return;
    if(initializing&&(m.status!==lastStatus||m.progress>lastProgress)){
     lastStatus=m.status;lastProgress=m.progress??-1;resetIdle();
    }
    if(m.status==='recognizing text')updateOCR('正在识别 '+Math.round(m.progress*100)+'%');
    else if(m.status==='loading language traineddata')updateOCR('正在加载识别字库 '+Math.round(m.progress*100)+'%');
    else if(/load|initial/.test(m.status))updateOCR('正在准备文字识别');
   },
   // v5 leaves createWorker pending for some language/initialization errors.
   errorHandler:err=>rejectInitialization(Error(String(err)))
  }).then(w=>{if(!active){disposeOCR(w);return null;}worker=w;return w;});
  await Promise.race([starting,failed]);
  resetIdle();
  await Promise.race([worker.setParameters({tessedit_pageseg_mode:'11',preserve_interword_spaces:'1'}),failed]);
  ocrWorker=worker;return worker;
 }catch(err){active=false;disposeOCR(worker);throw err;}
 finally{initializing=false;clearTimeout(idleTimer);clearTimeout(hardTimer);}
}
async function decodeOCRImage(file){
 if(typeof createImageBitmap==='function'){try{return await createImageBitmap(file);}catch{}}
 const url=URL.createObjectURL(file);
 try{return await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('无法读取这张图片'));image.src=url;});}
 finally{URL.revokeObjectURL(url);}
}
function normalizeOCR(s){return String(s||'').normalize('NFKC').replace(/[−–—﹣]/g,'-').replace(/＋/g,'+').trim();}
function ocrWords(result){return result.words||result.lines?.flatMap(l=>l.words||[])||result.blocks?.flatMap(b=>b.paragraphs?.flatMap(p=>p.lines?.flatMap(l=>l.words||[])||[])||[])||[];}
function groupOCRLines(words){const groups=[];for(const word of [...words].filter(w=>w.text?.trim()&&w.bbox).sort((a,b)=>a.bbox.y0-b.bbox.y0)){const b=word.bbox,cy=(b.y0+b.y1)/2;let g=groups.find(g=>Math.abs(g.cy-cy)<Math.max(8,(b.y1-b.y0)*.45));if(!g){g={cy,words:[]};groups.push(g);}g.words.push(word);}return groups.sort((a,b)=>a.cy-b.cy).map(g=>({...g,words:g.words.sort((a,b)=>a.bbox.x0-b.bbox.x0),text:g.words.sort((a,b)=>a.bbox.x0-b.bbox.x0).map(w=>normalizeOCR(w.text)).join(' ')}));}
function compactMerchant(title){return normalizeOCR(title).replace(/[\s@◎●©®]+/g,'').toUpperCase();}
function ocrCategoryHint(t){
 return t.ocrReview&&t.type==='expense'&&t.category==='其他'&&/^百度(?:地[图圖])?(?:平[台臺])?商家$/.test(compactMerchant(t.title))?['交通','打车']:null;
}
function applyOCRHint(i){
 const t=drafts[i],hint=t&&ocrCategoryHint(t);if(!hint)return;
 [t.category,t.subcategory]=hint;t.categoryExplicit=true;renderDraft(i);
}
function guessBillCategory(title,type){const t={...freshDraft(),title,type,category:type==='income'?'其他收入':'其他',subcategory:''};if(type==='income'){const p=categoryParts({...t,category:''});t.category=p.main;t.subcategory=p.sub;return t;}if(/红包|礼金/.test(title)){t.subcategory='红包礼金';return t;}const rules=[['餐饮','零食水果',/CITYBOX|[魔摩][盒合]|零食|便利[柜櫃]/i],['购物','',/淘[宝寶]|天[猫貓]/],['交通','公交地铁',/地[铁鐵]|公交|[轨軌]道交通|乘[车車][码碼]/],['交通','火车高铁',/铁路|高铁|火车/],['交通','打车',/滴滴|打车|出租车/],['餐饮','咖啡奶茶',/瑞幸|星巴克|咖啡|奶茶|拿铁/],['餐饮','正餐',/餐厅|饭店|拉面|午餐|晚餐/],['住房','房租物业',/房租|物业/]];const r=rules.find(([, ,re])=>re.test(title));if(r){t.category=r[0];t.subcategory=r[1];}return t;}
function parseBillOCR(original,enhanced,width,height){const words=ocrWords(original),enhancedWords=ocrWords(enhanced),allText=normalizeOCR(original.text+'\n'+enhanced.text),year=Number(allText.match(/(20\d{2})\s*[\/年.-]\s*\d{1,2}/)?.[1]||TODAY.slice(0,4));const rightLines=groupOCRLines(words.filter(w=>w.bbox.x0>width*.76));let anchors=rightLines.map(line=>{const text=normalizeOCR(line.text).replace(/\s/g,'');const m=text.match(/^([+-])(?:[¥￥])?(\d{1,7}[.,]\d{2})$/);return m?{y:line.cy,amount:Math.round(Number(m[2].replace(',','.'))*100),type:m[1]==='+'?'income':'expense'}:null;}).filter(Boolean);if(!anchors.length){anchors=groupOCRLines(enhancedWords.filter(w=>w.bbox.x0>width*.76)).map(line=>{const m=normalizeOCR(line.text).replace(/\s/g,'').match(/^([+-])(?:[¥￥])?(\d{1,7}[.,]\d{2})$/);return m?{y:line.cy,amount:Math.round(Number(m[2].replace(',','.'))*100),type:m[1]==='+'?'income':'expense'}:null;}).filter(Boolean);}
const dates=groupOCRLines(enhancedWords).map(line=>{const m=line.text.match(/(?:\b|^)(\d{1,2})\s*[\/-]\s*(\d{1,2})\s+(\d{1,2})\s*[:：]\s*(\d{2})/);if(!m)return null;const date=`${year}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`;const parsedDate=new Date(date+'T12:00:00Z');if(!Number.isFinite(parsedDate.getTime())||parsedDate.toISOString().slice(0,10)!==date)return null;return {y:line.cy,date,time:m[3].padStart(2,'0')+':'+m[4]};}).filter(Boolean);const nameWords=words.filter(w=>w.bbox.x0>width*.15&&w.bbox.x1<width*.82),names=groupOCRLines(nameWords);const result=[];for(const anchor of anchors){const date=dates.filter(d=>d.y>anchor.y+height*.008&&d.y<anchor.y+Math.min(150,height*.08)).sort((a,b)=>a.y-b.y)[0];if(!date)continue;const nearest=names.filter(n=>Math.abs(n.cy-anchor.y)<height*.023&&!/支出.*收入|筛选交易|查找交易/.test(n.text)).sort((a,b)=>Math.abs(a.cy-anchor.y)-Math.abs(b.cy-anchor.y))[0];let title=nearest?.text.replace(/(?<=[\p{Script=Han}])\s+(?=[\p{Script=Han}])/gu,'').replace(/\s*([()（）…])/g,'$1').trim();if(title&&/^[@◎●©®]*(?:[魔摩][盒合])?CITYBOX$/i.test(title.replace(/\s/g,'')))title='魔盒CITYBOX';if(!title||!/[\p{L}]/u.test(title))continue;const t=guessBillCategory(title,anchor.type);Object.assign(t,{amount:anchor.amount,date:date.date,sourceTime:date.time,account:'微信',pool:'daily',ocrReview:true});result.push(t);}return reconcileOCRDates(result);}
function reconcileOCRDates(rows){
 // On a newest-first list, an isolated conflicting date between two matching
 // dates may have lost a leading digit. Require matching month/year, a dropped
 // leading 1/2/3, and times that remain in order, then flag the fill for review.
 for(let i=1;i<rows.length-1;i++){
  const [before,row,after]=rows.slice(i-1,i+2);
  if(before.date===after.date&&row.date!==before.date&&row.date.slice(0,8)===before.date.slice(0,8)&&
   /^[123]$/.test(before.date.slice(8,9))&&row.date.slice(8)==='0'+before.date.slice(9)&&
   before.sourceTime>=row.sourceTime&&row.sourceTime>=after.sourceTime){
   row.date=before.date;row.ocrDateCheck=true;
  }
 }
 return rows;
}
function enhanceBillImage(image){const max=2000,scale=Math.min(1,max/image.width,6000/image.height),canvas=document.createElement('canvas');canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);const raw=canvas.toDataURL('image/png');const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);for(let i=0;i<pixels.data.length;i+=4){const gray=.299*pixels.data[i]+.587*pixels.data[i+1]+.114*pixels.data[i+2];const v=gray<225?0:255;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;}ctx.putImageData(pixels,0,0);return {raw,enhanced:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height};}
async function recognizeBill(file){
 const image=await withOCRTimeout(async()=>{
  const decoded=await decodeOCRImage(file);
  try{return enhanceBillImage(decoded);}finally{decoded.close?.();}
 },8000,'读取图片超时');
 const worker=await getOCRWorker();
 let first=[];
 let checkingDates=false;
 try{
  return await withOCRTimeout(async()=>{
   updateOCR('正在识别账单');
   const original=(await worker.recognize(image.raw)).data;
   first=parseBillOCR(original,original,image.width,image.height);
   checkingDates=true;
   updateOCR('正在核对日期');
   const enhanced=(await worker.recognize(image.enhanced)).data;
   const combined=parseBillOCR(original,enhanced,image.width,image.height);
   return combined.length>=first.length?combined:first;
  },25000,'识别图片超时');
 }catch(err){
  if(ocrWorker===worker)ocrWorker=null;
  disposeOCR(worker);
  if(checkingDates&&first.length)return first;
  throw err;
 }
}
const previousRecordPage=recordPage;
recordPage=function(){
 const html=previousRecordPage();
 const retry=retryImage&&!ocrBusy?`<p class="ocr-retry"><button type="button" class="textbutton" onclick="retryBillImage()">重试图片识别</button></p>`:'';
 return `<div id="ocrProgress" class="ocr-progress" role="status" ${ocrBusy?'':'hidden'}>${esc(ocrStatus)}</div>`+html.replace(/onclick="saveDrafts\(\)"/g,`onclick="saveDrafts()" ${ocrBusy?'disabled':''}`).replace('<div class="record-footer">',retry+'<div class="record-footer">');
};
function retryBillImage(){if(retryImage&&!ocrBusy)return recordFiles([retryImage],true);}
const previousRecordFiles=recordFiles;
recordFiles=function(files,retrying=false){
 const selected=Array.from(files||[]),session=ocrRecordSession;
 recordLoadQueue=recordLoadQueue.then(async()=>{
  for(const file of selected){
   if(session!==ocrRecordSession)break;
   if(!file.type?.startsWith('image/')&&!/\.(png|jpe?g|webp|heic|heif|bmp)$/i.test(file.name)){await previousRecordFiles([file]);continue;}
   if(file.size>10*1024*1024){toast('图片需小于10 MB');continue;}
   ocrBusy=true;retryImage=null;attachmentNotice='';
   if(!retrying)recordSources.push({name:file.name,image:true});
   updateOCR('正在准备图片识别');render();
   try{
    const parsed=await recognizeBill(file);
    if(session!==ocrRecordSession||page!=='record')continue;
    if(!parsed.length){
     attachmentNotice='没有识别到完整账单，可以换一张清晰的截图，或手动填写';
    }else{
     parsed.forEach(t=>{t.sourceName=file.name;t.duplicate=data.transactions.some(x=>x.amount===t.amount&&x.date===t.date&&x.title===t.title);});
     mergeDrafts(parsed);attachmentNotice='识别结果请核对后保存';
    }
   }catch(err){
    if(session===ocrRecordSession&&page==='record'){
     retryImage=file;
     attachmentNotice=/超时/.test(err?.message)?'图片识别超时，可以重试或手动填写':'图片识别失败，可以重试或手动填写';
    }
    console.warn('Bill OCR failed',err?.message||err);
   }finally{ocrBusy=false;render();}
  }
 }).catch(()=>{ocrBusy=false;attachmentNotice='图片识别失败，请重试';render();});return recordLoadQueue;
};
const guardedSaveDrafts=saveDrafts;saveDrafts=function(){if(ocrBusy)return toast('请等待图片识别完成');guardedSaveDrafts();};
render();
