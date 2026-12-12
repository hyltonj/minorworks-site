# Footer and analytics integrity review: Dec 10 to 11, 2026

Status: findings, proposed corrections and an isolated release candidate. **Nothing is deployed. No data was changed or deleted.**
Times are UTC unless noted (ET is 5 hours behind). Sources: PostHog project 747271 (queried read-only), `public/footer.js` 1.10.0, the live-site
user agents PostHog captured. **GA4 was not inspected** (its reporting routes need the stats passphrase).

## Headline

Most of the footer events are not people. **Meta's own crawler visited Out of the Box thousands of times and ran the footer script each time.**
The real Facebook visitors are a few hundred and they behave like people. The footer code did not cause the inflation. It also has no way to tell a crawler from a visitor, and it
lost first-touch attribution when a visitor moved between properties.

## What the numbers say (Dec 10 00:00 to Dec 12 04:45 UTC)

| Event | Total | of which Out of the Box |
|---|---|---|
| `mw_pageview` | 9,739 | 8,321 (85%) |
| `footer_view` | 5,987 | 5,893 (98%) |
| `mw_scroll` | 26,351 | 24,225 (92%) |
| `mw_engaged` | 1,160 | 8 (<1%) |

### Confirmed

1. **Out of the Box traffic is Meta crawling.** Of 6,951 `$pageview` events on that site since Dec 9, 6,940 carry the user agent `meta-webindexer` and 4 more
   `meta-externalagent`. Both identify themselves as Meta. 99.9% (8,628 of 8,636) of its pageviews come from US cities that are data-centre towns
   (New Albany OH, Gallatin TN, DeKalb IL, Fort Worth, Prineville, Los Lunas, Huntsville and similar).
2. Every one of those visits has a **new visitor id**, a direct referrer and no browser fields. The first scroll arrives a median of 1.6 seconds after the pageview
   (10th percentile 15 milliseconds). Volume is flat at 60 to 240 an hour around the clock. Daily pageviews: Dec 8 **22**, Dec 9 **315**, Dec 10 **4,336**, Dec 11 **3,481**.
3. `mw_scroll` is up to four events per page load by design (25/50/75/100%). A crawler that scrolls the whole page produces about three per visit. This, not duplication, explains the large scroll count.
4. **No duplicate initialisation was found.** `footer_view` is one per visitor id on 5,981 ids. Of 1,768 non-crawler pageviews, 96 groups repeat the same id, URL and visit; the gaps
   (median 4 minutes on HereThen, over an hour on Ballpark) are reloads and revisits. Only one pair was under 2 seconds.
5. **Facebook visitors are real.** 384 `mw_pageview` on the homepage and 113 or more on HereThen arrived with a facebook.com, l.facebook.com or lm.facebook.com referrer, from
   places like Jamaica Plain, Boston, Cebu City, Dhaka and Lagos, with matching `mw_engaged` events. The first homepage arrival was 15:56 UTC on Dec 11; HereThen's was 16:31 UTC on Dec 10.
6. **570 of 1,768 non-crawler pageviews carried an `fbclid`.** Facebook arrivals are told apart today only by the referrer. `utm_*` is on just 37 pageviews, so entry UTM properties are empty for Facebook traffic. That is expected, not a bug: the links had no UTM tags.
7. **Premature footer_view:** the ratio on real traffic is low (homepage 35 `footer_view` to 436 pageviews) so there is no flood. It could not be distinguished from an immediate exposure. 1.11.0 now says which it was.

### Journeys

Of 495 people with a Facebook arrival, **one** visited more than one property. That person is the owner (the `mw_owner_` id, eight properties, 239 events). **No confirmed visitor journey from Facebook to a second property or into gameplay exists in the data.**
Why this is only half an answer: footer links carry an id hand-off but homepage cards and in-game links do not. Dec 9 to 11 shows 87 clicks to other Minor Works hosts and only 9 linked ids, so about 1 hop in 10 can be followed. Journeys beyond that are **unrecoverable, not absent**. Ballpark gameplay does join to footer ids.

### Inferred, not confirmed

- That the crawler visits are "Meta" rests on the self-declared user agent and the location pattern. I could not confirm network ownership.
- **Why Meta crawled Out of the Box is unknown.** It may be linked from a post, a shared page or Meta's own indexing. This review did not find a link between the Facebook promotion and the crawl.
- Those crawls probably reached GA4 as well (the footer loads GA4). GA4 may filter some. Check GA4 for sessions from Ohio, Tennessee and Illinois on the Out of the Box host.

## Other findings

- Owner visits are flagged `is_internal` and are still in raw counts.
- **The Stats dashboard counts the crawler visits as visitors right now** (Overview and the Out of the Box page). That is a read-side issue, fixable without touching history. Not changed in this branch.
- Ballpark and Venny send both `$pageview` (SDK) and `mw_pageview` (footer) by design. They are not additive.

## Proposed corrections (all in footer 1.11.0, branch `footer-analytics-integrity`)

| Problem | Correction |
|---|---|
| Crawlers and scripted browsers cannot be told from visitors | `suspected_automation` and `automation_hint` on every event. Nothing is dropped |
| First-touch source lost between properties | `entry_source`, `entry_via`, `prev_site`. Footer links also carry a short `mwes` label |
| Ad click ids stored in URLs | removed from `$current_url`; only the id type is kept |
| `mwid` could stay in a stored URL | removed from stored URLs, and from the address bar even when invalid |
| Exposure looks like a visit | `footer_view` gains `exposure`, `seconds_since_load`, `had_input`. Documented as not a visit |
| Hard to trace anomalies to a release | `footer_version` (already present), plus `footer_variant` and `analytics_schema` |
| Second script tag could double-send | guard set at script start, not at mount |
| Homepage cards lose the visitor between properties | opt-in `data-handoff="links"` adds `mwid` / `mwes` to links to other Minor Works hosts at click time. Set on the studio site only |

Preserved: consent banner, Do Not Track and GPC, preview-host skipping, owner mode, `entry_utm_*` exactly as before, tracking-only mode, link decoration for footer links, no cookies.

## Tests

`python3 scripts/test-footer-analytics.py` runs the real footer in headless Chromium against stubbed hosts. **47 checks, all pass on 1.11.0.** The same suite on 1.10.0 fails the new-capability checks (the new capabilities) and passes the others
(double tag, reload, Do Not Track, preview hosts, tracking-only), so the tests do discriminate and the preserved behaviours are unchanged.
Covered: Facebook link to the homepage to a second property, per-property identification, no duplicate events, exposure vs click, flags for a Meta-style crawler and a scripted browser, mobile profile, tracking-only mode, privacy opt-out.
**Not covered, still unverified:** desktop Safari, iPhone Safari, Facebook's in-app browser, real gameplay events, GA4. Verify these on a draft deploy.

## Decisions for the owner

1. **Out of the Box and Meta's crawler.** Leave it, or ask Meta's crawlers to stay away with `robots.txt` on that site (a separate repo; it may reduce Meta AI search presence).
2. **Dashboard.** Approve a read-time filter that leaves out `suspected_automation` and the `meta-*` user agents by default, with a toggle. History stays untouched.
3. **Link decoration. Decided: homepage cards only** (owner approved Dec 11). Built as the opt-in `data-handoff="links"`, set only in the studio site's footer tag. In-game links stay as they are until each game's developer adds the same attribute.
4. **Release.** Merge the draft PR, then deploy to production when you say. Check a draft first on Safari, iPhone and the Facebook browser.
