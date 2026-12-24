import { useEffect, useRef, useState } from 'react';
import { serverTimestamp } from 'firebase/database';
import { Button, VoteGrid } from '@ui/index';
import './most-likely.css';
import { RoomGame, type Board as BoardData, type GameSpec, type Table } from '../../lib/RoomGame';
import { crowned, PROMPTS, tally, wrapped, yourWrapped, type Round, type Tally } from './game';

type Player = { id: string; name: string; score?: number; votedAt?: number };
type Settings = { q?: number; text?: string; used?: number[]; result?: Tally[]; startedAt?: number };
/** Revealed questions, kept for Wrapped. Lives outside settings, which each question replaces. */
type Stats = { history?: Record<string, Round> };
const roundsOf = (room: object) => Object.values((room as { state?: Stats }).state?.history ?? {});
type T = Table<Settings, Player>;

function nextPrompt({ settings: s, write, players }: Pick<T, 'settings' | 'write' | 'players'>, fresh = false) {
  // An older host may have left indices past the end of this list; ignore them.
  const kept = (s.used ?? []).filter((i) => i < PROMPTS.length);
  const used = kept.length < PROMPTS.length ? kept : [];
  const pool = PROMPTS.map((_, i) => i).filter((i) => !used.includes(i));
  const q = pool[Math.floor(Math.random() * pool.length)];
  return write({
    settings: { q, text: PROMPTS[q], used: [...used, q], startedAt: serverTimestamp() },
    votes: null,
    phase: 'vote',
    // A new game starts a new Wrapped.
    ...(fresh && { 'state/history': null, ...Object.fromEntries(players.map((p) => [`players/${p.id}/score`, 0])) }),
  });
}

const spec: GameSpec<Settings, Player> = {
  ns: 'mostLikely',
  slug: 'most-likely',
  title: 'Most Likely To',
  eyebrow: 'Point fingers, politely',
  lead: 'Everyone votes for the person it fits best. Most votes takes the crown.',
  minPlayers: 4,
  settings: {},
  seat: () => ({ score: 0 }),
  start: (table) => nextPrompt(table, true),
  Recap: ({ table }) => <Wrapped room={table.room} players={table.players} uid={table.uid} />,
  rules: (
    <>
      <li><b>Read the prompt.</b> Who in the room is most likely to do it?</li>
      <li><b>Vote in secret</b> for one person. Voting for yourself is allowed.</li>
      <li><b>Reveal.</b> Whoever got the most votes takes a crown. Ties all get one.</li>
      <li><b>Keep going</b> for as long as you like. The host can skip any prompt.</li>
    </>
  ),
  // Keyed, so each question starts with empty inputs from its first frame.
  Play: ({ table }) => <Play key={table.settings.q} table={table} />,
  Board: ({ board }) => <Board board={board} />,
};

const promptOf = (s: Settings) => s.text ?? PROMPTS[s.q ?? 0] ?? '';

/** Crown counts, most first, for anyone who has one. */
const standings = (players: Player[]) => players.filter((p) => p.score).sort((a, b) => b.score! - a.score!);

function Board({ board }: { board: BoardData<Settings, Player> }) {
  const { room, settings: s, players } = board;
  const votes = room.votes ?? {};
  if (room.phase === 'lobby') {
    return (
      <>
        <Wrapped room={room} players={players} big />
        <div className="hg-eyebrow">Most Likely To</div>
        <h1>{players.length} in the room</h1>
        <ul className="rg-chips">{players.map((p) => <li key={p.id} className="on">{p.name}</li>)}</ul>
      </>
    );
  }
  if (room.phase === 'vote') {
    const cast = players.filter((p) => votes[p.id]).length;
    return (
      <>
        <div className="hg-eyebrow">Most likely to</div>
        <h1>{promptOf(s)}</h1>
        <div className="rg-bar"><span>{cast}/{players.length} voted</span></div>
        <ul className="rg-chips">{players.map((p) => <li key={p.id} className={votes[p.id] ? 'on' : ''}>{p.name}</li>)}</ul>
        <Crowns players={players} />
      </>
    );
  }
  const result = s.result ?? [];
  return (
    <>
      <div className="hg-eyebrow">Most likely to</div>
      <h2 className="rg-board-q">{promptOf(s)}</h2>
      <div className="rg-big">{crowned(result).map((id) => room.players[id]?.name ?? '?').join(' and ') || 'No votes'}</div>
      <Results result={result} room={room} />
      <Crowns players={players} />
    </>
  );
}

