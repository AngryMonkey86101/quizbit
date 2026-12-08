import test from 'node:test';
import assert from 'node:assert/strict';
import {readSettings,deepseekQuestions,validateQuestions} from '../generation.mjs';
import {Room} from '../rooms.mjs';

const settings={provider:'deepseek',topic:'Астрономия',count:2,difficulty:'hard'};
const rows=[
  {text:'Какую планету называют красной?',options:['Юпитер','Марс','Земля','Уран'],answer:'Марс'},
  {text:'Как называется естественный спутник Земли?',options:['Луна','Ио','Европа','Титан'],answer:'Луна'},
];

test('DeepSeek получает все настройки, JSON превращается в играбельную комнату',async t=>{
  const previous=process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY='test-only';
  t.after(()=>{if(previous===undefined)delete process.env.DEEPSEEK_API_KEY;else process.env.DEEPSEEK_API_KEY=previous;});
  const questions=await deepseekQuestions(settings,new AbortController().signal,async(url,init)=>{
    assert.equal(url,'https://api.deepseek.com/chat/completions');
    assert.equal(init.headers.Authorization,'Bearer test-only');
    const body=JSON.parse(init.body);
    assert.equal(body.response_format.type,'json_object');
    assert.deepEqual(JSON.parse(body.messages[1].content),{topic:settings.topic,count:2,difficulty:'hard',reference:''});
    assert.match(body.messages[0].content,/Сложная/);
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({questions:rows})}}]});
  });
  assert.deepEqual(questions.map(q=>q.correct),[1,0]);
  assert.equal(new Room({title:settings.topic,questions},'192.168.1.25',4173).questions.length,2);
});

test('Параметры DeepSeek обязательны, старый запрос по теме использует Ollama',()=>{
  assert.deepEqual(readSettings({topic:' Космос '}),{provider:'ollama',topic:'Космос',count:5,difficulty:'medium'});
  for(const diff of [{count:0},{count:21},{count:1.5},{count:undefined},{difficulty:undefined},{difficulty:'other'},{topic:' '},{provider:'other'}]){
    assert.throws(()=>readSettings({...settings,...diff}),{status:400});
  }
});

test('Частичный квиз, дубликаты и неверный ключ не проходят проверку',()=>{
  assert.throws(()=>validateQuestions({questions:rows},3));
  assert.throws(()=>validateQuestions({questions:[rows[0],rows[0]]},2));
  assert.throws(()=>validateQuestions({questions:[{...rows[0],answer:'Зевс'}]},1));
  assert.throws(()=>validateQuestions({questions:[{...rows[0],options:['Марс','Марс','Ио','Луна']}]},1));
});
