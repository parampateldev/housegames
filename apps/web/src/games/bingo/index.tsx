import { useState } from 'react';
import { Button } from '@ui/index';
import { RoomGame, type GameSpec, type Table } from '../../lib/RoomGame';
import { FIND, hasLine, newCard, SIZE, type Marks } from './game';

type Player = { id: string; name: string; card?: number[]; marks?: Marks; bingoAt?: number };
type T = Table<Record<string, never>, Player>;

const spec: GameSpec<Record<string, never>, Player> = {
  ns: 'bingo',
  slug: 'bingo',
  title: 'Human Bingo',
  eyebrow: 'Find someone who...',
  lead: 'Every square is a person you have to go and find. A different person each time.',
  minPlayers: 8,
  settings: {},
  seat: (room) => (room && room.phase !== 'lobby' ? { card: newCard() } : {}),
  start: ({ players, write }) => write({
    phase: 'live',
    ...Object.fromEntries(players.flatMap((p) => [[`players/${p.id}/card`, newCard()], [`players/${p.id}/marks`, null], [`players/${p.id}/bingoAt`, null]])),
  }),
  rules: (
    <>
      <li><b>Everyone gets a different card.</b> Each square describes somebody.</li>
      <li><b>Go and find them.</b> Ask around until someone matches a square, tap it, and pick their name.</li>
      <li><b>One square per person.</b> Nobody can be on your card twice, and you can't use yourself.</li>
      <li><b>Four in a row is bingo,</b> across, down or diagonal. Keep going to fill the whole card.</li>
    </>
  ),
  Play,
};

function Play({ table }: { table: T }) {
  const { uid, room, players, isHost, write, run } = table;
  const [picking, setPicking] = useState<number | null>(null);
  const me = room.players[uid];
  // Firebase hands a list-like object back as an array with gaps.
  const marks: Marks = Object.fromEntries(Object.entries(me.marks ?? {}).filter(([, name]) => name));
  const count = (p: Player) => Object.values(p.marks ?? {}).filter(Boolean).length;
  const taken = Object.values(marks);
  const finishers = players.filter((p) => p.bingoAt).sort((a, b) => a.bingoAt! - b.bingoAt!);

  function mark(square: number, name: string | null) {
    setPicking(null);
    const next = { ...marks };
    if (name) next[square] = name; else delete next[square];
    run(write({
      [`players/${uid}/marks/${square}`]: name,
      ...(!me.bingoAt && hasLine(next) && { [`players/${uid}/bingoAt`]: Date.now() }),
    }));
  }

  return (
    <>
      {me.bingoAt && <div className="rg-big">Bingo!<small>{taken.length} of {SIZE * SIZE}</small></div>}
      <h2>Find someone who...</h2>
      <div className="rg-bingo">
        {(me.card ?? []).map((prompt, i) => (
          <button key={prompt} type="button" className={`${marks[i] ? 'on' : ''}${picking === i ? ' picking' : ''}`} onClick={() => setPicking(picking === i ? null : i)}>
            {FIND[prompt]}{marks[i] && <b>{marks[i]}</b>}
          </button>
        ))}
      </div>
      {picking !== null && (
        <div style={{ marginTop: 14 }}>
          <h3>{FIND[me.card![picking]]}</h3>
          <div className="hg-chip-row">
            {players.filter((p) => p.id !== uid && !taken.includes(p.name)).map((p) => <button key={p.id} type="button" className="hg-chip" onClick={() => mark(picking, p.name)}>{p.name}</button>)}
            {marks[picking] && <button type="button" className="hg-chip" onClick={() => mark(picking, null)}>Clear</button>}
          </div>
        </div>
      )}
      <h3>{finishers.length ? 'Bingo' : 'Closest'}</h3>
      <ul className="rg-list">
        {(finishers.length ? finishers : [...players].sort((a, b) => count(b) - count(a)).slice(0, 5)).map((p, i) => <li key={p.id}><span>{i + 1}. {p.name}</span><b>{count(p)}</b></li>)}
      </ul>
      {isHost && <Button wide ghost onClick={() => run(spec.start(table))}>New cards for everyone</Button>}
    </>
  );
}

export default function Bingo() {
  return <RoomGame spec={spec} />;
}
