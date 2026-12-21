import { nextOnTeam, type Team } from '../../lib/teams';

export type Player = { id: string; name: string; team: Team; ready?: boolean };
export type Settings = {
  slipsEach: number;
  seconds: number;
  round: number; // 1 to 3
  team: Team;
  giverId: string;
  /** Goes up with every slip, so a double tap can't count twice. */
  step: number;
  left: number;
  got: number;
  scores: { A: number; B: number };
  last?: { A?: string; B?: string };
  lastTurn?: { name: string; got: number };
  endsAt?: number;
};
/** Host-only. `left` is what's still in the bowl this round, the top slip is the one being guessed. */
export type Bowl = { all: string[]; left?: string[] };

export const ROUNDS = ['Describe it', 'One word only', 'Act it out'];

export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Takes the top slip out if they got it, or puts it at the bottom if they skipped. */
export function playSlip(left: string[], got: boolean): string[] {
  return got ? left.slice(1) : [...left.slice(1), left[0]];
}

/** Hands over to the next person on the other team. */
export function nextTurn(s: Settings, players: Player[]): Settings {
  const team: Team = s.team === 'A' ? 'B' : 'A';
  const giverId = nextOnTeam(players, team, s.last?.[team]);
  const { endsAt, ...rest } = s;
  return { ...rest, team, giverId, got: 0, last: { ...s.last, [team]: giverId } };
}
