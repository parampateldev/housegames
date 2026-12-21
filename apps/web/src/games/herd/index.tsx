import { useState } from 'react';
import { getAllSecretsOnce } from '@fb/index';
import { Button, TextInput } from '@ui/index';
import { RoomGame, type GameSpec, type Table } from '../../lib/RoomGame';
import { combine, groupAnswers, herdOf, oddOneOut, QUESTIONS, winnerOf, type Group } from './game';

const NS = 'herd';
type Player = { id: string; name: string; score?: number };
type Settings = { q?: number; used?: number[]; groups?: Group[]; scored?: boolean; pinkId?: string; winnerId?: string };
type T = Table<Settings, Player>;

function nextQuestion({ settings: s, players, write }: Pick<T, 'settings' | 'players' | 'write'>, fresh = false) {
  const used = s.used && s.used.length < QUESTIONS.length ? s.used : [];
  const pool = QUESTIONS.map((_, i) => i).filter((i) => !used.includes(i));
  const q = pool[Math.floor(Math.random() * pool.length)];
  return write({
    settings: { q, used: [...used, q], pinkId: fresh ? null : s.pinkId ?? null },
    votes: null,
    phase: 'answer',
    ...Object.fromEntries(players.map((p) => [`secret/${p.id}`, null])),
    ...(fresh && Object.fromEntries(players.map((p) => [`players/${p.id}/score`, 0]))),
  });
}

const spec: GameSpec<Settings, Player> = {
  ns: NS,
  slug: 'herd',
  title: 'Herd Mentality',
  eyebrow: 'Think like everybody else',
  lead: 'Answer what you think most people will answer. Never be the only one.',
  minPlayers: 4,
  settings: {},
  seat: () => ({ score: 0 }),
  start: (table) => nextQuestion(table, true),
  rules: (
    <>
      <li><b>Everyone answers the same question</b> in secret. Write what you think most people will write.</li>
      <li><b>The biggest group is the herd.</b> Everyone in it wins a cow. If two groups tie for biggest, nobody does.</li>
      <li><b>The pink cow.</b> If exactly one person gave an answer nobody else did, they take the pink cow. It stays with them until someone else is the odd one out.</li>
      <li><b>Win it.</b> First to 8 cows. You can't win while you hold the pink cow.</li>
    </>
  ),
  // Keyed, so each question starts with empty inputs from its first frame.
  Play: ({ table }) => <Play key={table.settings.q} table={table} />,
};

function Play({ table }: { table: T }) {
  const { uid, code, room, settings: s, players, isHost, write, run } = table;
  const { phase } = room;
  const [draft, setDraft] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<number | null>(null);
  const votes = room.votes ?? {};
  const answered = players.filter((p) => votes[p.id]).length;
  const nameOf = (id: string) => room.players[id]?.name ?? '?';

  const send = (id: string, text: string) => { if (text.trim()) run(write({ [`secret/${id}/answer`]: text.trim(), [`votes/${id}`]: '1' })); };

  async function reveal() {
    const secrets = await getAllSecretsOnce<{ answer?: string }>(NS, code, players.map((p) => p.id));
    const answers = Object.fromEntries(Object.entries(secrets).filter(([, v]) => v.answer).map(([id, v]) => [id, v.answer!]));
    await write({ 'settings/groups': groupAnswers(answers), phase: 'review' });
  }

  function tapGroup(i: number) {
    if (picked === null) setPicked(i);
    else {
      if (picked !== i) run(write({ 'settings/groups': combine(s.groups!, picked, i) }));
      setPicked(null);
    }
  }

  async function score() {
    const herd = herdOf(s.groups ?? []);
    const pinkId = oddOneOut(s.groups ?? []) ?? s.pinkId;
    const scores = Object.fromEntries(players.map((p) => [p.id, (p.score ?? 0) + (herd.includes(p.id) ? 1 : 0)]));
    const winnerId = winnerOf(scores, pinkId);
    await write({
      ...Object.fromEntries(herd.filter((id) => room.players[id]).map((id) => [`players/${id}/score`, scores[id]])),
      'settings/pinkId': pinkId ?? null,
      'settings/scored': true,
      ...(winnerId && { 'settings/winnerId': winnerId, phase: 'over' }),
    });
  }

  const Scores = (
    <ul className="rg-list">
      {[...players].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).map((p) => <li key={p.id}><span>{p.name}{p.id === s.pinkId ? ' (pink cow)' : ''}</span><b>{p.score ?? 0}</b></li>)}
    </ul>
  );

  if (phase === 'over') {
    return (
      <>
        <div className="rg-big">{nameOf(s.winnerId!)}<small>leads the herd</small></div>
        {Scores}
        {isHost && <Button wide onClick={() => run(spec.start(table))}>Play again</Button>}
      </>
    );
  }

  const herd = s.scored ? herdOf(s.groups ?? []) : [];
  return (
    <>
      <h2>{QUESTIONS[s.q ?? 0]}</h2>
      {phase === 'answer' ? (
        <>
          <form onSubmit={(e) => { e.preventDefault(); send(uid, draft); }}>
            <TextInput aria-label="Your answer" placeholder="Your answer" maxLength={40} value={draft} onChange={(e) => setDraft(e.target.value)} />
            <Button wide type="submit" disabled={!draft.trim()}>{votes[uid] ? 'Change answer' : 'Lock it in'}</Button>
          </form>
          {isHost && players.filter((p) => p.id.startsWith('local-') && !votes[p.id]).map((p) => (
            <form key={p.id} className="rg-row" onSubmit={(e) => { e.preventDefault(); send(p.id, drafts[p.id] ?? ''); }}>
              <TextInput aria-label={`${p.name}'s answer`} placeholder={`${p.name}'s answer`} maxLength={40} value={drafts[p.id] ?? ''} onChange={(e) => setDrafts((d) => ({ ...d, [p.id]: e.target.value }))} />
              <Button small type="submit">Lock it in</Button>
            </form>
          ))}
          <div className="rg-bar"><span>{answered}/{players.length} in</span></div>
          {isHost && <Button wide ghost={answered < players.length} disabled={answered < 2} onClick={() => run(reveal())}>Reveal answers</Button>}
        </>
      ) : (
        <>
          <ul className="rg-list">
            {(s.groups ?? []).map((g, i) => {
              const body = <><span><b>{g.answer}</b><br /><small>{g.ids.map(nameOf).join(', ')}</small></span><b>{g.ids.length}</b></>;
              return (
                <li key={g.ids[0]} className={picked === i || (herd.length > 0 && herd.includes(g.ids[0])) ? 'on' : ''}>
                  {isHost && !s.scored ? <button type="button" aria-pressed={picked === i} onClick={() => tapGroup(i)}>{body}</button> : body}
                </li>
              );
            })}
          </ul>
          {isHost && !s.scored && (
            <>
              <p className="hg-note">Same answer, different spelling? Tap both to combine them.</p>
              <Button wide onClick={() => run(score())}>Score it</Button>
            </>
          )}
          {s.scored && <><h3>{herd.length ? 'Cows' : 'No herd this time'}</h3>{Scores}</>}
          {isHost && s.scored && <Button wide onClick={() => run(nextQuestion(table))}>Next question</Button>}
        </>
      )}
    </>
  );
}

export default function Herd() {
  return <RoomGame spec={spec} />;
}
