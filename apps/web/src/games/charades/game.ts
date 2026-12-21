export type Phase = 'lobby' | 'acting' | 'roundEnd';
export type Player = { id: string; name: string; team?: 'A' | 'B'; score?: number };

export { nextOnTeam as nextActor } from '../../lib/teams';

export function teamScores(players: Player[]): { A: number; B: number } {
  const total = (team: 'A' | 'B') => players.filter((p) => p.team === team).reduce((sum, p) => sum + (p.score ?? 0), 0);
  return { A: total('A'), B: total('B') };
}

export function otherTeam(team: 'A' | 'B'): 'A' | 'B' {
  return team === 'A' ? 'B' : 'A';
}
