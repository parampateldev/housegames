import re
from table import table, click
with table('pictionary', 4) as t:
    t.seat()
    t.everyone_sees('P3')
    click(t.host, 'Start drawing')
    t.host.wait_for_timeout(1200)
    word = t.host.get_by_text(re.compile('^Draw: ')).inner_text()[6:]
    t.pages[1].get_by_placeholder(re.compile('guess|type', re.I)).fill(word.lower())
    click(t.pages[1], 'Guess')
    t.everyone_sees('Round over')
    t.everyone_sees(word)
