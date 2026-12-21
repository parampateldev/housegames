import {
  createRoom, joinRoom, watchRoom, updatePlayer, removePlayer, leaveRoom,
  setSecret, watchMySecret, commit, getAllSecretsOnce,
  db, type BaseRoom, type BasePlayer,
} from '@fb/index';
import { get, ref, set, onValue } from 'firebase/database';
import {
  assignSecretHitlerRoles, buildPolicyDeck, drawCards, tallySHVote, checkSHWinner, nextPresident, powerFor, partyOf,
  type Role, type Policy, type Power,
} from './game';

const NS = 'secretHitler';
// A fixed, non-uid key: the rules only grant read/write here via the
// hostOnly branch (no real auth.uid will ever equal the literal string
// "_deck"), so the deck stays host-authoritative across host migration too.
const DECK_KEY = '_deck';

export type SHPlayer = BasePlayer & { alive: boolean };
export type SHPhase = 'lobby' | 'nominate' | 'vote' | 'legislativePresident' | 'legislativeChancellor' | 'veto' | Power | 'gameOver';
export type SHSettings = {
  playerOrder: string[];
  presidentId: string;
  chancellorNomineeId: string | null;
  chancellorId: string | null;
  liberalPolicies: number;
  fascistPolicies: number;
  electionTracker: number;
  lastEnacted: Policy | null;
  winner: 'liberal' | 'fascist' | null;
  lastPresidentId?: string | null;
  lastChancellorId?: string | null;
  lastExecuted?: string | null;
  /** Who has been investigated. Public, as at the table: nobody may be investigated twice. */
  investigated?: string[];
  lastInvestigation?: { by: string; target: string } | null;
  /** Set by a special election: the presidency goes back to the left of this player afterwards. */
  returnTo?: string | null;
  /** The president said no to a veto this session, so the chancellor must enact. */
  vetoRefused?: boolean;
  /** Everyone's role by uid, published only once the game is over. */
  finalRoles?: Record<string, Role>;
};
export type SHRoom = BaseRoom<SHSettings, SHPlayer> & { phase: SHPhase };
export type SHRoleSecret = {
  role: Role;
  teammates?: string[];
  cards?: Policy[];
  /** What this player's investigations turned up, by uid. */
  seen?: Record<string, Policy>;
  /** The top three policies, while this player is peeking at them. */
  peek?: Policy[];
};
type Deck = { deck: Policy[]; drawIndex: number };

function requireDb() {
  if (!db) throw new Error('Firebase is not configured');
  return db;
}
async function getRoom(code: string): Promise<SHRoom | null> {
  const snap = await get(ref(requireDb(), `${NS}/rooms/${code}`));
  return snap.val() as SHRoom | null;
}
async function getDeck(code: string): Promise<Deck> {
  const snap = await get(ref(requireDb(), `${NS}/secrets/${code}/${DECK_KEY}`));
  return (snap.val() as Deck | null) ?? { deck: buildPolicyDeck(), drawIndex: 0 };
}

/** Settings, phase and any extra paths land together, so no screen ever shows a half-made move. */
async function advance(code: string, settings: SHSettings, phase: SHPhase, extra: Record<string, unknown> = {}) {
  await commit(NS, { [`rooms/${code}/settings`]: JSON.parse(JSON.stringify(settings)), [`rooms/${code}/phase`]: phase, ...extra });
}

export async function createSHRoom(code: string, hostId: string, hostName: string) {
  await createRoom<SHSettings, SHPlayer>(NS, code, hostId, { id: hostId, name: hostName, alive: true }, {
    playerOrder: [], presidentId: '', chancellorNomineeId: null, chancellorId: null,
    liberalPolicies: 0, fascistPolicies: 0, electionTracker: 0, lastEnacted: null, winner: null,
  });
}

export async function joinSHRoom(code: string, uid: string, name: string) {
  await joinRoom<SHPlayer>(NS, code, { id: uid, name, alive: true }, (room) => ({ alive: room.phase === 'lobby' }));
}

export function watchSHRoom(code: string, cb: (r: SHRoom | null) => void, onError?: (m: string) => void) {
  return watchRoom<SHRoom>(NS, code, cb, onError);
}

