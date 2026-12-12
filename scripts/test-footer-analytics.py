#!/usr/bin/env python3
"""
Footer analytics regression tests (footer.js 1.11.0).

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


def page_html(site, mode='', twice=False, tall=True, handoff=False):
    tag = '<script src="https://minorworks.co/footer.js" data-site="%s"%s%s defer></script>' % (site, (' data-mode="%s"' % mode) if mode else '', ' data-handoff="links"' if handoff else '')
    body = ('<div style="height:3000px">tall page</div>' if tall else '<p>short page</p>')
    body += '<a id="card" href="https://herethen.minorworks.co/about">card</a> <a id="ext" href="https://example.org/x">ext</a> <a id="same" href="/local">same</a>'
    return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>%s</title></head><body>%s%s%s</body></html>' % (site, body, tag, tag if twice else '')


class Rig:
    def __init__(self, browser, ua=HUMAN_UA, webdriver_hidden=True, viewport=None, dnt=False):
        self.events = []
        args = dict(user_agent=ua)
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
            return route.fulfill(status=200, body=page_html(SITES[u.hostname], self.mode, self.twice, self.tall, self.handoff), content_type='text/html')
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

        browser.close()

    failed = [r for r in results if not r[1]]
    print('\n%d checks, %d failed (footer %s)' % (len(results), len(failed), VERSION))
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    run()
