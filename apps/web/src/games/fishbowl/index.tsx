import { useState } from 'react';
import { getAllSecretsOnce, getSecretOnce, smallerTeam } from '@fb/index';
import { Button, Stepper, TextInput, Timer } from '@ui/index';
import { RoomGame, useSecret, type GameSpec, type Table } from '../../lib/RoomGame';
import { bothTeamsHave } from '../../lib/teams';
import { useHostStep } from '../../lib/useHostStep';
import { nextTurn, playSlip, ROUNDS, shuffle, type Bowl, type Player, type Settings } from './game';

const NS = 'fishbowl';
const BOWL = '_bowl';
type T = Table<Settings, Player>;

const spec: GameSpec<Settings, Player> = {
  ns: NS,
  slug: 'fishbowl',
  title: 'Fishbowl',
  eyebrow: 'Describe it. One word. Act it out.',
  lead: 'Everyone fills the bowl, then two teams race through the same slips three times.',
  minPlayers: 4,
  teams: true,
  settings: { slipsEach: 3, seconds: 60, round: 1, team: 'A', giverId: '', step: 0, left: 0, got: 0, scores: { A: 0, B: 0 } },
  seat: (room) => ({ team: smallerTeam(room?.players) }),
  canStart: (players) => bothTeamsHave(players, 2),
  start: ({ write, settings, players }) => write({
    settings: { ...spec.settings, slipsEach: settings.slipsEach, seconds: settings.seconds },
    votes: null,
    [`secret/${BOWL}`]: null,
    ...Object.fromEntries(players.map((p) => [`players/${p.id}/ready`, false])),
    phase: 'writing',
  }),
  Options: ({ table: { settings, write, run } }) => (
    <>
      <div className="hg-field-label">Slips each</div>
      <Stepper value={settings.slipsEach} min={1} max={6} onChange={(slipsEach) => run(write({ 'settings/slipsEach': slipsEach }))} />
      <div className="hg-field-label">Seconds per turn</div>
      <Stepper value={settings.seconds / 15} min={2} max={8} onChange={(n) => run(write({ 'settings/seconds': n * 15 }))} show={(n) => String(n * 15)} />
    </>
  ),
  rules: (
    <>
      <li><b>Fill the bowl.</b> Everyone secretly writes a few slips: people, places, things, anything the room will know.</li>
      <li><b>Take turns.</b> Teams alternate. One player gives clues, their own team guesses as many slips as they can before the timer runs out. A point for each.</li>
      <li><b>Round 1, describe it.</b> Say anything except the words on the slip.</li>
      <li><b>Round 2, one word.</b> The same slips go back in. One word is the whole clue.</li>
      <li><b>Round 3, act it out.</b> Same slips again, no words and no sounds.</li>
      <li><b>Win it.</b> Most points after three rounds.</li>
    </>
  ),
  Play,
};

function Play({ table }: { table: T }) {
  if (table.room.phase === 'writing') return <Writing table={table} />;
  return <Turns table={table} />;
}

function Writing({ table: { uid, code, room, settings, players, isHost, write, run } }: { table: T }) {
  const [slips, setSlips] = useState<string[]>([]);
  const ready = players.filter((p) => p.ready).length;

  async function submit() {
    const clean = Array.from({ length: settings.slipsEach }, (_, i) => (slips[i] ?? '').trim());
    if (clean.some((s) => !s)) throw new Error('Fill in every slip');
    await write({ [`secret/${uid}/slips`]: clean, [`players/${uid}/ready`]: true });
  }

  async function fillBowl() {
    const secrets = await getAllSecretsOnce<{ slips?: string[] }>(NS, code, players.filter((p) => p.ready).map((p) => p.id));
    const all = shuffle(Object.values(secrets).flatMap((s) => s.slips ?? []));
    if (all.length < 4) throw new Error('The bowl needs at least 4 slips');
    // Team B "went last", so A opens.
    const first = nextTurn({ ...settings, team: 'B' }, players);
    await write({ [`secret/${BOWL}`]: { all, left: all }, settings: { ...first, left: all.length }, votes: null, phase: 'ready' });
  }

  return (
    <>
      <h2>Fill the bowl</h2>
      {room.players[uid].ready ? <p>Your slips are in.</p> : (
        <form onSubmit={(e) => { e.preventDefault(); run(submit()); }}>
          {Array.from({ length: settings.slipsEach }, (_, i) => (
            <TextInput key={i} aria-label={`Slip ${i + 1}`} placeholder={`Slip ${i + 1}`} maxLength={40} value={slips[i] ?? ''} onChange={(e) => setSlips((s) => { const next = [...s]; next[i] = e.target.value; return next; })} />
          ))}
          <Button wide type="submit">Put them in</Button>
        </form>
      )}
      <div className="rg-bar"><span>{ready}/{players.length} ready</span></div>
      {isHost && <Button wide ghost={ready < players.length} disabled={!ready} onClick={() => run(fillBowl())}>Start round 1</Button>}
    </>
  );
}

