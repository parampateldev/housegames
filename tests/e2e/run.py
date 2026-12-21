"""Runs the play-throughs in parallel: python3 tests/e2e/run.py [name ...]"""
import subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

here = Path(__file__).parent
names = sys.argv[1:] or sorted(p.stem[5:] for p in here.glob('play_*.py'))


def play(name):
    t = time.time()
    try:
        r = subprocess.run([sys.executable, here / f'play_{name}.py'], capture_output=True, text=True, timeout=150)
        ok, out = r.returncode == 0, r.stderr
    except subprocess.TimeoutExpired:
        ok, out = False, 'timed out'
    print(f"{'ok  ' if ok else 'FAIL'} {name} {time.time() - t:.0f}s" + ('' if ok else '\n' + out[-900:]), flush=True)
    return ok


with ThreadPoolExecutor(4) as pool:
    sys.exit(0 if all(list(pool.map(play, names))) else 1)
