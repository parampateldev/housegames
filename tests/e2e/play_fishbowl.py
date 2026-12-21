import re
from table import table, click
from playwright.sync_api import TimeoutError as Missed
# 16 players, one slip each, all three rounds.
with table('fishbowl', 16) as t:
    t.seat()
    t.host.get_by_text('Team B (8)').wait_for()
    for _ in range(2):
        click(t.host, '−')
        t.host.wait_for_timeout(100)
    click(t.host, 'Start game')
    for i, p in enumerate(t.pages):
        p.get_by_placeholder('Slip 1').fill(f'slip {i}')
        click(p, 'Put them in')
    t.host.get_by_text('16/16 ready').wait_for()
    click(t.host, 'Start round 1')
    skipped = False
    for rnd in (1, 2, 3):
        t.host.get_by_text(f'Round {rnd} of 3').wait_for()
        giver = t.wait_one('Your turn')
        click(giver, 'Start the clock')
        word = giver.locator('.rg-big')
        for n in range(16 + (not skipped)):
            before = word.inner_text() if n else giver.locator('.rg-big', has_text='slip').inner_text()
            click(giver, 'Got it' if skipped or n else 'Skip')
            skipped = True
            giver.wait_for_function('b => document.querySelector(".rg-big").innerText !== b', arg=before)
    t.everyone_sees(re.compile("Team A wins|Team B wins|It's a tie"))
    a = int(t.host.get_by_text(re.compile(r'^Team A \d+$')).inner_text().split()[-1])
    b = int(t.host.get_by_text(re.compile(r'^Team B \d+$')).inner_text().split()[-1])
    assert a + b == 48, (a, b)
