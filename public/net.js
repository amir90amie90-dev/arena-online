/* Arena V25: host-authoritative room play. The game itself remains V24. */
(()=>{'use strict';
let mode="offline",socket=null,myId=null,room='',roster=[],picks=new Map(),playing=false,acc=0,motionAcc=0,stateAcc=0,sendCount=0,latestInput={},once={},lastHud=0,roundEnded=false,pendingStart=null,lastState=null;
// V57: lightweight, always-visible remote representations based on TLH V8's fallback avatars.
let liteVisuals=true;
const root=document.createElement('div');root.dir='rtl';root.id='onlineRoom';root.style.cssText='position:fixed;left:12px;top:12px;z-index:11000;background:rgba(11,17,30,.95);border:1px solid #70b8b0;color:white;border-radius:12px;padding:12px;width:244px;max-width:calc(100vw - 24px);font:13px Tahoma,Arial,sans-serif;box-shadow:0 6px 25px #0008';
root.innerHTML=`<div style="font-weight:bold;font-size:16px;margin-bottom:8px">🌐 Arena Online V57</div><div id="netLogin"><input id="netName" maxlength="16" placeholder="نام بازیکن" value="بازیکن"/><button id="netCreate">ساخت روم آنلاین</button><input id="netCode" maxlength="5" placeholder="کد روم"/><button id="netJoin">ورود به روم</button></div><div id="netLobby" hidden><div>کد اتاق: <strong id="netRoom" style="font-size:20px;letter-spacing:3px"></strong></div><button id="netInvite">کپی لینک دعوت</button><div id="netPlayers" style="margin:8px 0"></div><div id="netBotsLabel" style="background:#ffffff0b;border-radius:8px;padding:8px;margin:6px 0"><b>تنظیمات کاستوم روم (فقط میزبان)</b><label style="display:block;margin:7px 0 3px">تعداد بات‌ها <select id="v46BotCount" style="max-width:90px"><option value="0">۰</option><option value="1">۱</option><option value="2">۲</option><option value="3" selected>۳</option></select></label><label style="display:block;margin:7px 0 3px">قدرت بات‌ها <select id="v46BotPower"><option value="0.7">آسان</option><option value="1" selected>معمولی</option><option value="1.35">سخت</option></select></label><small>حداکثر ۴ مبارز شامل بازیکن‌ها و بات‌ها</small></div><button id="netStart">شروع مسابقه</button><button id="netLeave">خروج از روم</button></div><div id="netStatus" style="margin-top:5px;font-size:12px;color:#a8e4d7"></div>`;
// Compact real-time diagnostic panel; FPS measures rendered frames, ping measures WS round trip.
const perfPanel=document.createElement('div');perfPanel.id='arenaNetPerformance';
perfPanel.style.cssText='position:fixed;left:8px;top:82px;z-index:6000;background:rgba(7,12,22,.55);color:#e1f4ff;border:1px solid #ffffff24;border-radius:5px;padding:3px 6px;font:10px/1.35 monospace;pointer-events:none;direction:ltr;display:none';
perfPanel.textContent='FPS -- | PING --';document.body.appendChild(perfPanel);
const liteButton=document.createElement('button');liteButton.id='arenaLiteToggle';liteButton.style.cssText='position:fixed;left:8px;top:111px;z-index:6000;background:#172b3b;color:white;border:1px solid #6ea6b8;border-radius:6px;padding:5px 8px;font:11px Tahoma;display:none';
liteButton.textContent='🎭 مدل سبک: روشن';document.body.appendChild(liteButton);
liteButton.addEventListener('click',()=>{liteVisuals=!liteVisuals;liteButton.textContent='🎭 مدل سبک: '+(liteVisuals?'روشن':'خاموش');for(const f of F)syncAvatarVisual(f);});
function makeLiteAvatar(f){
 // This rendering path has independent meshes: a failed/missing skinned character never leaves only an HP bar.
 const group=new THREE.Group(),color=f.ai?0xffb74d:f===me?0x4bd4ff:0x9fe5b0;
 const material=new THREE.MeshStandardMaterial({color,roughness:.72,metalness:.08});
 const body=new THREE.Mesh(new THREE.CylinderGeometry(.31,.43,1.08,10),material);body.position.y=.87;
 const head=new THREE.Mesh(new THREE.SphereGeometry(.27,12,10),new THREE.MeshStandardMaterial({color:0xf9d2ac,roughness:.85}));head.position.y=1.69;
 const legmat=new THREE.MeshStandardMaterial({color:0x2d3e51,roughness:.84});
 for(const side of [-1,1]){const leg=new THREE.Mesh(new THREE.CylinderGeometry(.14,.16,.66,8),legmat);leg.position.set(side*.20,.33,0);group.add(leg)}
 const visor=new THREE.Mesh(new THREE.BoxGeometry(.37,.085,.12),new THREE.MeshBasicMaterial({color:0x202c42}));visor.position.set(0,1.70,-.245);
 group.add(body,head,visor);group.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false}});return group;
}
function syncAvatarVisual(f){if(!f||!f.g||!f.ch)return;
 const shouldLite=!!window.NET?.guest&&liteVisuals;
 if(shouldLite&&!f.liteAvatar){f.liteAvatar=makeLiteAvatar(f);f.g.add(f.liteAvatar)}
 if(f.liteAvatar)f.liteAvatar.visible=shouldLite;
 // Do not display two avatars on top of each other; restore native rig on toggle.
 if(f.ch.h)f.ch.h.visible=!shouldLite;
}

