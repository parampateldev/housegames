import re
from table import table, click
# Whoever is caught must be able to steal the win by naming the word.
with table('imposter', 4) as t:
    t.host.goto('http://localhost:4910/housegames/imposter')
    click(t.host, 'Online room')
    t.name_in(t.host, 'P0')
    click(t.host, 'Create room', exact=True)
    t.host.wait_for_url(re.compile('/imposter/[A-Z0-9]{5}$'))
    t.code = t.host.url[-5:]
    for p, n in list(zip(t.pages, t.names))[1:]:
        p.goto(f'http://localhost:4910/housegames/imposter/{t.code}')
        t.name_in(p, n)
        click(p, 'Join as')
    t.host.get_by_text('Ready when you are').wait_for()
    t.host.wait_for_timeout(300)
    for _ in range(3):
        click(t.host, 'Start round' if t.showing('Ready when you are') else 'Next round')
        t.everyone_sees('Press and hold')
        t.host.wait_for_timeout(400)
        word, imp = None, None
        for i, p in enumerate(t.pages):
            b = p.get_by_role('button', name='Hold to reveal')
            b.dispatch_event('pointerdown')
            card = p.locator('.hg-reveal-card').inner_text()
            p.locator('.hg-reveal-card').dispatch_event('pointerup')
            if 'IMPOSTER' in card.upper() and 'YOU ARE' in card.upper():
                imp = i
            else:
                word = card.strip()
        click(t.host, 'Start clues')
        click(t.host, 'Start voting')
        t.everyone_sees('Vote the imposter')
        for i, p in enumerate(t.pages):
            click(p, f'P{imp}' if i != imp else f'P{(imp + 1) % 4}', exact=True)
        t.everyone_sees('was the imposter!')
        t.pages[imp].get_by_placeholder('Guess the word').fill(word)
        click(t.pages[imp], 'Guess', exact=True)
        t.everyone_sees('steals it')
        t.everyone_sees(word)
