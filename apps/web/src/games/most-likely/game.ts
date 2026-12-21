export type Tally = { id: string; votes: number };

/** Everyone who got a vote, most first. Votes for someone who has left don't count. */
export function tally(votes: Record<string, string>, present: string[]): Tally[] {
  const counts = new Map<string, number>();
  for (const id of Object.values(votes)) if (present.includes(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].map(([id, n]) => ({ id, votes: n })).sort((a, b) => b.votes - a.votes);
}

/** Ties share the crown. */
export const crowned = (result: Tally[]) => result.filter((t) => t.votes === result[0]?.votes).map((t) => t.id);

export const PROMPTS = [
  'become famous', 'win a game show', 'get lost with a map in their hand', 'survive a zombie apocalypse', 'forget their own birthday', 'talk their way out of a ticket',
  'show up an hour late', 'show up an hour early', 'reply to a text three weeks later', 'have 10,000 unread emails', 'cry at a commercial', 'laugh at the wrong moment',
  'start a dance circle', 'fall asleep at the party', 'be the last to leave', 'eat the last slice without asking', 'order for the whole table', 'burn a bowl of cereal',
  'run for president', 'write a bestselling book', 'invent something useful', 'start a business that takes off', 'retire at 40', 'move to another country',
  'adopt five dogs', 'befriend a wild animal', 'scream at a tiny spider', 'win a staring contest', 'win an arm wrestling match', 'run a marathon with no training',
  'lock themselves out', 'lose their phone while holding it', 'trip on a flat floor', 'wave back at someone who was not waving at them', 'walk into a glass door', 'call the teacher "Mom"',
  'give the best advice', 'plan the perfect trip', 'remember everyone\'s birthday', 'help you move house', 'drive through the night for a friend', 'keep a secret forever',
  'spill a secret in five minutes', 'have a hidden talent', 'know every word of the song', 'sing in the shower at full volume', 'start singing in public', 'make friends in an elevator',
  'argue with a GPS', 'read the entire manual', 'fix it with duct tape', 'google their own name', 'practice an argument in the mirror', 'win the argument two days later',
  'pack for a weekend like it is a month', 'pack ten minutes before leaving', 'miss the flight', 'get upgraded to first class', 'climb a mountain', 'go to space',
];
