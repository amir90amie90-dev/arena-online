/* Arena V25: host-authoritative room play. The game itself remains V24. */
(()=>{'use strict';
let mode="offline",socket=null,myId=null,room='',roster=[],picks=new Map(),playing=false,acc=0,motionAcc=0,stateAcc=0,sendCount=0,latestInput={},once={},lastHud=0,roundEnded=false,pendingStart=null,lastState=null;
// V58: authentic character rigs only; no substitute meshes.
const root=document.createElement('div');root.dir='rtl';root.id='onlineRoom';root.style.cssText='position:fixed;left:12px;top:12px;z-index:11000;background:rgba(11,17,30,.95);border:1px solid #70b8b0;color:white;border-radius:12px;padding:12px;width:244px;max-width:calc(100vw - 24px);font:13px Tahoma,Arial,sans-serif;box-shadow:0 6px 25px #0008';
root.innerHTML=`<div style="font-weight:bold;font-size:16px;margin-bottom:8px">🌐 Arena Online V58.3</div><div id="netLogin"><input id="netName" maxlength="16" placeholder="نام بازیکن" value="بازیکن"/><button id="netCreate">ساخت روم آنلاین</button><input id="netCode" maxlength="5" placeholder="کد روم"/><button id="netJoin">ورود به روم</button></div><div id="netLobby" hidden><div>کد اتاق: <strong id="netRoom" style="font-size:20px;letter-spacing:3px"></strong></div><button id="netInvite">کپی لینک دعوت</button><div id="netPlayers" style="margin:8px 0"></div><div id="netBotsLabel" style="background:#ffffff0b;border-radius:8px;padding:8px;margin:6px 0"><b>تنظیمات کاستوم روم (فقط میزبان)</b><label style="display:block;margin:7px 0 3px">تعداد بات‌ها <select id="v46BotCount" style="max-width:90px"><option value="0">۰</option><option value="1">۱</option><option value="2">۲</option><option value="3" selected>۳</option></select></label><label style="display:block;margin:7px 0 3px">قدرت بات‌ها <select id="v46BotPower"><option value="0.7">آسان</option><option value="1" selected>معمولی</option><option value="1.35">سخت</option></select></label><small>حداکثر ۴ مبارز شامل بازیکن‌ها و بات‌ها</small></div><button id="netStart">شروع مسابقه</button><button id="netLeave">خروج از روم</button></div><div id="netStatus" style="margin-top:5px;font-size:12px;color:#a8e4d7"></div>`;
// Compact real-time diagnostic panel; FPS measures rendered frames, ping measures WS round trip.
const perfPanel=document.createElement('div');perfPanel.id='arenaNetPerformance';
perfPanel.style.cssText='position:fixed;left:8px;top:82px;z-index:6000;background:rgba(7,12,22,.55);color:#e1f4ff;border:1px solid #ffffff24;border-radius:5px;padding:3px 6px;font:10px/1.35 monospace;pointer-events:none;direction:ltr;display:none';
perfPanel.textContent='FPS -- | PING --';document.body.appendChild(perfPanel);
let perfFrames=0,perfLast=performance.now(),currentFPS=0,currentPing=null,oldPing=0;
function perfFrame(now){perfFrames++;if(now-perfLast>=950){currentFPS=Math.round(perfFrames*1000/(now-perfLast));perfFrames=0;perfLast=now;perfPanel.textContent='FPS '+currentFPS+' | PING '+(mode==='online'&&socket?.readyState===WebSocket.OPEN?(currentPing===null?'--':Math.round(currentPing)+'ms'):'OFFLINE')+(playing&&!isHost()?' | RX '+motionHz+'Hz':'');perfPanel.style.display=playing?'block':'none';}requestAnimationFrame(perfFrame)}requestAnimationFrame(perfFrame);
setInterval(()=>{if(mode==='online'&&socket?.readyState===WebSocket.OPEN){const t=Date.now();oldPing=t;send({t:'ping',ts:t})}},2000);
const $=q=>root.querySelector(q);
root.querySelectorAll('input:not([type=checkbox]),button').forEach(e=>e.style.cssText='display:block;width:100%;margin:5px 0;padding:7px;box-sizing:border-box;border-radius:6px;border:0');
for(const type of ['keydown','keyup','click','pointerdown','pointerup','mousedown','wheel'])root.addEventListener(type,e=>e.stopPropagation());
document.body.appendChild(root);root.hidden=true;
const note=t=>$('#netStatus').textContent=t||'';
const isHost=()=>myId===0;
const send=o=>{if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(o))};
const msg=d=>send({t:'msg',d});
const offlineButton=document.getElementById('v26Offline'),onlineButton=document.getElementById('v26Online'),modeHint=document.getElementById('v26ModeHint');
function updateMode(){offlineButton.classList.toggle('active',mode==='offline');onlineButton.classList.toggle('active',mode==='online');modeHint.textContent=mode==='offline'?'🤖 آفلاین: بازی مستقیم با بات‌ها و بدون WebSocket اجرا می‌شود. برای شروع شخصیت را انتخاب کن.':'🌐 آنلاین: روم بساز یا با کد وارد شو. اتصال WebSocket فقط در این حالت فعال می‌شود.';root.hidden=mode!=='online'||playing;const go=document.getElementById('go');if(go&&!go.disabled)go.textContent=mode==='offline'?'▶ شروع آفلاین با بات‌ها':myId===null?'🌐 ابتدا وارد روم شو':isHost()?'▶ شروع مسابقه آنلاین':'⏳ منتظر میزبان روم';}
function changeMode(next){if(mode===next)return;if(socket){socket.onclose=null;socket.close();socket=null;}pendingStart=null;lastState=null;myId=null;room='';roster=[];picks.clear();playing=false;window.NET.guest=false;window.NET.botPower=1;mode=next;$('#netLogin').hidden=false;$('#netLobby').hidden=true;note('');if(me)offlineMenu();updateMode();}
offlineButton.addEventListener('click',()=>changeMode('offline'));
onlineButton.addEventListener('click',()=>changeMode('online'));
function reset(text){pendingStart=null;lastState=null;myId=null;room='';roster=[];picks.clear();playing=false;window.NET.guest=false;$('#netLogin').hidden=false;$('#netLobby').hidden=true;note(text||'');if(me)offlineMenu();root.hidden=(mode!=="online");updateMode();}
function connect(init){if(mode!=='online')return;if(!location.host||location.protocol==='file:'){note('برای آنلاین باید بازی را با node server.js اجرا کنید');return}if(socket){socket.onclose=null;socket.close()}socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host);socket.onopen=()=>send(init);socket.onclose=()=>reset('ارتباط قطع شد');socket.onerror=()=>note('سرور در دسترس نیست');socket.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}receive(m)}}
$('#netCreate').onclick=()=>connect({t:'create',name:$('#netName').value});
$('#netJoin').onclick=()=>connect({t:'join',code:$('#netCode').value.trim().toUpperCase(),name:$('#netName').value});
$('#netLeave').onclick=()=>changeMode('offline');
$('#netInvite').onclick=()=>{const u=location.origin+'/?room='+room;navigator.clipboard?.writeText(u).then(()=>note('لینک کپی شد'),()=>note(u))||note(u)};
const link=new URLSearchParams(location.search).get('room');if(link)$('#netCode').value=link.toUpperCase();
function players(list){roster=list;$('#netPlayers').textContent='بازیکنان: '+list.map(p=>p.name).join('، ');if(playing&&isHost()){for(const f of F)if(f.remote&&!list.some(p=>p.id===f.remote)){f.remote=0;f.ai=1;f.name+=' (ربات)'}}}
function receive(m){
 if(m.t==='pong'){if(typeof m.ts==='number'){const rtt=Math.max(0,Date.now()-m.ts);currentPing=currentPing===null?rtt:currentPing*.70+rtt*.30;}return;}
 if(m.t==='room'){myId=m.id;room=m.code;updateMode();$('#netRoom').textContent=room;$('#netLogin').hidden=true;$('#netLobby').hidden=false;$('#netStart').hidden=!isHost();$('#netBotsLabel').hidden=!isHost();note(isHost()?'دوستانت را دعوت کن':'منتظر سازنده روم…');return}
 if(m.t==='players'){players(m.list);return}
 if(m.t==='error'){note(m.e||'خطا');return}
 if(m.t==='closed'){reset('سازنده روم خارج شد');return}
 if(m.t!=='msg'||!m.d)return;
 const d=m.d;if(isHost()){
  if(d.k==='pick'&&!playing){if(CL[d.cls]&&CH[d.ci])picks.set(m.from,d)}
  else if(d.k==='input'&&playing){const f=F.find(x=>x.remote===m.from);if(f){const o=f.net||(f.net={i:{},once:{}});o.i=safeInput(d.i);for(const k of ['dash','jump','ultimate','wave','taunt'])if(d.once?.[k])o.once[k]=true;f.camYaw=finite(d.cam,0);f.aimPitch=finite(d.pitch,0);f.yaw=finite(d.yaw,0)}}
  else if(d.k==='item'&&playing){handleItem(m.from,d)}
 }else{
  if(d.k==='start')begin(d.players,d.allowed,d.botPower);
  else if(d.k==='state'){if(playing)applyState(d);else if(pendingStart)lastState=d;}
  else if(d.k==='motion'&&playing)applyMotion(d);
  else if(d.k==='end'&&playing){note('مسابقه تمام شد؛ برای مسابقه بعدی منتظر میزبان بمان');roundEnded=true;playing=false;window.NET.guest=false;offlineMenu();}
 }}
