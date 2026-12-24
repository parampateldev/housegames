export type Tally = { id: string; votes: number };

/** Everyone who got a vote, most first. Votes for someone who has left don't count. */
export function tally(votes: Record<string, string>, present: string[]): Tally[] {
  const counts = new Map<string, number>();
  for (const id of Object.values(votes)) if (present.includes(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].map(([id, n]) => ({ id, votes: n })).sort((a, b) => b.votes - a.votes);
}

/** Ties share the crown. */
export const crowned = (result: Tally[]) => result.filter((t) => t.votes === result[0]?.votes).map((t) => t.id);

// Append only. Rooms store a question's index, so reordering or removing
// entries would change the question under a game that is already running.
export const PROMPTS = [
  'become famous',
  'win a game show',
  'get lost with a map in their hand',
  'survive a zombie apocalypse',
  'forget their own birthday',
  'talk their way out of a ticket',
  'show up an hour late',
  'show up an hour early',
  'reply to a text three weeks later',
  'have 10,000 unread emails',
  'cry at a commercial',
  'laugh at the wrong moment',
  'start a dance circle',
  'fall asleep at the party',
  'be the last to leave',
  'eat the last slice without asking',
  'order for the whole table',
  'burn a bowl of cereal',
  'run for president',
  'write a bestselling book',
  'invent something useful',
  'start a business that takes off',
  'retire at 40',
  'move to another country',
  'adopt five dogs',
  'befriend a wild animal',
  'scream at a tiny spider',
  'win a staring contest',
  'win an arm wrestling match',
  'run a marathon with no training',
  'lock themselves out',
  'lose their phone while holding it',
  'trip on a flat floor',
  'wave back at someone who was not waving at them',
  'walk into a glass door',
  'call the teacher "Mom"',
  'give the best advice',
  'plan the perfect trip',
  "remember everyone's birthday",
  'help you move house',
  'drive through the night for a friend',
  'keep a secret forever',
  'spill a secret in five minutes',
  'have a hidden talent',
  'know every word of the song',
  'sing in the shower at full volume',
  'start singing in public',
  'make friends in an elevator',
  'argue with a GPS',
  'read the entire manual',
  'fix it with duct tape',
  'google their own name',
  'practice an argument in the mirror',
  'win the argument two days later',
  'pack for a weekend like it is a month',
  'pack ten minutes before leaving',
  'miss the flight',
  'get upgraded to first class',
  'climb a mountain',
  'go to space',
  'become a millionaire and still use coupons',
  'end up on the news for something ridiculous',
  'own a pet with a fancy human name',
  'host a cooking show that gets cancelled after one episode',
  'fill their house with plants and name every one',
  'become the boss and still ask the group chat for advice',
  'get famous for a video they did not mean to post',
  'become the grandparent who tells the same story every visit',
  'still be playing video games at 80',
  'open a restaurant with only one thing on the menu',
  'retire early and get bored in a week',
  'become the teacher the whole school loves',
  'invent a gadget that solves a problem nobody had',
  'move to a tiny town and become the mayor',
  'have the most organized garage on the street',
  'start a channel about something oddly specific',
  'win the lottery and lose the ticket',
  'accidentally become an influencer',
  'be the first one here to buy a house',
  'still have their childhood stuffed animal at 50',
  'set a world record for something strange',
  'freeze on the easiest question on a game show',
  'own a food truck',
  'be famous in another country and unknown here',
  'discover a new bug and name it after themselves',
  'live to 105 and still be the loudest one at the party',
  'build their own house from scratch',
  'become an astronaut and complain about the food',
  'star in a commercial for socks',
  'become the family photographer whether anyone asks or not',
  'adopt a goat',
  'have a theme song that plays when they walk in',
  'start a band that only plays at family parties',
  'become a judge on a talent show',
  'coach a kids soccer team and take it way too seriously',
  'visit every continent',
  'own a llama farm',
  'write a cookbook of recipes only they like',
  'laugh so hard no sound comes out',
  'fall asleep during a movie they picked',
  'say five more minutes and mean an hour',
  'eat dessert first',
  'turn a two minute story into twenty',
  'pretend to know a song and mumble the words',
  'take forty selfies to post one',
  'say they are not hungry and then eat your fries',
  'get the hiccups at the worst possible time',
  'hold the door for someone way too far away',
  'clap when the plane lands',
  'read the last page of a book first',
  'put ketchup on everything',
  'set twelve alarms and sleep through all of them',
  'start a sentence and forget the point',
  'cheat at a board game',
  'flip the board after losing a game',
  'do a victory dance after winning anything',
  'have the loudest sneeze',
  'take the longest shower',
  'get scared by their own reflection',
  'talk to animals like they are people',
  'give their car a name',
  'make a playlist for every mood',
  'know all the news before anyone else',
  'keep a secret snack stash',
  'eat cereal for dinner',
  'laugh at their own joke before finishing it',
  'wear socks with sandals proudly',
  'guess every gift before opening it',
  'be the first to try the weird food',
  'order the same thing every single time',
  'ask are we there yet the most',
  'call someone and forget why',
  'dance when they think nobody is watching',
  'get sunburned on a cloudy day',
  'accidentally end up in a parade',
  'get chased by a goose',
  'win a pie eating contest',
  'become best friends with a celebrity by accident',
  'get stuck at the top of a ride',
  'last the longest on a deserted island',
  'be the first one caught in a monster movie',
  'be the hero in a monster movie',
  'find buried treasure',
  'sneak into a movie premiere',
  'take one wrong turn and end up in another state',
  'get shushed in a library for laughing',
  'try to pet a squirrel',
  'keep their eyes open on the whole roller coaster',
  'talk their way backstage at a concert',
  'build the best blanket fort',
  'use the five second rule without shame',
  'accidentally start a food fight',
  'give the best hugs',
  'remember your order from last time',
  'cheer the loudest at your game',
  'bring snacks for everyone',
  'win over the grumpy neighbor',
  'plan a surprise party and actually keep it a surprise',
  'stay up late to help with homework',
  'share their last fry',
  'cheer someone up in under a minute',
  "be every grandparent's favorite",
  'have every little kid following them around',
  'notice when someone gets a haircut',
  'take over the music at every party',
  'change the rules halfway through a game',
  'be the most competitive at family game night',
  'show up matching someone by accident',
  'keep the group chat going at 3 a.m.',
  'cry laughing during this game',
  'win at poker',
  'become famous for the wrong reason',
  'end up living next door to their parents',
  'accidentally buy a house over the phone',
  'become a billionaire and still fly economy',
  'get a statue in their hometown',
  'be on a cereal box someday',
  'have 10 kids and know none of their birthdays',
  'become a professional napper',
  'write an autobiography before turning 30',
  'invent a new holiday and make everyone celebrate it',
  'be the first person here on the moon',
  'own more shoes than clothes',
  'become a morning person after 40',
  'turn the family business into a theme park',
  'be called the cool aunt or the cool uncle',
  'win an award they made up themselves',
  'get lost on their own street at 80',
  'reply "on my way" while still in bed',
  'talk to the TV during a game like the players can hear',
  'eat the snack they were saving for later, ten minutes later',
  'keep a lucky item that has never worked',
  'take a photo of their food before anyone can eat',
  'walk into a room and forget why, twice',
  'rehearse ordering food before calling',
  'say "one more episode" at 2 a.m.',
  'leave a voice note longer than a phone call',
  'fall asleep in the car within five minutes',
  'wave at a baby and get ignored',
  'have the most screenshots on their phone',
  'survive a week without their phone',
  'win a talent show with a talent nobody knew they had',
  'get stuck in a revolving door',
  'accidentally become a meme',
  'befriend the bus driver on the first day',
  'give a pet fish a full name with a middle name',
  'turn a five minute errand into an adventure',
  'get asked for directions in a city they have never been to',
  'get picked from the crowd at a magic show',
  'meet a celebrity and forget their own name',
  'laugh first if this room went silent',
  'be the worst at keeping a straight face',
  'lose at rock, paper, scissors to a kid',
  "know everyone's favorite food here",
  'be the first to cry at a wedding',
  'accidentally spoil the ending of a movie',
  'be the hardest person to buy a gift for',
  'have the funniest baby photo',
  'get the whole room dancing',
  'win this game',
  'still be friends with everyone here in 30 years',
];

/** One revealed question, as the host records it for Wrapped. */
export type Round = {
  text: string;
  /** voter -> who they picked */
  votes: Record<string, string>;
  /** voter -> how long they took to lock in their final pick, in ms */
  ms?: Record<string, number>;
  winners: string[];
};

export type Award = { title: string; who: string[]; detail: string };

export type You = {
  crowns: number;
  votesFor: number;
  best?: { text: string; votes: number };
  avgMs?: number;
  selfVotes: number;
  favorite?: { id: string; times: number };
  fan?: { id: string; times: number };
};

const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** Only real response times: a clock hiccup or a phone left idle for ages says nothing. */
const timed = (ms: number | undefined): ms is number => typeof ms === 'number' && ms >= 0 && ms < 10 * 60_000;

/** Everyone tied for the top of a count, if the top is at least `min`. */
function leaders(counts: Map<string, number>, min = 1, low = false): { ids: string[]; n: number } | null {
  const entries = [...counts].filter(([, n]) => (low ? true : n >= min));
  if (!entries.length) return null;
  const n = low ? Math.min(...entries.map(([, v]) => v)) : Math.max(...entries.map(([, v]) => v));
  return { ids: entries.filter(([, v]) => v === n).map(([id]) => id), n };
}

const bump = (m: Map<string, number>, k: string, by = 1) => m.set(k, (m.get(k) ?? 0) + by);

/** The group's awards for a finished game, best first. Awards with nothing to say are left out. */
export function wrapped(rounds: Round[], present: string[]): Award[] {
  const here = (id: string) => present.includes(id);
  const crowns = new Map<string, number>();
  const received = new Map<string, number>();
  const self = new Map<string, number>();
  const pairs = new Map<string, number>();
  const withWinner = new Map<string, number>();
  const cast = new Map<string, number>();
  const lone = new Map<string, number>();
  const picked = new Map<string, Set<string>>();
  const times = new Map<string, number[]>();
  const wonAny = new Set<string>();
  let fastest: { id: string; ms: number; text: string } | null = null;
  let unanimous: { text: string; ids: string[]; share: number; n: number; of: number } | null = null;

  for (const r of rounds) {
    const votes = Object.entries(r.votes ?? {});
    const per = new Map<string, number>();
    for (const [, pick] of votes) bump(per, pick);
    for (const id of r.winners ?? []) { bump(crowns, id); wonAny.add(id); }
    for (const [voter, pick] of votes) {
      bump(received, pick);
      bump(cast, voter);
      if (voter === pick) bump(self, voter);
      else bump(pairs, `${voter}>${pick}`);
      if (r.winners?.includes(pick)) bump(withWinner, voter);
      if (per.get(pick) === 1) bump(lone, voter);
      if (!picked.has(voter)) picked.set(voter, new Set());
      picked.get(voter)!.add(pick);
      const ms = r.ms?.[voter];
      if (timed(ms)) {
        if (!times.has(voter)) times.set(voter, []);
        times.get(voter)!.push(ms);
        if (here(voter) && (!fastest || ms < fastest.ms)) fastest = { id: voter, ms, text: r.text };
      }
    }
    const top = r.winners?.length === 1 ? per.get(r.winners[0]) ?? 0 : 0;
    if (votes.length >= 3 && top && (!unanimous || top / votes.length > unanimous.share)) {
      unanimous = { text: r.text, ids: r.winners, share: top / votes.length, n: top, of: votes.length };
    }
  }

  const only = (m: Map<string, number>) => new Map([...m].filter(([id]) => here(id)));
  const awards: Award[] = [];
  const add = (title: string, l: { ids: string[]; n: number } | null, detail: (n: number) => string) => {
    if (l && l.ids.length && l.ids.length <= 3) awards.push({ title, who: l.ids, detail: detail(l.n) });
  };

  add('Most crowned', leaders(only(crowns)), (n) => `won ${plural(n, 'crown')}`);
  add('Most pointed at', leaders(only(received)), (n) => `${plural(n, 'vote')} in all`);

  const avg = new Map([...times].filter(([id, t]) => here(id) && t.length >= 3).map(([id, t]) => [id, Math.round(t.reduce((a, b) => a + b, 0) / t.length)]));
  const quick = avg.size >= 2 ? leaders(avg, 0, true) : null;
  add('Quickest finger', quick, (n) => `voted in ${secs(n)} on average`);
  const slow = avg.size >= 2 ? leaders(avg) : null;
  if (slow && quick && slow.n !== quick.n) add('Took their sweet time', slow, (n) => `${secs(n)} on average`);
  if (fastest) awards.push({ title: 'Fastest single vote', who: [fastest.id], detail: `${secs(fastest.ms)} on "${fastest.text}"` });

  add('Their own biggest fan', leaders(only(self)), (n) => `voted for themselves ${plural(n, 'time')}`);

  const pair = leaders(new Map([...pairs].filter(([k]) => k.split('>').every(here))), 2);
  if (pair && pair.ids.length === 1) {
    const [a, b] = pair.ids[0].split('>');
    awards.push({ title: 'Biggest fan', who: [a, b], detail: `${plural(pair.n, 'vote')} from the first for the second` });
  }
  const mutual = new Map<string, number>();
  for (const [k, n] of pairs) {
    const [a, b] = k.split('>');
    if (a < b && here(a) && here(b)) { const back = pairs.get(`${b}>${a}`) ?? 0; if (back) mutual.set(k, Math.min(n, back)); }
  }
  const mm = leaders(mutual, 2);
  if (mm && mm.ids.length === 1) awards.push({ title: 'Mutual fan club', who: mm.ids[0].split('>'), detail: `picked each other ${plural(mm.n, 'time')} each` });

  const hive = new Map([...withWinner].filter(([id]) => here(id) && (cast.get(id) ?? 0) >= 3).map(([id, n]) => [id, Math.round((100 * n) / cast.get(id)!)]));
  add('Hive mind', leaders(hive, 1), (n) => `voted with the winner ${n}% of the time`);
  add('Lone wolf', leaders(only(lone), 2), (n) => `the only one to pick someone ${plural(n, 'time')}`);
  add('Spreads the love', leaders(new Map([...picked].filter(([id]) => here(id)).map(([id, s]) => [id, s.size])), 3), (n) => `voted for ${n} different people`);
  add('Always the bridesmaid', leaders(new Map([...only(received)].filter(([id]) => !wonAny.has(id))), 3), (n) => `${plural(n, 'vote')} and never a crown`);

  if (unanimous && unanimous.share >= 0.5) awards.push({ title: 'No debate', who: unanimous.ids.filter(here), detail: `${unanimous.n} of ${unanimous.of} said "${unanimous.text}"` });
  const ties = rounds.filter((r) => (r.winners?.length ?? 0) > 1).length;
  if (ties) awards.push({ title: 'Too close to call', who: [], detail: `${plural(ties, 'question')} ended in a tie` });
  return awards.filter((a) => a.who.length || a.title === 'Too close to call');
}

/** One player's own numbers for a finished game. */
export function yourWrapped(rounds: Round[], uid: string): You {
  const you: You = { crowns: 0, votesFor: 0, selfVotes: 0 };
  const mine: number[] = [];
  const gave = new Map<string, number>();
  const got = new Map<string, number>();
  for (const r of rounds) {
    const votes = Object.entries(r.votes ?? {});
    if (r.winners?.includes(uid)) you.crowns++;
    const forMe = votes.filter(([, pick]) => pick === uid).length;
    you.votesFor += forMe;
    if (forMe && (!you.best || forMe > you.best.votes)) you.best = { text: r.text, votes: forMe };
    const pick = r.votes?.[uid];
    if (pick === uid) you.selfVotes++;
    else if (pick) bump(gave, pick);
    for (const [voter, p] of votes) if (p === uid && voter !== uid) bump(got, voter);
    if (timed(r.ms?.[uid])) mine.push(r.ms![uid]);
  }
  if (mine.length) you.avgMs = Math.round(mine.reduce((a, b) => a + b, 0) / mine.length);
  const g = leaders(gave, 2);
  if (g?.ids.length === 1) you.favorite = { id: g.ids[0], times: g.n };
  const f = leaders(got, 2);
  if (f?.ids.length === 1) you.fan = { id: f.ids[0], times: f.n };
  return you;
}
