import { useEffect, useRef, useState } from 'react';
import { Button, VoteGrid } from '@ui/index';
import { RoomGame, type Board as BoardData, type GameSpec, type Table } from '../../lib/RoomGame';
import { crowned, PROMPTS, tally, type Tally } from './game';

type Player = { id: string; name: string; score?: number };
type Settings = { q?: number; text?: string; used?: number[]; result?: Tally[] };
type T = Table<Settings, Player>;

function nextPrompt({ settings: s, write, players }: Pick<T, 'settings' | 'write' | 'players'>, fresh = false) {
  // An older host may have left indices past the end of this list; ignore them.
  const kept = (s.used ?? []).filter((i) => i < PROMPTS.length);
  const used = kept.length < PROMPTS.length ? kept : [];
  const pool = PROMPTS.map((_, i) => i).filter((i) => !used.includes(i));
  const q = pool[Math.floor(Math.random() * pool.length)];
  return write({ settings: { q, text: PROMPTS[q], used: [...used, q] }, votes: null, phase: 'vote', ...(fresh && Object.fromEntries(players.map((p) => [`players/${p.id}/score`, 0]))) });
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
    const result = tally(votes, players.map((p) => p.id));
    await write({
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
        <VoteGrid players={players} selectedId={votes[voter]} onVote={(id) => run(write({ [`votes/${voter}`]: id }))} />
        <div className="rg-bar"><span>{cast}/{players.length} voted</span></div>
        {isHost && <Button wide ghost={cast < players.length} disabled={!cast} onClick={() => run(reveal())}>Reveal</Button>}
        {isHost && <Button wide ghost onClick={() => run(nextPrompt(table))}>Skip this one</Button>}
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
      {isHost && <Button wide onClick={() => run(nextPrompt(table))}>Next</Button>}
    </>
  );
}

export default function MostLikely() {
  return <RoomGame spec={spec} />;
}
