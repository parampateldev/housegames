"""Secret Hitler at a given size, steering toward fascist policies so every power comes up."""
import re
from table import table, click
from playwright.sync_api import expect
from playwright.sync_api import TimeoutError as Missed

WIN = re.compile('(Liberals|Fascists) win')


def tap(locator):
    try:  # the screen can move on between looking and clicking
        locator.click(timeout=300)
        return True
    except Missed:
        return False


def play(n, wanted):
    seen, vetoes = set(), 0
    with table('secret-hitler', n) as t:
        t.seat()
        t.everyone_sees(f'P{n - 1}')
        click(t.host, 'Start game')
        for game in range(10):
            # Steer clear of Hitler, so games run long enough to reach every power.
            t.host.locator('.role-banner h2').wait_for(state='attached')
            hitler = next(f'P{i}' for i, p in enumerate(t.pages) if p.locator('.role-banner h2').text_content() == 'Hitler')
            for _ in range(500):
                if t.showing(WIN):
                    break
                for p in t.pages:
                    if p.get_by_role('heading', name='President: nominate a chancellor', exact=True).is_visible():
                        everyone = p.locator('select option').all_inner_texts()[1:]
                        names = [o for o in everyone if o != hitler] or everyone
                        if names:
                            p.locator('select').select_option(label=names[-1])
                            tap(p.get_by_role('button', name='Nominate', exact=True))
                    elif p.get_by_role('button', name='Ja!').is_visible():
                        tap(p.get_by_role('button', name='Ja!').first)
                    elif p.get_by_role('button', name='Propose a veto').is_visible():
                        seen.add('veto')
                        tap(p.get_by_role('button', name='Propose a veto'))
                    elif p.get_by_role('button', name='Agree to veto').is_visible():
                        vetoes += 1  # refuse the first, agree after
                        tap(p.get_by_role('button', name='Agree to veto' if vetoes > 1 else 'Refuse'))
                    elif p.get_by_role('button', name=re.compile('^Investigate ')).first.is_visible():
                        tap(p.get_by_role('button', name=re.compile('^Investigate ')).first)
                        p.get_by_text(re.compile(r'investigated P\d+: (Liberal|Fascist)')).first.wait_for()
                        seen.add('investigate')
                    elif p.get_by_role('button', name=re.compile('^Make ')).first.is_visible():
                        chosen = p.get_by_role('button', name=re.compile('^Make ')).first.inner_text().split()[1]
                        if tap(p.get_by_role('button', name=re.compile('^Make ')).first):
                            t.pages[int(chosen[1:])].get_by_text('President: nominate a chancellor').wait_for()
                            seen.add('specialElection')
                    elif p.get_by_role('heading', name='The next three policies', exact=True).is_visible():
                        expect(p.locator('.policy-card')).to_have_count(3)  # the cards arrive just after the screen
                        seen.add('peek')
                        tap(p.get_by_role('button', name='Done', exact=True))
                    elif p.get_by_role('button', name=re.compile('^Execute ')).first.is_visible():
                        tap(p.get_by_role('button', name=re.compile(r'^Execute (?!%s$)' % hitler)).first)
                        seen.add('execute')
                    elif p.locator('button.policy-card').first.is_visible():
                        # Discard a liberal when there is one, so the fascist track fills.
                        cards = p.locator('button.policy-card')
                        liberal = p.locator('button.policy-card.liberal')
                        tap(liberal.first if liberal.count() and cards.count() > liberal.count() else cards.first)
                t.host.wait_for_timeout(40)
            else:
                raise AssertionError('stalled: ' + ' | '.join(p.locator('section').first.inner_text()[-160:].replace('\n', ' ') for p in t.pages))
            t.everyone_sees(WIN)
            if wanted <= seen:
                return seen
            click(t.host, 'Play again')
            t.host.get_by_role('button', name='Start game').wait_for()
            click(t.host, 'Start game')
        raise AssertionError(f'only saw {sorted(seen)}, wanted {sorted(wanted)}')
