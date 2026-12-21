type Member = { id: string; name: string; team?: 'A' | 'B'; score?: number };
const TEAMS = ['A', 'B'] as const;

/** Both teams side by side. Players switch themselves; the host can move anyone, or shuffle everybody. */
export function TeamRoster({
  players, hostId, uid, isHost, scores, onTeam,
}: {
  players: Member[];
  hostId: string;
  uid: string;
  isHost: boolean;
  scores?: { A: number; B: number };
  onTeam: (id: string, team: 'A' | 'B') => void;
}) {
  function shuffle() {
    const order = players.map((p) => ({ id: p.id, key: Math.random() })).sort((a, b) => a.key - b.key);
    order.forEach((p, i) => onTeam(p.id, TEAMS[i % 2]));
  }
  return (
    <>
      <div className="hg-teams">
        {TEAMS.map((team) => {
          const members = players.filter((p) => p.team === team);
          return (
            <section key={team} className={`hg-team ${team}`}>
              <h3>Team {team} ({members.length}){scores && <b>{scores[team]}</b>}</h3>
              <ul>
                {members.map((p) => (
                  <li key={p.id}>
                    <span>{p.name}{p.id === hostId ? ' (host)' : ''}{p.score ? ` · ${p.score}` : ''}</span>
                    {(isHost || p.id === uid) && (
                      <button type="button" className="hg-mini-btn" aria-label={`Move ${p.name} to Team ${team === 'A' ? 'B' : 'A'}`} onClick={() => onTeam(p.id, team === 'A' ? 'B' : 'A')}>Switch</button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
      {isHost && players.length > 3 && <button type="button" className="hg-mini-btn" onClick={shuffle}>Shuffle teams</button>}
    </>
  );
}
