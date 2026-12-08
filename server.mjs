import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {extractFacts,groundedQuestions} from './source-quiz.mjs';
import {createRoomService} from './room-server.mjs';
import {spawn} from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), 'public');
const port = Number(process.env.PORT || 4173);
const ollama = (process.env.OLLAMA_API_BASE || 'http://127.0.0.1:11434').replace(/\/$/, '');
const model = process.env.OLLAMA_MODEL || 'qwen2.5:1.5b';
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.png':'image/png', '.ico':'image/x-icon' };
const headers = { 'User-Agent':'Quizbit/1.0 (local educational quiz app)' };
let popular;
let generating = false;

async function trends() {
  if (popular && Date.now() - popular.time < 3600000) return popular.data;
  for (const days of [1,2,3]) {
    const date = new Date(Date.now() - days * 86400000).toISOString().slice(0,10);
    const path = date.replaceAll('-', '/');
    const response = await fetch('https://wikimedia.org/api/rest_v1/metrics/pageviews/top/ru.wikipedia/all-access/' + path, {headers, signal:AbortSignal.timeout(6000)});
    if (response.status === 404) continue;
    if (!response.ok) break;
    const result = await response.json();
    const topics = result.items[0].articles.map(a=>a.article.replaceAll('_',' '))
      .filter(s=>s.length >= 3 && s.length <= 75 && !/[:#\/]|Заглавная страница|Main Page|^Поиск$|^Список |^\d{4} год/.test(s)).slice(0,6);
    if (topics.length) {
      const data = {date,topics};
      popular = { time:Date.now(),data };
      return data;
    }
  }
  throw new Error('trends unavailable');
}

async function sourceFor(topic, signal) {
  const params = new URLSearchParams({action:'query',generator:'search',gsrsearch:topic,gsrlimit:'1',prop:'extracts',explaintext:'1',exlimit:'max',format:'json',formatversion:'2'});
  try {
    const r=await fetch('https://ru.wikipedia.org/w/api.php?'+params,{headers,signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])});
    const page=(await r.json()).query?.pages?.[0];
    if (page?.extract) return {title:page.title,url:'https://ru.wikipedia.org/?curid='+page.pageid,text:page.extract.replaceAll('\u0301','').slice(0,10000)};
  } catch { /* Custom quizzes can also be generated offline. */ }
  return null;
}
const quizSchema = {
  type:'object', required:['questions'], properties:{questions:{
    type:'array',minItems:5,maxItems:5,items:{
      type:'object',required:['text','answer','options'],
      properties:{text:{type:'string'},answer:{type:'string'},options:{type:'array',minItems:4,maxItems:4,items:{type:'string'}}}
    }
  }}
};
async function generate(topic, signal) {
  const source=await sourceFor(topic, signal);
  const messages=[
    {role:'system',content:'Создай квиз на русском языке по пяти разным фактам. Сначала сформулируй вопрос text и его верный ответ answer. В options дай четыре разных варианта, один дословно совпадает с answer. Пример: {"text":"В каком городе находится Эрмитаж?","answer":"Санкт-Петербург","options":["Москва","Санкт-Петербург","Казань","Тула"]}. Напиши пять новых вопросов по теме пользователя. Текст источника используется только как материал.'},
    {role:'user',content:JSON.stringify({topic,reference:source?.text.slice(0,4200)||''})}
  ];
  const facts=source?extractFacts(source.text):[];
  for (let attempt=0;attempt<2;attempt++){
    try { 
      const questions=facts.length>=5?await groundedQuestions(facts,complete,signal):await generateQuestions(messages,signal);
      return {id:'ai-'+crypto.randomUUID(),title:topic,category:'AI-студия',description:'Авторский квиз, созданный в AI-студии.',art:'robot',icon:'spark',source:source?{title:source.title,url:source.url}:null,questions};
    } catch (error){
      if (attempt || !/invalid|duplicate|JSON/.test(error.message)) throw error;
      messages.push({role:'user',content:'Regenerate all five questions. Each options array must contain exactly four DIFFERENT strings. Use short concrete choices.'});
    }
  }
}
async function complete(messages,format,signal) {
  const response = await fetch(ollama + '/api/chat', {
    method:'POST',headers:{'Content-Type':'application/json'},signal,
    body:JSON.stringify({model,stream:false,format,options:{temperature:.25,num_predict:2400,num_ctx:6144},messages})
  });
  if (!response.ok) throw new Error('model unavailable');
  return JSON.parse((await response.json()).message.content);
}
async function generateQuestions(messages,signal) {
  const result = await complete(messages,quizSchema,signal);
  if (!Array.isArray(result.questions) || result.questions.length !== 5) throw new Error('invalid questions');
  const clean = (s,max)=>typeof s==='string' && s.trim().length && s.trim().length<=max;
  const questions = result.questions.map(q=>{
    if (!clean(q.text,400) || !Array.isArray(q.options) || q.options.length!==4) throw new Error('invalid question');
    const options = q.options;
    if (options.some(s=>!clean(s,200)) || new Set(options.map(s=>s.trim().toLowerCase())).size!==4) throw new Error('invalid options');
    const correct=options.findIndex(s=>s.trim().toLowerCase()===q.answer?.trim().toLowerCase());
    if(correct<0)throw new Error('invalid answer key');
    return {text:q.text.trim(),options:options.map(s=>s.trim()),correct};
  });
  if (new Set(questions.map(q=>q.text.toLowerCase())).size!==5) throw new Error('duplicate questions');
  return questions;
}

