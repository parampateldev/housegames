from table import table, click
with table('charades', 4) as t:
    t.seat()
    t.everyone_sees('P3')
    for _ in range(2):
        click(t.host, 'Start round')
        t.wait_one('is acting it out')
        click(t.host, 'Correct')
        t.everyone_sees('Round over')
        click(t.host, 'Back to lobby')
        t.everyone_sees('Leave room')
