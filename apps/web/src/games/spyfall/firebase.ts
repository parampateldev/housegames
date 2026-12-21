import {
  createRoom, joinRoom, watchRoom, removePlayer, leaveRoom, commit, saveSettings, getAllSecretsOnce,
  watchMySecret, watchAllSecrets, type BaseRoom,
} from '@fb/index';
import { spyGuessCorrect, type Player, type Settings, type DealResult, type Result } from './game';

const NS = 'spyfall';

export type SpyfallRoom = BaseRoom<Settings, Player> & { votes?: Record<string, string> };

// The location is NEVER a public room field while a round is live, that would
// leak it straight to the spies. It sits inside each non-spy's own secret, and
// the host publishes it in settings.result once the round is over.
export type MySecret = { isSpy: true; partners?: string[] } | { isSpy: false; role: string; location: string };

export async function createSpyfallRoom(code: string, hostId: string, hostPlayer: Player, settings: Settings) {
  await createRoom(NS, code, hostId, hostPlayer, settings);
}
export async function joinSpyfallRoom(code: string, player: Player) {
  await joinRoom(NS, code, player);
}
export function watchSpyfallRoom(code: string, cb: (r: SpyfallRoom | null) => void, onError?: (m: string) => void) {
  return watchRoom<SpyfallRoom>(NS, code, cb, onError);
}
export function watchMySecretRole(code: string, uid: string, cb: (s: MySecret | null) => void) {
  return watchMySecret<MySecret>(NS, code, uid, cb);
}
/** Host-only: cards of players without a phone. */
export function watchLocalCards(code: string, uids: string[], cb: (s: Record<string, MySecret>) => void) {
  return watchAllSecrets<MySecret>(NS, code, uids, cb);
}
export async function saveSpyfallSettings(code: string, hostId: string, settings: Settings) {
  await saveSettings<Settings>(NS, code, hostId, settings);
}

/** Host-only: deals everyone's card and starts the clock, in one write. */
export async function dealAndStart(code: string, room: SpyfallRoom, deal: DealResult) {
  const { timerSeconds, spies } = room.settings;
  const patch: Record<string, unknown> = {
    [`rooms/${code}/votes`]: null,
    [`rooms/${code}/settings`]: { timerSeconds, spies: spies ?? null, discussionEndsAt: Date.now() + timerSeconds * 1000 },
    [`rooms/${code}/phase`]: 'discussion',
  };
  for (const uid of Object.keys(room.players)) {
    const partners = deal.spyIds.filter((id) => id !== uid).map((id) => room.players[id].name);
    patch[`secrets/${code}/${uid}`] = deal.spyIds.includes(uid)
      ? { isSpy: true, partners }
      : { isSpy: false, role: deal.roles[uid], location: deal.location };
  }
  await commit(NS, patch);
}

/** A vote is a player's id; a spy naming the place sends `loc:<place>` instead. */
export async function castVote(code: string, uid: string, value: string) {
  await commit(NS, { [`rooms/${code}/votes/${uid}`]: value });
}

async function readRound(code: string, room: SpyfallRoom) {
  const secrets = await getAllSecretsOnce<MySecret>(NS, code, Object.keys(room.players));
  const spies = Object.keys(secrets).filter((uid) => secrets[uid].isSpy);
  const crew = Object.values(secrets).find((s) => !s.isSpy) as { location: string } | undefined;
  return { spies, location: crew?.location ?? '' };
}

async function finish(code: string, room: SpyfallRoom, result: Result) {
  await commit(NS, {
    [`rooms/${code}/votes`]: null,
    [`rooms/${code}/settings/result`]: JSON.parse(JSON.stringify(result)),
    [`rooms/${code}/phase`]: 'results',
  });
}

/** Host-only: the group accused someone. A caught spy still gets one guess at the place. */
export async function accuse(code: string, room: SpyfallRoom, accusedId: string) {
  const { spies, location } = await readRound(code, room);
  if (spies.includes(accusedId)) {
    await commit(NS, { [`rooms/${code}/votes`]: null, [`rooms/${code}/settings/accusedId`]: accusedId, [`rooms/${code}/phase`]: 'spyGuess' });
    return;
  }
  await finish(code, room, { winner: 'spies', location, spies: spies.map((id) => room.players[id].name), accused: room.players[accusedId]?.name });
}

/** Host-only: a spy named a place. Right wins it for the spies, wrong or passing loses it. */
export async function resolveSpyGuess(code: string, room: SpyfallRoom, guess: string) {
  const { spies, location } = await readRound(code, room);
  await finish(code, room, {
    winner: spyGuessCorrect(guess, location) ? 'spies' : 'group', location, spies: spies.map((id) => room.players[id].name), guess: guess || undefined,
  });
}

export async function markTie(code: string) {
  await commit(NS, { [`rooms/${code}/votes`]: null, [`rooms/${code}/settings/tied`]: true });
}

export async function leaveSpyfallRoom(code: string, uid: string) {
  await leaveRoom(NS, code, uid, [`${NS}/secrets/${code}/${uid}`]);
}
export async function kickSpyfallPlayer(code: string, hostId: string, targetUid: string) {
  await removePlayer(NS, code, hostId, targetUid);
}
