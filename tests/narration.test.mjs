import assert from 'node:assert/strict';
import test from 'node:test';
import {Readable} from 'node:stream';
import {speechRoute} from '../speech.mjs';
import {spokenQuestion} from '../public/narration.js';

test('Режим 18+ добавляет реплику только к озвучке и повторяет её при переигрывании',()=>{
  const question='Кто написал «Мёртвые души»?';
  const script=spokenQuestion(question,'kubik');
  assert.ok(script.endsWith(' '+question));
  assert.equal(spokenQuestion(question,'denis-explicit'),script);
  assert.equal(spokenQuestion(question,'irina'),question);
  assert.equal(spokenQuestion(question,'denis'),question);
});

test('Облачная озвучка использует выбранную модель и кэширует WAV', async t=>{
  const oldKey=process.env.FISH_API_KEY;
  t.after(()=>{if(oldKey===undefined)delete process.env.FISH_API_KEY;else process.env.FISH_API_KEY=oldKey;});
  const text='Какая планета ближе всего к Солнцу?';
  const audio=Buffer.alloc(64);
  audio.write('RIFF');audio.write('WAVE',8);
  const upstream=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://api.fish.audio/v1/tts');
    assert.equal(options.headers.Authorization,'Bearer test-only');
    assert.deepEqual(JSON.parse(options.body),{
      reference_id:'2b932e13e5564601a6f5c705cecf36fe',format:'wav',text:spokenQuestion(text,'kubik')
    });
    return new Response(audio);
  });
  async function request(){
    const req=Readable.from([Buffer.from(JSON.stringify({voice:'kubik',text}))]);
    Object.assign(req,{method:'POST',url:'/api/speech',headers:{host:'localhost:4173','content-type':'application/json'},socket:{localPort:4173}});
    const result={};
    await speechRoute(req,{
      writeHead(status,headers){Object.assign(result,{status,headers});},
      end(body){result.body=body;}
    },(status,body)=>Object.assign(result,{status,body}));
    return result;
  }
  delete process.env.FISH_API_KEY;
  assert.equal((await request()).status,503);
  assert.equal(upstream.mock.callCount(),0);
  process.env.FISH_API_KEY='test-only';
  const result=await request();
  assert.equal(result.status,200);
  assert.equal(result.headers['Content-Type'],'audio/wav');
  assert.deepEqual(result.body,audio);
  assert.deepEqual((await request()).body,audio);
  assert.equal(upstream.mock.callCount(),1);
});
