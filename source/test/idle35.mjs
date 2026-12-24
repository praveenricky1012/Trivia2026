import WebSocket from 'ws';
const B='ws://localhost:8787';
const open=(ping)=>new Promise((res)=>{const ws=new WebSocket(`${B}/ws/room/IDLETEST`,{headers:{origin:'http://localhost:8787','cf-connecting-ip':'192.0.2.50'}}); let closed=false, t=null; ws.on('open',()=>{ if(ping) t=setInterval(()=>ws.send('ping'),25000); res({ws,get closed(){return closed}}); }); ws.on('close',()=>{closed=true; clearInterval(t);});});
const silent=await open(false), alive=await open(true);
await new Promise(r=>setTimeout(r,112000));
console.log((silent.closed?'PASS':'FAIL')+' a socket silent for 75 s is closed by the server');
console.log((!alive.closed?'PASS':'FAIL')+' a socket sending keep-alives every 25 s stays open');
process.exit(0);
