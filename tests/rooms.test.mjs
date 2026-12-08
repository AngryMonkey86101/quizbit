import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../rooms.mjs';
import {quizzes} from '../public/data.js';

const makeRoom=()=>new Room(quizzes[0],'192.168.1.25',4173);
const anna='a'.repeat(48), lev='b'.repeat(48);

test('Отметка 18+ видна до входа и сохраняется при переподключении',()=>{
  assert.equal(makeRoom().state(anna).adultVoice,null);
  for(const voice of ['kubik','denis-explicit']){
    const room=new Room(quizzes[0],'192.168.1.25',4173,30,voice);
    assert.equal(room.state(anna).adultVoice,voice);
    room.join(anna,'Аня');room.act(room.host,'start',{});
    assert.equal(room.state(anna).adultVoice,voice);
    assert.equal(room.state(room.host).adultVoice,voice);
  }
});

test('Общий срок ответа переживает переподключение, просроченный ответ не меняет счёт',t=>{
  let now=100000;
  t.mock.method(Date,'now',()=>now);
  const room=new Room(quizzes[0],'192.168.1.25',4173,15);
  room.join(anna,'Аня');room.join(lev,'Лев');room.act(room.host,'start',{});
  const deadline=room.state(anna).deadline;
  assert.equal(deadline,now+15000);
  now=deadline-1;
  assert.equal(room.state(lev).deadline,deadline);
  room.act(anna,'answer',{round:0,choice:room.questions[0].correct});
  now=deadline;
  assert.throws(()=>room.act(lev,'answer',{round:0,choice:room.questions[0].correct}),{status:409});
  assert.equal(room.state(lev).phase,'review');
  assert.equal(room.state(anna).deadline,null);
  assert.deepEqual(room.state(room.host).players.map(p=>p.score),[100,0]);
  room.act(room.host,'next',{round:0});
  assert.equal(room.state(anna).deadline,now+15000);
});

test('Режим без лимита и проверка настроек таймера',()=>{
  assert.throws(()=>new Room(quizzes[0],'192.168.1.25',4173,-1),{status:400});
  const room=makeRoom();
  room.join(anna,'Аня');room.act(room.host,'start',{});
  assert.equal(room.state(anna).deadline,null);
  assert.equal(room.state(anna).phase,'question');
});

test('Один вопрос для двух телефонов, ключ и счёт открываются после обоих ответов',()=>{
  const room=makeRoom();
  room.act(anna,'join',{name:'Аня'});
  room.act(lev,'join',{name:'Лев'});
  room.act(room.host,'start',{});
  for(let round=0;round<room.questions.length;round++){
    const correct=room.questions[round].correct;
    assert.deepEqual(room.state(anna).question,room.state(lev).question);
    assert.ok(!('correct' in room.state(anna).question));
    room.act(anna,'answer',{round,choice:correct});
    room.act(anna,'answer',{round,choice:correct});
    assert.equal(room.state(anna).answer,correct);
    assert.equal(room.state(lev).answer,null);
    assert.equal(room.state(lev).players[0].score,100*round);
    room.act(lev,'answer',{round,choice:(correct+1)%4});
    assert.equal(room.state(lev).question.correct,correct);
    assert.equal(room.state(anna).phase,'review');
    room.act(room.host,'next',{round});
    assert.throws(()=>room.act(room.host,'next',{round}));
  }
  assert.equal(room.state(anna).phase,'finished');
  assert.deepEqual(room.state(anna).players.map(p=>p.score),[room.questions.length*100,0]);
});

test('Повторный вход сохраняет место, лимит четыре, ведущий может участвовать',()=>{
  const room=makeRoom();
  room.join(room.host,'Ведущий');
  room.join(anna,'Аня');
  room.join(anna,'Аня');
  assert.throws(()=>room.join(lev,'аня'));
  room.join(lev,'Лев');
  room.join('c'.repeat(48),'Ольга');
  assert.throws(()=>room.join('d'.repeat(48),'Маша'));
  assert.equal(room.state(room.host).me,'Ведущий');
  assert.equal(room.state(room.host).players.length,4);
});

test('Управление принадлежит ведущему, пропущенный и запоздалый ответы не приносят очки',()=>{
  const room=makeRoom();
  assert.throws(()=>room.act(room.host,'start',{}));
  room.join(anna,'Аня');
  assert.throws(()=>room.act(anna,'start',{}));
  room.act(room.host,'start',{});
  assert.throws(()=>room.join(lev,'Лев'));
  assert.throws(()=>room.act(anna,'reveal',{round:0}));
  room.act(room.host,'reveal',{round:0});
  room.act(room.host,'next',{round:0});
  assert.throws(()=>room.act(anna,'answer',{round:0,choice:0}));
  assert.equal(room.state(anna).players[0].score,0);
  assert.ok(!room.state(lev).question && !room.state(lev).players);
  assert.equal(new URL(room.link).searchParams.get('id'),room.id);
  assert.ok(!room.link.includes(room.host));
});
