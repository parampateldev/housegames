import { shuffle } from '../fishbowl/game';

export const SIZE = 4;
/** Square number to the person who signed it. */
export type Marks = Record<string, string>;

const range = Array.from({ length: SIZE }, (_, i) => i);
const LINES: number[][] = [
  ...range.map((r) => range.map((c) => r * SIZE + c)),
  ...range.map((c) => range.map((r) => r * SIZE + c)),
  range.map((i) => i * SIZE + i),
  range.map((i) => i * SIZE + SIZE - 1 - i),
];

export const hasLine = (marks: Marks) => LINES.some((line) => line.every((i) => marks[i]));

export const newCard = (rng: () => number = Math.random) => shuffle(FIND.map((_, i) => i), rng).slice(0, SIZE * SIZE);

export const FIND = [
  'Has a twin', 'Speaks 3+ languages', 'Plays an instrument', 'Has broken a bone', 'Is left-handed', 'Has met someone famous', 'Has run a race', 'Was born in another state',
  'Was born in another country', 'Has 3+ siblings', 'Is an only child', 'Has a pet with a human name', 'Has been on TV', 'Can juggle', 'Can whistle with fingers', 'Has never seen Star Wars',
  'Hates coffee', 'Has 2+ coffees a day', 'Bakes bread', 'Has gone camping this year', 'Has seen the northern lights', 'Has been to 5+ countries', 'Has a birthday this month', 'Shares your birth month',
  'Shares your first initial', 'Has the same shoe size', 'Woke up before 6 today', 'Slept past 10 this week', 'Has read a book this month', 'Has moved in the past year', 'Can do a cartwheel', 'Can touch their toes',
  'Has a garden', 'Drives a manual', 'Has been on a boat this year', 'Collects something', 'Is wearing odd socks', 'Is wearing blue', 'Has under 20% battery', 'Has 0 unread emails',
  'Has a hidden talent', 'Has won a trophy', 'Loves pineapple pizza', 'Puts milk in first', 'Is scared of heights', 'Has been skydiving', 'Knows sign language', 'Can name 10 Pokemon',
];