function finite(n,fallback=0){return typeof n==='number'&&Number.isFinite(n)?Math.max(-10000,Math.min(10000,n)):fallback}
function safeInput(i){return {f:Math.max(-1,Math.min(1,finite(i?.f))),s:Math.max(-1,Math.min(1,finite(i?.s))),fire:!!i?.fire,dash:!!i?.dash,wave:!!i?.wave,ultimate:!!i?.ultimate,jump:!!i?.jump,taunt:!!i?.taunt,walk:!!i?.walk}}
const originalStart=start,offlineMenu=toMenu;
// Keep solo mode fully functional when not connected.
start=function(cls,ci){if(mode==='offline')return originalStart(cls,ci);if(myId===null){note('اول روم بساز یا وارد روم شو');root.hidden=false;return;}if(!window.arenaBooted||!CH.length){note('مدل‌ها هنوز آماده نیستند');return}if(!isHost()){note('فقط سازنده روم شروع می‌کند');return}const picksFor=roster.map(p=>{const pick=p.id===0?{cls,ci,thunder:window.V33_WHITE_SELECTION?.()===CH[ci]?.n}:picks.get(p.id)||{cls:'fire',ci:0,thunder:false};return {id:p.id,name:p.name,cls:CL[pick.cls]?pick.cls:'fire',ci:CH[pick.ci]?pick.ci:0,modelName:CH[pick.ci]?.n||CH[0]?.n,thunder:!!pick.thunder}});const requestedBots=Math.max(0,Math.min(3,Number($('#v46BotCount').value)||0));const power=Math.max(.7,Math.min(1.35,Number($('#v46BotPower').value)||1));for(let j=1;j<=requestedBots&&picksFor.length<4;j++)picksFor.push({id:-j,name:'ربات '+j,cls:Object.keys(CL)[j%3],ci:(ci+j)%CH.length,modelName:CH[(ci+j)%CH.length]?.n});if(picksFor.length<2){note('حداقل دو مبارز لازم است');return}msg({k:'start',players:picksFor,allowed:[...v24Allowed],botPower:power});begin(picksFor,[...v24Allowed],power)};
$('#netStart').onclick=()=>start(pw,sel);
// Keep pick updates tiny and only while a room lobby is open.
setInterval(()=>{root.hidden=(mode!=='online'||playing);if(mode==='online'&&myId>0&&!playing&&me===null)msg({k:'pick',cls:pw,ci:sel,thunder:window.V33_WHITE_SELECTION?.()===CH[sel]?.n})},650);
function nameTag(label){
 // The tag is attached to the 3D actor and remains visible as the actor moves.
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;
 const ctx=canvas.getContext('2d');ctx.fillStyle='rgba(5,15,27,.76)';ctx.fillRect(6,7,244,48);
 ctx.strokeStyle='#71e0ff';ctx.strokeRect(6.5,7.5,243,47);
 ctx.fillStyle='#ffffff';ctx.font='bold 25px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText(String(label||'Player').slice(0,16),128,32,232);
 const t=new THREE.CanvasTexture(canvas);const material=new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false,depthWrite:false});
 const sprite=new THREE.Sprite(material);sprite.scale.set(1.65,.42,1);sprite.position.set(0,3.05,0);sprite.renderOrder=999;
 return sprite;
}
function begin(players,allowed,botPower=1){
 // A guest may receive START while its 30MB+ character pack is still loading.
 // Never discard that START; wait until every requested model is registered.
 if(!Array.isArray(players)||!players.length)return;
 if(!window.arenaBooted||!CH.length||players.some(p=>p.modelName&&!CH.some(ch=>ch.n===p.modelName))){
   pendingStart={players,allowed,botPower,since:pendingStart?.since||performance.now()};const missing=players.filter(p=>p.modelName&&!CH.some(ch=>ch.n===p.modelName)).map(p=>p.modelName);note('در حال بارگذاری مدل‌ها: '+missing.slice(0,2).join('، '));return;
 }
 pendingStart=null;
 window.NET.botPower=Math.max(.7,Math.min(1.35,Number(botPower)||1));if(!players?.length)return;const mine=players.find(p=>p.id===myId);if(!mine)return;window.NET.guest=!isHost();playing=false;roundEnded=false;const findCi=p=>{const ix=p.modelName?CH.findIndex(c=>c.n===p.modelName):-1;return ix>=0?ix:(CH[p.ci]?p.ci:0)};
 originalStart(mine.cls,findCi(mine));for(const f of F)S.remove(f.g,f.bar);F.length=0;for(const p of PR){S.remove(p.m);disposeElementalShot(p.m)}PR.length=0;for(const o of COIN_DROPS)S.remove(o.m);COIN_DROPS.length=0;
 v24Allowed=new Set((allowed||[]).filter(id=>V24_ITEMS.some(x=>x.id===id)));v24Menu();
 for(const r of players){const f=mk(r.cls,r.name,r.id<0?1:0,findCi(r));f.v33ThunderHero=!!r.thunder;f.netId=r.id;f.netTimeline=[];f.netSequence=-1;if(f.ch?.h)f.ch.h.visible=true;if(r.id>=0&&r.id!==myId){f.nameTag=nameTag(r.name);f.g.add(f.nameTag)}f.items=[];f.itemCooldowns={};f.frostTimer=0;f.chronoTimer=0;if(r.id===myId)me=f;else if(isHost()&&r.id>0)f.remote=r.id}
 me.camYaw=me.yaw;v24SlotsRender();over=false;acc=0;motionAcc=0;stateAcc=0;playing=true;root.hidden=true;perfPanel.style.display='block';note('مسابقه آنلاین شروع شد: '+players.length+' مبارز');if(lastState){const state=lastState;lastState=null;applyState(state);} }
