#!/usr/bin/env python3
"""
Footer analytics regression tests (footer.js 1.12.0: includes game_started / game_finished).

Runs the real public/footer.js and public/manifest.json in headless Chromium. Every Minor Works host and PostHog
are answered locally by request interception, so nothing is sent anywhere and no real site is touched.

  python3 scripts/test-footer-analytics.py

Needs: pip install playwright && playwright install chromium
Not covered (needs real devices): desktop Safari, iPhone Safari, Facebook's in-app browser. See docs/analytics-events.md.
"""
import json, os, sys, re
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOOTER = open(os.environ.get('FOOTER_PATH') or os.path.join(ROOT, 'public', 'footer.js'), encoding='utf-8').read()
MANIFEST = open(os.path.join(ROOT, 'public', 'manifest.json'), encoding='utf-8').read()
VERSION = re.search(r"var VERSION = '([^']+)'", FOOTER).group(1)

HUMAN_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36'
META_UA = 'Mozilla/5.0 (X11; Linux x86_64; rv:147.0) Gecko/20100101 Firefox/147.0 (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))'
NO_WEBDRIVER = "Object.defineProperty(navigator,'webdriver',{get:()=>false});"

SITES = {  # host -> data-site
    'minorworks.co': 'minorworks.co',
    'herethen.minorworks.co': 'herethen',
    'dappled.minorworks.co': 'dappled',
    'outofthebox.minorworks.co': 'outofthebox',
}
results = []


def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('PASS ' if ok else 'FAIL ') + name + (('  [' + str(detail) + ']') if detail and not ok else ''))


def page_html(site, mode='', twice=False, tall=True, handoff=False, previews=False):
    tag = '<script src="https://minorworks.co/footer.js" data-site="%s"%s%s%s defer></script>' % (site, (' data-mode="%s"' % mode) if mode else '', ' data-handoff="links"' if handoff else '', ' data-previews="on"' if previews else '')
    body = ('<div style="height:3000px">tall page</div>' if tall else '<p>short page</p>')
    body += '<a id="card" href="https://herethen.minorworks.co/about">card</a> <a id="ext" href="https://example.org/x">ext</a> <a id="same" href="/local">same</a>'
    return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>%s</title></head><body>%s%s%s</body></html>' % (site, body, tag, tag if twice else '')


class Rig:
    def __init__(self, browser, ua=HUMAN_UA, webdriver_hidden=True, viewport=None, dnt=False, tz=None, previews=False, init=None):
        self.events = []
        args = dict(user_agent=ua)
        if tz:
            args['timezone_id'] = tz
        if viewport:
            args.update(viewport=viewport, is_mobile=True, has_touch=True)
        self.ctx = browser.new_context(**args)
        if webdriver_hidden:
            self.ctx.add_init_script(NO_WEBDRIVER)
        if dnt:
            self.ctx.add_init_script("Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'});")
        self.mode = ''
        self.twice = False
        self.tall = True
        self.handoff = False
        self.previews = previews
        for script in (init or []):
            self.ctx.add_init_script(script)
        self.ctx.route('**/*', self._route)

    def _route(self, route):
        url = route.request.url
        u = urlparse(url)
        if u.hostname and u.hostname.endswith('posthog.com'):
            try:
                self.events.append(json.loads(route.request.post_data or '{}'))
            except Exception:
                pass
            return route.fulfill(status=200, body='{"status":1}', content_type='application/json')
        if u.hostname == 'minorworks.co' and u.path == '/footer.js':
            return route.fulfill(status=200, body=FOOTER, content_type='application/javascript')
        if u.hostname == 'minorworks.co' and u.path == '/manifest.json':
            return route.fulfill(status=200, body=MANIFEST, content_type='application/json')
        if u.hostname in SITES and u.path == '/api/owner':
            return route.fulfill(status=404, body='')
        if u.hostname in SITES:
            return route.fulfill(status=200, body=page_html(SITES[u.hostname], self.mode, self.twice, self.tall, self.handoff, self.previews), content_type='text/html')
        return route.fulfill(status=204, body='')  # anything else (fonts, GA, images) is ignored

    def named(self, name):
        return [e for e in self.events if e.get('event') == name]

    def clear(self):
        self.events = []


def settle(page, ms=1500):
    page.wait_for_timeout(ms)


