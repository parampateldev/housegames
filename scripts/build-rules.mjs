#!/usr/bin/env node
// Generates database.rules.json from ONE template, applied identically to
// every game namespace. Hand-copied rule blocks is exactly how a
// typo in block #9 slips through review, generating them removes that
// failure mode entirely. Re-run after editing this file; never hand-edit
// database.rules.json directly.
import { readFileSync, writeFileSync } from 'node:fs';

const NAMESPACES = [
  'empire', 'imposter', 'mafia', 'werewolf', 'secretHitler', 'spyfall',
  'codenames', 'pictionary', 'charades', 'headsUp', 'wavelength', 'cah',
  'fishbowl', 'twoRooms', 'assassin', 'herd', 'mostLikely', 'bingo',
];

function gameRules(ns) {
  const hostOnly = `root.child('${ns}/rooms/'+$room+'/hostId').val() === auth.uid`;
  // A round can hand a NON-host player temporary privileged visibility (the
  // CAH czar reading anonymized submissions, a Codenames spymaster reading
  // the key) without widening any rule beyond one more dynamic uid lookup, // same shape as hostId's own lookup, so it follows role rotation exactly
  // the way host access already follows host migration. Only the host may
  // set who currently holds it.
  const privilegedOnly = `root.child('${ns}/rooms/'+$room+'/privilegedUid').val() === auth.uid`;
  const hostOrPrivileged = `(${hostOnly} || ${privilegedOnly})`;
  // Many games have a rotating "active player" (Codenames' spymaster,
  // Secret Hitler's president/chancellor, Wavelength's psychic, an artist
  // or actor) who is very often NOT the room host, but still needs to
  // write shared, non-secret round state (a clue, a guess, a policy).
  // Gating settings/phase/state to host-only broke every one of those,
  // the client-side check in saveSettings/setPhase is tautological (it
  // compares room.hostId to itself), so the real enforcement is the rule
  // below, and a non-host caller's write was silently rejected. Widening
  // this to "any player currently in the room" fixes it everywhere at
  // once. Secrets stay strictly per-uid gated regardless, this only
  // affects the already-public parts of a room.
  const anyPlayer = `root.child('${ns}/rooms/'+$room+'/players/'+auth.uid).exists()`;
  const hostOrPlayer = `(${hostOnly} || ${anyPlayer})`;
  return {
    rooms: {
      $room: {
        '.read': 'auth != null',
        hostId: {
          // Same handoff guard as Empire: create with yourself as host, or
          // hand off to a uid that's already a player in the room.
          '.write': `auth != null && ((!data.exists() && newData.val() === auth.uid) || (data.val() === auth.uid && newData.exists() && newData.val() !== auth.uid && newData.parent().child('players/'+newData.val()).exists()))`,
        },
        privilegedUid: { '.write': `auth != null && ${hostOnly}` },
        phase: { '.write': `auth != null && ${hostOrPlayer}` },
        createdAt: { '.write': `auth != null && ${hostOnly}` },
        settings: { '.write': `auth != null && ${hostOrPlayer}` },
        // Catch-all for whatever public, non-secret round state a given game
        // needs (deck pointers, election tracker, board, current word queue,
        // ...) that doesn't fit hostId/phase/createdAt/settings/players/votes.
        // Without an explicit rule here, a partial write to an undeclared
        // field silently falls through to the room-level create/delete-only
        // rule and gets denied, this exists so no game has to discover that
        // the hard way.
        state: { '.write': `auth != null && ${hostOrPlayer}` },
        players: {
          $uid: { '.write': `auth != null && (auth.uid === $uid || ${hostOnly})` },
        },
        votes: {
          // The host also needs to clear the WHOLE votes node at once when a
          // new vote starts or a round resolves (remove() on this exact
          // path); a .write rule only on $uid never covers that, Firebase
          // doesn't grant a parent-path write just because every child
          // would themselves allow it.
          '.write': `auth != null && ${hostOnly}`,
          $uid: { '.write': `auth != null && (auth.uid === $uid || ${hostOnly})` },
        },
        '.write': `auth != null && ((!data.exists() && newData.child('hostId').val() === auth.uid) || (!newData.exists() && data.child('hostId').val() === auth.uid))`,
      },
    },
    secrets: {
      $room: {
        $uid: {
          '.read': `auth != null && (auth.uid === $uid || ${hostOrPrivileged})`,
          '.write': `auth != null && (auth.uid === $uid || ${hostOrPrivileged})`,
        },
      },
    },
    hostReveals: {
      $room: {
        '.read': `auth != null && (!data.exists() || ${hostOrPrivileged})`,
        '.write': `auth != null && ${hostOrPrivileged}`,
      },
    },
  };
}

// Per-namespace additions that don't fit the generic template. Drawing
// strokes aren't secret (only Pictionary's current word is, via the normal
// secrets/ path), any signed-in room member may read/write them.
const NAMESPACE_EXTRAS = {
  pictionary: {
    strokes: {
      $room: {
        $round: {
          '.read': 'auth != null',
          '.write': 'auth != null',
        },
      },
    },
  },
};

// Other apps share this database. Any section this script doesn't generate
// (Finder's, today) is carried over untouched.
const file = new URL('../database.rules.json', import.meta.url);
const existing = JSON.parse(readFileSync(file, 'utf8')).rules;
const others = Object.fromEntries(Object.entries(existing).filter(([k]) => k !== 'users' && !NAMESPACES.includes(k)));

const rules = {
  rules: {
    users: {
      $uid: {
        '.read': 'auth != null && auth.uid === $uid',
        '.write': 'auth != null && auth.uid === $uid',
      },
    },
    ...Object.fromEntries(NAMESPACES.map((ns) => [
      ns,
      { ...gameRules(ns), ...(NAMESPACE_EXTRAS[ns] ?? {}) },
    ])),
    ...others,
  },
};

writeFileSync(file, JSON.stringify(rules, null, 2) + '\n');
console.log(`Wrote database.rules.json for ${NAMESPACES.length} namespaces.`);
