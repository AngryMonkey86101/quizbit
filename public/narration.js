export function isAdultVoice(voice) {
  return voice === 'kubik' || voice === 'denis-explicit';
}

const intros = [
  'Так, блядь, вопрос.',
  'Охуеть, что вспомнили.',
  'Поехали, блядь.',
  'Ну и нахуя я прогуливал школу?',
  'Ебать, вот это поворот.',
  'Вот это, блядь, задачка.',
];

export function spokenQuestion(text, voice) {
  if (!isAdultVoice(voice)) return text;
  let hash = 0;
  for (const char of text) hash = (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0;
  return intros[hash % intros.length] + ' ' + text;
}
