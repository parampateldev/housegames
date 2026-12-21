from table import table, click
with table('wavelength', 4) as t:
    t.seat()
    t.everyone_sees('P3')
    for _ in range(2):
        click(t.host, 'Start round')
        psychic = t.wait_one('Only you can see the target')
        psychic.get_by_label('Your clue').fill('soup')
        click(psychic, 'Lock in clue')
        click(t.wait_one('Lock in guess'), 'Lock in guess')
        t.wait_one('Was the real target left or right')
        caller = next(p for p in t.pages if p.get_by_role('button', name='Left', exact=True).is_visible())
        click(caller, 'Left', exact=True)
        import re
        t.everyone_sees(re.compile(r'Target was \d+'))
        click(t.host, 'Next round')
        t.everyone_sees('Team A (2)')
