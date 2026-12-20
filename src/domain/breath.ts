export const BREATH_EXERCISES = {
  relax: {
    title: '自然呼吸', goal: '放松肩颈，感受呼吸',
    cue: '轻轻呼气', out: '嘴唇微张，让气流自然流出。',
    check: '肩膀有没有跟着抬起？下次可以少吸一点，让肩颈放松。',
  },
  hiss: {
    title: '均匀送气', goal: '练习平稳、连续的气流',
    cue: '轻声嘘——', out: '像提醒别人小声一点，轻轻发「嘘」声。',
    check: '听听「嘘」声的开头和结尾。下次试着让它们一样轻。',
  },
  hum: {
    title: '轻声哼鸣', goal: '把气流轻轻带进声音',
    cue: '轻哼嗯——', out: '双唇轻合，用舒服的音高哼「嗯」，不用追求响亮。',
    check: '哼完后喉咙还轻松吗？如果紧张，先休息，再试自然呼吸。',
  },
};
export type BreathExercise = keyof typeof BREATH_EXERCISES;
export const BREATH_PACES = [
  { inhale: 2, exhale: 3 },
  { inhale: 3, exhale: 4 },
  { inhale: 3, exhale: 6 },
];
export type BreathPhase = 'ready' | 'inhale' | 'exhale' | 'rest';
export interface BreathStep {
  phase: BreathPhase;
  round: number;
  seconds: number;
}

export function breathSteps(pace: typeof BREATH_PACES[number], rounds: number): BreathStep[] {
  const steps: BreathStep[] = [{ phase: 'ready', round: 1, seconds: 3 }];
  for (let round = 1; round <= rounds; round++) {
    steps.push(
      { phase: 'inhale', round, seconds: pace.inhale },
      { phase: 'exhale', round, seconds: pace.exhale },
    );
    if (round < rounds) steps.push({ phase: 'rest', round, seconds: 6 });
  }
  return steps;
}
