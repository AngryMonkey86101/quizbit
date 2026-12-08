// Keep the answer key tied to the source even with a small local language model.
const sentences = new Intl.Segmenter('ru',{granularity:'sentence'});
const generic = /^(Этот|Эти|Это|Он|Она|Они|Однако|Также|Кроме того|В результате этого|Основная статья|См\. также|Большая часть её)(?=[\s,.])/u;
const stopTerms = new Set(['который','которые','которого','которых','котором','которая','является','являются','включает','находится','называется','составляет','расположен','некоторые','различные','несколько','таких','также','таким','других','крупнейших','наиболее','первого','второго','следующих','основных']);

function possibleAnswers(text) {
  const choices=[];
  const add=(re,kind,weight)=>{
    for (const match of text.matchAll(re)) {
      const term=match[0];
      if (stopTerms.has(term.toLowerCase()) || text.indexOf(term)!==text.lastIndexOf(term)) continue;
      if (kind==='name' && match.index===0 && !term.includes(' ')) continue;
      if (kind==='word' && /(?:ая|ые|ий|ого|ему|ыми|ее|ийся|ыми|ющих|ется|ются|лась|лось|лись)$/.test(term)) continue;
      choices.push({term,kind,weight:weight+(match.index>1?2:0)});
    }
  };
  add(/(?<![\p{L}\d])\d+(?:[,.]\d+)?(?![\p{L}\d])/gu,'number',8);
  add(/«[^»]{2,45}»/gu,'title',11);
  add(/(?<!\p{L})[А-ЯЁ][а-яё]{2,}(?:[- ][А-ЯЁ][а-яё]{2,}){0,2}/gu,'name',7);
  add(/(?<!\p{L})[A-Z][A-Za-z0-9-]{2,}(?: [A-Z][A-Za-z0-9-]{2,})?/gu,'name',8);
  add(/[а-яё]{6,}/gu,'word',2);
  return choices.sort((a,b)=>b.weight-a.weight);
}
export function extractFacts(source) {
  const candidates=[];
  const lines=source.replace(/\[\d+\]/g,'').split(/\n+/);
  for (const line of lines){
    for (const part of sentences.segment(line)) {
      const text=part.segment.trim();
      if(text.length<36 || text.length>225 || !/[.!?]$/.test(text) || generic.test(text) || text.includes('=='))continue;
      if((text.match(/\(/g)||[]).length!==(text.match(/\)/g)||[]).length)continue;
      const choices=possibleAnswers(text);
      if(choices.length)candidates.push({text,choices});
    }
  }
  const facts=[],used=new Set();
  const vocabulary=candidates.flatMap(c=>c.choices);
  for(const candidate of candidates) {
    const choice=candidate.choices.find(c=>!used.has(c.term.toLowerCase()) && !(c.kind==='number' && facts.filter(f=>f.kind==='number').length>=2));
    if(!choice)continue;
    const terms=[...new Set(vocabulary.filter(c=>c.kind===choice.kind && !candidate.text.toLowerCase().includes(c.term.toLowerCase())).map(c=>c.term))];
    if(choice.kind!=='number' && terms.length<3)continue;
    used.add(choice.term.toLowerCase());
    facts.push({sentence:candidate.text,answer:choice.term,kind:choice.kind,candidates:terms.slice(0,20)});
    if(facts.length===12)break;
  }
  return facts;
}

export async function groundedQuestions(facts, complete, signal,count=5,difficulty='Средняя'){
  const format={type:'object',required:['rows'],properties:{rows:{type:'array',minItems:count,maxItems:count,items:{type:'object',required:['id','alternatives'],properties:{id:{type:'integer'},alternatives:{type:'array',minItems:3,maxItems:3,items:{type:'string'}}}}}}};
  const result=await complete([
    {role:'system',content:`Выбери ровно ${count} разных заданий. Сложность: ${difficulty} Верни id каждого выбранного задания. Для него запиши три альтернативы из его списка candidates, близкие по смыслу и грамматической форме к ответу. Для чисел предложи другие числа. Формат JSON.`},
    {role:'user',content:JSON.stringify(facts.map((f,id)=>({id,...f})))}
  ],format,signal,count);
  const rows=Array.isArray(result.rows)?result.rows:[];
  const ids=[...new Set([...rows.map(r=>r.id).filter(id=>Number.isInteger(id)&&id>=0&&id<facts.length),...facts.keys()])].slice(0,count);
  return ids.map(id=>{
    const fact=facts[id];
    const options=[fact.answer],seen=new Set([fact.answer.toLowerCase()]);
    function offer(value){
      if(typeof value!=='string')return;
      const s=value.trim(),key=s.toLowerCase();
      if(s.length && s.length<=90 && !seen.has(key) && !fact.sentence.toLowerCase().includes(key) && options.length<4){
        seen.add(key);options.push(s);
      }
    }
    if(fact.kind==='number'){
      const number=Number(fact.answer.replace(',','.'));
      const decimals=(fact.answer.split(/[,.]/)[1]||'').length;
      for (const delta of [1,-1,2,3,4,5,6]){
        const n=number+delta*(10**-decimals);
        if(n>=0)offer(n.toFixed(decimals).replace('.',','));
      }
    }else{
      const alternatives=rows.find(r=>r.id===id)?.alternatives;
      if(Array.isArray(alternatives)) alternatives.filter(s=>fact.candidates.includes(s)).forEach(offer);
      fact.candidates.forEach(offer);
    }
    if(options.length!==4)throw new Error('invalid source options');
    return {text:'Заполните пропуск: '+fact.sentence.replace(fact.answer,'[…]'),options,correct:0,evidence:fact.sentence};
  });
}
