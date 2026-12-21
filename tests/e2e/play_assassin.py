from table import table, click
# 8 players down to the last one, with one person walking out mid-hunt.
with table('assassin', 8) as t:
    t.seat()
    t.host.get_by_text('Players (8)').wait_for()
    click(t.host, 'Start game')
    t.everyone_sees('8 still in')
    def target(p):
        p.get_by_role('button', name='Hold to see your target').dispatch_event('pointerdown')
        name = p.locator('.rg-big').inner_text().split('\n')[0]
        p.locator('.rg-big').dispatch_event('pointerup')
        return int(name[1:])
    t.host.wait_for_timeout(300)
    hunts = {i: target(p) for i, p in enumerate(t.pages)}
    assert sorted(hunts.values()) == list(range(8)) and all(a != b for a, b in hunts.items()), hunts
    quitter = 3
    hunter = next(i for i in hunts if hunts[i] == quitter)
    click(t.pages[quitter], 'Leave', exact=True)
    t.host.get_by_text('7 still in').wait_for()
    t.host.wait_for_timeout(400)
    assert target(t.pages[hunter]) == hunts[quitter]
    left = [i for i in range(8) if i != quitter]
    while len(left) > 1:
        killer = left[0]  # the host wins this one
        victim = target(t.pages[killer])
        click(t.pages[victim], 'I was caught')
        click(t.pages[victim], "Yes, I'm out")
        left.remove(victim)
        if len(left) > 1:
            t.host.get_by_text(f'{len(left)} still in').wait_for()
            t.host.wait_for_timeout(250)
    for i in range(8):
        if i != quitter:
            t.pages[i].get_by_text('is the last one standing').wait_for()
    assert t.host.locator('.rg-list li').count() == 6
