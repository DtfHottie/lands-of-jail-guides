/* Forticlad Lab: fill the calculator from game screenshots.
   Runs OCR in the player's browser with Tesseract.js; the images never leave the device.
   Uses globals from index.html: S, save, show, update, TECH, TROOPS. */
(function(){
/* Anonymous feedback goes to a Google Form. Paste the form's formResponse URL and the
   entry id of its one Paragraph question here. Leave empty to turn reporting off. */
const FORM_URL='https://docs.google.com/forms/d/e/1FAIpQLScPdgJos8gyVAzd7yxS1LRinrdlPfwUhs1y7lH2hO8uhZqZxw/formResponse';
const FORM_ENTRY='entry.818187204';
const TESS='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let tessP=null,workerP=null;
const loadTess=()=>tessP||(tessP=new Promise((ok,no)=>{if(window.Tesseract)return ok();const s=document.createElement('script');s.src=TESS;s.onload=ok;s.onerror=()=>{tessP=null;no(new Error('Could not load the reader. Check your connection and try again.'));};document.head.appendChild(s);}));
const getWorker=async()=>{await loadTess();return workerP||(workerP=Tesseract.createWorker('eng'));};

const loadImg=f=>new Promise((ok,no)=>{const u=URL.createObjectURL(f),im=new Image();im.onload=()=>{URL.revokeObjectURL(u);ok(im);};im.onerror=()=>no(new Error(f.name+' is not an image'));im.src=u;});
function toCanvas(im){const sc=Math.min(1,1400/im.naturalWidth),c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*sc);c.height=Math.round(im.naturalHeight*sc);c.getContext('2d',{willReadFrequently:true}).drawImage(im,0,0,c.width,c.height);return c;}
// White (and yellow MAX) text becomes black on white; everything else white.
function whiteMask(src,th=230){const c=document.createElement('canvas');c.width=src.width;c.height=src.height;const x=c.getContext('2d');const d=src.getContext('2d').getImageData(0,0,c.width,c.height),p=d.data;
 for(let i=0;i<p.length;i+=4){const r=p[i],g=p[i+1],b=p[i+2],on=(r>th&&g>th&&b>th)||(r>220&&g>200&&b<120);p[i]=p[i+1]=p[i+2]=on?0:255;p[i+3]=255;}
 x.putImageData(d,0,0);return c;}
function crop(src,x,y,w,h,k=2){x=Math.max(0,Math.round(x));y=Math.max(0,Math.round(y));w=Math.min(src.width-x,Math.round(w));h=Math.min(src.height-y,Math.round(h));const c=document.createElement('canvas');c.width=w*k+40;c.height=h*k+40;const t=c.getContext('2d');t.fillStyle='#fff';t.fillRect(0,0,c.width,c.height);t.imageSmoothingEnabled=true;t.drawImage(src,x,y,w,h,20,20,w*k,h*k);return c;}
function lum(src,b){const w=Math.max(1,b.x1-b.x0),h=Math.max(1,b.y1-b.y0),p=src.getContext('2d').getImageData(b.x0,b.y0,w,h).data;let s=0;for(let i=0;i<p.length;i+=4)s+=p[i]*.3+p[i+1]*.59+p[i+2]*.11;return s/(p.length/4);}
function words(data){if(data.words&&data.words.length)return data.words;const o=[];(data.blocks||[]).forEach(b=>(b.paragraphs||[]).forEach(p=>(p.lines||[]).forEach(l=>(l.words||[]).forEach(w=>o.push(w)))));return o;}
async function ocr(img,psm,wl=''){const w=await getWorker();await w.setParameters({tessedit_pageseg_mode:String(psm),tessedit_char_whitelist:wl});const r=await w.recognize(img,{},{text:true,blocks:true});return r.data;}
const num=s=>{const m=String(s).replace(/\s/g,'').replace(/^(\d+\.\d)8$/,'$1B').match(/^([\d.,]+)([KMB])?$/i);if(!m)return null;let v=parseFloat(m[2]?m[1].replace(/,/g,''):m[1].replace(/[.,]/g,''));if(isNaN(v))return null;return Math.round(v*({k:1e3,m:1e6,b:1e9}[(m[2]||'').toLowerCase()]||1));};

/* ---- Lab tree screenshot ---- */
const T2X=[.145,.38,.62,.855];
async function readLab(cv,gw){
 const W=cv.width,H=cv.height,out={levels:{},have:{},troop:-1,notes:[]};
 // Troop: the selected tab has a light background.
 const names=[/shield/i,/bomber/i,/shooter/i];let best=-1,bl=0;
 names.forEach((re,ti)=>{const w=gw.find(w=>re.test(w.text)&&w.bbox.y0<H*.3);if(!w)return;const l=lum(cv,w.bbox);if(l>bl){bl=l;best=ti;}});
 out.troop=bl>120?best:-1;
 // Top bar: gold cards, Hyperalloy, diamonds (left to right). Only Hyperalloy is
 // taken from here; gold cards come from the statistics screen, which is easier to read.
 const tab=gw.find(w=>names.some(r=>r.test(w.text)));const topY=tab?tab.bbox.y0:H*.12;
 const bar=gw.filter(w=>w.bbox.y1<topY&&num(w.text)!=null&&/\d/.test(w.text)).sort((a,b)=>a.bbox.x0-b.bbox.x0);
 // Hyperalloy is the middle counter; pick it by position so a misread gold amount doesn't shift it.
 const ha=bar.find(w=>{const c=(w.bbox.x0+w.bbox.x1)/2/W;return c>.45&&c<.72;});if(ha)out.have[0]=num(ha.text);
 // Level badges: white "6/10" or yellow "MAX".
 // Two brightness cut-offs find different badges, so use both.
 const masks=[whiteMask(cv,200),whiteMask(cv,230)],cand=[];
 for(const m of masks){const md=await ocr(m,11);
  words(md).filter(w=>/\d\/|\/\d|MAX/i.test(w.text)&&w.bbox.y0>topY).forEach(w=>{
   if(!cand.some(c=>Math.abs(c.bbox.x0-w.bbox.x0)<W*.04&&Math.abs(c.bbox.y0-w.bbox.y0)<H*.012))cand.push(w);});}
 if(!cand.length)return out;
 const hs=cand.map(w=>w.bbox.y1-w.bbox.y0).sort((a,b)=>a-b),mh=hs[Math.floor(hs.length/2)];
 const badges=[];
 for(const w of cand){const b=w.bbox;
  // Read each badge four ways and keep the most common answer.
  const votes={};
  for(const [m,k] of [[0,2],[0,1],[1,1],[1,2]]){
   const d=await ocr(crop(masks[m],b.x0-8,b.y0-6,b.x1-b.x0+16,mh+14,k),7,'0123456789/MAX');
   let v=(d.text||'').replace(/\s/g,'');if(/MAX/i.test(v))v='MAX';else if(!/^\d{1,2}\/\d{1,2}$/.test(v))continue;
   votes[v]=(votes[v]||0)+1+(Object.keys(votes).length?0:.1);}
  const t=Object.keys(votes).sort((a,c)=>votes[c]-votes[a])[0]||'';let m;
  if(/MAX/i.test(t))badges.push({cx:(b.x0+b.x1)/2/W,cy:b.y0,max:true});
  else if((m=t.match(/^(\d{1,2})\/(\d{1,2})$/)))badges.push({cx:(b.x0+b.x1)/2/W,cy:b.y0,n:+m[1],d:+m[2]});
 }
 // Group into rows, then work out the tier of each row from the tree shape:
 // top to bottom it is T5 (2 nodes), T4, T3, T2 (4 nodes), T1.
 badges.sort((a,b)=>a.cy-b.cy);const rows=[];
 for(const b of badges){const r=rows.find(r=>Math.abs(r.y-b.cy)<mh*2);if(r)r.items.push(b);else rows.push({y:b.cy,items:[b]});}
 const center=r=>r.items.length===1&&Math.abs(r.items[0].cx-.5)<.08;
 rows.forEach(r=>{const ds=r.items.map(i=>i.d);
  if(ds.includes(12))r.t='T3';else if(ds.includes(1))r.t='T4';else if(ds.includes(5))r.t='T1';else if(r.items.length>=3)r.t='T2';});
 const yOf=t=>{const r=rows.find(r=>r.t===t);return r?r.y:null;};
 rows.forEach(r=>{if(r.t)return;const y2=yOf('T2'),y3=yOf('T3'),y4=yOf('T4');
  if(center(r)){
   if(y2!=null)r.t=r.y>y2?'T1':(y3!=null&&r.y<y3?'T4':(y4!=null&&r.y>y4?'T3':'T3'));
   else if(y3!=null)r.t=r.y>y3?'T1':'T4';else if(y4!=null)r.t=r.y>y4?'T3':null;
  }else{const below=[y4,y3].filter(v=>v!=null);
   if(y2!=null)r.t=r.y<y2?'T5':'T2';else if(below.length)r.t=r.y<Math.min(...below)?'T5':'T2';else r.t=r.items.length===2&&r.items.every(i=>Math.abs(i.cx-.5)>.2)?'T5':'T2';}
 });
 const put=(i,b)=>{const mx=TECH[i][2];out.levels[i]=b.max?mx:Math.min(b.n,mx);};
 rows.forEach(r=>r.items.forEach(b=>{
  if(r.t==='T1')put(0,b);else if(r.t==='T3')put(5,b);else if(r.t==='T4')put(6,b);
  else if(r.t==='T2'){let k=0;T2X.forEach((x,j)=>{if(Math.abs(b.cx-x)<Math.abs(b.cx-T2X[k]))k=j;});put(1+k,b);}
  else if(r.t==='T5')put(b.cx<.5?7:8,b);
 }));
 // Tier 5 is locked until the Tier 4 unlock.
 if(out.levels[6]===0){if(out.levels[7]==null)out.levels[7]=0;if(out.levels[8]==null)out.levels[8]=0;}
 return out;
}

/* ---- Resource and Acceleration Statistics screenshot ---- */
const RESN=[[0,/hyper\s*alloy/i],[1,/food/i],[2,/wood/i],[3,/steel/i],[4,/gasoline/i],[5,/gold\s*card/i]];
async function readRes(cv){
 const d=await ocr(cv,6),have={};
 (d.text||'').split('\n').forEach(line=>{for(const [j,re] of RESN){if(!re.test(line))continue;
  const ns=(line.match(/[\d][\d.,]*\s?[KMB]?/gi)||[]).map(num).filter(v=>v!=null);
  if(ns.length)have[j]=ns[ns.length-1];}});
 return have;
}

/* ---- Apply ---- */
const RESL=['Hyperalloy','Food','Wood','Steel','Gasoline','Gold cards'];
const short=n=>n>=1e9?(+(n/1e9).toFixed(2))+'B':n>=1e6?(+(n/1e6).toFixed(2))+'M':n.toLocaleString('en-US');
async function run(files){
 const st=document.getElementById('yShotStatus'),say=h=>{if(st)st.innerHTML=h;};
 const pick=document.getElementById('yShotTroop'),goal=document.getElementById('yShotGoal');
 const forced=pick?+pick.value:-1,mode=goal?goal.value:'bastion';
 const msgs=[],dims=[];let have={},barHave={},labs=[];
 try{
  say('Loading the screenshot reader… (first time only, a few seconds)');await getWorker();
  for(let n=0;n<files.length;n++){const f=files[n];
   say(`Reading screenshot ${n+1} of ${files.length}…`);
   const cv=toCanvas(await loadImg(f));dims.push(cv.width+'x'+cv.height);const gd=await ocr(cv,11),gw=words(gd),txt=gw.map(w=>w.text).join(' ');
   if(/food/i.test(txt)&&/(wood|gasoline|steel)/i.test(txt)){Object.assign(have,await readRes(cv));}
   else if(/(shieldbearer|bomber|shooter)/i.test(txt)){const r=await readLab(cv,gw);Object.assign(barHave,r.have);labs.push({...r,name:f.name});}
   else msgs.push(`Screenshot ${n+1}: not recognised. Use the Forticlad Lab tree or the Resource and Acceleration Statistics screen.`);
  }
 }catch(e){say('Something went wrong: '+(e&&e.message||e));return;}
 const used=new Set();
 labs.forEach((r,n)=>{let ti=r.troop;if(forced>=0&&labs.length===1)ti=forced;
  if(ti<0){msgs.push(`Couldn't tell which troop tab a lab screenshot is on. Pick the troop in the box above and upload it again.`);return;}
  const ks=Object.keys(r.levels);if(!ks.length){msgs.push(`No levels found on the ${TROOPS[ti]} screenshot.`);return;}
  ks.forEach(i=>{S[`y_${ti}_${i}_c`]=r.levels[i];});
  TECH.forEach((x,i)=>{const c=+S[`y_${ti}_${i}_c`]||0,k=`y_${ti}_${i}_t`;
   if(mode==='full'||(mode==='bastion'&&i<=6))S[k]=x[2];else if((+S[k]||0)<c)S[k]=c;});
  used.add(ti);
  const miss=TECH.map((x,i)=>r.levels[i]==null?x[1].replace(/^Tier \S+ • /,''):null).filter(Boolean);
  msgs.push(`<b>${TROOPS[ti]}</b>: `+TECH.map((x,i)=>r.levels[i]!=null?`${x[1].replace(' • ',' ')} ${r.levels[i]}/${x[2]}`:null).filter(Boolean).join(', ')+
   (miss.length?`. <span class="warn">Not visible, left as before: ${miss.join(', ')}.</span>`:'.'));
 });
 const allHave={...barHave,...have};
 Object.keys(allHave).forEach(j=>{S['y_have_'+j]=allHave[j];});
 if(Object.keys(allHave).length)msgs.push('<b>I have</b>: '+Object.keys(allHave).sort().map(j=>`${RESL[j]} ${short(allHave[j])}`).join(', ')+'.');
 if(labs.length&&!Object.keys(have).length)msgs.push('Tip: add a screenshot of Inventory → statistics (Resource and Acceleration Statistics) to fill in food, wood, steel and gasoline too.');
 LAST={troops:[...used],labs:labs.map(r=>({ti:labs.length===1&&forced>=0?forced:r.troop,levels:{...r.levels}})).filter(r=>r.ti>=0),have:{...allHave},undetected:labs.filter(r=>r.troop<0).length,dims:dims.join(' '),files:files.length,sent:false};
 save();show('hyperalloy');
 const s2=document.getElementById('yShotStatus');if(s2)s2.innerHTML=(used.size||Object.keys(allHave).length?'<b>Filled in.</b> Check the numbers below against your game. ':'')+msgs.map(m=>`<div>${m}</div>`).join('')+(used.size||Object.keys(allHave).length?fbHtml():'');
}

/* ---- Anonymous "did we read it right?" check ---- */
let LAST=null;
const fbOn=()=>!!(FORM_URL&&FORM_ENTRY);
const fbHtml=()=>`<div style="margin-top:8px"><button class="btn yPlanBtn" type="button">📥 Save my plan as an image</button></div><div class="shotfb"><b>Beta: does this match your game?</b> <button class="btn" type="button" id="yShotYes">✅ Yes, all correct</button> <button class="btn" type="button" id="yShotNo">❌ Something is wrong</button>
 <div id="yShotFix" hidden><p>Fix the wrong numbers in the rows below so they match your game, then send the report. You can add a short comment too.</p>
 <input type="text" id="yShotNote" maxlength="300" placeholder="Optional comment (please don't include your name)" style="width:100%;max-width:520px"> <button class="btn" type="button" id="yShotSend">Send report</button></div>
 <p class="note" id="yShotFbMsg">${fbOn()?'Reports are anonymous: they hold only the levels and resources that were read, your corrections, the screenshot size and the device type (for example Android). No name, account or screenshot is sent.':'Reporting is not switched on yet.'}</p></div>`;
const device=()=>{const u=navigator.userAgent;return /iPad/.test(u)?'iPad':/iPhone/.test(u)?'iPhone':/Android/.test(u)?'Android':/Mac/.test(u)?'Mac':/Windows/.test(u)?'Windows':'Other';};
function report(ok,note){
 const L=LAST,lv=ti=>TECH.map((_,i)=>+S[`y_${ti}_${i}_c`]||0).join(',');
 const parts=['v1',ok?'result=correct':'result=wrong'];
 L.labs.forEach(r=>{parts.push(`${TROOPS[r.ti]} read=`+TECH.map((_,i)=>r.levels[i]??'-').join(','));if(!ok)parts.push(`${TROOPS[r.ti]} actual=`+lv(r.ti));});
 if(L.undetected)parts.push('troop not detected on '+L.undetected+' screenshot(s)');
 const hk=Object.keys(L.have);
 if(hk.length){parts.push('have read='+hk.map(j=>RESL[j]+':'+L.have[j]).join(','));if(!ok)parts.push('have actual='+hk.map(j=>RESL[j]+':'+(+S['y_have_'+j]||0)).join(','));}
 parts.push('screens='+L.files+' '+L.dims,'device='+device());
 if(note)parts.push('note='+note.replace(/\s+/g,' ').slice(0,300));
 return parts.join(' | ');
}
async function send(ok){
 const m=document.getElementById('yShotFbMsg');
 if(!LAST||LAST.sent){if(m)m.textContent='Report already sent. Thank you!';return;}
 if(!fbOn()){if(m)m.textContent='Reporting is not switched on yet. Thanks for checking!';return;}
 const n=document.getElementById('yShotNote');
 try{await fetch(FORM_URL,{method:'POST',mode:'no-cors',body:new URLSearchParams({[FORM_ENTRY]:report(ok,n?n.value:'')})});LAST.sent=true;
  if(m)m.textContent='Thank you! Your anonymous report was sent.';['yShotYes','yShotNo','yShotSend'].forEach(id=>{const b=document.getElementById(id);if(b)b.disabled=true;});}
 catch(e){if(m)m.textContent='Could not send the report. Check your connection and try again.';}
}
document.addEventListener('click',e=>{const id=e.target&&e.target.id;
 if(id==='yShotYes')send(true);
 else if(id==='yShotNo'){const f=document.getElementById('yShotFix');if(f)f.hidden=false;}
 else if(id==='yShotSend')send(false);});
window.HYPERSHOT={run,report:()=>LAST&&report(false,'')};
document.addEventListener('change',e=>{if(e.target&&e.target.id==='yShotFile'&&e.target.files.length){const f=[...e.target.files];e.target.value='';run(f);}});
})();
