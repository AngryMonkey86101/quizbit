import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=fileURLToPath(new URL('.',import.meta.url));
const env=join(root,'.quizbit-tts');
const python=join(env,process.platform==='win32'?'Scripts/python.exe':'bin/python');
const models=new Map(['irina','denis'].map(id=>[id,join(env,'models','ru_RU-'+id+'-medium.onnx')]));
const cache=new Map(), pending=new Map();
let cacheBytes=0;
const limit=16*1024*1024;
function installed(path){return existsSync(python) && existsSync(path) && existsSync(path+'.json');}

function synthesize(model,text){
  return new Promise((resolve,reject)=>{
    const proc=spawn(python,[join(root,'tools','speak.py'),model],{windowsHide:true,stdio:['pipe','pipe','ignore']});
    const data=[];let bytes=0;
    const timeout=setTimeout(()=>proc.kill(),45000);
    proc.stdin.on('error',()=>{});
    proc.on('error',err=>{clearTimeout(timeout);reject(err);});
    proc.stdout.on('data',chunk=>{
      bytes+=chunk.length;
      if(bytes>limit)proc.kill();else data.push(chunk);
    });
    proc.on('close',code=>{
      clearTimeout(timeout);
      if(code!==0 || bytes<=44 || bytes>limit)reject(new Error('Ошибка синтеза.'));
      else resolve(Buffer.concat(data));
    });
    proc.stdin.end(text,'utf8');
  });
}

export async function speechRoute(req,res,json){
  const {pathname}=new URL(req.url,'http://localhost');
  const host=req.headers.host, port=req.socket.localPort;
  if(!['127.0.0.1','localhost'].some(h=>host===h+':'+port || (port===80 && host===h)) ||
     (req.headers.origin && req.headers.origin!=='http://'+host))return json(403,{error:'Откройте настройки звука на ПК ведущего.'});
  if(pathname==='/api/voices' && req.method==='GET'){
    return json(200,{voices:[...models].filter(([,path])=>installed(path)).map(([id])=>id)});
  }
  if(pathname!=='/api/speech'||req.method!=='POST')return json(405,{error:'Метод недоступен.'});
  if(!req.headers['content-type']?.startsWith('application/json'))return json(415,{error:'Требуется JSON.'});
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>4096)return json(413,{error:'Слишком длинный вопрос.'});chunks.push(chunk);}
  let body;
  try{body=JSON.parse(Buffer.concat(chunks).toString());}catch{return json(400,{error:'Некорректный запрос.'});}
  const text=typeof body?.text==='string'?body.text.trim():'',model=models.get(body?.voice);
  if(!model || typeof text!=='string' || !text || text.length>600)return json(400,{error:'Выберите голос и вопрос длиной до 600 символов.'});
  if(!installed(model))return json(503,{error:'Для озвучки выполните npm run voices на ПК ведущего.'});
  const key=body.voice+'\n'+text;
  let wav=cache.get(key);
  if(!wav){
    if(!pending.has(key)){
      if(pending.size>=2)return json(429,{error:'Синтезатор занят. Повторите озвучку через несколько секунд.'});
      const task=synthesize(model,text).then(audio=>{
        while(cacheBytes+audio.length>limit && cache.size){
          const oldest=cache.keys().next().value;
          cacheBytes-=cache.get(oldest).length;cache.delete(oldest);
        }
        cache.set(key,audio);cacheBytes+=audio.length;return audio;
      }).finally(()=>pending.delete(key));
      pending.set(key,task);
    }
    try{wav=await pending.get(key);}catch{return json(503,{error:'Не удалось озвучить вопрос. Проверьте установку Piper и попробуйте ещё раз.'});}
  }
  res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':wav.length,'Cache-Control':'no-store'});
  res.end(wav);
}
