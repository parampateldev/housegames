from table import table, click
with table('most-likely', 16) as t:
    t.seat()
    t.host.get_by_text('Players (16)').wait_for()
    click(t.host, 'Start game')
    for _ in range(2):
        t.everyone_sees('0/16 voted')
        for i, p in enumerate(t.pages):
            click(p, 'P5' if i < 9 else 'P2', exact=True)
        t.host.get_by_text('16/16 voted').wait_for()
        click(t.host, 'Reveal', exact=True)
        for p in t.pages:
            p.locator('.rg-big', has_text='P5').wait_for()
        click(t.host, 'Next', exact=True)
