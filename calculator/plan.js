/* Forticlad Lab: "Save my plan" image.
   Draws the current Hyperalloy tab (upgrade order, costs, what is missing, days to goal)
   as a phone-sized PNG the player can save. Uses globals from index.html: P, S, TECH, TROOPS, RES. */
(function(){
const C={bg:'#030915',card:'#0b172b',line:'#1f4470',fg:'#f2f7ff',mute:'#9fb4cf',acc:'#4ba3ff',warn:'#ffcf7a',ok:'#6ee7a8'};
const F='system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
const full=n=>Math.round(n).toLocaleString('en-US');
const sh=n=>{const f=x=>String(+x.toFixed(2));return n>=1e9?f(n/1e9)+'B':n>=1e6?f(n/1e6)+'M':n>=1e3?f(n/1e3)+'K':String(Math.round(n));};
const RSH=['HA','food','wood','steel','gas','cards'];

function data(){
 const o=P.find(p=>p.id==='hyperalloy').calc(),troops=[];
 TROOPS.forEach((t,ti)=>{const steps=[];
  TECH.forEach((x,i)=>{const c=+S[`y_${ti}_${i}_c`]||0,g=+S[`y_${ti}_${i}_t`]||0;
   if(g>c)steps.push({name:x[1].replace(' • ',' · '),c,g,cost:RES.map((_,j)=>o[`y_${ti}_${i}_r${j}`]||0)});});
  if(steps.length)troops.push({t,steps,sub:RES.map((_,j)=>o[`y_${ti}_s${j}`]||0)});});
 return {o,troops,have:RES.map((_,j)=>+S['y_have_'+j]||0)};
}

function draw(){
 const {o,troops,have}=data(),W=1080,PAD=56,cv=document.createElement('canvas'),x=cv.getContext('2d');
 const stepH=110,troopHead=74;
 let H=360+(troops.length?troops.reduce((a,t)=>a+troopHead+t.steps.length*stepH+20,0):120)+120+RES.length*64+150+90;
 cv.width=W;cv.height=H;
 const txt=(s,X,Y,size,col,w='400',al='left')=>{x.font=`${w} ${size}px ${F}`;x.fillStyle=col;x.textAlign=al;x.fillText(s,X,Y);};
 const box=(X,Y,w,h,r=18,fill=C.card)=>{x.fillStyle=fill;x.beginPath();x.roundRect(X,Y,w,h,r);x.fill();x.strokeStyle=C.line;x.lineWidth=2;x.stroke();};
 x.fillStyle=C.bg;x.fillRect(0,0,W,H);
 // Header
 txt('Forticlad Lab plan',PAD,104,60,C.fg,'800');
 txt(new Date().toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric'})+' · Hotties Calculator',PAD,150,28,C.mute);
 // Tiles
 const days=typeof o.y_days==='number'?(o.y_days===0?'Done':full(o.y_days)):'—';
 const tiles=[['Hyperalloy still needed',full(o.y_n0),o.y_n0>0?C.warn:C.ok],['Days to goal',days,C.acc],['Hyperalloy per day',full(o.y_daily||0),C.fg]];
 const tw=(W-PAD*2-2*20)/3;
 tiles.forEach(([l,v,col],k)=>{const X=PAD+k*(tw+20);box(X,184,tw,140);txt(l,X+24,226,24,C.mute);txt(v,X+24,292,52,col,'800');});
 let y=384;
 // Upgrade order
 txt('Upgrade order',PAD,y,36,C.fg,'700');y+=24;
 if(!troops.length){box(PAD,y,W-PAD*2,90);txt('Nothing left to upgrade for your targets. 🎉',PAD+28,y+56,30,C.ok,'600');y+=120;}
 troops.forEach(tr=>{
  y+=20;txt(tr.t,PAD,y+34,32,C.acc,'800');txt(`${full(tr.sub[0])} Hyperalloy`,W-PAD,y+34,28,C.mute,'600','right');y+=troopHead-20;
  tr.steps.forEach((s,n)=>{box(PAD,y,W-PAD*2,stepH-14,16);
   txt(`${n+1}. ${s.name}`,PAD+24,y+42,30,C.fg,'700');
   txt(`${s.c} → ${s.g}`,PAD+24,y+80,26,C.mute,'600');
   txt(`${full(s.cost[0])} HA`,W-PAD-24,y+42,30,C.warn,'800','right');
   txt(s.cost.slice(1).map((v,j)=>v?`${sh(v)} ${RSH[j+1]}`:null).filter(Boolean).join(' · '),W-PAD-24,y+80,24,C.mute,'400','right');
   y+=stepH;});
 });
 // Resources
 y+=40;txt('What you still need',PAD,y,36,C.fg,'700');y+=24;
 box(PAD,y,W-PAD*2,64+RES.length*64);
 const cols=[PAD+28,W-PAD-480,W-PAD-260,W-PAD-28];
 txt('Resource',cols[0],y+46,24,C.mute,'600');txt('Need',cols[1],y+46,24,C.mute,'600','right');txt('Have',cols[2],y+46,24,C.mute,'600','right');txt('Missing',cols[3],y+46,24,C.mute,'600','right');
 RES.forEach((r,j)=>{const Y=y+64+j*64+40,need=o['y_t'+j]||0,miss=o['y_n'+j]||0,f=j===0?full:sh;
  txt(r,cols[0],Y,30,C.fg,'600');txt(f(need),cols[1],Y,30,C.fg,'400','right');txt(f(have[j]),cols[2],Y,30,C.fg,'400','right');
  txt(miss>0?f(miss):'✓',cols[3],Y,30,miss>0?C.warn:C.ok,'800','right');});
 y+=64+RES.length*64+56;
 // Daily exchange
 const cards=+S.y_cards||0,cores=+S.y_cores||0,oth=+S.y_other||0;
 txt('Daily Hyperalloy',PAD,y,30,C.fg,'700');
 txt(`${sh(cards)} gold cards → ${full(o.y_fc||0)}  ·  ${full(cores)} Forticlad Cores → ${full(o.y_fo||0)}${oth?`  ·  other ${full(oth)}`:''}`,PAD,y+44,26,C.mute);
 y+=110;
 txt('dtfhottie.github.io/lands-of-jail-guides/calculator',W/2,H-40,24,C.mute,'400','center');
 return cv;
}

async function savePlan(){
 const msg=document.getElementById('yPlanMsg'),out=document.getElementById('yPlanPreview');
 const cv=draw(),blob=await new Promise(r=>cv.toBlob(r,'image/png')),fn='Forticlad-plan.png';
 if(out){out.innerHTML='';const im=new Image();im.src=URL.createObjectURL(blob);im.alt='Your Forticlad Lab plan';im.className='planimg';out.appendChild(im);}
 const file=new File([blob],fn,{type:'image/png'});
 try{if(navigator.canShare&&navigator.canShare({files:[file]})&&/Android|iPhone|iPad/.test(navigator.userAgent)){await navigator.share({files:[file],title:'Forticlad Lab plan'});if(msg)msg.textContent='Plan ready. You can also press and hold the picture below to save it.';return;}}
 catch(e){if(e&&e.name==='AbortError'){if(msg)msg.textContent='You can also press and hold the picture below to save it.';return;}}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fn;document.body.appendChild(a);a.click();a.remove();
 if(msg)msg.textContent='Plan saved as Forticlad-plan.png. A preview is below.';
}
window.HYPERPLAN={draw,savePlan};
document.addEventListener('click',e=>{if(e.target&&e.target.closest&&e.target.closest('#yPlanBtn,.yPlanBtn'))savePlan();});
})();
