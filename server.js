// اجرا: node server.js   (بدون نیاز به npm install)
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const rooms=new Map(),PORT=process.env.PORT||3000;
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];
 if(u==='/healthz'){r.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});return r.end('ok')}
 if(u!=='/'&&u!=='/index.html'&&u!=='/net.js'&&!/^\/item_icons\/(inferno|frost|storm|blood|arcane|chrono)\.svg$/.test(u)){r.writeHead(404,{'Content-Type':'text/plain'});return r.end('Not Found')}
 const icon=/^\/item_icons\/(inferno|frost|storm|blood|arcane|chrono)\.svg$/.exec(u);
 const f=icon?'item_icons/'+icon[1]+'.svg':u==='/net.js'?'net.js':'index.html';
 const type=icon?'image/svg+xml':f==='net.js'?'text/javascript':'text/html';
 r.writeHead(200,{'Content-Type':type+'; charset=utf-8','X-Content-Type-Options':'nosniff'});
 fs.createReadStream(path.join(__dirname,'public',f)).pipe(r)});
function frame(s,str,op=1){if(s.destroyed||s.writableLength>1e6&&op===1&&str.startsWith('{"t":"msg","d":{"k":"s"'))return;
 const d=Buffer.from(str),n=d.length;let h;
 if(n<126)h=Buffer.from([128|op,n]);else if(n<65536){h=Buffer.from([128|op,126,0,0]);h.writeUInt16BE(n,2)}else{h=Buffer.alloc(10);h[0]=128|op;h[1]=127;h.writeBigUInt64BE(BigInt(n),2)}
 s.write(Buffer.concat([h,d]))}
const send=(s,o)=>frame(s,JSON.stringify(o));
const players=R=>{const list=[...R.m].map(([id,c])=>({id,name:c.name}));R.m.forEach(c=>send(c.s,{t:'players',list}))};
function onMsg(c,m){
 if(m.t==='ping'){send(c.s,{t:'pong',ts:m.ts});return;}
 if(m.t==='create'||m.t==='join'){if(c.room)return;let R;
  if(m.t==='create'){let code;do code=Array.from({length:5},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('');while(rooms.has(code));R={code,m:new Map(),next:0};rooms.set(code,R)}
  else{R=rooms.get(String(m.code).toUpperCase());if(!R)return send(c.s,{t:'error',e:'روم پیدا نشد'});if(R.m.size>=4)return send(c.s,{t:'error',e:'روم پر است'})}
  c.name=String(m.name||'بازیکن').replace(/[<>&"']/g,'').slice(0,16);c.id=R.next++;c.room=R;R.m.set(c.id,c);
  send(c.s,{t:'room',code:R.code,id:c.id});players(R)}
 else if(m.t==='msg'&&c.room){if(c.id===0)c.room.m.forEach(o=>{if(o!==c)send(o.s,{t:'msg',d:m.d})});else{const h=c.room.m.get(0);if(h)send(h.s,{t:'msg',from:c.id,d:m.d})}}}
function leave(c){const R=c.room;if(!R)return;c.room=null;R.m.delete(c.id);
 if(c.id===0){R.m.forEach(o=>{send(o.s,{t:'closed'});o.room=null});rooms.delete(R.code)}else players(R)}
srv.on('upgrade',(q,s)=>{const k=q.headers['sec-websocket-key'];if(!k)return s.destroy();
 s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+crypto.createHash('sha1').update(k+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n');
 s.setNoDelay(true);const c={s};let buf=Buffer.alloc(0);
 s.on('data',d=>{buf=Buffer.concat([buf,d]);while(buf.length>=2){const op=buf[0]&15;let n=buf[1]&127,o=2;
  if(n===126){if(buf.length<4)return;n=buf.readUInt16BE(2);o=4}else if(n===127)return s.destroy();
  if(buf.length<o+4+n)return;const mask=buf.subarray(o,o+4),p=Buffer.from(buf.subarray(o+4,o+4+n));buf=buf.subarray(o+4+n);
  for(let i=0;i<p.length;i++)p[i]^=mask[i&3];
  if(op===8)return s.end();if(op===9)frame(s,p.toString(),10);
  if(op===1)try{onMsg(c,JSON.parse(p))}catch(e){console.error(e.message)}}});
 s.on('close',()=>leave(c));s.on('error',()=>s.destroy())});
srv.listen(PORT,'0.0.0.0',()=>console.log('Arena server listening on port '+PORT));
