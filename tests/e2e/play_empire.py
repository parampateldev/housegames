import re
from table import table, click
with table('empire', 3) as t:
    t.host.goto('http://localhost:4910/housegames/empire')
    t.name_in(t.host, 'P0')
    click(t.host, 'Host a game')
    t.host.get_by_placeholder('Cities').fill('Fruit')
    click(t.host, 'Create room')
    t.host.wait_for_url(re.compile('/empire/[A-Z0-9]{6}$'))
    code = t.host.url[-6:]
    for p, n in list(zip(t.pages, t.names))[1:]:
        p.goto(f'http://localhost:4910/housegames/empire/{code}')
        t.name_in(p, n)
        click(p, 'Join as')
    for p, w in zip(t.pages, ['kiwi', 'plum', 'pear']):
        p.locator('.secret input:not([aria-label])').first.fill(w)
        click(p, 'Submit my word')
    t.host.get_by_text('3/3 ready').wait_for()
    click(t.host, 'Reveal the list')
    t.host.get_by_text('plum').wait_for()
    click(t.host, 'Hide now')
    t.everyone_sees('Who remembers who?')
    ids = t.host.locator('.capture select').first.locator('option').evaluate_all('o => o.map(x => x.value)')
    for target in ids[1:]:
        t.host.locator('.capture select').nth(0).select_option(ids[0])
        t.host.locator('.capture select').nth(1).select_option(target)
        click(t.host, 'Record')
        t.host.wait_for_timeout(300)
    t.everyone_sees('rules the empire')
