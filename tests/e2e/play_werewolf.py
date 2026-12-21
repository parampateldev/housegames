import re
from table import table, click
# 4 players, 1 wolf: wolf kills on night 1, then again on night 2 for the win at night.
with table('werewolf', 5) as t:
    t.seat()
    t.everyone_sees('P4')
    click(t.host, 'Assign roles & start')
    t.everyone_sees('Night 1')
    t.host.wait_for_timeout(500)
    wolf = next(i for i, p in enumerate(t.pages) if p.get_by_text('Choose who the wolves kill').is_visible())
    alive = [i for i in range(5) if i != wolf]
    for night in (1, 2):
        victim = alive.pop()
        click(t.pages[wolf], f'P{victim}', exact=True)
        t.host.wait_for_timeout(300)
        click(t.host, 'Resolve night')
        if night == 2:
            break
        t.everyone_sees(f'P{victim} died in the night')
        click(t.host, 'Start the vote')
        out = alive.pop()
        for i in [wolf] + alive:
            click(t.pages[i], f'P{out}', exact=True)
        t.host.get_by_text('3/4 voted').wait_for()
        click(t.host, 'Resolve vote')
        t.everyone_sees('Night 2')
        t.host.wait_for_timeout(300)
    t.everyone_sees('The wolves win')