export function watchMyRole(code: string, uid: string, cb: (secret: SHRoleSecret | null) => void) {
  return watchMySecret<SHRoleSecret>(NS, code, uid, cb);
}
export function watchMyDraw(code: string, uid: string, cb: (secret: SHRoleSecret | null) => void) {
  return watchMySecret<SHRoleSecret>(NS, code, uid, cb);
}

/** Host-only: assigns roles, builds the deck, and starts the first round. */
export async function startGame(code: string, hostId: string) {
  const room = await getRoom(code);
  if (room?.hostId !== hostId) throw new Error('Only the host can start');
  const playerIds = Object.keys(room.players ?? {});
  if (playerIds.length < 5 || playerIds.length > 10) throw new Error('Secret Hitler needs 5-10 players');

  const { roles, teamSeenBy } = assignSecretHitlerRoles(playerIds);
  await Promise.all(playerIds.map((uid) => setSecret<SHRoleSecret>(NS, code, uid, {
    role: roles[uid],
    teammates: (teamSeenBy[uid] ?? []).map((id) => room.players[id]?.name).filter(Boolean) as string[],
  })));
  await setSecret(NS, code, DECK_KEY, { deck: buildPolicyDeck(), drawIndex: 0 });

  const order = [...playerIds].sort(() => Math.random() - 0.5);
  await advance(code, {
    playerOrder: order, presidentId: order[0], chancellorNomineeId: null, chancellorId: null,
    liberalPolicies: 0, fascistPolicies: 0, electionTracker: 0, lastEnacted: null, winner: null,
  }, 'nominate', { [`rooms/${code}/votes`]: null });
}

const aliveIds = (room: SHRoom) => Object.values(room.players).filter((p) => p.alive).map((p) => p.id);
const cardsPath = (code: string, uid: string) => `secrets/${code}/${uid}/cards`;

/** The next president, and the end of any special election. `gone` is someone just executed. */
function nextTerm(room: SHRoom, gone?: string): Pick<SHSettings, 'presidentId' | 'returnTo'> {
  const from = room.settings.returnTo ?? room.settings.presidentId;
  const eligible = aliveIds(room).filter((id) => id !== gone);
  return { presidentId: nextPresident(room.settings.playerOrder, from, eligible), returnTo: null };
}

async function readRoles(code: string, room: SHRoom): Promise<Record<string, Role>> {
  const secrets = await getAllSecretsOnce<SHRoleSecret>(NS, code, Object.keys(room.players));
  return Object.fromEntries(Object.entries(secrets).map(([uid, s]) => [uid, s.role]));
}

async function finish(code: string, room: SHRoom, changes: Partial<SHSettings> & { winner: 'liberal' | 'fascist' }) {
  await advance(code, { ...room.settings, ...changes, finalRoles: await readRoles(code, room) }, 'gameOver');
}

/** Three failed governments in a row: the top policy goes straight in, with no power, and term limits reset. */
async function chaos(code: string, room: SHRoom, extra: Record<string, unknown> = {}) {
  const { deck, drawIndex } = await getDeck(code);
  const { cards: [forced], nextDeck, nextDrawIndex } = drawCards(deck, drawIndex, 1);
  const liberalPolicies = room.settings.liberalPolicies + (forced === 'liberal' ? 1 : 0);
  const fascistPolicies = room.settings.fascistPolicies + (forced === 'fascist' ? 1 : 0);
  const deckPatch = { [`secrets/${code}/${DECK_KEY}`]: { deck: nextDeck, drawIndex: nextDrawIndex }, ...extra };
  const winner = checkSHWinner({ liberalPolicies, fascistPolicies, chancellorId: null, roles: {} });
  if (winner) {
    await commit(NS, deckPatch);
    await finish(code, room, { winner, liberalPolicies, fascistPolicies, lastEnacted: forced });
    return;
  }
  await advance(code, {
    ...room.settings, ...nextTerm(room), electionTracker: 0, liberalPolicies, fascistPolicies, lastEnacted: forced,
    chancellorNomineeId: null, chancellorId: null, lastPresidentId: null, lastChancellorId: null, vetoRefused: false,
  }, 'nominate', deckPatch);
}

/** A government that went nowhere: the tracker moves, and at three the top policy is enacted. */
async function failedGovernment(code: string, room: SHRoom, extra: Record<string, unknown> = {}) {
  const tracker = room.settings.electionTracker + 1;
  if (tracker >= 3) { await chaos(code, room, extra); return; }
  await advance(code, {
    ...room.settings, ...nextTerm(room), electionTracker: tracker, chancellorNomineeId: null, chancellorId: null, vetoRefused: false,
  }, 'nominate', extra);
}

