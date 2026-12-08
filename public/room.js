import {alien,wordmark,icon} from './icons.js';
import qrcode from './vendor/qrcode.js';
import {unlockSound,roundSound,stopSound,mediaControls,countdown,stopClock,adultMark,roomVoice} from './round-media.js';

const $=s=>document.querySelector(s);
const esc=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const id=new URLSearchParams(location.search).get('id');
const storageKey='quizbit:room:'+id;
let token='', state=null, stopped=false, busy=false, revision=0, rendered='', qrMarkup='';
let serverOffset=0;
const root=$('#room'), error=$('#room-error'), connection=$('#connection');
$('#room-brand').innerHTML='<span class="brand-icon">'+alien+'</span>'+wordmark;
const button=(action,label,cls='primary')=>'<button type="button" class="'+cls+'" data-act="'+action+'">'+label+'</button>';
const local=['localhost','127.0.0.1'].includes(location.hostname);
function endView(message){
  stopClock();stopSound();
  stopped=true;
  connection.textContent='';
  root.innerHTML='<section class="panel"><h2>'+esc(message)+'</h2>'+(local?'<p><a class="text-button" href="/">Вернуться в лобби</a></p>':'<p class="intro">Для новой игры отсканируйте приглашение ведущего.</p>')+'</section>';
}
async function api(action,body){
  const headers={Authorization:'Bearer '+token};
  const options={headers,signal:AbortSignal.timeout(6000)};
  if(action){options.method='POST';headers['Content-Type']='application/json';options.body=JSON.stringify(body);}
  const sent=Date.now();
  const response=await fetch('/api/rooms/'+id+(action?'/'+action:''),options);
  const serverTime=Number(response.headers.get('X-Quizbit-Time'));
  if(serverTime)serverOffset=serverTime-(sent+Date.now())/2;
  const result=await response.json();
  if(!response.ok){
    if(response.status===404)endView('Комната закрыта');
    throw new Error(result.error||'Не удалось выполнить действие.');
  }
  return result;
}
function joinForm(host){
  return '<form id="room-join"><label for="player-name">'+(host?'Ваше имя, если тоже играете':'Как вас представить?')+'</label><div class="room-input"><input id="player-name" maxlength="20" required autocomplete="nickname" placeholder="Имя игрока"><button class="secondary">'+(host?'Играть с ПК':'Войти в игру')+'</button></div></form>';
}
function roster(data, showScores=false){
  if(!data.players.length)return '<p class="muted">Пока никто не подключился.</p>';
  const players=showScores?[...data.players].sort((a,b)=>b.score-a.score):data.players;
  return '<div class="round-scores">'+players.map(p=>'<div><span class="avatar">'+alien+'</span><span>'+esc(p.name)+(p.name===data.me?' · вы':'')+'</span><b>'+ (showScores?p.score+' очк.':data.phase==='question'?(p.answered?'Ответ принят':'Думает…'):'В комнате')+'</b></div>').join('')+'</div>';
}
function invitation(link){
  if(!qrMarkup){
    const qr=qrcode(0,'M');
    qr.addData(link);qr.make();
    qrMarkup=qr.createImgTag(6,24,'QR-код для входа в комнату');
  }
  return '<section class="panel invite-panel"><h2>Подключиться к игре</h2><p class="intro">Откройте камеру телефона и наведите её на код. ПК и телефон должны быть в одной сети.</p><div class="room-qr">'+qrMarkup+'</div><a class="room-link" href="'+esc(link)+'" target="_blank" rel="noopener">'+esc(link)+'</a></section>';
}
function lobbyView(s){
  if(!s.host&&!s.me)return '<section class="panel">'+joinForm(false)+'</section>';
  const panel='<section class="panel"><h2>Игроки <span class="count">'+s.players.length+' / 4</span></h2>'+roster(s)+
    (s.host?(!s.me && s.players.length<4?joinForm(true):'')+'<button class="primary wide" data-act="start" '+(!s.players.length?'disabled':'')+'>'+icon('play',15)+'Начать игру</button>':'<p class="intro">Вы в комнате. Первый вопрос появится, когда ведущий начнёт игру.</p>')+'</section>';
  return s.host?'<div class="room-grid">'+invitation(s.link)+panel+'</div>':panel;
}
function playing(s){
  if(!s.host&&!s.me)return '<div class="panel"><h2>Набор завершён</h2><p class="intro">Войдите по QR-коду, когда ведущий создаст следующую комнату.</p></div>';
  if(s.phase==='finished'){
    const top=Math.max(...s.players.map(p=>p.score));
    const winners=s.players.filter(p=>p.score===top);
    return '<div class="panel results">'+icon('trophy',40)+'<h2>'+(winners.length>1?'Ничья!':'Победитель — '+esc(winners[0].name))+'</h2>'+roster(s,true)+'</div>';
  }
  const review=s.phase==='review',canAnswer=s.me && s.answer===null && !review;
  let html='<div class="question-index">ВОПРОС '+(s.round+1)+' / '+s.total+(s.deadline?'<span data-countdown role="timer"></span>':'')+'</div><section class="panel question"><h2>'+esc(s.question.text)+'</h2><div class="options">';
  s.question.options.forEach((value,i)=>{
    const marked=review && s.question.correct===i;
    html+='<button type="button" class="answer'+(marked?' correct':'')+(s.answer===i?' chosen':'')+'" data-choice="'+i+'" '+(canAnswer?'':'disabled')+'><kbd>'+String.fromCharCode(65+i)+'</kbd>'+esc(value)+(marked?' ✓':'')+'</button>';
  });
  html+='</div>';
  if(review) {
    html+='<p class="intro">Правильный ответ — <strong>'+esc(s.question.options[s.question.correct])+'</strong>.</p>';
    if(s.question.evidence) html+='<blockquote>'+esc(s.question.evidence)+'</blockquote>';
    if(s.question.source) html+='<p class="source"><a href="'+esc(s.question.source)+'" target="_blank" rel="noopener">Статья в Википедии</a></p>';
    html+=roster(s,true)+(s.host?button('next',s.round+1===s.total?'Показать итоги':'Следующий вопрос'):'<p class="muted">Ведущий переключает раунды.</p>');
  }
  else html+=(s.me&&s.answer!==null?'<p class="intro">Ваш ответ принят. Ждём других игроков.</p>':'')+roster(s)+(s.host?button('reveal','Завершить приём ответов','secondary'):'');
  if(s.host&&!review)html+=mediaControls(roomVoice(s.adultVoice));
  return html+'</section>';
}
function saveResults(s){
  if(!s.host || s.phase!=='finished')return;
  try{
    const key='quizbit:history', previous=JSON.parse(localStorage.getItem(key)||'[]');
    if(previous.some(entry=>entry.room===id))return;
    const rows=s.players.map(p=>({room:id,name:p.name,score:p.score,max:s.total*100,quiz:s.title,date:Date.now()}));
    localStorage.setItem(key,JSON.stringify([...rows,...previous].slice(0,500)));
  }catch{/* The final scoreboard also works without persistent storage. */}
}
function render(data){
  if(stopped)return;
  state=data;connection.textContent='';
  const key=JSON.stringify(data);
  if(rendered===key)return;
  rendered=key;saveResults(data);
  const input=$('#player-name'),draft=input?.value||'',focus=document.activeElement===input;
  root.innerHTML='<div class="room-title"><div><p class="question-index">'+(data.host?'ПАНЕЛЬ ВЕДУЩЕГО':'КОМНАТА ИГРОКОВ')+'</p><h1>'+esc(data.title)+'</h1></div>'+(data.host?button('close','Закрыть комнату','text-button'):'')+'</div>'+
    (data.phase==='lobby'?lobbyView(data):playing(data));
  if(data.adultVoice)root.querySelector('.room-title h1').insertAdjacentHTML('afterend',adultMark);
  if($('#player-name')){$('#player-name').value=draft;if(focus)$('#player-name').focus();}
  stopClock();
  if(data.phase==='question' && data.question){
    if(data.host)roundSound(id+':'+data.round,data.question.text,roomVoice(data.adultVoice));
    countdown(data.deadline?data.deadline-serverOffset:null,()=>{
      root.querySelectorAll('[data-choice]').forEach(b=>b.disabled=true);
    });
  }else if(data.host){
    if(data.phase==='review')roundSound(null,null);else stopSound();
  }
}
async function poll(){
  if(stopped)return;
  const version=revision;
  if(!busy){
    try{const data=await api();if(version===revision)render(data);}
    catch{if(!stopped && version===revision)connection.textContent='Связь с ПК прервана. Повторяем подключение…';}
  }
  if(!stopped)setTimeout(poll,900);
}
async function act(action,body={}){
  if(busy||stopped)return;
  busy=true;revision++;error.textContent='';
  try{
    const data=await api(action,body);
    if(action==='close'){sessionStorage.removeItem(storageKey);location.replace('/');return;}
    render(data);
  }catch(err){if(!stopped)error.textContent=err.message;}
  finally{busy=false;}
}
root.addEventListener('submit',e=>{
  e.preventDefault();
  if(e.target.id==='room-join')act('join',{name:$('#player-name').value});
});
root.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  if(b.hasAttribute('data-choice')){act('answer',{choice:Number(b.dataset.choice),round:state.round});return;}
  const action=b.dataset.act;
  if(!action)return;
  if(action==='start'||action==='next')unlockSound();
  if(action==='close' && state.phase!=='finished' && !confirm('Закрыть комнату для всех игроков?'))return;
  if(action==='reveal' && !confirm('Завершить раунд? Игроки без ответа получат 0 очков.'))return;
  act(action,{round:state.round});
});
if(!/^[a-f0-9]{16}$/.test(id||''))endView('Откройте ссылку из QR-кода');
else {
  try {
    token=sessionStorage.getItem(storageKey);
    if(!token){
      token=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
      sessionStorage.setItem(storageKey,token);
    }
    poll();
  }catch{endView('Разрешите хранение данных вкладки и обновите страницу');}
}
