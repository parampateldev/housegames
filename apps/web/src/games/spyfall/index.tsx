import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Button, Card, Field, TextInput, ErrorText, Timer, PlayerList, VoteGrid, HoldToReveal, Stepper, RoomHeader, PlayerManager, HelpModal } from '@ui/index';
import { RequireIdentity } from '../../auth/RequireIdentity';
import { randomRoomCode, isValidRoomCode, makeHost, addLocalPlayer, resetToLobby } from '@fb/index';
import {
  createSpyfallRoom, joinSpyfallRoom, watchSpyfallRoom, watchMySecretRole,
  dealAndStart, castVote, accuse, resolveSpyGuess, markTie, saveSpyfallSettings, watchLocalCards,
  leaveSpyfallRoom, kickSpyfallPlayer, type SpyfallRoom, type MySecret,
} from './firebase';
import { dealRound, defaultSpies, tallyVote, type Player } from './game';
import { LOCATIONS } from './locations';
import { useHostStep } from '../../lib/useHostStep';
import './spyfall.css';

const CODE_LENGTH = 5;

export default function SpyfallGame() {
  return <div className="sf"><RequireIdentity>{(id) => <App uid={id.uid} name={id.name} />}</RequireIdentity></div>;
}

function App({ uid, name }: { uid: string; name: string }) {
  const nav = useNavigate();
  const { code: urlCode } = useParams();
  const startCode = urlCode && isValidRoomCode(urlCode.toUpperCase(), CODE_LENGTH) ? urlCode.toUpperCase() : '';

  const [screen, setScreen] = useState<'choose' | 'joinForm' | 'room'>(startCode ? 'room' : 'choose');
  const [code, setCode] = useState(startCode);
  const [room, setRoom] = useState<SpyfallRoom | null>(null);
  const [secret, setSecretState] = useState<MySecret | null>(null);
  const [error, setError] = useState('');
  const [place, setPlace] = useState('');
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));
  const isHost = room?.hostId === uid;

  useEffect(() => {
    if (screen !== 'room' || !code) return;
    return watchSpyfallRoom(code, (r) => { setRoom(r); if (!r) setError('Room not found'); }, setError);
  }, [screen, code]);

  useEffect(() => {
    if (!code) return;
    return watchMySecretRole(code, uid, setSecretState);
  }, [code, uid]);

  async function host() {
    setError('');
    const c = randomRoomCode(CODE_LENGTH);
    try {
      await createSpyfallRoom(c, uid, { id: uid, name }, { timerSeconds: 8 * 60 });
      setCode(c); nav(`/spyfall/${c}`); setScreen('room');
    } catch (e) { fail(e); }
  }

  async function joinWithCode(raw: string) {
    const c = raw.toUpperCase();
    if (!isValidRoomCode(c, CODE_LENGTH)) return setError('That room code doesn\'t look right');
    setError('');
    try {
      await joinSpyfallRoom(c, { id: uid, name });
      setCode(c); nav(`/spyfall/${c}`); setScreen('room');
    } catch (e) { fail(e); }
  }

  async function startRound() {
    if (!room) return;
    setError('');
    try {
      const ids = Object.keys(room.players || {});
      await dealAndStart(code, room, dealRound(ids, LOCATIONS, Math.random, room.settings.spies ?? defaultSpies(ids.length)));
    } catch (e) { fail(e); }
  }

  const vote = (voter: string, value: string) => castVote(code, voter, value).catch(fail);
  const live = room?.phase === 'discussion' || room?.phase === 'spyGuess';
  useEffect(() => { if (!live) setPlace(''); }, [live]);

  // Host-only: cards of anyone without a phone, so they can be shown theirs.
  const localIds = Object.keys(room?.players ?? {}).filter((id) => id.startsWith('local-')).join(',');
  const [localCards, setLocalCards] = useState<Record<string, MySecret>>({});
  useEffect(() => {
    if (!isHost || !live || !localIds) { setLocalCards({}); return; }
    return watchLocalCards(code, localIds.split(','), setLocalCards);
  }, [isHost, live, localIds, code]);

  // A spy may name the place at any point, and a caught spy must.
  const named = live ? Object.values(room?.votes ?? {}).find((v) => v.startsWith('loc:')) : undefined;
  useHostStep(isHost && room && named !== undefined ? () => resolveSpyGuess(code, room, named.slice(4)) : null);

  async function resolveVote() {
    if (!room?.votes) return;
    try {
      const { accusedId, tie } = tallyVote(Object.fromEntries(Object.entries(room.votes).filter(([, id]) => room.players[id])));
      if (tie || !accusedId) await markTie(code);
      else await accuse(code, room, accusedId);
    } catch (e) { fail(e); }
  }

  function leave() {
    if (room?.players?.[uid]) leaveSpyfallRoom(code, uid).catch(() => {});
    setRoom(null); setCode(''); nav('/spyfall'); setScreen('choose');
  }

  const share = code ? `${location.origin}/housegames/spyfall/${code}` : '';

  const Header = (
    <header style={{ padding: '22px clamp(18px,5vw,72px)', display: 'flex', justifyContent: 'space-between' }}>
      <Link to="/" style={{ fontWeight: 700, textDecoration: 'none', color: 'inherit', textTransform: 'uppercase', letterSpacing: '.14em', fontSize: 12 }}>Spyfall</Link>
      <HelpModal title="Spyfall">
        <ol>
          <li><b>Everyone but the Spy is secretly told the same location</b> and a role there, say "Airplane: Pilot." The Spy is told nothing except the list of possible locations.</li>
          <li><b>Question each other.</b> Players ask each other about the location, trying to sound like they belong, while the Spy bluffs along without knowing where "there" is.</li>
          <li><b>Call a vote any time.</b> If the group accuses correctly and catches the Spy, the Spy gets one chance to guess the location. Guessing right still wins the round for the Spy.</li>
          <li><b>The Spy can stop the round</b> at any point to name the location. Right wins it for the Spy, wrong loses it.</li>
          <li><b>If the group accuses the wrong person</b>, the Spy wins the round. When time runs out, vote.</li>
          <li><b>With 12 or more players</b> there are two Spies, who know each other and win or lose together.</li>
          <li><b>Rotate</b> and play again with a new location and a new Spy.</li>
        </ol>
      </HelpModal>
    </header>
  );

  if (screen === 'choose') {
    return (
      <main>{Header}
        <section className="hero">
          <div className="hg-eyebrow">Find the fake</div>
          <h1 className="hg-headline">Spy<em>fall</em></h1>
          <p className="hg-lead">Everyone knows the location, except the spy. Ask questions. Don't give it away.</p>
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

  if (room.phase === 'lobby') {
    return (
      <main>{Header}
        <Card>
          <RoomHeader gameLabel="Spyfall" code={code} shareUrl={share} />
          <PlayerList players={players} hostId={room.hostId} />
          <PlayerManager
            players={players}
            hostId={room.hostId}
            isHost={isHost}
            onMakeHost={(target) => makeHost('spyfall', code, uid, target).catch(fail)}
            onRemove={(target) => kickSpyfallPlayer(code, uid, target).catch(fail)}
            onAddLocal={(n) => addLocalPlayer('spyfall', code, uid, n, (id, nm) => ({ id, name: nm })).catch(fail)}
          />
          {isHost && (
            <>
              <Field label={`Discussion timer, ${Math.round(room.settings.timerSeconds / 60)} min`}>
                <input type="range" min={4} max={15} value={Math.round(room.settings.timerSeconds / 60)} onChange={(e) => saveSpyfallSettings(code, uid, { ...room.settings, timerSeconds: +e.target.value * 60 }).catch(fail)} style={{ width: '100%', accentColor: 'var(--hg-rust)' }} />
              </Field>
              <div className="hg-field-label">Spies</div>
              <Stepper value={room.settings.spies ?? defaultSpies(players.length)} min={1} max={Math.max(1, Math.floor(players.length / 4))} onChange={(spies) => saveSpyfallSettings(code, uid, { ...room.settings, spies }).catch(fail)} />
              <Button wide disabled={players.length < 3} onClick={startRound} style={{ marginTop: 16 }}>Deal & start</Button>
              {players.length < 3 && <p className="hg-note">Need at least 3 players.</p>}
            </>
          )}
          <Button ghost wide onClick={leave} style={{ marginTop: 10 }}>Leave room</Button>
          <ErrorText>{error}</ErrorText>
        </Card>
      </main>
    );
  }

  const CardFace = ({ card }: { card: MySecret }) => (
    <div className="role-card">
      {card.isSpy ? (
        <>
          <div className="spy">You're the Spy</div>
          {card.partners && <p>With you: {card.partners.join(', ')}</p>}
        </>
      ) : (
        <>
          <div className="loc">{card.location}</div>
          <div className="role">{card.role}</div>
        </>
      )}
    </div>
  );
  const Places = ({ spyId }: { spyId: string }) => (
    <>
      <div className="locations-list">
        {LOCATIONS.map((l) => <button key={l.name} type="button" className={'hg-chip' + (place === l.name ? ' on' : '')} onClick={() => setPlace(l.name)}>{l.name}</button>)}
      </div>
      {place && <Button onClick={() => vote(spyId, `loc:${place}`)}>Guess {place}</Button>}
    </>
  );

  if (room.phase === 'discussion' || room.phase === 'spyGuess') {
    const accused = room.settings.accusedId;
    const votes = room.votes ?? {};
    return (
      <main>{Header}
        <section style={{ padding: '2vh clamp(18px,5vw,72px)' }}>
          {room.phase === 'spyGuess' ? (
            <>
              <h2>{room.players[accused!]?.name ?? 'The spy'} is a spy!</h2>
              {accused === uid || (isHost && accused?.startsWith('local-')) ? <Places spyId={accused!} /> : <p className="hg-note">One guess at the location...</p>}
              {isHost && accused !== uid && <Button ghost onClick={() => vote(uid, 'loc:')} style={{ marginTop: 12 }}>They pass</Button>}
            </>
          ) : (
            <>
              {room.settings.discussionEndsAt && <div className="center" style={{ margin: '10px 0' }}><Timer endsAt={room.settings.discussionEndsAt} /></div>}
              {secret ? <HoldToReveal hidden={<Button wide>Hold to see your card</Button>} revealed={<CardFace card={secret} />} /> : <p className="hg-note">You're in from the next round.</p>}
              {Object.entries(localCards).map(([id, card]) => (
                <div key={id} style={{ marginTop: 10 }}>
                  <HoldToReveal hidden={<Button ghost wide>Hold for {room.players[id]?.name} (no phone)</Button>} revealed={<CardFace card={card} />} />
                </div>
              ))}
              <details style={{ margin: '16px 0' }}>
                <summary>Locations</summary>
                {secret?.isSpy ? <Places spyId={uid} /> : <div className="locations-list">{LOCATIONS.map((l) => <span key={l.name}>{l.name}</span>)}</div>}
              </details>
              <h3>Who's the spy? ({Object.keys(votes).length}/{players.length})</h3>
              {room.settings.tied && <ErrorText>Tie. Vote again.</ErrorText>}
              <VoteGrid players={players.filter((p) => p.id !== uid)} selectedId={votes[uid]} onVote={(id) => vote(uid, id)} />
              {isHost && players.filter((p) => p.id.startsWith('local-') && !votes[p.id]).map((p) => (
                <div key={p.id} style={{ marginTop: 16 }}>
                  <p className="hg-note">Vote for {p.name} (no phone):</p>
                  <VoteGrid players={players.filter((o) => o.id !== p.id)} onVote={(id) => vote(p.id, id)} />
                </div>
              ))}
              {isHost && <Button wide disabled={!Object.keys(votes).length} onClick={resolveVote} style={{ marginTop: 16 }}>Reveal result</Button>}
            </>
          )}
          <ErrorText>{error}</ErrorText>
          <Button ghost wide onClick={leave} style={{ marginTop: 16 }}>Leave room</Button>
        </section>
      </main>
    );
  }

  const result = room.settings.result;
  return (
    <main>{Header}
      <section className="center">
        <div className="hg-eyebrow">Round over</div>
        {result && (
          <>
            <h2>{result.winner === 'group' ? 'The group wins' : result.spies.length > 1 ? 'The spies win' : 'The spy wins'}</h2>
            <p>The location was <b>{result.location}</b>.</p>
            <p>{result.spies.length > 1 ? 'Spies' : 'Spy'}: <b>{result.spies.join(', ')}</b></p>
            {result.accused && <p className="hg-note">{result.accused} was innocent.</p>}
            {result.guess && <p className="hg-note">The spy guessed {result.guess}.</p>}
          </>
        )}
        {isHost && <Button onClick={() => resetToLobby('spyfall', code, [], {}).catch(fail)} style={{ marginTop: 16 }}>Back to lobby</Button>}{' '}
        <Button ghost onClick={leave} style={{ marginTop: 10 }}>Leave room</Button>
        <ErrorText>{error}</ErrorText>
      </section>
    </main>
  );
}
