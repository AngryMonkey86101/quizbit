import test from 'node:test';
import assert from 'node:assert/strict';
import {quizzes} from '../public/data.js';
import {extractFacts, groundedQuestions} from '../source-quiz.mjs';

test('Каждый вопрос каталога имеет четыре разных варианта и действительный ключ', () => {
  assert.equal(new Set(quizzes.map(quiz => quiz.id)).size, quizzes.length);
  for (const quiz of quizzes) {
    assert.ok(quiz.questions.length > 0);
    for (const question of quiz.questions) {
      assert.equal(question.options.length, 4);
      assert.equal(new Set(question.options).size, 4);
      assert.ok(question.options[question.correct]?.trim());
    }
  }
});

const source = [
  'В первом зале музея находится картина «Рассвет над рекой».',
  'Во втором зале галереи выставили гравюру «Старый маяк».',
  'Посетителям следующего зала показывают панно «Зимний лес».',
  'В северном крыле здания разместили акварель «Берег озера».',
  'Открытую экспозицию завершает полотно «Летняя ночь».',
].join('\n');

test('Пять исходных фраз дают пять восстанавливаемых пропусков', async () => {
  const facts = extractFacts(source);
  assert.equal(facts.length, 5);
  // The model can repeat an index or invent a choice. The article owns the key.
  const model = async () => ({rows:[{id:2, alternatives:['выдумка']},{id:2},{id:87}]});
  const questions = await groundedQuestions(facts, model);
  assert.equal(new Set(questions.map(q => q.evidence)).size, 5);
  assert.equal(questions[0].evidence, facts[2].sentence);
  for (const q of questions) {
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert.ok(!q.options.includes('выдумка'));
    assert.equal(q.text.replace('Заполните пропуск: ', '').replace('[…]', q.options[q.correct]), q.evidence);
  }
});

test('Слишком короткий текст не проходит порог генерации по источнику', () => {
  assert.deepEqual(extractFacts('Короткая заметка.'), []);
});
