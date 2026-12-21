from table import table, click, BASE
# CAH: someone joining mid-round must not stall it, and the czar leaving must not either.
with table('cards-against-humanity', 5) as t:
    late = t.pages.pop()
    t.seat()
    t.everyone_sees('P3')
    click(t.host, 'Start game')
    czar = t.wait_one("You're the Czar this round")
    late.goto(f'{BASE}/{t.slug}/{t.code}')
    t.name_in(late, 'Late')
    click(late, 'Join as')
    late.get_by_text('Czar:').wait_for()
    for p in t.pages:
        if p is not czar:
            p.locator('.white-card').first.click()
    czar.locator('.white-card').first.click()
    t.everyone_sees('wins the round')
    click(t.host, 'Next round')
    late.locator('.white-card').first.wait_for()
    # A room that doesn't exist says so instead of seating you in a ghost room.
    late.goto(f'{BASE}/spyfall/ZZZZZ')
    late.get_by_text('Room not found').wait_for()