/**
 * Each person who got votes, with who voted for them. Votes stay in the room
 * until the next question, so this works on any screen after the reveal.
 */
function Results({ result, room }: { result: Tally[]; room: T['room'] }) {
  const votes = room.votes ?? {};
  const votersFor = (id: string) => Object.entries(votes)
    .filter(([, pick]) => pick === id)
    .map(([voter]) => room.players[voter]?.name)
    .filter((n): n is string => Boolean(n))
    .sort((a, b) => a.localeCompare(b));
  return (
    <ul className="rg-list rg-results">
      {result.map((t) => (
        <li key={t.id}>
          <div className="rg-results-head">
            <span>{room.players[t.id]?.name ?? '?'}</span>
            <b>{t.votes}</b>
          </div>
          <div className="rg-meter" style={{ width: `${(t.votes / result[0].votes) * 100}%` }} />
          <ul className="rg-voters">{votersFor(t.id).map((n) => <li key={n}>{n}</li>)}</ul>
        </li>
      ))}
    </ul>
  );
}

function Crowns({ players }: { players: Player[] }) {
  const top = standings(players);
  if (!top.length) return null;
  return (
    <>
      <h3 style={{ marginTop: 28 }}>Crowns</h3>
      <ul className="rg-list">{top.map((p) => <li key={p.id}><span>{p.name}</span><b>{p.score}</b></li>)}</ul>
    </>
  );
}