let perfFrames=0,perfLast=performance.now(),currentFPS=0,currentPing=null,oldPing=0;
function perfFrame(now){perfFrames++;if(now-perfLast>=950){currentFPS=Math.round(perfFrames*1000/(now-perfLast));perfFrames=0;perfLast=now;perfPanel.textContent='FPS '+currentFPS+' | PING '+(mode==='online'&&socket?.readyState===WebSocket.OPEN?(currentPing===null?'--':Math.round(currentPing)+'ms'):'OFFLINE');perfPanel.style.display=playing?'block':'none';}requestAnimationFrame(perfFrame)}requestAnimationFrame(perfFrame);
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
start=function(cls,ci){if(mode==='offline')return originalStart(cls,ci);if(myId===null){note('اول روم بساز یا وارد روم شو');root.hidden=false;return;}if(!CH.length){note('مدل‌ها هنوز آماده نیستند');return}if(!isHost()){note('فقط سازنده روم شروع می‌کند');return}const picksFor=roster.map(p=>{const pick=p.id===0?{cls,ci,thunder:window.V33_WHITE_SELECTION?.()===CH[ci]?.n}:picks.get(p.id)||{cls:'fire',ci:0,thunder:false};return {id:p.id,name:p.name,cls:CL[pick.cls]?pick.cls:'fire',ci:CH[pick.ci]?pick.ci:0,modelName:CH[pick.ci]?.n||CH[0]?.n,thunder:!!pick.thunder}});const requestedBots=Math.max(0,Math.min(3,Number($('#v46BotCount').value)||0));const power=Math.max(.7,Math.min(1.35,Number($('#v46BotPower').value)||1));for(let j=1;j<=requestedBots&&picksFor.length<4;j++)picksFor.push({id:-j,name:'ربات '+j,cls:Object.keys(CL)[j%3],ci:(ci+j)%CH.length,modelName:CH[(ci+j)%CH.length]?.n});if(picksFor.length<2){note('حداقل دو مبارز لازم است');return}msg({k:'start',players:picksFor,allowed:[...v24Allowed],botPower:power});begin(picksFor,[...v24Allowed],power)};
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
   pendingStart={players,allowed,botPower,since:pendingStart?.since||performance.now()};const missing=players.filter(p=>p.modelName&&!CH.some(ch=>ch.n===p.modelName)).map(p=>p.modelName);note('در حال بارگذاری مدل‌ها: '+missing.slice(0,2).join('، '));if(window.arenaBooted&&CH.length&&performance.now()-pendingStart.since>10000){const ready=players.map(p=>CH.some(c=>c.n===p.modelName)?p:{...p,modelName:CH[p.ci]?.n||CH[0]?.n});pendingStart=null;return begin(ready,allowed,botPower);}return;
 }
 pendingStart=null;
 window.NET.botPower=Math.max(.7,Math.min(1.35,Number(botPower)||1));if(!players?.length)return;const mine=players.find(p=>p.id===myId);if(!mine)return;window.NET.guest=!isHost();playing=false;roundEnded=false;const findCi=p=>{const ix=p.modelName?CH.findIndex(c=>c.n===p.modelName):-1;return ix>=0?ix:(CH[p.ci]?p.ci:0)};
 originalStart(mine.cls,findCi(mine));for(const f of F)S.remove(f.g,f.bar);F.length=0;for(const p of PR){S.remove(p.m);disposeElementalShot(p.m)}PR.length=0;for(const o of COIN_DROPS)S.remove(o.m);COIN_DROPS.length=0;
 v24Allowed=new Set((allowed||[]).filter(id=>V24_ITEMS.some(x=>x.id===id)));v24Menu();
 for(const r of players){const f=mk(r.cls,r.name,r.id<0?1:0,findCi(r));f.v33ThunderHero=!!r.thunder;f.netId=r.id;if(r.id>=0&&r.id!==myId){f.nameTag=nameTag(r.name);f.g.add(f.nameTag)}f.items=[];f.itemCooldowns={};f.frostTimer=0;f.chronoTimer=0;if(r.id===myId)me=f;else if(isHost()&&r.id>0)f.remote=r.id}
 me.camYaw=me.yaw;v24SlotsRender();over=false;acc=0;motionAcc=0;stateAcc=0;playing=true;for(const f of F)syncAvatarVisual(f);liteButton.style.display=isHost()?'none':'block';root.hidden=true;perfPanel.style.display='block';note('مسابقه آنلاین شروع شد: '+players.length+' مبارز');if(lastState){const state=lastState;lastState=null;applyState(state);} }
