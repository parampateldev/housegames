import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Button, Card, Field, TextInput, ErrorText, PlayerList, VoteGrid, RoomHeader, PlayerManager, HelpModal } from '@ui/index';
import { RequireIdentity } from '../../auth/RequireIdentity';
import { randomRoomCode, isValidRoomCode, makeHost, addLocalPlayer, resetToLobby } from '@fb/index';
import {
  createSHRoom, joinSHRoom, watchSHRoom, startGame, nominateChancellor, submitChoice, watchVotes,
  clearVotes, resolveVote, presidentDiscard, chancellorDiscard, execute, skipGovernment, leaveSHRoom, kickSHPlayer,
  watchMyRole, watchMyDraw, investigate, endPeek, specialElection, proposeVeto, answerVeto, type SHRoom, type SHRoleSecret,
} from './firebase';
import { powerFor, termLimited, VETO_AT, type Policy } from './game';

const POWER_LABEL: Record<string, string> = { investigate: 'Investigate a player', peek: 'Peek at the top 3', specialElection: 'Pick the next President', execute: 'Execute a player' };
const POWER_SHORT: Record<string, string> = { investigate: 'Investigate', peek: 'Peek', specialElection: 'Election', execute: 'Execute' };
import { useHostStep } from '../../lib/useHostStep';
import './secret-hitler.css';

const CODE_LENGTH = 5;

export default function SecretHitlerGame() {
  return (
    <div className="sh">
      <RequireIdentity>{(identity) => <SHApp uid={identity.uid} name={identity.name} />}</RequireIdentity>
    </div>
  );
}

