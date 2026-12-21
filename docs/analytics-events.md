# Minor Works shared analytics: event definitions

Applies to `public/footer.js` **1.12.0** (analytics schema 2; game events carry their own `analytics_event_schema` 1). Events go to the shared PostHog project by plain HTTP.
No SDK autocapture and no session replay. Tests: `python3 scripts/test-footer-analytics.py`.

## Events

| Event | Fires | One per | Counts as a visit? |
|---|---|---|---|
| `mw_pageview` | when the footer script runs on a page load | page load | **Yes. This is the visit count.** |
| `$pageview` / `$pageleave` | native page view and exit on sites without their own PostHog SDK; one per route in single-page sites | page view | Yes on non-SDK sites. Do not add to `mw_pageview` |
| `footer_view` | footer is at least 25% on screen | page load | **No. An exposure.** See `exposure` below |
| `footer_click` | a link in the footer is clicked | click | No. Intent to move on |
| `mw_scroll` | scroll reaches 25 / 50 / 75 / 100% | up to **4 per page load** | **No. Never count these events as visits** |
| `mw_engaged` | active seconds, sent when the tab is hidden or closed | up to a few per page load | No. Engagement |
| `mw_outbound` | a click on a non-footer link to another host (`to_minorworks` says if it is one of ours) | click | No |
| `$create_alias`, `$identify` | joins two anonymous ids (footer link hand-off) or marks the owner | hop | No |
| `game_started` | a game reports that a play began (**new in 1.12.0**, sent through the footer) | play (`attempt_id`) | **No. Gameplay.** See "Game events" below |
| `game_finished` | a game reports that a play ended (**new in 1.12.0**) | play (`attempt_id`) | **No. Gameplay.** See "Game events" below |
| game events (`bp_*`, `puzzle_*`, `clue_*` ...) | set by each game, older and separate from the two above | per game | Gameplay. Measured independently of the footer |

Sites that run their own PostHog SDK (`analytics.sdkSites` in the manifest: Ballpark and Venny) send `$pageview` from the SDK. The footer
still sends `mw_pageview`. They are two counts of the same visit. Use one per report, never the sum.

## Properties on every event

`site` (project id) · `$host` · `$pathname` · `$current_url` (query kept, **ad click ids and hand-off tags removed**) · `$referrer` ·
`$referring_domain` · `$device_type` · `$session_id` · `footer_version` · `footer_variant` (`full` or `track`) · `analytics_schema` (2)

### Automation flags (new in 1.11.0)

`suspected_automation: true` plus `automation_hint` when something looks off. **Events are still sent.** The flag lets a report leave them out.

| `automation_hint` | Meaning |
|---|---|
| `ua-crawler` | user agent names a crawler or preview fetcher (Meta, Google, Lighthouse, headless Chrome ...) |
| `webdriver` | the browser says it is scripted |
| `no-input` | only on `mw_scroll` and `mw_engaged`: scrolling happened with no touch, click, key or wheel. Real visitors always do one of these |

The flag is a heuristic. A crawler that hides its user agent and fakes input will not be flagged. Reports should also be able to use
location (see the review) as a second signal.

### Attribution (new in 1.11.0)

Two questions are answered separately.

| Property | Answers | Values |
|---|---|---|
| `entry_source` | How did this visit **first** reach any Minor Works page? | `facebook`, `google`, a `utm_source`, a referring domain, `direct`, or `property` when only an earlier Minor Works page is known |
| `entry_via` | How do we know | `utm` · `click_id` · `carried` · `referrer` · `direct` · `property` |
| `entry_referrer_domain` | Referring domain at first touch | domain only |
| `entry_click_id_type` / `click_id_type` | Which ad click id was on the address (`fbclid`, `gclid` ...) | the **name only. The value is never stored** |
| `prev_site` | Which Minor Works property sent them here (**immediate** source) | site id or domain |
| `utm_*` | This page's own address | as before |
| `entry_utm_*` | First outside campaign in this visit | as before. Unchanged in 1.11.0 |

Rules:
1. First touch wins for the length of a visit (the tab, until the visit id renews after 30 quiet minutes or 24 hours).
2. A new outside campaign (`utm_source` not from the footer, or an ad click id arriving from outside) replaces it.
3. A visit that begins on a Minor Works page and is only known from a footer link says `property`, unless the link carried a label (`carried`).
4. The footer's cross-site links (and homepage cards where `data-handoff="links"` is set) carry `mwid` (anonymous id, as before) **and `mwes` (a short label such as `facebook`)**. The next site reads both
   and removes them from the address bar and from stored URLs.
5. Nothing is carried when the visitor has opted out or sent Do Not Track / GPC. No cookies are used.

### `footer_view` extras (new in 1.11.0)

`exposure`: `initial` (on screen with no scroll and no input, such as a short page or a tall phone) or `scrolled`. `seconds_since_load`, `had_input`.
Report footer reach with `exposure = 'scrolled'`. Never present `footer_view` as visitors.

## Game events (new in 1.12.0)

Any game can count its plays with no PostHog code of its own. The footer owns consent, opt-out, the anonymous id, the owner flag, the
automation flag and the preview-host rule. A game only says that a play started or finished.

