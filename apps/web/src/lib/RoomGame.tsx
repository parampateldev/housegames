import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Button, Card, ErrorText, Field, HelpModal, PlayerList, PlayerManager, QR, RoomHeader, TeamRoster, TextInput,
} from '@ui/index';
import {
  addLocalPlayer, commit, createRoom, isValidRoomCode, joinRoom, leaveRoom, makeHost, randomRoomCode, removePlayer,
  resetToLobby, watchMySecret, watchRoom, type BaseRoom,
} from '@fb/index';
import { RequireIdentity } from '../auth/RequireIdentity';
import { reloadIfUpdated } from './update';
import './room-game.css';

export type Seat = { id: string; name: string; team?: 'A' | 'B'; score?: number };
export type Room<S, P extends Seat> = BaseRoom<S, P> & { votes?: Record<string, string> };

/** Everything a game's screens need. */
export type Table<S, P extends Seat> = {
  uid: string;
  code: string;
  room: Room<S, P>;
  settings: S;
  players: P[];
  isHost: boolean;
  /** Takes the promise of any action and shows its error, if it has one. */
  run: (action: Promise<unknown>) => void;
  /**
   * Writes several places at once, all or nothing. Keys are paths inside the
   * room ('phase', 'players/UID/score'), or 'secret/UID/...' for what only
   * that player and the host may read.
   */
  write: (patch: Record<string, unknown>) => Promise<void>;
};

export type GameSpec<S, P extends Seat> = {
  ns: string;
  slug: string;
  title: string;
  eyebrow: string;
  lead: string;
  rules: ReactNode;
  minPlayers: number;
  settings: S;
  /** A new player's starting state, given the room they walk into (null when creating it). */
  seat: (room: Room<S, P> | null) => Omit<P, 'id' | 'name'>;
  teams?: boolean;
  canStart?: (players: P[]) => boolean;
  start: (table: Table<S, P>) => Promise<unknown>;
  Options?: ComponentType<{ table: Table<S, P> }>;
  Play: ComponentType<{ table: Table<S, P> }>;
  /** Optional big-screen view for screen sharing. Read only: it never writes. */
  Board?: ComponentType<{ board: Board<S, P> }>;
  /** Optional recap shown at the top of the lobby, e.g. after the host ends a game. */
  Recap?: ComponentType<{ table: Table<S, P> }>;
};

/** What a board may see: only what is public in the room. */
export type Board<S, P extends Seat> = { code: string; room: Room<S, P>; settings: S; players: P[] };

/** A player's secret, live. Pass null to watch nothing. */
export function useSecret<T>(ns: string, code: string, uid: string | null): T | null {
  const [secret, setSecret] = useState<T | null>(null);
  useEffect(() => {
    setSecret(null);
    return uid ? watchMySecret<T>(ns, code, uid, setSecret) : undefined;
  }, [ns, code, uid]);
  return secret;
}

/** Hosting, joining, the lobby and leaving, the same for every game. The game itself is the spec. */
export function RoomGame<S, P extends Seat>({ spec }: { spec: GameSpec<S, P> }) {
  return <div className="rg"><RequireIdentity>{({ uid, name }) => <Screens spec={spec} uid={uid} name={name} />}</RequireIdentity></div>;
}

