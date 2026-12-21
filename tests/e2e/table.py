"""A table of real browsers playing one room against the Firebase emulators."""
import re
from contextlib import contextmanager
from playwright.sync_api import sync_playwright, expect

BASE = 'http://localhost:4910/housegames'
expect.set_options(timeout=6000)


class Table:
    def __init__(self, browser, slug, n):
        self.slug, self.errors, self.pages = slug, [], []
        self.names = [f'P{i}' for i in range(n)]
        for name in self.names:
            page = browser.new_context(viewport={'width': 390, 'height': 844}).new_page()
            page.set_default_timeout(6000)
            page.route(re.compile(r'^https://fonts\.'), lambda route: route.abort())  # web fonts
            page.on('pageerror', lambda e, name=name: self.errors.append(f'{name}: {e}'))
            self.pages.append(page)

    @property
    def host(self):
        return self.pages[0]

    def name_in(self, page, name):
        page.get_by_placeholder('Your name').fill(name)
        page.get_by_role('button', name='Continue').click()

    def seat(self, host_button='Host a game'):
        self.host.goto(f'{BASE}/{self.slug}')
        self.name_in(self.host, 'P0')
        self.host.get_by_role('button', name=host_button).click()
        self.host.wait_for_url(re.compile(rf'/{self.slug}/[A-Z0-9]{{5,6}}$'))
        self.code = self.host.url.rsplit('/', 1)[1]
        for page, name in list(zip(self.pages, self.names))[1:]:
            page.goto(f'{BASE}/{self.slug}/{self.code}')
            self.name_in(page, name)
            page.get_by_role('button', name=re.compile('^Join as')).click()
        return self

    def showing(self, text):
        """The pages currently showing this text or pattern."""
        return [p for p in self.pages if p.get_by_text(text).first.is_visible()]

    def everyone_sees(self, text):
        for p in self.pages:
            expect(p.get_by_text(text).first).to_be_visible()

    def wait_one(self, text, tries=60):
        for _ in range(tries):
            hit = self.showing(text)
            if hit:
                return hit[0]
            self.host.wait_for_timeout(100)
        raise AssertionError(f'nobody sees {text!r}')


def click(page, name, exact=False, nth=0):
    page.get_by_role('button', name=name, exact=exact).nth(nth).click()


@contextmanager
def table(slug, n):
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        t = Table(browser, slug, n)
        try:
            yield t
            assert not t.errors, t.errors[:2]
        except Exception as e:
            if t.errors:
                raise AssertionError(f'page crashed: {t.errors[:2]}') from e
            raise
        finally:
            browser.close()