function Play({ table }: { table: T }) {
  const { uid, room, settings: s, players, isHost, write, run } = table;
  const votes = room.votes ?? {};
  // The text travels with the room, so a player on an older or newer copy of
  // the list still sees the question the host picked.
  const prompt = promptOf(s);
  const cast = players.filter((p) => votes[p.id]).length;
  const [voter, setVoter] = useState(uid);
  // One tap moves on once: a double tap would pick two questions and lose track of the first.
  const [moving, setMoving] = useState(false);
  const move = () => { setMoving(true); run(nextPrompt(table).catch((e) => { setMoving(false); throw e; })); };
  const locals = isHost ? players.filter((p) => p.id.startsWith('local-')) : [];

  // Once everyone is in, the host's screen reveals by itself after a short
  // beat (so a last-second change of mind still counts). Once per question.
  const revealed = useRef(false);
  const everyone = room.phase === 'vote' && players.length > 0 && cast === players.length;
  useEffect(() => {
    if (!isHost || !everyone || revealed.current) return;
    const t = setTimeout(() => { revealed.current = true; run(reveal()); }, 1500);
    return () => clearTimeout(t);
  }, [isHost, everyone, votes]);

  async function reveal() {
    revealed.current = true;
    const here = players.map((p) => p.id);
    const result = tally(votes, here);
    // What Wrapped needs: who picked whom, and how long each took (both clocks
    // are the server's). A phone on an older version sends no time; it is skipped.
    const counted = Object.fromEntries(Object.entries(votes).filter(([voter, pick]) => here.includes(voter) && here.includes(pick)));
    const ms = Object.fromEntries(Object.keys(counted).flatMap((voter) => {
      const at = room.players[voter]?.votedAt;
      return typeof at === 'number' && typeof s.startedAt === 'number' && at >= s.startedAt ? [[voter, at - s.startedAt]] : [];
    }));
    const round: Round = { text: prompt, votes: counted, ms, winners: crowned(result) };
    await write({
      [`state/history/r${Date.now().toString(36)}`]: round,
      'settings/result': result,
      ...Object.fromEntries(crowned(result).map((id) => [`players/${id}/score`, (room.players[id].score ?? 0) + 1])),
      phase: 'result',
    });
  }

  if (room.phase === 'vote') {
    return (
      <>
        <div className="hg-eyebrow">Most likely to</div>
        <h2>{prompt}</h2>
        {locals.length > 0 && (
          <select aria-label="Voting for" value={voter} onChange={(e) => setVoter(e.target.value)} style={{ marginBottom: 14 }}>
            {[room.players[uid], ...locals].map((p) => <option key={p.id} value={p.id}>{p.name}'s vote{votes[p.id] ? ' (in)' : ''}</option>)}
          </select>
        )}
        <VoteGrid players={players} selectedId={votes[voter]} onVote={(id) => run(write({ [`votes/${voter}`]: id, [`players/${voter}/votedAt`]: serverTimestamp() }))} />
        <div className="rg-bar"><span>{cast}/{players.length} voted</span></div>
        {isHost && <Button wide ghost={cast < players.length} disabled={!cast} onClick={() => run(reveal())}>Reveal</Button>}
        {isHost && <Button wide ghost disabled={moving} onClick={move}>Skip this one</Button>}
      </>
    );
  }

  const result = s.result ?? [];
  const winners = crowned(result);
  return (
    <>
      <div className="hg-eyebrow">Most likely to</div>
      <h2>{prompt}</h2>
      <div className="rg-big">{winners.map((id) => room.players[id]?.name ?? '?').join(' and ')}</div>
      <Results result={result} room={room} />
      <details>
        <summary>Crowns</summary>
        <ul className="rg-list">{standings(players).map((p) => <li key={p.id}><span>{p.name}</span><b>{p.score}</b></li>)}</ul>
      </details>
      {isHost && <Button wide disabled={moving} onClick={move}>Next</Button>}
    </>
  );
}

export default function MostLikely() {
  return <RoomGame spec={spec} />;
}

const nameOf = (room: { players: Record<string, Player> }, id: string) => room.players[id]?.name ?? 'Someone who left';

/** The end-of-game recap: group awards, then (on a phone) your own numbers. */
export function Wrapped({ room, players, uid, big = false }: { room: T['room']; players: Player[]; uid?: string; big?: boolean }) {
  const rounds = roundsOf(room);
  if (!rounds.length) {
    // No recorded rounds (say the host's phone was on an older version), but
    // crowns are always kept, so the game still gets its final standings.
    const top = standings(players);
    if (!top.length) return null;
    return (
      <div className={'ml-wrapped' + (big ? ' big' : '')}>
        <div className="hg-eyebrow">Final crowns</div>
        <h2>{(() => {
          const first = top.filter((p) => p.score === top[0].score).map((p) => p.name);
          return first.length > 1 ? `${first.join(' and ')} tie with ${top[0].score}` : `${first[0]} wins with ${top[0].score}`;
        })()}</h2>
        <ul className="ml-awards">
          {top.map((p, i) => <li key={p.id}><small>{i + 1}</small><b>{p.name}</b><span>{p.score} {p.score === 1 ? 'crown' : 'crowns'}</span></li>)}
        </ul>
      </div>
    );
  }
  const awards = wrapped(rounds, players.map((p) => p.id));
  const you = uid && room.players[uid] ? yourWrapped(rounds, uid) : null;
  return (
    <div className={'ml-wrapped' + (big ? ' big' : '')}>
      <div className="hg-eyebrow">Most Likely To Wrapped</div>
      <h2>{rounds.length} {rounds.length === 1 ? 'question' : 'questions'}, {players.length} players</h2>
      <ul className="ml-awards">
        {awards.map((a) => (
          <li key={a.title}>
            <small>{a.title}</small>
            {a.who.length > 0 && <b>{a.title === 'Biggest fan' ? `${nameOf(room, a.who[0])} for ${nameOf(room, a.who[1])}` : a.who.map((id) => nameOf(room, id)).join(a.title === 'Mutual fan club' ? ' and ' : ', ')}</b>}
            <span>{a.detail}</span>
          </li>
        ))}
      </ul>
      {you && (
        <>
          <h3>Your Wrapped</h3>
          <ul className="ml-awards">
            <li><small>Crowns</small><b>{you.crowns}</b><span>{you.votesFor} votes for you in all</span></li>
            {you.best && <li><small>Your question</small><b>{you.best.text}</b><span>{you.best.votes} {you.best.votes === 1 ? 'vote' : 'votes'} for you</span></li>}
            {you.avgMs !== undefined && <li><small>Your speed</small><b>{(you.avgMs / 1000).toFixed(1)}s</b><span>on average to vote</span></li>}
            {you.favorite && <li><small>You kept picking</small><b>{nameOf(room, you.favorite.id)}</b><span>{you.favorite.times} times</span></li>}
            {you.fan && <li><small>Your biggest fan</small><b>{nameOf(room, you.fan.id)}</b><span>picked you {you.fan.times} times</span></li>}
            <li><small>Votes for yourself</small><b>{you.selfVotes}</b><span>{you.selfVotes ? 'no shame' : 'very humble'}</span></li>
          </ul>
        </>
      )}
    </div>
  );
}
