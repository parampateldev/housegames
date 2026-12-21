import { useEffect, useState } from 'react';
import { getAllSecretsOnce } from '@fb/index';
import { Button, HoldToReveal, PlayerList, Timer } from '@ui/index';
import { RoomGame, useSecret, type GameSpec, type Table } from '../../lib/RoomGame';
import { COLOR, deal, hostages, minutes, ROUNDS, type Role } from './game';

const NS = 'twoRooms';
type Player = { id: string; name: string; start?: 1 | 2 };
type Settings = { round: number; endsAt?: number; winner?: 'blue' | 'red'; roles?: Record<string, Role> };
type T = Table<Settings, Player>;

const spec: GameSpec<Settings, Player> = {
  ns: NS,
  slug: 'two-rooms',
  title: 'Two Rooms and a Boom',
  eyebrow: 'Two teams. Two rooms. One bomb.',
  lead: 'Red wants the Bomber next to the President. Blue wants them walls apart. Nobody knows who is who.',
  minPlayers: 6,
  settings: { round: 0 },
  seat: () => ({}),
  start: ({ players, write }) => {
    const { roles, rooms } = deal(players.map((p) => p.id));
    return write({
      settings: { round: 0 },
      phase: 'cards',
      ...Object.fromEntries(players.flatMap((p) => [[`secret/${p.id}/role`, roles[p.id]], [`players/${p.id}/start`, rooms[p.id]]])),
    });
  },
  rules: (
    <>
      <li><b>Get your card and your room.</b> Half the group is Blue with the President, half is Red with the Bomber. With an odd number, one player is the Gambler.</li>
      <li><b>Go to your starting room.</b> The two rooms can't see or hear each other. Each room picks a leader, and can vote in a new one at any time.</li>
      <li><b>Talk.</b> Show anyone your card, or just your color, or lie. Three rounds: 3 minutes, 2 minutes, 1 minute.</li>
      <li><b>Swap hostages.</b> When time is up, each leader picks who crosses to the other room. The app says how many.</li>
      <li><b>Boom.</b> After the last swap, the President and the Bomber step forward. Same room, Red wins. Different rooms, Blue wins.</li>
      <li><b>The Gambler</b> calls Red or Blue out loud just before that, and wins by being right.</li>
    </>
  ),
  Play,
};

function RoleCard({ role, colorOnly }: { role: Role; colorOnly?: boolean }) {
  const color = COLOR[role];
  return <div className={`rg-big ${color}`}>{colorOnly ? (color === 'grey' ? 'Grey' : color === 'blue' ? 'Blue' : 'Red') : role}</div>;
}

function Cards({ role, name }: { role: Role; name?: string }) {
  const whose = name ? `${name}'s` : 'your';
  return (
    <>
      <HoldToReveal hidden={<Button wide ghost={Boolean(name)}>Hold to show {whose} card</Button>} revealed={<RoleCard role={role} />} />
      {!name && <HoldToReveal hidden={<Button wide ghost>Hold to show only your color</Button>} revealed={<RoleCard role={role} colorOnly />} />}
    </>
  );
}

function Play({ table }: { table: T }) {
  const { uid, code, room, settings: s, players, isHost, write, run } = table;
  const { phase } = room;
  const secret = useSecret<{ role?: Role }>(NS, code, uid);
  const [local, setLocal] = useState<Record<string, { role?: Role }>>({});
  const localIds = players.filter((p) => p.id.startsWith('local-')).map((p) => p.id).join(',');
  useEffect(() => {
    if (!isHost || !localIds) { setLocal({}); return; }
    getAllSecretsOnce<{ role?: Role }>(NS, code, localIds.split(',')).then(setLocal).catch(() => {});
  }, [isHost, localIds, code, phase === 'cards']);

  async function finish(winner: 'blue' | 'red') {
    const secrets = await getAllSecretsOnce<{ role?: Role }>(NS, code, players.map((p) => p.id));
    const roles = Object.fromEntries(Object.entries(secrets).filter(([, v]) => v.role).map(([id, v]) => [id, v.role]));
    await write({ settings: { round: s.round, winner, roles }, phase: 'over' });
  }

  if (phase === 'over') {
    return (
      <>
        <div className={`rg-big ${s.winner}`}>{s.winner === 'red' ? 'Boom. Red wins' : 'Blue wins'}</div>
        <PlayerList players={players} rightSlot={(p) => s.roles?.[p.id] ?? ''} />
        {isHost && <Button wide onClick={() => run(spec.start(table))}>Play again</Button>}
      </>
    );
  }

  const next = s.round + 1;
  const swap = s.round ? hostages(players.length, s.round) : 0;
  return (
    <>
      {phase === 'cards' && <h2>Start in Room {room.players[uid].start ?? 1}</h2>}
      {phase === 'round' && (
        <>
          <div className="rg-bar"><span>Round {s.round} of {ROUNDS}</span><Timer key={s.endsAt} endsAt={s.endsAt ?? 0} onDone={() => { if (isHost) run(write({ phase: 'swap' })); }} /></div>
          <h2>Leaders, pick {swap} to swap</h2>
        </>
      )}
      {phase === 'swap' && <h2>Time. Swap {swap} each way</h2>}
      {phase === 'final' && <h2>President and Bomber, step forward</h2>}

      {secret?.role ? <Cards role={secret.role} /> : <p>You're in from the next game.</p>}
      {Object.entries(local).map(([id, v]) => v.role && room.players[id] && <Cards key={id} role={v.role} name={room.players[id].name} />)}
      {phase === 'cards' && (
        <div className="hg-teams">
          {([1, 2] as const).map((n) => (
            <section key={n} className="hg-team"><h3>Room {n}</h3><ul>{players.filter((p) => p.start === n).map((p) => <li key={p.id}><span>{p.name}</span></li>)}</ul></section>
          ))}
        </div>
      )}

      {isHost && phase === 'round' && <Button wide ghost onClick={() => run(write({ phase: 'swap' }))}>End round early</Button>}
      {isHost && (phase === 'cards' || (phase === 'swap' && s.round < ROUNDS)) && (
        <Button wide onClick={() => run(write({ settings: { round: next, endsAt: Date.now() + minutes(next) * 60_000 }, phase: 'round' }))}>Start round {next}, {minutes(next)} min</Button>
      )}
      {isHost && phase === 'swap' && s.round === ROUNDS && <Button wide onClick={() => run(write({ phase: 'final' }))}>Everyone has swapped</Button>}
      {isHost && phase === 'final' && (
        <>
          <Button wide onClick={() => run(finish('red'))}>They're in the same room</Button>
          <Button wide onClick={() => run(finish('blue'))}>They're in different rooms</Button>
        </>
      )}
    </>
  );
}

export default function TwoRooms() {
  return <RoomGame spec={spec} />;
}