function Turns({ table }: { table: T }) {
  const { uid, code, room, settings: s, players, isHost, write, run } = table;
  const { phase } = room;
  const giver = room.players[s.giverId];
  // The host taps for a giver with no phone.
  const giving = s.giverId === uid || (isHost && s.giverId.startsWith('local-'));
  const slip = useSecret<{ word?: string }>(NS, code, giving ? s.giverId : null);
  const [expired, setExpired] = useState(0);
  const tap = room.votes?.[s.giverId];

  async function advance() {
    const secret = `secret/${s.giverId}/word`;
    const pass = { votes: null, [secret]: null, phase: 'ready' };
    if (!giver) { await write({ votes: null, phase: 'ready', settings: nextTurn(s, players) }); return; }
    const bowl = (await getSecretOnce<Bowl>(NS, code, BOWL))!;
    const left = bowl.left ?? [];

    if (phase === 'ready') {
      await write({ votes: null, [secret]: left[0], 'settings/step': s.step + 1, 'settings/endsAt': Date.now() + s.seconds * 1000, phase: 'turn' });
      return;
    }
    const lastTurn = { name: giver.name, got: s.got };
    if (expired === s.endsAt) {
      await write({ ...pass, [`secret/${BOWL}/left`]: shuffle(left), settings: { ...nextTurn(s, players), lastTurn } });
      return;
    }
    if (tap?.split(':')[0] !== String(s.step)) { await write({ votes: null }); return; }

    const got = tap.endsWith('got');
    const rest = playSlip(left, got);
    const now: Settings = { ...s, step: s.step + 1, left: rest.length, got: s.got + (got ? 1 : 0), scores: { ...s.scores, [s.team]: s.scores[s.team] + (got ? 1 : 0) } };
    if (rest.length) {
      await write({ votes: null, [`secret/${BOWL}/left`]: rest, [secret]: rest[0], settings: now });
    } else if (s.round === 3) {
      await write({ ...pass, settings: now, phase: 'over' });
    } else {
      await write({
        ...pass,
        [`secret/${BOWL}/left`]: shuffle(bowl.all),
        settings: { ...nextTurn(now, players), round: s.round + 1, left: bowl.all.length, lastTurn: { name: giver.name, got: now.got } },
      });
    }
  }
  const due = (phase === 'ready' || phase === 'turn') && (!giver || tap !== undefined || (phase === 'turn' && expired === s.endsAt));
  useHostStep(isHost && due ? advance : null);

  const Scores = <div className="rg-bar"><span>Team A {s.scores.A}</span><span>{phase !== 'over' && `${s.left} left`}</span><span>Team B {s.scores.B}</span></div>;
  if (phase === 'over') {
    const { A, B } = s.scores;
    return (
      <>
        <div className={`rg-big ${A > B ? 'A' : B > A ? 'B' : ''}`}>{A === B ? "It's a tie" : `Team ${A > B ? 'A' : 'B'} wins`}</div>
        {Scores}
        {isHost && <Button wide onClick={() => run(spec.start(table))}>Play again</Button>}
      </>
    );
  }

  const send = (what: string) => run(write({ [`votes/${s.giverId}`]: `${s.step}:${what}` }));
  return (
    <>
      <div className="hg-eyebrow">Round {s.round} of 3</div>
      <h2>{ROUNDS[s.round - 1]}</h2>
      {Scores}
      {phase === 'ready' ? (
        <>
          {s.lastTurn && <p className="hg-note">{s.lastTurn.name} got {s.lastTurn.got}</p>}
          <div className={`rg-big ${s.team}`}>{s.giverId === uid ? 'Your turn' : giver?.name}<small>Team {s.team}</small></div>
          {giving && <Button wide onClick={() => send('start')}>Start the clock</Button>}
          {isHost && s.giverId !== uid && <Button wide ghost onClick={() => run(write({ settings: nextTurn({ ...s, team: s.team === 'A' ? 'B' : 'A' }, players) }))}>Skip {giver?.name}</Button>}
        </>
      ) : (
        <>
          <div className="rg-bar"><span>{giver?.name}, Team {s.team}</span><Timer endsAt={s.endsAt ?? 0} onDone={() => setExpired(s.endsAt ?? 0)} /></div>
          {giving ? (
            <>
              <div className="rg-big">{slip?.word ?? '...'}</div>
              <Button wide onClick={() => send('got')}>Got it</Button>
              <Button wide ghost onClick={() => send('skip')}>Skip</Button>
            </>
          ) : <div className={`rg-big ${s.team}`}>{s.got}<small>this turn</small></div>}
        </>
      )}
    </>
  );
}

export default function Fishbowl() {
  return <RoomGame spec={spec} />;
}
