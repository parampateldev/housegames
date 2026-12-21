from table import table, click
with table('herd', 15) as t:
    t.seat()
    t.host.get_by_text('Players (15)').wait_for()
    click(t.host, 'Start game')
    for rnd in range(1, 9):
        for i, p in enumerate(t.pages):
            p.get_by_placeholder('Your answer').fill('The Dogs' if i < 8 else 'puppy' if i < 14 else 'zebra')
            click(p, 'Lock it in')
        t.host.get_by_text('15/15 in').wait_for()
        click(t.host, 'Reveal answers')
        if rnd == 1:  # host decides puppy is a dog
            t.host.get_by_role('button', name='puppy').click()
            t.host.get_by_role('button', name='The Dogs').click()
            t.host.locator('.rg-list li > button > b', has_text='14').wait_for()
        click(t.host, 'Score it')
        if rnd == 8:
            break
        t.everyone_sees('P14 (pink cow)')
        click(t.host, 'Next question')
        t.host.get_by_placeholder('Your answer').wait_for()
    # P0 to P7 are all on 8: a tie, so nobody has won yet.
    t.host.get_by_role('button', name='Next question').wait_for()
    assert not t.showing('leads the herd')
