from table import table, click
with table('bingo', 15) as t:
    t.seat()
    t.host.get_by_text('Players (15)').wait_for()
    click(t.host, 'Start game')
    p = t.pages[4]
    p.locator('.rg-bingo button').nth(15).wait_for()
    for square, name in ((0, 'P1'), (5, 'P2'), (10, 'P3'), (15, 'P6')):
        p.locator('.rg-bingo button').nth(square).click()
        p.get_by_role('button', name=name, exact=True).click()
        p.locator('.rg-bingo button').nth(square).get_by_text(name).wait_for()
    p.locator('.rg-bingo button').nth(1).click()
    assert p.locator('.hg-chip').count() == 10  # 15, less me and the 4 used
    for q in t.pages:
        q.get_by_text('1. P4').wait_for()
