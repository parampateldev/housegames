import { lazy, type ComponentType } from 'react';

export type CardAccent = 'blue' | 'green' | 'yellow' | 'red';

export type GameEntry = {
  slug: string;
  label: string;
  tagline: string;
  minPlayers: number;
  /** The most it still plays well with, not a hard limit. */
  maxPlayers: number;
  icon: string; // Material Symbols Outlined ligature name
  accent: CardAccent;
  /** Database namespace, where it isn't the slug. */
  ns?: string;
} & ({ Component: ComponentType; href?: undefined } | { href: string; Component?: undefined }); // href: a game with a site of its own

export const GAMES: GameEntry[] = [
  {
    slug: 'empire',
    label: 'Empire',
    tagline: 'Capture rival leaders and absorb their empire.',
    minPlayers: 3,
    maxPlayers: 30,
    icon: 'public',
    accent: 'blue',
    Component: lazy(() => import('./empire')),
  },
  {
    slug: 'imposter',
    label: 'Imposter',
    tagline: 'Everyone gets a secret word, except the imposter.',
    minPlayers: 3,
    maxPlayers: 20,
    icon: 'person_search',
    accent: 'green',
    Component: lazy(() => import('./imposter')),
  },
  {
    slug: 'mafia',
    label: 'Mafia',
    tagline: 'A hidden minority hunts the town, night after night.',
    minPlayers: 4,
    maxPlayers: 30,
    icon: 'gavel',
    accent: 'yellow',
    Component: lazy(() => import('./mafia')),
  },
  {
    slug: 'werewolf',
    label: 'Werewolf',
    tagline: 'Root out the wolves before they pick off the village.',
    minPlayers: 4,
    maxPlayers: 30,
    icon: 'nightlight',
    accent: 'red',
    Component: lazy(() => import('./werewolf')),
  },
  {
    slug: 'secret-hitler',
    ns: 'secretHitler',
    label: 'Secret Hitler',
    tagline: 'Elect governments, enact policy, uncover the fascists.',
    minPlayers: 5,
    maxPlayers: 10,
    icon: 'how_to_vote',
    accent: 'blue',
    Component: lazy(() => import('./secret-hitler')),
  },
  {
    slug: 'spyfall',
    label: 'Spyfall',
    tagline: 'One player has no idea where everyone is.',
    minPlayers: 3,
    maxPlayers: 20,
    icon: 'travel_explore',
    accent: 'green',
    Component: lazy(() => import('./spyfall')),
  },
  {
    slug: 'codenames',
    label: 'Codenames',
    tagline: 'Give one-word clues to lead your team across the board.',
    minPlayers: 4,
    maxPlayers: 20,
    icon: 'extension',
    accent: 'yellow',
    Component: lazy(() => import('./codenames')),
  },
  {
    slug: 'pictionary',
    label: 'Pictionary',
    tagline: 'Draw it. No letters, no numbers, no talking.',
    minPlayers: 4,
    maxPlayers: 14,
    icon: 'draw',
    accent: 'red',
    Component: lazy(() => import('./pictionary')),
  },
  {
    slug: 'charades',
    label: 'Charades',
    tagline: 'Act it out. No props, no sound.',
    minPlayers: 4,
    maxPlayers: 30,
    icon: 'theater_comedy',
    accent: 'blue',
    Component: lazy(() => import('./charades')),
  },
  {
    slug: 'heads-up',
    ns: 'headsUp',
    label: 'Heads Up',
    tagline: 'Guess the word everyone else can see but you.',
    minPlayers: 3,
    maxPlayers: 14,
    icon: 'quiz',
    accent: 'green',
    Component: lazy(() => import('./heads-up')),
  },
  {
    slug: 'wavelength',
    label: 'Wavelength',
    tagline: 'Read your partner\'s mind across a hidden spectrum.',
    minPlayers: 4,
    maxPlayers: 14,
    icon: 'sensors',
    accent: 'yellow',
    Component: lazy(() => import('./wavelength')),
  },
  {
    slug: 'cards-against-humanity',
    ns: 'cah',
    label: 'Cards Against Humanity',
    tagline: 'Fill in the blank. The judge decides the winner.',
    minPlayers: 3,
    maxPlayers: 14,
    icon: 'style',
    accent: 'red',
    Component: lazy(() => import('./cah')),
  },
  {
    slug: 'fishbowl',
    label: 'Fishbowl',
    tagline: 'One bowl of words, three rounds: describe it, one word, act it out.',
    minPlayers: 4,
    maxPlayers: 30,
    icon: 'set_meal',
    accent: 'blue',
    Component: lazy(() => import('./fishbowl')),
  },
  {
    slug: 'two-rooms',
    ns: 'twoRooms',
    label: 'Two Rooms and a Boom',
    tagline: 'Two teams, two rooms. Keep the Bomber away from the President.',
    minPlayers: 6,
    maxPlayers: 30,
    icon: 'meeting_room',
    accent: 'red',
    Component: lazy(() => import('./two-rooms')),
  },
  {
    slug: 'assassin',
    label: 'Assassin',
    tagline: 'A secret target and a secret mission, all party long.',
    minPlayers: 5,
    maxPlayers: 50,
    icon: 'target',
    accent: 'yellow',
    Component: lazy(() => import('./assassin')),
  },
  {
    slug: 'herd',
    label: 'Herd Mentality',
    tagline: "Think like everybody else. Don't be the odd one out.",
    minPlayers: 4,
    maxPlayers: 30,
    icon: 'groups',
    accent: 'green',
    Component: lazy(() => import('./herd')),
  },
  {
    slug: 'most-likely',
    ns: 'mostLikely',
    label: 'Most Likely To',
    tagline: 'Everyone votes. Somebody gets the crown.',
    minPlayers: 4,
    maxPlayers: 40,
    icon: 'crown',
    accent: 'yellow',
    Component: lazy(() => import('./most-likely')),
  },
  {
    slug: 'bingo',
    label: 'Human Bingo',
    tagline: 'Find someone who... and fill your card.',
    minPlayers: 8,
    maxPlayers: 60,
    icon: 'grid_on',
    accent: 'blue',
    Component: lazy(() => import('./bingo')),
  },
  {
    slug: 'taboo',
    label: 'Taboo',
    tagline: "Get your team to say it. Don't say the forbidden words.",
    minPlayers: 4,
    maxPlayers: 30,
    icon: 'block',
    accent: 'red',
    href: 'https://playtaboo.web.app',
  },
];

export function findGame(slug: string): GameEntry | undefined {
  return GAMES.find((g) => g.slug === slug);
}

/** Saved rooms are filed under the database namespace, which isn't always the slug. */
export function findGameByNamespace(ns: string): GameEntry | undefined {
  return GAMES.find((g) => (g.ns ?? g.slug) === ns);
}
