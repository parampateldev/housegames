import re
from table import table, click
# 8 players: 2 Mafia, Police, Doctor, Vigilante. The Vigilante shoots a Mafia,
# the Mafia shoot a townie, then the town votes out the last Mafia.
with table('mafia', 8) as t:
    t.seat()
    t.everyone_sees('P7')
    click(t.host, 'Assign roles & start')
    t.everyone_sees('Night 1')
    t.host.wait_for_timeout(500)
    role = {}
    for i, p in enumerate(t.pages):
        role[i] = p.locator('.role-badge').inner_text().lower()
    mafia = [i for i in role if role[i] == 'mafia']
    who = {r: i for i, r in role.items()}
    town = next(i for i in role if role[i] == 'townie')
    assert len(mafia) == 2, role
    for m in mafia:
        click(t.pages[m], f'P{town}', exact=True)
    click(t.pages[who['vigilante']], f'P{mafia[0]}', exact=True)
    click(t.pages[who['police']], f'P{mafia[1]}', exact=True)
    t.host.wait_for_timeout(400)
    click(t.host, 'Resolve night')
    t.everyone_sees(re.compile('died in the night'))
    line = t.host.get_by_text(re.compile('died in the night')).inner_text()
    assert f'P{town}' in line and f'P{mafia[0]}' in line, line
    t.pages[who['police']].get_by_text(f'P{mafia[1]} is MAFIA').wait_for()
    click(t.host, 'Start the vote')
    for i, p in enumerate(t.pages):
        if i not in (town, mafia[0]):
            click(p, f'P{mafia[1]}', exact=True)
    t.host.get_by_text('6/6 voted').wait_for()
    click(t.host, 'Resolve vote')
    t.everyone_sees('The town wins')
    t.everyone_sees('Vigilante')
    click(t.host, 'Play again')
    t.host.get_by_role('button', name='Assign roles & start').wait_for()
