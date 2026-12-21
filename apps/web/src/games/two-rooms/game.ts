import { shuffle } from '../fishbowl/game';

export type Role = 'President' | 'Bomber' | 'Blue Team' | 'Red Team' | 'Gambler';
export type Color = 'blue' | 'red' | 'grey';
export const COLOR: Record<Role, Color> = { President: 'blue', 'Blue Team': 'blue', Bomber: 'red', 'Red Team': 'red', Gambler: 'grey' };
export const ROUNDS = 3;
/** 3 minutes, then 2, then 1. */
export const minutes = (round: number) => ROUNDS + 1 - round;

/** Even teams, one President, one Bomber, and a Gambler to square an odd number. Rooms are a separate shuffle, so a room says nothing about a team. */
export function deal(ids: string[], rng: () => number = Math.random): { roles: Record<string, Role>; rooms: Record<string, 1 | 2> } {
  const pairs = Math.floor(ids.length / 2);
  const deck: Role[] = ['President', 'Bomber', ...Array<Role>(pairs - 1).fill('Blue Team'), ...Array<Role>(pairs - 1).fill('Red Team')];
  if (ids.length % 2) deck.push('Gambler');
  const roles = Object.fromEntries(shuffle(ids, rng).map((id, i) => [id, deck[i]]));
  const rooms = Object.fromEntries(shuffle(ids, rng).map((id, i) => [id, i % 2 ? 2 : 1] as const));
  return { roles, rooms };
}

/** How many people each room sends across after a round. Bigger crowds move more, early on. */
export function hostages(players: number, round: number): number {
  const byRound = players >= 22 ? [3, 2, 1] : players >= 11 ? [2, 1, 1] : [1, 1, 1];
  return byRound[round - 1];
}
