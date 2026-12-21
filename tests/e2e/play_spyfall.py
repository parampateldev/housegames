import re
from table import table, click
from playwright.sync_api import expect
# Three rounds: spy caught and guesses wrong, innocent accused, spy names the place early.
with table('spyfall', 5) as t:
    t.seat()
    t.host.locator('input[type=range]').fill('5')
    t.everyone_sees('P4')
    for scenario in ('caught', 'innocent', 'early'):
        click(t.host, 'Deal & start')
        expect(t.host.locator('.hg-timer')).to_have_text(re.compile('^[45]:'))
        spy = place = None
        for i, p in enumerate(t.pages):
            p.get_by_role('button', name='Hold to see your card').dispatch_event('pointerdown')
            card = p.locator('.role-card')
            if card.locator('.spy').count():
                spy = i
            else:
                place = card.locator('.loc').inner_text()
            card.dispatch_event('pointerup')
        if scenario == 'early':
            s = t.pages[spy]
            s.locator('summary').click()
            click(s, place, exact=True)
            click(s, f'Guess {place}')
            t.everyone_sees('The spy wins')
        else:
            target = spy if scenario == 'caught' else (spy + 1) % 5
            for i, p in enumerate(t.pages):
                if i != target:
                    click(p, f'P{target}', exact=True)
            t.host.get_by_text('(4/5)').wait_for()
            click(t.host, 'Reveal result')
            if scenario == 'caught':
                s = t.pages[spy]
                wrong = 'Beach' if place != 'Beach' else 'Bank'
                click(s, wrong, exact=True)
                click(s, f'Guess {wrong}')
                t.everyone_sees('The group wins')
            else:
                t.everyone_sees('was innocent')
        t.everyone_sees(place)
        click(t.host, 'Back to lobby')
        t.everyone_sees('Leave room')
        t.host.get_by_role('button', name='Deal & start').wait_for()
