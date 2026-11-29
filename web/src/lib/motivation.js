// Short lines shown beside the clock. A new one appears after every check-in. These are
// written for this app; they quote nobody.
export const LINES = [
  'Showing up is the first step. You have taken it.',
  'Small steps every day add up to big things.',
  'Be curious today. Ask one more question.',
  'Your effort counts, even when it is quiet.',
  'Start with one good thing, then do the next.',
  'Kindness is a skill. Practise it today.',
  'Mistakes show that you are trying something.',
  'Today is a good day to get a little better.',
  'Help someone and the day gets lighter.',
  'Focus on what you can do right now.',
  'Slow progress is still progress.',
  'A calm start makes a stronger finish.',
  'Learn something today that you can share.',
  'Your best today is enough to begin with.',
  'Good work starts with being here.',
  'Be the reason someone smiles today.',
  'Try first. Confidence follows.',
  'Every day is a fresh chance to improve.',
  'Listen well. It is how good ideas start.',
  'Finish what matters, one piece at a time.',
  'Bring your energy. It spreads to others.',
  'Patience today builds skill for tomorrow.',
  'You are part of what makes this place good.',
  'Dream big, then do the small thing first.',
]

// nextLine picks any line but the one just shown. previous is -1 for the first.
export function nextLine(previous, random = Math.random) {
  if (previous < 0) return Math.floor(random() * LINES.length)
  const step = 1 + Math.floor(random() * (LINES.length - 1))
  return (previous + step) % LINES.length
}
