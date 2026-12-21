import re
from table import table, click
# Spyfall with two people on phones and two without: the host deals, shows and votes for them.
with table('spyfall', 2) as t:
    t.seat()
    click(t.host, 'Room settings')
    for name in ('Nana', 'Kid'):
        t.host.get_by_placeholder('Name of someone without a phone').fill(name)
        click(t.host, 'Add player')
        t.host.get_by_text(name).first.wait_for()
    click(t.host, 'Deal & start')
    for name in ('Nana', 'Kid'):
        t.host.get_by_role('button', name=f'Hold for {name}').dispatch_event('pointerdown')
        t.host.locator('.role-card').wait_for()
        t.host.locator('.role-card').dispatch_event('pointerup')
    click(t.pages[1], 'Nana', exact=True)
    click(t.host, 'Nana', exact=True)
    for name in ('Nana', 'Kid'):
        row = t.host.locator('div', has=t.host.get_by_text(f'Vote for {name} (no phone):', exact=True)).last
        row.get_by_role('button', name='P1', exact=True).click()
    t.host.get_by_text('(4/4)').wait_for()
    click(t.host, 'Reveal result')
    t.host.get_by_text('Tie. Vote again.').wait_for()
