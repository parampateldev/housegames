// Notices when a newer build has been published, so open pages can pick it up
// at a safe moment (between rounds) instead of running stale code all night.

const ENTRY = /assets\/index-[\w-]+\.js/;
let ready = false;

function loadedEntry(): string | null {
  for (const s of Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]'))) {
    const m = s.src.match(ENTRY);
    if (m) return m[0];
  }
  return null;
}

async function check(mine: string) {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}?update=${Date.now()}`, { cache: 'no-store' });
    const live = (await res.text()).match(ENTRY)?.[0];
    if (live && live !== mine) ready = true;
  } catch {
    // Offline or blocked: try again next time.
  }
}

/** Starts checking once a minute. Does nothing in development. */
export function watchForUpdates() {
  const mine = loadedEntry();
  if (import.meta.env.DEV || !mine) return;
  setInterval(() => { if (!ready) check(mine); }, 60_000);
}

/**
 * Reloads into the newer build if one is out. Call it only at a moment where
 * nothing local would be lost. At most once every 10 minutes per tab, so a
 * slow cache can never cause a reload loop.
 */
export function reloadIfUpdated() {
  if (!ready) return;
  const last = Number(sessionStorage.getItem('hg-updated') ?? 0);
  if (Date.now() - last < 600_000) return;
  sessionStorage.setItem('hg-updated', String(Date.now()));
  location.reload();
}
