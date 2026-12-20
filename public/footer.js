/*! Minor Works shared footer · v1.12.0
 *  One script, one manifest, every property.
 *  Usage:  <script src="https://minorworks.co/footer.js" data-site="dappled" defer></script>
 *  Tracking only (no visible footer; for sites with their own footer):
 *          <script src="https://minorworks.co/footer.js" data-site="herethen" data-mode="track" data-ga="load" defer></script>
 *          Then link "Privacy choices" to: window.MWFooter && MWFooter.openPrivacyChoices()
 *  Docs:   see INSTALL.md; event definitions in docs/analytics-events.md
 *  Homepage-style links also carry the cross-site hand-off when the tag has data-handoff="links" (off by default).
 *  1.12.0: games can report game_started and game_finished through the footer. A game pushes onto window.MWFooterQueue
 *          (or dispatches 'mwfooter:send'); only allow-listed, cleaned properties pass, and each event goes through the
 *          same consent, opt-out, owner, automation and preview-host rules as every other event.
 *  1.11.0: analytics integrity. Every event now says if it looks automated (flag only, nothing is dropped), carries
 *          first-touch source separately from the previous site, hides ad click ids from stored URLs, and footer_view
 *          says whether it was an initial or a scrolled exposure.
 */
(function () {
  'use strict';

  var VERSION = '1.12.0';
  if (window.__mwFooter || window.__mwFooterBooting) return; // a second copy of this script does nothing
  window.__mwFooterBooting = true;

  /* ---------- script context & options ---------- */
  var script = document.currentScript;
  if (!script) {
    var all = document.getElementsByTagName('script');
    for (var i = all.length - 1; i >= 0; i--) {
      if (/footer(\.min)?\.js/.test(all[i].src)) { script = all[i]; break; }
    }
  }
  var ds = (script && script.dataset) || {};
  var scriptBase = 'https://minorworks.co/';
  try { if (script && script.src) scriptBase = new URL('./', script.src).href; } catch (e) {}

  var MANIFEST_URL = ds.manifest || scriptBase + 'manifest.json';
  var CACHE_KEY = 'mw:footer:manifest:v1';
  var FRESH_MS = 10 * 60 * 1000;
  function parseHide(v) { return (v || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean); }
  // data-mode="track": no visible footer. Analytics, consent and owner mode run as usual; nothing is added to the page layout.
  var trackOnly = ds.mode === 'track';
  var hide = parseHide(ds.hide);
  function hidden(name) { return hide.indexOf(name) >= 0; }

  var FALLBACK = {
    studio: {
      name: 'Minor Works Studio',
      short: 'Minor Works',
      tagline: 'Small games and quiet tools.',
      location: 'Boston',
      url: 'https://minorworks.co',
      contact: 'hello@minorworks.co'
    },
    footerLinks: [{ label: 'All projects', url: 'https://minorworks.co' }],
    sites: []
  };

  var M = FALLBACK;        // current manifest
  var current = null;      // current site record
  var host = null;         // mount element
  var root = null;         // shadow root
  var viewSent = false;
  var observer = null;

  /* ---------- small utils ---------- */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        var v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'text') el.textContent = v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    (kids || []).forEach(function (c) {
      if (c == null) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  function safeUrl(u) {
    if (!u || typeof u !== 'string') return null;
    return /^(https?:|mailto:)/i.test(u) ? u : null;
  }

  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }

  var HUES = [12, 38, 95, 160, 195, 225, 265, 330];

  function resolveUrl(u) {
    try { return new URL(u, new URL(MANIFEST_URL, location.href)).href; } catch (e) { return null; }
  }

  function monogram(s) {
    return h('div', {
      class: 'ic mono', 'aria-hidden': 'true',
      style: '--h:' + HUES[hash(String(s.id)) % HUES.length]
    }, [(s.name || s.id || '?').charAt(0).toUpperCase()]);
  }

  function iconEl(s, compact) {
    var mode = ds.icons || 'auto';
    if (mode === 'none' || compact) return null;
    var src = mode === 'monogram' || !s.icon ? null : safeUrl(resolveUrl(s.icon));
    if (!src) return mode === 'monogram' ? monogram(s) : null;
    var img = h('img', { class: 'ic', src: src, alt: '', width: '44', height: '44', loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', function () { if (img.parentNode) img.parentNode.removeChild(img); });
    return img;
  }

  function titleEl(s) {
    var name = String(s.name || s.id || '');
    if ((ds.icons || 'auto') !== 'auto' || !name) return h('strong', { text: name });
    var first = name.charAt(0);
    return h('strong', null, [
      h('span', { class: 'lt', style: '--h:' + HUES[hash(String(s.id)) % HUES.length] }, [first]),
      name.slice(1)
    ]);
  }

  function today() { return new Date().toISOString().slice(0, 10); }

  function hash(str) {
    var x = 2166136261;
    for (var i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); }
    return x >>> 0;
  }

  function rng(seed) {
    var a = seed;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function managedHosts() {
    var set = {};
    var s = (M.studio && M.studio.url) || '';
    if (s) set[hostOf(s)] = 1;
    (M.sites || []).forEach(function (x) { if (x.url) set[hostOf(x.url)] = 1; });
    return set;
  }

  function addParams(href, params) {
    try {
      var u = new URL(href, location.href);
      Object.keys(params).forEach(function (k) {
        if (params[k] && !u.searchParams.has(k)) u.searchParams.set(k, params[k]);
      });
      return u.toString();
    } catch (e) { return href; }
  }

  // What a link to another Minor Works property carries so the next site can keep the journey: the anonymous id (so a hop
  // stays one visitor) and, if the visit came from outside, a short label for how (for example "facebook"). Nothing when opted out.
  function handoffParams() {
    var out = {};
    if (optedOut() || !M || !M.analytics || !M.analytics.posthog) return out;
    out.mwid = anonId();
    try {
      var ea = entryAttribution();
      if (ea.entry_via && ea.entry_via !== 'direct' && ea.entry_via !== 'property' && /^[a-z0-9._-]{1,30}$/.test(ea.entry_source)) out.mwes = ea.entry_source;
    } catch (e) {}
    return out;
  }

  // Opt-in with data-handoff="links" on the script tag: the same hand-off is added, at click time, to links elsewhere on
  // the page that lead to another Minor Works property (the studio homepage cards). Off unless the page asks for it.
  function onHandoffClick(e) {
    try {
      if (ds.handoff !== 'links') return;
      var path = e.composedPath ? e.composedPath() : [];
      if (host && path.indexOf(host) > -1) return; // footer links already carry it
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var u = new URL(a.href, location.href);
      if (!/^https?:$/.test(u.protocol) || u.hostname === location.hostname || !managedHosts()[hostOf(u.href)]) return;
      var hp = handoffParams();
      if (hp.mwid) a.href = addParams(a.href, hp);
    } catch (x) {}
  }

  function withUtm(href, medium, content) {
    var hosts = managedHosts();
    if (!hosts[hostOf(href)]) return href;
    var params = {
      utm_source: current.id,
      utm_medium: medium,
      utm_campaign: 'crosspromo',
      utm_content: content
    };
    // Cross-site links carry the anonymous ID so a hop between sites stays one visitor.
    if (hostOf(href) !== hostOf(location.href)) {
      var hp = handoffParams();
      for (var hk in hp) params[hk] = hp[hk];
    }
    return addParams(href, params);
  }

  function buildId() {
    if (ds.build) return ds.build;
    var m = document.querySelector('meta[name="build"]');
    if (m && m.content) return m.content;
    if (window.__BUILD__) return String(window.__BUILD__);
    return document.documentElement.getAttribute('data-build') || '';
  }

  /* ---------- privacy & analytics ---------- */
  // Visitors in the EU and UK are asked first. Everyone else is counted unless they opt out.
  // The region is a guess from the browser time zone; it errs on the side of asking.
  var CONSENT_KEY = 'mw:consent';
  function needsConsent() {
    if (ownerId()) return false;
    try {
      var tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '');
      return /^Europe\//.test(tz) || /^Atlantic\/(Azores|Madeira|Canary|Reykjavik|Faroe)$/.test(tz) || tz === 'Africa/Ceuta';
    } catch (e) { return false; }
  }
  function consentState() {
    try { var v = localStorage.getItem(CONSENT_KEY); return v === 'granted' || v === 'denied' ? v : null; } catch (e) { return null; }
  }
  function optedOut_signals() {
    try {
      if (localStorage.getItem('mw-optout') === '1') return true;
      if (ownerId()) return false;
      if (navigator.globalPrivacyControl === true) return true;
      if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return true;
    } catch (e) {}
    return false;
  }
  function optedOut() {
    var owner = ownerId();
    try {
      if (localStorage.getItem('mw-optout') === '1') return true;
      if (!owner) {
        if (navigator.globalPrivacyControl === true) return true;
        if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return true;
      }
    } catch (e) {}
    if (owner) return false; // the owner is the operator: counted (and flagged internal), never asked
    var c = consentState();
    if (c === 'denied') return true;
    if (needsConsent() && c !== 'granted') return true;
    return false;
  }

  function ensureGa4() {
    var id = ds.ga === 'load' && M.analytics && M.analytics.ga4;
    if (!id || optedOut()) return;
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
    }
    // already configured on this page (by the site or an earlier render): nothing to add
    var dl = window.dataLayer;
    for (var i = 0; i < dl.length; i++) {
      if (dl[i] && dl[i][0] === 'config' && dl[i][1] === id) return;
    }
    // add the Minor Works property alongside whatever the page already reports to
    window.gtag('config', id);
    if (!document.querySelector('script[src*="googletagmanager.com/gtag/js"]')) {
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
      document.head.appendChild(s);
    }
  }

  // Random anonymous ID kept in local storage (no name, no email, no cookie).
  // The same key is read by the games so a visitor is one person across Minor Works.
  function anonId() {
    var o = ownerId();
    if (o) return o;
    try {
      var v = localStorage.getItem('mw:aid');
      if (v) return v;
      var a = new Uint8Array(12), out = '';
      (window.crypto || window.msCrypto).getRandomValues(a);
      for (var i = 0; i < a.length; i++) out += (a[i] % 36).toString(36);
      v = 'mw_' + out;
      localStorage.setItem('mw:aid', v);
      return v;
    } catch (e) { return ''; }
  }

  /* ---------- owner mode ----------
     Marks THIS browser as the Minor Works owner testing the sites, so the visits can be left out of reports.
     It is a local flag, not proof of identity: someone copying it could only hide their own visits.
     Turn on:  open minorworks.co/owner and enter the passphrase (it hands out a 10-minute link for other domains).
     Turn off: the same page, or add ?mwowner=off to any Minor Works address.
     Every event from an owner browser carries is_internal: true and uses one stable owner ID. */
  var OWNER_RE = /^mw_owner_[0-9a-f]{16}$/;
  var OWNER_API = 'https://minorworks.co/api/owner';
  var pendingOwner = null;
  function ownerId() {
    try {
      var v = localStorage.getItem('mw:owner');
      if (v && OWNER_RE.test(v)) return v;
      var m = document.cookie.match(/(?:^|; )mw_owner=([^;]+)/); // set on .minorworks.co so every subdomain agrees
      if (m && OWNER_RE.test(m[1])) { localStorage.setItem('mw:owner', m[1]); return m[1]; }
    } catch (e) {}
    return '';
  }
  function setOwner(id) {
    try { localStorage.setItem('mw:owner', id); } catch (e) {}
    try {
      if (/(^|\.)minorworks\.co$/.test(location.hostname)) {
        document.cookie = 'mw_owner=' + id + '; domain=.minorworks.co; path=/; max-age=31536000; SameSite=Lax; Secure';
      }
    } catch (e) {}
  }
  function clearOwner() {
    try { localStorage.removeItem('mw:owner'); localStorage.removeItem('mw:owner:hello'); } catch (e) {}
    try {
      if (/(^|\.)minorworks\.co$/.test(location.hostname)) {
        document.cookie = 'mw_owner=; domain=.minorworks.co; path=/; max-age=0; SameSite=Lax; Secure';
      }
    } catch (e) {}
  }
  function handleOwnerParam() {
    try {
      var q = new URLSearchParams(location.search), t = q.get('mwowner');
      if (!t) return;
      q.delete('mwowner');
      var qs = q.toString();
      history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
      if (t === 'off') { clearOwner(); return; }
      if (!/^[A-Za-z0-9_.\-]{20,300}$/.test(t) || typeof fetch !== 'function') return;
      pendingOwner = fetch(OWNER_API + '?t=' + encodeURIComponent(t), { credentials: 'omit' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { if (j && OWNER_RE.test(j.ownerId)) setOwner(j.ownerId); })
        .catch(function () {});
    } catch (e) {}
  }
  // Once per browser and site: link this browser's old anonymous ID to the single owner person.
  // Only the ID of a browser the owner switched on is merged; nothing else is touched.
  function ownerHello() {
    var id = ownerId();
    if (!id) return;
    try {
      if (localStorage.getItem('mw:owner:hello') === id) return;
      var old = localStorage.getItem('mw:aid');
      var props = { $set: { is_internal: true, role: 'owner' } };
      if (old && old !== id) props.$anon_distinct_id = old;
      phSend('$identify', props);
      localStorage.setItem('mw:owner:hello', id);
    } catch (e) {}
  }

  // Events go to the shared Minor Works PostHog project over its plain HTTP API.
  // The project discards IP addresses. Nothing is sent when optedOut() is true.
  function phSend(event, props) {
    var cfg = M.analytics && M.analytics.posthog;
    if (!cfg || !cfg.key || optedOut() || typeof fetch !== 'function') return;
    // Preview deploys and local dev builds are not real visitors.
    if (/(^|\.)(vercel\.app|netlify\.app|localhost)$|^127\.|^0\.0\.0\.0$/.test(location.hostname) && ds.previews !== 'on') return;
    var id = anonId();
    if (!id) return;
    props = props || {};
    if (event !== '$identify' && event !== '$create_alias') {
      var ah = automationHint(event);
      if (ah) { props.automation_hint = ah; props.suspected_automation = true; } // a flag, never a reason to skip the event
    }
    if (ownerId()) { props.is_internal = true; props.role = 'owner'; }
    var body = {
      api_key: cfg.key,
      event: event,
      distinct_id: id,
      properties: props,
      timestamp: new Date().toISOString()
    };
    try {
      fetch((cfg.host || 'https://us.i.posthog.com').replace(/\/$/, '') + '/e/', {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), keepalive: true, credentials: 'omit'
      }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- analytics integrity (1.11.0) ----------
     Flags and attribution only. Nothing is blocked or dropped here: a reader decides what to leave out. */
  var CLICK_IDS = { fbclid: 'facebook', gclid: 'google', gbraid: 'google', wbraid: 'google', dclid: 'google', msclkid: 'bing', ttclid: 'tiktok', twclid: 'x', igshid: 'instagram', yclid: 'yandex' };
  var STRIP_PARAMS = Object.keys(CLICK_IDS).concat(['mc_eid', 'mwid', 'mwes']);
  // The page address with ad click ids and the footer's own hand-off tags removed, so they are not stored.
  function cleanPageUrl() {
    var base = location.href.split('#')[0];
    try {
      var u = new URL(base);
      STRIP_PARAMS.forEach(function (k) { u.searchParams.delete(k); });
      return u.toString();
    } catch (e) { return base; }
  }
  function clickIdType() {
    try {
      var q = new URLSearchParams(location.search);
      for (var k in CLICK_IDS) if (q.has(k)) return k;
    } catch (e) {}
    return '';
  }

  var BOT_UA = /meta-webindexer|meta-externalagent|facebookexternalhit|facebot|bot\b|crawl|spider|slurp|headlesschrome|lighthouse|pagespeed|preview|python-requests|curl\/|wget|scrapy/i;
  var inputSeen = false;
  ['pointerdown', 'mousedown', 'mousemove', 'keydown', 'touchstart', 'wheel', 'click'].forEach(function (n) {
    window.addEventListener(n, function (e) { if (e.isTrusted) inputSeen = true; }, { passive: true, capture: true });
  });
  // '' when nothing looks off. Otherwise a short reason. 'no-input' applies only to scroll and engagement events,
  // because real visitors always touch, click, type or wheel before those fire.
  function automationHint(event) {
    try {
      if (BOT_UA.test(navigator.userAgent || '')) return 'ua-crawler';
      if (navigator.webdriver) return 'webdriver';
      if (!inputSeen && (event === 'mw_scroll' || event === 'mw_engaged')) return 'no-input';
    } catch (e) {}
    return '';
  }

  function sourceFromRef(h) {
    if (!h) return '';
    if (/(^|\.)(facebook|fb)\.com$|^fb\.me$/.test(h)) return 'facebook';
    if (/(^|\.)instagram\.com$/.test(h)) return 'instagram';
    if (/(^|\.)(twitter|x)\.com$|^t\.co$/.test(h)) return 'x';
    if (/(^|\.)reddit\.com$/.test(h)) return 'reddit';
    if (/(^|\.)(linkedin\.com|lnkd\.in)$/.test(h)) return 'linkedin';
    if (/(^|\.)producthunt\.com$/.test(h)) return 'producthunt';
    if (/(^|\.)news\.ycombinator\.com$/.test(h)) return 'hackernews';
    if (/(^|\.)google\./.test(h)) return 'google';
    if (/(^|\.)bing\.com$/.test(h)) return 'bing';
    if (/(^|\.)duckduckgo\.com$/.test(h)) return 'duckduckgo';
    return h.slice(0, 40);
  }
  // First-touch source for this visit (this tab, until the visit ID renews). utm_* and $referrer keep meaning "this page";
  // entry_source says how the visitor first reached any Minor Works page. prev_site is the property they came from, if any.
  var OUTSIDE_MED = function (m) { return !(m === 'crosspromo' || m === 'footer' || m === 'share'); };
  function entryAttribution() {
    var out = {}, cur = null, q = null, ref = refHost(), sess = '';
    try { q = new URLSearchParams(location.search); } catch (e) {}
    try { var v = psid(); sess = v ? v.id : ''; } catch (e) {}
    var medium = q ? q.get('utm_medium') : '', usrc = q ? (q.get('utm_source') || '') : '';
    var managed = {}; try { managed = managedHosts(); } catch (e) {}
    var internalRef = ref && (managed[ref] || ref === location.hostname.replace(/^www\./, ''));
    var carried = q ? (q.get('mwes') || '') : '';
    var cid = clickIdType();
    if (usrc && OUTSIDE_MED(medium)) cur = { source: usrc.toLowerCase().slice(0, 30), via: 'utm' };
    else if (cid && !internalRef) cur = { source: CLICK_IDS[cid], via: 'click_id', cid: cid, ref: ref && !internalRef ? ref : '' };
    else if (/^[a-z0-9._-]{1,30}$/.test(carried)) cur = { source: carried, via: 'carried' };
    else if (ref && !internalRef) cur = { source: sourceFromRef(ref), via: 'referrer', ref: ref };
    else if (internalRef || !OUTSIDE_MED(medium)) cur = { source: 'property', via: 'property' };
    else cur = { source: 'direct', via: 'direct' };
    var kept = null;
    try { kept = JSON.parse(sessionStorage.getItem('mw:entry') || 'null'); } catch (e) {}
    var useCur = !kept || kept.sid !== sess ||
      ((cur.via === 'utm' || cur.via === 'click_id') && (kept.source !== cur.source || kept.via !== cur.via)) ||
      ((kept.via === 'direct' || kept.via === 'property') && cur.via !== 'direct' && cur.via !== 'property');
    var e = useCur ? cur : kept;
    if (useCur) { e.sid = sess; try { sessionStorage.setItem('mw:entry', JSON.stringify(e)); } catch (x) {} }
    out.entry_source = e.source;
    out.entry_via = e.via;
    if (e.ref) out.entry_referrer_domain = e.ref;
    if (e.cid) out.entry_click_id_type = e.cid;
    if (internalRef && ref !== location.hostname.replace(/^www\./, '')) out.prev_site = (usrc && !OUTSIDE_MED(medium)) ? usrc.slice(0, 30) : ref;
    else if (usrc && !OUTSIDE_MED(medium)) out.prev_site = usrc.slice(0, 30);
    return out;
  }

  function phProps(extra) {
    var p = {
      $lib: 'mw-footer',
      $lib_version: VERSION,
      $current_url: cleanPageUrl(),
      $host: location.hostname,
      $pathname: location.pathname,
      $referrer: document.referrer || '$direct',
      $referring_domain: refHost() || '$direct',
      $device_type: deviceClass(),
      site: current ? current.id : (ds.site || ''),
      footer_version: VERSION,
      footer_variant: trackOnly ? 'track' : 'full',
      analytics_schema: 2
    };
    var vs = psid();
    if (vs && !sdkSite()) p.$session_id = vs.id; // on SDK sites only the SDK's own session id is used
    var ss = sdkSession();
    if (ss) p.$session_id = ss;
    try {
      var q = new URLSearchParams(location.search);
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(function (n) {
        var v = q.get(n);
        if (v) p[n] = v.slice(0, 60);
      });
    } catch (e) {}
    // First-touch campaign for this visit: kept in session storage so a click on page 3 still knows
    // the visitor arrived from, say, Product Hunt. Sent as entry_utm_* so utm_* keeps meaning "this page's address".
    try {
      var et = entryUtm();
      for (var ek in et) p['entry_' + ek] = et[ek];
    } catch (e) {}
    try { var ea = entryAttribution(); for (var ak in ea) p[ak] = ea[ak]; } catch (e) {}
    var cidt = clickIdType(); if (cidt) p.click_id_type = cidt;
    if (extra) for (var k in extra) p[k] = extra[k];
    return p;
  }

  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  function entryUtm() {
    var cur = {}, any = false;
    try {
      var q = new URLSearchParams(location.search);
      UTM_KEYS.forEach(function (n) { var v = q.get(n); if (v) { cur[n] = v.slice(0, 60); any = true; } });
    } catch (e) {}
    try {
      if (any && !(cur.utm_medium === 'crosspromo' || cur.utm_campaign === 'crosspromo' || cur.utm_medium === 'footer' || cur.utm_medium === 'share')) {
        sessionStorage.setItem('mw:utm', JSON.stringify(cur)); // a new outside campaign replaces the old one
        return cur;
      }
      var kept = JSON.parse(sessionStorage.getItem('mw:utm') || 'null');
      if (kept && typeof kept === 'object') return kept;
    } catch (e) {}
    return any ? cur : {};
  }

  // Named conversion links, per site. A click on a matching link sends its own event (once per click)
  // alongside the normal mw_outbound. Never touches the link, so it opens exactly as before.
  var CONVERSIONS = [
    { site: 'margin', match: 'pancmfmghplcafdmbhnojncbjekkgjjm', hosts: /(^|\.)(chromewebstore\.google\.com|chrome\.google\.com)$/, event: 'margin_chrome_store_click' }
  ];
  function linkLocation(a) {
    try {
      var loc = a.getAttribute('data-mw-loc') || a.getAttribute('data-location');
      if (loc) return String(loc).slice(0, 40);
      var n = a.parentElement && a.parentElement.closest('header,nav,footer,section,main,aside,[id]');
      if (!n) return 'page';
      var id = n.id ? '#' + n.id : '';
      return (n.tagName.toLowerCase() + id).slice(0, 40);
    } catch (e) { return 'unknown'; }
  }
  function conversionFor(u) {
    var sid = current ? current.id : (ds.site || '');
    for (var i = 0; i < CONVERSIONS.length; i++) {
      var c = CONVERSIONS[i];
      if (c.site === sid && c.hosts.test(u.hostname) && (u.pathname + u.search).indexOf(c.match) > -1) return c;
    }
    return null;
  }

  // Visit ID: a UUID version 7 (the time is baked into the first 48 bits), because PostHog's session tables read the
  // start time from it. Kept in session storage for this tab (no cookie), renewed after 30 quiet minutes or 24 hours.
  function uuid7() {
    var a = new Uint8Array(16), ts = Date.now(), i, h = '';
    (window.crypto || window.msCrypto).getRandomValues(a);
    for (i = 5; i >= 0; i--) { a[i] = ts % 256; ts = Math.floor(ts / 256); }
    a[6] = (a[6] & 15) | 112; a[8] = (a[8] & 63) | 128;
    for (i = 0; i < 16; i++) h += (a[i] + 256).toString(16).slice(1);
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function psid() {
    try {
      var k = 'mw:ps', now = Date.now(), v = JSON.parse(sessionStorage.getItem(k) || 'null');
      // An older footer stored version 4 IDs: start a fresh, readable one.
      if (!v || !v.id || v.id.charAt(14) !== '7' || now - v.t > 1800000 || now - (v.s || v.t) > 86400000) {
        v = { id: uuid7(), t: now, s: now, n: 0 };
      }
      v.t = now;
      sessionStorage.setItem(k, JSON.stringify(v));
      return v;
    } catch (e) { return null; }
  }

  // A site that runs the PostHog SDK itself: use its session so both agree, and leave $pageview to it when it sends them.
  function sdk() {
    try { var p = window.posthog; return p && p.__loaded && typeof p.get_session_id === 'function' ? p : null; } catch (e) { return null; }
  }
  function sdkSession() {
    try { var p = sdk(); var id = p && p.get_session_id(); return id && /^[0-9a-f-]{36}$/i.test(id) ? id : ''; } catch (e) { return ''; }
  }
  function sdkSendsPageviews() {
    try { var p = sdk(); return !!(p && p.config && p.config.capture_pageview !== false); } catch (e) { return false; }
  }

  /* ---------- PostHog's own pageview events, for its Web Analytics screens ---------- */
  // $pageview and $pageleave are sent next to our mw_* events (which stay exactly as they were).
  // Switched on per site from the manifest (analytics.native: true, or a list of site ids) or data-native="on".
  var np = { path: '', url: '', t: 0, scroll: 0, h: 0, left: true };
  // How far down the page the bottom of the screen is (0 to 100); a page that fits on screen counts as 100, like PostHog's own SDK.
  function depthNow() {
    try {
      var de = document.documentElement, vh = window.innerHeight || de.clientHeight || 0;
      var h = Math.max(de.scrollHeight || 0, document.body ? document.body.scrollHeight : 0);
      if (!vh || !h) return 0;
      return Math.min(100, Math.round(((window.pageYOffset || de.scrollTop || 0) + vh) / h * 100));
    } catch (e) { return 0; }
  }
  // Sites that run PostHog's own SDK (loaded a moment after the footer, so the footer can't count on seeing it in time):
  // listed in the manifest as analytics.sdkSites. The SDK owns pageviews and sessions there; the footer sends neither.
  function sdkSite() {
    var l = M.analytics && M.analytics.sdkSites;
    return ds.sdk === 'on' || (Array.isArray(l) && !!current && l.indexOf(current.id) > -1);
  }
  function nativeOn() {
    if (sdkSite()) return false;
    if (ds.native === 'off') return false;
    if (ds.native === 'on') return true;
    var n = M.analytics && M.analytics.native;
    return n === true || (Array.isArray(n) && !!current && n.indexOf(current.id) > -1);
  }
  function startNativeView() {
    if (!nativeOn() || sdkSendsPageviews()) return;
    np = { path: location.pathname, url: cleanPageUrl(), t: Date.now(), scroll: depthNow(), h: 0, left: false };
    phSend('$pageview', phProps({ $raw_user_agent: String(navigator.userAgent || '').slice(0, 300) }));
    hookHistory();
  }
  function endNativeView() {
    if (np.left || !np.path) return;
    np.left = true;
    var nowDepth = depthNow();
    if (location.pathname === np.path && nowDepth > np.scroll) np.scroll = nowDepth;
    var secs = Math.max(0, Math.round((Date.now() - np.t) / 1000));
    phSend('$pageleave', phProps({
      $current_url: np.url,
      $pathname: np.path,
      $prev_pageview_pathname: np.path,
      $prev_pageview_duration: Math.min(secs, 86400),
      $prev_pageview_max_scroll_percentage: Math.min(1, np.scroll / 100),
      $prev_pageview_last_scroll_percentage: Math.min(1, np.scroll / 100)
    }));
  }
  // Single-page apps change the address without loading a new page: count each new path as a page view.
  var hooked = false, routeTimer = 0;
  function routeChanged() {
    clearTimeout(routeTimer);
    routeTimer = setTimeout(function () {
      if (!np.path || location.pathname === np.path) return; // the same page (a query or hash change is not a new page)
      endNativeView();
      startNativeView();
    }, 60);
  }
  function hookHistory() {
    if (hooked) return;
    hooked = true;
    try {
      ['pushState', 'replaceState'].forEach(function (m) {
        var orig = history[m];
        if (typeof orig !== 'function') return;
        history[m] = function () { var r = orig.apply(this, arguments); routeChanged(); return r; };
      });
      window.addEventListener('popstate', routeChanged);
      window.addEventListener('pagehide', endNativeView);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') endNativeView(); });
    } catch (e) {}
  }

  // One count per page load, so sites with no analytics of their own still show up.
  var pageSent = false;
  function sendPageview() {
    if (pendingOwner) { var po = pendingOwner; pendingOwner = null; po.then(sendPageview); return; }
    if (pageSent || optedOut() || ds.pageview === 'off') return;
    if (!(M.analytics && M.analytics.posthog && M.analytics.posthog.key)) return; // manifest not loaded yet: try again on next render
    pageSent = true;
    ownerHello();
    var vs = psid(), extra = {};
    if (vs) {
      vs.n = (vs.n || 0) + 1;
      try { sessionStorage.setItem('mw:ps', JSON.stringify(vs)); } catch (e) {}
      extra.entry = vs.n === 1;
      extra.session_page_number = vs.n;
    }
    phSend('mw_pageview', phProps(extra));
    startNativeView();
    startEngagement();
    // Arrived from another Minor Works site: link the two anonymous IDs so a journey reads as one person.
    try {
      var q = new URLSearchParams(location.search), from = q.get('mwid');
      if (from && /^mw_[a-z0-9]{8,32}$/.test(from)) {
        var mine = anonId();
        if (mine && from !== mine) phSend('$create_alias', { distinct_id: mine, alias: from, site: current.id });
      }
      if (q.has('mwid') || q.has('mwes')) {
        q.delete('mwid'); q.delete('mwes');
        var qs = q.toString();
        history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
      }
    } catch (e) {}
  }

  /* ---------- engagement: active time, scroll depth, outbound clicks ---------- */
  var eng = { on: false, ms: 0, sent: 0, scroll: 0, marks: {}, last: Date.now() };
  function startEngagement() {
    if (eng.on || ds.pageview === 'off') return;
    eng.on = true;
    var bump = function () { eng.last = Date.now(); };
    ['scroll', 'mousemove', 'keydown', 'touchstart', 'click'].forEach(function (n) {
      window.addEventListener(n, bump, { passive: true, capture: true });
    });
    // Active time: counted only while the tab is visible and the person did something in the last 30 seconds.
    setInterval(function () {
      if (document.visibilityState === 'visible' && Date.now() - eng.last < 30000) eng.ms += 5000;
    }, 5000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushEngaged(); });
    window.addEventListener('pagehide', flushEngaged);
    window.addEventListener('scroll', onScrollDepth, { passive: true });
    document.addEventListener('click', onOutbound, true);
    onScrollDepth();
  }
  function flushEngaged() {
    var secs = Math.floor((eng.ms - eng.sent) / 1000);
    if (secs < 1) return;
    eng.sent += secs * 1000;
    phSend('mw_engaged', phProps({ engaged_seconds: Math.min(secs, 1800), max_scroll: eng.scroll }));
  }
  function onScrollDepth() {
    // A route change can shrink the page and push the scroll position down to the bottom of the new page. If the page
    // got shorter since the last scroll sample, that is a layout change and not the visitor scrolling: don't count it.
    var hh = Math.max(document.documentElement.scrollHeight || 0, document.body ? document.body.scrollHeight : 0);
    if (!np.left && location.pathname === np.path && !(np.h && hh < np.h * 0.95)) {
      var nd = depthNow(); if (nd > np.scroll) np.scroll = nd;
    }
    np.h = hh;
    var de = document.documentElement, vh = window.innerHeight || de.clientHeight || 0;
    var h = Math.max(de.scrollHeight || 0, document.body ? document.body.scrollHeight : 0);
    if (!vh || h <= vh + 20) return; // the page fits on screen: no scrolling to measure
    var pct = Math.min(100, Math.round(((window.pageYOffset || de.scrollTop || 0) + vh) / h * 100));
    if (pct > eng.scroll) eng.scroll = pct;
    [25, 50, 75, 100].forEach(function (m) {
      if (pct >= (m === 100 ? 98 : m) && !eng.marks[m]) { eng.marks[m] = 1; phSend('mw_scroll', phProps({ depth: m })); }
    });
  }
  function onOutbound(e) {
    try {
      var path = e.composedPath ? e.composedPath() : [];
      if (host && path.indexOf(host) > -1) return; // footer clicks are tracked as footer_click
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var u = new URL(a.href, location.href);
      if (!/^https?:$/.test(u.protocol) || u.hostname === location.hostname) return;
      var h = hostOf(u.href);
      phSend('mw_outbound', phProps({ outbound_host: h, outbound_url: u.origin + u.pathname, to_minorworks: !!managedHosts()[h] }));
      var conv = conversionFor(u);
      if (conv) {
        var lp = new URLSearchParams(location.search), cp = {
          source_page: location.origin + location.pathname,
          link_location: linkLocation(a),
          link_text: (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
          destination: u.origin + u.pathname
        };
        UTM_KEYS.slice(0, 3).forEach(function (n) { if (lp.get(n)) cp[n] = lp.get(n).slice(0, 60); });
        phSend(conv.event, phProps(cp));
      }
    } catch (x) {}
  }

  function track(name, props) {
    if (optedOut()) return;
    props = props || {};
    props.site = current.id;
    props.footer_version = VERSION;
    phSend(name, phProps(props));
    try { window.dispatchEvent(new CustomEvent('mwfooter:event', { detail: { name: name, props: props } })); } catch (e) {}
    try { if (typeof window.gtag === 'function') window.gtag('event', name, props); } catch (e) {}
    try { if (typeof window.plausible === 'function') window.plausible(name, { props: props }); } catch (e) {}
    try { if (typeof window.fathom === 'object' && window.fathom.trackEvent) window.fathom.trackEvent(name); } catch (e) {}
    beacon(name, props);
  }

  function sid() {
    try {
      var k = 'mw:sid', v = sessionStorage.getItem(k);
      if (!v) {
        v = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 8);
        sessionStorage.setItem(k, v);
      }
      return v;
    } catch (e) { return ''; }
  }

  function deviceClass() {
    var w = window.innerWidth || 0;
    return w < 600 ? 'phone' : w < 1024 ? 'tablet' : 'desktop';
  }

  function refHost() {
    try { return document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) { return ''; }
  }

  // Two modes. "json" (recommended): POST to an ingest endpoint you control (e.g. a Supabase edge function).
  // "supabase": direct REST insert, which needs an insert policy on the table.
  function beacon(name, props) {
    var cfg = M.analytics && M.analytics.events;
    if (!cfg || !cfg.url || typeof fetch !== 'function') return;
    var p = {};
    for (var k in props) if (k !== 'site') p[k] = props[k];
    var headers = { 'Content-Type': 'application/json' };
    var url = cfg.url;
    var row;
    if (cfg.mode === 'supabase') {
      url = cfg.url.replace(/\/$/, '') + '/rest/v1/' + (cfg.table || 'events');
      headers.apikey = cfg.key;
      headers.Authorization = 'Bearer ' + cfg.key;
      headers.Prefer = 'return=minimal';
      row = { site: current.id, event: name, path: location.pathname, ref_host: refHost() || null, session: sid() || null, device: deviceClass(), props: p };
    } else {
      row = { site: current.id, event: name, path: location.pathname, ref: refHost(), sid: sid(), device: deviceClass(), props: p };
    }
    try {
      fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(row), keepalive: true }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- site resolution & cross-link selection ---------- */
  function findCurrent(sites) {
    var id = ds.site;
    var hn = location.hostname.replace(/^www\./, '');
    var match = sites.filter(function (s) { return s.id === id; })[0] ||
      sites.filter(function (s) { return hostOf(s.url) === hn; })[0];
    if (match) return match;
    return {
      id: id || hn,
      name: document.title,
      tags: (ds.tags || '').split(',').map(function (t) { return t.trim(); }).filter(Boolean)
    };
  }

  function pickRelated(sites, cur, n) {
    var rand = ds.rotate === 'off' ? function () { return 0; } : rng(hash(today() + ':' + cur.id));
    var tags = cur.tags || [];
    var excl = cur.exclude || [];
    var grp = cur.group || '';
    var pool = sites.filter(function (s) {
      if (s.id === cur.id || s.live === false || s.promote === false || !s.url || excl.indexOf(s.id) >= 0) return false;
      /* a group's hub page is linked from the group heading on its members, not as a card */
      if (grp && s.hub && s.group === grp) return false;
      /* the hub itself shows what lies outside its own group */
      if (grp && cur.hub && s.group === grp) return false;
      return true;
    });
    var out = [];
    var inGroup = function (s) { return !!grp && s.group === grp; };
    /* leave at least one slot for a site outside the group so the footer still points outward */
    var groupCap = n >= 3 ? n - 1 : n;
    var groupCount = 0;
    var add = function (s) {
      if (!s || out.indexOf(s) >= 0 || out.length >= n) return;
      if (inGroup(s)) { if (groupCount >= groupCap) return; groupCount++; }
      out.push(s);
    };
    (cur.pin || []).forEach(function (id) {
      add(pool.filter(function (x) { return x.id === id; })[0]);
    });
    pool.filter(function (s) { return out.indexOf(s) < 0; })
      .map(function (s) {
        var overlap = (s.tags || []).filter(function (t) { return tags.indexOf(t) >= 0; }).length;
        return { s: s, score: overlap * 3 + (inGroup(s) ? 8 : 0) + (s.weight || 0) + rand() * 2 };
      })
      .sort(function (a, b) { return b.score - a.score; })
      .forEach(function (x) { add(x.s); });
    return out.slice(0, n);
  }

  /* ---------- styles ---------- */
  var CSS = [
    ':host{display:block;container:mwf/inline-size}',
    '.mw{--bg:var(--mw-bg,#faf9f6);--fg:var(--mw-fg,#1d1d1b);--muted:var(--mw-muted,#6b6a63);--line:var(--mw-line,rgba(0,0,0,.12));--card:var(--mw-card,#fff);',
    'background:var(--bg);color:var(--fg);font:14px/1.5 var(--mw-font,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif);',
    'border-top:1px solid var(--line);padding:32px 20px calc(24px + env(safe-area-inset-bottom,0px));-webkit-text-size-adjust:100%;box-sizing:border-box}',
    '.mw *{box-sizing:border-box}',
    '.mw.flush{background:transparent;padding-left:0;padding-right:0}',
    '@media(prefers-color-scheme:dark){.mw[data-theme=auto]{--bg:var(--mw-bg,#161614);--fg:var(--mw-fg,#ecebe6);--muted:var(--mw-muted,#9a998f);--line:var(--mw-line,rgba(255,255,255,.14));--card:var(--mw-card,rgba(255,255,255,.05))}}',
    '.mw[data-theme=dark]{--bg:var(--mw-bg,#161614);--fg:var(--mw-fg,#ecebe6);--muted:var(--mw-muted,#9a998f);--line:var(--mw-line,rgba(255,255,255,.14));--card:var(--mw-card,rgba(255,255,255,.05))}',
    '.mw[data-theme=inherit]{--bg:transparent;--fg:currentColor;--muted:color-mix(in srgb,currentColor 62%,transparent);--line:color-mix(in srgb,currentColor 18%,transparent);--card:color-mix(in srgb,currentColor 5%,transparent);color:inherit}',
    '.in{max-width:var(--mw-max,1100px);margin:0 auto;display:grid;gap:24px}',
    '.top{display:grid;gap:24px;grid-template-columns:1fr}',
    '@container mwf (min-width:760px){.top{grid-template-columns:minmax(200px,1fr) 2.6fr}}',
    '@supports not (container-type:inline-size){@media(min-width:760px){.top{grid-template-columns:minmax(200px,1fr) 2.6fr}}}',
    '.brand b{font-size:15px;letter-spacing:.01em}',
    '.brand p{margin:6px 0 0;color:var(--muted);max-width:30ch}',
    '.more h2{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);margin:0 0 10px;font-weight:600}',
    '.more h2 a{color:var(--fg);text-decoration:underline;text-underline-offset:3px}',
    '.moregroup{display:grid;gap:20px}',
    '.cards{display:grid;gap:14px;grid-template-columns:repeat(var(--c,3),minmax(0,1fr));margin:0;padding:0;list-style:none}',
    '@container mwf (max-width:1000px){.cards{grid-template-columns:repeat(var(--c2,2),minmax(0,1fr))}}',
    '@supports not (container-type:inline-size){@media(max-width:1000px){.cards{grid-template-columns:repeat(var(--c2,2),minmax(0,1fr))}}}',
    '@container mwf (max-width:520px){.cards{grid-template-columns:1fr}}',
    '@supports not (container-type:inline-size){@media(max-width:520px){.cards{grid-template-columns:1fr}}}',
    '.card{display:flex}',
    '.card a{display:flex;gap:14px;align-items:flex-start;flex:1;min-height:44px;padding:16px 18px;background:var(--card);border:1px solid var(--line);border-radius:12px;text-decoration:none;transition:border-color .15s}',
    '.card a:hover{border-color:var(--fg)}',
    '.card strong{display:block;font-weight:600;font-size:15px;line-height:1.3}',
    '.lt{font-weight:inherit;color:inherit}',
    '.card .bl{display:block;color:var(--muted);font-size:13px;line-height:1.4;margin-top:4px}',
    '.tx{min-width:0}',
    '.ic{flex:none;width:44px;height:44px;border-radius:10px;object-fit:cover;outline:1px solid rgba(0,0,0,.08);outline-offset:-1px}',
    '.mono{display:flex;align-items:center;justify-content:center;font-weight:700;font-size:19px;background:hsl(var(--h) 35% 86%);color:hsl(var(--h) 45% 26%)}',
    '@media(prefers-color-scheme:dark){.mw[data-theme=auto] .mono{background:hsl(var(--h) 22% 24%);color:hsl(var(--h) 50% 82%)}}',
    '.mw[data-theme=dark] .mono{background:hsl(var(--h) 22% 24%);color:hsl(var(--h) 50% 82%)}',
    '.mw[data-theme=inherit] .mono{background:color-mix(in srgb,currentColor 10%,transparent);color:inherit}',
    'a{color:inherit;text-decoration-color:var(--line);text-underline-offset:3px}',
    'a:hover{text-decoration-color:currentColor}',
    'a:focus-visible,button:focus-visible{outline:2px solid var(--fg);outline-offset:2px;border-radius:4px}',
    '.bar{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:center;justify-content:space-between;border-top:1px solid var(--line);padding-top:14px;color:var(--muted);font-size:13px}',
    '.links{display:flex;flex-wrap:wrap;gap:0 18px;margin:0;padding:0;list-style:none}',
    '.links a,.links button{display:inline-block;padding:8px 0;color:var(--fg)}',
    'button{font:inherit;background:none;border:0;cursor:pointer;text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:3px}',
    'button:hover{text-decoration-color:currentColor}',
    '.meta{display:flex;flex-wrap:wrap;gap:4px 12px}',
    '.mw.compact{padding-top:20px}',
    '.compact .cards{grid-template-columns:repeat(auto-fit,minmax(120px,1fr))}',
    '.compact .bl{display:none}',
    '.compact .card a{min-height:0;padding:9px 12px}',
    '.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
    '.cb{position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:560px;margin:0 auto;padding:16px 18px;border-radius:12px;border:1px solid rgba(0,0,0,.14);background:#fff;color:#1d1d1b;box-shadow:0 8px 30px rgba(0,0,0,.18);font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-sizing:border-box}',
    '@media(prefers-color-scheme:dark){.cb{background:#1f1f1d;color:#ecebe6;border-color:rgba(255,255,255,.18)}}',
    '.cb p{margin:0 0 12px}',
    '.cb strong{font-weight:600}',
    '.cb a{color:inherit}',
    '.cb .row{display:flex;flex-wrap:wrap;gap:10px}',
    '.cb button{flex:1 1 120px;min-height:44px;padding:10px 16px;border-radius:10px;border:1px solid currentColor;background:transparent;color:inherit;font:inherit;font-weight:600;text-decoration:none;cursor:pointer}',
    '.cb button:hover{background:rgba(127,127,127,.14)}',
    '@media print{:host{display:none}}'
  ].join('');

  /* ---------- consent banner ---------- */
  function privacyUrl() { return (M.legal && safeUrl(M.legal.privacy)) ? M.legal.privacy : 'https://minorworks.co/privacy'; }

  function closeBanner() {
    var b = root && root.querySelector('.cb');
    if (b && b.parentNode) b.parentNode.removeChild(b);
  }

  function showBanner() {
    if (!root || root.querySelector('.cb')) return;
    var box = h('div', { class: 'cb', role: 'dialog', 'aria-label': 'Privacy choices' }, [
      h('p', null, [
        h('strong', { text: 'Counting visits. ' }),
        'Minor Works counts visits to see what people enjoy. If you accept we store a random ID in your browser so we can recognize you across our sites. We discard your IP address and never use any of this for ads or sell it. ',
        h('a', { href: privacyUrl(), target: '_blank', rel: 'noopener', text: 'Privacy' })
      ]),
      h('div', { class: 'row' }, [
        h('button', { type: 'button', 'data-consent': 'granted', text: 'Accept' }),
        h('button', { type: 'button', 'data-consent': 'denied', text: 'No thanks' })
      ])
    ]);
    root.appendChild(box);
  }

  function setConsent(v) {
    try { localStorage.setItem(CONSENT_KEY, v); } catch (e) {}
    if (v === 'denied') {
      // forget the anonymous ID and any GA identifiers we control
      try { localStorage.removeItem('mw:aid'); } catch (e) {}
      try { window['ga-disable-' + (M.analytics && M.analytics.ga4)] = true; } catch (e) {}
    } else {
      try { window['ga-disable-' + (M.analytics && M.analytics.ga4)] = false; } catch (e) {}
    }
    closeBanner();
    try { window.dispatchEvent(new CustomEvent('mwfooter:consent', { detail: { granted: v === 'granted' } })); } catch (e) {}
    if (v === 'granted') {
      render();       // rebuild links so they carry the anonymous ID
      sendPageview();
      viewSent = false;
      observeView();
    }
  }

  /* ---------- render ---------- */
  function link(label, href, kind, target, extra) {
    var a = h('a', { href: href, 'data-k': kind, 'data-t': target || '' }, [label]);
    if (extra) for (var k in extra) a.setAttribute(k, extra[k]);
    if (/^https?:/i.test(href) && hostOf(href) !== location.hostname.replace(/^www\./, '') && !managedHosts()[hostOf(href)]) {
      a.setAttribute('rel', 'noopener');
    }
    return a;
  }

  function render() {
    var studio = M.studio || FALLBACK.studio;
    current = findCurrent(M.sites || []);
    if (trackOnly) {
      // Nothing visible: only the (fixed-position) consent banner can appear. The shadow root stays empty otherwise.
      while (root.firstChild) root.removeChild(root.firstChild);
      root.appendChild(h('style', { text: CSS + ':host{container-type:normal}' })); // no containment, so the fixed banner is placed against the window
      root.__related = [];
      host.setAttribute('data-mw-footer', VERSION);
      if (needsConsent() && consentState() === null && !optedOut_signals()) showBanner();
      ensureGa4();
      sendPageview();
      return;
    }
    var count = parseInt(ds.count || (M.footer && M.footer.count) || 4, 10);
    var related = hidden('related') ? [] : pickRelated(M.sites || [], current, count);
    var theme = ds.theme || 'auto';
    var compact = ds.compact !== undefined && ds.compact !== 'false';

    var flush = ds.flush !== undefined && ds.flush !== 'false';
    var wrap = h('div', { class: 'mw' + (compact ? ' compact' : '') + (flush ? ' flush' : ''), 'data-theme': theme });
    var inner = h('div', { class: 'in' });
    var top = h('div', { class: 'top' });

    if (!hidden('brand')) {
      var brand = h('div', { class: 'brand' }, [
        h('b', { text: studio.name }),
        studio.tagline ? h('p', { text: studio.tagline }) : null
      ]);
      top.appendChild(brand);
    }

    if (related.length) {
      var groups = M.groups || {};
      var grpInfo = current.group && groups[current.group];
      var members = []; // one flat list: group names no longer split the cards into sections
      var others = related.filter(function (s) { return members.indexOf(s) < 0; });
      var cardList = function (list) {
        var n = list.length;
        var ul = h('ul', { class: 'cards', style: '--c:' + (n <= 3 ? n : (n === 4 ? 2 : 3)) + ';--c2:' + Math.min(n, 2) });
        list.forEach(function (s) {
          var a = h('a', { href: withUtm(s.url, 'footer', s.id), 'data-k': 'crosslink', 'data-t': s.id }, [
            iconEl(s, compact),
            h('div', { class: 'tx' }, [
              titleEl(s),
              s.blurb ? h('span', { class: 'bl', text: s.blurb }) : null
            ])
          ]);
          ul.appendChild(h('li', { class: 'card' }, [a]));
        });
        return ul;
      };
      var moreWrap = h('div', { class: 'moregroup' });
      if (members.length) {
        var gTitle = grpInfo.name || current.group;
        var gHead = h('h2', null, [
          'More from ',
          safeUrl(grpInfo.url)
            ? h('a', { href: withUtm(grpInfo.url, 'footer', current.group), 'data-k': 'crosslink', 'data-t': current.group, text: gTitle })
            : gTitle
        ]);
        moreWrap.appendChild(h('nav', { class: 'more', 'aria-label': 'More from ' + gTitle }, [gHead, cardList(members)]));
      }
      if (others.length) {
        var oTitle = (members.length ? 'And more from ' : 'More from ') + (studio.short || studio.name);
        moreWrap.appendChild(h('nav', { class: 'more', 'aria-label': oTitle }, [h('h2', { text: oTitle }), cardList(others)]));
      }
      top.appendChild(moreWrap);
    }
    if (top.childNodes.length) inner.appendChild(top);

    /* link bar */
    var items = [];
    if (!hidden('contact') && studio.contact) {
      // One studio contact page for every project; the project name rides along so we know who prompted the message.
      var cSite = (current && current.id ? String(current.id) : '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
      items.push(link('Contact', 'https://minorworks.co/contact/' + (cSite ? '?site=' + encodeURIComponent(cSite) : ''), 'contact'));
    }
    if (!hidden('feedback') && ds.feedback === 'on' && studio.contact) {
      var b = buildId();
      var body = '\n\n---\nPage: ' + location.href + (b ? '\nBuild: ' + b : '') + '\nBrowser: ' + navigator.userAgent;
      var subject = 'Feedback: ' + (current.name || current.id);
      items.push(link('Send feedback', 'mailto:' + studio.contact + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body), 'feedback'));
    }
    if (!hidden('newsletter') && M.newsletter && safeUrl(M.newsletter.url)) {
      items.push(link(M.newsletter.label || 'Follow along', withUtm(M.newsletter.url, 'footer', 'newsletter'), 'newsletter'));
    }
    if (!hidden('share')) {
      items.push(h('button', { type: 'button', 'data-share': '1' }, ['Share this page']));
    }
    if (!hidden('legal') && M.legal) {
      if (safeUrl(M.legal.privacy)) items.push(link('Privacy', M.legal.privacy, 'legal', 'privacy'));
      if (safeUrl(M.legal.terms)) items.push(link('Terms', M.legal.terms, 'legal', 'terms'));
    }
    if (!hidden('choices') && M.analytics && (M.analytics.posthog || M.analytics.ga4)) {
      items.push(h('button', { type: 'button', 'data-choices': '1' }, ['Privacy choices']));
    }
    (M.footerLinks || []).forEach(function (l) {
      if (l && l.label && safeUrl(l.url)) items.push(link(l.label, withUtm(l.url, 'footer', 'studio'), 'studio', l.label));
    });

    var bar = h('div', { class: 'bar' });
    if (items.length) {
      bar.appendChild(h('ul', { class: 'links' }, items.map(function (x) { return h('li', null, [x]); })));
    }
    var meta = h('div', { class: 'meta' }, [
      h('span', { text: '\u00A9 ' + new Date().getFullYear() + ' ' + studio.name + (studio.location ? ' \u00B7 ' + studio.location : '') })
    ]);
    var bid = buildId();
    if (bid) meta.appendChild(h('span', { text: 'build ' + bid, title: 'Footer v' + VERSION }));
    bar.appendChild(meta);
    bar.appendChild(h('span', { class: 'sr', 'aria-live': 'polite', 'data-status': '1' }));
    inner.appendChild(bar);
    wrap.appendChild(inner);

    while (root.firstChild) root.removeChild(root.firstChild);
    root.appendChild(h('style', { text: CSS }));
    root.appendChild(wrap);
    root.__related = related.map(function (s) { return s.id; });

    host.setAttribute('data-mw-footer', VERSION);
    if (needsConsent() && consentState() === null && !optedOut_signals()) showBanner();
    ensureGa4();
    sendPageview();
    observeView();
  }

  /* ---------- interactions ---------- */
  function shareUrl() {
    var c = document.querySelector('link[rel="canonical"]');
    var base = (c && c.href) || location.href.split('#')[0];
    return addParams(base, { utm_source: current.id, utm_medium: 'share' });
  }

  function say(msg) {
    var s = root.querySelector('[data-status]');
    if (!s) return;
    s.textContent = msg;
    setTimeout(function () { s.textContent = ''; }, 2500);
  }

  function onShare(btn) {
    var url = shareUrl();
    var data = { title: document.title, url: url };
    if (navigator.share) {
      navigator.share(data).then(function () { track('footer_share', { method: 'native' }); }).catch(function () {});
      return;
    }
    var done = function () {
      var old = btn.textContent;
      btn.textContent = 'Link copied';
      say('Link copied');
      track('footer_share', { method: 'copy' });
      setTimeout(function () { btn.textContent = old; }, 2000);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () { window.prompt('Copy this link', url); });
    } else {
      window.prompt('Copy this link', url);
    }
  }

  /* ---------- game events (1.12.0) ----------
     A game reports one start and one finish per play by name only. Two names pass this door: game_started and game_finished.
     Only the properties listed below survive, each cleaned; anything else (answers, free text, extra fields) is dropped.
     The games own the attempt id. The sent-list below only catches repeats from a refresh or a resume. */
  var GAME_EVENTS = { game_started: 1, game_finished: 1 };
  var GAME_SENT_KEY = 'mw:game-sent';
  var GAME_SENT_MAX = 200;
  var GAME_OUTCOMES = ['win', 'loss', 'complete', 'gave_up'];
  var GAME_PLAY_KINDS = ['daily', 'archive', 'practice', 'bonus'];
  var gameSentMem = [];   // fallback when local storage is unavailable
  var gamePending = [];   // events that arrived before the first render (manifest and site not known yet)
  var gamePoll = null;

  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function wholeNumber(v, max) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= 0 && v <= max ? v : null; }
  function realDate(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var t = new Date(s + 'T00:00:00Z');
    return !isNaN(t.getTime()) && t.toISOString().slice(0, 10) === s;
  }
  // Returns the cleaned properties, or null when the event must be dropped (no valid attempt_id).
  function cleanGameProps(name, p) {
    if (!p || typeof p !== 'object') return null;
    var aid = p.attempt_id;
    if (typeof aid !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(aid)) return null;
    var out = { attempt_id: aid, analytics_event_schema: 1 };
    var n;
    if (name === 'game_finished' && typeof p.outcome === 'string' && GAME_OUTCOMES.indexOf(p.outcome) >= 0) out.outcome = p.outcome;
    if ((n = wholeNumber(p.score, 100000)) !== null) out.score = n;
    if ((n = wholeNumber(p.score_max, 100000)) !== null) out.score_max = n;
    if (typeof p.play_kind === 'string' && GAME_PLAY_KINDS.indexOf(p.play_kind) >= 0) out.play_kind = p.play_kind;
    if (typeof p.puzzle_id === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(p.puzzle_id)) out.puzzle_id = p.puzzle_id;
    if (realDate(p.puzzle_date)) out.puzzle_date = p.puzzle_date;
    if (typeof p.game_mode === 'string' && /^[a-z0-9-]{1,32}$/.test(p.game_mode)) out.game_mode = p.game_mode;
    if (name === 'game_finished' && (n = wholeNumber(p.duration_s, 86400)) !== null) out.duration_s = n;
    return out;
  }
  // Same conditions phSend applies, checked first so a pair is only marked as sent when it will really go out.
  // Keep the preview-host pattern in step with phSend.
  function gameSendable() {
    var cfg = M.analytics && M.analytics.posthog;
    if (!cfg || !cfg.key || optedOut() || typeof fetch !== 'function') return false;
    if (/(^|\.)(vercel\.app|netlify\.app|localhost)$|^127\.|^0\.0\.0\.0$/.test(location.hostname) && ds.previews !== 'on') return false;
    return !!anonId();
  }
  function gameSentList() {
    try {
      var a = JSON.parse(localStorage.getItem(GAME_SENT_KEY) || '[]');
      if (Array.isArray(a)) return a;
    } catch (e) {}
    return gameSentMem;
  }
  function gameSendOnce(name, clean) {
    if (!gameSendable()) return;
    var key = name + ':' + clean.attempt_id;
    var list = gameSentList();
    if (list.indexOf(key) >= 0 || gameSentMem.indexOf(key) >= 0) return;
    list = list.concat(key).slice(-GAME_SENT_MAX);
    gameSentMem = gameSentMem.concat(key).slice(-GAME_SENT_MAX);
    try { localStorage.setItem(GAME_SENT_KEY, JSON.stringify(list)); } catch (e) {}
    track(name, clean);
  }
  function gameFlush() {
    if (!current) return false;
    var items = gamePending; gamePending = [];
    items.forEach(function (it) { try { gameSendOnce(it.name, it.clean); } catch (x) {} });
    return true;
  }
  function gameDoor(name, props) {
    if (typeof name !== 'string' || !hasOwn(GAME_EVENTS, name)) return;
    var clean = cleanGameProps(name, props);
    if (!clean) return;
    if (current) { gameSendOnce(name, clean); return; }
    // Too early: the site and manifest are not known until the first render. Hold the event briefly.
    if (gamePending.length < 50) gamePending.push({ name: name, clean: clean });
    if (!gamePoll) {
      var ticks = 0;
      gamePoll = setInterval(function () {
        ticks++;
        if (gameFlush() || ticks > 300) { clearInterval(gamePoll); gamePoll = null; gamePending = []; }
      }, 100);
    }
  }

  // The contact page reports a successful send by name only. Game pages may send game_started and game_finished the same way.
  // Nothing else may use this door, and no typed text passes through.
  window.addEventListener('mwfooter:send', function (e) {
    try {
      var d = e && e.detail;
      if (!d) return;
      if (d.name === 'game_started' || d.name === 'game_finished') { gameDoor(d.name, d.props); return; }
      if (d.name !== 'contact_submit') return;
      var f = String((d.props && d.props.from_site) || 'direct').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'direct';
      track('contact_submit', { from_site: f });
    } catch (x) {}
  });

  // Games that run before this deferred script can push to window.MWFooterQueue = window.MWFooterQueue || [];
  // On boot the waiting items go through the same door and the array is replaced by an object whose push() sends at once.
  (function () {
    var waiting = [];
    try { if (Array.isArray(window.MWFooterQueue)) waiting = window.MWFooterQueue.slice(); } catch (e) {}
    function take(item) { try { if (item && typeof item === 'object') gameDoor(item.name, item.props); } catch (x) {} }
    try {
      window.MWFooterQueue = { push: function () { for (var i = 0; i < arguments.length; i++) take(arguments[i]); return arguments.length; } };
    } catch (e) {}
    waiting.forEach(take);
  })();

  function bind() {
    document.addEventListener('click', onHandoffClick, true);
    document.addEventListener('auxclick', onHandoffClick, true);
    root.addEventListener('click', function (e) {
      var t = e.target;
      var btn = t.closest && t.closest('button[data-share]');
      if (btn) { onShare(btn); return; }
      var cb = t.closest && t.closest('button[data-consent]');
      if (cb) { setConsent(cb.getAttribute('data-consent')); return; }
      var ch = t.closest && t.closest('button[data-choices]');
      if (ch) { showBanner(); return; }
      var a = t.closest && t.closest('a[data-k]');
      if (a && a.getAttribute('data-k') === 'contact') track('contact_click', {}); // site = this project
      if (a) track('footer_click', { kind: a.getAttribute('data-k'), target: a.getAttribute('data-t'), href: a.getAttribute('href').split('?')[0] });
    });
  }

  function observeView() {
    if (trackOnly) return; // no footer on the page, so there is nothing to have been "viewed"
    if (viewSent || !(M.analytics && M.analytics.view !== false)) return;
    var fire = function () {
      if (viewSent) return;
      viewSent = true;
      var vp = { shown: (root.__related || []).join(',') };
      // An exposure is not a visit. These say how the footer came into view, so "seen on load" can be told from "scrolled to".
      try {
        var tl = (window.performance && performance.now) ? performance.now() : 0;
        vp.seconds_since_load = Math.round(tl / 100) / 10;
        vp.had_input = inputSeen;
        vp.exposure = (inputSeen || (window.pageYOffset || 0) > 5) ? 'scrolled' : 'initial';
      } catch (e) {}
      try {
        var q = new URLSearchParams(location.search), med = q.get('utm_medium');
        if ((med === 'footer' || med === 'share') && q.get('utm_source')) {
          vp.arrived_via = med;
          vp.arrived_from = q.get('utm_source').slice(0, 30);
        }
      } catch (e) {}
      track('footer_view', vp);
    };
    if (!('IntersectionObserver' in window)) { fire(); return; }
    if (observer) observer.disconnect();
    observer = new IntersectionObserver(function (entries) {
      if (entries.some(function (en) { return en.isIntersecting; })) { fire(); observer.disconnect(); }
    }, { threshold: 0.25 });
    observer.observe(host);
  }

  /* ---------- manifest loading (stale-while-revalidate) ---------- */
  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { return null; }
  }
  function writeCache(data) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), url: MANIFEST_URL, data: data })); } catch (e) {}
  }

  function fetchManifest() {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 3500) : null;
    return fetch(MANIFEST_URL, { credentials: 'omit', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('manifest ' + r.status); return r.json(); })
      .then(function (d) { if (timer) clearTimeout(timer); return d; });
  }

  function load() {
    var cached = readCache();
    if (cached && cached.url !== MANIFEST_URL) cached = null;
    if (cached && cached.data) { M = cached.data; render(); }
    var fresh = cached && Date.now() - cached.t < FRESH_MS;
    if (fresh) return;
    if (typeof fetch !== 'function') { if (!cached) render(); return; }
    fetchManifest().then(function (data) {
      if (!data || typeof data !== 'object' || !data.studio) throw new Error('bad manifest');
      var changed = !cached || JSON.stringify(cached.data) !== JSON.stringify(data);
      writeCache(data);
      if (changed) { M = data; render(); }
    }).catch(function () {
      if (!cached) { M = FALLBACK; render(); }
    });
  }

  /* ---------- mount ---------- */
  function mount() {
    host = document.getElementById('mw-footer');
    if (!host) {
      host = document.createElement('div'); host.id = 'mw-footer';
      // Tracking-only: a zero-size, out-of-flow holder so nothing shifts or gains height (the banner is position:fixed).
      if (trackOnly) host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:visible;margin:0;padding:0;border:0';
      document.body.appendChild(host);
    }
    root = host.attachShadow ? (host.shadowRoot || host.attachShadow({ mode: 'open' })) : null;
    if (!root) return;
    handleOwnerParam();
    bind();
    function setHide(v) {
      var next = parseHide(v);
      if (next.join(',') === hide.join(',')) return;
      hide = next;
      if (M) render();
    }
    // Public hook for sites that draw their own footer. Opens the same Accept / No thanks choice the footer's
    // "Privacy choices" button opens. Returns true if it opened.
    window.MWFooter = { version: VERSION, openPrivacyChoices: function () { if (!root) return false; showBanner(); return !!root.querySelector('.cb'); } };
    window.__mwFooter = { version: VERSION, setHide: setHide, refresh: function () { try { localStorage.removeItem(CACHE_KEY); } catch (e) {} load(); } };
    // single-page sites can also just change the script tag's data-hide attribute
    try {
      if (script && window.MutationObserver) {
        new MutationObserver(function () { setHide(script.getAttribute('data-hide')); })
          .observe(script, { attributes: true, attributeFilter: ['data-hide'] });
      }
    } catch (e) {}
    load();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
