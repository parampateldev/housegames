export type Team = 'A' | 'B';
type Member = { id: string; team?: Team };

/**
 * Next in line on `team`, given who last went FOR THAT TEAM. Teams alternate,
 * so the previous turn's player is always on the other side.
 */
export function nextOnTeam(players: Member[], team: Team, lastId: string | undefined): string {
  const members = players.filter((p) => p.team === team);
  const idx = members.findIndex((p) => p.id === lastId);
  return members[(idx + 1) % members.length]?.id ?? '';
}

export const bothTeamsHave = (players: Member[], n: number) =>
  (['A', 'B'] as const).every((team) => players.filter((p) => p.team === team).length >= n);
