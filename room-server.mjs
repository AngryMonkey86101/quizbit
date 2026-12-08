import http from 'node:http';
import {Room, RoomError, lanAddresses} from './rooms.mjs';

const guestFiles=new Set(['/room.html','/room.js','/round-media.js','/narration.js','/style.css','/icons.js','/vendor/qrcode.js']);

async function readBody(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new RoomError(415,'Требуется JSON.');
  const chunks=[];
  let bytes=0;
  for await (const chunk of req) {
    bytes+=chunk.length;
    if (bytes>80000) throw new RoomError(413,'Квиз слишком большой.');
    chunks.push(chunk);
  }
  try {
    const data=JSON.parse(Buffer.concat(chunks).toString());
    if(data && typeof data==='object' && !Array.isArray(data)) return data;
  } catch { /* Handled below. */ }
  throw new RoomError(400,'Некорректный запрос.');
}

export function createRoomService(serveFile) {
  const rooms=new Map(), listeners=new Map();
  function prune() {
    for (const [id,room] of rooms) if (room.expires<=Date.now()) rooms.delete(id);
    for (const [address,entry] of listeners) {
      if (entry.server.listening && Date.now()>entry.keepUntil && ![...rooms.values()].some(room=>room.address===address)) {
        entry.server.close();
        listeners.delete(address);
      }
    }
  }
  setInterval(prune,60000).unref();
  async function listen(address,port) {
    if (listeners.has(address)) return listeners.get(address).ready;
    const server=http.createServer(async(req,res)=>{
      if (!await handle(req,res,address)) {
        const path=(req.url||'').split('?')[0];
        if(guestFiles.has(path) && ['GET','HEAD'].includes(req.method)) return serveFile(req,res,path);
        res.writeHead(404);res.end('Quizbit: откройте ссылку из QR-кода.');
      }
    });
    const ready=new Promise((resolve,reject)=>{
      server.once('error',()=>{listeners.delete(address);reject(new RoomError(503,'Не удалось открыть выбранный адрес. Проверьте сеть и порт.'));});
      server.listen(port,address,resolve);
    });
    listeners.set(address,{server,ready,keepUntil:0});
    return ready;
  }
  async function handle(req,res,guestAddress=null) {
    const path=(req.url||'').split('?')[0];
    if(path!=='/api/lan' && path!=='/api/rooms' && !path.startsWith('/api/rooms/')) return false;
    const send=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Quizbit-Time':String(Date.now())});res.end(JSON.stringify(value));};
    try {
      const port=req.socket.localPort;
      const allowedHosts=guestAddress?[guestAddress]:['localhost','127.0.0.1'];
      const host=req.headers.host;
      if(!allowedHosts.some(name=>host===name+':'+port || (port===80 && host===name)) ||
         (req.headers.origin && req.headers.origin!=='http://'+host)) throw new RoomError(403,'Откройте игру по адресу сервера.');
      if(path==='/api/lan' || path==='/api/rooms') {
        if(guestAddress) throw new RoomError(403,'Создайте комнату на ПК ведущего.');
        const addresses=lanAddresses();
        if(path==='/api/lan' && req.method==='GET') send(200,{app:'quizbit',addresses});
        else if(path==='/api/rooms' && req.method==='POST') {
          const {address,quiz,seconds,adultVoice}=await readBody(req);
          if(!addresses.some(entry=>entry.address===address)) throw new RoomError(400,'Выберите сетевой интерфейс этого ПК.');
          const room=new Room(quiz,address,port,seconds,adultVoice);
          await listen(address,port);
          rooms.set(room.id,room);
          send(201,{id:room.id,host:room.host});
        } else throw new RoomError(405,'Метод недоступен.');
      } else {
        const match=/^\/api\/rooms\/([a-f0-9]{16})(?:\/(join|answer|start|next|reveal|close))?$/.exec(path);
        const room=rooms.get(match?.[1]);
        if(!room || room.expires<=Date.now() || (guestAddress && guestAddress!==room.address)) throw new RoomError(404,'Комната закрыта. Попросите ведущего показать новый QR-код.');
        const token=(req.headers.authorization||'').replace(/^Bearer /,'');
        const action=match[2];
        if (guestAddress && token===room.host) throw new RoomError(403,'Откройте панель ведущего на ПК.');
        if (!action && req.method==='GET') send(200,room.state(token));
        else if(action && req.method==='POST') {
          const body=await readBody(req);
          if(action==='close') {
            if(token!==room.host) throw new RoomError(403,'Закрыть комнату может ведущий.');
            // Let guests receive an explicit room-closed response before pruning the listener.
            listeners.get(room.address).keepUntil=Date.now()+10000;
            rooms.delete(room.id); send(200,{closed:true});
          } else {
            room.act(token,action,body);
            send(200,room.state(token));
          }
        } else throw new RoomError(405,'Метод недоступен.');
      }
    } catch(err) {send(err.status||500,{error:err.status?err.message:'Ошибка сервера комнаты.'});}
    return true;
  }
  return handle;
}