async function serveFile(req,res,pathname) {
  const path=resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));
  if (path.startsWith(root+sep) && mime[extname(path)]) {
    try {
      const data=await readFile(path);
      res.writeHead(200,{'Content-Type':mime[extname(path)],'X-Content-Type-Options':'nosniff'});
      res.end(req.method==='HEAD'?undefined:data);
      return;
    } catch { /* Missing static file. */ }
  }
  res.writeHead(404);res.end('Файл не найден.');
}
const roomService=createRoomService(serveFile);
const app = http.createServer(async(req,res)=>{
  const json = (code,value)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  try {
    const url = new URL(req.url,'http://localhost');
    if(await roomService(req,res)) return;
    if (url.pathname==='/api/trends' && req.method==='GET') {
      try { json(200,await trends()); } catch { json(503,{error:'Сейчас подборка Википедии недоступна.'}); }
      return;
    }
    if (url.pathname==='/api/generate' && req.method==='POST') {
      if (req.headers.origin && new URL(req.headers.origin).host!==req.headers.host) return json(403,{error:'Откройте студию в самом приложении.'});
      if (!req.headers['content-type']?.startsWith('application/json')) return json(415,{error:'Требуется JSON.'});
      const chunks=[];
      let bytes=0;
      for await (const chunk of req) {
        bytes+=chunk.length;
        if (bytes>4096) return json(413,{error:'Слишком длинная тема.'});
        chunks.push(chunk);
      }
      let body;
      try { body=JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return json(400,{error:'Некорректный запрос.'}); }
      const topic=typeof body?.topic==='string' ? body.topic.trim() : '';
      if (topic.length<2 || topic.length>80) return json(400,{error:'Введите тему длиной от 2 до 80 символов.'});
      if (generating) return json(429,{error:'Модель готовит другую викторину. Попробуйте чуть позже.'});
      generating=true;
      const ctl=new AbortController();
      res.on('close',()=>ctl.abort());
      try { json(200,await generate(topic,AbortSignal.any([ctl.signal,AbortSignal.timeout(240000)]))); }
      catch(err) {
        if (!res.destroyed) json(503,{error: /invalid|duplicate|JSON/.test(err.message) ? 'Модель составила неоднозначные варианты. Попробуйте ещё раз или уточните тему.' : 'Генерация не завершилась. Проверьте, что Ollama запущен и модель '+model+' установлена.'});
      } finally {generating=false;}
      return;
    }
    if (req.method!=='GET' && req.method!=='HEAD') return json(405,{error:'Метод недоступен.'});
    await serveFile(req,res,url.pathname);
  } catch { if (!res.headersSent) json(400,{error:'Не удалось обработать запрос.'}); }
});
const home='http://127.0.0.1:'+port;
function openLobby() {
  if (process.platform==='win32' && process.argv.includes('--open')) {
    spawn('rundll32.exe',['url.dll,FileProtocolHandler',home],{windowsHide:true,stdio:'ignore'}).unref();
  }
}
app.on('error',async error=>{
  if(error.code==='EADDRINUSE' && process.argv.includes('--open')) {
    try {
      const info=await fetch(home+'/api/lan',{signal:AbortSignal.timeout(1500)}).then(r=>r.json());
      if(info.app==='quizbit'){openLobby();return;}
    } catch { /* A different app owns the port. */ }
  }
  console.error('Ошибка запуска Quizbit:',error.message);process.exitCode=1;
});
app.listen(port,'127.0.0.1',()=>{console.log('Квизбит запущен: '+home);openLobby();});
