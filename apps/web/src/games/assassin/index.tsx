import { useState } from 'react';
import { getSecretOnce } from '@fb/index';
import { Button, HoldToReveal, PlayerList } from '@ui/index';
import { RoomGame, useSecret, type GameSpec, type Table } from '../../lib/RoomGame';
import { useHostStep } from '../../lib/useHostStep';
import { shuffle } from '../fishbowl/game';
import { MISSIONS, takeOut, targetOf, type Ring } from './game';

const NS = 'assassin';
const RING = '_ring'; // host-only: who hunts whom
type Player = { id: string; name: string; alive?: boolean; score?: number };
type Settings = { log?: string[]; winnerId?: string };
type Orders = { target: string; mission: string };
type T = Table<Settings, Player>;

const orders = (ring: Ring, uid: string, room: T['room']): Orders => ({ target: room.players[targetOf(ring, uid)]?.name ?? '?', mission: ring.missions[uid] });

const spec: GameSpec<Settings, Player> = {
  ns: NS,
  slug: 'assassin',
  title: 'Assassin',
  eyebrow: 'Everyone is hunting someone',
  lead: 'You get one target and one secret mission. Somebody else just got you.',
  minPlayers: 5,
  settings: {},
  seat: (room) => ({ alive: !room || room.phase === 'lobby', score: 0 }),
  start: ({ players, room, write }) => {
    const order = shuffle(players.map((p) => p.id));
    const deck = shuffle(MISSIONS);
    const ring: Ring = { order, missions: Object.fromEntries(order.map((id, i) => [id, deck[i % deck.length]])) };
    return write({
      settings: null,
      votes: null,
      phase: 'live',
      [`secret/${RING}`]: ring,
      ...Object.fromEntries(order.flatMap((id) => [[`players/${id}/alive`, true], [`players/${id}/score`, 0], [`secret/${id}`, orders(ring, id, room)]])),
    });
  },
  rules: (
    <>
      <li><b>You get a target and a mission,</b> like getting them to say "banana". Someone else has you as theirs.</li>
      <li><b>Play it alongside the party.</b> Get your target to do it without giving yourself away.</li>
      <li><b>Got them?</b> Tell them. They tap "I was caught" on their phone and they're out.</li>
      <li><b>You inherit</b> their target and their mission. Keep going.</li>
      <li><b>Win it.</b> Be the last one standing.</li>
    </>
  ),
  Play,
};

function Play({ table }: { table: T }) {
  const { uid, code, room, settings: s, players, isHost, write, run } = table;
  const mine = useSecret<Orders>(NS, code, uid);
  const ring = useSecret<Ring>(NS, code, isHost ? RING : null);
  const [sure, setSure] = useState(false);
  const live = room.phase === 'live';
  const me = room.players[uid];
  const alive = players.filter((p) => p.alive);

  // Someone was caught, or has left with a hunter still after them.
  const out = live && ring?.order ? ring.order.find((id) => !room.players[id] || room.votes?.[id]) : undefined;
  useHostStep(isHost && ring && out ? async () => {
    const latest = (await getSecretOnce<Ring>(NS, code, RING))!;
    if (!latest.order.includes(out)) return;
    const { ring: next, hunterId } = takeOut(latest, out);
    const hunter = room.players[hunterId];
    const caught = room.players[out];
    const over = next.order.length === 1;
    await write({
      [`secret/${RING}`]: next,
      [`votes/${out}`]: null,
      [`secret/${out}`]: null,
      ...(hunter && { [`secret/${hunterId}`]: over ? null : orders(next, hunterId, room) }),
      ...(caught && { [`players/${out}/alive`]: false, [`players/${hunterId}/score`]: (hunter?.score ?? 0) + 1 }),
      ...(caught && { 'settings/log': [`${hunter?.name} got ${caught.name}: ${latest.missions[hunterId]}`, ...(s.log ?? [])].slice(0, 60) }),
      ...(over && { 'settings/winnerId': next.order[0], phase: 'over' }),
    });
  } : null);

  const Log = s.log && <ul className="rg-list">{s.log.map((line, i) => <li key={s.log!.length - i}>{line}</li>)}</ul>;
  if (!live) {
    return (
      <>
        <div className="rg-big">{room.players[s.winnerId ?? '']?.name}<small>is the last one standing</small></div>
        {Log}
        {isHost && <Button wide onClick={() => run(spec.start(table))}>Play again</Button>}
      </>
    );
  }
  return (
    <>
      <div className="rg-bar"><span>{alive.length} still in</span><span>{me.score ? `You got ${me.score}` : ''}</span></div>
      {me.alive ? (
        <>
          <HoldToReveal
            hidden={<Button wide>Hold to see your target</Button>}
            revealed={<div className="rg-big">{mine?.target ?? '...'}<small>{mine?.mission}</small></div>}
          />
          {sure ? (
            <div className="rg-row">
              <Button onClick={() => { setSure(false); run(write({ [`votes/${uid}`]: 'out' })); }}>Yes, I'm out</Button>
              <Button ghost onClick={() => setSure(false)}>No</Button>
            </div>
          ) : <Button wide ghost onClick={() => setSure(true)}>I was caught</Button>}
        </>
      ) : <h2>You're out</h2>}
      <PlayerList players={players} hostId={room.hostId} rightSlot={(p) => (
        <>{p.score || ''}{isHost && p.alive && p.id !== uid && <> <button type="button" className="hg-mini-btn" onClick={() => run(write({ [`votes/${p.id}`]: 'out' }))} aria-label={`Mark ${p.name} out`}>Mark out</button></>}</>
      )} />
    </>
  );
}

export default function Assassin() {
  return <RoomGame spec={spec} />;
}