const oldBuy=v24Buy,oldSell=v24Sell,oldActivate=v24Activate;
function handleItem(from,d){const f=F.find(a=>a.netId===from);if(!f)return;const it=V24_ITEMS.find(i=>i.id===d.id);if(d.action==='activate'){const ix=Math.floor(d.index);if(ix<0||ix>=6||!Number.isInteger(ix)||f.dead)return;const item=V24_ITEMS.find(i=>i.id===f.items?.[ix]);if(!item||item.type!=='active'||(f.itemCooldowns?.[item.id]||0)>0)return;if(item.id==='frost')f.frostTimer=4;if(item.id==='chrono')f.chronoTimer=2;f.itemCooldowns[item.id]=item.cd;return}
 if(!it||!v24Allowed.has(it.id))return;f.items||=[];if(d.action==='buy'){if(f.items.includes(it.id)||f.items.length>=6||f.money<it.price)return;f.money-=it.price;f.items.push(it.id);if(it.id==='arcane'){f.maxMana+=20;f.mana=Math.min(f.maxMana,f.mana+20)}}else if(d.action==='sell'){if(!f.items.includes(it.id))return;f.items=f.items.filter(id=>id!==it.id);f.money+=Math.floor(it.price*.7);if(it.id==='arcane'){f.maxMana=Math.max(100,f.maxMana-20);f.mana=Math.min(f.mana,f.maxMana)}if(it.id==='frost')f.frostTimer=0;if(it.id==='chrono')f.chronoTimer=0}}
