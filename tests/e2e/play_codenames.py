import re
from table import table, click
with table('codenames', 4) as t:
    t.seat()
    for i, team in enumerate(['Red', 'Red', 'Blue', 'Blue']):
        click(t.pages[i], f'Join {team}')
    click(t.pages[0], 'Be Spymaster')
    t.pages[2].wait_for_timeout(400)
    click(t.pages[2], 'Be Spymaster')
    t.host.wait_for_timeout(400)
    click(t.host, 'Start game')
    t.everyone_sees(re.compile("'s turn"))
    for _ in range(4):
        spy = t.wait_one('Give clue')
        spy.get_by_placeholder('Clue word').fill('thing')
        click(spy, 'Give clue')
        t.everyone_sees(re.compile('guesses left|gets unlimited'))
        op = t.wait_one('End turn')
        before = t.host.locator('.cell.revealed').count()
        op.locator('.cell:not(.revealed)').first.click()
        t.host.wait_for_function(  # the assassin ends the game, and takes the board with it
            'n => document.querySelectorAll(".cell.revealed").length > n || document.body.innerText.includes("wins!")', arg=before)
        t.host.wait_for_timeout(400)
        if t.showing(re.compile('wins!')):
            break
        still = t.showing('End turn')
        if still:
            click(still[0], 'End turn')
            t.host.wait_for_timeout(400)