function SHApp({ uid, name }: { uid: string; name: string }) {
  const nav = useNavigate();
  const { code: urlCode } = useParams();
  const startCode = urlCode && isValidRoomCode(urlCode.toUpperCase(), CODE_LENGTH) ? urlCode.toUpperCase() : '';

  const [screen, setScreen] = useState<'choose' | 'joinForm' | 'room'>(startCode ? 'room' : 'choose');
  const [code, setCode] = useState(startCode);
  const [room, setRoom] = useState<SHRoom | null>(null);
  const [error, setError] = useState('');
  const [role, setRole] = useState<SHRoleSecret | null>(null);
  const [draw, setDraw] = useState<SHRoleSecret | null>(null);
  const [localDraw, setLocalDraw] = useState<SHRoleSecret | null>(null);
  const [votes, setVotes] = useState<Record<string, string>>({});
  const [nomineePick, setNomineePick] = useState('');

  const isHost = room?.hostId === uid;
  const share = code ? `${location.origin}/housegames/secret-hitler/${code}` : '';
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

  useEffect(() => {
    if (screen !== 'room' || !code) return;
    return watchSHRoom(code, (r) => { setRoom(r); if (!r) setError('Room not found'); }, setError);
  }, [screen, code]);

  useEffect(() => {
    if (!code || !room?.players?.[uid]) return;
    return watchMyRole(code, uid, setRole);
  }, [code, uid, room?.players?.[uid]]);

  useEffect(() => {
    if (!code) return;
    return watchMyDraw(code, uid, setDraw);
  }, [code, uid, room?.phase]);

  // The host reads the legislative draw for a president/chancellor who has
  // no device of their own, so their turn doesn't permanently stall the game.
  const actingLocalUid = room && room.phase !== 'legislativeChancellor' && room.phase !== 'lobby' && room.settings.presidentId?.startsWith('local-')
    ? room.settings.presidentId
    : room?.phase === 'legislativeChancellor' && room.settings.chancellorId?.startsWith('local-')
      ? room.settings.chancellorId
      : null;
  useEffect(() => {
    if (!code || !isHost || !actingLocalUid) { setLocalDraw(null); return; }
    return watchMyDraw(code, actingLocalUid, setLocalDraw);
  }, [code, isHost, actingLocalUid]);

  useEffect(() => {
    if (!code) return;
    return watchVotes(code, setVotes);
  }, [code]);

  // A phoneless president's investigation result, for the host to read out.
  const [localSeen, setLocalSeen] = useState<SHRoleSecret | null>(null);
  const lastBy = room?.settings.lastInvestigation?.by;
  useEffect(() => {
    if (!code || !isHost || !lastBy?.startsWith('local-')) { setLocalSeen(null); return; }
    return watchMyRole(code, lastBy, setLocalSeen);
  }, [code, isHost, lastBy]);

  // Host reactively resolves each step once the acting player(s) have submitted.
  let step: (() => Promise<unknown>) | null = null;
  if (isHost && room && room.phase !== 'lobby' && room.phase !== 'gameOver') {
    const { presidentId, chancellorId, chancellorNomineeId } = room.settings;
    const here = (id: string | null | undefined) => Boolean(id && room.players[id]?.alive);
    const alive = Object.values(room.players).filter((p) => p.alive);
    const actor = room.phase === 'legislativeChancellor' ? chancellorId! : presidentId;
    const choice = votes[actor];
    if (!here(presidentId) || (room.phase === 'vote' && !here(chancellorNomineeId)) || (room.phase === 'legislativeChancellor' && !here(chancellorId))) {
      step = () => skipGovernment(code);
    } else if (room.phase === 'vote') {
      if (alive.every((p) => votes[p.id])) {
        const cast = Object.fromEntries(alive.map((p) => [p.id, votes[p.id] as 'ja' | 'nein']));
        step = () => clearVotes(code, alive.map((p) => p.id)).then(() => resolveVote(code, cast));
      }
    } else if (choice !== undefined) {
      const act = {
        nominate: () => nominateChancellor(code, choice),
        legislativePresident: () => presidentDiscard(code, presidentId, Number(choice)),
        legislativeChancellor: () => (choice === 'veto' ? proposeVeto(code) : chancellorDiscard(code, chancellorId!, Number(choice))),
        veto: () => answerVeto(code, choice === 'yes'),
        investigate: () => investigate(code, choice),
        peek: () => endPeek(code),
        specialElection: () => specialElection(code, choice),
        execute: () => execute(code, choice),
      }[room.phase];
      step = () => clearVotes(code, [actor]).then(act);
    }
  }
  useHostStep(step);

  async function host() {
    setError('');
    const c = randomRoomCode(CODE_LENGTH);
    try { await createSHRoom(c, uid, name); setCode(c); nav(`/secret-hitler/${c}`); setScreen('room'); } catch (e) { fail(e); }
  }
  async function joinWithCode(rawCode: string) {
    const c = rawCode.toUpperCase();
    if (!isValidRoomCode(c, CODE_LENGTH)) return setError("That room code doesn't look right");
    setError('');
    try { await joinSHRoom(c, uid, name); setCode(c); nav(`/secret-hitler/${c}`); setScreen('room'); } catch (e) { fail(e); }
  }
  function leave() {
    if (room?.players?.[uid]) leaveSHRoom(code, uid).catch(() => {});
    setRoom(null); setCode(''); nav('/secret-hitler'); setScreen('choose');
  }

  const Header = (
    <header style={{ padding: '22px clamp(18px,5vw,72px)', display: 'flex', justifyContent: 'space-between' }}>
      <Link to="/" style={{ fontWeight: 700, textDecoration: 'none', color: 'inherit', textTransform: 'uppercase', letterSpacing: '.14em', fontSize: 12 }}>Secret Hitler</Link>
      <div style={{ display: 'flex', gap: 8 }}>
        <HelpModal title="Secret Hitler">
          <ol>
            <li><b>Every player is secretly Liberal or Fascist</b>, and one Fascist is secretly Hitler. At 5 to 6 players, Hitler knows who the other Fascists are. At 7 or more, Hitler does not.</li>
            <li><b>Nominate a government.</b> Each round, a President nominates a Chancellor, then everyone votes yes or no on the pair.</li>
            <li><b>Enact a policy.</b> If elected, the President draws 3 policy tiles, discards 1, and passes 2 to the Chancellor, who discards 1 and enacts the last one, publicly, as a Liberal or Fascist policy.</li>
            <li><b>Presidential powers.</b> Some Fascist policies hand the President a power, shown on the track. With 5 to 6 players: peek at the top 3 policies after the 3rd. With 7 to 8: investigate a player's party after the 2nd, and pick the next President after the 3rd. With 9 to 10: investigate after the 1st and 2nd, and pick the next President after the 3rd.</li>
            <li><b>The bullet.</b> After the 4th and 5th Fascist policies, the President must execute one player.</li>
            <li><b>Veto.</b> Once 5 Fascist policies are down, the Chancellor may ask to throw out both cards. If the President agrees, nothing is enacted and the election tracker moves one step.</li>
            <li><b>Three failed elections in a row</b> force the top policy to be enacted automatically, and play continues.</li>
            <li><b>Win it.</b> Liberals win by enacting 5 Liberal policies, or by assassinating Hitler. Fascists win by enacting 6 Fascist policies, or by getting Hitler elected Chancellor after 3 Fascist policies are already in play.</li>
          </ol>
        </HelpModal>
        {code && <Button small ghost onClick={leave}>Leave</Button>}
      </div>
    </header>
  );

  if (screen === 'choose') {
    return (
      <main>{Header}
        <section className="hero">
          <div className="hg-eyebrow">Elect governments. Enact policy. Trust no one.</div>
          <h1 className="hg-headline">Secret<br /><em>Hitler.</em></h1>
          <p className="hg-lead">Liberals and fascists share the table. One fascist is secretly Hitler. 5-10 players.</p>
          <div className="actions">
            <Button onClick={host}>Host a game</Button>
            <Button ghost onClick={() => setScreen('joinForm')}>Join with code</Button>
          </div>
        </section>
      </main>
    );
  }

  if (screen === 'joinForm') {
    return (
      <main>{Header}
        <Card>
          <button className="hg-back" onClick={() => setScreen('choose')}>← Back</button>
          <h2>Join a room</h2>
          <Field label="Room code"><TextInput value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={CODE_LENGTH} /></Field>
          <Button wide onClick={() => joinWithCode(code)} style={{ marginTop: 18 }}>Join game</Button>
          <ErrorText>{error}</ErrorText>
        </Card>
      </main>
    );
  }

  if (!room) return <main>{Header}<div className="loader">Joining {code}...</div><ErrorText>{error}</ErrorText></main>;

  if (!room.players?.[uid]) {
    return (
      <main>{Header}
        <Card>
          <div className="hg-eyebrow">Room {code}</div>
          <h2>Join this game?</h2>
          <Button wide onClick={() => joinWithCode(code)} style={{ marginTop: 18 }}>Join as {name}</Button>
          <ErrorText>{error}</ErrorText>
        </Card>
      </main>
    );
  }

  const players = Object.values(room.players || {});
  const boardSize = room.settings.playerOrder?.length || players.length;
  const PolicyTrack = (
    <>
      <div className="policy-track liberal">{Array.from({ length: 5 }).map((_, i) => <div key={i} className={'slot' + (i < room.settings.liberalPolicies ? ' filled' : '')}>{i < room.settings.liberalPolicies ? '✓' : ''}</div>)}</div>
      <div className="policy-track fascist">{Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className={'slot' + (i < room.settings.fascistPolicies ? ' filled' : '')} title={POWER_LABEL[powerFor(boardSize, i + 1) ?? ''] ?? ''}>
          {i < room.settings.fascistPolicies ? '✓' : <small>{POWER_SHORT[powerFor(boardSize, i + 1) ?? ''] ?? ''}</small>}
        </div>
      ))}</div>
      <div className="status-row">
        <span className="hg-note">Election tracker</span>
        <div className="tracker-dots">{[0, 1, 2].map((i) => <span key={i} className={i < room.settings.electionTracker ? 'on' : ''} />)}</div>
      </div>
    </>
  );

  if (room.phase === 'lobby') {
    return (
      <main>{Header}
        <RoomHeader gameLabel="Secret Hitler" code={code} shareUrl={share} />
        <Card>
          <h2>Lobby</h2>
          <PlayerList players={players} hostId={room.hostId} />
          <PlayerManager
            players={players}
            hostId={room.hostId}
            isHost={isHost}
            onMakeHost={(target) => makeHost('secretHitler', code, uid, target).catch(fail)}
            onRemove={(target) => kickSHPlayer(code, uid, target).catch(fail)}
            onAddLocal={(n) => addLocalPlayer('secretHitler', code, uid, n, (id, nm) => ({ id, name: nm, alive: true })).catch(fail)}
          />
          {isHost ? (
            <Button wide disabled={players.length < 5 || players.length > 10} onClick={() => startGame(code, uid).catch(fail)} style={{ marginTop: 18 }}>
              {players.length < 5 ? `Need ${5 - players.length} more` : players.length > 10 ? 'Too many players (max 10)' : 'Start game'}
            </Button>
          ) : <p className="hg-note">Waiting for the host to start ({players.length}/5-10 players)...</p>}
          <ErrorText>{error}</ErrorText>
        </Card>
      </main>
    );
  }

  if (room.phase === 'gameOver') {
    return (
      <main>{Header}
        <div className={'role-banner ' + (room.settings.winner ?? '')}>
          <div className="hg-eyebrow" style={{ color: '#fff' }}>Game over</div>
          <h2>{room.settings.winner === 'liberal' ? 'Liberals win.' : 'Fascists win.'}</h2>
        </div>
        {PolicyTrack}
        <PlayerList players={players} hostId={room.hostId} rightSlot={(p) => ({ hitler: 'Hitler', fascist: 'Fascist', liberal: 'Liberal' }[room.settings.finalRoles?.[p.id] ?? 'liberal'])} />
        {isHost && <Button onClick={() => resetToLobby('secretHitler', code, players.map((p) => p.id), { alive: true }).catch(fail)} style={{ marginTop: 16 }}>Play again</Button>}
      </main>
    );
  }

  const limited = termLimited(players.filter((p) => p.alive).length, room.settings.lastPresidentId, room.settings.lastChancellorId);
  const president = players.find((p) => p.id === room.settings.presidentId);
  const chancellorNominee = players.find((p) => p.id === room.settings.chancellorNomineeId);
  const chancellor = players.find((p) => p.id === room.settings.chancellorId);
  const presidentLocal = isHost && room.settings.presidentId?.startsWith('local-');
  // The player acting as president here: themselves, or the host for someone with no phone.
  const presidentHere = uid === room.settings.presidentId || presidentLocal;
  const forLocal = uid === room.settings.presidentId ? '' : ` for ${president?.name} (no phone)`;
  const presidentSecret = uid === room.settings.presidentId ? draw : localDraw;
  const canVeto = room.settings.fascistPolicies >= VETO_AT && !room.settings.vetoRefused;
  const finding = room.settings.lastInvestigation;
  const found = finding && (finding.by === uid || (isHost && finding.by.startsWith('local-')))
    ? (finding.by === uid ? role : localSeen)?.seen?.[finding.target] : undefined;

  return (
    <main>{Header}
      <section style={{ maxWidth: 640, margin: '4vh auto', padding: '0 18px' }}>
        <div className="hg-eyebrow">Room {code}</div>
        {PolicyTrack}
        {room.settings.lastExecuted && <p className="hg-note">Executed: {players.find((p) => p.id === room.settings.lastExecuted)?.name}</p>}
        {room.settings.lastEnacted && <p className="hg-note">Last enacted: {room.settings.lastEnacted}</p>}
        {finding && room.phase === 'nominate' && (
          <p className="hg-note">
            {players.find((p) => p.id === finding.by)?.name} investigated {players.find((p) => p.id === finding.target)?.name}
            {found && <>: <b>{found === 'liberal' ? 'Liberal' : 'Fascist'}</b></>}
          </p>
        )}

        {role && (
          <details style={{ margin: '14px 0' }}>
            <summary>Your role</summary>
            <div className={'role-banner ' + role.role}>
              <h2>{role.role === 'hitler' ? 'Hitler' : role.role[0].toUpperCase() + role.role.slice(1)}</h2>
              {/* Firebase drops empty-array fields on write, so a Liberal's (or 7+-player Hitler's)
                  teammates comes back as undefined, not []. Never assume an array field survived. */}
              {(role.teammates?.length ?? 0) > 0 && <p>You know: {role.teammates!.join(', ')}</p>}
              {Object.entries(role.seen ?? {}).map(([id, party]) => <p key={id}>You investigated {players.find((p) => p.id === id)?.name ?? 'someone who left'}: {party === 'liberal' ? 'Liberal' : 'Fascist'}</p>)}
            </div>
          </details>
        )}

        {room.phase === 'nominate' && (
          uid === room.settings.presidentId ? (
            <Card>
              <h3>President: nominate a chancellor</h3>
              <select value={nomineePick} onChange={(e) => setNomineePick(e.target.value)} style={{ width: '100%', padding: 12, margin: '10px 0' }}>
                <option value="">Choose...</option>
                {players.filter((p) => p.id !== uid && p.alive && !limited.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <Button wide disabled={!nomineePick} onClick={() => submitChoice(code, uid, nomineePick).catch(fail)}>Nominate</Button>
            </Card>
          ) : isHost && room.settings.presidentId?.startsWith('local-') ? (
            <Card>
              <h3>Nominate for {president?.name} (no phone)</h3>
              <select value={nomineePick} onChange={(e) => setNomineePick(e.target.value)} style={{ width: '100%', padding: 12, margin: '10px 0' }}>
                <option value="">Choose...</option>
                {players.filter((p) => p.id !== room.settings.presidentId && p.alive && !limited.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <Button wide disabled={!nomineePick} onClick={() => submitChoice(code, room.settings.presidentId, nomineePick).catch(fail)}>Nominate</Button>
            </Card>
          ) : <p className="hg-note">{president?.name} is nominating a chancellor...</p>
        )}

        {room.phase === 'vote' && (
          <>
            {!room.players[uid].alive ? <p className="hg-note">The others are voting.</p> : votes[uid] ? <p className="hg-note">Vote cast. Waiting on others...</p> : (
              <Card>
                <h3>Vote: {president?.name} &amp; {chancellorNominee?.name}</h3>
                <div className="actions">
                  <Button onClick={() => submitChoice(code, uid, 'ja').catch(fail)}>Ja!</Button>
                  <Button ghost onClick={() => submitChoice(code, uid, 'nein').catch(fail)}>Nein.</Button>
                </div>
              </Card>
            )}
            {isHost && players.filter((p) => p.alive && p.id.startsWith('local-') && !votes[p.id]).map((p) => (
              <Card key={p.id}>
                <h3>Vote for {p.name} (no phone)</h3>
                <div className="actions">
                  <Button onClick={() => submitChoice(code, p.id, 'ja').catch(fail)}>Ja!</Button>
                  <Button ghost onClick={() => submitChoice(code, p.id, 'nein').catch(fail)}>Nein.</Button>
                </div>
              </Card>
            ))}
          </>
        )}

        {room.phase === 'legislativePresident' && (
          uid === room.settings.presidentId && draw?.cards ? (
            <Card>
              <h3>Discard one policy</h3>
              <div className="card-row">
                {draw.cards.map((c, i) => <button key={i} className={'policy-card ' + c} onClick={() => submitChoice(code, uid, String(i)).catch(fail)}>{c}</button>)}
              </div>
            </Card>
          ) : isHost && room.settings.presidentId?.startsWith('local-') && localDraw?.cards ? (
            <Card>
              <h3>Discard one policy for {president?.name} (no phone)</h3>
              <div className="card-row">
                {localDraw.cards.map((c, i) => <button key={i} className={'policy-card ' + c} onClick={() => submitChoice(code, actingLocalUid!, String(i)).catch(fail)}>{c}</button>)}
              </div>
            </Card>
          ) : <p className="hg-note">{president?.name} is examining policies...</p>
        )}

        {room.phase === 'legislativeChancellor' && (
          uid === room.settings.chancellorId && draw?.cards ? (
            <Card>
              <h3>Discard one, enact the other</h3>
              <div className="card-row">
                {draw.cards.map((c, i) => <button key={i} className={'policy-card ' + c} onClick={() => submitChoice(code, uid, String(i)).catch(fail)}>{c}</button>)}
              </div>
              {canVeto && <Button wide ghost onClick={() => submitChoice(code, uid, 'veto').catch(fail)}>Propose a veto</Button>}
            </Card>
          ) : isHost && room.settings.chancellorId?.startsWith('local-') && localDraw?.cards ? (
            <Card>
              <h3>Discard one, enact the other, for {chancellor?.name} (no phone)</h3>
              <div className="card-row">
                {localDraw.cards.map((c, i) => <button key={i} className={'policy-card ' + c} onClick={() => submitChoice(code, actingLocalUid!, String(i)).catch(fail)}>{c}</button>)}
              </div>
              {canVeto && <Button wide ghost onClick={() => submitChoice(code, actingLocalUid!, 'veto').catch(fail)}>Propose a veto</Button>}
            </Card>
          ) : <p className="hg-note">{chancellor?.name} is enacting a policy...</p>
        )}

        {room.phase === 'veto' && (
          presidentHere ? (
            <Card>
              <h3>{chancellor?.name} wants to veto this agenda{forLocal}</h3>
              <div className="actions">
                <Button onClick={() => submitChoice(code, room.settings.presidentId, 'yes').catch(fail)}>Agree to veto</Button>
                <Button ghost onClick={() => submitChoice(code, room.settings.presidentId, 'no').catch(fail)}>Refuse</Button>
              </div>
            </Card>
          ) : <p className="hg-note">{chancellor?.name} asked for a veto. {president?.name} is deciding...</p>
        )}

        {room.phase === 'investigate' && (
          presidentHere ? (
            <Card>
              <h3>Investigate a player's party{forLocal}</h3>
              <VoteGrid
                players={players.filter((p) => p.alive && p.id !== room.settings.presidentId && !room.settings.investigated?.includes(p.id)).map((p) => ({ id: p.id, name: `Investigate ${p.name}` }))}
                onVote={(id) => submitChoice(code, room.settings.presidentId, id).catch(fail)}
              />
            </Card>
          ) : <p className="hg-note">{president?.name} is investigating someone...</p>
        )}

        {room.phase === 'peek' && (
          presidentHere ? (
            <Card>
              <h3>The next three policies{forLocal}</h3>
              <div className="card-row">{(presidentSecret?.peek ?? []).map((c, i) => <div key={i} className={'policy-card ' + c}>{c}</div>)}</div>
              <Button wide onClick={() => submitChoice(code, room.settings.presidentId, 'done').catch(fail)}>Done</Button>
            </Card>
          ) : <p className="hg-note">{president?.name} is looking at the next three policies...</p>
        )}

        {room.phase === 'specialElection' && (
          presidentHere ? (
            <Card>
              <h3>Pick the next President{forLocal}</h3>
              <VoteGrid
                players={players.filter((p) => p.alive && p.id !== room.settings.presidentId).map((p) => ({ id: p.id, name: `Make ${p.name} President` }))}
                onVote={(id) => submitChoice(code, room.settings.presidentId, id).catch(fail)}
              />
            </Card>
          ) : <p className="hg-note">{president?.name} is picking the next President...</p>
        )}

        {room.phase === 'execute' && (
          uid === room.settings.presidentId || (isHost && room.settings.presidentId.startsWith('local-')) ? (
            <Card>
              <h3>{uid === room.settings.presidentId ? 'Execute one player' : `Execute one player for ${president?.name} (no phone)`}</h3>
              <VoteGrid
                players={players.filter((p) => p.alive && p.id !== room.settings.presidentId).map((p) => ({ id: p.id, name: `Execute ${p.name}` }))}
                onVote={(id) => submitChoice(code, room.settings.presidentId, id).catch(fail)}
              />
            </Card>
          ) : <p className="hg-note">{president?.name} is choosing who to execute...</p>
        )}

        <details style={{ marginTop: 20 }}>
          <summary>Players</summary>
          <PlayerList players={players} hostId={room.hostId} />
        </details>
        <ErrorText>{error}</ErrorText>
      </section>
    </main>
  );
}
