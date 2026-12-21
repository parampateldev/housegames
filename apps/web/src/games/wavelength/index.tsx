import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Button, Card, Field, TextInput, ErrorText, TeamRoster, RoomHeader, PlayerManager, HelpModal } from '@ui/index';
import { RequireIdentity } from '../../auth/RequireIdentity';
import { randomRoomCode, isValidRoomCode, makeHost, addLocalPlayer, smallerTeam } from '@fb/index';
import {
  createWavelengthRoom, joinWavelengthRoom, watchWavelengthRoom, watchMyTarget,
  startRound, submitClue, submitTeamGuess, submitOpponentCall, revealTarget, publishTarget, finishRound, setTeam,
  leaveWavelengthRoom, kickWavelengthPlayer, type WavelengthRoom,
} from './firebase';
import { roundPoints, nextPsychic, type Player } from './game';
import { SPECTRUMS } from './prompts';
import { useHostStep } from '../../lib/useHostStep';
import { bothTeamsHave } from '../../lib/teams';
import './wavelength.css';

const CODE_LENGTH = 5;

export default function WavelengthGame() {
  return <div className="wl"><RequireIdentity>{(id) => <App uid={id.uid} name={id.name} />}</RequireIdentity></div>;
}

function App({ uid, name }: { uid: string; name: string }) {
  const nav = useNavigate();
  const { code: urlCode } = useParams();
  const startCode = urlCode && isValidRoomCode(urlCode.toUpperCase(), CODE_LENGTH) ? urlCode.toUpperCase() : '';

  const [screen, setScreen] = useState<'choose' | 'joinForm' | 'room'>(startCode ? 'room' : 'choose');
  const [code, setCode] = useState(startCode);
  const [room, setRoom] = useState<WavelengthRoom | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [clueDraft, setClueDraft] = useState('');
  const [guess, setGuess] = useState(50);
  const [error, setError] = useState('');
  const [localPsychicTarget, setLocalPsychicTarget] = useState<number | null>(null);
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));
  const isHost = room?.hostId === uid;

  useEffect(() => {
    if (screen !== 'room' || !code) return;
    return watchWavelengthRoom(code, (r) => { setRoom(r); if (!r) setError('Room not found'); }, setError);
  }, [screen, code]);

  useEffect(() => {
    if (!code) return;
    return watchMyTarget(code, uid, (s) => setTarget(s?.target ?? null));
  }, [code, uid]);

  // A local (phoneless) psychic has no client watching their own target, so
  // the host reads it directly, the same read revealTarget already does at
  // the end of the round, just fetched earlier while the psychic is "seeing".
  const psychicId = room?.settings?.psychicId;
  useEffect(() => {
    if (!isHost || !psychicId?.startsWith('local-') || !code) { setLocalPsychicTarget(null); return; }
    revealTarget(code, psychicId).then(setLocalPsychicTarget).catch(() => {});
  }, [isHost, psychicId, code]);

  async function host() {
    setError('');
    const c = randomRoomCode(CODE_LENGTH);
    try {
      await createWavelengthRoom(c, uid, { id: uid, name });
      setCode(c); nav(`/wavelength/${c}`); setScreen('room');
    } catch (e) { fail(e); }
  }

  async function joinWithCode(raw: string) {
    const c = raw.toUpperCase();
    if (!isValidRoomCode(c, CODE_LENGTH)) return setError('That room code doesn\'t look right');
    setError('');
    try {
      await joinWavelengthRoom(c, { id: uid, name });
      setCode(c); nav(`/wavelength/${c}`); setScreen('room');
    } catch (e) { fail(e); }
  }

  async function beginRound() {
    if (!room) return;
    setError('');
    try {
      const [left, right] = SPECTRUMS[Math.floor(Math.random() * SPECTRUMS.length)];
      const t = Math.floor(Math.random() * 101);
      const nextTeam = room.settings?.team === 'A' ? 'B' : 'A';
      const psychicId = nextPsychic(Object.values(room.players || {}), nextTeam, room.settings?.last?.[nextTeam]);
      await startRound(code, uid, {
        spectrumLeft: left, spectrumRight: right, psychicId, team: nextTeam,
        scoreA: room.settings?.scoreA ?? 0, scoreB: room.settings?.scoreB ?? 0,
        last: { ...room.settings?.last, [nextTeam]: psychicId },
      }, t);
    } catch (e) { fail(e); }
  }

  async function sendClue() {
    if (!room?.settings || !clueDraft.trim()) return;
    try { await submitClue(code, room.hostId, room.settings, clueDraft.trim()); setClueDraft(''); } catch (e) { fail(e); }
  }

  async function sendGuess() {
    if (!room?.settings) return;
    try { await submitTeamGuess(code, room.hostId, room.settings, guess); } catch (e) { fail(e); }
  }

  async function sendCall(call: 'left' | 'right') {
    if (!room?.settings) return;
    try { await submitOpponentCall(code, room.hostId, room.settings, call); } catch (e) { fail(e); }
  }

  useHostStep(isHost && room?.phase === 'reveal' && room.settings.target === undefined
    ? async () => publishTarget(code, uid, room.settings, await revealTarget(code, room.settings.psychicId))
    : null);

  async function finish() {
    if (!room || room.settings.target === undefined || room.settings.teamGuess === undefined) return;
    const { clue, teamGuess, opponentCall, target: shown, ...rest } = room.settings;
    const points = roundPoints(shown, teamGuess, opponentCall, rest.team);
    try { await finishRound(code, uid, { ...rest, scoreA: rest.scoreA + points.A, scoreB: rest.scoreB + points.B }); } catch (e) { fail(e); }
  }

  function leave() {
    if (room?.players?.[uid]) leaveWavelengthRoom(code, uid).catch(() => {});
    setRoom(null); setCode(''); nav('/wavelength'); setScreen('choose');
  }

  const share = code ? `${location.origin}/housegames/wavelength/${code}` : '';
  const Header = (
    <header style={{ padding: '22px clamp(18px,5vw,72px)', display: 'flex', justifyContent: 'space-between' }}>
      <Link to="/" style={{ fontWeight: 700, textDecoration: 'none', color: 'inherit', textTransform: 'uppercase', letterSpacing: '.14em', fontSize: 12 }}>Wavelength</Link>
      <HelpModal title="Wavelength">
        <ol>
          <li><b>Split into teams</b> and reveal a spectrum with two opposite concepts at either end, say "Overrated" to "Underrated." Each round, one player is the Psychic.</li>
          <li><b>Only the Psychic sees the hidden target</b>, a point somewhere on that spectrum. They give one clue meant to describe that exact point.</li>
          <li><b>Guess it.</b> Their team discusses and places a guess on the spectrum based on the clue.</li>
          <li><b>Call it.</b> The other team calls whether the true target is left or right of that guess, for a bonus point if they're right.</li>
          <li><b>Score it,</b> based on how close the guess lands to the real target, then pass the Psychic role and reveal a new spectrum.</li>
        </ol>
      </HelpModal>
    </header>
  );

  if (screen === 'choose') {
    return (
      <main>{Header}
        <section className="hero">
          <div className="hg-eyebrow">Read each other's minds</div>
          <h1 className="hg-headline">Wave<em>length</em></h1>
          <p className="hg-lead">One of you sees a hidden target on a spectrum. Give a clue. Guess where it lands.</p>
          <div className="actions">
            <Button onClick={host}>Host a game</Button>
            <Button ghost onClick={() => setScreen('joinForm')}>Join with code</Button>
          </div>
          <ErrorText>{error}</ErrorText>
        </section>
      </main>
    );
  }

  if (screen === 'joinForm') {
    return (
      <main>{Header}
        <Card>
          <button className="hg-back" onClick={() => setScreen('choose')}>← Back</button>
          <h2 style={{ fontFamily: 'var(--hg-font-display)', fontStyle: 'italic' }}>Join a room</h2>
          <Field label="Room code"><TextInput value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={CODE_LENGTH} /></Field>
          <Button wide onClick={() => joinWithCode(code)} style={{ marginTop: 18 }}>Join game</Button>
          <ErrorText>{error}</ErrorText>
        </Card>
      </main>
    );
  }

  if (!room) return <main>{Header}<div className="center">Joining {code}...</div><ErrorText>{error}</ErrorText></main>;

  if (!room.players?.[uid]) {
    return (
      <main>{Header}
        <Card>
          <div className="hg-eyebrow">Room {code}</div>
          <h2 style={{ fontFamily: 'var(--hg-font-display)', fontStyle: 'italic' }}>Join this round?</h2>
          <Button wide onClick={() => joinWithCode(code)} style={{ marginTop: 18 }}>Join as {name}</Button>
          <ErrorText>{error}</ErrorText>
        </Card>
      </main>
    );
  }

  const players: Player[] = Object.values(room.players || {});
  const s = room.settings;

  if (room.phase === 'lobby') {
    return (
      <main>{Header}
        <Card>
          <RoomHeader gameLabel="Wavelength" code={code} shareUrl={share} />
          <TeamRoster players={players} hostId={room.hostId} uid={uid} isHost={isHost} scores={{ A: s?.scoreA ?? 0, B: s?.scoreB ?? 0 }} onTeam={(id, team) => setTeam(code, id, team).catch(fail)} />
          <PlayerManager
            players={players}
            hostId={room.hostId}
            isHost={isHost}
            onMakeHost={(target) => makeHost('wavelength', code, uid, target).catch(fail)}
            onRemove={(target) => kickWavelengthPlayer(code, uid, target).catch(fail)}
            onAddLocal={(n) => addLocalPlayer('wavelength', code, uid, n, (id, nm) => ({ id, name: nm, team: smallerTeam(room.players) })).catch(fail)}
          />
          {isHost && <Button wide disabled={!bothTeamsHave(players, 2)} onClick={beginRound} style={{ marginTop: 16 }}>Start round</Button>}
          <Button ghost wide onClick={leave} style={{ marginTop: 10 }}>Leave room</Button>
          <ErrorText>{error}</ErrorText>
        </Card>
      </main>
    );
  }

  const isPsychic = s?.psychicId === uid;
  const psychicIsLocal = isHost && Boolean(s?.psychicId?.startsWith('local-'));

  if (room.phase === 'psychicSees' || room.phase === 'clueGiven') {
    return (
      <main>{Header}
        <section style={{ padding: '2vh clamp(18px,5vw,72px)' }}>
          <div className="spectrum"><span>{s?.spectrumLeft}</span><span>{s?.spectrumRight}</span></div>
          <div className="dial">
            {(isPsychic || psychicIsLocal) && (target !== null || localPsychicTarget !== null) && (
              <div className="marker target" style={{ left: `${(isPsychic ? target : localPsychicTarget)}%` }} />
            )}
          </div>
          {isPsychic ? (
            room.phase === 'psychicSees' ? (
              <>
                <p className="hg-note">Only you can see the target. Give your team a one-word clue.</p>
                <Field label="Your clue"><TextInput value={clueDraft} onChange={(e) => setClueDraft(e.target.value)} /></Field>
                <Button wide onClick={sendClue} style={{ marginTop: 12 }}>Lock in clue</Button>
              </>
            ) : <p className="hg-note">Waiting for your team to guess...</p>
          ) : psychicIsLocal ? (
            room.phase === 'psychicSees' ? (
              <>
                <p className="hg-note">Giving the clue for {players.find((p) => p.id === s?.psychicId)?.name} (no phone). Target: {localPsychicTarget}.</p>
                <Field label="Their clue"><TextInput value={clueDraft} onChange={(e) => setClueDraft(e.target.value)} /></Field>
                <Button wide onClick={sendClue} style={{ marginTop: 12 }}>Lock in clue</Button>
              </>
            ) : <p className="hg-note">Waiting for the team to guess...</p>
          ) : (
            room.phase === 'clueGiven'
              ? <p className="hg-note">Clue: <b>{s?.clue}</b>, your team is guessing.</p>
              : <p className="hg-note">The psychic is thinking of a clue...</p>
          )}
          <ErrorText>{error}</ErrorText>
        </section>
      </main>
    );
  }

  if (room.phase === 'teamGuess') {
    const onGuessingTeam = players.find((p) => p.id === uid)?.team === s?.team && !isPsychic;
    return (
      <main>{Header}
        <section style={{ padding: '2vh clamp(18px,5vw,72px)' }}>
          <div className="spectrum"><span>{s?.spectrumLeft}</span><span>{s?.spectrumRight}</span></div>
          <p className="hg-note">Clue: <b>{s?.clue}</b></p>
          {onGuessingTeam ? (
            <>
              <div className="dial"><input type="range" min={0} max={100} value={guess} onChange={(e) => setGuess(+e.target.value)} /></div>
              <Button wide onClick={sendGuess}>Lock in guess ({guess})</Button>
            </>
          ) : <p className="hg-note">Waiting on the guessing team...</p>}
          <ErrorText>{error}</ErrorText>
        </section>
      </main>
    );
  }

  if (room.phase === 'opponentCall') {
    const onOtherTeam = players.find((p) => p.id === uid)?.team !== s?.team;
    return (
      <main>{Header}
        <section style={{ padding: '2vh clamp(18px,5vw,72px)' }}>
          <p className="hg-note">Team {s?.team} guessed {s?.teamGuess}. Was the real target left or right of that?</p>
          {onOtherTeam ? (
            <div className="actions"><Button onClick={() => sendCall('left')}>Left</Button><Button onClick={() => sendCall('right')}>Right</Button></div>
          ) : <p className="hg-note">Waiting on the other team's call...</p>}
          <ErrorText>{error}</ErrorText>
        </section>
      </main>
    );
  }

  // reveal
  return (
    <main>{Header}
      <section className="center">
        <div className="spectrum"><span>{s?.spectrumLeft}</span><span>{s?.spectrumRight}</span></div>
        <div className="dial">
          {s?.target !== undefined && <div className="marker target" style={{ left: `${s.target}%` }} />}
          {s?.teamGuess !== undefined && <div className="marker guess" style={{ left: `${s.teamGuess}%` }} />}
        </div>
        <p className="hg-note">Target was {s?.target ?? '...'}, team guessed {s?.teamGuess}.</p>
        {isHost && <Button onClick={finish} style={{ marginTop: 16 }}>Next round</Button>}
        <Button ghost onClick={leave} style={{ marginTop: 10 }}>Leave room</Button>
      </section>
    </main>
  );
}