function Screens<S, P extends Seat>({ spec, uid, name }: { spec: GameSpec<S, P>; uid: string; name: string }) {
  const { ns, slug, title, Options, Play } = spec;
  const nav = useNavigate();
  const { code: urlCode } = useParams();
  const onBoard = new URLSearchParams(useLocation().search).has('board');
  const [showQR, setShowQR] = useState(false);
  const code = urlCode && isValidRoomCode(urlCode.toUpperCase()) ? urlCode.toUpperCase() : '';
  const [room, setRoom] = useState<Room<S, P> | null | undefined>(undefined);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  const run = (action: Promise<unknown>) => {
    setError('');
    action.catch((e) => setError(e instanceof Error ? e.message : String(e)));
  };

  useEffect(() => {
    setRoom(undefined);
    return code ? watchRoom<Room<S, P>>(ns, code, setRoom, setError) : undefined;
  }, [ns, code]);

  const newSeat = (id: string, seatName: string, r: Room<S, P> | null) => ({ ...spec.seat(r), id, name: seatName }) as P;

  async function host() {
    const fresh = randomRoomCode();
    await createRoom<S, P>(ns, fresh, uid, newSeat(uid, name, null), spec.settings);
    nav(`/${slug}/${fresh}`);
  }
  async function join(raw: string) {
    const target = raw.trim().toUpperCase();
    if (!isValidRoomCode(target)) throw new Error("That room code doesn't look right");
    await joinRoom<P>(ns, target, newSeat(uid, name, null), (r) => spec.seat(r as Room<S, P>) as Partial<P>);
    nav(`/${slug}/${target}`);
  }
  function leave() {
    if (room?.players?.[uid]) run(leaveRoom(ns, code, uid, [`${ns}/secrets/${code}/${uid}`]));
    nav(`/${slug}`);
  }

  // Between rounds is a safe moment to move to a newer build: the room lives in
  // the database, and a reload puts this player straight back in their seat.
  const phase = room?.phase;
  useEffect(() => { if (phase) reloadIfUpdated(); }, [phase]);

  const seated = Boolean(room?.players?.[uid]);
  const isHost = room?.hostId === uid;
  const players = Object.values(room?.players ?? {}).filter((p) => p?.id && p.name);

  const Header = (
    <header className="rg-header">
      <Link to="/">{title}</Link>
      <div>
        <HelpModal title={title}><ol>{spec.rules}</ol></HelpModal>
        {seated && isHost && spec.Board && !onBoard && <Button small ghost onClick={() => window.open(`${location.pathname}?board=1`, '_blank')}>Board</Button>}
        {seated && isHost && room?.phase !== 'lobby' && !onBoard && <Button small ghost onClick={() => run(resetToLobby(ns, code, [], {}))}>End game</Button>}
        {seated && !onBoard && <Button small ghost onClick={leave}>Leave</Button>}
      </div>
    </header>
  );

  if (!code) {
    return (
      <main>{Header}
        <section className="hero">
          <div className="hg-eyebrow">{spec.eyebrow}</div>
          <h1 className="hg-headline">{title}</h1>
          <p className="hg-lead">{spec.lead}</p>
          <div className="rg-row"><Button onClick={() => run(host())}>Host a game</Button></div>
          <form className="rg-row" onSubmit={(e) => { e.preventDefault(); run(join(draft)); }}>
            <TextInput aria-label="Room code" placeholder="Room code" value={draft} onChange={(e) => setDraft(e.target.value.toUpperCase())} maxLength={5} style={{ width: 130 }} />
            <Button ghost type="submit">Join</Button>
          </form>
          <ErrorText>{error}</ErrorText>
        </section>
      </main>
    );
  }

  if (!room) {
    return (
      <main>{Header}
        <Card>
          {room === undefined && !error ? <p>Joining {code}...</p> : (
            <>
              <h2>Room {code} is closed</h2>
              <Button wide onClick={() => nav(`/${slug}`)}>Back</Button>
            </>
          )}
          <ErrorText>{error}</ErrorText>
        </Card>
      </main>
    );
  }

  const shareUrl = `${location.origin}/housegames/${slug}/${code}`;
    if (onBoard && spec.Board) {
    const { Board: View } = spec;
    return (
      <main className="rg-board">
        <aside className="rg-board-join">
          <div className="hg-eyebrow">{title}</div>
          <div className="rg-board-code">{code}</div>
          <QR url={shareUrl} size={200} />
          <small>{shareUrl.replace(/^https?:\/\//, '')}</small>
        </aside>
        <section className="rg-board-main">
          <View board={{ code, room, settings: room.settings ?? spec.settings, players }} />
        </section>
      </main>
    );
  }

  if (!seated) {
    return (
      <main>{Header}
        <Card>
          <div className="hg-eyebrow">Room {code}</div>
          <h2>{players.length} in the room</h2>
          <Button wide onClick={() => run(join(code))}>Join as {name}</Button>
          <ErrorText>{error}</ErrorText>
        </Card>
      </main>
    );
  }

  const table: Table<S, P> = {
    uid, code, room, settings: room.settings ?? spec.settings, players, isHost, run,
    write: (patch) => commit(ns, Object.fromEntries(Object.entries(patch).map(([key, value]) => (
      key.startsWith('secret/') ? [`secrets/${code}/${key.slice(7)}`, value] : [`rooms/${code}/${key}`, value]
    )))),
  };
  const Manager = (
    <PlayerManager
      players={players}
      hostId={room.hostId}
      isHost={isHost}
      onMakeHost={(id) => run(makeHost(ns, code, uid, id))}
      onRemove={(id) => run(removePlayer(ns, code, uid, id))}
      onAddLocal={(seatName) => run(addLocalPlayer<P>(ns, code, uid, seatName, (id, n) => newSeat(id, n, room)))}
      onRename={(id, n) => run(table.write({ [`players/${id}/name`]: n }))}
    />
  );

  if (room.phase !== 'lobby') {
    return (
      <main>{Header}
        <section className="rg-play">
          <div className="rg-code">
            <span>Room <b>{code}</b></span>
            <button type="button" className="hg-mini-btn" onClick={() => setShowQR((v) => !v)}>{showQR ? 'Hide QR' : 'QR code'}</button>
          </div>
          {showQR && <div className="rg-qr"><QR url={shareUrl} size={220} /></div>}
          <Play table={table} />
          <ErrorText>{error}</ErrorText>
          {Manager}
        </section>
      </main>
    );
  }

  const short = spec.minPlayers - players.length;
  return (
    <main>{Header}
      <Card>
        <RoomHeader gameLabel={title} code={code} shareUrl={shareUrl} />
        {spec.Recap && <spec.Recap table={table} />}
        {spec.teams
          ? <TeamRoster players={players} hostId={room.hostId} uid={uid} isHost={isHost} onTeam={(id, team) => run(table.write({ [`players/${id}/team`]: team }))} />
          : <><h3>Players ({players.length})</h3><PlayerList players={players} hostId={room.hostId} /></>}
        {Manager}
        {isHost && Options && <Options table={table} />}
        {isHost ? (
          <Button wide disabled={short > 0 || (spec.canStart && !spec.canStart(players))} onClick={() => run(spec.start(table))} style={{ marginTop: 16 }}>
            {short > 0 ? `Need ${short} more` : 'Start game'}
          </Button>
        ) : <p className="hg-note">Waiting for the host to start...</p>}
        <ErrorText>{error}</ErrorText>
      </Card>
    </main>
  );
}