**How a game reports** (either way works; the queue is safe before the footer script has loaded):

```js
window.MWFooterQueue = window.MWFooterQueue || [];
window.MWFooterQueue.push({ name: 'game_started', props: { attempt_id: 'a1b2c3', play_kind: 'daily', puzzle_date: '2026-12-20' } });
// or, once the footer is running:
window.dispatchEvent(new CustomEvent('mwfooter:send', { detail: { name: 'game_finished', props: { attempt_id: 'a1b2c3', outcome: 'complete', score: 27 } } }));
```

On boot the footer takes everything waiting in `window.MWFooterQueue` through the same door, then replaces the array with an object whose `push()` sends at
once. Items that arrive before the site and manifest are known wait up to about 30 seconds for the first render. They are sent with the time they are
released, so a very early event can be stamped up to a few seconds late.

**Properties.** Only these pass. Anything else is dropped, so no answers or free text can leak. A bad value drops that property, not the event.

| Property | Event | Rule |
|---|---|---|
| `attempt_id` | both | **Required.** Letters, digits, hyphen, underscore. 1 to 64 characters. Missing or invalid: the whole event is dropped |
| `outcome` | `game_finished` only | `win`, `loss`, `complete` or `gave_up` |
| `score`, `score_max` | both | whole numbers 0 to 100000 |
| `play_kind` | both | `daily`, `archive`, `practice` or `bonus` |
| `puzzle_id` | both | letters, digits, hyphen, underscore, dot. At most 64 |
| `puzzle_date` | both | a real date as `YYYY-MM-DD` |
| `game_mode` | both | lowercase letters, digits, hyphen. At most 32 |
| `duration_s` | `game_finished` only | whole seconds 0 to 86400 |
| `analytics_event_schema` | both | added by the footer: `1` |

The footer adds `site`, `footer_version`, `$host` and the rest of the properties every event carries. A `site` sent by a game is ignored.

**One play, one start, one finish.** Games own their attempt ids. As a backstop the footer sends each (event name, `attempt_id`) pair at most once per
browser and keeps the last 200 pairs in local storage (`mw:game-sent`). This only catches repeats from a refresh or a resume. A pair is recorded only when
the event really goes out, so an event dropped for missing consent can still be sent later.

**When nothing is sent:** EU or UK time zone before consent (or after "No thanks"), `mw-optout`, Global Privacy Control, Do Not Track, preview and local hosts
(unless the script tag has `data-previews="on"`), and any unknown event name. Owner browsers are sent with `is_internal: true`. Events that look automated are
sent with `suspected_automation` like every other event.

**Reading it.** Count plays as distinct `attempt_id` on `game_started` and `game_finished` by `site`. A start with no finish is an abandoned play. These events
also reach the footer's other outputs (the `mwfooter:event` page event, GA4 when the site loads it, and the first-party beacon when the manifest sets one), because
they go through the same `track()` as every other footer event.

**Each game's page must allow `https://us.i.posthog.com` in its Content-Security-Policy `connect-src`, or nothing arrives.**

Studio Stats does not show the two events yet. Adding them to the started/finished map in `src/lib/stats/model.ts` is a separate follow-up.

## Known limitations

- **Cross-property journeys are linked through footer links and, on the studio homepage, its project cards** (script tag `data-handoff="links"`,
  added in 1.11.0, off by default elsewhere). Links inside games are **not** decorated: each game's developer would add the same attribute to that
  site's footer tag. Before 1.11.0 only about 1 hop in 10 carried `mwid` (87 outbound clicks vs 9 aliases, Dec 9 to 11).
- Browser and OS fields are empty on every event except `$pageview` (the footer sends the user agent there only). Use `automation_hint`.
- PostHog stores an approximate city and country for each event. That is what exposed the crawler traffic.
- GA4 receives `footer_view`, `footer_click` and the others as events when `data-ga="load"`. GA4 has its own bot filtering. Not inspected for the review.
- Safari, iPhone Safari and Facebook's in-app browser were **not** run. Tests use Chromium with a mobile profile.
- Game events need a game to call the door. Until a game ships that call, none arrive from it. Outcome words differ between games built before 1.12.0
  (`completed`, `solved`): games must send `complete`, or the property is dropped.
- History before 1.11.0 has none of the new properties. Do not rewrite it. Use the signals in the review to leave crawler traffic out at read time.

## Version history

| Footer | Change that affects analytics |
|---|---|
| 1.12.0 | `game_started` and `game_finished` accepted through `mwfooter:send` and `window.MWFooterQueue`, with an allow-list of cleaned properties, `analytics_event_schema` 1 and a sent-once backstop (`mw:game-sent`). Nothing else changed |
| 1.11.0 | Automation flags. First-touch `entry_source` and `prev_site`. Click ids and hand-off tags removed from stored URLs. `footer_view` exposure fields. `footer_variant`, `analytics_schema`. Double-load guard set at script start |
| 1.10.0 | `data-mode="track"` (tracking only). `MWFooter.openPrivacyChoices()` |
| 1.9 and earlier | See git history |
