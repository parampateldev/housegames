import re
from table import table, click, BASE
with table('most-likely', 16) as t:
    t.seat()
    t.host.get_by_text('Players (16)').wait_for()

    # A read-only board in another tab of the host's browser.
    board = t.host.context.new_page()
    board.on('pageerror', lambda e: t.errors.append(f'board: {e}'))
    board.goto(f'{BASE}/most-likely/{t.code}?board=1')
    board.locator('.rg-board-code', has_text=t.code).wait_for()
    board.get_by_text('16 in the room').wait_for()

    click(t.host, 'Start game')
    t.everyone_sees('0/16 voted')
    board.get_by_text('0/16 voted').wait_for()

    # Room code and QR during play.
    t.pages[3].get_by_text(t.code).first.wait_for()
    click(t.pages[3], 'QR code')
    t.pages[3].get_by_alt_text('Room QR code').wait_for()

    # The host renames a player mid-game, and everyone sees it.
    click(t.host, 'Room settings')
    t.host.locator('.hg-manage-list li', has_text='P2').get_by_role('button', name='Rename').click()
    t.host.get_by_label('New name for P2').fill('Zed')
    click(t.host, 'Save')
    t.pages[7].get_by_role('button', name='Zed', exact=True).wait_for()
    board.get_by_text('Zed', exact=True).wait_for()

    for _ in range(2):
        t.everyone_sees('0/16 voted')
        for i, p in enumerate(t.pages):
            click(p, 'P5' if i < 9 else 'Zed', exact=True)
        # No Reveal click: it reveals by itself once all 16 are in.
        for p in t.pages:
            p.locator('.rg-big', has_text='P5').wait_for()
        board.locator('.rg-big', has_text='P5').wait_for()
        for screen in (board, t.pages[4]):
            groups = screen.locator('.rg-voters')
            groups.first.wait_for()
            got = sorted(sorted(g.locator('li').all_inner_texts()) for g in groups.all())
            want = sorted([sorted(['P0', 'P1', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'Zed']), sorted([f'P{i}' for i in range(9, 16)])])
            assert got == want, got
        click(t.host, 'Next', exact=True)

    # Two questions, one crown each for P5, counted once.
    board.locator('.rg-list li', has_text='P5').get_by_text('2', exact=True).wait_for()

    # Ending the game shows Wrapped on every phone and on the board.
    click(t.host, 'End game')
    for p in t.pages:
        p.get_by_text('Most Likely To Wrapped').wait_for()
    t.pages[5].get_by_text('Your Wrapped').wait_for()
    crowned = board.locator('.ml-awards li', has_text='Most crowned')
    crowned.get_by_text('P5', exact=True).wait_for()
    board.locator('.ml-awards li', has_text='Most pointed at').get_by_text('P5', exact=True).wait_for()
    t.host.get_by_text('2 questions, 16 players').wait_for()

    # A new game starts a new Wrapped.
    click(t.host, 'Start game')
    t.everyone_sees('0/16 voted')
    assert t.host.get_by_text('Most Likely To Wrapped').count() == 0