/** Host-only: moves on when the acting president or chancellor has left the room. */
export async function skipGovernment(code: string) {
  const room = await getRoom(code);
  if (!room) return;
  await advance(code, { ...room.settings, ...nextTerm(room), chancellorNomineeId: null }, 'nominate', { [`rooms/${code}/votes`]: null });
}

export async function nominateChancellor(code: string, nomineeId: string) {
  const room = await getRoom(code);
  if (!room) return;
  await advance(code, { ...room.settings, chancellorNomineeId: nomineeId }, 'vote');
}

/**
 * One path for every choice: a vote, the president's nominee, a discard, a
 * power's target. One player writes one string to their own uid, the host
 * reacts to it.
 */
export async function submitChoice(code: string, uid: string, value: string) {
  await set(ref(requireDb(), `${NS}/rooms/${code}/votes/${uid}`), value);
}

export function watchVotes(code: string, cb: (votes: Record<string, string>) => void) {
  return onValue(ref(requireDb(), `${NS}/rooms/${code}/votes`), (snap) => cb((snap.val() as Record<string, string> | null) ?? {}));
}

/** Host-only: clears specific voters' entries (each has its own host-writable rule; there's no single rule for the whole `votes` node). */
export async function clearVotes(code: string, uids: string[]) {
  const patch: Record<string, null> = {};
  for (const uid of uids) patch[`rooms/${code}/votes/${uid}`] = null;
  await commit(NS, patch);
}

/** Host-only: tallies the vote (call once every alive player has voted) and advances the round. */
export async function resolveVote(code: string, votes: Record<string, 'ja' | 'nein'>) {
  const room = await getRoom(code);
  if (!room) return;
  if (!tallySHVote(votes).passed) { await failedGovernment(code, room); return; }

  // Electing Hitler chancellor once 3 fascist policies are down ends it on the spot, before any cards are drawn.
  const elected = room.settings.chancellorNomineeId!;
  const winner = checkSHWinner({ liberalPolicies: room.settings.liberalPolicies, fascistPolicies: room.settings.fascistPolicies, chancellorId: elected, roles: await readRoles(code, room) });
  if (winner) { await finish(code, room, { winner, chancellorId: elected }); return; }

  const { deck, drawIndex } = await getDeck(code);
  const { cards, nextDeck, nextDrawIndex } = drawCards(deck, drawIndex, 3);
  await advance(code, {
    ...room.settings, chancellorId: elected, electionTracker: 0, vetoRefused: false,
    lastPresidentId: room.settings.presidentId, lastChancellorId: elected,
  }, 'legislativePresident', {
    [`secrets/${code}/${DECK_KEY}`]: { deck: nextDeck, drawIndex: nextDrawIndex },
    [cardsPath(code, room.settings.presidentId)]: cards,
  });
}

/** President discards one of their 3 cards; the other 2 go to the chancellor. Host-brokered. */
export async function presidentDiscard(code: string, presidentId: string, discardIndex: number) {
  const room = await getRoom(code);
  if (!room) return;
  const drawSnap = await get(ref(requireDb(), `${NS}/secrets/${code}/${presidentId}/cards`));
  const cards = (drawSnap.val() as Policy[] | null) ?? [];
  const remaining = cards.filter((_, i) => i !== discardIndex);
  await advance(code, room.settings, 'legislativeChancellor', { [cardsPath(code, presidentId)]: null, [cardsPath(code, room.settings.chancellorId!)]: remaining });
}

