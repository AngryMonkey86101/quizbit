// Sound is local to the device acting as host. Guests use the shared clock only.
import {isAdultVoice} from './narration.js';

export const adultMark='<span class="adult-mark">18+ · Озвучка с матом</span>';
const prefs={voice:'off',music:false,seconds:30};
try{
  const saved=JSON.parse(localStorage.getItem('quizbit:media')||'{}');
  if(['off','irina','denis'].includes(saved.voice))prefs.voice=saved.voice;
  if([0,15,30,60].includes(saved.seconds))prefs.seconds=saved.seconds;
  prefs.music=saved.music===true;
}catch{}
export const timeLimit=()=>prefs.seconds;
export const adultVoice=()=>isAdultVoice(prefs.voice)?prefs.voice:null;
export const roomVoice=adultVoiceId=>adultVoiceId || (isAdultVoice(prefs.voice)?'off':prefs.voice);
function save(){try{localStorage.setItem('quizbit:media',JSON.stringify({...prefs,voice:adultVoice()?'off':prefs.voice}));}catch{}}
let ctx,bedGain,bed,loop,voiceSource,speechRequest,currentKey,currentText,currentVoice,clock;
function notice(text){const label=document.querySelector('[data-audio-notice]');if(label)label.textContent=text;}
function duck(speaking){
  if(bedGain)bedGain.gain.setTargetAtTime(speaking ? .10 : .32,ctx.currentTime,.12);
}
export function unlockSound(){
  try{
    if(!ctx){
      ctx=new AudioContext();
      bedGain=ctx.createGain();bedGain.gain.value=.32;bedGain.connect(ctx.destination);
    }
    if(ctx.state!=='running')ctx.resume().catch(()=>notice('Для звука нажмите кнопку воспроизведения.'));
  }catch{notice('Этот браузер не поддерживает воспроизведение звука.');}
}

