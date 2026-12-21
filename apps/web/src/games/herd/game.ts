export type Group = { answer: string; ids: string[] };
export const TARGET = 8;

/** "The Dogs!" and "dog" are the same answer. */
export function normalize(answer: string): string {
  const words = answer.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean);
  if (words.length > 1 && ['a', 'an', 'the', 'my'].includes(words[0])) words.shift();
  return words.map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)).join(' ');
}

const biggestFirst = (groups: Group[]) => [...groups].sort((a, b) => b.ids.length - a.ids.length);

export function groupAnswers(answers: Record<string, string>): Group[] {
  const groups = new Map<string, Group>();
  for (const [id, answer] of Object.entries(answers)) {
    const key = normalize(answer) || answer;
    const group = groups.get(key) ?? { answer, ids: [] };
    group.ids.push(id);
    groups.set(key, group);
  }
  return biggestFirst([...groups.values()]);
}

export function combine(groups: Group[], a: number, b: number): Group[] {
  const joined = { answer: groups[a].answer, ids: [...groups[a].ids, ...groups[b].ids] };
  return biggestFirst([...groups.filter((_, i) => i !== a && i !== b), joined]);
}

/** The herd is the single biggest group, two people or more. A tie for biggest means no herd. */
export function herdOf(groups: Group[]): string[] {
  const [first, second] = biggestFirst(groups);
  return !first || first.ids.length < 2 || second?.ids.length === first.ids.length ? [] : first.ids;
}

/** The pink cow moves only when exactly one person gave an answer nobody else did. */
export function oddOneOut(groups: Group[]): string | null {
  const alone = groups.filter((g) => g.ids.length === 1);
  return alone.length === 1 && groups.length > 1 ? alone[0].ids[0] : null;
}

/** First to the target without the pink cow. Tied leaders play on until one is ahead. */
export function winnerOf(scores: Record<string, number>, pinkId: string | undefined): string | null {
  const able = Object.entries(scores).filter(([id, n]) => n >= TARGET && id !== pinkId).sort((a, b) => b[1] - a[1]);
  return able.length && able[0][1] !== able[1]?.[1] ? able[0][0] : null;
}

export const QUESTIONS = [
  'Name a pizza topping', 'Name a breakfast food', 'What is the best ice cream flavor?', 'Name a fruit that is red', 'Name a vegetable kids hate', 'What do you put on fries?',
  'Name something you find in every fridge', 'Name a dessert', 'Name a snack for a road trip', 'What is the best drink on a hot day?', 'Name a food you eat with your hands', 'Name a sandwich filling',
  'Name something people always lose', 'What is the first thing you do in the morning?', 'Name something in your pocket right now', 'Name a chore everyone puts off', 'Name something you do before bed', 'Name something you forget to pack',
  'Name an animal at the zoo', 'Name a farm animal', 'What animal would make the worst pet?', 'Name something that flies', 'Name an animal with stripes', 'Name the scariest animal',
  'Name a superhero', 'Name a Disney movie', 'Name a cartoon character', 'Name a board game', 'Name a famous athlete', 'Name a movie everyone has seen',
  'Name a city people dream of visiting', 'Name a country in Europe', 'Name a US state', 'Name a famous landmark', 'Name something you see at the beach', 'Name something at an airport',
  'Name a sport played with a ball', 'Name a winter sport', 'Name a musical instrument', 'Name something at a birthday party', 'Name a dance move', 'Name a holiday',
  'Name a color for a car', 'What is the best day of the week?', 'What is the best month of the year?', 'Pick a number from 1 to 10', 'Name a school subject', 'Name something in a classroom',
  'Name a job kids want', 'Name something firefighters use', 'Name something in a toolbox', 'Name something with wheels', 'Name something round', 'Name something sticky',
  'Name something that smells bad', 'Name something loud', 'Name something you can never have too many of', 'Name something people collect', 'What superpower would you pick?', 'Name an app you opened today',
  'Name something you would save in a fire, after people and pets', 'Name something people are scared of', 'Name an excuse for being late', 'Name something you do when bored',
];
