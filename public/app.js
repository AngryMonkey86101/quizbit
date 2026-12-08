import {quizzes} from './data.js';
import {icon,alien,wordmark} from './icons.js';
import {mediaSettings,checkVoices,timeLimit,unlockSound,roundSound,stopSound,mediaControls,countdown,stopClock,adultMark,adultVoice} from './round-media.js';

const $ = s=>document.querySelector(s);
const main=$('#main'), dialog=$('#dialog'), modal=$('#modal');
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={
  get(key,fallback){try{return JSON.parse(localStorage.getItem('quizbit:'+key))??fallback;}catch{return fallback;}},
  set(key,value){try{localStorage.setItem('quizbit:'+key,JSON.stringify(value));}catch{/* Private browsing can disable storage. */}}
};
let profile=store.get('profile','Игрок 1'), saved=store.get('quizzes',[]), history=store.get('history',[]);
let view='lobby', filter='Все', slide=0, game=null, request=null, studioTopic='', trendsData=null;
let setupQuiz, names=[];
const studioPrefs={provider:'deepseek',count:'5',difficulty:'medium'};
const difficultyNames={easy:'Лёгкая',medium:'Средняя',hard:'Сложная'};
const all=()=>[...quizzes,...saved];
const find=id=>all().find(q=>q.id===id);
const plural=(n,forms)=>forms[n%100>=11&&n%100<=14?2:n%10===1?0:n%10>=2&&n%10<=4?1:2];
const countQ=n=>n+' '+plural(n,['вопрос','вопроса','вопросов']);
const points=n=>n+' '+plural(n,['очко','очка','очков']);
const btn=(action,body,cls='',attrs='')=>'<button type="button" class="'+cls+'" data-action="'+action+'" '+attrs+'>'+body+'</button>';
const avatar=()=>'<span class="avatar">'+alien+'</span>';
function shuffle(items){
  const out=[...items];
  for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
  return out;
}
function header(){
  $('#brand').innerHTML='<span class="brand-icon">'+alien+'</span>'+wordmark;
  $('#nav').innerHTML=[['lobby','lobby','Лобби'],['ranking','trophy','Рейтинг'],['studio','spark','AI-студия']].map(([id,ic,label])=>btn('nav',icon(ic,17)+label,'navitem '+(view===id?'active':''),'data-view="'+id+'" '+(view===id?'aria-current="page"':''))).join('');
  $('#profile').innerHTML=avatar()+'<span>'+escape(profile)+'</span>'+icon('down',13);
}
function section(title,count){
  return '<div class="section-title"><span class="title-mark"></span><h2>'+title+'</h2>'+(count===undefined?'':'<span class="count">'+String(count).padStart(2,'0')+'</span>')+'</div>';
}
const featured=['retro','space','robot'];
function hero(){
  const q=find(featured[slide]);
  return '<section class="hero hero-'+q.id+'" aria-label="Подборка викторин"><div class="hero-art" style="background-image:url(/art/'+q.art+'.png)"></div><div class="hero-content"><div class="feature-tag">'+icon('bolt',13)+(slide===0?'КВИЗ ДНЯ':'ВЫБОР РЕДАКЦИИ')+'</div><h1>'+escape(q.title)+'</h1><p>'+escape(q.description)+'</p><div class="hero-actions">'+btn('setup',icon('play',15)+'Играть сейчас','primary','data-id="'+q.id+'"')+'<span class="hero-meta">'+icon('layers',15)+countQ(q.questions.length)+'</span></div></div><div class="carousel">'+featured.map((_,i)=>btn('slide','','dot '+(i===slide?'current':''),'data-slide="'+i+'" aria-label="Подборка '+(i+1)+'" aria-pressed="'+(i===slide)+'"')).join('')+'</div></section>';
}
function card(q){
  return '<button class="quiz-card" data-action="setup" data-id="'+escape(q.id)+'"><div class="card-art '+q.art+'" style="background-image:url(/art/'+q.art+'.png)"><span class="tag">'+icon(q.icon,12)+escape(q.category)+'</span></div><div class="card-info"><h3>'+escape(q.title)+'</h3><div class="card-bottom"><span>'+icon('layers',15)+countQ(q.questions.length)+'</span><i></i><span>'+icon('timer',15)+Math.ceil(q.questions.length/2)+' мин</span><b>'+icon('arrow',17)+'</b></div></div></button>';
}
function lobby(){
  const catalog=all().filter(q=>q.id!=='retro' && (filter==='Все'||q.category===filter));
  const filters=['Все','Технологии','Культура','Наука','Игры',...(saved.length?['AI-студия']:[])];
  main.innerHTML=hero()+'<section class="catalog">'+section('Каталог квизов',catalog.length)+'<div class="filters" aria-label="Категории">'+filters.map(f=>btn('filter',escape(f),'chip '+(f===filter?'selected':''),'data-filter="'+f+'" aria-pressed="'+(f===filter)+'"')).join('')+'</div><div class="cards">'+catalog.map(card).join('')+'</div></section>';
}
function ranking(){
  const entries=[...history].sort((a,b)=>b.score/b.max-a.score/a.max || b.score-a.score || b.date-a.date);
  main.innerHTML='<section class="subpage">'+section('Рейтинг игроков')+'<p class="intro">Результаты завершённых партий на этом устройстве.</p>'+(entries.length?'<div class="rank-table">'+entries.slice(0,40).map((e,i)=>'<div class="rank-row"><strong>'+String(i+1).padStart(2,'0')+'</strong>'+avatar()+'<div><b>'+escape(e.name)+'</b><small>'+escape(e.quiz)+'</small></div><span>'+e.score+' / '+e.max+'<small>очков</small></span></div>').join('')+'</div>':'<div class="empty">'+icon('trophy',40)+'<h3>Первое место свободно</h3><p>Сыграйте в квиз, чтобы открыть таблицу результатов.</p>'+btn('nav','Выбрать квиз '+icon('arrow',16),'primary','data-view="lobby"')+'</div>')+'</section>';
}
function studio(){
  main.innerHTML=`<section class="subpage">${section('AI-студия')}
    <p class="intro">Выберите тему, количество вопросов и уровень сложности для своей компании.</p>
    <form id="studio-form" class="panel studio-panel"><fieldset>
      <label for="topic">Тема викторины</label>
      <input id="topic" name="topic" maxlength="80" minlength="2" required placeholder="Например, марсоходы NASA" value="${escape(studioTopic)}">
      <div id="trends" class="suggestions"></div>
      <div class="studio-settings">
        <div><label for="quiz-count">Количество вопросов</label><input id="quiz-count" name="count" type="number" min="1" max="20" step="1" required></div>
        <div><label for="difficulty">Сложность</label><select id="difficulty" name="difficulty">${Object.entries(difficultyNames).map(([v,n])=>'<option value="'+v+'">'+n+'</option>').join('')}</select></div>
        <div><label for="provider">Генератор</label><select id="provider" name="provider"><option value="deepseek">DeepSeek API</option><option value="ollama">Ollama на ПК</option></select></div>
      </div>
      <p class="error" id="studio-error" role="status"></p>
      <button class="primary" id="generate" type="submit">${icon('spark',17)}Создать квиз</button>
    </fieldset></form>
    <div class="studio-library">${section('Мои квизы',saved.length)}${saved.length?'<div class="cards">'+saved.map(card).join('')+'</div>':'<p class="muted">Здесь появятся созданные вами викторины.</p>'}</div></section>`;
  for(const [name,value] of Object.entries(studioPrefs)) $('#studio-form').elements.namedItem(name).value=value;
  paintTrends();
  if(!trendsData) fetch('/api/trends').then(r=>r.ok?r.json():null).then(data=>{if(data?.topics?.length){trendsData=data;paintTrends();}}).catch(()=>{});
}
function paintTrends(){
  const el=$('#trends');if(!el)return;
  const topics=trendsData?.topics||['Искусственный интеллект','Освоение космоса','История анимации'];
  el.innerHTML='<small>'+(trendsData?'Популярно в русской Википедии · '+new Date(trendsData.date+'T12:00:00').toLocaleDateString('ru-RU'):'Идеи для квиза')+'</small><div class="filters">'+topics.map(t=>btn('topic',escape(t),'chip','data-topic="'+escape(t)+'"')).join('')+'</div>';
}
function navigate(next){
  stopClock();stopSound();
  request?.abort();request=null;
  game=null;view=next;header();
  if(next==='studio')studio();else if(next==='ranking')ranking();else lobby();
  window.scrollTo({top:0});
}
function openModal(title,body){
  modal.innerHTML='<div class="modal-head"><h2 id="modal-title">'+escape(title)+'</h2>'+btn('close',icon('close'),'icon-button','aria-label="Закрыть"')+'</div>'+body;
  if(!dialog.open)dialog.showModal();
}
function setup(q){
  setupQuiz=q;names=[profile];setupForm();
}
function sourceLink(q){
  if(q.provider==='deepseek')return '<p class="source">DeepSeek · '+escape(difficultyNames[q.difficulty]||'Вопросы AI')+'</p>';
  if(!q.source || !/^https:\/\/ru\.wikipedia\.org\/\?curid=\d+$/.test(q.source.url))return q.id.startsWith('ai-')?'<p class="source">Вопросы составлены по знаниям модели. В ответах возможны неточности.</p>':'';
  return '<p class="source">Материал для квиза · <a href="'+escape(q.source.url)+'" target="_blank" rel="noopener noreferrer">'+escape(q.source.title)+'</a></p>';
}
function setupForm(){
  openModal(setupQuiz.title,'<div class="setup-meta">'+icon('layers',16)+countQ(setupQuiz.questions.length)+'<span>·</span>'+icon('users',17)+'1–4 игрока</div>'+sourceLink(setupQuiz)+'<form id="setup-form"><label>Игроки</label><p class="helper">Играйте по очереди на одном устройстве.</p><div class="player-list">'+names.map((n,i)=>'<div class="player-input">'+avatar()+'<input aria-label="Имя игрока '+(i+1)+'" required maxlength="20" value="'+escape(n)+'">'+(i?btn('remove-player',icon('close',16),'icon-button','data-i="'+i+'" aria-label="Убрать игрока '+(i+1)+'"'):'')+'</div>').join('')+'</div>'+(names.length<4?btn('add-player',icon('plus',15)+'Добавить игрока','add-player'):'')+'<p class="error" id="setup-error" role="status"></p><button type="submit" class="primary wide">'+icon('play',15)+'Начать игру</button></form>');
  modal.insertAdjacentHTML('beforeend',btn('wifi',icon('users',17)+'Играть по Wi-Fi','secondary wide'));
  $('#setup-error').insertAdjacentHTML('beforebegin',mediaSettings());checkVoices();
}
async function wifiSetup(){
  openModal('Комната по Wi-Fi','<p>Подключите телефоны и ПК к одной сети. Игроки войдут в комнату по QR-коду.</p><form id="wifi-form"><label for="lan-address">Сеть компьютера</label><select id="lan-address" required></select><p class="error" role="status"></p><button type="submit" class="primary wide" disabled>Создать комнату</button></form>');
  const form=$('#wifi-form');
  form.querySelector('.error').insertAdjacentHTML('beforebegin',mediaSettings());checkVoices();
  try{
    const response=await fetch('/api/lan');
    const {addresses}=await response.json();
    if(!addresses?.length) throw new Error('Подключите ПК к Wi-Fi или Ethernet и откройте выбор сети ещё раз.');
    for (const {name,address} of addresses) form.querySelector('#lan-address').add(new Option(name+' · '+address,address));
    form.querySelector('button[type="submit"]').disabled=false;
  }catch(err){form.querySelector('.error').textContent=err.message;}
}
async function createWifiRoom(form){
  const button=form.querySelector('button[type="submit"]');
  if(button.disabled)return;
  button.disabled=true;
  try{
    const r=await fetch('/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({address:form.querySelector('#lan-address').value,quiz:setupQuiz,seconds:timeLimit(),adultVoice:adultVoice()})});
    const room=await r.json();if(!r.ok)throw new Error(room.error);
    sessionStorage.setItem('quizbit:room:'+room.id,room.host);
    location.assign('/room.html?id='+room.id);
  }catch(err){form.querySelector('.error').textContent=err.message;button.disabled=false;}
}
function readNames(){names=[...document.querySelectorAll('.player-input input')].map(e=>e.value.trim());}
function start(){
  readNames();
  if(names.some(n=>!n)||new Set(names.map(n=>n.toLowerCase())).size!==names.length){$('#setup-error').textContent='У каждого игрока должно быть своё имя.';return;}
  dialog.close();
  const questions=shuffle(setupQuiz.questions).map(q=>{
    const order=shuffle(q.options.map((_,i)=>i));
    return {...q,options:order.map(i=>q.options[i]),correct:order.indexOf(q.correct)};
  });
  game={quiz:setupQuiz,questions,names:[...names],scores:names.map(()=>0),round:0,turn:0,answers:[],phase:'ask'};
  game.seconds=timeLimit();
  unlockSound();view='game';header();beginTurn();window.scrollTo({top:0});
}
function beginTurn(){
  game.phase='ask';game.deadline=game.seconds?Date.now()+game.seconds*1000:null;renderGame();
}
function answerTurn(choice){
  const g=game;if(g?.phase!=='ask')return;
  if(g.deadline!==null && Date.now()>=g.deadline)choice=null;
  g.answers[g.turn]=choice;
  if(choice===g.questions[g.round].correct)g.scores[g.turn]+=100;
  if(g.turn<g.names.length-1){g.turn++;g.phase='pass';}else g.phase='feedback';
  renderGame();
}
function renderGame(){
  const g=game,q=g.questions[g.round],name=g.names[g.turn];
  let content='';
  if(g.phase==='ask'){
    content='<div class="player-turn">'+avatar()+'Ход игрока <strong>'+escape(name)+'</strong></div><h2>'+escape(q.text)+'</h2><div class="options">'+q.options.map((s,i)=>btn('answer','<kbd>'+String.fromCharCode(65+i)+'</kbd>'+escape(s),'answer','data-i="'+i+'"')).join('')+'</div>';
  }else if(g.phase==='pass'){
    content='<div class="handoff">'+icon('users',36)+'<h2>Передайте ход игроку '+escape(name)+'</h2><p>'+(g.answers[g.turn-1]===null?'Время вышло.':'Ваш ответ сохранён.')+' Теперь отвечает следующий игрок.</p>'+btn('ready','Я готов '+icon('arrow',16),'primary')+'</div>';
  }else{
    const evidence=q.evidence?'<blockquote>'+escape(q.evidence)+'</blockquote>'+sourceLink(g.quiz):'';
    content='<span class="answer-label">'+icon('check')+'Правильный ответ</span><h2>'+escape(q.options[q.correct])+'</h2>'+evidence+'<div class="round-scores">'+g.names.map((n,i)=>'<div>'+avatar()+'<span>'+escape(n)+'</span><b class="'+(g.answers[i]===q.correct?'good':'muted')+'">'+(g.answers[i]===q.correct?'+100':'+0')+'</b></div>').join('')+'</div>'+btn('next',(g.round+1===g.questions.length?'Результаты':'Следующий вопрос')+' '+icon('arrow',16),'primary');
  }
  main.innerHTML='<section class="game-page"><div class="game-top">'+btn('leave','← В лобби','text-button')+'<span>'+escape(g.quiz.title)+'</span></div><div class="game-progress"><i style="width:'+((g.round+1)/g.questions.length*100)+'%"></i></div><div class="question-index">ВОПРОС '+String(g.round+1).padStart(2,'0')+' / '+String(g.questions.length).padStart(2,'0')+'</div><div class="panel question">'+content+'</div></section>';
  if(adultVoice())main.querySelector('.game-top').insertAdjacentHTML('beforeend',adultMark);
  stopClock();
  if(g.phase==='ask'){
    if(g.deadline)main.querySelector('.question-index').insertAdjacentHTML('beforeend','<span data-countdown role="timer"></span>');
    main.querySelector('.question').insertAdjacentHTML('beforeend',mediaControls());
    roundSound(g.round+'-'+g.turn,q.text);
    countdown(g.deadline,()=>answerTurn(null));
  }else{
    roundSound(null,null);
    if(g.phase==='feedback'&&g.answers.some(a=>a===null))main.querySelector('.round-scores').insertAdjacentHTML('beforebegin','<p class="muted">Время вышло: '+g.names.filter((_,i)=>g.answers[i]===null).map(escape).join(', ')+'</p>');
  }
}
function finish(){
  stopSound();stopClock();
  const g=game;
  const results=g.names.map((name,i)=>({name,score:g.scores[i],max:g.questions.length*100,quiz:g.quiz.title,date:Date.now()})).sort((a,b)=>b.score-a.score);
  history=[...results,...history].slice(0,500);store.set('history',history);
  const win=results.filter(p=>p.score===results[0].score);
  view='results';game=null;header();
  main.innerHTML='<section class="game-page"><div class="panel results">'+icon('trophy',48)+'<p class="question-index">КВИЗ ЗАВЕРШЁН</p><h1>'+(results.length===1?'Ваш результат':win.length>1?'Ничья!':'Победитель — '+escape(win[0].name))+'</h1><p>'+escape(g.quiz.title)+'</p><div class="round-scores">'+results.map(p=>'<div>'+avatar()+'<span>'+escape(p.name)+'</span><b>'+points(p.score)+'</b></div>').join('')+'</div><div class="result-actions">'+btn('setup','Играть ещё','primary','data-id="'+escape(g.quiz.id)+'"')+btn('nav','К каталогу','secondary','data-view="lobby"')+'</div></div></section>';
}
function go(next){
  if(view==='game'){openModal('Выйти из партии?','<p>Очки этой незавершённой партии не попадут в рейтинг.</p><div class="result-actions">'+btn('close','Продолжить игру','primary')+btn('confirm-leave','Выйти','secondary','data-view="'+next+'"')+'</div>');return;}
  navigate(next);
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const {action,id,i}=b.dataset;
  if(b.id==='brand'){go('lobby');return;}
  if(b.id==='rules'){openModal('Правила игры','<ol class="rules"><li>Выберите квиз и введите имена 1–4 игроков.</li><li>В каждом раунде все отвечают на один вопрос по очереди. Передавайте устройство следующему игроку.</li><li>Правильный ответ приносит 100 очков. Побеждает игрок с наибольшей суммой. При равном счёте объявляется ничья.</li></ol>');return;}
  if(b.id==='profile'){openModal('Профиль игрока','<form id="profile-form"><label for="nickname">Имя по умолчанию</label><input maxlength="20" id="nickname" required value="'+escape(profile)+'"><button class="primary wide">Сохранить</button></form>');return;}
  switch(action){
    case 'nav':go(b.dataset.view);break;
    case 'close':dialog.close();break;
    case 'confirm-leave':dialog.close();navigate(b.dataset.view);break;
    case 'leave':go('lobby');break;
    case 'slide':slide=Number(b.dataset.slide);lobby();break;
    case 'filter':filter=b.dataset.filter;lobby();break;
    case 'setup':setup(find(id));break;
    case 'wifi':wifiSetup();break;
    case 'add-player':readNames();names.push('Игрок '+(names.length+1));setupForm();document.querySelector('.player-input:last-child input')?.select();break;
    case 'remove-player':readNames();names.splice(Number(i),1);setupForm();break;
    case 'topic':if(!request){studioTopic=b.dataset.topic;$('#topic').value=studioTopic;$('#topic').focus();}break;
    case 'answer':answerTurn(Number(i));break;
    case 'ready':if(game?.phase==='pass')beginTurn();break;
    case 'next':
      if(game?.phase!=='feedback')return;
      if(game.round+1===game.questions.length)finish();
      else{game.round++;game.turn=0;game.answers=[];beginTurn();}break;
  }
});
document.addEventListener('submit',async e=>{
  e.preventDefault();
  if(e.target.id==='wifi-form'){await createWifiRoom(e.target);return;}
  if(e.target.id==='profile-form'){
    const input=$('#nickname');if(!input.value.trim()){input.setCustomValidity('Введите имя');input.reportValidity();return;}
    profile=input.value.trim();store.set('profile',profile);header();dialog.close();return;
  }
  if(e.target.id==='setup-form'){start();return;}
  if(e.target.id!=='studio-form'||request)return;
  studioTopic=$('#topic').value.trim();
  if(studioTopic.length<2){$('#studio-error').textContent='Введите хотя бы два символа.';return;}
  const form=e.target;
  const settings={topic:studioTopic,provider:form.elements.provider.value,count:form.elements.count.valueAsNumber,difficulty:form.elements.difficulty.value};
  const controller=new AbortController();request=controller;
  const button=$('#generate');form.querySelector('fieldset').disabled=true;
  button.innerHTML='<span class="spinner"></span>Составляю вопросы…';$('#studio-error').textContent='';
  try{
    const res=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(settings),signal:controller.signal});
    const quiz=await res.json();if(!res.ok)throw new Error(quiz.error||'Не удалось создать квиз.');
    saved=[quiz,...saved].slice(0,50);store.set('quizzes',saved);studioTopic='';studio();setup(quiz);
  }catch(err){
    if(!controller.signal.aborted && $('#studio-error'))$('#studio-error').textContent=err.message;
  }finally{
    if(request===controller){request=null;form.querySelector('fieldset').disabled=false;button.innerHTML=icon('spark',17)+'Создать квиз';}
  }
});
document.addEventListener('input',e=>{if(e.target.id==='nickname')e.target.setCustomValidity('');if(e.target.id==='topic')studioTopic=e.target.value;});
document.addEventListener('input',e=>{
  if(e.target.form?.id==='studio-form' && Object.hasOwn(studioPrefs,e.target.name))studioPrefs[e.target.name]=e.target.value;
});
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
navigate('lobby');
