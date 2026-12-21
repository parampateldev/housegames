from table import table, click
with table('two-rooms', 15) as t:
    t.seat()
    t.host.get_by_text('Players (15)').wait_for()
    click(t.host, 'Start game')
    t.everyone_sees('Start in Room')
    roles = []
    for p in t.pages:
        p.get_by_role('button', name='Hold to show your card').dispatch_event('pointerdown')
        roles.append(p.locator('.rg-big').inner_text())
        p.locator('.rg-big').dispatch_event('pointerup')
    assert sorted(roles) == ['Blue Team'] * 6 + ['Bomber', 'Gambler', 'President'] + ['Red Team'] * 6, roles
    for r, swap in ((1, 2), (2, 1), (3, 1)):
        click(t.host, f'Start round {r}')
        t.everyone_sees(f'pick {swap} to swap')
        click(t.host, 'End round early')
        t.everyone_sees(f'Swap {swap} each way')
    click(t.host, 'Everyone has swapped')
    click(t.host, 'different rooms')
    t.everyone_sees('Blue wins')
    t.everyone_sees('Gambler')