/** Chancellor discards one of their 2 cards; the last is enacted, and may hand the president a power. Host-brokered. */
export async function chancellorDiscard(code: string, chancellorId: string, discardIndex: number) {
  const room = await getRoom(code);
  if (!room) return;
  const drawSnap = await get(ref(requireDb(), `${NS}/secrets/${code}/${chancellorId}/cards`));
  const cards = (drawSnap.val() as Policy[] | null) ?? [];
  const enacted = cards.filter((_, i) => i !== discardIndex)[0];
  const clear = { [cardsPath(code, chancellorId)]: null };

  const liberalPolicies = room.settings.liberalPolicies + (enacted === 'liberal' ? 1 : 0);
  const fascistPolicies = room.settings.fascistPolicies + (enacted === 'fascist' ? 1 : 0);
  const played = { liberalPolicies, fascistPolicies, lastEnacted: enacted, chancellorNomineeId: null, vetoRefused: false };
  const winner = checkSHWinner({ liberalPolicies, fascistPolicies, chancellorId: null, roles: {} });
  if (winner) { await commit(NS, clear); await finish(code, room, { ...played, winner }); return; }

  const power = enacted === 'fascist' ? powerFor(room.settings.playerOrder.length, fascistPolicies) : null;
  if (!power) { await advance(code, { ...room.settings, ...played, ...nextTerm(room) }, 'nominate', clear); return; }

  // The president keeps the presidency until they've used the power.
  const extra: Record<string, unknown> = { ...clear };
  if (power === 'peek') {
    const { deck, drawIndex } = await getDeck(code);
    // Drawing without moving the index: these really are the next three, reshuffle included.
    const { cards: top, nextDeck } = drawCards(deck, drawIndex, 3);
    extra[`secrets/${code}/${DECK_KEY}`] = { deck: nextDeck, drawIndex: nextDeck === deck ? drawIndex : 0 };
    extra[`secrets/${code}/${room.settings.presidentId}/peek`] = top;
  }
  await advance(code, { ...room.settings, ...played }, power, extra);
}

/** The chancellor asks to throw out both cards. Only once five fascist policies are down. */
export async function proposeVeto(code: string) {
  const room = await getRoom(code);
  if (room?.phase !== 'legislativeChancellor' || room.settings.vetoRefused) return;
  await advance(code, room.settings, 'veto');
}

/** The president's answer. Yes discards both cards and counts as a failed government. No sends it back to the chancellor. */
export async function answerVeto(code: string, agree: boolean) {
  const room = await getRoom(code);
  if (room?.phase !== 'veto') return;
  if (!agree) { await advance(code, { ...room.settings, vetoRefused: true }, 'legislativeChancellor'); return; }
  await failedGovernment(code, room, { [cardsPath(code, room.settings.chancellorId!)]: null });
}

/** The president learns one player's party, in secret. Nobody can be investigated twice. */
export async function investigate(code: string, targetId: string) {
  const room = await getRoom(code);
  if (!room?.players[targetId] || room.settings.investigated?.includes(targetId)) return;
  const roles = await readRoles(code, room);
  const president = room.settings.presidentId;
  await advance(code, {
    ...room.settings, ...nextTerm(room),
    investigated: [...(room.settings.investigated ?? []), targetId],
    lastInvestigation: { by: president, target: targetId },
  }, 'nominate', { [`secrets/${code}/${president}/seen/${targetId}`]: partyOf(roles[targetId]) });
}

/** The president has seen the top three. */
export async function endPeek(code: string) {
  const room = await getRoom(code);
  if (!room) return;
  await advance(code, { ...room.settings, ...nextTerm(room) }, 'nominate', { [`secrets/${code}/${room.settings.presidentId}/peek`]: null });
}

/** The president picks the next president. Afterwards it carries on from the left of whoever called it. */
export async function specialElection(code: string, targetId: string) {
  const room = await getRoom(code);
  if (!room?.players[targetId]?.alive || targetId === room.settings.presidentId) return;
  await advance(code, { ...room.settings, presidentId: targetId, returnTo: room.settings.presidentId }, 'nominate');
}

/** The president's bullet after the 4th and 5th fascist policies. Killing Hitler wins it for the liberals. */
export async function execute(code: string, targetId: string) {
  const room = await getRoom(code);
  if (!room?.players[targetId]) return;
  await updatePlayer<SHPlayer>(NS, code, targetId, { alive: false });
  const roles = await readRoles(code, room);
  if (roles[targetId] === 'hitler') { await finish(code, room, { winner: 'liberal', lastExecuted: targetId }); return; }
  await advance(code, { ...room.settings, ...nextTerm(room, targetId), lastExecuted: targetId }, 'nominate');
}

export async function leaveSHRoom(code: string, uid: string) {
  await leaveRoom(NS, code, uid, [`${NS}/secrets/${code}/${uid}`]);
}
export async function kickSHPlayer(code: string, hostId: string, targetUid: string) {
  await removePlayer(NS, code, hostId, targetUid);
}