def human_scroll(page):
    page.mouse.move(200, 200)
    for _ in range(12):
        page.mouse.wheel(0, 400)
        page.wait_for_timeout(60)
    page.wait_for_timeout(600)


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()

        # 1. Facebook arrival on the studio homepage -----------------------------------------------------------------
        r = Rig(browser)
        pg = r.ctx.new_page()
        pg.goto('https://minorworks.co/?fbclid=IwAR_secret_click_id_123', referer='https://l.facebook.com/')
        settle(pg)
        human_scroll(pg)
        pv = r.named('mw_pageview')
        check('facebook arrival: exactly one mw_pageview', len(pv) == 1, len(pv))
        check('facebook arrival: exactly one native $pageview', len(r.named('$pageview')) == 1, len(r.named('$pageview')))
        p = (pv or [{}])[0].get('properties', {})
        check('site is identified', p.get('site') == 'minorworks.co' and p.get('$host') == 'minorworks.co', p.get('site'))
        check('footer_version recorded on events', p.get('footer_version') == VERSION and p.get('analytics_schema') == 2, p.get('footer_version'))
        check('entry source is facebook via click id', p.get('entry_source') == 'facebook' and p.get('entry_via') == 'click_id', (p.get('entry_source'), p.get('entry_via')))
        check('click id type kept but value never stored', p.get('click_id_type') == 'fbclid' and 'IwAR' not in json.dumps(r.events), p.get('click_id_type'))
        check('$current_url has no click id', 'fbclid' not in p.get('$current_url', ''), p.get('$current_url'))
        check('human visit carries no automation flag', not any(e['properties'].get('suspected_automation') for e in r.events),
              [e['properties'].get('automation_hint') for e in r.events if e['properties'].get('suspected_automation')])
        fv = r.named('footer_view')
        check('footer_view fires once, after scrolling', len(fv) == 1, len(fv))
        if fv:
            fp = fv[0]['properties']
            check('footer_view says it was a scrolled exposure', fp.get('exposure') == 'scrolled' and fp.get('had_input') is True, (fp.get('exposure'), fp.get('had_input')))
        check('footer exposure is not counted as a pageview', len(r.named('mw_pageview')) == 1)
        check('exposure and clicks stay distinct events', len(r.named('footer_click')) == 0)

        # 2. Journey: footer click to a second property, then a third ----------------------------------------------
        first_hop = None
        link = pg.locator('#mw-footer a[data-k]')
        n = link.count()
        for i in range(n):
            href = link.nth(i).get_attribute('href') or ''
            if urlparse(href).hostname in SITES and urlparse(href).hostname != 'minorworks.co':
                first_hop = (i, href)
                break
        check('footer offers a link to another Minor Works property', first_hop is not None, n)
        if first_hop:
            q = parse_qs(urlparse(first_hop[1]).query)
            check('footer link carries visitor hand-off and source label', 'mwid' in q and q.get('mwes') == ['facebook'], q)
            check('footer link carries immediate source separately', q.get('utm_source') == ['minorworks.co'] and q.get('utm_medium') == ['footer'], q)
            r.clear()
            link.nth(first_hop[0]).click()
            pg.wait_for_url(re.compile(r'herethen|dappled|outofthebox'), timeout=8000)
            settle(pg, 2000)
            pv2 = r.named('mw_pageview')
            check('second property: exactly one mw_pageview', len(pv2) == 1, len(pv2))
            p2 = (pv2 or [{}])[0].get('properties', {})
            check('second property identified correctly', p2.get('site') in ('herethen', 'dappled', 'outofthebox') and p2.get('$host') == urlparse(first_hop[1]).hostname, p2.get('site'))
            check('original acquisition survives the hop', p2.get('entry_source') == 'facebook' and p2.get('entry_via') == 'carried', (p2.get('entry_source'), p2.get('entry_via')))
            check('immediate source is recorded separately', p2.get('prev_site') == 'minorworks.co', p2.get('prev_site'))
            check('visitor ids are linked (alias sent once)', len(r.named('$create_alias')) == 1, len(r.named('$create_alias')))
            check('hand-off tags are removed from stored url and address bar', 'mwid' not in p2.get('$current_url', '') and 'mwes' not in p2.get('$current_url', '') and 'mwid' not in pg.url and 'mwes' not in pg.url, pg.url)
            # entry_utm_* has always echoed the footer's own crosspromo tag when no outside campaign exists (kept as is: the
            # Stats dashboard reads it). The first-touch answer lives in entry_source / entry_via.
            check('existing entry_utm_* behaviour preserved for footer hops', p2.get('entry_utm_source') == 'minorworks.co' and p2.get('entry_utm_medium') == 'footer', (p2.get('entry_utm_source'), p2.get('entry_utm_medium')))
        r.ctx.close()

        # 3. Meta crawler: flagged, still recorded (nothing is dropped) ---------------------------------------------
        r = Rig(browser, ua=META_UA)
        pg = r.ctx.new_page()
        pg.goto('https://outofthebox.minorworks.co/apps/explore')
        pg.evaluate('window.scrollTo(0, document.body.scrollHeight)')
        settle(pg, 2500)
        evs = [e for e in r.events if not e['event'].startswith('$') or e['event'] in ('$pageview', '$pageleave')]
        check('crawler events are still sent (nothing dropped)', len(r.named('mw_pageview')) == 1 and len(r.named('mw_scroll')) >= 1, len(r.events))
        check('every crawler event is flagged', evs and all(e['properties'].get('suspected_automation') is True and e['properties'].get('automation_hint') == 'ua-crawler' for e in evs),
              [e['properties'].get('automation_hint') for e in evs])
        r.ctx.close()

        # 3b. Scripted browser with no input: scroll events flagged ---------------------------------------------------
        r = Rig(browser, webdriver_hidden=False)
        pg = r.ctx.new_page()
        pg.goto('https://dappled.minorworks.co/')
        pg.evaluate('window.scrollTo(0, document.body.scrollHeight)')
        settle(pg, 1800)
        flagged = [e for e in r.events if e['properties'].get('suspected_automation')]
        check('webdriver browser is flagged', len(flagged) >= 1 and all(e['properties'].get('automation_hint') in ('webdriver', 'ua-crawler') for e in flagged), len(flagged))
        r.ctx.close()
        r = Rig(browser)
        pg = r.ctx.new_page()
        pg.goto('https://dappled.minorworks.co/')
        pg.evaluate('window.scrollTo(0, document.body.scrollHeight)')
        settle(pg, 1800)
        sc = r.named('mw_scroll')
        check('scrolling with no input at all is flagged no-input', sc and all(e['properties'].get('automation_hint') == 'no-input' for e in sc), [e['properties'].get('automation_hint') for e in sc])
        check('the pageview of that visit is not flagged (cannot know yet)', not r.named('mw_pageview')[0]['properties'].get('suspected_automation'))
        r.ctx.close()

        # 4. Double script tag: no duplicate collection ---------------------------------------------------------------
        r = Rig(browser)
        r.twice = True
        pg = r.ctx.new_page()
        pg.goto('https://minorworks.co/')
        settle(pg)
        human_scroll(pg)
        check('two footer script tags still give one pageview', len(r.named('mw_pageview')) == 1, len(r.named('mw_pageview')))
        check('two footer script tags still give one footer_view', len(r.named('footer_view')) <= 1, len(r.named('footer_view')))
        r.ctx.close()

        # 5. Reload and revisit ---------------------------------------------------------------------------------------
        r = Rig(browser)
        pg = r.ctx.new_page()
        pg.goto('https://minorworks.co/')
        settle(pg)
        pg.reload()
        settle(pg)
        check('a reload is two page loads, not a duplicate bug', len(r.named('mw_pageview')) == 2 and len({e['properties'].get('$session_id') for e in r.named('mw_pageview')}) == 1)
        r.ctx.close()

        # 6. Mobile: footer already visible on a short page is an initial exposure -----------------------------------
        r = Rig(browser, viewport={'width': 390, 'height': 844})
        r.tall = False
        pg = r.ctx.new_page()
        pg.goto('https://minorworks.co/')
        settle(pg, 1800)
        fv = r.named('footer_view')
        check('mobile short page: footer_view is labelled an initial exposure', fv and fv[0]['properties'].get('exposure') == 'initial' and fv[0]['properties'].get('had_input') is False,
              [(e['properties'].get('exposure'), e['properties'].get('had_input')) for e in fv])
        check('mobile: device recorded as phone', r.named('mw_pageview')[0]['properties'].get('$device_type') == 'phone')
        r.ctx.close()

        # 7. Tracking-only mode keeps working, and shows no footer ---------------------------------------------------
        r = Rig(browser)
        r.mode = 'track'
        pg = r.ctx.new_page()
        pg.goto('https://herethen.minorworks.co/')
        settle(pg)
        human_scroll(pg)
        check('track mode: pageview still collected', len(r.named('mw_pageview')) == 1)
        check('track mode: no footer_view (there is no footer)', len(r.named('footer_view')) == 0)
        check('track mode: variant recorded', r.named('mw_pageview')[0]['properties'].get('footer_variant') == 'track')
        check('track mode: no visible footer links', pg.locator('#mw-footer a[data-k]').count() == 0)
        r.ctx.close()

        # 8. Privacy regression: Do Not Track sends nothing ---------------------------------------------------------
        r = Rig(browser, dnt=True)
        pg = r.ctx.new_page()
        pg.goto('https://minorworks.co/?fbclid=abc')
        settle(pg)
        human_scroll(pg)
        check('Do Not Track: no events sent', len(r.events) == 0, len(r.events))
        r.ctx.close()

        # 9. Preview hosts are still skipped --------------------------------------------------------------------------
        r = Rig(browser)
        SITES['deploy-preview-9--minorworks.netlify.app'] = 'minorworks.co'
        pg = r.ctx.new_page()
        pg.goto('https://deploy-preview-9--minorworks.netlify.app/')
        settle(pg)
        check('preview host: no analytics sent', len(r.events) == 0, len(r.events))
        del SITES['deploy-preview-9--minorworks.netlify.app']
        r.ctx.close()

        # 10. Hand-off on homepage-style links (opt-in) -------------------------------------------------------------
        def card_href(rig, selector, url='https://minorworks.co/?fbclid=zz', ref='https://l.facebook.com/'):
            pg = rig.ctx.new_page()
            pg.goto(url, referer=ref)
            settle(pg, 1500)
            pg.evaluate("document.querySelectorAll('a').forEach(a => a.addEventListener('click', e => e.preventDefault()))")
            pg.click(selector)
            return pg, pg.evaluate("document.querySelector('%s').href" % selector)

        r = Rig(browser)
        r.handoff = True
        pg, href = card_href(r, '#card')
        q = parse_qs(urlparse(href).query)
        check('homepage card with data-handoff carries id and source label', 'mwid' in q and q.get('mwes') == ['facebook'], href)
        check('card keeps its own address otherwise', urlparse(href).path == '/about' and urlparse(href).hostname == 'herethen.minorworks.co', href)
        check('outside link is never decorated', 'mwid' not in pg.evaluate("document.querySelector('#ext').href") and (pg.click('#ext') or True) and 'mwid' not in pg.evaluate("document.querySelector('#ext').href"))
        pg.click('#same')
        check('same-site link is never decorated', 'mwid' not in pg.evaluate("document.querySelector('#same').href"))
        r.clear()
        r.ctx.close()

        r = Rig(browser)
        r.handoff = True
        pg = r.ctx.new_page()
        pg.goto('https://minorworks.co/?fbclid=zz', referer='https://l.facebook.com/')
        settle(pg, 1500)
        pg.click('#card')
        pg.wait_for_url(re.compile(r'herethen'), timeout=8000)
        settle(pg, 2000)
        pv = r.named('mw_pageview')[-1]['properties']
        check('card journey: next site keeps original source', pv.get('entry_source') == 'facebook' and pv.get('entry_via') == 'carried', (pv.get('entry_source'), pv.get('entry_via')))
        check('card journey: ids linked and tags removed', len(r.named('$create_alias')) == 1 and 'mwid' not in pg.url and 'mwes' not in pg.url, pg.url)
        check('card journey: immediate source recorded', pv.get('prev_site') == 'minorworks.co', pv.get('prev_site'))
        r.ctx.close()

        r = Rig(browser)  # no data-handoff: games and other sites are unchanged
        pg, href = card_href(r, '#card')
        check('without data-handoff the link is left exactly as written', href == 'https://herethen.minorworks.co/about', href)
        r.ctx.close()

        r = Rig(browser, dnt=True)
        r.handoff = True
        pg, href = card_href(r, '#card')
        check('opted out: no id is handed over', 'mwid' not in href and 'mwes' not in href, href)
        r.ctx.close()

        # 11. Game events (1.12.0): game_started and game_finished through the footer -----------------------------------
        GAME_NAMES = ('game_started', 'game_finished')
        ALLOWED = {'attempt_id', 'outcome', 'score', 'score_max', 'play_kind', 'puzzle_id', 'puzzle_date', 'game_mode', 'duration_s', 'analytics_event_schema'}
        GOOD = {'attempt_id': 'a1b2c3', 'play_kind': 'daily', 'puzzle_date': '2026-12-20', 'puzzle_id': 'op-2026.12.20', 'game_mode': 'five-set', 'score': 27, 'score_max': 50}

        def send(pg, name, props):
            pg.evaluate("([n, p]) => window.dispatchEvent(new CustomEvent('mwfooter:send', { detail: { name: n, props: p } }))", [name, props])

        def games(rig, aid=None):
            out = [e for e in rig.events if e.get('event') in GAME_NAMES]
            return [e for e in out if aid is None or e['properties'].get('attempt_id') == aid]

        def open_page(rig, url='https://minorworks.co/'):
            pg = rig.ctx.new_page()
            pg.goto(url)
            settle(pg, 1200)
            return pg

        # 11a. good properties arrive with site and footer_version; extras and finish-only fields are dropped
        r = Rig(browser)
        pg = open_page(r)
        base_keys = set(r.named('mw_pageview')[0]['properties']) | {'is_internal', 'role', 'suspected_automation', 'automation_hint'}
        extras = {'answer': 'secret-answer-xyz', 'email': 'someone@example.org', 'free_text': 'hello there', 'site': 'evil', 'footer_version': '0.0.1', '$ip': '1.2.3.4', 'outcome': 'win', 'duration_s': 95}
        send(pg, 'game_started', dict(GOOD, **extras))
        settle(pg, 500)
        gs = games(r, 'a1b2c3')
        check('game_started: one request reaches PostHog', len(gs) == 1 and gs[0]['event'] == 'game_started', len(gs))
        gp = (gs or [{'properties': {}}])[0]['properties']
        check('game_started: site and footer_version come from the footer', gp.get('site') == 'minorworks.co' and gp.get('footer_version') == VERSION, (gp.get('site'), gp.get('footer_version')))
        check('game_started: $host is the page host', gp.get('$host') == 'minorworks.co', gp.get('$host'))
        check('game_started: allowed properties kept', all(gp.get(k) == v for k, v in GOOD.items()) and gp.get('analytics_event_schema') == 1, {k: gp.get(k) for k in GOOD})
        check('game_started: extra properties dropped', not any(k in gp for k in ('answer', 'email', 'free_text', '$ip')) and 'secret-answer-xyz' not in json.dumps(r.events), [k for k in ('answer', 'email', 'free_text', '$ip') if k in gp])
        check('game_started: nothing outside the allow-list or the footer own fields', not (set(gp) - base_keys - ALLOWED), sorted(set(gp) - base_keys - ALLOWED))
        check('game_started: outcome and duration_s are finish-only', 'outcome' not in gp and 'duration_s' not in gp, (gp.get('outcome'), gp.get('duration_s')))
        send(pg, 'game_finished', dict(GOOD, outcome='complete', duration_s=95))
        settle(pg, 500)
        gf = games(r, 'a1b2c3')
        gf = [e for e in gf if e['event'] == 'game_finished']
        fp = (gf or [{'properties': {}}])[0]['properties']
        check('game_finished: arrives with outcome and duration_s', len(gf) == 1 and fp.get('outcome') == 'complete' and fp.get('duration_s') == 95 and fp.get('analytics_event_schema') == 1, (len(gf), fp.get('outcome'), fp.get('duration_s')))
        check('game events carry no automation flag on a human visit', not (gp.get('suspected_automation') or fp.get('suspected_automation')))

        # 11b. unknown names and bad values are dropped
        r.clear()
        for nm in ('game_cheated', 'puzzle_started', 'constructor', '__proto__', 'toString', 'hasOwnProperty', 123, None):
            send(pg, nm, {'attempt_id': 'zz1'})
        pg.evaluate("window.dispatchEvent(new CustomEvent('mwfooter:send'))")
        pg.evaluate("window.dispatchEvent(new CustomEvent('mwfooter:send', { detail: null }))")
        settle(pg, 500)
        check('unknown event names: nothing sent', len(r.events) == 0, [e.get('event') for e in r.events])
        bad = {'attempt_id': 'bad1', 'outcome': 'won', 'score': -1, 'score_max': 100001, 'play_kind': 'weekly', 'puzzle_date': '2026-02-30',
               'game_mode': 'Bad Mode!', 'duration_s': 90000, 'puzzle_id': 'has space'}
        send(pg, 'game_finished', bad)
        send(pg, 'game_finished', {'attempt_id': 'bad2', 'score': 1.5, 'score_max': '12', 'duration_s': 2.5, 'puzzle_date': '12/20/2026', 'game_mode': 'x' * 33, 'puzzle_id': 'p' * 65})
        settle(pg, 500)
        b1 = games(r, 'bad1'); b2 = games(r, 'bad2')
        check('bad values: the event is kept and each bad property is dropped', len(b1) == 1 and not (set(b1[0]['properties']) & (set(bad) - {'attempt_id'})), sorted(set(b1[0]['properties']) & set(bad)) if b1 else 'no event')
        check('bad values: fractions, strings and over-long text dropped', len(b2) == 1 and not (set(b2[0]['properties']) & {'score', 'score_max', 'duration_s', 'puzzle_date', 'game_mode', 'puzzle_id'}), sorted(set(b2[0]['properties']) & {'score', 'score_max', 'duration_s', 'puzzle_date', 'game_mode', 'puzzle_id'}) if b2 else 'no event')
        send(pg, 'game_finished', {'attempt_id': 'edge1', 'score': 0, 'score_max': 100000, 'duration_s': 86400, 'outcome': 'gave_up', 'play_kind': 'practice', 'puzzle_date': '2028-02-29'})
        send(pg, 'game_finished', {'attempt_id': 'edge2', 'outcome': 'win', 'play_kind': 'bonus'})
        send(pg, 'game_finished', {'attempt_id': 'edge3', 'outcome': 'loss', 'play_kind': 'archive'})
        settle(pg, 500)
        e1 = (games(r, 'edge1') or [{'properties': {}}])[0]['properties']
        check('boundary values accepted: 0, 100000, 86400, leap day, gave_up, practice',
              e1.get('score') == 0 and e1.get('score_max') == 100000 and e1.get('duration_s') == 86400 and e1.get('outcome') == 'gave_up'
              and e1.get('play_kind') == 'practice' and e1.get('puzzle_date') == '2028-02-29', {k: e1.get(k) for k in ALLOWED})
        check('every outcome and play_kind value is accepted', games(r, 'edge2') and games(r, 'edge2')[0]['properties'].get('outcome') == 'win' and games(r, 'edge3') and games(r, 'edge3')[0]['properties'].get('outcome') == 'loss' and games(r, 'edge3')[0]['properties'].get('play_kind') == 'archive')

        # 11c. missing or invalid attempt_id: nothing sent
        r.clear()
        for nm in GAME_NAMES:
            send(pg, nm, {'play_kind': 'daily'})
            send(pg, nm, {'attempt_id': ''})
            send(pg, nm, {'attempt_id': 'a' * 65})
            send(pg, nm, {'attempt_id': 'has space'})
            send(pg, nm, {'attempt_id': 'semi;colon'})
            send(pg, nm, {'attempt_id': 12345})
            send(pg, nm, {'attempt_id': {'x': 1}})
            send(pg, nm, None)
            send(pg, nm, 'a1b2c3')
        settle(pg, 500)
        check('missing or invalid attempt_id: nothing sent', len(r.events) == 0, [(e.get('event'), e['properties'].get('attempt_id')) for e in r.events])
        send(pg, 'game_started', {'attempt_id': 'A' * 64})
        send(pg, 'game_started', {'attempt_id': 'Mixed_Case-9'})
        settle(pg, 400)
        check('64-character and mixed-case attempt ids are valid', len(games(r)) == 2, len(games(r)))

        # 11d. the same (event, attempt_id) twice: one request, kept across a reload; last 200 pairs kept
        r.clear()
        send(pg, 'game_started', {'attempt_id': 'dup1'})
        send(pg, 'game_started', {'attempt_id': 'dup1', 'score': 5})
        send(pg, 'game_finished', {'attempt_id': 'dup1'})
        send(pg, 'game_finished', {'attempt_id': 'dup1'})
        settle(pg, 500)
        check('same attempt_id twice: one request per event name', len(games(r, 'dup1')) == 2 and sorted(e['event'] for e in games(r, 'dup1')) == ['game_finished', 'game_started'], [e['event'] for e in games(r, 'dup1')])
        pg.reload()
        settle(pg, 1200)
        send(pg, 'game_started', {'attempt_id': 'dup1'})
        settle(pg, 400)
        check('same attempt_id after a reload: still one request', len(games(r, 'dup1')) == 2, len(games(r, 'dup1')))
        stored = pg.evaluate("JSON.parse(localStorage.getItem('mw:game-sent') || '[]')")
        check('sent pairs are kept in localStorage under mw:game-sent', 'game_started:dup1' in stored and 'game_finished:dup1' in stored, stored[-4:])
        pg.evaluate("for (let i = 0; i < 205; i++) window.dispatchEvent(new CustomEvent('mwfooter:send', { detail: { name: 'game_started', props: { attempt_id: 'cap' + i } } }))")
        settle(pg, 800)
        stored = pg.evaluate("JSON.parse(localStorage.getItem('mw:game-sent') || '[]')")
        check('only the last 200 pairs are kept', len(stored) == 200 and stored[-1] == 'game_started:cap204' and 'game_started:cap4' not in stored and 'game_started:cap5' in stored, (len(stored), stored[:1]))
        before = len(games(r, 'cap0'))
        send(pg, 'game_started', {'attempt_id': 'cap0'})
        settle(pg, 400)
        check('a pair that fell out of the last 200 can be sent again', len(games(r, 'cap0')) == before + 1, (before, len(games(r, 'cap0'))))
        r.ctx.close()

        # 11e. queued before the footer loads: sent once after boot, then push() sends at once
        QUEUE_INIT = ("window.MWFooterQueue = window.MWFooterQueue || [];"
                      "window.MWFooterQueue.push({ name: 'game_started', props: { attempt_id: 'q1', play_kind: 'daily', answer: 'nope' } });"
                      "window.MWFooterQueue.push({ name: 'game_started', props: { play_kind: 'daily' } });"
                      "window.MWFooterQueue.push({ name: 'bogus', props: { attempt_id: 'q2' } });"
                      "window.MWFooterQueue.push(null);")
        r = Rig(browser, init=[QUEUE_INIT])
        pg = open_page(r)
        q1 = games(r, 'q1')
        q1p = (q1 or [{'properties': {}}])[0]['properties']
        check('queued before load: sent once after boot', len(q1) == 1 and q1[0]['event'] == 'game_started', len(q1))
        check('queued before load: invalid and unknown items dropped, extras dropped', len(games(r)) == 1 and 'answer' not in q1p and not games(r, 'q2'), len(games(r)))
        check('queued before load: site and footer_version are right', q1p.get('site') == 'minorworks.co' and q1p.get('footer_version') == VERSION)
        kind = pg.evaluate("[Array.isArray(window.MWFooterQueue), typeof window.MWFooterQueue.push]")
        check('the queue is replaced by an object with push()', kind == [False, 'function'], kind)
        pg.evaluate("window.MWFooterQueue = window.MWFooterQueue || []; window.MWFooterQueue.push({ name: 'game_finished', props: { attempt_id: 'q1', outcome: 'complete' } })")
        settle(pg, 400)
        check('push() after boot sends straight away', len(games(r, 'q1')) == 2 and games(r, 'q1')[-1]['event'] == 'game_finished', len(games(r, 'q1')))
        pg.reload()
        settle(pg, 1200)
        check('the same queued item after a reload is not counted twice', len(games(r, 'q1')) == 2, len(games(r, 'q1')))
        r.ctx.close()

        # 11f. consent, opt-out, GPC and Do Not Track: nothing sent
        r = Rig(browser, tz='Europe/Berlin')
        pg = open_page(r)
        send(pg, 'game_started', {'attempt_id': 'eu0'})
        settle(pg, 500)
        check('EU time zone, no consent yet: nothing sent', len(r.events) == 0, len(r.events))
        pg.locator('button[data-consent="granted"]').first.click()
        settle(pg, 800)
        r.clear()
        send(pg, 'game_started', {'attempt_id': 'eu0'})
        send(pg, 'game_started', {'attempt_id': 'eu1'})
        settle(pg, 500)
        check('EU, after Accept: sent, and a pair dropped before consent can still be sent', len(games(r, 'eu0')) == 1 and len(games(r, 'eu1')) == 1, (len(games(r, 'eu0')), len(games(r, 'eu1'))))
        r.ctx.close()

        r = Rig(browser, tz='Europe/Berlin', init=["localStorage.setItem('mw:consent', 'denied');"])
        pg = open_page(r)
        send(pg, 'game_started', {'attempt_id': 'den1'})
        settle(pg, 500)
        check('EU, consent denied: nothing sent', len(r.events) == 0, len(r.events))
        r.ctx.close()

        for label, rig_args in (
            ('mw-optout', dict(init=["localStorage.setItem('mw-optout', '1');"])),
            ('Global Privacy Control', dict(init=["Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true });"])),
            ('Do Not Track', dict(dnt=True)),
        ):
            r = Rig(browser, **rig_args)
            pg = open_page(r)
            send(pg, 'game_started', {'attempt_id': 'opt1'})
            send(pg, 'game_finished', {'attempt_id': 'opt1', 'outcome': 'complete'})
            pg.evaluate("window.MWFooterQueue = window.MWFooterQueue || []; window.MWFooterQueue.push({ name: 'game_started', props: { attempt_id: 'opt2' } })")
            settle(pg, 500)
            check(label + ': no game event and no events at all', len(r.events) == 0, [e.get('event') for e in r.events])
            r.ctx.close()

        # 11g. owner mode, preview hosts, automation flag, tracking-only pages
        r = Rig(browser, init=["localStorage.setItem('mw:owner', 'mw_owner_0123456789abcdef');"])
        pg = open_page(r)
        send(pg, 'game_started', {'attempt_id': 'own1'})
        settle(pg, 500)
        o = games(r, 'own1')
        check('owner mode: game event is flagged is_internal', len(o) == 1 and o[0]['properties'].get('is_internal') is True and o[0].get('distinct_id') == 'mw_owner_0123456789abcdef', (len(o), o[0]['properties'].get('is_internal') if o else None))
        r.ctx.close()

        SITES['deploy-preview-9--minorworks.netlify.app'] = 'minorworks.co'
        r = Rig(browser)
        pg = open_page(r, 'https://deploy-preview-9--minorworks.netlify.app/')
        send(pg, 'game_started', {'attempt_id': 'prev1'})
        settle(pg, 500)
        check('preview host: game event not sent', len(r.events) == 0, len(r.events))
        r.ctx.close()
        r = Rig(browser, previews=True)
        pg = open_page(r, 'https://deploy-preview-9--minorworks.netlify.app/')
        send(pg, 'game_started', {'attempt_id': 'prev1'})
        settle(pg, 500)
        check('preview host with data-previews="on": game event sent', len(games(r, 'prev1')) == 1, len(games(r, 'prev1')))
        r.ctx.close()
        del SITES['deploy-preview-9--minorworks.netlify.app']

        r = Rig(browser, ua=META_UA)
        pg = open_page(r)
        send(pg, 'game_started', {'attempt_id': 'bot1'})
        settle(pg, 500)
        b = games(r, 'bot1')
        check('crawler user agent: game event is sent with the automation flag, not dropped', len(b) == 1 and b[0]['properties'].get('suspected_automation') is True, (len(b), b[0]['properties'].get('suspected_automation') if b else None))
        r.ctx.close()

        r = Rig(browser)
        r.mode = 'track'
        pg = open_page(r, 'https://dappled.minorworks.co/')
        send(pg, 'game_started', {'attempt_id': 'trk1', 'play_kind': 'practice'})
        settle(pg, 500)
        t = games(r, 'trk1')
        check('tracking-only page (data-mode="track"): game event sent for the right site', len(t) == 1 and t[0]['properties'].get('site') == 'dappled' and t[0]['properties'].get('$host') == 'dappled.minorworks.co', (len(t), t[0]['properties'].get('site') if t else None))
        r.ctx.close()

        # 11h. contact_submit works as before and takes nothing from the game list
        r = Rig(browser)
        pg = open_page(r)
        r.clear()
        send(pg, 'contact_submit', {'from_site': 'Dappled!!', 'attempt_id': 'leak1', 'score': 9, 'message': 'typed text'})
        settle(pg, 500)
        cs = r.named('contact_submit')
        cp = (cs or [{'properties': {}}])[0]['properties']
        check('contact_submit unchanged: sent with a cleaned from_site', len(cs) == 1 and cp.get('from_site') == 'dappled', (len(cs), cp.get('from_site')))
        check('contact_submit unchanged: no game or typed fields pass', not any(k in cp for k in ('attempt_id', 'score', 'message')) and 'typed text' not in json.dumps(r.events), [k for k in ('attempt_id', 'score', 'message') if k in cp])
        check('contact_submit does not create a game event', len(games(r)) == 0)
        r.ctx.close()

        browser.close()

    failed = [r for r in results if not r[1]]
    print('\n%d checks, %d failed (footer %s)' % (len(results), len(failed), VERSION))
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    run()