const oldBuy=v24Buy,oldSell=v24Sell,oldActivate=v24Activate;
function handleItem(from,d){const f=F.find(a=>a.netId===from);if(!f)return;const it=V24_ITEMS.find(i=>i.id===d.id);if(d.action==='activate'){const ix=Math.floor(d.index);if(ix<0||ix>=6||!Number.isInteger(ix)||f.dead)return;const item=V24_ITEMS.find(i=>i.id===f.items?.[ix]);if(!item||item.type!=='active'||(f.itemCooldowns?.[item.id]||0)>0)return;if(item.id==='frost')f.frostTimer=4;if(item.id==='chrono')f.chronoTimer=2;f.itemCooldowns[item.id]=item.cd;return}
 if(!it||!v24Allowed.has(it.id))return;f.items||=[];if(d.action==='buy'){if(f.items.includes(it.id)||f.items.length>=6||f.money<it.price)return;f.money-=it.price;f.items.push(it.id);if(it.id==='arcane'){f.maxMana+=20;f.mana=Math.min(f.maxMana,f.mana+20)}}else if(d.action==='sell'){if(!f.items.includes(it.id))return;f.items=f.items.filter(id=>id!==it.id);f.money+=Math.floor(it.price*.7);if(it.id==='arcane'){f.maxMana=Math.max(100,f.maxMana-20);f.mana=Math.min(f.mana,f.maxMana)}if(it.id==='frost')f.frostTimer=0;if(it.id==='chrono')f.chronoTimer=0}}