// Snapshot contains only compact, validated numeric state: no client-side combat authority.
const scalarKeys=['hp','mana','maxMana','money','score','deaths','dead','baseY','airY','vy','dash','dcd','cd','wcd','ultimateCd','jumpCd','slow','mv','mvT','runRate','frostTimer','chronoTimer','vx','vz','walking','groundSpeed','hitReact'];
// Dedicated lightweight motion channel, independent from combat and inventory snapshots.
let hostMotionSeq=0;
function makeMotion(){return {k:'motion',seq:++hostMotionSeq,f:F.map(f=>({
 id:f.netId,x:f.x,z:f.z,yaw:f.yaw,vx:f.vx||0,vz:f.vz||0,
 y:(f.baseY||0)+(f.airY||0),mv:f.mvT||0,
 ac:f.netActionSerial||0,an:f.action?.name||null,at:f.action?.time||0,al:f.action?.length||0,ap:f.action?.priority||0,au:!!f.action?.upper,
 jp:f.jumpPhase||null,jt:f.jumpPhaseTime||0,
}))}}
function makeState(){return {k:'state',tick:performance.now(),f:F.map(f=>({id:f.netId,x:f.x,z:f.z,yaw:f.yaw,cam:f.camYaw,pitch:f.aimPitch||0,s:scalarKeys.map(k=>Number.isFinite(f[k])?f[k]:0),items:f.items||[],cool:f.itemCooldowns||{},phase:f.jumpPhase||null,action:f.action?.name||null})),clones:window.NARUTO_CLONE_NET?.snapshot()||[],infernos:window.INFERNO_NET?.snapshot()||[],bolts:window.V32_THUNDER_NET?.snapshot()||[],kills:window.ARENA_KILL_FEED?.snapshot()||[],p:PR.slice(0,40).map(p=>({x:p.m?.position.x||0,y:p.m?.position.y||0,z:p.m?.position.z||0,c:p.kind||p.c?.col||0})),end:!!over}}
// Host-authoritative projectiles: render snapshots smoothly between state packets.
// This is visual-only; all collision and damage are resolved by the host.
const shots=[];
function shotsTick(data){
 if(!Array.isArray(data))return;
 const now=performance.now();
 while(shots.length<data.length){
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(.17,10,8),
   new THREE.MeshBasicMaterial({color:0xffae44,transparent:true,opacity:.95,depthWrite:false}));
  S.add(mesh);shots.push({mesh,start:null,target:null,startAt:now,endAt:now});
 }
 for(let i=0;i<shots.length;i++){
  const p=shots[i],v=data[i];p.mesh.visible=!!v;
  if(!v)continue;
  const next={x:finite(v.x),y:finite(v.y),z:finite(v.z)};
  if(!p.target){p.start={...next};p.target=next;p.mesh.position.set(next.x,next.y,next.z);}
  else {
   const fraction=Math.min(1,Math.max(0,(now-p.startAt)/Math.max(1,p.endAt-p.startAt)));
   p.start={x:p.start.x+(p.target.x-p.start.x)*fraction,y:p.start.y+(p.target.y-p.start.y)*fraction,z:p.start.z+(p.target.z-p.start.z)*fraction};
   p.target=next;
  }
  p.startAt=now;p.endAt=now+1000/NETWORK.STATE_HZ;
 }
}
function animateShots(){const now=performance.now();for(const p of shots){if(!p.mesh.visible||!p.target)continue;
 const a=Math.max(0,Math.min(1,(now-p.startAt)/Math.max(1,p.endAt-p.startAt)));
 p.mesh.position.set(p.start.x+(p.target.x-p.start.x)*a,p.start.y+(p.target.y-p.start.y)*a,p.start.z+(p.target.z-p.start.z)*a);
}}
// V58 transport and replication core: local player owns its render transform,
// host owns combat and bots, everyone else is render-only.
const NETWORK={INTERPOLATION_MS:125,EXTRAPOLATION_MS:100,HOST_HZ:25,STATE_HZ:15,INPUT_HZ:30};
let lastMotionAt=0,rxMotions=0,lastRxRate=performance.now(),motionHz=0;
function pushMotion(f,a,seq,now){
 if(!Number.isFinite(a.x)||!Number.isFinite(a.z))return;
 if(seq<=(f.netSequence??-1))return;
 f.netSequence=seq;
 const list=f.netTimeline||(f.netTimeline=[]);
 // Each player may be represented in the same frame; receiver-local monotonic timestamps
 // are used instead of attempting to synchronize browser performance clocks.
 // A stable time axis keeps the animation smooth even if WebSocket messages arrive in bursts.
 const previous=list[list.length-1];
 const interval=1000/NETWORK.HOST_HZ;
 const clock=previous?Math.max(now-interval*2,Math.min(now+interval,previous.t+interval*Math.max(1,seq-(f.netPrevSeq??seq-1)))):now;
 const sample={t:clock,x:finite(a.x),z:finite(a.z),yaw:finite(a.yaw),
  vx:finite(a.vx),vz:finite(a.vz),y:finite(a.y),mv:Math.max(0,Math.min(1,finite(a.mv)))};
 f.netPrevSeq=seq;
 list.push(sample);if(list.length>16)list.splice(0,list.length-16);
 if(f!==me){f.vx=sample.vx;f.vz=sample.vz;f.mvT=sample.mv;}
 if(f!==me&&!f.netPositionReady){f.x=sample.x;f.z=sample.z;f.yaw=sample.yaw;f.netPositionReady=true;}
 // An action has its own monotonically increasing identity. Replicate it once,
 // then let the guest's render loop advance the clip at its native frame rate.
 if(f!==me&&f.netLastActionSerial!==a.ac&&Number.isInteger(a.ac)){
  f.netLastActionSerial=a.ac;
  if(typeof a.an==='string'&&ANIMATION_PACK.clips[a.an]){
   f.action={name:a.an,time:Math.max(0,finite(a.at)),length:Math.max(.06,finite(a.al,.4)),priority:finite(a.ap),upper:!!a.au};
  }else if(f!==me){f.action=null;}
 }
 // Interpolated remote fighters require jump phase, not just height.
 if(f!==me&&typeof a.jp==='string'&&a.jp!==f.jumpPhase){f.jumpPhase=a.jp;f.jumpPhaseTime=finite(a.jt);}
 if(f!==me&&a.jp===null)f.jumpPhase=null;

 // Local entity NEVER applies host transform snapshots to its visible coordinates.
 if(f===me)f.netAuthority=sample;
}
function applyMotion(d){
 if(!Array.isArray(d.f)||!Number.isInteger(d.seq))return;
 const now=performance.now();lastMotionAt=now;rxMotions++;
 if(now-lastRxRate>=2000){motionHz=Math.round(1000*rxMotions/(now-lastRxRate));rxMotions=0;lastRxRate=now;}
 for(const a of d.f){const f=F.find(v=>v.netId===a.id);if(f)pushMotion(f,a,d.seq,now);}
}
function applyState(d){
 if(!Array.isArray(d.f))return;
 const now=performance.now();
 for(const src of d.f){
  const f=F.find(v=>v.netId===src?.id);if(!f||!Array.isArray(src.s))continue;
  if(!f.netTimeline?.length){
   // A slow combat snapshot can seed a missing actor, but never overrides smooth motion.
   pushMotion(f,{x:src.x,z:src.z,yaw:src.yaw,vx:0,vz:0,mv:0},-1,now);
  }
  for(let n=0;n<scalarKeys.length;n++){
   const k=scalarKeys[n];
   // Host snapshots are delayed: do not overwrite local motion integrator or running gait.
   if(f!==me && ['airY','vy','mv','mvT','runRate','walking','groundSpeed','vx','vz'].includes(k))continue;
   if(f===me && ['vx','vz','mv','mvT','runRate','walking','groundSpeed','airY','vy','jumpCd','cd','dash','dcd','wcd','ultimateCd'].includes(k))continue;
   if(Number.isFinite(src.s[n]))f[k]=finite(src.s[n]);
  }
  f.items=Array.isArray(src.items)?src.items.filter(id=>V24_ITEMS.some(v=>v.id===id)):[];
  f.itemCooldowns=src.cool||{};
  if(f!==me){
   f.jumpPhase=src.phase;
   // Animation actions are driven by sequenced motion messages, never slow combat snapshots.
  }
  f.bar.visible=f.dead<=0;f.g.visible=f.dead<=0;
  // Fix stale hidden skinned models left over from the old lightweight fallback.
  if(f.ch?.h)f.ch.h.visible=f.dead<=0;
 }
 window.NARUTO_CLONE_NET?.apply(d.clones||[]);
 window.INFERNO_NET?.apply(d.infernos||[]);
 window.V32_THUNDER_NET?.apply(d.bolts||[]);
 shotsTick(d.p);window.ARENA_KILL_FEED?.apply(d.kills||[]);
 if(v24ShopOpen)v24Render();
 const countEl=document.getElementById('coinCount');if(countEl)countEl.textContent=(me.money||0).toLocaleString('en-US');
}
setInterval(()=>{if(pendingStart&&!playing&&mode==='online'&&myId!==null){const p=pendingStart;begin(p.players,p.allowed,p.botPower);}},450);
function readLocalInput(){
 const i={f:(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)+(tj.f||0),
 s:(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+(tj.s||0),
 fire:!!keys.M||(tb.fire&&aim.ok),dash:keys.ShiftLeft||keys.ShiftRight||tb.dash,
 wave:keys.KeyE||tb.wave,ultimate:keys.KeyR||tb.ultimate,
 jump:keys.Space||keys.KeyQ||tb.jump,taunt:keys.KeyT,
 walk:keys.ControlLeft||keys.ControlRight};
 if(v24ShopOpen)for(const k of Object.keys(i))i[k]=false;
 return i;
}
function moveOwnLocally(f,dt){
 // This simulation runs at *render FPS*, never at network packet frequency.
 // It is intentionally visual only: hits, economy and bots run on the host.
 const i=readLocalInput(),angle=Number.isFinite(f.camYaw)?f.camYaw:f.yaw;
 // Cosmetic prediction only. The host still validates mana, cooldowns and hits.
 f.cd=Math.max(0,(f.cd||0)-dt);f.jumpCd=Math.max(0,(f.jumpCd||0)-dt);f.dcd=Math.max(0,(f.dcd||0)-dt);f.wcd=Math.max(0,(f.wcd||0)-dt);f.ultimateCd=Math.max(0,(f.ultimateCd||0)-dt);
 if(i.fire&&f.cd<=0&&f.dead<=0&&!v24ShopOpen){
  playAction(f,ATTACK_CLIPS[f.cls],f.cls==='volt'?.25:.40,1,true);f.cd=Math.max(.12,f.c.cd);
 }
 if(i.wave&&!f.netVisualWaveHeld&&f.wcd<=.12&&f.dead<=0){
  playAction(f,'Spell_Double_Shoot_Loop',.38,3,true);f.wcd=6;
 }
 if(i.ultimate&&!f.netVisualUltHeld&&f.ultimateCd<=.12&&f.dead<=0){
  playAction(f,'Spell_Double_Enter',.55,7,false);f.ultimateCd=16;
 }
 f.netVisualUltHeld=!!i.ultimate;
 if(i.taunt&&!f.netVisualTauntHeld&&f.dead<=0){playAction(f,'Action_dance',1,0,false)}
 f.netVisualTauntHeld=!!i.taunt;
 f.netVisualWaveHeld=!!i.wave;
 if(i.jump&&!f.netVisualJumpHeld&&!f.jumpPhase&&f.jumpCd<=.12&&f.dead<=0)beginJump(f);
 f.netVisualJumpHeld=!!i.jump;
 if(f.jumpPhase)updateJump(f,dt);

 const sy=Math.sin(angle),cy=Math.cos(angle);
 let fx=-sy*i.f+cy*i.s,fz=-cy*i.f-sy*i.s;
 const length=Math.hypot(fx,fz);if(length>1){fx/=length;fz/=length;}
 const attempting=length>.06;
 let speed=f.slow>0?5:9.5;
 if(i.walk)speed=Math.min(speed,3.8);
 if(f.items?.includes('storm'))speed*=1.12;
 const airborne=f.jumpPhase==='air'||f.jumpPhase==='takeoff';
 const currentSpeed=Math.hypot(f.vx||0,f.vz||0);
 const rate=airborne?(attempting?4.8:1.55):attempting?(currentSpeed<1.6?13.5:9.2):17.5;
 const mix=1-Math.exp(-rate*dt);
 f.vx=(f.vx||0)+(fx*speed-(f.vx||0))*mix;
 f.vz=(f.vz||0)+(fz*speed-(f.vz||0))*mix;
 if(!attempting&&!airborne&&Math.hypot(f.vx,f.vz)<.055){f.vx=0;f.vz=0;}
 if(i.dash&&!f.netDashLatch&&f.dcd<=.12){
  f.localDashEnd=performance.now()+165;f.dcd=2.5;
  playAction(f,'Dodge_roll',.28,5,false);
  f.localDashX=attempting?fx:-sy;f.localDashZ=attempting?fz:-cy;
 }
 f.netDashLatch=!!i.dash;
 const dashing=performance.now()<(f.localDashEnd||0);
 const velX=dashing?f.localDashX*34:f.vx;
 const velZ=dashing?f.localDashZ*34:f.vz;
 const oldX=f.x,oldZ=f.z;
 f.x=Math.max(-A,Math.min(A,f.x+velX*dt));
 f.z=Math.max(-A,Math.min(A,f.z+velZ*dt));
 for(const p of P){
  if(p.minY&&actorY(f)+1.2<p.minY)continue;
  const dx=f.x-p.x,dz=f.z-p.z,dist=Math.hypot(dx,dz);
  if(dist<p.r+.6){f.x=p.x+(dist>.0001?dx/dist:1)*(p.r+.6);f.z=p.z+(dist>.0001?dz/dist:0)*(p.r+.6);}
 }
 for(const a of BATTLE_LEVELS){
  if(Math.abs(f.x-a.cx)<a.half-.02&&Math.abs(f.z-a.cz)<a.half-.02&&(f.baseY||0)<a.roofHeight-1){
   const ramp=Math.abs(f.x-a.cx)<a.rampHalf+.05&&Math.abs(f.z-(a.cz-a.side*a.half))<1.6;
   if(!ramp){f.x=oldX;f.z=oldZ;}
  }
 }
 f.x=Math.max(-A,Math.min(A,f.x));f.z=Math.max(-A,Math.min(A,f.z));
 f.mvT=attempting?Math.min(1,Math.hypot(f.x-oldX,f.z-oldZ)/Math.max(.0001,dt*speed)):0;
 f.runRate=dashing?1.5:Math.max(.5,Math.min(1.35,Math.hypot(f.vx,f.vz)/9.5));
 if(f.mvT>.05)f.moveYaw=Math.atan2(-(f.x-oldX),-(f.z-oldZ));
 f.yaw=angle;
 // Only correct a confirmed large divergence. Do not rubber-band from the last delayed packet.
 const auth=f.netAuthority;
 if(auth){
  const age=Math.min(.18,Math.max(0,(performance.now()-auth.t)/1000));
  const hx=auth.x+auth.vx*age,hz=auth.z+auth.vz*age;
  const error=Math.hypot(hx-f.x,hz-f.z);
  if(error>15){f.x=hx;f.z=hz;f.vx=auth.vx;f.vz=auth.vz;f.netAuthority=null;}
 }
}
function renderRemote(f,dt,renderTime){
 const samples=f.netTimeline||[];if(!samples.length)return;
 while(samples.length>2&&samples[1].t<renderTime)samples.shift();
 let a=samples[0],b=samples[1];
 let x=a.x,z=a.z,yaw=a.yaw,height=a.y;
 if(b){
  const n=Math.max(0,Math.min(1,(renderTime-a.t)/Math.max(1,b.t-a.t)));
  x=a.x+(b.x-a.x)*n;z=a.z+(b.z-a.z)*n;height=a.y+(b.y-a.y)*n;
  yaw=a.yaw+Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw))*n;
 }else{
  const extrap=Math.max(0,Math.min(NETWORK.EXTRAPOLATION_MS,(renderTime-a.t)))/1000;
  x+=a.vx*extrap;z+=a.vz*extrap;
 }
 // Interpolation target is already smoothed: no second 20Hz jump-and-snap loop.
 const error=Math.hypot(x-f.x,z-f.z);
 if(error>14){f.x=x;f.z=z;f.yaw=yaw;}
 else{
  const k=1-Math.exp(-dt*30);
  f.x+=(x-f.x)*k;f.z+=(z-f.z)*k;
  f.yaw+=Math.atan2(Math.sin(yaw-f.yaw),Math.cos(yaw-f.yaw))*k;
 }
 // Interpolate vertical motion at motion rate, not at the slower combat snapshot rate.
 const vertical=height-(f.baseY||0);
 if(Number.isFinite(vertical))f.airY+=(vertical-(f.airY||0))*(1-Math.exp(-dt*20));
}
const NET={guest:false,botPower:1,
 input(f){const o=f.net;if(!o)return {};const i={...o.i,...o.once};o.once={};return i;},
 order(action,value){if(!playing||isHost())return;if(action==='activate')msg({k:'item',action,index:value});else msg({k:'item',action,id:value});},
 guestTick(dt){
  const renderTime=performance.now()-NETWORK.INTERPOLATION_MS;
  animateShots();
  for(const f of F){
   if(f===me)moveOwnLocally(f,dt);else renderRemote(f,dt,renderTime);
   const alive=f.dead<=0;
   f.g.visible=alive;f.bar.visible=alive;
   if(f.ch?.h)f.ch.h.visible=alive;
   if(!alive){animateDeath(f,dt);continue;}
   f.g.position.set(f.x,actorY(f),f.z);f.g.rotation.y=f.yaw;
   anim(f,dt); // Original rig and animation, not a low-poly proxy.
   f.bar.position.set(f.x,2.7+actorY(f),f.z);
   f.bar.quaternion.copy(C.quaternion);
   f.bar.scale.x=Math.max(.001,f.hp/100);
  }
 },
 frame(dt){
  if(!playing)return;
  if(isHost())for(const f of F)if(f.remote){
   f.frostTimer=Math.max(0,(f.frostTimer||0)-dt);
   f.chronoTimer=Math.max(0,(f.chronoTimer||0)-dt);
   for(const k of Object.keys(f.itemCooldowns||{}))f.itemCooldowns[k]=Math.max(0,f.itemCooldowns[k]-dt);
  }
  motionAcc+=dt;stateAcc+=dt;
  if(isHost()){
   if(motionAcc>=1/NETWORK.HOST_HZ){motionAcc%=1/NETWORK.HOST_HZ;msg(makeMotion());}
   if(stateAcc>=1/NETWORK.STATE_HZ){stateAcc%=1/NETWORK.STATE_HZ;msg(makeState());}
  }else if(motionAcc>=1/NETWORK.INPUT_HZ){
   motionAcc%=1/NETWORK.INPUT_HZ;
   const i=safeInput(readLocalInput());
   msg({k:'input',i,once:{jump:i.jump,dash:i.dash,wave:i.wave,ultimate:i.ultimate,taunt:i.taunt},
    yaw:me.yaw,cam:me.camYaw,pitch:cameraRig.pitch});
   v43Lock.pulse=false;
  }
 },
 diagnostics(){return {motionHz,lastMotionAge:Math.round(performance.now()-lastMotionAt),fps:currentFPS,ping:currentPing};}
};
window.NET=NET;window.ArenaMode={get:()=>mode,set:changeMode};updateMode();
// Entering main menu after a round is replicated to guests. The socket remains open.
toMenu=function(){if(playing&&isHost()){msg({k:'end'});playing=false}window.NET.guest=false;offlineMenu();root.hidden=mode!=='online';updateMode();for(const p of shots){S.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose()}shots.length=0};
})();