// Original four-bar arpeggio with a soft bass line. Render the loop once.
function musicLoop(){
  if(loop)return loop;
  const rate=22050,step=.30;
  loop=ctx.createBuffer(1,Math.round(32*step*rate),rate);
  const samples=loop.getChannelData(0);
  const chords=[[57,60,64,67],[53,57,60,64],[55,59,62,65],[52,55,59,62]];
  const pattern=[0,2,1,3,2,1,3,2];
  for(let n=0;n<32;n++){
    const chord=chords[Math.floor(n/8)],hz=midi=>440*2**((midi-69)/12);
    const lead=2*Math.PI*hz(chord[pattern[n%8]]+12),bass=2*Math.PI*hz(chord[0]-12);
    const start=Math.round(n*step*rate),end=Math.round((n+1)*step*rate);
    for(let i=start;i<end;i++){
      const t=(i-start)/rate;
      const envelope=Math.min(1,t/.016,(end-i)/(.035*rate))*Math.exp(-t*7);
      samples[i]=envelope*(.19*Math.sin(lead*t)+.035*Math.sin(2*lead*t)+(n%2===0 ? .18*Math.sin(bass*t) : 0));
    }
  }
  return loop;
}
function stopBed(){if(bed){bed.stop();bed.disconnect();bed=null;}}
function startBed(){
  if(!prefs.music||!ctx||bed)return;
  bed=ctx.createBufferSource();bed.buffer=musicLoop();bed.loop=true;bed.connect(bedGain);bed.start();
}
function stopSpeech(){
  speechRequest?.abort();speechRequest=null;
  if(voiceSource){voiceSource.onended=null;voiceSource.stop();voiceSource.disconnect();voiceSource=null;}
  duck(false);
}
async function speak(text,voice){
  stopSpeech();
  if(voice==='off'||!text)return;
  if(!ctx){notice('Нажмите «Озвучить», чтобы услышать вопрос.');return;}
  const controller=new AbortController();speechRequest=controller;
  try{
    if(ctx.state==='suspended')await ctx.resume();
    if(controller.signal.aborted)return;
    notice('Готовим озвучку…');
    const r=await fetch('/api/speech',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({voice,text}),signal:controller.signal});
    if(!r.ok)throw Error((await r.json()).error);
    const decoded=await ctx.decodeAudioData(await r.arrayBuffer());
    if(controller.signal.aborted)return;
    voiceSource=ctx.createBufferSource();voiceSource.buffer=decoded;voiceSource.connect(ctx.destination);
    voiceSource.onended=()=>{voiceSource?.disconnect();voiceSource=null;duck(false);};
    duck(true);voiceSource.start();notice('');
  }catch(err){if(!controller.signal.aborted)notice(err.message||'Не удалось воспроизвести вопрос.');}
}
export function mediaSettings(){
  function option(value,label,selected){return '<option value="'+value+'" '+(value===selected?'selected':'')+'>'+label+'</option>';}
  return '<fieldset class="media-settings"><legend>Настройки раунда</legend><div class="media-fields"><label>Озвучка вопроса<select data-media-setting="voice">'+
    [['off','Без озвучки'],['irina','Ирина · Piper'],['denis','Денис · Piper'],['kubik','18+ · Кубик в Кубе · Fish Audio'],['denis-explicit','18+ · Денис без цензуры · Piper']].map(([v,n])=>option(v,n,prefs.voice)).join('')+
    '</select></label><label>Время на ответ<select data-media-setting="seconds">'+[0,15,30,60].map(s=>option(s,s?s+' сек.':'Без лимита',prefs.seconds)).join('')+
    '</select></label></div><div data-adult-notice '+(adultVoice()?'':'hidden')+'>'+adultMark+'</div><div class="media-preview"><button type="button" class="text-button" data-sound="preview" '+(prefs.voice==='off'?'hidden':'')+'>Послушать голос</button><small data-audio-notice role="status"></small></div><label class="music-choice"><input type="checkbox" data-media-setting="music" '+(prefs.music?'checked':'')+'> Фоновая музыка</label><small data-voice-help></small></fieldset>';
}
export async function checkVoices(){
  const el=document.querySelector('[data-voice-help]');if(!el)return;
  try{
    const {voices}=await fetch('/api/voices').then(r=>r.json());
    if(!el.isConnected)return;
    const select=el.closest('fieldset').querySelector('[data-media-setting="voice"]');
    for(const option of select.options)option.disabled=option.value!=='off'&&!voices.includes(option.value);
    if(!voices.includes(prefs.voice)){select.value='off';prefs.voice='off';}
    el.closest('fieldset').querySelector('[data-sound="preview"]').hidden=prefs.voice==='off';
    el.closest('fieldset').querySelector('[data-adult-notice]').hidden=!adultVoice();
    const hints=[];
    if(!voices.includes('irina')||!voices.includes('denis'))hints.push('Для локальных голосов выполните npm run voices.');
    if(!voices.includes('kubik'))hints.push('Для «Кубик в Кубе» задайте FISH_API_KEY на ПК и перезапустите игру.');
    el.textContent=hints.join(' ');
  }catch{el.textContent='Не удалось проверить установку нейроголосов.';}
}
document.addEventListener('change',e=>{
  const field=e.target.dataset.mediaSetting;
  if(field==='seconds')prefs.seconds=Number(e.target.value);
  else if(field==='voice'){
    prefs.voice=e.target.value;stopSpeech();notice('');
    e.target.closest('fieldset').querySelector('[data-adult-notice]').hidden=!adultVoice();
    e.target.closest('fieldset').querySelector('[data-sound="preview"]').hidden=prefs.voice==='off';
  }
  else if(field==='music')prefs.music=e.target.checked;
  else return;
  save();
});
export function mediaControls(voice=prefs.voice){
  return '<div class="round-sound">'+(voice==='off'?'':'<button type="button" class="secondary" data-sound="voice">Озвучить</button>')+
    '<button type="button" class="secondary" data-sound="music" aria-pressed="'+prefs.music+'">Музыка: '+(prefs.music?'вкл.':'выкл.')+'</button><small data-audio-notice role="status"></small></div>';
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button[data-sound]');if(!b)return;
  unlockSound();
  if(b.dataset.sound==='music'){
    prefs.music=!prefs.music;save();
    b.textContent='Музыка: '+(prefs.music?'вкл.':'выкл.');b.setAttribute('aria-pressed',String(prefs.music));
    if(prefs.music)startBed();else stopBed();
  }else if(b.dataset.sound==='preview'){
    speak('Добро пожаловать в Квизбит. Готовы к первому вопросу?',prefs.voice);
  }else if(currentText){await ctx?.resume();speak(currentText,currentVoice);}
});
document.addEventListener('close',e=>{if(e.target instanceof HTMLDialogElement && !currentText)stopSpeech();},true);
export function roundSound(key,text,voice=prefs.voice){
  startBed();
  if(key===currentKey)return;
  currentKey=key;currentText=text;currentVoice=voice;
  if(text)speak(text,voice);else stopSpeech();
}
export function stopSound(){stopBed();stopSpeech();currentKey=null;currentText=null;}
export function stopClock(){clearInterval(clock);clock=null;}
export function countdown(until,onEnd){
  stopClock();if(!until)return;
  const label=document.querySelector('[data-countdown]');if(!label)return;
  function tick(){
    const seconds=Math.max(0,Math.ceil((until-Date.now())/1000));
    label.textContent='Осталось '+seconds+' с';label.classList.toggle('urgent',seconds<=5);
    if(seconds===0){stopClock();onEnd?.();}
  }
  clock=setInterval(tick,150);tick();
}
addEventListener('pagehide',()=>{stopClock();stopSound();});