// Snapshot contains only compact, validated numeric state: no client-side combat authority.
const scalarKeys=['hp','mana','maxMana','money','score','deaths','dead','baseY','airY','vy','dash','dcd','cd','wcd','ultimateCd','jumpCd','slow','mv','mvT','runRate','frostTimer','chronoTimer','vx','vz','walking','groundSpeed','hitReact'];
// Dedicated lightweight motion channel, independent from combat and inventory snapshots.
let hostMotionSeq=0;
function makeMotion(){return {k:'motion',seq:++hostMotionSeq,f:F.map(f=>({
 id:f.netId,x:f.x,z:f.z,yaw:f.yaw,vx:f.vx||0,vz:f.vz||0,
 y:(f.baseY||0)+(f.airY||0),mv:f.mvT||0
}))}}
function makeState(){return {k:'state',tick:performance.now(),f:F.map(f=>({id:f.netId,x:f.x,z:f.z,yaw:f.yaw,cam:f.camYaw,pitch:f.aimPitch||0,s:scalarKeys.map(k=>Number.isFinite(f[k])?f[k]:0),items:f.items||[],cool:f.itemCooldowns||{},phase:f.jumpPhase||null,action:f.action?.name||null})),clones:window.NARUTO_CLONE_NET?.snapshot()||[],infernos:window.INFERNO_NET?.snapshot()||[],bolts:window.V32_THUNDER_NET?.snapshot()||[],kills:window.ARENA_KILL_FEED?.snapshot()||[],p:PR.slice(0,40).map(p=>({x:p.m?.position.x||0,y:p.m?.position.y||0,z:p.m?.position.z||0,c:p.kind||p.c?.col||0})),end:!!over}}
let shots=[];
function shotsTick(data){if(!Array.isArray(data))return;while(shots.length<data.length){const m=new THREE.Mesh(new THREE.SphereGeometry(.17,8,6),new THREE.MeshBasicMaterial({color:0xffae44,emissive:0xff6611}));S.add(m);shots.push(m)}for(let i=0;i<shots.length;i++){shots[i].visible=i<data.length;if(i<data.length)shots[i].position.set(finite(data[i].x),finite(data[i].y),finite(data[i].z))}}
// Receive 15Hz movement snapshots even if combat state is sent only 5Hz.
// Local movement is predicted, remote movement is interpolated through a jitter buffer.
function applyMotion(d){
 if(!Array.isArray(d.f))return;
 const stamp=performance.now();
 for(const a of d.f){
  const f=F.find(v=>v.netId===a.id);if(!f)continue;
  if((f.lastMotionSeq||0)>=d.seq)continue;
  f.lastMotionSeq=d.seq;
  const sample={t:stamp,x:finite(a.x),z:finite(a.z),yaw:finite(a.yaw),vx:finite(a.vx),vz:finite(a.vz)};
  f.netAuthoritative=sample;
  f.netSamples||=[];
  f.netSamples.push(sample);
  while(f.netSamples.length>10)f.netSamples.shift();
  if(f!==me){f.vx=sample.vx;f.vz=sample.vz;f.mvT=Math.max(0,Math.min(1,finite(a.mv)));}
  if(!f.netRendered&&f!==me){f.x=sample.x;f.z=sample.z;f.yaw=sample.yaw;f.netRendered=true;}
 }
}
// Host remains authoritative. Never rewind the guest's locally predicted position on packet arrival.
function applyState(d){
 if(!Array.isArray(d.f))return;
 const stamp=performance.now();
 for(const src of d.f){
  const f=F.find(a=>a.netId===src?.id);
  if(!f||!src||!Array.isArray(src.s))continue;
  const x=finite(src.x),z=finite(src.z),yaw=finite(src.yaw);
  const latest={t:stamp,x,z,yaw};
  if(!f.lastMotionSeq){
   f.netAuthoritative=latest;
   if(!Array.isArray(f.netSamples))f.netSamples=[];
   f.netSamples.push(latest);
   while(f.netSamples.length>10)f.netSamples.shift();
  }
  for(let n=0;n<scalarKeys.length;n++)f[scalarKeys[n]]=finite(src.s[n]);
  f.items=Array.isArray(src.items)?src.items.filter(id=>V24_ITEMS.some(v=>v.id===id)):[];
  f.itemCooldowns=src.cool||{};
  f.jumpPhase=src.phase;
  if(src.action){if(f.action?.name!==src.action)f.action={name:src.action,time:0,length:1,priority:0,upper:false};}
  else if(f.action?.name && !f.action?.upper)f.action=null;
  f.bar.visible=f.dead<=0;f.g.visible=f.dead<=0;
 }
 window.NARUTO_CLONE_NET?.apply(d.clones||[]);
 window.INFERNO_NET?.apply(d.infernos||[]);
 window.V32_THUNDER_NET?.apply(d.bolts||[]);
 shotsTick(d.p);window.ARENA_KILL_FEED?.apply(d.kills||[]);
 if(v24ShopOpen)v24Render();
 const countEl=document.getElementById('coinCount');if(countEl)countEl.textContent=(me.money||0).toLocaleString('en-US');
}
// Retry deferred starts after delayed GLB registrations (including Naruto/Elle).
setInterval(()=>{if(pendingStart&&!playing&&mode==='online'&&myId!==null){const p=pendingStart;begin(p.players,p.allowed,p.botPower);}},500);
// V55: user input must update the guest immediately (client-side visual prediction),
// while HP, money, hits and other combat state continue to come only from the host.
function localMovementInput(){
 const i={f:(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)+(tj.f||0),
 s:(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+(tj.s||0),
 fire:keys.KeyM||(tb.fire&&aim.ok),dash:keys.ShiftLeft||tb.dash,wave:keys.KeyE||tb.wave,
 ultimate:keys.KeyR||tb.ultimate,jump:keys.Space||keys.KeyQ||tb.jump,
 taunt:keys.KeyT,walk:keys.ControlLeft||keys.ControlRight};
 if(v24ShopOpen)for(const k of Object.keys(i))i[k]=false;
 return i;
}
function predictOwnMotion(f,dt){
 const authoritative=f.netAuthoritative;
 const input=localMovementInput();
 let pred=f.netPrediction;
 if(!pred){pred=f.netPrediction={x:f.x,z:f.z,vx:f.vx||0,vz:f.vz||0,previousDash:false};}
 // Match the fundamental horizontal acceleration/rotation in step(), but do not
 // call step() here: running combat on the guest would duplicate projectiles and hits.
 const angle=Number.isFinite(f.camYaw)?f.camYaw:f.yaw;
 const sin=Math.sin(angle),cos=Math.cos(angle);
 let dx=-sin*Number(input.f||0)+cos*Number(input.s||0);
 let dz=-cos*Number(input.f||0)-sin*Number(input.s||0);
 const magnitude=Math.hypot(dx,dz);
 if(magnitude>1){dx/=magnitude;dz/=magnitude;}
 const moving=magnitude>.06;
 let speed=f.slow>0?5:9.5;
 if(input.walk)speed=Math.min(speed,3.8);
 if(f.items?.includes('storm'))speed*=1.12;
 const airborne=f.jumpPhase==='air'||f.jumpPhase==='takeoff';
 const velocity=Math.hypot(pred.vx,pred.vz);
 const rate=airborne?(moving?4.8:1.55):moving?(velocity<1.6?13.5:9.2):17.5;
 const a=1-Math.exp(-rate*dt);
 pred.vx+=(dx*speed-pred.vx)*a;pred.vz+=(dz*speed-pred.vz)*a;
 if(!moving&&!airborne&&Math.hypot(pred.vx,pred.vz)<.055){pred.vx=0;pred.vz=0;}
 if(input.dash&&!pred.previousDash&&f.dcd<=.12){pred.dashUntil=performance.now()+165;pred.dashX=moving?dx:-sin;pred.dashZ=moving?dz:-cos;}
 pred.previousDash=!!input.dash;
 const dashing=performance.now()<(pred.dashUntil||0);
 let vx=dashing?pred.dashX*34:pred.vx,vz=dashing?pred.dashZ*34:pred.vz;
 pred.x=Math.max(-A,Math.min(A,pred.x+vx*dt));
 pred.z=Math.max(-A,Math.min(A,pred.z+vz*dt));
 // Use the same circular wall clearance as the real player controller.
 for(const p of P){
  if(p.minY&&actorY(f)+1.2<p.minY)continue;
  const xx=pred.x-p.x,zz=pred.z-p.z,dist=Math.hypot(xx,zz);
  if(dist<p.r+.6){pred.x=p.x+(dist>.0001?xx/dist:1)*(p.r+.6);pred.z=p.z+(dist>.0001?zz/dist:0)*(p.r+.6);}
 }
 pred.x=Math.max(-A,Math.min(A,pred.x));pred.z=Math.max(-A,Math.min(A,pred.z));
 // The host state is delayed by transit + its 50ms broadcast interval.
 // Project forward *briefly* before correcting; never make host positions teleport.
 if(authoritative){
   const age=Math.max(0,Math.min(.12,(performance.now()-authoritative.t)/1000));
   const targetX=authoritative.x+(f.vx||0)*age;
   const targetZ=authoritative.z+(f.vz||0)*age;
   const error=Math.hypot(targetX-pred.x,targetZ-pred.z);
   // Only large divergence warrants immediate repositioning (e.g. respawn).
   // Minor host/guest disagreements must not continually drag the local camera backwards.
   if(error>12){pred.x=targetX;pred.z=targetZ;pred.vx=f.vx||0;pred.vz=f.vz||0;}
   else if(error>1.3){const correction=1-Math.exp(-dt*.40);pred.x+=(targetX-pred.x)*correction;pred.z+=(targetZ-pred.z)*correction;}
 }
 f.x=pred.x;f.z=pred.z;
 // The local view should not wait for a network round-trip to rotate.
 f.yaw=angle;
}
function smoothRemoteMotion(f,dt,renderAt){
 const samples=f.netSamples||[];
 if(!samples.length)return;
 while(samples.length>=3&&samples[1].t<=renderAt)samples.shift();
 let a=samples[0],b=samples[1];
 let x=a.x,z=a.z,yaw=a.yaw;
 if(b){const t=Math.max(0,Math.min(1,(renderAt-a.t)/Math.max(1,b.t-a.t)));
  x=a.x+(b.x-a.x)*t;z=a.z+(b.z-a.z)*t;
  yaw=a.yaw+Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw))*t;
 }else{
  // If a snapshot is briefly late, keep moving in its reported direction for <=80ms.
  const extra=Math.max(0,Math.min(.11,(renderAt-a.t)/1000));
  x+=(a.vx||0)*extra;z+=(a.vz||0)*extra;
 }
 const error=Math.hypot(x-f.x,z-f.z);
 if(!f.netRendered||error>7){f.x=x;f.z=z;f.yaw=yaw;f.netRendered=true;}
 else{
  // Interpolation is already smooth. Avoid a second slow filter that makes movement stop/go.
  const response=1-Math.exp(-dt*38);
  f.x+=(x-f.x)*response;f.z+=(z-f.z)*response;
  f.yaw+=Math.atan2(Math.sin(yaw-f.yaw),Math.cos(yaw-f.yaw))*response;
 }
}
const NET={guest:false,botPower:1,
 input(f){const o=f.net;if(!o)return {};const i={...o.i,...o.once};o.once={};return i},
 order(action,value){if(!playing||isHost())return;if(action==='activate')msg({k:'item',action,index:value});else msg({k:'item',action,id:value})},
 guestTick(dt){
  const renderAt=performance.now()-125;
  for(const f of F){
   if(f===me)predictOwnMotion(f,dt);else smoothRemoteMotion(f,dt,renderAt);
   f.g.visible=f.dead<=0;
   f.g.position.set(f.x,actorY(f),f.z);f.g.rotation.y=f.yaw;
   if(f.dead>0)continue;
   syncAvatarVisual(f);
   if(!liteVisuals)anim(f,dt);
   else if(f.liteAvatar){const moving=Math.min(1,Math.hypot(f.vx||0,f.vz||0)/9);f.liteAvatar.rotation.z=Math.sin(performance.now()*.012+(f.netId||0))*moving*.025;}
   f.bar.position.set(f.x,2.7+actorY(f),f.z);
   f.bar.quaternion.copy(C.quaternion);f.bar.scale.x=Math.max(.001,f.hp/100);
  }
 },
 frame(dt){
  if(!playing)return;
  if(isHost())for(const f of F)if(f.remote){
   f.frostTimer=Math.max(0,(f.frostTimer||0)-dt);f.chronoTimer=Math.max(0,(f.chronoTimer||0)-dt);
   for(const k of Object.keys(f.itemCooldowns||{}))f.itemCooldowns[k]=Math.max(0,f.itemCooldowns[k]-dt);
  }
  motionAcc+=dt;stateAcc+=dt;
  if(isHost()){
   // Movement: 15Hz lightweight packet. Combat/inventory/FX: 5Hz reliable snapshot.
   if(motionAcc>=1/15){motionAcc=0;msg(makeMotion());}
   if(stateAcc>=.20){stateAcc=0;msg(makeState());}
  } else if(motionAcc>=1/20){
   motionAcc=0;
   const i=safeInput(localMovementInput());
   msg({k:'input',i,once:{jump:i.jump,dash:i.dash,wave:i.wave,ultimate:i.ultimate,taunt:i.taunt},
    yaw:me.yaw,cam:me.camYaw,pitch:cameraRig.pitch});
   v43Lock.pulse=false;
  }
 }
};
window.NET=NET;window.ArenaMode={get:()=>mode,set:changeMode};updateMode();
// Entering main menu after a round is replicated to guests. The socket remains open.
toMenu=function(){liteButton.style.display='none';if(playing&&isHost()){msg({k:'end'});playing=false}window.NET.guest=false;offlineMenu();root.hidden=mode!=='online';updateMode();for(const m of shots)S.remove(m);shots=[]};
})();
