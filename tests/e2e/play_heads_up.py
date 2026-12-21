from table import table, click, expect
with table('heads-up', 4) as t:
    t.seat()
    t.everyone_sees('P3')
    click(t.host, 'Start round')
    guesser = t.wait_one('Correct so far: 0') and t.wait_one("Everyone else can see the word")
    assert guesser is not t.host
    click(guesser, '✓ Correct')
    t.everyone_sees('Correct so far: 1')
    click(guesser, 'Pass')
    click(guesser, '✓ Correct')
    t.everyone_sees('Correct so far: 2')
