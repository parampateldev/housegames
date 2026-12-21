/** Everyone alive, in hunting order: each hunts the next, the last hunts the first. */
export type Ring = { order: string[]; missions: Record<string, string> };

export const targetOf = (ring: Ring, uid: string) => ring.order[(ring.order.indexOf(uid) + 1) % ring.order.length];

/** Takes someone out. Whoever was hunting them picks up their target and their mission. */
export function takeOut(ring: Ring, outId: string): { ring: Ring; hunterId: string } {
  const at = ring.order.indexOf(outId);
  const hunterId = ring.order[(at - 1 + ring.order.length) % ring.order.length];
  const { [outId]: inherited, ...missions } = ring.missions;
  return { ring: { order: ring.order.filter((id) => id !== outId), missions: { ...missions, [hunterId]: inherited } }, hunterId };
}

export const MISSIONS = [
  'Get them to say "banana"', 'Get them to say "exactly"', 'Get them to say "I promise"', 'Get them to say "no way"',
  'Get them to say your full name', 'Get them to say the name of a planet', 'Get them to say a number over 100', 'Get them to say "sorry"',
  'Get them to spell a word out loud', 'Get them to count to ten', 'Get them to sing one line of a song', 'Get them to whistle',
  'Get them to high five you with both hands', 'Get them to shake your hand', 'Get them to take a selfie with you', 'Get them to show you a photo of a pet',
  'Get them to tell you what time it is', 'Get them to hand you a drink', 'Get them to hand you a napkin', 'Get them to hold something for you',
  'Get them to do an accent', 'Get them to do an animal noise', 'Get them to do a dance move', 'Get them to flex a muscle',
  'Get them to tell you a joke', 'Get them to tell you about their first job', 'Get them to tell you their middle name', 'Get them to name three cereals',
  'Get them to look at the ceiling', 'Get them to close their eyes', 'Get them to stand on one foot', 'Get them to touch their nose',
  'Get them to swap seats with you', 'Get them to follow you to another room', 'Get them to tie or check a shoelace', 'Get them to take off their watch or a ring',
  'Get them to thumb wrestle you', 'Get them to play rock paper scissors', 'Get them to give you a compliment', 'Get them to ask you "why?"',
  'Get them to draw something', 'Get them to guess your age', 'Get them to read something out loud', 'Get them to say something in another language',
  'Get them to describe a movie plot', 'Get them to argue that pineapple belongs on pizza', 'Get them to clap', 'Get them to snap their fingers',
  'Get them to pretend to be on the phone', 'Get them to salute',
];
