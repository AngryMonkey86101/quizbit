import {randomBytes, randomInt} from 'node:crypto';
import {networkInterfaces} from 'node:os';
import {isAdultVoice} from './public/narration.js';

export class RoomError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function requireState(ok, status, message) {
  if (!ok) throw new RoomError(status, message);
}
export function lanAddresses() {
  const entries = Object.entries(networkInterfaces()).flatMap(([name, ips]) =>
    (ips || []).filter(ip => ip.family === 'IPv4' && !ip.internal && !ip.address.startsWith('169.254.'))
      .map(ip => ({name, address:ip.address})));
  function priority(entry) {
    if (/vpn|virtual|docker|vethernet|tailscale|wsl|tun\d/i.test(entry.name)) return 3;
    if (/wi-?fi|wlan|беспровод/i.test(entry.name)) return 0;
    return /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address) ? 1 : 2;
  }
  return entries.sort((a,b) => priority(a) - priority(b));
}
function shuffled(items) {
  const result = [...items];
  for (let i=result.length-1;i>0;i--) {
    const j=randomInt(i+1);
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
const shortText = (value,max) => typeof value==='string' && value.trim().length>0 && value.length<=max;

export class Room {
  constructor(quiz,address,port,seconds=0,adultVoice=null) {
    requireState(adultVoice===null || isAdultVoice(adultVoice),400,'Неизвестный режим озвучки.');
    this.adultVoice=adultVoice;
    requireState([0,15,30,60].includes(seconds),400,'Выберите доступное время раунда.');
    this.seconds=seconds;
    this.deadline=null;
    requireState(shortText(quiz?.title,100) && Array.isArray(quiz.questions) && quiz.questions.length>0 && quiz.questions.length<=50,400,'Неверный формат квиза.');
    this.questions = shuffled(quiz.questions).map(q => {
      requireState(shortText(q?.text,600) && Array.isArray(q.options) && q.options.length===4 &&
        q.options.every(s=>shortText(s,220)) && Number.isInteger(q.correct) && q.correct>=0 && q.correct<4,400,'Неверный формат вопроса.');
      const order=shuffled([0,1,2,3]);
      return {text:q.text, options:order.map(i=>q.options[i]), correct:order.indexOf(q.correct),
        evidence:shortText(q.evidence,600)?q.evidence:null};
    });
    this.id=randomBytes(8).toString('hex');
    this.host=randomBytes(24).toString('hex');
    this.address=address;
    this.link='http://'+address+':'+port+'/room.html?id='+this.id;
    this.title=quiz.title;
    this.source=typeof quiz.source?.url==='string' && /^https:\/\/ru\.wikipedia\.org\/\?curid=\d+$/.test(quiz.source.url)?quiz.source.url:null;
    this.phase='lobby';
    this.round=0;
    this.players=new Map();
    this.expires=Date.now()+6*60*60*1000;
  }
  state(token) {
    this.checkTime();
    const host=token===this.host, me=this.players.get(token);
    const state={id:this.id,title:this.title,phase:this.phase,total:this.questions.length,round:this.round,host,me:me?.name??null};
    state.adultVoice=this.adultVoice;
    if (!host && !me) return state;
    state.seconds=this.seconds;
    state.deadline=this.deadline;
    state.players=[...this.players.values()].map(({name,score,answer})=>({name,score,answered:answer!==null}));
    if (host) state.link=this.link;
    if (this.phase==='question' || this.phase==='review') {
      const q=this.questions[this.round];
      state.question={text:q.text,options:q.options};
      state.answer=me?.answer??null;
      if (this.phase==='review') Object.assign(state.question,{correct:q.correct,evidence:q.evidence,source:this.source});
    }
    return state;
  }
  join(token, input) {
    requireState(/^[a-f0-9]{48}$/.test(token),400,'Обновите страницу для получения ключа игрока.');
    if (this.players.has(token)) return;
    requireState(this.phase==='lobby',409,'Партия уже началась.');
    const name=typeof input==='string'?input.trim():'';
    requireState(shortText(name,20),400,'Введите имя длиной до 20 символов.');
    requireState(![...this.players.values()].some(p=>p.name.toLowerCase()===name.toLowerCase()),409,'Это имя уже занято.');
    requireState(this.players.size<4,409,'В комнате уже четыре игрока.');
    this.players.set(token,{name,score:0,answer:null});
  }
  reveal() {
    const correct=this.questions[this.round].correct;
    for (const player of this.players.values()) if (player.answer===correct) player.score+=100;
    this.phase='review';
    this.deadline=null;
  }
  beginQuestion(){
    this.phase='question';
    this.deadline=this.seconds?Date.now()+this.seconds*1000:null;
  }
  checkTime(){
    if(this.phase==='question' && this.deadline!==null && Date.now()>=this.deadline)this.reveal();
  }
  act(token,action,body) {
    this.checkTime();
    if (action==='join') return this.join(token,body.name);
    if (action==='answer') {
      const player=this.players.get(token);
      requireState(player,403,'Сначала войдите в комнату.');
      requireState(this.round===body.round,409,'Этот вопрос уже завершён.');
      if (player.answer===body.choice && player.answer!==null && (this.phase==='question'||this.phase==='review')) return;
      requireState(this.phase==='question' && player.answer===null,409,'Ответ на этот вопрос закрыт.');
      requireState(Number.isInteger(body.choice) && body.choice>=0 && body.choice<4,400,'Выберите один из четырёх вариантов.');
      player.answer=body.choice;
      if ([...this.players.values()].every(p=>p.answer!==null)) this.reveal();
      return;
    }
    requireState(token===this.host,403,'Управление доступно ведущему.');
    if (action==='start') {
      requireState(this.phase==='lobby' && this.players.size>0,409,'Для старта нужен хотя бы один игрок.');
      this.beginQuestion();
    } else if (action==='reveal') {
      requireState(this.phase==='question' && body.round===this.round,409,'Раунд уже закрыт.');
      this.reveal();
    } else if (action==='next') {
      requireState(this.phase==='review' && body.round===this.round,409,'Дождитесь разбора ответа.');
      if (this.round+1===this.questions.length) { this.phase='finished'; return; }
      this.round++;
      for (const p of this.players.values()) p.answer=null;
      this.beginQuestion();
    } else throw new RoomError(404,'Действие не найдено.');
  }
}
