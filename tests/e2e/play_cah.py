from table import table, click
with table('cards-against-humanity', 4) as t:
    t.seat()
    t.everyone_sees('P3')
    click(t.host, 'Start game')
    for _ in range(3):
        czar = t.wait_one("You're the Czar this round")
        for p in t.pages:
            if p is not czar:
                p.locator('.white-card').first.click()
        czar.locator('.white-card').first.click()
        t.everyone_sees('wins the round')
        click(t.host, 'Next round')
