/* درع · Dar3 — client-side security toolkit.
   Everything runs in the browser. No backend, no accounts, no telemetry. */
'use strict';

/* ------------------------------------------------------------------ utils */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const enc = (s) => encodeURIComponent(String(s == null ? '' : s));

const store = {
  get(k, d) { try { const v = localStorage.getItem('dar3.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('dar3.' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('dar3.' + k); } catch (e) {} }
};

const nowISO = () => new Date().toISOString();
function fmtDate(v) {
  if (!v) return '—';
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d)) return String(v);
  try { return d.toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }); } catch (e) { return d.toISOString().slice(0, 10); }
}
function fmtDateTime(v) {
  if (!v) return '—';
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d)) return String(v);
  try { return d.toLocaleString('ar-EG-u-nu-latn', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return d.toISOString(); }
}
function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 86400000); }

let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
}
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); toast('تم النسخ'); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta);
    ta.select(); try { document.execCommand('copy'); toast('تم النسخ'); } catch (e2) { toast('تعذّر النسخ، انسخ يدويًا'); }
    ta.remove();
  }
}
function download(filename, text, type) {
  const blob = new Blob([text], { type: type || 'application/json;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function base64url(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unbase64url(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }

async function fetchJSON(url, opts = {}) {
  const timeout = opts.timeout || 12000;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(url, { headers: opts.headers || {}, signal: ctrl.signal, redirect: 'follow', cache: 'no-store' });
    if (!r.ok) return { ok: false, status: r.status, error: 'HTTP ' + r.status };
    const txt = await r.text();
    if (!txt) return { ok: false, error: 'رد فارغ' };
    try { return { ok: true, status: r.status, data: JSON.parse(txt) }; }
    catch (e) { return { ok: false, error: 'رد غير صالح', raw: txt }; }
  } catch (e) {
    return { ok: false, error: e.name === 'AbortError' ? 'انتهت المهلة' : 'تعذّر الوصول' };
  } finally { clearTimeout(timer); }
}

const unavailable = (reason, link, label) =>
  `<p class="sec-empty">غير متاح من المتصفح — ${esc(reason)}.` +
  (link ? ` <a href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(label || 'افتح المصدر')}</a>` : '') + `</p>`;

const kv = (pairs) => `<dl class="kv">${pairs.map(([k, v, cls]) => `<div><dt class="k">${esc(k)}</dt><dd class="v ${cls || ''}">${v == null || v === '' ? '—' : v}</dd></div>`).join('')}</dl>`;
const link = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label || url)}</a>`;
const badge = (txt, cls) => `<span class="badge ${cls || ''}">${esc(txt)}</span>`;
const extTag = (txt) => `<span class="tag-ext" title="هذا الطلب يخرج من متصفحك إلى مصدر خارجي">${esc(txt)}</span>`;

function secBlock(title, body, opts = {}) {
  return `<section class="sec"><div class="sec-h"><h3>${esc(title)}</h3><div class="row gap wrap">${opts.badge || ''}</div></div>
  <div class="sec-b">${opts.note ? `<p class="sec-note">${opts.note}</p>` : ''}${body}</div></section>`;
}
function ringHTML(score, cls, label) {
  const r = 48, c = 2 * Math.PI * r, off = c - (Math.max(0, Math.min(100, score)) / 100) * c;
  return `<div class="ring ${cls || ''}"><svg viewBox="0 0 112 112" aria-hidden="true"><circle class="track" cx="56" cy="56" r="${r}"/><circle class="bar" cx="56" cy="56" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg><div class="val">${Math.round(score)}<small>${esc(label || 'من 100')}</small></div></div>`;
}
const riskClass = (s) => (s < 25 ? 'ok' : s < 60 ? 'warn' : 'bad');
const riskWord = (s) => (s < 25 ? 'منخفض' : s < 60 ? 'متوسط' : 'مرتفع');
const hygieneClass = (s) => (s >= 80 ? 'ok' : s >= 50 ? 'warn' : 'bad');
const hygieneWord = (s) => (s >= 80 ? 'جيد' : s >= 50 ? 'متوسط' : 'ضعيف');

function actionsBar(summaryText, extraHTML) {
  const id = 'sum-' + Math.random().toString(36).slice(2, 9);
  SUMMARIES[id] = summaryText;
  const wrap = document.createElement('div');
  wrap.className = 'row gap wrap no-print mt';
  wrap.innerHTML = `<button class="btn ghost sm" type="button" data-sum="${id}">انسخ الملخص</button>
    <button class="btn ghost sm" type="button" data-print="1">اطبع / PDF</button>${extraHTML || ''}`;
  return wrap;
}
const SUMMARIES = {};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-sum]');
  if (b) { copyText(SUMMARIES[b.dataset.sum] || ''); return; }
  if (e.target.closest('[data-print]')) { window.print(); }
});

/* ---------------------------------------------------------------- theming */
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  store.set('theme', t);
  const dark = t === 'dark';
  $$('#theme-btn, #theme-btn-m').forEach((b) => {
    b.textContent = dark ? 'الوضع النهاري' : 'الوضع الليلي';
    b.setAttribute('aria-pressed', dark ? 'true' : 'false');
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0c141c' : '#0f2740');
}
$$('#theme-btn, #theme-btn-m').forEach((b) => b.addEventListener('click', () => {
  applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
}));

/* ----------------------------------------------------------------- router */
const VIEWS = ['scan', 'bulk', 'phish', 'url', 'files', 'media', 'qr', 'hygiene', 'pass', 'report', 'coach', 'watch', 'verify', 'iocs', 'aware', 'about'];
const VIEW_TITLES = {
  scan: 'فحص شامل', bulk: 'فحص بالجملة', phish: 'فاحص التصيّد', url: 'محلل الروابط', files: 'تحليل الملفات',
  media: 'كشف التزييف', qr: 'رمز QR', hygiene: 'النظافة الرقمية', pass: 'كلمات المرور', report: 'تقرير المتدرب',
  coach: 'لوحة المدرب', watch: 'المراقبة', verify: 'أدوات التحقق', iocs: 'مؤشرات الاختراق', aware: 'رسائل التوعية', about: 'كيف تعمل الأداة'
};
const ON_SHOW = {};

function currentView() {
  const h = (location.hash || '#home').slice(1);
  return VIEWS.includes(h) ? h : 'home';
}
function renderRoute() {
  const v = currentView();
  VIEWS.forEach((id) => {
    const el = $('#view-' + id);
    if (el) { el.hidden = id !== v; el.classList.toggle('active', id === v); }
  });
  $$('#nav a, #tabs a').forEach((a) => {
    if (a.dataset.view === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.title = VIEW_TITLES[v] + ' · درع Dar3';
  if (ON_SHOW[v]) { try { ON_SHOW[v](); } catch (e) { console.error(e); } }
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

/* build mobile tab strip from the sidebar nav */
function buildTabs() {
  const tabs = $('#tabs');
  tabs.innerHTML = $$('#nav a').map((a) => `<a href="${a.getAttribute('href')}" data-view="${a.dataset.view}">${a.textContent}</a>`).join('');
}
window.addEventListener('hashchange', renderRoute);

/* ------------------------------------------------------------- scan engine */
const BRANDS = [
  'google.com', 'gmail.com', 'youtube.com', 'facebook.com', 'instagram.com', 'whatsapp.com', 'apple.com', 'icloud.com',
  'microsoft.com', 'outlook.com', 'office.com', 'live.com', 'amazon.com', 'netflix.com', 'paypal.com', 'linkedin.com',
  'twitter.com', 'x.com', 'tiktok.com', 'telegram.org', 'dropbox.com', 'adobe.com', 'dhl.com', 'fedex.com', 'ups.com',
  'aramex.com', 'stripe.com', 'binance.com', 'coinbase.com', 'vodafone.com', 'etisalat.ae', 'orange.com', 'we.com.eg',
  'nbe.com.eg', 'banquemisr.com', 'instapay.com', 'fawry.com', 'gov.eg', 'my.gov.eg', 'uber.com', 'booking.com',
  'airbnb.com', 'steamcommunity.com', 'epicgames.com', 'yahoo.com', 'protonmail.com', 'github.com', 'gitlab.com'
];
const SHORTENERS = ['bit.ly', 't.co', 'tinyurl.com', 'goo.gl', 'cutt.ly', 'rb.gy', 'is.gd', 'ow.ly', 'shorturl.at', 'rebrand.ly', 't.ly', 'bl.ink', 'tiny.cc', 'lnkd.in', 's.id', 'buff.ly', 'short.io', 'v.gd', 'qr.ae', 'adf.ly', 'bc.vc', 'soo.gd', 'x.co', 'u.to', 'clck.ru'];
const SUS_TLD = ['zip', 'mov', 'top', 'xyz', 'click', 'link', 'live', 'rest', 'cam', 'sbs', 'cyou', 'buzz', 'icu', 'monster', 'quest', 'cfd', 'shop', 'store', 'support', 'help', 'info', 'tk', 'ml', 'ga', 'cf', 'gq', 'work', 'lol', 'autos', 'bond'];
const EXEC_EXT = ['exe', 'scr', 'com', 'pif', 'bat', 'cmd', 'js', 'jse', 'vbs', 'vbe', 'wsf', 'wsh', 'msi', 'msp', 'jar', 'iso', 'img', 'lnk', 'hta', 'ps1', 'psm1', 'apk', 'docm', 'xlsm', 'pptm', 'dotm', 'xlam'];
const FREE_MAIL = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.fr', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com', 'aol.com', 'icloud.com', 'me.com', 'mail.com', 'gmx.com', 'gmx.de', 'proton.me', 'protonmail.com', 'yandex.com', 'mail.ru', 'zoho.com'];
const DISPOSABLE = ['mailinator.com', 'guerrillamail.com', '10minutemail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'sharklasers.com', 'getnada.com', 'dispostable.com', 'maildrop.cc', 'throwawaymail.com', 'mailnesia.com', 'spam4.me', 'grr.la', 'inboxkitten.com'];

function levenshtein(a, b) {
  a = a || ''; b = b || '';
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i), cur = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}
function registrableDomain(host) {
  host = String(host || '').toLowerCase().replace(/\.$/, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) return host;
  const parts = host.split('.');
  if (parts.length <= 2) return host;
  const twoLevel = ['co.uk', 'com.au', 'co.jp', 'com.br', 'co.in', 'com.tr', 'com.sa', 'com.eg', 'co.za', 'com.ng', 'com.mx', 'co.nz'];
  const last2 = parts.slice(-2).join('.');
  if (twoLevel.includes(last2)) return parts.slice(-3).join('.');
  return last2;
}
function typosquatMatch(host) {
  const d = registrableDomain(host);
  if (!d || BRANDS.includes(d)) return null;
  const base = d.split('.')[0], tld = d.split('.').slice(1).join('.');
  for (const b of BRANDS) {
    const bBase = b.split('.')[0], bTld = b.split('.').slice(1).join('.');
    if (base === bBase && tld !== bTld) return { brand: b, kind: 'امتداد مختلف', distance: 0 };
    const dist = levenshtein(base, bBase);
    if (dist === 1 && base.length > 3) return { brand: b, kind: 'حرف مختلف أو ناقص', distance: dist };
    if (dist === 2 && base.length > 7) return { brand: b, kind: 'حرفان مختلفان', distance: dist };
    if (base.replace(/-/g, '') === bBase && base !== bBase) return { brand: b, kind: 'شرطة داخلية', distance: 0 };
    if (base.length > bBase.length && base.startsWith(bBase) && /^[0-9-]/.test(base.slice(bBase.length))) return { brand: b, kind: 'إضافة أرقام أو كلمات', distance: 0 };
  }
  return null;
}
function extractURLs(text) {
  const re = /((?:https?:\/\/|www\.)[^\s<>"'()\[\]]+)/gi;
  return (String(text || '').match(re) || []).map((u) => u.replace(/[.,;:!؟)]+$/, ''));
}
function extractDomains(text) {
  const out = new Set();
  extractURLs(text).forEach((u) => {
    try { out.add(new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u).hostname.toLowerCase()); } catch (e) {}
  });
  const re = /\b((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})\b/gi;
  (String(text || '').match(re) || []).forEach((d) => {
    const low = d.toLowerCase();
    if (/\.(png|jpg|jpeg|gif|webp|svg|pdf|docx?|xlsx?|txt|html?)$/.test(low)) return;
    out.add(low);
  });
  return Array.from(out);
}
function extractEmails(text) {
  return Array.from(new Set((String(text || '').match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}/gi) || []).map((s) => s.toLowerCase())));
}
function hasPunycode(host) { return /(^|\.)xn--/.test(String(host || '')); }
function mixedScript(s) { return /[\u0400-\u04FF\u0370-\u03FF]/.test(s) && /[a-z]/i.test(s); }

/* ------------------------------------------------------- network: lookups */
async function dnsQuery(name, type, timeout) {
  const r = await fetchJSON(`https://cloudflare-dns.com/dns-query?name=${enc(name)}&type=${type}`, {
    headers: { accept: 'application/dns-json' }, timeout: timeout || 9000
  });
  if (!r.ok) return { ok: false, error: r.error };
  const ans = (r.data.Answer || []).map((a) => a.data);
  return { ok: true, status: r.data.Status, ad: !!r.data.AD, answers: ans };
}
async function rdapDomain(domain) {
  const r = await fetchJSON(`https://rdap.org/domain/${enc(domain)}`, { timeout: 15000, headers: { accept: 'application/rdap+json, application/json' } });
  if (!r.ok) return { ok: false, error: r.error };
  const j = r.data || {};
  const ev = {};
  (j.events || []).forEach((e) => { ev[e.eventAction] = e.eventDate; });
  let registrar = '';
  (j.entities || []).forEach((ent) => {
    const roles = ent.roles || [];
    if (roles.includes('registrar') && !registrar) {
      const va = ent.vcardArray && ent.vcardArray[1];
      if (Array.isArray(va)) { const fn = va.find((x) => x[0] === 'fn'); if (fn) registrar = fn[3]; }
      if (!registrar && ent.handle) registrar = ent.handle;
    }
  });
  return {
    ok: true,
    created: ev.registration || '', expires: ev.expiration || '', updated: ev['last changed'] || ev['last update'] || '',
    registrar, status: j.status || [], nameservers: (j.nameservers || []).map((n) => String(n.ldhName || '').toLowerCase()).filter(Boolean)
  };
}
async function rdapIP(ip) {
  const r = await fetchJSON(`https://rdap.org/ip/${enc(ip)}`, { timeout: 14000, headers: { accept: 'application/rdap+json, application/json' } });
  if (!r.ok) return { ok: false, error: r.error };
  const j = r.data || {};
  let org = j.name || j.handle || '';
  (j.entities || []).forEach((ent) => {
    if (!org || org === j.handle) {
      const va = ent.vcardArray && ent.vcardArray[1];
      if (Array.isArray(va)) { const fn = va.find((x) => x[0] === 'fn'); if (fn) org = fn[3]; }
    }
  });
  return { ok: true, name: j.name || '', handle: j.handle || '', country: j.country || '', type: j.type || '', org, start: j.startAddress || '', end: j.endAddress || '' };
}
async function crtSh(domain) {
  const r = await fetchJSON(`https://crt.sh/?q=${enc('%25.' + domain)}&output=json`, { timeout: 20000 });
  if (!r.ok) return { ok: false, error: r.error };
  const rows = Array.isArray(r.data) ? r.data : [];
  if (!rows.length) return { ok: true, count: 0, names: [], first: '', last: '', issuer: '' };
  const names = new Set(); let first = null, last = null; const issuers = {};
  rows.forEach((row) => {
    const nb = row.not_before ? new Date(row.not_before) : null;
    if (nb && (!first || nb < first)) first = nb;
    if (nb && (!last || nb > last)) last = nb;
    if (row.issuer_name) { const m = String(row.issuer_name).match(/O=([^,]+)/); const o = m ? m[1] : String(row.issuer_name).slice(0, 40); issuers[o] = (issuers[o] || 0) + 1; }
    String(row.name_value || '').split('\n').forEach((n) => {
      n = n.trim().toLowerCase();
      if (!n || n.startsWith('*')) return;
      if (n === domain || n.endsWith('.' + domain)) names.add(n);
    });
  });
  const topIssuer = Object.keys(issuers).sort((a, b) => issuers[b] - issuers[a])[0] || '';
  return { ok: true, count: rows.length, names: Array.from(names).slice(0, 60), first: first ? first.toISOString() : '', last: last ? last.toISOString() : '', issuer: topIssuer };
}
async function wayback(domain) {
  const r = await fetchJSON(`https://archive.org/wayback/available?url=${enc(domain)}`, { timeout: 12000 });
  if (!r.ok) return { ok: false, error: r.error };
  const c = (r.data && r.data.archived_snapshots && r.data.archived_snapshots.closest) || null;
  return { ok: true, snapshot: c };
}
async function ipWho(ip) {
  const r = await fetchJSON(`https://ipwho.is/${enc(ip)}?fields=success,country,region,city,connection,timezone,type`, { timeout: 11000 });
  if (!r.ok) return { ok: false, error: r.error };
  if (r.data.success === false) return { ok: false, error: r.data.message || 'لم يُعرَف العنوان' };
  return { ok: true, data: r.data };
}
function reverseName(ip) {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return ip.split('.').reverse().join('.') + '.in-addr.arpa';
  return null;
}

/* -------------------------------------------------------- email auth facts */
function unquoteTxt(list) {
  return (list || []).map((t) => String(t).replace(/^"+|"+$/g, '').trim()).filter(Boolean);
}
function parseSPF(txts) {
  txts = unquoteTxt(txts);
  const spf = txts.find((t) => /^v=spf1/i.test(t.trim()));
  if (!spf) return { found: false };
  const mechs = spf.trim().split(/\s+/).slice(1);
  const all = mechs.find((m) => /^[+~-]?all$/i.test(m)) || '';
  const qual = all.startsWith('-') ? 'رفض صارم (-all)' : all.startsWith('~') ? 'ترقيق (~all)' : all.startsWith('?') ? 'محايد (?all)' : all.startsWith('+') ? 'سماح كامل (+all)' : 'غير محدد';
  return { found: true, raw: spf, all, qual, includes: mechs.filter((m) => /^include:/i.test(m)).map((m) => m.slice(8)), strict: all.startsWith('-') };
}
function parseDMARC(txts) {
  txts = unquoteTxt(txts);
  const d = txts.find((t) => /^v=DMARC1/i.test(t.trim()));
  if (!d) return { found: false };
  const p = (d.match(/\bp=([a-z]+)/i) || [])[1] || '';
  const sp = (d.match(/\bsp=([a-z]+)/i) || [])[1] || '';
  const rua = (d.match(/\brua=([^;]+)/i) || [])[1] || '';
  const pct = (d.match(/\bpct=(\d+)/i) || [])[1] || '';
  return { found: true, raw: d, p, sp, rua, pct, enforcing: /^(reject|quarantine)$/i.test(p) };
}

/* ============================================================= SCAN: types */
function detectTarget(raw) {
  const t = String(raw || '').trim();
  if (!t) return { type: 'empty' };
  if (/(^|\n)\s*(received|authentication-results|dkim-signature|return-path|arc-seal|mime-version)\s*:/i.test(t) || (/(^|\n)from:\s*/i.test(t) && /(^|\n)to:\s*/i.test(t))) return { type: 'headers' };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t)) return { type: 'email', value: t.toLowerCase() };
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(t)) return { type: 'ip', value: t };
  if (/^[0-9a-f:]{2,39}$/i.test(t) && t.includes(':')) return { type: 'ip', value: t };
  if (/^https?:\/\//i.test(t) || /^www\./i.test(t)) return { type: 'url', value: t };
  if (/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(t) && t.includes('.')) return { type: 'domain', value: t.toLowerCase() };
  const m = t.match(/(https?:\/\/[^\s<>"']+)/i) || t.match(/\b((?:[a-z0-9-]+\.)+[a-z]{2,24})\b/i);
  const em = t.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}/i);
  if (em) return { type: 'email', value: em[0].toLowerCase() };
  if (m) return { type: /^https?:/i.test(m[0]) ? 'url' : 'domain', value: m[0].toLowerCase() };
  return { type: 'text' };
}

/* ============================================================ SCAN: domain */
async function scanDomain(domain) {
  const out = { kind: 'domain', target: domain, ts: nowISO(), signals: [] };
  const [rd, a, aaaa, mx, ns, txt, cname, soa, caa, ds, dmarcTxt, wb, crt] = await Promise.all([
    rdapDomain(domain),
    dnsQuery(domain, 'A'), dnsQuery(domain, 'AAAA'), dnsQuery(domain, 'MX'), dnsQuery(domain, 'NS'),
    dnsQuery(domain, 'TXT'), dnsQuery(domain, 'CNAME'), dnsQuery(domain, 'SOA'), dnsQuery(domain, 'CAA'),
    dnsQuery(domain, 'DS'), dnsQuery('_dmarc.' + domain, 'TXT'), wayback(domain), crtSh(domain)
  ]);
  out.rdap = rd;
  out.dns = {
    a: a.ok ? a.answers : [], aaaa: aaaa.ok ? aaaa.answers : [], mx: mx.ok ? mx.answers : [],
    ns: ns.ok ? ns.answers : [], txt: txt.ok ? txt.answers : [], cname: cname.ok ? cname.answers : [],
    soa: soa.ok ? soa.answers : [], caa: caa.ok ? caa.answers : [], ds: ds.ok ? ds.answers : []
  };
  out.dnsOk = a.ok || mx.ok || ns.ok || txt.ok;
  out.dnssec = ds.ok ? (ds.answers.length > 0 || ds.ad) : null;
  out.spf = parseSPF(out.dns.txt);
  out.dmarc = dmarcTxt.ok ? parseDMARC(dmarcTxt.answers || []) : { found: false };
  out.crt = crt; out.wayback = wb;

  // DKIM selectors (best effort)
  const sels = ['default', 'google', 'selector1', 'selector2', 'k1', 's1', 'mail', 'dkim', 'smtp', 'mandrill', 'sendgrid'];
  const dkimRes = await Promise.all(sels.map((s) => dnsQuery(`${s}._domainkey.${domain}`, 'TXT', 6000)));
  out.dkim = sels.map((s, i) => ({ selector: s, found: !!(dkimRes[i].ok && (dkimRes[i].answers || []).some((t) => /v=DKIM1|p=/.test(t))) })).filter((x) => x.found);

  // Site headers (only works when the site allows cross-origin reads)
  out.site = { ok: false, error: 'الموقع لا يسمح بقراءة الترويسات من المتصفح (CORS)' };
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 9000);
    const r = await fetch('https://' + domain + '/', { method: 'GET', signal: ctrl.signal, redirect: 'follow', cache: 'no-store' });
    clearTimeout(t);
    const h = {}; r.headers.forEach((v, k) => { h[k.toLowerCase()] = v; });
    out.site = { ok: true, status: r.status, headers: h };
    out.site.robots = await fetchText(`https://${domain}/robots.txt`);
    out.site.securitytxt = await fetchText(`https://${domain}/.well-known/security.txt`);
    out.site.sitemap = await fetchText(`https://${domain}/sitemap.xml`);
  } catch (e) { /* keep unavailable */ }

  // subdomain takeover candidates from certificate transparency
  out.takeover = [];
  if (crt.ok && crt.names && crt.names.length) {
    const FINGERPRINTS = [
      ['amazonaws.com', 'Amazon S3 / CloudFront'], ['github.io', 'GitHub Pages'], ['herokuapp.com', 'Heroku'],
      ['azurewebsites.net', 'Azure App Service'], ['cloudapp.azure.com', 'Azure VM'], ['trafficmanager.net', 'Azure Traffic Manager'],
      ['netlify.app', 'Netlify'], ['vercel.app', 'Vercel'], ['surge.sh', 'Surge'], ['bitbucket.io', 'Bitbucket'],
      ['ghost.io', 'Ghost'], ['wordpress.com', 'WordPress'], ['myshopify.com', 'Shopify'], ['fastly.net', 'Fastly'],
      ['pantheonsite.io', 'Pantheon'], ['unbouncepages.com', 'Unbounce'], ['tumblr.com', 'Tumblr'], ['zendesk.com', 'Zendesk'],
      ['readme.io', 'ReadMe'], ['kinsta.cloud', 'Kinsta'], ['cargo.site', 'Cargo'], ['s3.amazonaws.com', 'Amazon S3']
    ];
    const subs = crt.names.slice(0, 10);
    const results = await Promise.all(subs.map((s) => dnsQuery(s, 'CNAME', 7000)));
    results.forEach((r, i) => {
      const target = (r.ok && r.answers && r.answers[0]) ? String(r.answers[0]).toLowerCase() : '';
      if (!target) return;
      const fp = FINGERPRINTS.find(([frag]) => target.includes(frag));
      if (fp) out.takeover.push({ sub: subs[i], cname: target, service: fp[1] });
    });
  }
  out.score = scoreDomain(out);
  return out;
}

async function fetchText(url, timeout) {
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeout || 8000);
    const r = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(t);
    if (!r.ok) return { ok: false, status: r.status };
    const txt = await r.text();
    return { ok: true, status: r.status, text: txt.slice(0, 4000) };
  } catch (e) { return { ok: false, error: 'تعذّر الوصول' }; }
}

function scoreDomain(d) {
  const s = [];
  const add = (w, label, detail) => s.push({ w, label, detail });
  if (d.rdap && d.rdap.ok && d.rdap.created) {
    const age = daysBetween(d.rdap.created, nowISO());
    if (age < 30) add(32, 'نطاق جديد جدًا', `أُنشئ قبل ${age} يومًا فقط. النطاقات الجديدة أكثر استخدامًا في الحملات المؤقتة.`);
    else if (age < 90) add(22, 'نطاق حديث', `عمره ${age} يومًا. راجع سبب إنشائه قبل الاعتماد عليه.`);
    else if (age < 365) add(10, 'أقل من سنة', `عمره ${age} يومًا.`);
  } else if (d.rdap && !d.rdap.ok) {
    add(8, 'بيانات التسجيل غير متاحة', 'لم نتمكن من قراءة RDAP لهذا الامتداد، فالعمر غير معروف.');
  }
  const typo = typosquatMatch(d.target);
  if (typo) add(26, 'تشابه مع نطاق معروف', `يشبه ${typo.brand} (${typo.kind}) وليس هو.`);
  if (!d.dns.mx.length) add(9, 'لا يوجد سجل MX', 'النطاق لا يستقبل بريدًا، وهذا شائع في نطاقات الحملات.');
  if (d.spf && !d.spf.found) add(14, 'لا يوجد SPF', 'أي خادم يستطيع إرسال بريد باسم النطاق، فيسهل انتحال المرسل.');
  else if (d.spf && d.spf.all && /^\+?all$/i.test(d.spf.all)) add(18, 'SPF يسمح للجميع', 'السجل ينتهي بـ +all، وهذا يبطل الحماية.');
  if (d.dmarc && !d.dmarc.found) add(16, 'لا يوجد DMARC', 'لا توجد سياسة تحدد مصير الرسائل المنتحلة.');
  else if (d.dmarc && d.dmarc.found && !d.dmarc.enforcing) add(8, 'DMARC بلا تنفيذ', `السياسة p=${d.dmarc.p || 'none'} لا تحجب الانتحال.`);
  if (d.dnssec === false) add(4, 'DNSSEC غير مفعّل', 'لا يوجد توقيع للسجلات، فالتلاعب في الـDNS لا يُكتشف.');
  if (d.takeover && d.takeover.length) add(Math.min(24, 12 * d.takeover.length), 'نطاق فرعي على خدمة قابلة للاستيلاء', d.takeover.map((t) => `${t.sub} → ${t.service}`).join(' · '));
  if (d.crt && d.crt.ok && d.crt.count === 0) add(6, 'لا شهادات في سجل الشفافية', 'لا يوجد أي إصدار شهادة مسجل، وهو غريب لنطاق عامل.');
  const tld = d.target.split('.').pop();
  if (SUS_TLD.includes(tld)) add(7, 'امتداد يُستخدم كثيرًا في الحملات', `.${tld} من الامتدادات الرخيصة الشائعة في التصيّد.`);
  if (!d.wayback || !d.wayback.ok || !d.wayback.snapshot) add(5, 'لا أرشيف للموقع', 'لا توجد لقطة في Wayback Machine، ما قد يعني نطاقًا جديدًا أو محجوبًا.');
  s.sort((x, y) => y.w - x.w);
  const total = Math.min(100, s.reduce((n, x) => n + x.w, 0));
  return { score: total, signals: s };
}

/* ============================================================= SCAN: email */
function md5hex(str) {
  function cmn(q, a, b, x, s, t) { a = (((a + q) | 0) + ((x + t) | 0)) | 0; return (((a << s) | (a >>> (32 - s))) + b) | 0; }
  function ff(a, b, c, d, x, s, t) { return cmn((b & c) | (~b & d), a, b, x, s, t); }
  function gg(a, b, c, d, x, s, t) { return cmn((b & d) | (c & ~d), a, b, x, s, t); }
  function hh(a, b, c, d, x, s, t) { return cmn(b ^ c ^ d, a, b, x, s, t); }
  function ii(a, b, c, d, x, s, t) { return cmn(c ^ (b | ~d), a, b, x, s, t); }
  function sb(x, n) { return (x << n) | (x >>> (32 - n)); }
  const bytes = new TextEncoder().encode(str);
  const words = [];
  for (let i = 0; i < bytes.length * 8; i += 8) { words[i >> 5] = (words[i >> 5] || 0) | (bytes[i / 8] << (i % 32)); }
  words[bytes.length * 8 >> 5] = (words[bytes.length * 8 >> 5] || 0) | (0x80 << (bytes.length * 8 % 32));
  const len = (((bytes.length * 8 + 64) >>> 9) << 4) + 14;
  words[len] = bytes.length * 8;
  let a = 1732584193, b = -271733879, c = -1732584194, d = 271733878;
  for (let i = 0; i < words.length; i += 16) {
    const oa = a, ob = b, oc = c, od = d;
    a = ff(a, b, c, d, words[i] | 0, 7, -680876936); d = ff(d, a, b, c, words[i + 1] | 0, 12, -389564586);
    c = ff(c, d, a, b, words[i + 2] | 0, 17, 606105819); b = ff(b, c, d, a, words[i + 3] | 0, 22, -1044525330);
    a = ff(a, b, c, d, words[i + 4] | 0, 7, -176418897); d = ff(d, a, b, c, words[i + 5] | 0, 12, 1200080426);
    c = ff(c, d, a, b, words[i + 6] | 0, 17, -1473231341); b = ff(b, c, d, a, words[i + 7] | 0, 22, -45705983);
    a = ff(a, b, c, d, words[i + 8] | 0, 7, 1770035416); d = ff(d, a, b, c, words[i + 9] | 0, 12, -1958414417);
    c = ff(c, d, a, b, words[i + 10] | 0, 17, -42063); b = ff(b, c, d, a, words[i + 11] | 0, 22, -1990404162);
    a = ff(a, b, c, d, words[i + 12] | 0, 7, 1804603682); d = ff(d, a, b, c, words[i + 13] | 0, 12, -40341101);
    c = ff(c, d, a, b, words[i + 14] | 0, 17, -1502002290); b = ff(b, c, d, a, words[i + 15] | 0, 22, 1236535329);
    a = gg(a, b, c, d, words[i + 1] | 0, 5, -165796510); d = gg(d, a, b, c, words[i + 6] | 0, 9, -1069501632);
    c = gg(c, d, a, b, words[i + 11] | 0, 14, 643717713); b = gg(b, c, d, a, words[i] | 0, 20, -373897302);
    a = gg(a, b, c, d, words[i + 5] | 0, 5, -701558691); d = gg(d, a, b, c, words[i + 10] | 0, 9, 38016083);
    c = gg(c, d, a, b, words[i + 15] | 0, 14, -660478335); b = gg(b, c, d, a, words[i + 4] | 0, 20, -405537848);
    a = gg(a, b, c, d, words[i + 9] | 0, 5, 568446438); d = gg(d, a, b, c, words[i + 14] | 0, 9, -1019803690);
    c = gg(c, d, a, b, words[i + 3] | 0, 14, -187363961); b = gg(b, c, d, a, words[i + 8] | 0, 20, 1163531501);
    a = gg(a, b, c, d, words[i + 13] | 0, 5, -1444681467); d = gg(d, a, b, c, words[i + 2] | 0, 9, -51403784);
    c = gg(c, d, a, b, words[i + 7] | 0, 14, 1735328473); b = gg(b, c, d, a, words[i + 12] | 0, 20, -1926607734);
    a = hh(a, b, c, d, words[i + 5] | 0, 4, -378558); d = hh(d, a, b, c, words[i + 8] | 0, 11, -2022574463);
    c = hh(c, d, a, b, words[i + 11] | 0, 16, 1839030562); b = hh(b, c, d, a, words[i + 14] | 0, 23, -35309556);
    a = hh(a, b, c, d, words[i + 1] | 0, 4, -1530992060); d = hh(d, a, b, c, words[i + 4] | 0, 11, 1272893353);
    c = hh(c, d, a, b, words[i + 7] | 0, 16, -155497632); b = hh(b, c, d, a, words[i + 10] | 0, 23, -1094730640);
    a = hh(a, b, c, d, words[i + 13] | 0, 4, 681279174); d = hh(d, a, b, c, words[i] | 0, 11, -358537222);
    c = hh(c, d, a, b, words[i + 3] | 0, 16, -722521979); b = hh(b, c, d, a, words[i + 6] | 0, 23, 76029189);
    a = hh(a, b, c, d, words[i + 9] | 0, 4, -640364487); d = hh(d, a, b, c, words[i + 12] | 0, 11, -421815835);
    c = hh(c, d, a, b, words[i + 15] | 0, 16, 530742520); b = hh(b, c, d, a, words[i + 2] | 0, 23, -995338651);
    a = ii(a, b, c, d, words[i] | 0, 6, -198630844); d = ii(d, a, b, c, words[i + 7] | 0, 10, 1126891415);
    c = ii(c, d, a, b, words[i + 14] | 0, 15, -1416354905); b = ii(b, c, d, a, words[i + 5] | 0, 21, -57434055);
    a = ii(a, b, c, d, words[i + 12] | 0, 6, 1700485571); d = ii(d, a, b, c, words[i + 3] | 0, 10, -1894986606);
    c = ii(c, d, a, b, words[i + 10] | 0, 15, -1051523); b = ii(b, c, d, a, words[i + 1] | 0, 21, -2054922799);
    a = ii(a, b, c, d, words[i + 8] | 0, 6, 1873313359); d = ii(d, a, b, c, words[i + 15] | 0, 10, -30611744);
    c = ii(c, d, a, b, words[i + 6] | 0, 15, -1560198380); b = ii(b, c, d, a, words[i + 13] | 0, 21, 1309151649);
    a = ii(a, b, c, d, words[i + 4] | 0, 6, -145523070); d = ii(d, a, b, c, words[i + 11] | 0, 10, -1120210379);
    c = ii(c, d, a, b, words[i + 2] | 0, 15, 718787259); b = ii(b, c, d, a, words[i + 9] | 0, 21, -343485551);
    a = (a + oa) | 0; b = (b + ob) | 0; c = (c + oc) | 0; d = (d + od) | 0;
  }
  const hex = (n) => { let s = ''; for (let i = 0; i < 4; i++) s += ('0' + ((n >> (i * 8)) & 255).toString(16)).slice(-2); return s; };
  return hex(a) + hex(b) + hex(c) + hex(d);
}

async function scanEmail(email) {
  const out = { kind: 'email', target: email, ts: nowISO(), signals: [] };
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  out.valid = valid;
  const domain = (email.split('@')[1] || '').toLowerCase();
  out.domain = domain;
  if (!valid || !domain) { out.score = { score: 50, signals: [{ w: 50, label: 'صيغة غير صحيحة', detail: 'النص لا يبدو بريدًا صالحًا.' }] }; return out; }
  const [mx, txt, dmarcTxt, a] = await Promise.all([dnsQuery(domain, 'MX'), dnsQuery(domain, 'TXT'), dnsQuery('_dmarc.' + domain, 'TXT'), dnsQuery(domain, 'A')]);
  out.mx = mx.ok ? mx.answers : [];
  out.a = a.ok ? a.answers : [];
  out.spf = parseSPF(txt.ok ? txt.answers : []);
  out.dmarc = parseDMARC(dmarcTxt.ok ? dmarcTxt.answers : []);
  out.free = FREE_MAIL.includes(registrableDomain(domain));
  out.disposable = DISPOSABLE.includes(registrableDomain(domain));
  out.gravatar = await fetchText(`https://gravatar.com/avatar/${md5hex(email.trim().toLowerCase())}?d=404`, 7000);
  const s = [];
  const add = (w, label, detail) => s.push({ w, label, detail });
  if (out.disposable) add(45, 'نطاق بريد مؤقت', 'النطاق معروف بخدمات البريد المؤقت، ويُستخدم للتسجيل العابر.');
  if (!out.mx.length) add(35, 'لا يوجد MX', 'النطاق لا يستقبل بريدًا فعليًا، فالعنوان غالبًا غير قابل للرد.');
  if (out.spf && !out.spf.found) add(16, 'لا يوجد SPF', 'يسهل انتحال المرسل من هذا النطاق.');
  if (out.dmarc && !out.dmarc.found) add(16, 'لا يوجد DMARC', 'لا سياسة تمنع انتحال النطاق.');
  if (out.free) add(8, 'مزود بريد مجاني', 'مناسب للاستخدام الشخصي، ويحتاج تحققًا إضافيًا في السياق الرسمي.');
  const typo = typosquatMatch(domain);
  if (typo) add(28, 'تشابه مع نطاق معروف', `النطاق يشبه ${typo.brand} وليس هو.`);
  if (!out.gravatar || !out.gravatar.ok) add(3, 'لا صورة Gravatar', 'لا يعني شيئًا بحد ذاته، لكنه غياب أثر عام متوقع للحسابات القديمة.');
  s.sort((x, y) => y.w - x.w);
  out.score = { score: Math.min(100, s.reduce((n, x) => n + x.w, 0)), signals: s };
  return out;
}

/* ================================================================ SCAN: IP */
async function scanIP(ip) {
  const out = { kind: 'ip', target: ip, ts: nowISO(), signals: [] };
  const [who, rd, ptr] = await Promise.all([ipWho(ip), rdapIP(ip), (() => { const r = reverseName(ip); return r ? dnsQuery(r, 'PTR') : Promise.resolve({ ok: false }); })()]);
  out.who = who; out.rdap = rd; out.ptr = (ptr.ok && ptr.answers) ? ptr.answers : [];
  const s = [];
  const add = (w, label, detail) => s.push({ w, label, detail });
  if (!who.ok) add(10, 'بيانات جغرافية غير متاحة', 'لم نتمكن من قراءة بيانات العنوان من المصدر العام.');
  if (out.ptr.length === 0) add(6, 'لا reverse DNS', 'العنوان بلا اسم عكسي، وهو شائع في الاستضافة السحابية والبنية المؤقتة.');
  const org = who.ok ? String((who.data.connection && (who.data.connection.isp || who.data.connection.org)) || '') : '';
  if (/vpn|proxy|hosting|cloud|digitalocean|linode|ovh|hetzner|contabo|vultr|amazon|google|microsoft|oracle/i.test(org)) add(14, 'بنية استضافة أو سحابة', `المزود «${org}» يقدّم استضافة، وهو شائع في خوادم الحملات أيضًا.`);
  s.sort((x, y) => y.w - x.w);
  out.score = { score: Math.min(100, s.reduce((n, x) => n + x.w, 0)), signals: s };
  return out;
}

/* =============================================================== SCAN: URL */
function analyzeURLString(raw) {
  const out = { raw: String(raw || '').trim(), parsed: null, flags: [] };
  let u = out.raw;
  if (!/^[a-z]+:\/\//i.test(u)) u = 'https://' + u;
  try { out.parsed = new URL(u); } catch (e) { return out; }
  const host = out.parsed.hostname.toLowerCase();
  out.host = host;
  out.registrable = registrableDomain(host);
  out.https = out.parsed.protocol === 'https:';
  out.labels = host.split('.').length;
  out.punycode = hasPunycode(host);
  out.ipHost = /^\d+\.\d+\.\d+\.\d+$/.test(host);
  out.hasAt = /@/.test(out.parsed.href.replace(/^[a-z]+:\/\//i, '').split('/')[0]);
  out.port = out.parsed.port;
  out.path = out.parsed.pathname;
  out.params = Array.from(out.parsed.searchParams.keys());
  out.shortener = SHORTENERS.includes(out.registrable);
  out.typo = typosquatMatch(host);
  const pathWords = /(login|signin|sign-in|verify|verification|secure|account|update|password|billing|payment|invoice|reset|confirm|wallet|unlock|auth|session)/i;
  out.pathFlag = pathWords.test(out.path + ' ' + out.parsed.search);
  out.longUrl = out.raw.length > 90;
  out.tld = out.registrable.split('.').pop();
  out.susTld = SUS_TLD.includes(out.tld);
  out.brandInSub = (() => {
    const parts = host.split('.');
    if (parts.length < 3) return null;
    const subs = parts.slice(0, -2).join('.');
    for (const b of BRANDS) { const base = b.split('.')[0]; if (subs.includes(base) && registrableDomain(host) !== b) return b; }
    return null;
  })();
  return out;
}

async function unshorten(raw) {
  const info = analyzeURLString(raw);
  if (!info.parsed) return { ok: false, error: 'صيغة غير صالحة' };
  if (!info.shortener) return { ok: false, error: 'ليس اختصارًا معروفًا' };
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 9000);
    const r = await fetch(info.parsed.href, { method: 'GET', redirect: 'follow', signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(t);
    return { ok: true, final: r.url, status: r.status };
  } catch (e) {
    return { ok: false, error: 'الاختصار يمنع القراءة من المتصفح (CORS) أو يحتاج فتحًا خارجيًا' };
  }
}

async function scanURL(raw) {
  const info = analyzeURLString(raw);
  const out = { kind: 'url', target: info.raw, ts: nowISO(), info, signals: [] };
  if (!info.parsed) { out.score = { score: 50, signals: [{ w: 50, label: 'لينك غير صالح', detail: 'تعذّر تحليل الصيغة.' }] }; return out; }
  out.expand = await unshorten(raw);
  const host = out.expand.ok ? (() => { try { return new URL(out.expand.final).hostname; } catch (e) { return info.host; } })() : info.host;
  out.finalHost = host;
  const s = [];
  const add = (w, label, detail) => s.push({ w, label, detail });
  if (info.typo) add(26, 'تشابه مع نطاق معروف', `النطاق يشبه ${info.typo.brand} (${info.typo.kind}).`);
  if (info.brandInSub) add(24, 'علامة تجارية داخل نطاق فرعي', `اسم العلامة ${info.brandInSub} موضوع في نطاق فرعي لا يملكه.`);
  if (info.shortener) add(16, 'رابط مختصر', 'الاختصار يخفي الوجهة الحقيقية قبل الضغط.');
  if (info.ipHost) add(18, 'رابط بعنوان IP', 'لا اسم نطاق، وهذا يمنع التحقق من الملكية.');
  if (info.punycode) add(20, 'نطاق بترميز Punycode', 'قد يحتوي حروفًا متشابهة بصريًا لنطاق آخر.');
  if (info.hasAt) add(18, 'علامة @ داخل اللينك', 'كل ما قبل @ يُتجاهَل، والوجهة الحقيقية هي ما بعده.');
  if (!info.https) add(12, 'بلا HTTPS', 'الاتصال غير مشفر.');
  if (info.labels > 4) add(10, 'نطاقات فرعية كثيرة', `${info.labels} مستويات في اسم المضيف.`);
  if (info.susTld) add(8, 'امتداد شائع في الحملات', `.${info.tld}`);
  if (info.pathFlag) add(10, 'مسار بطلب بيانات', 'المسار أو الاستعلام يحتوي كلمات مثل login أو verify أو billing.');
  if (info.longUrl) add(5, 'لينك طويل', `${info.raw.length} حرفًا، والطول يُستخدم لتغطية المسار الحقيقي.`);
  if (info.port && !['80', '443', ''].includes(info.port)) add(8, 'منفذ غير معتاد', `المنفذ ${info.port}.`);
  if (/-/.test(info.registrable)) add(4, 'شرطة في اسم النطاق', 'الشرطات تُستخدم لتقليد أسماء رسمية.');
  if (/\d{2,}/.test(info.registrable.split('.')[0])) add(4, 'أرقام في اسم النطاق', 'أرقام إضافية قد تحاكي اسمًا رسميًا.');
  s.sort((x, y) => y.w - x.w);
  out.score = { score: Math.min(100, s.reduce((n, x) => n + x.w, 0)), signals: s };
  out.domain = (info.registrable !== info.host) ? await scanDomain(info.registrable) : null;
  return out;
}

/* =========================================================== SCAN: headers */
function parseHeaders(raw) {
  const text = String(raw || '').replace(/\r\n/g, '\n');
  const unfolded = text.replace(/\n[ \t]+/g, ' ');
  const lines = unfolded.split('\n');
  const get = (name) => {
    const re = new RegExp('^' + name + ':\\s*(.*)$', 'i');
    return lines.map((l) => { const m = l.match(re); return m ? m[1].trim() : null; }).filter(Boolean);
  };
  const received = get('Received');
  const authRes = get('Authentication-Results').join(' | ');
  const from = get('From')[0] || '';
  const returnPath = get('Return-Path')[0] || '';
  const replyTo = get('Reply-To')[0] || '';
  const subject = get('Subject')[0] || '';
  const date = get('Date')[0] || '';
  const messageId = get('Message-ID')[0] || '';
  const listUnsub = get('List-Unsubscribe')[0] || '';
  const xMailer = get('X-Mailer')[0] || '';
  const hops = received.map((h) => {
    const ipm = h.match(/\[([0-9a-f:.]+)\]/i);
    const fromm = h.match(/from\s+([^\s()]+)/i);
    const bym = h.match(/by\s+([^\s()]+)/i);
    const tm = h.match(/;\s*(.+)$/);
    return { raw: h, ip: ipm ? ipm[1] : '', from: fromm ? fromm[1] : '', by: bym ? bym[1] : '', time: tm ? tm[1].trim() : '' };
  });
  const auth = {
    spf: (authRes.match(/spf=([a-z]+)/i) || [])[1] || '',
    dkim: (authRes.match(/dkim=([a-z]+)/i) || [])[1] || '',
    dmarc: (authRes.match(/dmarc=([a-z]+)/i) || [])[1] || '',
    raw: authRes
  };
  const addrOf = (v) => (String(v).match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}/i) || [''])[0].toLowerCase();
  const nameOf = (v) => String(v).replace(/<[^>]*>/g, '').replace(/"/g, '').trim();
  return {
    hops, auth, from, fromAddr: addrOf(from), fromName: nameOf(from), returnPath, returnAddr: addrOf(returnPath),
    replyTo, replyAddr: addrOf(replyTo), subject, date, messageId, listUnsub, xMailer,
    count: received.length
  };
}
function scoreHeaders(h) {
  const s = [];
  const add = (w, label, detail) => s.push({ w, label, detail });
  if (h.auth.spf && h.auth.spf !== 'pass') add(20, 'SPF لم ينجح', `النتيجة: ${h.auth.spf}. قد يكون المرسل غير مخوّل بإرسال بريد من هذا النطاق.`);
  if (h.auth.dkim && h.auth.dkim !== 'pass') add(18, 'DKIM لم ينجح', `النتيجة: ${h.auth.dkim}. التوقيع مفقود أو معدّل.`);
  if (h.auth.dmarc && h.auth.dmarc !== 'pass') add(24, 'DMARC لم ينجح', `النتيجة: ${h.auth.dmarc}. هذا أقوى مؤشر على انتحال اسم النطاق.`);
  if (!h.auth.raw) add(8, 'لا توجد نتائج مصادقة', 'الترويسات لا تحتوي Authentication-Results، فالمصادقة غير معروفة.');
  const fromDom = h.fromAddr.split('@')[1] || '';
  const rpDom = h.returnAddr.split('@')[1] || '';
  const replyDom = h.replyAddr.split('@')[1] || '';
  if (fromDom && rpDom && fromDom !== rpDom) add(16, 'اختلاف From وReturn-Path', `${fromDom} مقابل ${rpDom}.`);
  if (fromDom && replyDom && fromDom !== replyDom) add(14, 'اختلاف From وReply-To', `الرد سيذهب إلى ${replyDom} وليس ${fromDom}.`);
  if (h.fromName && /@/.test(h.fromName) && h.fromAddr && h.fromName.toLowerCase() !== h.fromAddr) add(10, 'اسم مرسل مضلل', 'الاسم المعروض يحتوي بريدًا آخر.');
  if (h.hops.length > 6) add(4, 'مسار طويل', `${h.hops.length} خوادم في المسار.`);
  s.sort((x, y) => y.w - x.w);
  return { score: Math.min(100, s.reduce((n, x) => n + x.w, 0)), signals: s };
}

/* ======================================================== SCAN: rendering */
function execCard(res) {
  const sc = res.score || { score: 0, signals: [] };
  const cls = riskClass(sc.score);
  const word = sc.score < 25 ? 'منخفض' : sc.score < 60 ? 'متوسط' : 'مرتفع';
  const lines = summaryLines(res);
  const acts = topActions(res);
  return `<div class="card">
    <div class="score-head">
      ${ringHTML(sc.score, cls, 'خطورة')}
      <div class="score-copy">
        <h2>ملخص تنفيذي</h2>
        <p class="verdict ${cls}">درجة الخطورة ${Math.round(sc.score)} — ${word}</p>
        ${lines.map((l) => `<p class="hint" style="margin:0 0 4px">${l}</p>`).join('')}
      </div>
    </div>
    <hr class="divider">
    <h3 style="margin-bottom:8px">أهم ${acts.length} إجراءات الآن</h3>
    <ol class="actions">${acts.map((a) => `<li>${esc(a)}</li>`).join('')}</ol>
    <p class="hint mt-s">الدرجة مبنية على ${sc.signals.length ? sc.signals.length + ' إشارة' : 'عدم وجود إشارات سلبية'} من مصادر عامة وقت الفحص. النتائج احتمالية وتحتاج قرارًا بشريًا.</p>
  </div>`;
}
function summaryLines(res) {
  const L = [];
  if (res.kind === 'domain') {
    const d = res;
    if (d.rdap && d.rdap.ok) L.push(`التسجيل: ${d.rdap.created ? 'أُنشئ ' + fmtDate(d.rdap.created) : 'تاريخ الإنشاء غير معلن'}${d.rdap.registrar ? ' · المسجل ' + esc(d.rdap.registrar) : ''}.`);
    else L.push('التسجيل: بيانات RDAP غير متاحة لهذا الامتداد.');
    L.push(`السجلات: ${d.dns.a.length} A · ${d.dns.mx.length} MX · ${d.dns.ns.length} NS · ${d.dns.txt.length} TXT${d.dnssec === true ? ' · DNSSEC مفعّل' : d.dnssec === false ? ' · DNSSEC غير مفعّل' : ''}.`);
    L.push(`البريد: ${d.spf.found ? 'SPF موجود' : 'لا SPF'} · ${d.dmarc.found ? 'DMARC ' + (d.dmarc.p || '—') : 'لا DMARC'} · ${d.dkim.length ? 'DKIM: ' + d.dkim.map((k) => k.selector).join(', ') : 'لا DKIM ظاهر'}.`);
    if (d.crt && d.crt.ok) L.push(`الشهادات: ${d.crt.count} شهادة${d.crt.names.length ? ' · ' + d.crt.names.length + ' اسمًا فرعيًا' : ''}${d.crt.last ? ' · آخر إصدار ' + fmtDate(d.crt.last) : ''}.`);
    L.push(`الأرشيف: ${d.wayback && d.wayback.ok && d.wayback.snapshot ? 'آخر لقطة ' + fmtDate(d.wayback.snapshot.timestamp.slice(0, 4) + '-' + d.wayback.snapshot.timestamp.slice(4, 6) + '-' + d.wayback.snapshot.timestamp.slice(6, 8)) : 'لا لقطة متاحة'}.`);
  } else if (res.kind === 'email') {
    L.push(`الصيغة: ${res.valid ? 'صحيحة' : 'غير صحيحة'} · النطاق ${esc(res.domain || '—')}.`);
    L.push(`سجلات البريد: ${res.mx.length ? res.mx.length + ' MX' : 'لا MX'}${res.free ? ' · مزود مجاني' : ''}${res.disposable ? ' · بريد مؤقت' : ''}.`);
    L.push(`حماية النطاق: ${res.spf.found ? 'SPF موجود' : 'لا SPF'} · ${res.dmarc.found ? 'DMARC ' + (res.dmarc.p || '—') : 'لا DMARC'}.`);
    L.push(`الحساب: ${res.gravatar && res.gravatar.ok ? 'له صورة Gravatar عامة' : 'لا صورة Gravatar'}.`);
  } else if (res.kind === 'ip') {
    const w = res.who && res.who.ok ? res.who.data : null;
    L.push(w ? `الموقع: ${esc(w.country || '—')}${w.city ? ' · ' + esc(w.city) : ''} · ${esc((w.connection && (w.connection.isp || w.connection.org)) || '—')}.` : 'بيانات الموقع غير متاحة.');
    L.push(w && w.connection ? `ASN: ${esc(String(w.connection.asn || '—'))} · ${esc(w.connection.domain || '—')}.` : 'بيانات ASN غير متاحة.');
    L.push(`الاسم العكسي: ${res.ptr.length ? esc(res.ptr[0]) : 'لا يوجد'}.`);
    if (res.rdap && res.rdap.ok) L.push(`نطاق التسجيل: ${esc(res.rdap.name || res.rdap.handle || '—')} · ${esc(res.rdap.country || '—')}.`);
  } else if (res.kind === 'url') {
    const i = res.info;
    L.push(`النطاق: ${esc(i.registrable || i.host)}${i.https ? ' · HTTPS' : ' · بلا HTTPS'}${i.shortener ? ' · رابط مختصر' : ''}.`);
    if (res.expand && res.expand.ok) L.push(`بعد فك الاختصار: ${esc(res.expand.final)}.`);
    L.push(`المسار: ${esc(i.path || '/')}${i.params.length ? ' · ' + i.params.length + ' بارامتر' : ''}.`);
    L.push(`التشابه: ${i.typo ? 'يشبه ' + esc(i.typo.brand) : 'لا تشابه واضح مع نطاق معروف'}.`);
  } else if (res.kind === 'headers') {
    const h = res.headers;
    L.push(`المسار: ${h.count} خادم${h.hops[0] && h.hops[0].ip ? ' · أول IP ' + esc(h.hops[0].ip) : ''}.`);
    L.push(`المصادقة: SPF ${esc(h.auth.spf || 'غير معلن')} · DKIM ${esc(h.auth.dkim || 'غير معلن')} · DMARC ${esc(h.auth.dmarc || 'غير معلن')}.`);
    L.push(`المرسل: ${esc(h.fromAddr || '—')}${h.returnAddr && h.returnAddr !== h.fromAddr ? ' · Return-Path ' + esc(h.returnAddr) : ''}.`);
    if (h.subject) L.push(`الموضوع: ${esc(h.subject.slice(0, 90))}.`);
  }
  return L;
}
function topActions(res) {
  const s = (res.score && res.score.signals) || [];
  const map = {
    'نطاق جديد جدًا': 'لا تعتمد على هذا النطاق في تسجيل دخول أو دفع قبل التحقق من هوية مالكه بقناة مستقلة.',
    'نطاق حديث': 'راجع سبب حداثة النطاق وتأكد من ارتباطه بالجهة التي يدّعيها.',
    'تشابه مع نطاق معروف': 'افتح النطاق الرسمي من المفضلة أو محرك بحث، لا من اللينك المرسل.',
    'لا يوجد SPF': 'أضف سجل SPF للنطاق ينتهي بـ -all، وفعّل DKIM وDMARC.',
    'SPF يسمح للجميع': 'عدّل SPF لينتهي بـ -all بدل +all، لأنه يبطل الحماية.',
    'لا يوجد DMARC': 'أضف سجل DMARC على _dmarc مع p=quarantine أو reject وراقب التقارير.',
    'DMARC بلا تنفيذ': 'ارفع سياسة DMARC إلى quarantine ثم reject بعد مراجعة التقارير.',
    'نطاق فرعي على خدمة قابلة للاستيلاء': 'احذف سجلات CNAME غير المستخدمة أو استعد الخدمة، فهذه أشهر ثغرة استيلاء.',
    'لا يوجد MX': 'تأكد أن النطاق مقصود بلا بريد؛ لو يستقبل بريدًا فهذا خلل في الإعداد.',
    'لا شهادات في سجل الشفافية': 'أصدر شهادة TLS وتأكد أن النطاق يعمل فعليًا.',
    'لا أرشيف للموقع': 'تعامل مع الموقع كنطاق جديد حتى يثبت العكس.',
    'نطاق بريد مؤقت': 'لا تبنِ عليه حسابًا؛ استخدم بريدًا دائمًا تتحكم فيه.',
    'لا reverse DNS': 'لو الخادم لك، اضبط PTR ليطابق اسم النطاق.',
    'بنية استضافة أو سحابة': 'لو الخادم ليس لك، لا تعتمد على الـIP وحده في السماح.',
    'رابط مختصر': 'افك الاختصار قبل الضغط، أو اطلب اللينك الكامل من المرسل.',
    'رابط بعنوان IP': 'لا تدخل بيانات على لينك بعنوان IP مباشر.',
    'نطاق بترميز Punycode': 'اقرأ النطاق الحقيقي بعد فك Punycode قبل أي إدخال.',
    'علامة @ داخل اللينك': 'الوجهة الحقيقية بعد علامة @؛ افتحها يدويًا لا بالضغط.',
    'بلا HTTPS': 'لا تدخل أي بيانات على اتصال غير مشفر.',
    'علامة تجارية داخل نطاق فرعي': 'النطاق الحقيقي هو آخر جزأين فقط؛ تحقق منهما.',
    'مسار بطلب بيانات': 'لا تدخل كلمة مرور من لينك وصلك؛ افتح الموقع بنفسك.',
    'SPF لم ينجح': 'لا تثق بالمرسل؛ تحقق من هويته بقناة أخرى قبل أي رد.',
    'DKIM لم ينجح': 'التوقيع غير سليم؛ الرسالة قد تكون معدّلة في الطريق.',
    'DMARC لم ينجح': 'هذه رسالة منتحلة على الأرجح؛ لا تفتح مرفقاتها ولا ترد عليها.',
    'اختلاف From وReturn-Path': 'المسار الفعلي يخالف المرسل المعلن؛ اشتبه في الانتحال.',
    'اختلاف From وReply-To': 'الرد سيذهب لجهة أخرى؛ لا ترد قبل التحقق.',
    'اسم مرسل مضلل': 'الاسم المعروض لا يطابق العنوان؛ اقرأ العنوان نفسه.',
    'لا توجد نتائج مصادقة': 'اطلب الترويسات الكاملة من مزود البريد لرؤية نتائج المصادقة.',
    'مسار طويل': 'راجع كل خادم في المسار إن كان الأمر حساسًا.'
  };
  const acts = [];
  s.forEach((sig) => { if (map[sig.label] && !acts.includes(map[sig.label])) acts.push(map[sig.label]); });
  if (!acts.length) acts.push('لا إشارات سلبية ظاهرة: حافظ على التحقق المعتاد قبل أي إدخال بيانات.');
  return acts.slice(0, 3);
}

function renderScanResult(res) {
  logCase({ type: 'scan', target: res.target, score: (res.score || {}).score, extra: { kind: res.kind, signals: ((res.score || {}).signals || []).map((x) => x.label) } });
  const box = $('#scan-result');
  box.innerHTML = '';
  box.appendChild(htmlToEl(execCard(res)));
  if (res.kind === 'domain') renderDomainSections(box, res);
  if (res.kind === 'email') renderEmailSections(box, res);
  if (res.kind === 'ip') renderIPSections(box, res);
  if (res.kind === 'url') renderURLSections(box, res);
  if (res.kind === 'headers') renderHeaderSections(box, res);
  if (res.kind === 'text') {
    box.appendChild(htmlToEl(secBlock('لم نتعرف على النوع', '<p class="sec-empty">لم نجد دومينًا أو بريدًا أو IP أو لينك في النص. جرّب لصق دومين مثل example.com أو بريد كامل.</p>')));
  }
  const sum = plainSummary(res);
  box.appendChild(actionsBar(sum, `<button class="btn ghost sm" type="button" data-explain="scan">اشرحلي النتيجة بلغة بسيطة</button>`));
  const extra = htmlToEl(`<div class="row gap wrap no-print">
    <button class="btn ghost sm" type="button" data-dl="json">صدّر JSON</button>
    <button class="btn ghost sm" type="button" data-dl="pdf">اطبع / PDF</button></div>`);
  extra.querySelector('[data-dl="json"]').addEventListener('click', () => download(`dar3-scan-${Date.now()}.json`, JSON.stringify(res, null, 2)));
  extra.querySelector('[data-dl="pdf"]').addEventListener('click', () => window.print());
  box.appendChild(extra);
  box.querySelector('[data-explain]').addEventListener('click', () => explainResult(res));
}

function htmlToEl(html) {
  const t = document.createElement('template');
  t.innerHTML = String(html).trim();
  return t.content.firstElementChild;
}

function renderDomainSections(box, d) {
  // registration
  let body;
  if (d.rdap && d.rdap.ok) {
    const age = d.rdap.created ? daysBetween(d.rdap.created, nowISO()) : null;
    body = kv([
      ['تاريخ الإنشاء', d.rdap.created ? `${fmtDate(d.rdap.created)} <span class="muted-t">(${age} يومًا)</span>` : '—'],
      ['آخر تحديث', d.rdap.updated ? fmtDate(d.rdap.updated) : '—'],
      ['تاريخ الانتهاء', d.rdap.expires ? fmtDate(d.rdap.expires) : '—'],
      ['المسجل', esc(d.rdap.registrar || '—')],
      ['حالة النطاق', d.rdap.status.length ? d.rdap.status.map((s) => badge(s, 'neutral')).join(' ') : '—'],
      ['خوادم الأسماء (RDAP)', d.rdap.nameservers.length ? d.rdap.nameservers.map(esc).join(' · ') : '—']
    ]);
  } else {
    body = unavailable(d.rdap ? d.rdap.error : 'لا رد', `https://rdap.org/domain/${d.target}`, 'افتح RDAP') +
      `<p class="hint mt-s">بديل: ${link('https://www.whois.com/whois/' + d.target, 'WHOIS')}</p>`;
  }
  box.appendChild(htmlToEl(secBlock('تسجيل النطاق (RDAP)', body, { badge: extTag('rdap.org') })));

  // dns
  const rows = [
    ['A', d.dns.a], ['AAAA', d.dns.aaaa], ['MX', d.dns.mx], ['NS', d.dns.ns], ['TXT', d.dns.txt],
    ['CNAME', d.dns.cname], ['SOA', d.dns.soa], ['CAA', d.dns.caa], ['DS (DNSSEC)', d.dns.ds]
  ].map(([t, vals]) => `<tr><td class="num">${t}</td><td>${vals.length ? vals.map((v) => `<span class="mono" style="display:block;word-break:break-all">${esc(String(v).slice(0, 220))}</span>`).join('') : '<span class="muted-t">لا يوجد</span>'}</td></tr>`).join('');
  box.appendChild(htmlToEl(secBlock('سجلات DNS', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th style="width:110px">النوع</th><th>القيمة</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="hint mt-s">DNSSEC: ${d.dnssec === true ? badge('مفعّل', 'ok') : d.dnssec === false ? badge('غير مفعّل', 'warn') : badge('غير معروف', 'neutral')}</p>`,
    { badge: extTag('Cloudflare DoH') })));

  // email auth
  const spfLine = d.spf.found
    ? `${badge(d.spf.strict ? 'SPF صارم' : 'SPF موجود', d.spf.strict ? 'ok' : 'warn')} <span class="mono ltr" style="display:inline-block;margin-top:6px">${esc(d.spf.raw)}</span><p class="hint mt-s">نهاية السجل: ${esc(d.spf.qual)}${d.spf.includes.length ? ' · include: ' + d.spf.includes.map(esc).join(', ') : ''}</p>`
    : `<p class="sec-empty">${badge('لا يوجد SPF', 'bad')} أي خادم يستطيع إرسال بريد باسم النطاق.</p>`;
  const dmarcLine = d.dmarc.found
    ? `${badge('DMARC ' + (d.dmarc.p || '—'), d.dmarc.enforcing ? 'ok' : 'warn')} <span class="mono ltr" style="display:inline-block;margin-top:6px">${esc(d.dmarc.raw)}</span><p class="hint mt-s">${d.dmarc.rua ? 'تقارير إلى: ' + esc(d.dmarc.rua) : 'لا تقارير محددة'}${d.dmarc.pct ? ' · pct=' + esc(d.dmarc.pct) : ''}</p>`
    : `<p class="sec-empty">${badge('لا يوجد DMARC', 'bad')} لا سياسة تمنع انتحال النطاق.</p>`;
  const dkimLine = d.dkim.length
    ? d.dkim.map((k) => badge(k.selector, 'ok')).join(' ')
    : `<p class="sec-empty">${badge('لا DKIM ظاهر', 'warn')} جُرّبت المحددات الشائعة فقط؛ قد يستخدم النطاق محددًا آخر.</p>`;
  box.appendChild(htmlToEl(secBlock('حماية البريد (SPF · DKIM · DMARC)', spfLine + '<hr class="divider">' + dmarcLine + '<hr class="divider">' + dkimLine)));

  // spoofability (from the same data, no extra requests)
  try {
    const sp = spoofFromData({ spf: d.spf, dmarc: d.dmarc, dkim: d.dkim, dns: d.dns });
    const wrap = htmlToEl('<div></div>');
    renderSpoof(d.target, sp, wrap);
    if (wrap.firstElementChild) box.appendChild(wrap.firstElementChild);
    if (wrap.children.length) { while (wrap.firstChild) box.appendChild(wrap.firstChild); }
  } catch (e) {}

  // certificates
  let crtBody;
  if (d.crt && d.crt.ok) {
    crtBody = kv([
      ['عدد الشهادات', String(d.crt.count)],
      ['أول إصدار', d.crt.first ? fmtDate(d.crt.first) : '—'],
      ['آخر إصدار', d.crt.last ? fmtDate(d.crt.last) : '—'],
      ['المُصدر الأكثر', esc(d.crt.issuer || '—')],
      ['أسماء ظاهرة', String(d.crt.names.length)]
    ]);
    if (d.crt.names.length) crtBody += `<details class="raw"><summary>عرض النطاقات الفرعية</summary><pre>${esc(d.crt.names.join('\n'))}</pre></details>`;
  } else {
    crtBody = unavailable(d.crt ? d.crt.error : 'لا رد', `https://crt.sh/?q=%25.${d.target}`, 'افتح crt.sh');
  }
  box.appendChild(htmlToEl(secBlock('سجل الشهادات والنطاقات الفرعية', crtBody, { badge: extTag('crt.sh') })));

  // takeover
  if (d.crt && d.crt.ok && d.crt.names.length) {
    const tk = d.takeover.length
      ? `<p class="hint">${badge(d.takeover.length + ' احتمال', 'warn')} سجلات CNAME تشير إلى خدمات قد تُستولى عليها لو كانت غير مسجلة. تحتاج تحققًا يدويًا.</p>` +
        `<div class="tbl-wrap mt-s"><table class="tbl"><thead><tr><th>النطاق الفرعي</th><th>CNAME</th><th>الخدمة</th></tr></thead><tbody>${d.takeover.map((t) => `<tr><td class="mono">${esc(t.sub)}</td><td class="mono">${esc(t.cname)}</td><td>${esc(t.service)}</td></tr>`).join('')}</tbody></table></div>`
      : `<p class="sec-empty">${badge('لا مؤشرات استيلاء', 'ok')} جُرّب أول ${Math.min(10, d.crt.names.length)} نطاق فرعي من سجل الشهادات، ولم يظهر CNAME إلى خدمة معروفة بالاستيلاء.</p>`;
    box.appendChild(htmlToEl(secBlock('النطاقات الفرعية والاستيلاء', tk)));
  }

  // archive
  const wb = d.wayback && d.wayback.ok && d.wayback.snapshot;
  box.appendChild(htmlToEl(secBlock('الأرشيف (Wayback Machine)',
    wb ? kv([['آخر لقطة', fmtDate(wb.timestamp.slice(0, 4) + '-' + wb.timestamp.slice(4, 6) + '-' + wb.timestamp.slice(6, 8))], ['حالة اللقطة', String(wb.status)], ['الرابط', link(wb.url, 'افتح اللقطة')]])
       : unavailable(d.wayback ? d.wayback.error || 'لا لقطة' : 'لا رد', `https://web.archive.org/web/*/${d.target}`, 'ابحث في الأرشيف'),
    { badge: extTag('archive.org') })));

  // site headers
  let siteBody;
  if (d.site && d.site.ok) {
    const h = d.site.headers;
    siteBody = kv([
      ['حالة الاستجابة', String(d.site.status)],
      ['السيرفر', esc(h['server'] || '—')],
      ['HSTS', h['strict-transport-security'] ? badge('مفعّل', 'ok') + ' <span class="mono">' + esc(h['strict-transport-security']) + '</span>' : badge('غير موجود', 'warn')],
      ['CSP', h['content-security-policy'] ? badge('موجود', 'ok') : badge('غير موجود', 'warn')],
      ['X-Frame-Options', esc(h['x-frame-options'] || '—')],
      ['X-Content-Type-Options', esc(h['x-content-type-options'] || '—')],
      ['التقنيات الظاهرة', esc([h['x-powered-by'], h['server'], h['via'], h['cf-ray'] ? 'Cloudflare' : ''].filter(Boolean).join(' · ') || '—')]
    ]);
    if (d.site.robots) siteBody += `<details class="raw"><summary>robots.txt</summary><pre>${esc(d.site.robots.ok ? d.site.robots.text.slice(0, 1500) : 'غير متاح')}</pre></details>`;
    if (d.site.securitytxt) siteBody += `<details class="raw"><summary>security.txt</summary><pre>${esc(d.site.securitytxt.ok ? d.site.securitytxt.text.slice(0, 1200) : 'غير موجود أو غير متاح')}</pre></details>`;
  } else {
    siteBody = unavailable('الموقع لا يسمح بقراءة ترويسات الاستجابة من المتصفح (CORS)', 'https://securityheaders.com/?q=' + d.target, 'افحص الترويسات على securityheaders.com') +
      `<p class="hint mt-s">هذا قيد المتصفح لا خطأ في الأداة: لا يمكن لأي صفحة قراءة ترويسات موقع آخر إلا لو سمح الموقع بذلك.</p>`;
  }
  box.appendChild(htmlToEl(secBlock('الموقع والترويسات', siteBody)));

  // asn
  if (d.dns.a.length) {
    const ip = d.dns.a.find((x) => /^\d+\.\d+\.\d+\.\d+$/.test(x));
    if (ip) box.appendChild(htmlToEl(secBlock('الاستضافة وASN', `<p class="hint">عنوان الموقع: <span class="mono ltr">${esc(ip)}</span> — لبيانات المزود وASN والنطاقات المجاورة: ${link('https://stat.ripe.net/' + ip, 'RIPEstat')} · ${link('https://www.shodan.io/host/' + ip, 'Shodan')} · ${link('https://www.abuseipdb.com/check/' + ip, 'AbuseIPDB')}</p>`)));
  }

  // external tools
  box.appendChild(htmlToEl(secBlock('أدوات فحص خارجية لهذا النطاق', `
    <div class="row gap wrap">
      ${link('https://www.virustotal.com/gui/domain/' + d.target, 'VirusTotal')}
      ${link('https://urlscan.io/domain/' + d.target, 'urlscan')}
      ${link('https://www.ssllabs.com/ssltest/analyze.html?d=' + d.target, 'SSL Labs')}
      ${link('https://viewdns.info/iphistory/?domain=' + d.target, 'DNS history (ViewDNS)')}
      ${link('https://viewdns.info/reversewhois/?q=' + d.target, 'Reverse WHOIS')}
      ${link('https://builtwith.com/' + d.target, 'BuiltWith')}
      ${link('https://github.com/search?q=' + enc('"' + d.target + '"') + '&type=code', 'GitHub code search')}
      ${link('https://grep.app/search?q=' + enc(d.target), 'grep.app')}
      ${link('https://www.shodan.io/search?query=' + enc('hostname:' + d.target), 'Shodan')}
      ${link('https://nvd.nist.gov/vuln/search/results?query=' + enc(d.target), 'NVD')}
    </div>
    <p class="hint mt-s">هذه لينكات جاهزة تفتح في تاب جديد؛ الأداة لا تجلب نتائجها لأنها تحتاج مفاتيح أو تمنع القراءة من المتصفح.</p>`)));
}

function renderEmailSections(box, e) {
  box.appendChild(htmlToEl(secBlock('العنوان والنطاق', kv([
    ['البريد', `<span class="mono ltr">${esc(e.target)}</span>`],
    ['الصيغة', e.valid ? badge('صحيحة', 'ok') : badge('غير صحيحة', 'bad')],
    ['النطاق', `<span class="mono ltr">${esc(e.domain || '—')}</span>`],
    ['سجلات MX', e.mx.length ? e.mx.map((m) => `<span class="mono">${esc(m)}</span>`).join('<br>') : badge('لا يوجد', 'warn')],
    ['سجلات A', e.a.length ? e.a.map(esc).join(' · ') : '—'],
    ['نوع المزود', e.disposable ? badge('بريد مؤقت', 'bad') : e.free ? badge('مزود مجاني', 'neutral') : badge('نطاق خاص أو مؤسسي', 'ok')],
    ['صورة Gravatar', e.gravatar && e.gravatar.ok ? badge('موجودة', 'neutral') : badge('غير موجودة', 'neutral')]
  ]), { badge: extTag('Cloudflare DoH · gravatar.com') })));

  box.appendChild(htmlToEl(secBlock('حماية نطاق البريد', `
    <p>${e.spf.found ? badge('SPF موجود', 'ok') : badge('لا SPF', 'bad')} ${e.spf.raw ? `<span class="mono ltr" style="display:block;margin-top:6px">${esc(e.spf.raw)}</span>` : ''}</p>
    <p>${e.dmarc.found ? badge('DMARC ' + (e.dmarc.p || '—'), e.dmarc.enforcing ? 'ok' : 'warn') : badge('لا DMARC', 'bad')} ${e.dmarc.raw ? `<span class="mono ltr" style="display:block;margin-top:6px">${esc(e.dmarc.raw)}</span>` : ''}</p>
    <p class="hint mt-s">غياب SPF أو DMARC يعني أن أي جهة تستطيع إرسال بريد يظهر من هذا النطاق.</p>`)));

  box.appendChild(htmlToEl(secBlock('فحص التسريب والحسابات المرتبطة', `
    <p>${link('https://haveibeenpwned.com/account/' + enc(e.target), 'افتح فحص التسريب على Have I Been Pwned')}</p>
    <p class="hint">HIBP يحتاج فتحًا في تاب جديد لأنه يمنع القراءة من المتصفح بلا مفتاح. افحص البريد هناك، ولو ظهر في تسريب: غيّر كلمة المرور فورًا، وفعّل التحقق بخطوتين، وافحص الجلسات النشطة.</p>
    <hr class="divider">
    <p class="hint">روابط بحث ذاتية عن البريد (لا تجمع الأداة شيئًا):</p>
    <div class="row gap wrap">
      ${link('https://www.google.com/search?q=' + enc('"' + e.target + '"'), 'Google')}
      ${link('https://www.bing.com/search?q=' + enc('"' + e.target + '"'), 'Bing')}
      ${link('https://myactivity.google.com/results-about-you', 'نتائج Google عنك')}
    </div>`)));
}

function renderIPSections(box, r) {
  const w = r.who && r.who.ok ? r.who.data : null;
  box.appendChild(htmlToEl(secBlock('بيانات العنوان', w ? kv([
    ['العنوان', `<span class="mono ltr">${esc(r.target)}</span>`],
    ['البلد', esc(w.country || '—')],
    ['المدينة', esc([w.city, w.region].filter(Boolean).join(' · ') || '—')],
    ['المزود', esc((w.connection && (w.connection.isp || w.connection.org)) || '—')],
    ['ASN', esc(String((w.connection && w.connection.asn) || '—'))],
    ['نطاق المزود', esc((w.connection && w.connection.domain) || '—')],
    ['المنطقة الزمنية', esc((w.timezone && w.timezone.id) || '—')]
  ]) : unavailable(r.who ? r.who.error : 'لا رد', 'https://ipwho.is/' + r.target, 'افتح ipwho.is'), { badge: extTag('ipwho.is') })));

  box.appendChild(htmlToEl(secBlock('الاسم العكسي وRDAP', kv([
    ['Reverse DNS', r.ptr.length ? r.ptr.map((p) => `<span class="mono ltr">${esc(p)}</span>`).join('<br>') : 'لا يوجد'],
    ['اسم نطاق التسجيل', r.rdap && r.rdap.ok ? esc(r.rdap.name || r.rdap.handle || '—') : 'غير متاح'],
    ['المسؤول', r.rdap && r.rdap.ok ? esc(r.rdap.org || '—') : '—'],
    ['البلد', r.rdap && r.rdap.ok ? esc(r.rdap.country || '—') : '—'],
    ['المدى', r.rdap && r.rdap.ok && r.rdap.start ? `<span class="mono">${esc(r.rdap.start)} – ${esc(r.rdap.end)}</span>` : '—']
  ]), { badge: extTag('RDAP') })));

  box.appendChild(htmlToEl(secBlock('السمعة', `<div class="row gap wrap">
      ${link('https://www.virustotal.com/gui/ip-address/' + r.target, 'VirusTotal')}
      ${link('https://www.abuseipdb.com/check/' + r.target, 'AbuseIPDB')}
      ${link('https://www.shodan.io/host/' + r.target, 'Shodan')}
      ${link('https://stat.ripe.net/' + r.target, 'RIPEstat')}
      ${link('https://www.censys.io/hosts/' + r.target, 'Censys')}
    </div><p class="hint mt-s">قوائم السمعة العامة تحتاج مفاتيح API، فتُعرض كروابط جاهزة بدل جلب النتائج.</p>`)));
}

function renderURLSections(box, r) {
  const i = r.info;
  box.appendChild(htmlToEl(secBlock('تفكيك اللينك', kv([
    ['اللينك', `<span class="mono ltr" style="word-break:break-all">${esc(i.raw)}</span>`],
    ['المضيف', `<span class="mono ltr">${esc(i.host)}</span>`],
    ['النطاق الأساسي', `<span class="mono ltr">${esc(i.registrable)}</span>`],
    ['البروتوكول', i.https ? badge('HTTPS', 'ok') : badge('بلا HTTPS', 'bad')],
    ['المسار', `<span class="mono ltr">${esc(i.path || '/')}</span>`],
    ['البارامترات', i.params.length ? `<span class="mono ltr">${esc(i.params.join(', '))}</span>` : 'لا يوجد'],
    ['المنفذ', esc(i.port || 'افتراضي')],
    ['Punycode', i.punycode ? badge('نعم', 'warn') : 'لا'],
    ['اختصار', i.shortener ? badge('نعم', 'warn') : 'لا']
  ]))));

  box.appendChild(htmlToEl(secBlock('فك الاختصار', r.expand && r.expand.ok
    ? kv([['الوجهة النهائية', `<span class="mono ltr" style="word-break:break-all">${esc(r.expand.final)}</span>`], ['حالة الاستجابة', String(r.expand.status)]])
    : unavailable(r.expand ? r.expand.error : 'لا اختصار', i.raw, 'افتح اللينك يدويًا'))));

  const sigs = (r.score && r.score.signals) || [];
  box.appendChild(htmlToEl(secBlock('إشارات التحليل', sigs.length ? sigs.map((s) => `<div class="ind"><div class="ind-w">+${s.w}</div><div class="ind-b"><b>${esc(s.label)}</b><p>${esc(s.detail)}</p></div></div>`).join('') : '<p class="sec-empty">لا إشارات سلبية ظاهرة في بنية اللينك.</p>')));

  box.appendChild(htmlToEl(secBlock('فحص خارجي', `<div class="row gap wrap">
      ${link('https://www.virustotal.com/gui/url/' + btoa(i.raw).replace(/=+$/, ''), 'VirusTotal')}
      ${link('https://urlscan.io/liveshot/?url=' + enc(i.raw), 'urlscan')}
      ${link('https://transparencyreport.google.com/safe-browsing/search?url=' + enc(i.raw), 'Google Safe Browsing')}
    </div>`)));

  if (r.domain && r.domain.score) {
    const d = r.domain;
    box.appendChild(htmlToEl(secBlock('النطاق المستضيف', kv([
      ['درجة خطر النطاق', badge(String(d.score.score), riskClass(d.score.score))],
      ['عمر النطاق', d.rdap && d.rdap.ok && d.rdap.created ? daysBetween(d.rdap.created, nowISO()) + ' يومًا' : 'غير معروف'],
      ['SPF', d.spf.found ? badge('موجود', 'ok') : badge('غير موجود', 'bad')],
      ['DMARC', d.dmarc.found ? badge(d.dmarc.p || 'موجود', d.dmarc.enforcing ? 'ok' : 'warn') : badge('غير موجود', 'bad')],
      ['MX', String(d.dns.mx.length)]
    ]))));
  }
}

function renderHeaderSections(box, r) {
  const h = r.headers;
  box.appendChild(htmlToEl(secBlock('المصادقة', kv([
    ['SPF', h.auth.spf ? badge(h.auth.spf, h.auth.spf === 'pass' ? 'ok' : 'bad') : 'غير معلن'],
    ['DKIM', h.auth.dkim ? badge(h.auth.dkim, h.auth.dkim === 'pass' ? 'ok' : 'bad') : 'غير معلن'],
    ['DMARC', h.auth.dmarc ? badge(h.auth.dmarc, h.auth.dmarc === 'pass' ? 'ok' : 'bad') : 'غير معلن'],
    ['المرسل', `${esc(h.fromName || '—')} <span class="mono ltr">${esc(h.fromAddr || '')}</span>`],
    ['Return-Path', `<span class="mono ltr">${esc(h.returnAddr || '—')}</span>`],
    ['Reply-To', `<span class="mono ltr">${esc(h.replyAddr || '—')}</span>`],
    ['الموضوع', esc(h.subject || '—')],
    ['التاريخ', esc(h.date || '—')],
    ['Message-ID', `<span class="mono ltr" style="word-break:break-all">${esc(h.messageId || '—')}</span>`]
  ]))));

  if (h.hops.length) {
    const rows = h.hops.map((hop, idx) => {
      let delay = '';
      if (idx > 0) {
        const t1 = new Date(h.hops[idx - 1].time), t2 = new Date(hop.time);
        if (!isNaN(t1) && !isNaN(t2)) delay = Math.round((t1 - t2) / 1000) + ' ث';
      }
      return `<tr><td class="num">${idx + 1}</td><td class="mono">${esc(hop.from || '—')}</td><td class="mono">${esc(hop.ip || '—')}</td><td class="mono">${esc(hop.time || '—')}</td><td class="num">${esc(delay)}</td></tr>`;
    }).join('');
    box.appendChild(htmlToEl(secBlock('مسار التسليم', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>من</th><th>IP</th><th>الوقت</th><th>الفارق</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="hint mt-s">الفارق الزمني الكبير بين خادمين قد يعني تخزينًا أو إعادة إرسال.</p>`)));
  }

  const sigs = (r.score && r.score.signals) || [];
  box.appendChild(htmlToEl(secBlock('إشارات الانتحال', sigs.length ? sigs.map((s) => `<div class="ind"><div class="ind-w">+${s.w}</div><div class="ind-b"><b>${esc(s.label)}</b><p>${esc(s.detail)}</p></div></div>`).join('') : '<p class="sec-empty">لا إشارات انتحال ظاهرة في الترويسات.</p>')));
  if (h.hops[0] && h.hops[0].ip) {
    box.appendChild(htmlToEl(secBlock('سمعة IP المرسل', `<p class="hint">أول عنوان في المسار: <span class="mono ltr">${esc(h.hops[0].ip)}</span></p><div class="row gap wrap">
      ${link('https://www.virustotal.com/gui/ip-address/' + h.hops[0].ip, 'VirusTotal')}
      ${link('https://www.abuseipdb.com/check/' + h.hops[0].ip, 'AbuseIPDB')}
      ${link('https://www.shodan.io/host/' + h.hops[0].ip, 'Shodan')}</div>`)));
  }
}

function plainSummary(res) {
  const sc = res.score || { score: 0, signals: [] };
  const w = sc.score < 25 ? 'منخفضة' : sc.score < 60 ? 'متوسطة' : 'مرتفعة';
  const top = (sc.signals || []).slice(0, 3).map((s) => s.label).join('، ');
  const head = {
    domain: `فحصنا النطاق ${res.target}.`,
    email: `فحصنا البريد ${res.target}.`,
    ip: `فحصنا العنوان ${res.target}.`,
    url: `فحصنا اللينك ${res.target}.`,
    headers: `حلّلنا ترويسات الرسالة.`,
    text: 'لم نتعرف على نوع المدخل.'
  }[res.kind] || '';
  return `${head} درجة الخطورة ${Math.round(sc.score)} من 100، وهي ${w}. ${top ? 'أهم ما ظهر: ' + top + '.' : 'لم تظهر إشارات سلبية.'} ${(topActions(res)[0] || '')}`;
}

async function explainResult(res) {
  const key = store.get('openaiKey', '');
  const box = $('#scan-result');
  const target = box.querySelector('[data-explain]');
  if (!key) { toast('أضف مفتاح OpenAI في فاحص التصيّد للشرح الموسّع'); return; }
  if (target) { target.disabled = true; target.textContent = 'جارٍ الشرح...'; }
  try {
    const txt = await callLLM(key, `اشرح بالعربية البسيطة لغير المتخصص نتيجة هذا الفحص في فقرة واحدة قصيرة (٤ أسطر كحد أقصى)، واذكر أهم خطرين وما يفعله المستخدم الآن. لا تدّعِ يقينًا.\n\n${JSON.stringify({ kind: res.kind, target: res.target, score: res.score }, null, 0).slice(0, 3000)}`);
    const card = htmlToEl(`<div class="card"><h3>شرح مبسط (OpenAI)</h3><p class="hint">${extTag('أُرسل ملخص الفحص إلى OpenAI')}</p><p style="white-space:pre-wrap">${esc(txt)}</p></div>`);
    box.insertBefore(card, box.querySelector('.row.no-print'));
  } catch (e) {
    toast('تعذّر الشرح: ' + e.message);
  } finally {
    if (target) { target.disabled = false; target.textContent = 'اشرحلي النتيجة بلغة بسيطة'; }
  }
}

async function callLLM(key, prompt) {
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ model: 'gpt-4o-mini', temperature: 0.2, messages: [{ role: 'user', content: prompt }] })
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
}

/* ========================================================== PHISH ENGINE */
let PHISH_TARGET = '#phish-result';
const PHISH_RULES = [
  {
    id: 'typo', title: 'نطاق مشابه لنطاق معروف', weight: 26,
    test(c) {
      for (const d of c.domains) {
        const m = typosquatMatch(d);
        if (m) return { detail: `النطاق «${d}» يشبه ${m.brand} (${m.kind}) لكنه ليس النطاق الرسمي.` };
      }
      return null;
    }
  },
  {
    id: 'brandsub', title: 'علامة تجارية داخل نطاق فرعي', weight: 22,
    test(c) {
      for (const d of c.domains) {
        const parts = d.split('.');
        if (parts.length < 3) continue;
        const reg = registrableDomain(d);
        if (BRANDS.includes(reg)) continue;
        const subs = parts.slice(0, -2).join('.');
        for (const b of BRANDS) {
          const base = b.split('.')[0];
          if (base.length > 3 && subs.includes(base)) return { detail: `«${base}» موضوع داخل نطاق فرعي في «${d}»، والنطاق الحقيقي هو ${reg}.` };
        }
      }
      return null;
    }
  },
  {
    id: 'short', title: 'رابط مختصر يخفي الوجهة', weight: 14,
    test(c) {
      const s = c.domains.find((d) => SHORTENERS.includes(registrableDomain(d)));
      return s ? { detail: `الاختصار «${s}» يخفي العنوان النهائي حتى تضغط.` } : null;
    }
  },
  {
    id: 'creds', title: 'طلب بيانات دخول', weight: 20,
    test(c) {
      const m = c.text.match(/(كلمة\s*(ال)?(مرور|سر)|بيانات\s*(ال)?دخول|اسم\s*(ال)?مستخدم\s*وكلمة|أعد\s*تعيين\s*(كلمة|كلمه)|تأكيد\s*(ال)?حساب|تحقق\s*من\s*(ال)?حساب|سجّل\s*الدخول|password|passcode|log\s*in|sign\s*in|verify\s*your\s*account|confirm\s*your\s*account|update\s*your\s*password|account\s*verification|credentials)/i);
      return m ? { detail: `الرسالة تطلب بيانات دخول («${m[0]}»)، والجهات الرسمية لا تطلبها في رسالة.` } : null;
    }
  },
  {
    id: 'card', title: 'طلب بيانات بطاقة', weight: 24,
    test(c) {
      const m = c.text.match(/(بطاقة\s*(ال)?ائتمان|بطاقة\s*(ال)?دائن|رقم\s*(ال)?بطاقة|CVV|CVC|الرمز\s*السري\s*للبطاقة|تاريخ\s*الانتهاء|بيانات\s*(ال)?دفع|card\s*number|credit\s*card|debit\s*card|billing\s*(info|details))/i);
      return m ? { detail: `الرسالة تطلب بيانات بطاقة («${m[0]}»). لا تُدخل بيانات بطاقة في لينك وصلك.` } : null;
    }
  },
  {
    id: 'otp', title: 'طلب رمز تحقق', weight: 18,
    test(c) {
      const m = c.text.match(/(رمز\s*(ال)?تحقق|رمز\s*(ال)?تفعيل|الرمز\s*المؤقت|OTP|one[-\s]?time\s*password|verification\s*code|code\s*we\s*sent|الكود\s*اللي\s*أرسلناه)/i);
      return m ? { detail: `الرسالة تطلب رمز تحقق («${m[0]}»). أي طلب لرمز OTP من رسالة هو محاولة استيلاء على الحساب.` } : null;
    }
  },
  {
    id: 'urgent', title: 'استعجال وتهديد', weight: 14,
    test(c) {
      const m = c.text.match(/(خلال\s*\d+\s*(ساعة|ساعات|دقيقة|دقائق|يوم|أيام)|فور[ًا]|عاجل|آخر\s*(إنذار|تحذير)|سيتم\s*(إغلاق|إيقاف|تجميد|حذف|تعليق)|تنتهي\s*صلاحية|immediately|urgent|final\s*(notice|warning)|within\s*\d+\s*(hours|minutes|days)|suspend(ed)?|terminate|expire)/i);
      return m ? { detail: `أسلوب ضغط زمني («${m[0]}») لدفعك للتصرف قبل التفكير.` } : null;
    }
  },
  {
    id: 'lang', title: 'أخطاء لغوية أو تنسيقية', weight: 8,
    test(c) {
      const issues = [];
      if (/(!{2,}|؟{2,}|\?{2,})/.test(c.text)) issues.push('علامات ترقيم مكررة');
      const missp = c.text.match(/\b(verfiy|verifiy|recieve|acount|passwrod|securty|goverment|offical|paypa1|micros0ft|applle|amaz0n|updatte)\b/i);
      if (missp) issues.push(`كلمة مكتوبة خطأ («${missp[0]}»)`);
      const caps = c.text.match(/\b[A-Z]{6,}\b/g);
      if (caps && caps.length >= 2) issues.push('أحرف كبيرة متكررة');
      if (/[a-z]\u200f|[\u200f\u200e]{2,}/.test(c.text)) issues.push('علامات اتجاه مخفية');
      return issues.length ? { detail: `ظهر ${issues.join(' و')}، وهو شائع في الرسائل المترجمة آليًا.` } : null;
    }
  },
  {
    id: 'sender', title: 'مرسل غير متسق', weight: 16,
    test(c) {
      const fromLine = (c.text.match(/(?:^|\n)\s*(?:from|من)\s*:\s*([^\n]+)/i) || [])[1] || '';
      const replyLine = (c.text.match(/(?:^|\n)\s*(?:reply-to|الرد\s*إلى)\s*:\s*([^\n]+)/i) || [])[1] || '';
      const fromAddr = (fromLine.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}/i) || [])[0] || '';
      const replyAddr = (replyLine.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}/i) || [])[0] || '';
      if (fromAddr && replyAddr && fromAddr.split('@')[1] !== replyAddr.split('@')[1]) {
        return { detail: `المرسل من «${fromAddr.split('@')[1]}» لكن الرد يذهب إلى «${replyAddr.split('@')[1]}».` };
      }
      const name = fromLine.replace(/<[^>]*>/g, '').trim();
      if (fromAddr && name && /@/.test(name) && name.toLowerCase() !== fromAddr.toLowerCase()) {
        return { detail: `الاسم المعروض «${name}» لا يطابق العنوان الفعلي «${fromAddr}».` };
      }
      const free = c.emails.find((e) => FREE_MAIL.includes(e.split('@')[1]));
      const formal = /(بنك|مصرف|شركة|حساب|فاتورة|شحنة|طلب|bank|invoice|account|payroll|hr|support)/i.test(c.text);
      if (free && formal) return { detail: `المرسل من بريد مجاني («${free}») في سياق رسمي.` };
      return null;
    }
  },
  {
    id: 'attach', title: 'مرفق تنفيذي أو ماكرو', weight: 22,
    test(c) {
      const re = new RegExp('\\.(' + EXEC_EXT.join('|') + ')\\b', 'i');
      const m = c.text.match(re);
      if (!m) return null;
      const dbl = c.text.match(/\.(pdf|docx?|xlsx?|jpg|png)\.(exe|scr|js|vbs|bat|cmd|lnk|hta)\b/i);
      return { detail: dbl ? `مرفق بامتداد مزدوج («${dbl[0]}») — حيلة شائعة لتمرير ملف تنفيذي.` : `الرسالة تشير إلى ملف بامتداد تنفيذي («${m[0]}»).` };
    }
  },
  {
    id: 'channel', title: 'تحويل خارج القناة', weight: 12,
    test(c) {
      const m = c.text.match(/(واتس\s*اب|واتساب|تيليجرام|تلجرام|whatsapp|telegram|اتصل\s*(على|ب)?\s*(ال)?رقم|حوّل\s*(ال)?مبلغ|تحويل\s*بنكي|ويسترن\s*يونيون|western\s*union|فودافون\s*كاش|انستاباي|instapay)/i);
      return m ? { detail: `الرسالة تطلب الانتقال لقناة أخرى («${m[0]}»)، وهو أسلوب يخرج المحادثة عن أي رقابة.` } : null;
    }
  },
  {
    id: 'greeting', title: 'تحية عامة غير شخصية', weight: 6,
    test(c) {
      const m = c.text.match(/(عزيزي\s*(ال)?عميل|عميلنا\s*(ال)?عزيز|عزيزي\s*(ال)?مستخدم|dear\s*(customer|user|sir\s*\/\s*madam)|valued\s*customer)/i);
      return m ? { detail: `تحية عامة («${m[0]}») بدل اسمك، وهذا شائع في الرسائل الجماعية.` } : null;
    }
  },
  {
    id: 'prize', title: 'وعد مالي أو جائزة', weight: 12,
    test(c) {
      const m = c.text.match(/(جائزة|مكافأة|ربحت|فزت|استرداد\s*(مبلغ|ضريبي)|تعويض|مبلغ\s*مالي|prize|winner|lottery|refund|compensation|claim\s*your)/i);
      return m ? { detail: `وعد مالي أو جائزة («${m[0]}»)، وهو طُعم متكرر.` } : null;
    }
  },
  {
    id: 'ipurl', title: 'رابط بعنوان IP', weight: 16,
    test(c) {
      const m = c.text.match(/https?:\/\/(\d{1,3}\.){3}\d{1,3}/i);
      return m ? { detail: `اللينك يستخدم عنوان IP مباشرًا («${m[0]}»)، بلا اسم نطاق يمكن التحقق منه.` } : null;
    }
  },
  {
    id: 'puny', title: 'حروف متشابهة أو Punycode', weight: 18,
    test(c) {
      const p = c.domains.find(hasPunycode);
      if (p) return { detail: `النطاق «${p}» بترميز Punycode، وقد يحاكي حروفًا عربية أو لاتينية متشابهة.` };
      const mixed = c.words.find((w) => mixedScript(w));
      return mixed ? { detail: `كلمة بحروف من أبجديتين («${mixed.slice(0, 24)}»)، وهي حيلة تمويه.` } : null;
    }
  },
  {
    id: 'http', title: 'لينك بلا HTTPS في سياق حساس', weight: 6,
    test(c) {
      const m = c.text.match(/http:\/\/[^\s<>"']+/i);
      return m && /(login|account|verify|password|pay|bank|دخول|حساب)/i.test(c.text) ? { detail: 'لينك غير مشفر في رسالة تطلب بيانات.' } : null;
    }
  }
];

function analyzePhishing(text) {
  const words = (String(text).match(/[^\s]+/g) || []);
  const ctx = { text: String(text), words, urls: extractURLs(text), domains: extractDomains(text), emails: extractEmails(text) };
  const hits = [];
  PHISH_RULES.forEach((r) => {
    let res = null;
    try { res = r.test(ctx); } catch (e) { res = null; }
    if (res) hits.push({ id: r.id, title: r.title, weight: r.weight, detail: res.detail });
  });
  hits.sort((a, b) => b.weight - a.weight);
  const total = hits.reduce((n, h) => n + h.weight, 0);
  const score = Math.min(100, total);
  hits.forEach((h) => { h.share = total ? Math.round((h.weight / total) * 100) : 0; });
  return { score, hits, total, urls: ctx.urls, domains: ctx.domains, emails: ctx.emails, text: String(text), ts: nowISO() };
}

function phishVerdict(score) { return score < 25 ? 'آمن' : score < 60 ? 'مشبوه' : 'خطير'; }
function phishRecommendation(score) {
  if (score < 25) return [
    'لا توجد إشارات قوية في هذا النص، لكن الغياب ليس ضمانًا: راجع عنوان المرسل الحقيقي لا اسمه المعروض.',
    'لو الرسالة تتعلق بحساب أو دفع، افتح الموقع بنفسك من المفضلة بدل أي لينك.',
    'لو ظهرت في المستقبل، أعد الفحص؛ القواعد تتطور.'
  ];
  if (score < 60) return [
    'لا تضغط أي لينك في الرسالة ولا تفتح مرفقاتها.',
    'تحقق من المرسل بقناة مستقلة: اتصال أو رسالة على رقم تعرفه مسبقًا.',
    'لو الرسالة تدّعي أنها من جهة تعاملها، افتح موقعها بنفسك وسجّل الدخول من هناك.',
    'أبلغ مسؤول الأمن أو مزود البريد، ثم احذف الرسالة.'
  ];
  return [
    'توقّف: لا تضغط، لا ترد، لا تفتح أي مرفق.',
    'لو أدخلت بيانات دخول بالفعل: غيّر كلمة المرور الآن، وأنهِ الجلسات النشطة، وفعّل التحقق بخطوتين.',
    'لو أدخلت بيانات بطاقة: اتصل بالبنك وأوقف البطاقة وراقب الحركات.',
    'أبلغ فريق الأمن أو مزود البريد فورًا، واحتفظ بالرسالة كدليل قبل الحذف.'
  ];
}

function renderPhish(res) {
  window.__phish = res;
  logCase({ type: 'phish', target: res.domains[0] || 'نص رسالة', score: res.score, extra: { hits: res.hits.map((h) => h.title) } });
  const box = $(PHISH_TARGET);
  box.innerHTML = '';
  const cls = riskClass(res.score);
  const v = phishVerdict(res.score);
  const inds = res.hits.length
    ? res.hits.map((h) => `<div class="ind"><div class="ind-w">+${h.weight}</div><div class="ind-b"><b>${esc(h.title)}</b><p>${esc(h.detail)}</p><span class="ind-share">${h.share}% من مجموع الإشارات</span></div></div>`).join('')
    : '<p class="sec-empty">لم تُطابق أي قاعدة. النص لا يحتوي مؤشرات معروفة.</p>';
  box.appendChild(htmlToEl(`<div class="card">
    <div class="score-head">
      ${ringHTML(res.score, cls, 'خطورة')}
      <div class="score-copy">
        <h2>تحليل فوري بالقواعد</h2>
        <p class="verdict ${cls}">${v}</p>
        <p class="hint">${res.hits.length} إشارة من ${PHISH_RULES.length} قاعدة. مجموع أوزان الإشارات ${res.total} وسُقف عند 100.</p>
        <p class="hint">التحليل مبني على قواعد مكتوبة ومعلنة، لا على نموذج لغوي. النتيجة تقديرية وتعتمد على النص الملصق فقط.</p>
      </div>
    </div>
    <hr class="divider">
    <h3 style="margin-bottom:6px">الإشارات</h3>
    ${inds}
  </div>`));
  box.appendChild(htmlToEl(secBlock('التوصية العملية', `<ol class="actions">${phishRecommendation(res.score).map((r) => `<li>${esc(r)}</li>`).join('')}</ol>`)));
  if (res.domains.length || res.urls.length) {
    box.appendChild(htmlToEl(secBlock('ما استُخرج من النص', kv([
      ['الروابط', res.urls.length ? res.urls.map((u) => `<span class="mono ltr" style="display:block;word-break:break-all">${esc(u)}</span>`).join('') : 'لا يوجد'],
      ['النطاقات', res.domains.length ? res.domains.map((d) => `<span class="mono ltr">${esc(d)}</span>`).join(' · ') : 'لا يوجد'],
      ['عناوين البريد', res.emails.length ? res.emails.map((e) => `<span class="mono ltr">${esc(e)}</span>`).join(' · ') : 'لا يوجد']
    ]))));
  }
  box.appendChild(htmlToEl(`<div class="card"><details class="raw" open><summary>القواعد التي تعمل عليها الأداة (${PHISH_RULES.length} قاعدة)</summary>
    <div class="tbl-wrap mt-s"><table class="tbl"><thead><tr><th>القاعدة</th><th>الوزن</th></tr></thead><tbody>
    ${PHISH_RULES.map((r) => `<tr><td>${esc(r.title)}</td><td class="num">+${r.weight}</td></tr>`).join('')}
    </tbody></table></div></details></div>`));
  const sum = `درع — نتيجة فحص التصيّد: ${res.score}/100 (${v}). الإشارات: ${res.hits.map((h) => h.title).join('، ') || 'لا شيء'}. التاريخ: ${fmtDate(res.ts)}.`;
  box.appendChild(actionsBar(sum, `<button class="btn ghost sm" type="button" data-ai-explain="1">اشرح لغويًا (OpenAI)</button>`));
  const aiBtn = box.querySelector('[data-ai-explain]');
  aiBtn.addEventListener('click', () => phishLLM(res, aiBtn));
  saveHistory({ type: 'phish', score: res.score, ts: res.ts, label: 'فاحص التصيّد' });
}

async function phishLLM(res, btn) {
  const key = store.get('openaiKey', '');
  if (!key) { toast('أضف مفتاح OpenAI أولًا من الخيارات أعلى الصفحة'); return; }
  btn.disabled = true; const old = btn.textContent; btn.textContent = 'جارٍ التحليل...';
  try {
    const out = await callLLM(key, `أنت مساعد توعية أمنية. حلّل الرسالة التالية من ناحية الأسلوب اللغوي فقط (النبرة، الضغط، الطلبات، الوعود) في ٤ أسطر عربية، وأشر إلى أكثر جملة مريبة. لا تجزم بنسبة يقين.\n\n"""${res.text.slice(0, 4000)}"""`);
    $('#phish-result').insertBefore(htmlToEl(`<div class="card"><h3>تحليل لغوي إضافي (OpenAI)</h3><p class="hint">${extTag('أُرسل نص الرسالة إلى OpenAI')} هذا تحليل منفصل عن محرك القواعد.</p><p style="white-space:pre-wrap">${esc(out)}</p></div>`), btn.closest('.row'));
  } catch (e) { toast('تعذّر التحليل اللغوي: ' + e.message); }
  finally { btn.disabled = false; btn.textContent = old; }
}

/* ================================================================ HISTORY */
function saveHistory(entry) {
  const h = store.get('history', []);
  h.unshift(entry);
  store.set('history', h.slice(0, 10));
}

/* =============================================================== HYGIENE */
const HYGIENE = [
  { id: 'unique', w: 14, q: 'هل تستخدم كلمة مرور مختلفة لكل حساب؟', opts: [['نعم، مختلفة لكل حساب', 1], ['لبعض الحسابات فقط', 0.5], ['نفس الكلمة في أغلب الحسابات', 0]], fix: 'استخدم كلمة مرور فريدة لكل حساب مهم، وابدأ بالبريد والبنك. مدير كلمات مرور يجعل هذا سهلًا.' },
  { id: 'mfa', w: 14, q: 'هل فعّلت التحقق بخطوتين على البريد والحسابات المهمة؟', opts: [['نعم على كل الحسابات المهمة', 1], ['على بعضها', 0.5], ['لا، على أي حساب', 0]], fix: 'فعّل التحقق بخطوتين على البريد أولًا (هو مفتاح استعادة كل شيء)، ثم البنك وحسابات العمل. التطبيق أو مفتاح الأمان أفضل من الرسائل النصية.' },
  { id: 'updates', w: 10, q: 'هل تحدّث نظام التشغيل والتطبيقات في وقتها؟', opts: [['نعم، التحديث التلقائي مفعّل', 1], ['أؤجلها أحيانًا', 0.5], ['أؤجلها كثيرًا أو أوقفتها', 0]], fix: 'شغّل التحديث التلقائي للنظام والمتصفح، وأعد التشغيل أسبوعيًا. أغلب الاختراعات تستغل ثغرات معلنة ومُصلحة.' },
  { id: 'backup', w: 12, q: 'هل لديك نسخة احتياطية تعمل فعلًا؟', opts: [['نعم، نسخة منفصلة وجرّبت استعادتها', 1], ['نعم لكن لم أجرّب الاستعادة', 0.5], ['لا توجد نسخة', 0]], fix: 'اتبع قاعدة 3-2-1: ثلاث نسخ، على وسيطين مختلفين، واحدة خارج الجهاز. جرّب استعادة ملف واحد لتعرف أن النسخة تعمل.' },
  { id: 'verify', w: 12, q: 'هل تتحقق قبل الضغط على لينك أو فتح مرفق؟', opts: [['دائمًا أتحقق من المرسل والوجهة', 1], ['أحيانًا', 0.5], ['أفتح مباشرة', 0]], fix: 'قاعدة واحدة: لا تضغط لينك يطلب دخولًا أو دفعًا. افتح الموقع بنفسك من المفضلة أو من تطبيق رسمي.' },
  { id: 'privacy', w: 8, q: 'هل راجعت إعدادات الخصوصية في حساباتك؟', opts: [['نعم، وضبطتها بنفسي', 1], ['راجعتها مرة', 0.5], ['لم أراجعها', 0]], fix: 'اجعل حساباتك خاصة، وأغلق ظهور البريد والرقم، وراجع من يرى المنشورات القديمة.' },
  { id: 'wifi', w: 8, q: 'كيف تتعامل مع شبكات الواي فاي العامة؟', opts: [['أتجنبها أو أستخدم VPN دائمًا', 1], ['أستخدمها بحذر وبلا حسابات حساسة', 0.5], ['أدخل حساباتي عليها', 0]], fix: 'على شبكة عامة: لا دخول للبنك أو البريد إلا عبر VPN موثوق، وفضّل بيانات الهاتف.' },
  { id: 'share', w: 6, q: 'هل تشارك بياناتك الشخصية على الإنترنت؟', opts: [['بحد أدنى وبوعي', 1], ['أحيانًا بلا تفكير', 0.5], ['أنشر تفاصيل كثيرة', 0]], fix: 'لا تنشر رقمك أو عنوانك أو صور وثائقك. المعلومات القليلة تكفي لبناء رسالة تصيّد مقنعة.' },
  { id: 'perms', w: 6, q: 'هل تراجع أذونات التطبيقات والملحقات؟', opts: [['نعم، وأحذف غير المستخدم', 1], ['أحيانًا', 0.5], ['لا أراجعها', 0]], fix: 'راجع أذونات التطبيقات: لا يحتاج تطبيق مصباح يدوي إلى جهات الاتصال أو الموقع. احذف ما لا تستخدمه.' },
  { id: 'aware', w: 10, q: 'هل تعرف كيف تبلّغ عن رسالة مشبوهة؟', opts: [['نعم، وأعرف القناة المخصصة', 1], ['أحذفها فقط', 0.5], ['لا أعرف ماذا أفعل', 0]], fix: 'اعرف قناة التبليغ في عملك أو جامعتك قبل الحاجة إليها، واحتفظ بالرسالة كدليل قبل الحذف.' }
];

function renderHygieneForm() {
  const form = $('#hygiene-form');
  const saved = store.get('hygieneAnswers', {});
  form.innerHTML = HYGIENE.map((q, i) => `
    <div class="q" data-q="${q.id}">
      <div class="q-h"><span class="q-t">${i + 1}. ${esc(q.q)}</span><span class="q-w">وزن ${q.w}</span></div>
      <div class="q-opts">
        ${q.opts.map((o, oi) => `<label class="opt${saved[q.id] === oi ? ' sel' : ''}"><input type="radio" name="${q.id}" value="${oi}" ${saved[q.id] === oi ? 'checked' : ''}><span>${esc(o[0])}</span></label>`).join('')}
      </div>
    </div>`).join('');
  form.addEventListener('change', (e) => {
    const q = e.target.closest('.q');
    if (q) $$('.opt', q).forEach((l) => l.classList.toggle('sel', l.querySelector('input').checked));
  });
}

function computeHygiene() {
  const answers = {};
  let missing = 0;
  HYGIENE.forEach((q) => {
    const sel = document.querySelector(`input[name="${q.id}"]:checked`);
    if (!sel) { missing++; return; }
    answers[q.id] = Number(sel.value);
  });
  if (missing === HYGIENE.length) { toast('أجب على سؤال واحد على الأقل'); return null; }
  let score = 0; const axes = [];
  HYGIENE.forEach((q) => {
    const a = answers[q.id];
    const f = a == null ? 0 : q.opts[a][1];
    const pts = q.w * f;
    score += pts;
    axes.push({ id: q.id, q: q.q, w: q.w, factor: f, pts, gap: q.w * (1 - f), fix: q.fix });
  });
  score = Math.round(score);
  const prio = axes.slice().sort((a, b) => b.gap - a.gap).filter((a) => a.gap > 0).slice(0, 3);
  store.set('hygieneAnswers', answers);
  return { score, axes, prio, answers, answered: HYGIENE.length - missing, ts: nowISO() };
}

function renderHygiene(res) {
  const box = $('#hygiene-result');
  const cls = hygieneClass(res.score);
  const word = hygieneWord(res.score);
  box.innerHTML = '';
  box.appendChild(htmlToEl(`<div class="card">
    <div class="score-head">
      ${ringHTML(res.score, cls, 'من 100')}
      <div class="score-copy">
        <h2>مؤشر النظافة الرقمية</h2>
        <p class="verdict ${cls}">${word}</p>
        <p class="hint">أجبت على ${res.answered} من ${HYGIENE.length} أسئلة. النتيجة مجموع أوزان الإجابات.</p>
        <p class="hint">${res.score >= 80 ? 'أساس جيد. راجع الأولويات لرفع النقاط المتبقية.' : res.score >= 50 ? 'أساس مقبول مع فجوات واضحة. الأولويات أدناه هي الأعلى تأثيرًا.' : 'الفجوات كبيرة، وأولوية واحدة أو اثنتان تصنع فرقًا حقيقيًا.'}</p>
      </div>
    </div>
    <hr class="divider">
    <h3 style="margin-bottom:8px">أول ${res.prio.length || 0} أولويات إصلاح مرتبة بالتأثير</h3>
    ${res.prio.length ? res.prio.map((p, i) => `<div class="pri"><div class="pri-n">${i + 1}</div><div class="pri-b"><b>${esc(p.q)}</b><p>${esc(p.fix)}</p><p class="tiny">تكسب حتى ${Math.round(p.gap)} نقطة</p></div></div>`).join('') : '<p class="sec-empty">لا فجوات مسجلة في الإجابات الحالية.</p>'}
  </div>`));
  box.appendChild(htmlToEl(secBlock('محاور المؤشر', res.axes.map((a) => `<div style="padding:8px 0;border-bottom:1px solid var(--line)">
      <div class="row" style="justify-content:space-between;gap:10px"><span style="font-size:13.5px">${esc(a.q)}</span><span class="mono" style="font-size:12.5px;color:var(--muted)">${Math.round(a.pts)}/${a.w}</span></div>
      <div class="meter ${a.factor >= 0.99 ? 'ok' : a.factor >= 0.5 ? 'warn' : 'bad'}" style="margin-top:5px"><i style="width:${Math.round(a.factor * 100)}%"></i></div></div>`).join(''))));
  const sum = `درع — مؤشر النظافة الرقمية: ${res.score}/100 (${word}). التاريخ: ${fmtDate(res.ts)}. أعلى أولوية: ${res.prio[0] ? res.prio[0].q : 'لا يوجد'}.`;
  box.appendChild(actionsBar(sum));
  saveHistory({ type: 'hygiene', score: res.score, ts: res.ts, label: 'النظافة الرقمية', answers: res.answers });
  renderHeat(res.axes);
}

function renderHeat(axes) {
  const host = $('#hygiene-result');
  if (!host) return;
  host.appendChild(htmlToEl(secBlock('خريطة الحرارة', `<div class="heat">${axes.map((a) => {
    const pct = Math.round(a.factor * 100);
    const cls = a.factor >= 0.99 ? 'heat-3' : a.factor >= 0.5 ? 'heat-2' : 'heat-1';
    return `<div class="heat-cell ${cls}"><b>${pct}%</b><span>${esc(a.q.replace(/\?$/, ''))}</span></div>`;
  }).join('')}</div><p class="hint mt-s">كل خلية محور من المحاور العشرة: النسبة تعني نسبة الوزن الذي حصلت عليه.</p>`)));
}

/* ============================================================== PASSWORDS */
const COMMON_PW = ['123456', 'password', '123456789', '12345678', '12345', 'qwerty', '1234567', '111111', '123123', 'abc123', 'password1', 'iloveyou', '000000', '1234', 'dragon', 'monkey', 'letmein', 'sunshine', 'welcome', 'admin', 'football', 'master', 'hello', 'freedom', 'whatever', 'qazwsx', 'trustno1', '654321', 'jordan23', 'harley', 'password123', 'robert', 'matthew', 'jordan', 'asshole', 'daniel', 'andrew', 'lakers', 'andrea', 'buster', 'superman', 'batman', 'soccer', 'tigger', 'charlie', 'summer', 'princess', 'hunter', 'thomas', 'mohamed', 'ahmed', 'egypt123', 'cairo123', '1234567890'];

function randInt(max) {
  const a = new Uint32Array(1);
  const limit = Math.floor(4294967296 / max) * max;
  do { crypto.getRandomValues(a); } while (a[0] >= limit);
  return a[0] % max;
}
function generatePassword(len, opts) {
  let sets = [];
  if (opts.upper) sets.push('ABCDEFGHJKLMNPQRSTUVWXYZ' + (opts.amb ? '' : 'I'));
  if (opts.lower) sets.push('abcdefghijkmnopqrstuvwxyz' + (opts.amb ? '' : 'l'));
  if (opts.digit) sets.push('23456789' + (opts.amb ? '' : '01'));
  if (opts.sym) sets.push('!@#$%^&*()-_=+[]{};:,.?/');
  if (!sets.length) sets = ['abcdefghijkmnopqrstuvwxyz'];
  const all = sets.join('');
  const chars = [];
  sets.forEach((s) => chars.push(s[randInt(s.length)]));
  while (chars.length < len) chars.push(all[randInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.slice(0, len).join('');
}
function pwStrength(pw) {
  const issues = []; const good = [];
  const len = pw.length;
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  let pool = 0;
  if (/[a-z]/.test(pw)) pool += 26;
  if (/[A-Z]/.test(pw)) pool += 26;
  if (/[0-9]/.test(pw)) pool += 10;
  if (/[^A-Za-z0-9]/.test(pw)) pool += 33;
  let bits = len * Math.log2(Math.max(2, pool));
  if (COMMON_PW.includes(pw.toLowerCase())) { bits = 12; issues.push('كلمة مرور شائعة جدًا وتظهر في كل قوائم التخمين.'); }
  if (/(.)\1{2,}/.test(pw)) { bits -= 12; issues.push('فيها حرف مكرر ثلاث مرات أو أكثر.'); }
  if (/(012|123|234|345|456|567|678|789|890|abc|bcd|cde|qwe|wer|ert|asd|sdf)/i.test(pw)) { bits -= 10; issues.push('فيها تسلسل معروف على لوحة المفاتيح أو الأرقام.'); }
  if (/^(19|20)\d{2}$/.test(pw)) { bits -= 8; issues.push('سنة فقط، وهي من أضعف الأنماط.'); }
  if (/^[a-z]+$/i.test(pw)) issues.push('حروف فقط بلا أرقام أو رموز.');
  if (len < 12) issues.push('الطول أقل من 12 حرفًا، والطول أهم من التعقيد.');
  if (len >= 16) good.push('الطول 16 حرفًا أو أكثر يرفع التكلفة على أي تخمين.');
  if (classes >= 3) good.push('تنويع الحروف والأرقام والرموز يزيد مساحة الاحتمالات.');
  if (!issues.length) good.push('لا أنماط شائعة ظاهرة في الكلمة.');
  const score = Math.max(0, Math.min(100, Math.round((bits / 90) * 100)));
  return { bits: Math.round(bits), score, issues, good, classes, len };
}

async function pwnedCount(pw) {
  const data = new TextEncoder().encode(pw);
  const buf = await crypto.subtle.digest('SHA-1', data);
  const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const prefix = hex.slice(0, 5), suffix = hex.slice(5);
  const r = await fetchJSON('https://api.pwnedpasswords.com/range/' + prefix, { timeout: 12000 });
  if (!r.ok) return { ok: false, error: r.error };
  const txt = typeof r.data === 'string' ? r.data : (r.raw || '');
  const lines = String(txt || '').split('\n');
  for (const line of lines) {
    const [suf, count] = line.trim().split(':');
    if (suf && suf.toUpperCase() === suffix) return { ok: true, count: Number(count) };
  }
  return { ok: true, count: 0 };
}

/* ================================================================ REPORT */
function latest(type) {
  const h = store.get('history', []);
  return h.find((x) => x.type === type) || null;
}
function buildReport() {
  const h = store.get('history', []);
  const ph = h.find((x) => x.type === 'phish');
  const hy = h.find((x) => x.type === 'hygiene');
  const session = store.get('session', '');
  const date = hy || ph ? fmtDate((hy || ph).ts) : fmtDate(nowISO());
  const p = ph ? Math.round(ph.score) : null;
  const y = hy ? Math.round(hy.score) : null;
  const overall = p != null && y != null ? Math.round((p * 0.4) + (y * 0.6)) : (p != null ? p : y != null ? y : null);
  const verdict = overall == null ? 'لم تُسجّل نتائج بعد' : overall >= 80 ? 'جاهزية جيدة' : overall >= 55 ? 'جاهزية متوسطة' : 'جاهزية ضعيفة';
  const prev = h.filter((x) => x !== ph && x !== hy)[0];
  const trend = (cur, before) => (cur == null || before == null ? '' : cur > before ? `تحسن +${Math.round(cur - before)}` : cur < before ? `تراجع ${Math.round(cur - before)}` : 'ثابت');
  const code = overall == null ? '' : 'DAR3-' + base64url(JSON.stringify({
    p, h: y, d: (hy || ph).ts.slice(0, 10), s: session,
    a: hy && hy.answers ? HYGIENE.map((q) => (hy.answers[q.id] == null ? '-' : hy.answers[q.id])).join('') : ''
  }));
  const sheet = `
    <div class="rep-head">
      <div>
        <h2>ورقة نتائج — درع</h2>
        <p class="rep-meta">درع · ${esc(date)}</p>
      </div>
      <div style="text-align:left">
        <div class="mono" style="font-size:30px;font-weight:700;line-height:1.1">${overall == null ? '—' : overall}<span style="font-size:13px;color:var(--muted)"> /100</span></div>
        <div class="tiny">${esc(verdict)}</div>
      </div>
    </div>
    <div class="sheet-scores">
      <div class="sheet-score"><div class="t">مؤشر النظافة الرقمية</div><div class="n" style="color:${y == null ? 'var(--muted)' : y >= 80 ? 'var(--green)' : y >= 50 ? 'var(--amber)' : 'var(--red)'}">${y == null ? '—' : y}</div><div class="t">${y == null ? 'لم يُحسب' : hygieneWord(y)}${prev && prev.type === 'hygiene' ? ' · ' + trend(y, prev.score) : ''}</div></div>
      <div class="sheet-score"><div class="t">فاحص التصيّد</div><div class="n" style="color:${p == null ? 'var(--muted)' : p >= 60 ? 'var(--red)' : p >= 25 ? 'var(--amber)' : 'var(--green)'}">${p == null ? '—' : p}</div><div class="t">${p == null ? 'لا نتيجة محفوظة' : p >= 60 ? 'رسالة خطيرة' : p >= 25 ? 'رسالة مشبوهة' : 'رسالة آمنة'}</div></div>
    </div>
    ${hy && hy.answers ? `<h3 style="margin:16px 0 4px;font-size:15px">تفصيل محاور النظافة</h3>
    <table><thead><tr><th>المحور</th><th>الدرجة</th><th>من</th></tr></thead><tbody>
    ${HYGIENE.map((q) => { const a = hy.answers[q.id]; const f = a == null ? 0 : q.opts[a][1]; return `<tr><td>${esc(q.q)}</td><td class="mono">${Math.round(q.w * f)}</td><td class="mono">${q.w}</td></tr>`; }).join('')}
    </tbody></table>` : ''}
    <h3 style="margin:16px 0 4px;font-size:15px">أول ثلاث أولويات</h3>
    <ol class="actions">${(hy && hy.answers ? HYGIENE.map((q) => { const a = hy.answers[q.id]; const f = a == null ? 0 : q.opts[a][1]; return { q, gap: q.w * (1 - f) }; }).sort((x, z) => z.gap - x.gap).slice(0, 3) : []).map((x) => `<li>${esc(x.q.fix)}</li>`).join('') || '<li>أكمل مؤشر النظافة لتظهر الأولويات.</li>'}</ol>
    ${code ? `<div style="margin-top:18px;border:1px dashed var(--line2);border-radius:8px;padding:10px 12px">
      <div class="tiny" style="margin-bottom:4px">رمز النتيجة للمدرب (يُنسخ ويُرسل، بلا أسماء):</div>
      <div class="mono ltr" style="font-size:12px;word-break:break-all">${esc(code)}</div></div>` : ''}
    <div class="sig-line"><span>أداة تعليمية للفحص الدفاعي — التكنولوجيون المصريون</span><span>${esc(fmtDateTime(nowISO()))}</span></div>`;
  $('#report-sheet').innerHTML = sheet;
  store.set('lastReport', { overall, p, y, date, code });
  renderHistory();
  return { overall, p, y, date, code };
}
function renderHistory() {
  const h = store.get('history', []);
  const host = $('#report-history');
  if (!h.length) { host.innerHTML = '<p class="sec-empty">لا نتائج محفوظة بعد. ابدأ من مؤشر النظافة أو فاحص التصيّد.</p>'; return; }
  host.innerHTML = h.map((e, i) => {
    const before = h[i + 1];
    let tr = '';
    if (before && before.type === e.type) {
      const d = Math.round(e.score - before.score);
      tr = d > 0 ? `<span class="trend up">تحسن +${d}</span>` : d < 0 ? `<span class="trend down">تراجع ${d}</span>` : '<span class="trend">ثابت</span>';
    }
    return `<div class="hist-row"><span class="d">${esc(fmtDate(e.ts))}</span><span>${esc(e.label)}</span><span class="s">${Math.round(e.score)}</span>${tr}</div>`;
  }).join('');
}

/* ================================================================= COACH */
function parseResultCode(code) {
  try {
    const raw = unbase64url(code.replace(/^DAR3-/, ''));
    const j = JSON.parse(raw);
    if (typeof j !== 'object' || j == null) return null;
    return { name: j.n || '', phish: typeof j.p === 'number' ? j.p : null, hygiene: typeof j.h === 'number' ? j.h : null, date: j.d || '', answers: j.a || '', session: j.s || '' };
  } catch (e) { return null; }
}
function runCoach() {
  const raw = $('#coach-in').value.trim();
  const box = $('#coach-result');
  if (!raw) { toast('الصق رموز النتائج أو CSV أولًا'); return; }
  const rows = [];
  raw.split('\n').map((l) => l.trim()).filter(Boolean).forEach((line) => {
    if (/^DAR3-[A-Za-z0-9\-_]+$/.test(line)) {
      const p = parseResultCode(line);
      if (p) rows.push({ name: p.name || 'متدرب', phish: p.phish, hygiene: p.hygiene, date: p.date, answers: p.answers });
      return;
    }
    const parts = line.split(/[,\t;]/).map((s) => s.trim());
    if (parts.length >= 2) {
      const nums = parts.filter((x) => /^\d{1,3}$/.test(x)).map(Number);
      if (nums.length >= 1) rows.push({ name: parts[0] || 'متدرب', phish: nums[0] != null ? nums[0] : null, hygiene: nums[1] != null ? nums[1] : null, date: parts.find((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)) || '', answers: '' });
    }
  });
  if (!rows.length) { box.innerHTML = '<div class="card"><p class="err">لم نتعرف على أي صف. استخدم رمزًا يبدأ بـ DAR3- أو CSV بالأعمدة: الاسم,التصيّد,النظافة,التاريخ.</p></div>'; return; }
  const avg = (arr) => arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null;
  const ph = avg(rows.map((r) => r.phish).filter((x) => x != null));
  const hy = avg(rows.map((r) => r.hygiene).filter((x) => x != null));
  const axesAgg = HYGIENE.map((q, i) => {
    const vals = rows.map((r) => r.answers && r.answers[i] && r.answers[i] !== '-' ? q.opts[Number(r.answers[i])][1] : null).filter((x) => x != null);
    return { q, pct: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) : null };
  });
  const weakest = axesAgg.filter((a) => a.pct != null).sort((a, b) => a.pct - b.pct).slice(0, 3);
  box.innerHTML = '';
  box.appendChild(htmlToEl(`<div class="card">
    <h2>ملخص المجموعة</h2>
    <p class="hint">${rows.length} متدرب · ${axesAgg.filter((a) => a.pct != null).length ? 'تفصيل المحاور متاح' : 'لا تفصيل محاور (CSV بلا إجابات)'}</p>
    <div class="sheet-scores">
      <div class="sheet-score"><div class="t">متوسط التصيّد</div><div class="n">${ph == null ? '—' : ph}</div><div class="t">الأقل أفضل</div></div>
      <div class="sheet-score"><div class="t">متوسط النظافة</div><div class="n">${hy == null ? '—' : hy}</div><div class="t">الأعلى أفضل</div></div>
    </div>
    ${weakest.length ? `<h3 style="margin:14px 0 6px;font-size:15px">أضعف ٣ مهارات في المجموعة</h3>
      ${weakest.map((w, i) => `<div class="pri"><div class="pri-n">${i + 1}</div><div class="pri-b"><b>${esc(w.q.q)}</b><p>${esc(w.q.fix)}</p><p class="tiny">متوسط المجموعة ${w.pct}% من وزن المحور</p></div></div>`).join('')}` : ''}
    ${axesAgg.some((a) => a.pct != null) ? `<h3 style="margin:16px 0 6px;font-size:15px">خريطة الحرارة</h3><div class="heat">${axesAgg.map((a) => a.pct == null ? '' : `<div class="heat-cell ${a.pct >= 80 ? 'heat-3' : a.pct >= 50 ? 'heat-2' : 'heat-1'}"><b>${a.pct}%</b><span>${esc(a.q.q.replace(/\?$/, ''))}</span></div>`).join('')}</div>` : ''}
  </div>`));
  const table = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>المتدرب</th><th>التصيّد</th><th>النظافة</th><th>التاريخ</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="num">${r.phish == null ? '—' : r.phish}</td><td class="num">${r.hygiene == null ? '—' : r.hygiene}</td><td class="num">${esc(r.date || '—')}</td></tr>`).join('')}
  </tbody></table></div>`;
  box.appendChild(htmlToEl(secBlock('النتائج', table)));
  box.appendChild(actionsBar(`درع — ملخص المجموعة: ${rows.length} متدرب · متوسط التصيّد ${ph == null ? '—' : ph} · متوسط النظافة ${hy == null ? '—' : hy}. أضعف المهارات: ${weakest.map((w) => w.q.q).join('، ') || 'غير متاح'}.`));
  const dl = htmlToEl(`<div class="row gap wrap no-print"><button class="btn ghost sm" type="button">صدّر CSV</button><button class="btn ghost sm" type="button">اطبع / PDF</button></div>`);
  dl.children[0].addEventListener('click', () => {
    const csv = 'الاسم,التصيّد,النظافة,التاريخ\n' + rows.map((r) => [r.name, r.phish == null ? '' : r.phish, r.hygiene == null ? '' : r.hygiene, r.date].join(',')).join('\n');
    download('dar3-coach.csv', '\ufeff' + csv, 'text/csv;charset=utf-8');
  });
  dl.children[1].addEventListener('click', () => window.print());
  box.appendChild(dl);
}

/* ================================================================= WATCH */
async function watchFingerprint(domain) {
  const [a, mx, ns, crt] = await Promise.all([dnsQuery(domain, 'A'), dnsQuery(domain, 'MX'), dnsQuery(domain, 'NS'), crtSh(domain)]);
  return {
    domain, ts: nowISO(),
    a: a.ok ? a.answers.map(String).sort() : [],
    mx: mx.ok ? mx.answers.map(String).sort() : [],
    ns: ns.ok ? ns.answers.map(String).sort() : [],
    certCount: crt.ok ? crt.count : null,
    certLast: crt.ok ? crt.last : null
  };
}
function diffFingerprint(oldF, nw) {
  const out = [];
  const cmp = (k, label) => {
    const o = (oldF[k] || []).join(' | '), n = (nw[k] || []).join(' | ');
    if (o !== n) out.push({ label, from: o || 'لا شيء', to: n || 'لا شيء' });
  };
  cmp('a', 'سجلات A'); cmp('mx', 'سجلات MX'); cmp('ns', 'خوادم الأسماء');
  if (oldF.certCount !== nw.certCount) out.push({ label: 'عدد الشهادات', from: String(oldF.certCount), to: String(nw.certCount) });
  if (oldF.certLast !== nw.certLast) out.push({ label: 'آخر شهادة', from: oldF.certLast ? fmtDate(oldF.certLast) : '—', to: nw.certLast ? fmtDate(nw.certLast) : '—' });
  return out;
}
async function addWatch() {
  const d = $('#watch-input').value.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) { toast('اكتب دومينًا صحيحًا'); return; }
  const list = store.get('watch', []);
  if (list.some((w) => w.domain === d)) { toast('الدومين مُراقب بالفعل'); return; }
  $('#watch-add').disabled = true;
  const fp = await watchFingerprint(d);
  list.unshift({ domain: d, fp, added: nowISO(), changes: [] });
  store.set('watch', list.slice(0, 20));
  $('#watch-add').disabled = false;
  $('#watch-input').value = '';
  renderWatch();
  toast('أُضيف ' + d);
}
async function runWatch() {
  const list = store.get('watch', []);
  if (!list.length) { toast('أضف دومينًا أولًا'); return; }
  $('#watch-run').disabled = true;
  $('#watch-run').textContent = 'جارٍ الفحص...';
  for (const w of list) {
    const fp = await watchFingerprint(w.domain);
    w.changes = diffFingerprint(w.fp, fp);
    w.fp = fp;
    w.checked = nowISO();
  }
  store.set('watch', list);
  $('#watch-run').disabled = false;
  $('#watch-run').textContent = 'افحص التغييرات';
  renderWatch();
}
function renderWatch() {
  const list = store.get('watch', []);
  const host = $('#watch-list');
  if (!list.length) { host.innerHTML = '<div class="card"><p class="sec-empty">لا نطاقات مراقبة. أضف نطاقًا لتخزين بصمته.</p></div>'; return; }
  host.innerHTML = list.map((w, i) => `<section class="sec">
    <div class="sec-h"><h3>${esc(w.domain)}</h3><div class="row gap wrap">${w.changes && w.changes.length ? badge(w.changes.length + ' تغيير', 'warn') : w.checked ? badge('لا تغيير', 'ok') : badge('لم يُفحص بعد', 'neutral')}<button class="btn ghost sm no-print" data-watch-del="${i}" type="button">حذف</button></div></div>
    <div class="sec-b">
      ${w.changes && w.changes.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>العنصر</th><th>قبل</th><th>بعد</th></tr></thead><tbody>${w.changes.map((c) => `<tr><td>${esc(c.label)}</td><td class="mono" style="word-break:break-all">${esc(c.from)}</td><td class="mono" style="word-break:break-all">${esc(c.to)}</td></tr>`).join('')}</tbody></table></div>` : `<p class="sec-empty">${w.checked ? 'لا تغييرات منذ آخر فحص.' : 'البصمة محفوظة. اضغط «افحص التغييرات» للمقارنة.'}</p>`}
      <p class="tiny mt-s">آخر فحص: ${esc(w.checked ? fmtDateTime(w.checked) : 'لم يُفحص')} · A ${w.fp.a.length} · MX ${w.fp.mx.length} · NS ${w.fp.ns.length} · شهادات ${w.fp.certCount == null ? '—' : w.fp.certCount}</p>
    </div></section>`).join('');
  $$('[data-watch-del]', host).forEach((b) => b.addEventListener('click', () => {
    const l = store.get('watch', []); l.splice(Number(b.dataset.watchDel), 1); store.set('watch', l); renderWatch();
  }));
}

/* ================================================================== EXIF */
function parseExif(buf) {
  const out = { hasExif: false, tags: {}, gps: null };
  try {
    const v = new DataView(buf);
    if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return out;
    let off = 2;
    while (off < v.byteLength - 4) {
      if (v.getUint8(off) !== 0xFF) { off++; continue; }
      const marker = v.getUint8(off + 1);
      if (marker === 0xD8 || marker === 0xD9) { off += 2; continue; }
      const size = v.getUint16(off + 2);
      if (marker === 0xE1 && size > 8) {
        const start = off + 4;
        if (v.getUint32(start) === 0x45786966) { readTiff(v, start + 6, out); return out; }
      }
      off += 2 + size;
    }
  } catch (e) {}
  return out;
}
function readTiff(v, base, out) {
  const order = v.getUint16(base);
  const le = order === 0x4949;
  if (!le && order !== 0x4D4D) return;
  const u16 = (o) => v.getUint16(o, le), u32 = (o) => v.getUint32(o, le);
  const ifd0 = base + u32(base + 4);
  const NAMES = { 0x010F: 'make', 0x0110: 'model', 0x0131: 'software', 0x0132: 'dateTime', 0x9003: 'dateOriginal', 0x829A: 'exposure', 0x829D: 'fnumber', 0x8827: 'iso', 0x920A: 'focal', 0x0112: 'orientation', 0xA002: 'width', 0xA003: 'height', 0x9286: 'userComment' };
  const GPSNAMES = { 0x0001: 'latRef', 0x0002: 'lat', 0x0003: 'lonRef', 0x0004: 'lon', 0x0005: 'altRef', 0x0006: 'alt' };
  function readEntry(entryOff) {
    const tag = u16(entryOff), type = u16(entryOff + 2), count = u32(entryOff + 4);
    const valOff = entryOff + 8;
    const sizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
    const total = (sizes[type] || 1) * count;
    const at = total > 4 ? base + u32(valOff) : valOff;
    try {
      if (type === 2) { let s = ''; for (let i = 0; i < count; i++) { const c = v.getUint8(at + i); if (!c) break; s += String.fromCharCode(c); } return s.trim(); }
      if (type === 3) return u16(at);
      if (type === 4) return u32(at);
      if (type === 5 && count >= 1) { const n = u32(at), d = u32(at + 4); return d ? n / d : 0; }
      if (type === 10 && count >= 1) { const n = u32(at) * (le ? 1 : 1), d = u32(at + 4); return d ? n / d : 0; }
    } catch (e) {}
    return null;
  }
  function walk(ifdOff, names, target) {
    try {
      const n = u16(ifdOff);
      for (let i = 0; i < n; i++) {
        const e = ifdOff + 2 + i * 12;
        const tag = u16(e);
        if (tag === 0x8769) { walk(base + u32(e + 8), NAMES, out.tags); continue; }
        if (tag === 0x8825) { out.gpsRaw = out.gpsRaw || {}; walk(base + u32(e + 8), GPSNAMES, out.gpsRaw); continue; }
        const key = names[tag];
        if (key) { const val = readEntry(e); if (val != null && val !== '') target[key] = val; }
      }
    } catch (e) {}
  }
  walk(ifd0, NAMES, out.tags);
  out.hasExif = Object.keys(out.tags).length > 0;
  if (out.gpsRaw) {
    const g = out.gpsRaw;
    const dms = (arr) => Array.isArray(arr) ? arr[0] + arr[1] / 60 + arr[2] / 3600 : null;
    const lat = dms(g.lat), lon = dms(g.lon);
    if (lat != null && lon != null) {
      out.gps = { lat: g.latRef === 'S' ? -lat : lat, lon: g.lonRef === 'W' ? -lon : lon };
    }
    delete out.gpsRaw;
  }
  return out;
}

/* ======================================================= IMAGE HEURISTICS */
function imageSignals(img) {
  const W = 480;
  const scale = Math.min(1, W / Math.max(img.width, img.height));
  const w = Math.max(32, Math.round(img.width * scale)), h = Math.max(32, Math.round(img.height * scale));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) lum[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

  // 1) blockiness: gradient energy on 8px boundaries vs elsewhere
  let edgeE = 0, edgeN = 0, innerE = 0, innerN = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 1; x < w; x++) {
      const g = Math.abs(lum[y * w + x] - lum[y * w + x - 1]);
      if (x % 8 === 0) { edgeE += g; edgeN++; } else { innerE += g; innerN++; }
    }
  }
  const blockRatio = innerN && edgeN ? (edgeE / edgeN) / (innerE / innerN) : 1;

  // 2) lighting consistency: per-block dominant gradient angle dispersion
  const bx = 3, by = 3, angles = [], mags = [];
  for (let b = 0; b < bx * by; b++) {
    const x0 = Math.floor((b % bx) * w / bx), y0 = Math.floor(Math.floor(b / bx) * h / by);
    const x1 = Math.floor((b % bx + 1) * w / bx), y1 = Math.floor((Math.floor(b / bx) + 1) * h / by);
    let gx = 0, gy = 0, n = 0;
    for (let y = Math.max(1, y0); y < Math.min(h - 1, y1); y += 2) {
      for (let x = Math.max(1, x0); x < Math.min(w - 1, x1); x += 2) {
        const i = y * w + x;
        const dx = lum[i + 1] - lum[i - 1];
        const dy = lum[i + w] - lum[i - w];
        gx += dx; gy += dy; n++;
      }
    }
    if (n > 8) { angles.push(Math.atan2(gy, gx)); mags.push(Math.hypot(gx, gy) / n); }
  }
  let lightDispersion = 0;
  if (angles.length > 2) {
    const meanMag = mags.reduce((a, b) => a + b, 0) / mags.length || 1;
    const weights = mags.map((m) => Math.min(3, m / meanMag));
    let sx = 0, sy = 0, sw = 0;
    angles.forEach((a, i) => { sx += Math.cos(2 * a) * weights[i]; sy += Math.sin(2 * a) * weights[i]; sw += weights[i]; });
    const R = sw ? Math.hypot(sx, sy) / sw : 1;
    lightDispersion = Math.max(0, Math.min(1, 1 - R));
  }

  // 3) noise consistency per block (high-pass residual in flat areas)
  const noises = [];
  for (let b = 0; b < bx * by; b++) {
    const x0 = Math.floor((b % bx) * w / bx), y0 = Math.floor(Math.floor(b / bx) * h / by);
    const x1 = Math.floor((b % bx + 1) * w / bx), y1 = Math.floor((Math.floor(b / bx) + 1) * h / by);
    let sum = 0, sum2 = 0, n = 0;
    for (let y = y0 + 1; y < y1 - 1; y++) {
      for (let x = x0 + 1; x < x1 - 1; x++) {
        const i = y * w + x;
        const hp = lum[i] - (lum[i - 1] + lum[i + 1] + lum[i - w] + lum[i + w]) / 4;
        sum += hp; sum2 += hp * hp; n++;
      }
    }
    if (n > 20) noises.push(Math.sqrt(Math.max(0, sum2 / n - (sum / n) ** 2)));
  }
  let noiseCov = 0;
  if (noises.length > 2) {
    const m = noises.reduce((a, b) => a + b, 0) / noises.length;
    const sd = Math.sqrt(noises.reduce((a, b) => a + (b - m) ** 2, 0) / noises.length);
    noiseCov = m ? Math.min(2, sd / m) : 0;
  }

  // 4) edge sharpness consistency (Laplacian variance per block)
  const laps = [];
  for (let b = 0; b < bx * by; b++) {
    const x0 = Math.floor((b % bx) * w / bx), y0 = Math.floor(Math.floor(b / bx) * h / by);
    const x1 = Math.floor((b % bx + 1) * w / bx), y1 = Math.floor((Math.floor(b / bx) + 1) * h / by);
    let s = 0, s2 = 0, n = 0;
    for (let y = y0 + 1; y < y1 - 1; y++) {
      for (let x = x0 + 1; x < x1 - 1; x++) {
        const i = y * w + x;
        const lap = 4 * lum[i] - lum[i - 1] - lum[i + 1] - lum[i - w] - lum[i + w];
        s += Math.abs(lap); s2 += lap * lap; n++;
      }
    }
    if (n > 20) laps.push(Math.sqrt(s2 / n));
  }
  let sharpCov = 0;
  if (laps.length > 2) {
    const m = laps.reduce((a, b) => a + b, 0) / laps.length;
    const sd = Math.sqrt(laps.reduce((a, b) => a + (b - m) ** 2, 0) / laps.length);
    sharpCov = m ? Math.min(2, sd / m) : 0;
  }
  return { w, h, blockRatio, lightDispersion, noiseCov, sharpCov, dataURL: cv.toDataURL('image/jpeg', 0.7) };
}

function mediaVerdict(signals, exif) {
  const s = [];
  const add = (w, label, detail, tone) => s.push({ w, label, detail, tone: tone || 'warn' });
  if (!exif.hasExif) add(20, 'لا بيانات EXIF', 'الصورة بلا بيانات وصفية. هذا طبيعي بعد النشر على المنصات، وشائع أيضًا في الصور المولّدة.', 'warn');
  else {
    if (exif.tags.software) add(10, 'بيانات برنامج تحرير', `الوسم يقول: ${exif.tags.software}. التحرير ليس تزييفًا بالضرورة.`, 'warn');
    if (exif.gps) add(0, 'إحداثيات GPS موجودة', `الصورة تحتوي موقعًا: ${exif.gps.lat.toFixed(4)}, ${exif.gps.lon.toFixed(4)}. لا تنشرها كما هي.`, 'bad');
    if (exif.tags.dateOriginal || exif.tags.dateTime) add(0, 'تاريخ التصوير موجود', String(exif.tags.dateOriginal || exif.tags.dateTime), 'ok');
    if (exif.tags.make || exif.tags.model) add(0, 'كاميرا مسجلة', [exif.tags.make, exif.tags.model].filter(Boolean).join(' '), 'ok');
  }
  if (signals.blockRatio > 1.28) add(14, 'أثر إعادة ضغط قوي', `الطاقة على حدود الكتل 8×8 أعلى بـ ${signals.blockRatio.toFixed(2)} مرة من داخلها. إعادة الضغط تحدث عند النشر، وقد تخفي تعديلًا سابقًا.`, 'warn');
  if (signals.lightDispersion > 0.55) add(20, 'إضاءة غير متسقة بين المناطق', `تباين اتجاه الإضاءة ${(signals.lightDispersion * 100).toFixed(0)}%. في الصور الحقيقية يكون الاتجاه أقرب للاتساق.`, 'bad');
  if (signals.noiseCov > 0.85) add(16, 'تفاوت ضجيج بين المناطق', `معامل التفاوت ${signals.noiseCov.toFixed(2)}. الضجيج غير المتجانس قد يعني تركيبًا أو معالجة موضعية.`, 'warn');
  if (signals.sharpCov > 0.9) add(12, 'تفاوت حِدّة الحواف', `معامل التفاوت ${signals.sharpCov.toFixed(2)}. الحواف في صورة واحدة يجب أن تتشابه في الحدّة.`, 'warn');
  const score = Math.min(100, s.reduce((n, x) => n + x.w, 0));
  s.sort((a, b) => b.w - a.w);
  return { score, signals: s };
}

let MEDIA_TARGET = '#media-result';
function renderMedia(res, file) {
  logCase({ type: 'media', target: file.name, score: res.score, extra: { signals: res.signals.map((x) => x.label) } });
  const box = $(MEDIA_TARGET);
  box.innerHTML = '';
  const cls = riskClass(res.score);
  const label = res.score < 25 ? 'إشارات منخفضة' : res.score < 55 ? 'إشارات متوسطة' : 'إشارات مرتفعة';
  const el = htmlToEl(`<div class="card">
    <div class="score-head">
      ${ringHTML(res.score, cls, 'احتمال تعديل')}
      <div class="score-copy">
        <h2>${esc(label)}</h2>
        <p class="verdict ${cls}">${res.score}/100 إشارات تحتاج مراجعة</p>
        <p class="hint">${esc(file.name)} · ${(file.size / 1024).toFixed(0)} كيلوبايت · ${res.width}×${res.height}</p>
      </div>
    </div>
    <div class="preview mt"><img src="${res.preview}" alt="معاينة الملف المفحوص"></div>
    <div class="disclaimer mt"><b>تنبيه:</b> هذه الأداة لا تثبت أن الصورة مزيّفة أو أصلية. تعرض مؤشرات إحصائية احتمالية تحتاج مراجعة بشرية ومصدرًا موثوقًا. النتيجة ليست حكمًا.</div>
  </div>`);
  box.appendChild(el);
  box.appendChild(htmlToEl(secBlock('الإشارات', res.signals.length ? res.signals.map((s) => `<div class="sig"><div class="sig-h"><b>${esc(s.label)}</b>${s.w ? badge('+' + s.w, s.tone === 'bad' ? 'bad' : 'warn') : badge('معلومة', 'neutral')}</div><p>${esc(s.detail)}</p></div>`).join('') : '<p class="sec-empty">لا إشارات قوية في التحليل الإحصائي.</p>')));
  box.appendChild(htmlToEl(secBlock('البيانات الوصفية (EXIF)', res.exif.hasExif ? kv([
    ['الكاميرا', esc([res.exif.tags.make, res.exif.tags.model].filter(Boolean).join(' ') || '—')],
    ['البرنامج', esc(res.exif.tags.software || '—')],
    ['تاريخ التصوير', esc(res.exif.tags.dateOriginal || res.exif.tags.dateTime || '—')],
    ['الأبعاد المسجلة', esc([res.exif.tags.width, res.exif.tags.height].filter(Boolean).join('×') || '—')],
    ['الاتجاه', esc(res.exif.tags.orientation || '—')],
    ['GPS', res.exif.gps ? `${esc(res.exif.gps.lat.toFixed(5))}, ${esc(res.exif.gps.lon.toFixed(5))} · ${link('https://www.openstreetmap.org/?mlat=' + res.exif.gps.lat + '&mlon=' + res.exif.gps.lon + '#map=15/' + res.exif.gps.lat + '/' + res.exif.gps.lon, 'افتح الخريطة')}` : 'لا يوجد']
  ]) : '<p class="sec-empty">لا توجد بيانات EXIF قابلة للقراءة. هذا يحدث مع PNG، ومع الصور بعد النشر على معظم المنصات، ومع الصور المولّدة.</p>')));
  box.appendChild(htmlToEl(secBlock('فحص عكسي للصورة', `<div class="row gap wrap">
      ${link('https://lens.google.com/uploadbyurl?url=', 'Google Lens (ارفع الصورة يدويًا)')}
      ${link('https://yandex.com/images/search', 'Yandex Images')}
      ${link('https://tineye.com/', 'TinEye')}
      ${link('https://www.bing.com/visualsearch', 'Bing Visual Search')}
    </div><p class="hint mt-s">الفحص العكسي هو الطريقة العملية لكشف صورة قديمة أو معاد استخدامها؛ الأداة لا ترفع صورتك لأي جهة.</p>`)));
  box.appendChild(htmlToEl(secBlock('أول ظهور للمحتوى', `<p class="hint">ابحث عن أقدم نسخة منشورة قبل الحكم على الصورة:</p>
    <div class="row gap wrap">
      ${link('https://web.archive.org/', 'Wayback Machine')}
      ${link('https://news.google.com/newspapers', 'Google News Archive')}
      ${link('https://www.bing.com/images/search?q=' + enc('"' + (file && file.name || '') + '"'), 'Bing')}
    </div><p class="hint mt-s">رتّب النتائج زمنيًا؛ أول ظهور يحدد إن كانت الصورة قديمة أُعيد استخدامها.</p>`)));
  box.appendChild(actionsBar(`درع — فحص وسائط: ${file.name} · درجة الإشارات ${res.score}/100 (${label}). أهم إشارة: ${res.signals[0] ? res.signals[0].label : 'لا شيء'}. الأداة لا تجزم بالتزييف.`));
}

async function runMedia() {
  const f = $('#media-file').files[0];
  if (!f) { toast('اختر صورة أو فيديو أولًا'); return; }
  const box = $('#media-result');
  box.innerHTML = '<div class="card"><span class="loading">جارٍ التحليل محليًا...</span></div>';
  if (f.type.startsWith('video/')) {
    await analyzeVideo(f);
    return;
  }
  try {
    const buf = await f.arrayBuffer();
    const exif = parseExif(buf);
    const url = URL.createObjectURL(f);
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const sig = imageSignals(img);
    URL.revokeObjectURL(url);
    const v = mediaVerdict(sig, exif);
    renderMedia({ ...v, exif, preview: sig.dataURL, width: img.naturalWidth, height: img.naturalHeight }, f);
  } catch (e) {
    box.innerHTML = '<div class="card"><p class="err">تعذّر قراءة الملف: ' + esc(e.message) + '</p></div>';
  }
}

async function analyzeVideo(f) {
  const box = $(MEDIA_TARGET);
  try {
    const url = URL.createObjectURL(f);
    const v = document.createElement('video');
    v.src = url; v.muted = true; v.playsInline = true;
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; });
    v.currentTime = Math.min(1, (v.duration || 2) / 2);
    await new Promise((res) => { v.onseeked = res; setTimeout(res, 1500); });
    const sig = imageSignals(v);
    URL.revokeObjectURL(url);
    const exif = { hasExif: false, tags: {} };
    const vres = mediaVerdict(sig, exif);
    renderMedia({ ...vres, exif, preview: sig.dataURL, width: v.videoWidth, height: v.videoHeight }, f);
    box.insertBefore(htmlToEl(secBlock('بيانات الفيديو', kv([
      ['المدة', (v.duration || 0).toFixed(1) + ' ثانية'],
      ['الأبعاد', `${v.videoWidth}×${v.videoHeight}`],
      ['الحجم', (f.size / 1048576).toFixed(1) + ' ميجابايت'],
      ['النوع', esc(f.type || '—')]
    ]))), box.children[1] || null);
  } catch (e) {
    box.innerHTML = '<div class="card"><p class="err">تعذّر قراءة الفيديو في المتصفح: ' + esc(e.message) + '</p></div>';
  }
}

/* ================================================================ FILES */
async function readZipEntries(buf) {
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let eocd = -1;
  const min = Math.max(0, buf.byteLength - 66000);
  for (let i = buf.byteLength - 22; i >= min; i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
  if (eocd < 0) throw new Error('ملف ZIP غير صالح');
  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(off, true) !== 0x02014b50) break;
    const method = dv.getUint16(off + 10, true);
    const compSize = dv.getUint32(off + 20, true);
    const nameLen = dv.getUint16(off + 28, true);
    const extraLen = dv.getUint16(off + 30, true);
    const cmtLen = dv.getUint16(off + 32, true);
    const localOff = dv.getUint32(off + 42, true);
    const name = new TextDecoder('utf-8').decode(u8.slice(off + 46, off + 46 + nameLen));
    entries.push({ name, method, compSize, localOff });
    off += 46 + nameLen + extraLen + cmtLen;
  }
  async function read(name) {
    const e = entries.find((x) => x.name === name);
    if (!e) return null;
    const lnLen = dv.getUint16(e.localOff + 26, true), leLen = dv.getUint16(e.localOff + 28, true);
    const start = e.localOff + 30 + lnLen + leLen;
    const raw = u8.slice(start, start + e.compSize);
    if (e.method === 0) return new TextDecoder('utf-8').decode(raw);
    if (typeof DecompressionStream === 'undefined') return null;
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([raw]).stream().pipeThrough(ds);
    const ab = await new Response(stream).arrayBuffer();
    return new TextDecoder('utf-8').decode(ab);
  }
  return { entries, read };
}

async function analyzeFile() {
  const f = $('#file-input').files[0];
  const box = $('#file-result');
  if (!f) { toast('اختر ملفًا أولًا'); return; }
  box.innerHTML = '<div class="card"><span class="loading">جارٍ القراءة محليًا...</span></div>';
  try {
    const buf = await f.arrayBuffer();
    const head = new Uint8Array(buf.slice(0, 8));
    const isPDF = String.fromCharCode(...head.slice(0, 4)) === '%PDF';
    const isZip = head[0] === 0x50 && head[1] === 0x4B;
    if (isPDF) return renderPDF(await pdfAnalysis(buf), f);
    if (isZip) return renderOffice(await officeAnalysis(buf), f);
    box.innerHTML = '<div class="card"><p class="err">نوع غير مدعوم. المدعوم: PDF وملفات Office (DOCX/XLSX/PPTX).</p></div>';
  } catch (e) {
    box.innerHTML = '<div class="card"><p class="err">تعذّر التحليل: ' + esc(e.message) + '</p></div>';
  }
}
function pdfAnalysis(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < Math.min(bytes.length, 6 * 1024 * 1024); i += CH) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CH, bytes.length)));
  }
  const count = (re) => (s.match(re) || []).length;
  const meta = (key) => {
    const m = s.match(new RegExp('/' + key + '\\s*\\(([^)]{0,200})\\)'));
    return m ? m[1].replace(/\\([()\\])/g, '$1').slice(0, 160) : '';
  };
  const version = (s.match(/^%PDF-(\d\.\d)/) || [])[1] || '';
  return {
    kind: 'pdf', version,
    js: count(/\/JavaScript|\/JS\b/g),
    openAction: count(/\/OpenAction/g),
    launch: count(/\/Launch/g),
    embedded: count(/\/EmbeddedFile/g),
    richMedia: count(/\/RichMedia/g),
    autoAction: count(/\/AA\b/g),
    encrypted: count(/\/Encrypt/g) > 0,
    signed: count(/\/Sig\b|\/ByteRange/g) > 0,
    uris: count(/\/URI\s*\(/g),
    pages: count(/\/Type\s*\/Page[^s]/g),
    producer: meta('Producer'), creator: meta('Creator'), creationDate: meta('CreationDate'), modDate: meta('ModDate'), title: meta('Title'),
    forms: count(/\/AcroForm/g)
  };
}
async function officeAnalysis(buf) {
  const zip = await readZipEntries(buf);
  const names = zip.entries.map((e) => e.name);
  const has = (frag) => names.some((n) => n.toLowerCase().includes(frag));
  const core = await zip.read('docProps/core.xml');
  const app = await zip.read('docProps/app.xml');
  const pick = (xml, tag) => { const m = xml && xml.match(new RegExp('<' + tag + '[^>]*>([^<]{0,200})</' + tag + '>')); return m ? m[1] : ''; };
  const kind = names.some((n) => n.startsWith('word/')) ? 'docx' : names.some((n) => n.startsWith('xl/')) ? 'xlsx' : names.some((n) => n.startsWith('ppt/')) ? 'pptx' : 'ooxml';
  const rels = await zip.read(kind === 'xl' ? '' : '');
  let externalLinks = 0;
  for (const n of names.filter((x) => x.endsWith('.rels'))) {
    const txt = await zip.read(n);
    if (txt) externalLinks += (txt.match(/TargetMode="External"/g) || []).length;
  }
  const macros = names.filter((n) => /vbaProject\.bin|vbaData\.xml/i.test(n));
  return {
    kind, files: names.length,
    macro: macros.length > 0, macroFiles: macros.slice(0, 5),
    externalLinks,
    oleObjects: names.filter((n) => /oleObject|embeddings\//i.test(n)).length,
    activeX: names.filter((n) => /activeX/i.test(n)).length,
    author: pick(core, 'dc:creator'), lastBy: pick(core, 'cp:lastModifiedBy'),
    created: pick(core, 'dcterms:created'), modified: pick(core, 'dcterms:modified'),
    application: pick(app, 'Application'), company: pick(app, 'Company'),
    hasRels: !!rels
  };
}
function fileSignals(r) {
  const s = [];
  const add = (w, label, detail) => s.push({ w, label, detail });
  if (r.kind === 'pdf') {
    if (r.js) add(30, 'JavaScript داخل PDF', `${r.js} موضعًا لـ /JavaScript أو /JS. الملفات العادية لا تحتاج تنفيذ كود.`);
    if (r.openAction) add(16, 'إجراء تلقائي عند الفتح', '/OpenAction ينفّذ شيئًا بمجرد فتح الملف.');
    if (r.launch) add(28, 'أمر تشغيل برنامج', '/Launch يستطيع تشغيل ملف أو برنامج خارجي.');
    if (r.embedded) add(20, 'ملفات مضمّنة', '/EmbeddedFile يعني وجود مرفقات داخل الـPDF.');
    if (r.richMedia) add(18, 'وسائط غنية', '/RichMedia قد تحتوي فيديو أو Flash مضمّنًا.');
    if (r.autoAction) add(14, 'إجراءات إضافية', '/AA إجراءات مرتبطة بالصفحة أو المستند.');
    if (r.encrypted) add(8, 'ملف مشفر', 'التشفير يمنع فحص المحتوى.');
    if (r.forms) add(6, 'نموذج قابل للتعبئة', '/AcroForm قد يُستخدم لجمع بياناتك.');
    if (r.uris > 10) add(8, 'روابط كثيرة', `${r.uris} لينك داخل الملف.`);
    if (r.signed) add(0, 'توقيع رقمي', 'يوجد /Sig أو ByteRange: تحقق من صحة التوقيع في برنامج موثوق.');
    if (!r.producer && !r.creator) add(4, 'بلا بيانات منتج', 'لا يُعرف البرنامج الذي أنشأ الملف.');
  } else {
    if (r.macro) add(35, 'ماكرو VBA', `الملف يحتوي ${r.macroFiles.join(', ')}. الماكرو أشهر ناقل للبرمجيات الخبيثة في Office.`);
    if (r.externalLinks) add(14, 'روابط خارجية', `${r.externalLinks} هدف خارجي في ملفات العلاقات، وقد يُستخدم لجلب محتوى.`);
    if (r.oleObjects) add(16, 'كائنات OLE مضمّنة', 'كائنات مضمّنة قد تحمل ملفات تنفيذية.');
    if (r.activeX) add(20, 'عناصر ActiveX', 'عناصر تحكم نشطة تزيد سطح الهجوم.');
  }
  s.sort((a, b) => b.w - a.w);
  return { score: Math.min(100, s.reduce((n, x) => n + x.w, 0)), signals: s };
}
function renderPDF(r, f) {
  const v = fileSignals(r);
  const box = $('#file-result');
  box.innerHTML = '';
  box.appendChild(htmlToEl(`<div class="card"><div class="score-head">${ringHTML(v.score, riskClass(v.score), 'خطورة')}
    <div class="score-copy"><h2>${esc(f.name)}</h2><p class="verdict ${riskClass(v.score)}">${v.score < 25 ? 'لا إشارات قوية' : v.score < 60 ? 'يحتاج مراجعة' : 'إشارات خطيرة'}</p>
    <p class="hint">PDF ${esc(r.version)} · ${(f.size / 1024).toFixed(0)} كيلوبايت · ${r.pages} صفحة تقريبًا</p></div></div></div>`));
  box.appendChild(htmlToEl(secBlock('ما وُجد داخل الملف', kv([
    ['JavaScript', r.js ? badge(r.js + ' موضع', 'bad') : badge('لا يوجد', 'ok')],
    ['OpenAction', r.openAction ? badge('موجود', 'warn') : badge('لا يوجد', 'ok')],
    ['Launch', r.launch ? badge('موجود', 'bad') : badge('لا يوجد', 'ok')],
    ['ملفات مضمّنة', r.embedded ? badge(String(r.embedded), 'bad') : badge('لا يوجد', 'ok')],
    ['RichMedia', r.richMedia ? badge('موجود', 'warn') : 'لا يوجد'],
    ['روابط URI', String(r.uris)],
    ['نموذج AcroForm', r.forms ? 'موجود' : 'لا يوجد'],
    ['تشفير', r.encrypted ? badge('مشفّر', 'warn') : 'غير مشفر'],
    ['توقيع رقمي', r.signed ? badge('موجود (تحقق منه)', 'neutral') : 'لا يوجد'],
    ['المنتج', esc(r.producer || '—')],
    ['برنامج الإنشاء', esc(r.creator || '—')],
    ['تاريخ الإنشاء', esc(r.creationDate || '—')],
    ['آخر تعديل', esc(r.modDate || '—')],
    ['العنوان', esc(r.title || '—')]
  ]))));
  box.appendChild(htmlToEl(secBlock('الإشارات', v.signals.length ? v.signals.map((s) => `<div class="sig"><div class="sig-h"><b>${esc(s.label)}</b>${s.w ? badge('+' + s.w, 'warn') : badge('معلومة', 'neutral')}</div><p>${esc(s.detail)}</p></div>`).join('') : '<p class="sec-empty">لا إشارات سلبية في البنية.</p>')));
  box.appendChild(actionsBar(`درع — فحص ملف PDF: ${f.name} · درجة ${v.score}/100. ${v.signals.map((s) => s.label).join('، ') || 'لا إشارات'}.`));
}
function renderOffice(r, f) {
  const v = fileSignals(r);
  const box = $('#file-result');
  box.innerHTML = '';
  box.appendChild(htmlToEl(`<div class="card"><div class="score-head">${ringHTML(v.score, riskClass(v.score), 'خطورة')}
    <div class="score-copy"><h2>${esc(f.name)}</h2><p class="verdict ${riskClass(v.score)}">${v.score < 25 ? 'لا إشارات قوية' : v.score < 60 ? 'يحتاج مراجعة' : 'إشارات خطيرة'}</p>
    <p class="hint">${esc(r.kind.toUpperCase())} · ${r.files} جزءًا داخليًا · ${(f.size / 1024).toFixed(0)} كيلوبايت</p></div></div></div>`));
  box.appendChild(htmlToEl(secBlock('البنية والبيانات الوصفية', kv([
    ['ماكرو', r.macro ? badge('موجود', 'bad') : badge('لا يوجد', 'ok')],
    ['ملفات الماكرو', r.macroFiles.length ? r.macroFiles.map(esc).join('<br>') : '—'],
    ['روابط خارجية', String(r.externalLinks)],
    ['كائنات OLE', String(r.oleObjects)],
    ['ActiveX', String(r.activeX)],
    ['المؤلف', esc(r.author || '—')],
    ['آخر تعديل بواسطة', esc(r.lastBy || '—')],
    ['تاريخ الإنشاء', esc(r.created || '—')],
    ['آخر تعديل', esc(r.modified || '—')],
    ['التطبيق', esc(r.application || '—')],
    ['الشركة', esc(r.company || '—')]
  ]))));
  box.appendChild(htmlToEl(secBlock('الإشارات', v.signals.length ? v.signals.map((s) => `<div class="sig"><div class="sig-h"><b>${esc(s.label)}</b>${s.w ? badge('+' + s.w, 'warn') : badge('معلومة', 'neutral')}</div><p>${esc(s.detail)}</p></div>`).join('') : '<p class="sec-empty">لا إشارات سلبية في البنية.</p>')));
  box.appendChild(actionsBar(`درع — فحص ملف ${r.kind.toUpperCase()}: ${f.name} · درجة ${v.score}/100. ${v.signals.map((s) => s.label).join('، ') || 'لا إشارات'}.`));
}

/* ==================================================================== QR */
function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector('script[src="' + src + '"]')) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error('تعذّر تحميل مكتبة فك الرمز'));
    document.head.appendChild(s);
  });
}
async function runQR() {
  const f = $('#qr-file').files[0];
  const box = $('#qr-result');
  if (!f) { toast('اختر صورة الرمز أولًا'); return; }
  box.innerHTML = '<div class="card"><span class="loading">جارٍ فك الرمز محليًا...</span></div>';
  try {
    const url = URL.createObjectURL(f);
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const cv = document.createElement('canvas');
    const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
    cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    const data = ctx.getImageData(0, 0, cv.width, cv.height);
    URL.revokeObjectURL(url);
    if (typeof window.jsQR !== 'function') await loadScript('qr.js');
    const code = window.jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' });
    box.innerHTML = '';
    if (!code || !code.data) {
      box.appendChild(htmlToEl('<div class="card"><p class="err">لم نجد رمز QR واضحًا في الصورة. جرّب صورة أوضح أو لقطة شاشة مباشرة للرمز.</p></div>'));
      return;
    }
    const txt = code.data;
    box.appendChild(htmlToEl(secBlock('محتوى الرمز', `<p class="mono ltr" style="word-break:break-all;font-size:14px">${esc(txt)}</p>
      <div class="row gap wrap mt"><button class="btn ghost sm" type="button" id="qr-copy">انسخ المحتوى</button></div>`)));
    $('#qr-copy').addEventListener('click', () => copyText(txt));
    const looksURL = /^(https?:\/\/|www\.)/i.test(txt) || /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(txt);
    if (looksURL) {
      const info = analyzeURLString(txt);
      const flags = [];
      if (info.shortener) flags.push('رابط مختصر يخفي الوجهة');
      if (info.typo) flags.push(`يشبه ${info.typo.brand} وليس هو`);
      if (info.ipHost) flags.push('عنوان IP مباشر');
      if (!info.https) flags.push('بلا HTTPS');
      if (info.pathFlag) flags.push('مسار يطلب بيانات');
      if (info.susTld) flags.push('امتداد شائع في الحملات');
      box.appendChild(htmlToEl(secBlock('تحليل اللينك داخل الرمز', kv([
        ['المضيف', `<span class="mono ltr">${esc(info.host)}</span>`],
        ['النطاق الأساسي', `<span class="mono ltr">${esc(info.registrable)}</span>`],
        ['البروتوكول', info.https ? badge('HTTPS', 'ok') : badge('بلا HTTPS', 'bad')],
        ['المسار', `<span class="mono ltr">${esc(info.path || '/')}</span>`],
        ['إشارات', flags.length ? flags.map((x) => badge(x, 'warn')).join(' ') : badge('لا إشارات بنيوية', 'ok')]
      ]) + `<p class="hint mt-s">لا تفتح اللينك من الرمز مباشرة قبل قراءته. ${link(info.raw, 'فتح يدوي في تاب جديد')}</p>`)));
      box.appendChild(actionsBar(`درع — رمز QR: ${info.host}${flags.length ? ' · ' + flags.join('، ') : ' · لا إشارات'}.`));
    } else {
      box.appendChild(htmlToEl(secBlock('ملاحظة', '<p class="sec-empty">المحتوى ليس لينكًا. قد يكون نصًا أو بيانات WiFi أو جهة اتصال. راجعه قبل استخدامه.</p>')));
    }
  } catch (e) {
    box.innerHTML = '<div class="card"><p class="err">' + esc(e.message) + '</p></div>';
  }
}

/* ================================================================= AWARE */
const AWARE_TONE = {
  kids: { ar: 'قاعدة بسيطة تحميك: أي لينك يطلب منك كلمة سر أو يخوفك، اسأل ماما أو بابا قبل ما تضغط.', en: 'One simple rule: if a link asks for your password or scares you, ask a parent before you tap it.' },
  teens: { ar: 'أنت أسرع من أي محتال في التعامل مع التطبيقات، بس المحتال بيلعب على الوقت والضغط. خد ثانية قبل ما تضغط.', en: 'You are faster than any scammer with apps, but scams run on pressure and speed. Take one second before you tap.' },
  staff: { ar: 'الرسالة الواحدة اللي بتفتح الباب مش بتبان خطيرة؛ بتبان عادية. التحقق دقيقة، والتسريب شهور.', en: 'The message that opens the door never looks dangerous; it looks ordinary. Checking takes a minute, a breach takes months.' },
  elders: { ar: 'مفيش جهة رسمية بتطلب كلمة السر أو بيانات البطاقة في رسالة أو تليفون. لو حد طلب، اقفل واتصل بالرقم الرسمي.', en: 'No official organisation asks for your password or card details by message or phone. If someone does, hang up and call the official number.' }
};
const AWARE_THREAT = {
  phish: {
    title: { ar: 'رسالة تصيّد', en: 'A phishing message' },
    core: {
      ar: 'الرسائل المزيفة بتقلّد شكل جهة تعرفها: بنك، شركة شحن، زميل، أو منصة شغل. علاماتها: مرسل غريب، استعجال، لينك بيطلب دخول، أو مرفق مش متوقع.',
      en: 'Fake messages imitate someone you trust: a bank, a courier, a colleague or a work platform. The signs: an odd sender, urgency, a link that asks you to sign in, or an unexpected attachment.'
    },
    steps: {
      ar: ['لا تضغط اللينك؛ افتح الموقع بنفسك من المفضلة أو التطبيق الرسمي.', 'اتحقق من المرسل بقناة تانية تعرفها (اتصال أو رسالة على رقم مسجل).', 'بلّغ عن الرسالة واحتفظ بيها كدليل قبل الحذف.'],
      en: ['Do not tap the link; open the site yourself from your bookmarks or the official app.', 'Verify the sender through a channel you already know, such as a saved number.', 'Report the message and keep it as evidence before deleting it.']
    }
  },
  pass: {
    title: { ar: 'كلمات المرور والحسابات', en: 'Passwords and accounts' },
    core: {
      ar: 'كلمة المرور المكررة معناها إن تسريب موقع صغير بيسرّب كل حساباتك. والتحقق بخطوتين هو اللي بيمنع الدخول حتى لو الكلمة اتسرقت.',
      en: 'A reused password means one small breach leaks every account you own. Two-step verification is what stops a login even after the password leaks.'
    },
    steps: {
      ar: ['كلمة مختلفة لكل حساب مهم، وابدأ بالبريد والبنك.', 'فعّل التحقق بخطوتين، ويفضل تطبيق أو مفتاح أمان مش رسالة SMS.', 'غيّر الكلمة فورًا لو دخلت في موقع مشبوه، وأنهِ الجلسات المفتوحة.'],
      en: ['Use a different password for every important account, starting with email and banking.', 'Turn on two-step verification, preferably an app or security key rather than SMS.', 'Change the password immediately if you entered it on a suspicious site, and end open sessions.']
    }
  },
  social: {
    title: { ar: 'هندسة اجتماعية', en: 'Social engineering' },
    core: {
      ar: 'المحتال مش بيكسر النظام؛ بيكلم حد جوّه ويقنعه. طلب عاجل من "مدير" أو "زميل" على واتساب أو تليفون ممكن يكون انتحال.',
      en: 'Scammers rarely break the system; they talk to someone inside it. An urgent request from a "manager" or "colleague" on chat or phone can be impersonation.'
    },
    steps: {
      ar: ['أي طلب تحويل مبلغ أو مشاركة ملف: تحقق برقم تعرفه مسبقًا، مش بالرقم اللي في الرسالة.', 'لا تشارك أكواد التحقق أو صور الهوية أو لقطات الشاشة.', 'لو حسّيت بضغط أو سرعة، ده سبب تتوقف مش سبب تتحرك.'],
      en: ['Any request to transfer money or share a file: verify on a number you already have, not the one in the message.', 'Never share verification codes, ID photos or screenshots.', 'Feeling rushed is a reason to stop, not a reason to move faster.']
    }
  },
  money: {
    title: { ar: 'احتيال مالي', en: 'Financial fraud' },
    core: {
      ar: 'الاحتيال المالي بيبدأ بوعد: جائزة، استرداد، شغل بسيط بأرباح كبيرة، أو استثمار مضمون. المضمون في الاستثمار مش موجود.',
      en: 'Financial scams start with a promise: a prize, a refund, easy work with big returns, or a guaranteed investment. Nothing in investing is guaranteed.'
    },
    steps: {
      ar: ['لا تدفع "رسوم استلام" لأي جائزة أو شحنة.', 'تحقق من أي جهة استثمار من سجل الهيئة الرقابية الرسمية.', 'لو دفعت بالفعل، اتصل بالبنك فورًا واطلب إيقاف الحركة.'],
      en: ['Never pay a "release fee" for a prize or a parcel.', 'Check any investment firm against the official regulator register.', 'If you already paid, call your bank immediately and ask to stop the transfer.']
    }
  },
  privacy: {
    title: { ar: 'الخصوصية والصور', en: 'Privacy and images' },
    core: {
      ar: 'الصورة بتحمل تفاصيل أكتر مما بتظهر: مكان، تاريخ، نوع الجهاز. ولما تنشرها، فقدت السيطرة على نسخها.',
      en: 'A photo carries more than it shows: location, date, device. Once you post it, you lose control of its copies.'
    },
    steps: {
      ar: ['أغلق تحديد الموقع في الكاميرا قبل التصوير، أو امسح بيانات الصورة قبل النشر.', 'لا تنشر صور وثائق أو شاشات فيها بريد أو رقم.', 'راجع إعدادات الخصوصية: مين يشوف المنشورات القديمة؟'],
      en: ['Turn off location tagging in the camera, or strip photo metadata before posting.', 'Never post documents or screenshots that show email addresses or phone numbers.', 'Review privacy settings: who can see your older posts?']
    }
  }
};
function runAware() {
  const aud = $('#aware-aud').value, th = $('#aware-threat').value;
  const tone = AWARE_TONE[aud], t = AWARE_THREAT[th];
  const ar = `${tone.ar}\n\n${t.core.ar}\n\nخطوات عملية:\n${t.steps.ar.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\nاحتفظ بالرسالة دي، وشاركها مع اللي يهمك.`;
  const en = `${tone.en}\n\n${t.core.en}\n\nPractical steps:\n${t.steps.en.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\nKeep this, and share it with someone who needs it.`;
  const box = $('#aware-result');
  box.innerHTML = '';
  box.appendChild(htmlToEl(`<div class="card">
    <h2>${esc(t.title.ar)} — ${esc(tone === AWARE_TONE.kids ? 'أطفال' : tone === AWARE_TONE.teens ? 'شباب' : tone === AWARE_TONE.staff ? 'موظفون' : 'كبار سن')}</h2>
    <p class="hint">رسالة قصيرة جاهزة للنشر. عدّلها كما تريد.</p>
    <div class="stack mt">
      <div><div class="row" style="justify-content:space-between"><label class="lbl">العربية</label><button class="btn ghost sm" type="button" data-copy-ar>انسخ</button></div>
        <textarea class="ta" id="aware-ar" rows="9">${esc(ar)}</textarea></div>
      <div><div class="row" style="justify-content:space-between"><label class="lbl">English</label><button class="btn ghost sm" type="button" data-copy-en>Copy</button></div>
        <textarea class="ta ltr" id="aware-en" rows="9" dir="ltr">${esc(en)}</textarea></div>
    </div>
  </div>`));
  box.querySelector('[data-copy-ar]').addEventListener('click', () => copyText($('#aware-ar').value));
  box.querySelector('[data-copy-en]').addEventListener('click', () => copyText($('#aware-en').value));
  box.appendChild(actionsBar(ar));
}

/* ================================================================== BULK */
async function lightDomain(domain) {
  const [rd, a, mx, ns, txt, dmarcTxt, crt] = await Promise.all([
    rdapDomain(domain), dnsQuery(domain, 'A'), dnsQuery(domain, 'MX'), dnsQuery(domain, 'NS'),
    dnsQuery(domain, 'TXT'), dnsQuery('_dmarc.' + domain, 'TXT'), crtSh(domain)
  ]);
  const spf = parseSPF(txt.ok ? txt.answers : []);
  const dmarc = parseDMARC(dmarcTxt.ok ? dmarcTxt.answers : []);
  const d = {
    target: domain, rdap: rd, dns: { a: a.ok ? a.answers : [], mx: mx.ok ? mx.answers : [], ns: ns.ok ? ns.answers : [], txt: txt.ok ? txt.answers : [] },
    spf, dmarc, crt, dnssec: null, wayback: null, takeover: []
  };
  d.score = scoreDomain(d);
  return d;
}
async function quickScan(item) {
  const t = detectTarget(item);
  const res = { target: item, type: t.type, score: null, note: '', signals: [] };
  try {
    if (t.type === 'domain') {
      const d = await lightDomain(t.value);
      res.score = d.score.score; res.signals = d.score.signals; res.type = 'domain';
      res.note = [d.rdap && d.rdap.ok && d.rdap.created ? 'عمر ' + daysBetween(d.rdap.created, nowISO()) + ' يوم' : 'عمر غير معروف',
        d.spf.found ? 'SPF' : 'لا SPF', d.dmarc.found ? 'DMARC ' + (d.dmarc.p || '') : 'لا DMARC',
        d.crt && d.crt.ok ? d.crt.count + ' شهادة' : ''].filter(Boolean).join(' · ');
    } else if (t.type === 'url') {
      const i = analyzeURLString(t.value);
      const s = [];
      if (i.typo) s.push({ w: 26, label: 'تشابه مع ' + i.typo.brand });
      if (i.shortener) s.push({ w: 16, label: 'رابط مختصر' });
      if (i.ipHost) s.push({ w: 18, label: 'عنوان IP' });
      if (i.punycode) s.push({ w: 20, label: 'Punycode' });
      if (!i.https) s.push({ w: 12, label: 'بلا HTTPS' });
      if (i.pathFlag) s.push({ w: 10, label: 'مسار بطلب بيانات' });
      if (i.susTld) s.push({ w: 8, label: 'امتداد مشبوه' });
      if (i.brandInSub) s.push({ w: 24, label: 'علامة داخل نطاق فرعي' });
      res.score = Math.min(100, s.reduce((n, x) => n + x.w, 0));
      res.signals = s; res.type = 'url';
      res.note = (i.registrable || '') + (i.shortener ? ' · مختصر' : '');
    } else if (t.type === 'ip') {
      const w = await ipWho(t.value);
      const org = w.ok ? String((w.data.connection && (w.data.connection.isp || w.data.connection.org)) || '') : '';
      const s = [];
      if (/vpn|proxy|hosting|cloud|digitalocean|linode|ovh|hetzner|contabo|vultr/i.test(org)) s.push({ w: 14, label: 'استضافة أو VPN' });
      if (!w.ok) s.push({ w: 10, label: 'بيانات غير متاحة' });
      res.score = Math.min(100, s.reduce((n, x) => n + x.w, 0));
      res.signals = s; res.type = 'ip';
      res.note = w.ok ? [w.data.country, org].filter(Boolean).join(' · ') : 'بيانات غير متاحة';
    } else if (t.type === 'email') {
      const e = await scanEmail(t.value);
      res.score = e.score.score; res.signals = e.score.signals; res.type = 'email';
      res.note = [e.domain, e.free ? 'مزود مجاني' : '', e.disposable ? 'مؤقت' : '', e.mx.length ? 'MX' : 'لا MX'].filter(Boolean).join(' · ');
    } else {
      res.note = 'نوع غير معروف'; res.score = null;
    }
  } catch (e) { res.note = 'تعذّر الفحص'; }
  return res;
}
async function runBulk() {
  const raw = $('#bulk-input').value;
  const items = Array.from(new Set(raw.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean))).slice(0, 25);
  const box = $('#bulk-result');
  if (!items.length) { toast('الصق قائمة أولًا'); return; }
  box.innerHTML = `<div class="card"><span class="loading">جارٍ فحص ${items.length} عنصرًا... قد يأخذ نصف دقيقة</span></div>`;
  const results = [];
  for (let i = 0; i < items.length; i += 5) {
    const chunk = items.slice(i, i + 5);
    const part = await Promise.all(chunk.map(quickScan));
    results.push(...part);
    box.querySelector('.loading').textContent = `جارٍ الفحص... ${results.length}/${items.length}`;
  }
  const high = results.filter((r) => r.score != null && r.score >= 60).length;
  const mid = results.filter((r) => r.score != null && r.score >= 25 && r.score < 60).length;
  const low = results.filter((r) => r.score != null && r.score < 25).length;
  box.innerHTML = '';
  box.appendChild(htmlToEl(`<div class="card"><h2>ملخص القائمة</h2>
    <p class="hint">${results.length} عنصرًا · ${high} بدرجة مرتفعة · ${mid} متوسطة · ${low} منخفضة</p>
    <div class="meter bad" style="margin-top:8px"><i style="width:${Math.round((high / results.length) * 100)}%"></i></div></div>`));
  const rows = results.map((r) => `<tr>
      <td class="mono" style="word-break:break-all">${esc(r.target)}</td>
      <td>${esc(r.type)}</td>
      <td class="num">${r.score == null ? '—' : r.score}</td>
      <td>${r.score == null ? badge('غير معروف', 'neutral') : badge(r.score < 25 ? 'منخفض' : r.score < 60 ? 'مشبوه' : 'خطير', r.score < 25 ? 'ok' : r.score < 60 ? 'warn' : 'bad')}</td>
      <td>${esc((r.signals || []).map((s) => s.label).join(' · ') || '—')}</td>
      <td class="hint">${esc(r.note || '')}</td>
    </tr>`).join('');
  box.appendChild(htmlToEl(secBlock('النتائج', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>المؤشر</th><th>النوع</th><th>الدرجة</th><th>التصنيف</th><th>الإشارات</th><th>ملاحظة</th></tr></thead><tbody>${rows}</tbody></table></div>`)));
  const dl = htmlToEl(`<div class="row gap wrap no-print"><button class="btn ghost sm" type="button">صدّر CSV</button><button class="btn ghost sm" type="button">صدّر JSON</button></div>`);
  dl.children[0].addEventListener('click', () => {
    const csv = 'المؤشر,النوع,الدرجة,التصنيف,الإشارات,ملاحظة\n' + results.map((r) => [r.target, r.type, r.score == null ? '' : r.score, r.score == null ? '' : r.score < 25 ? 'منخفض' : r.score < 60 ? 'مشبوه' : 'خطير', (r.signals || []).map((s) => s.label).join(' | '), r.note || ''].map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n');
    download('dar3-bulk.csv', '\ufeff' + csv, 'text/csv;charset=utf-8');
  });
  dl.children[1].addEventListener('click', () => download('dar3-bulk.json', JSON.stringify(results, null, 2)));
  box.appendChild(dl);
  box.appendChild(actionsBar(`درع — فحص بالجملة: ${results.length} عنصرًا، ${high} مرتفع الخطورة و${mid} متوسط.`));
}

/* =============================================================== COMPARE */
async function runCompare() {
  const a = $('#cmp-a').value.trim().toLowerCase(), b = $('#cmp-b').value.trim().toLowerCase();
  const box = $('#cmp-result');
  if (!a || !b) { toast('اكتب النطاقين'); return; }
  box.innerHTML = '<div class="card"><span class="loading">جارٍ جلب بيانات النطاقين...</span></div>';
  const [da, db] = await Promise.all([lightDomain(a), lightDomain(b)]);
  const row = (label, va, vb) => `<tr><td>${esc(label)}</td><td>${va}</td><td>${vb}</td></tr>`;
  const age = (d) => (d.rdap && d.rdap.ok && d.rdap.created ? daysBetween(d.rdap.created, nowISO()) + ' يوم' : '—');
  const dnsSec = (d) => (d.dnssec === true ? 'مفعّل' : d.dnssec === false ? 'غير مفعّل' : '—');
  box.innerHTML = '';
  box.appendChild(htmlToEl(secBlock('فروق النطاقين', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>العنصر</th><th>${esc(a)}</th><th>${esc(b)}</th></tr></thead><tbody>
    ${row('درجة الخطورة', badge(String(da.score.score), riskClass(da.score.score)), badge(String(db.score.score), riskClass(db.score.score)))}
    ${row('تاريخ الإنشاء', da.rdap && da.rdap.ok ? fmtDate(da.rdap.created) : '—', db.rdap && db.rdap.ok ? fmtDate(db.rdap.created) : '—')}
    ${row('العمر', age(da), age(db))}
    ${row('المسجل', esc((da.rdap && da.rdap.registrar) || '—'), esc((db.rdap && db.rdap.registrar) || '—'))}
    ${row('سجلات A', String(da.dns.a.length), String(db.dns.a.length))}
    ${row('سجلات MX', String(da.dns.mx.length), String(db.dns.mx.length))}
    ${row('خوادم NS', String(da.dns.ns.length), String(db.dns.ns.length))}
    ${row('DNSSEC', dnsSec(da), dnsSec(db))}
    ${row('SPF', da.spf.found ? badge('موجود', 'ok') : badge('لا', 'bad'), db.spf.found ? badge('موجود', 'ok') : badge('لا', 'bad'))}
    ${row('DMARC', da.dmarc.found ? badge(da.dmarc.p || 'موجود', da.dmarc.enforcing ? 'ok' : 'warn') : badge('لا', 'bad'), db.dmarc.found ? badge(db.dmarc.p || 'موجود', db.dmarc.enforcing ? 'ok' : 'warn') : badge('لا', 'bad'))}
    ${row('شهادات مسجلة', da.crt && da.crt.ok ? String(da.crt.count) : '—', db.crt && db.crt.ok ? String(db.crt.count) : '—')}
  </tbody></table></div>`)));
  box.appendChild(actionsBar(`درع — مقارنة ${a} (${da.score.score}) مع ${b} (${db.score.score}).`));
}

/* ================================================================= IOCs */
async function runIOCs() {
  const raw = $('#ioc-input').value;
  const items = Array.from(new Set(raw.split(/[\n,;\s]+/).map((s) => s.trim()).filter(Boolean))).slice(0, 40);
  const box = $('#ioc-result');
  if (!items.length) { toast('الصق مؤشرات أولًا'); return; }
  box.innerHTML = `<div class="card"><span class="loading">جارٍ تصنيف ${items.length} مؤشرًا...</span></div>`;
  const out = [];
  for (const it of items) {
    const t = detectTarget(it);
    let verdict = 'نظيف', score = 0, note = '';
    if (/^[a-f0-9]{32}$/i.test(it) || /^[a-f0-9]{40}$/i.test(it) || /^[a-f0-9]{64}$/i.test(it)) {
      const kind = it.length === 32 ? 'MD5' : it.length === 40 ? 'SHA-1' : 'SHA-256';
      out.push({ value: it, type: 'hash', kind, verdict: 'غير معروف', score: null, note: 'بصمة hash: التصنيف يحتاج استعلامًا خارجيًا (VirusTotal).' });
      continue;
    }
    if (t.type === 'ip') {
      const w = await ipWho(t.value);
      const org = w.ok ? String((w.data.connection && (w.data.connection.isp || w.data.connection.org)) || '') : '';
      if (/vpn|proxy|hosting|cloud|digitalocean|linode|ovh|hetzner|contabo|vultr/i.test(org)) { score = 45; verdict = 'مشبوه'; note = 'استضافة أو VPN: ' + org; }
      else if (!w.ok) { score = 30; verdict = 'مشبوه'; note = 'بيانات غير متاحة'; }
      else { note = [w.data.country, org].filter(Boolean).join(' · '); }
      out.push({ value: it, type: 'ip', verdict, score, note });
    } else if (t.type === 'domain') {
      const d = await lightDomain(t.value);
      score = d.score.score; verdict = score >= 60 ? 'خطير' : score >= 25 ? 'مشبوه' : 'نظيف';
      note = d.score.signals.slice(0, 2).map((s) => s.label).join(' · ') || 'لا إشارات';
      out.push({ value: it, type: 'domain', verdict, score, note });
    } else if (t.type === 'url') {
      const i = analyzeURLString(t.value);
      const s = [];
      if (i.typo) s.push('تشابه ' + i.typo.brand);
      if (i.shortener) s.push('اختصار');
      if (i.ipHost) s.push('IP');
      if (i.punycode) s.push('Punycode');
      if (!i.https) s.push('بلا HTTPS');
      score = Math.min(100, s.length * 20); verdict = score >= 60 ? 'خطير' : score >= 25 ? 'مشبوه' : 'نظيف';
      out.push({ value: it, type: 'url', verdict, score, note: s.join(' · ') || 'لا إشارات بنيوية' });
    } else {
      out.push({ value: it, type: 'unknown', verdict: 'غير معروف', score: null, note: 'لم نتعرف على النوع' });
    }
  }
  box.innerHTML = '';
  const rows = out.map((r) => `<tr><td class="mono" style="word-break:break-all">${esc(r.value)}</td><td>${esc(r.type)}${r.kind ? ' · ' + esc(r.kind) : ''}</td><td>${badge(r.verdict, r.verdict === 'خطير' ? 'bad' : r.verdict === 'مشبوه' ? 'warn' : r.verdict === 'نظيف' ? 'ok' : 'neutral')}</td><td class="num">${r.score == null ? '—' : r.score}</td><td class="hint">${esc(r.note)}</td></tr>`).join('');
  box.appendChild(htmlToEl(secBlock('التصنيف', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>المؤشر</th><th>النوع</th><th>التصنيف</th><th>الدرجة</th><th>ملاحظة</th></tr></thead><tbody>${rows}</tbody></table></div>`)));
  const stix = {
    type: 'bundle', spec_version: '2.1', id: 'bundle--' + (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
    objects: out.map((r, i) => ({
      type: 'indicator', spec_version: '2.1', id: 'indicator--' + (crypto.randomUUID ? crypto.randomUUID() : i),
      created: nowISO(), modified: nowISO(),
      name: r.value, indicator_types: [r.verdict === 'خطير' ? 'malicious-activity' : r.verdict === 'مشبوه' ? 'anomalous-activity' : 'benign'],
      pattern: r.type === 'ip' ? `[ipv4-addr:value = '${r.value}']` : r.type === 'domain' ? `[domain-name:value = '${r.value}']` : r.type === 'url' ? `[url:value = '${r.value}']` : r.kind === 'SHA-256' ? `[file:hashes.'SHA-256' = '${r.value}']` : `[artifact:payload_bin = '${r.value}']`,
      pattern_type: 'stix', valid_from: nowISO(),
      x_dar3: { verdict: r.verdict, score: r.score, note: r.note, source: 'Dar3' }
    }))
  };
  const dl = htmlToEl(`<div class="row gap wrap no-print"><button class="btn ghost sm" type="button">صدّر STIX-like JSON</button><button class="btn ghost sm" type="button">صدّر CSV</button></div>`);
  dl.children[0].addEventListener('click', () => download('dar3-iocs.json', JSON.stringify(stix, null, 2)));
  dl.children[1].addEventListener('click', () => {
    const csv = 'المؤشر,النوع,التصنيف,الدرجة,ملاحظة\n' + out.map((r) => [r.value, r.type, r.verdict, r.score == null ? '' : r.score, r.note].map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n');
    download('dar3-iocs.csv', '\ufeff' + csv, 'text/csv;charset=utf-8');
  });
  box.appendChild(dl);
  box.appendChild(actionsBar(`درع — ${out.length} مؤشرًا: ${out.filter((r) => r.verdict === 'خطير').length} خطير، ${out.filter((r) => r.verdict === 'مشبوه').length} مشبوه.`));
}

/* =============================================================== VERIFY */
const DORKS = [
  { t: 'ملفات PDF مكشوفة', q: 'site:{d} filetype:pdf', e: 'يكشف مستندات مفهرسة قد تحتوي بيانات داخلية.' },
  { t: 'جداول بيانات', q: 'site:{d} (filetype:xls OR filetype:xlsx OR filetype:csv)', e: 'جداول فيها أسماء أو أرقام أو أسعار قد تكون حساسة.' },
  { t: 'مستندات Word', q: 'site:{d} (filetype:doc OR filetype:docx)', e: 'تقارير وسير ذاتية ومسودات.' },
  { t: 'لوحات دخول', q: 'site:{d} (inurl:login OR inurl:admin OR inurl:signin)', e: 'نقاط دخول إدارية مكشوفة للفهرسة.' },
  { t: 'صفحات أخطاء تكشف مسارات', q: 'site:{d} ("Fatal error" OR "Warning:" OR "Stack trace")', e: 'أخطاء PHP أو مسارات مكشوفة تدل على إعداد ضعيف.' },
  { t: 'فهارس مفتوحة', q: 'site:{d} intitle:"index of"', e: 'مجلدات بلا حماية تعرض قائمة ملفاتها.' },
  { t: 'ملفات إعداد', q: 'site:{d} (filetype:env OR filetype:ini OR filetype:conf OR filetype:yml)', e: 'ملفات إعداد قد تحمل مفاتيح اتصال.' },
  { t: 'سجلات وأرشيفات', q: 'site:{d} (filetype:log OR filetype:bak OR filetype:old OR filetype:sql)', e: 'نسخ احتياطية أو سجلات متروكة.' },
  { t: 'كاميرات ولوحات تحكم', q: 'site:{d} (intitle:"webcam" OR intitle:"dashboard")', e: 'واجهات تحكم أو كاميرات مفهرسة.' },
  { t: 'صفحات تسريب بيانات', q: 'site:{d} ("password" OR "api_key" OR "secret")', e: 'نصوص قد تحتوي أسرارًا داخل صفحات منشورة.' },
  { t: 'ملفات robots وsitemap', q: 'site:{d} (inurl:robots.txt OR inurl:sitemap.xml)', e: 'مسار الإعدادات المعلنة لمحركات البحث.' },
  { t: 'نطاقات فرعية مفهرسة', q: 'site:*.{d} -www', e: 'نطاقات فرعية ظاهرة في الفهرس.' },
  { t: 'كود على GitHub', q: '"{d}" site:github.com', e: 'مستودعات تذكر النطاق، وقد تحمل مفاتيح.' },
  { t: 'ملفات مفتوحة على Pastebin', q: '"{d}" site:pastebin.com', e: 'نصوص مسربة أو محادثات منشورة.' },
  { t: 'ذكر النطاق في منتديات', q: '"{d}" -site:{d}', e: 'ما يُقال عن النطاق خارج موقعه.' }
];
function renderDorks() {
  const host = $('#dork-list');
  const d = ($('#dork-domain').value || 'example.com').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0] || 'example.com';
  host.innerHTML = DORKS.map((x, i) => {
    const q = x.q.replace(/\{d\}/g, d);
    return `<div class="dork"><div class="dork-b"><b>${esc(x.t)}</b><code>${esc(q)}</code><p>${esc(x.e)}</p></div>
      <div class="row gap"><button class="btn ghost sm no-print" type="button" data-dork-copy="${i}">انسخ</button>
      <a class="btn ghost sm no-print" href="https://www.google.com/search?q=${enc(q)}" target="_blank" rel="noopener noreferrer">افتح</a></div></div>`;
  }).join('');
  $$('[data-dork-copy]', host).forEach((b) => b.addEventListener('click', () => copyText(DORKS[Number(b.dataset.dorkCopy)].q.replace(/\{d\}/g, d))));
}
function runFootprint() {
  const v = $('#fp-in').value.trim();
  const box = $('#fp-result');
  if (!v) { toast('اكتب بريدك أو اسم المستخدم'); return; }
  const isEmail = v.includes('@');
  const links = [
    ['Google', 'https://www.google.com/search?q=' + enc('"' + v + '"')],
    ['Bing', 'https://www.bing.com/search?q=' + enc('"' + v + '"')],
    ['DuckDuckGo', 'https://duckduckgo.com/?q=' + enc('"' + v + '"')],
    ['نتائج Google عنك', 'https://myactivity.google.com/results-about-you'],
    ['إعدادات خصوصية Google', 'https://myaccount.google.com/data-and-privacy']
  ];
  if (isEmail) links.push(['فحص التسريب (HIBP)', 'https://haveibeenpwned.com/account/' + enc(v)]);
  links.push(['GitHub', 'https://github.com/search?q=' + enc(v) + '&type=users']);
  box.innerHTML = `<div class="row gap wrap">${links.map(([t, u]) => `<a class="btn ghost sm" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`).join('')}</div>
    <p class="hint mt-s">هذه روابط بحث فقط. الأداة لا تجمع نتائج ولا تحفظ ما تكتبه. راجع النتائج بنفسك واحذف ما لا تريد ظهوره.</p>`;
}

/* ================================================================== INIT */
async function runScan() {
  if (!ensureConsent()) return;
  const raw = $('#scan-input').value.trim();
  const box = $('#scan-result');
  if (!raw) { toast('اكتب شيئًا لفحصه'); return; }
  const t = detectTarget(raw);
  box.innerHTML = '<div class="card"><span class="loading">جارٍ الفحص... قد يأخذ ٢٠ ثانية لجلب السجلات والشهادات</span></div>';
  $('#scan-go').disabled = true;
  try {
    let res;
    if (t.type === 'domain') res = await scanDomain(t.value);
    else if (t.type === 'email') res = await scanEmail(t.value);
    else if (t.type === 'ip') res = await scanIP(t.value);
    else if (t.type === 'url') res = await scanURL(t.value);
    else if (t.type === 'headers') {
      const h = parseHeaders(raw);
      res = { kind: 'headers', target: 'ترويسات رسالة', ts: nowISO(), headers: h, score: scoreHeaders(h) };
    } else res = { kind: 'text', target: raw.slice(0, 80), ts: nowISO(), score: { score: 0, signals: [] } };
    renderScanResult(res);
    saveHistory({ type: 'scan', score: res.score.score, ts: res.ts, label: 'فحص ' + (VIEW_TITLES[t.type === 'headers' ? 'verify' : 'scan'] || t.type) });
  } catch (e) {
    box.innerHTML = '<div class="card"><p class="err">تعذّر إكمال الفحص: ' + esc(e.message) + '</p></div>';
  } finally { $('#scan-go').disabled = false; }
}
async function scanImageFile(file) {
  MEDIA_TARGET = '#scan-result';
  const box = $('#scan-result');
  box.innerHTML = '<div class="card"><span class="loading">جارٍ تحليل الصورة محليًا...</span></div>';
  try {
    const buf = await file.arrayBuffer();
    const exif = parseExif(buf);
    const url = URL.createObjectURL(file);
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const sig = imageSignals(img);
    URL.revokeObjectURL(url);
    const v = mediaVerdict(sig, exif);
    const res = { kind: 'media', target: file.name, ts: nowISO(), score: { score: v.score, signals: v.signals }, exif, preview: sig.dataURL, width: img.naturalWidth, height: img.naturalHeight };
    renderMedia(v, file);
    // executive summary on top
    box.insertBefore(htmlToEl(`<div class="card"><div class="score-head">${ringHTML(v.score, riskClass(v.score), 'احتمال تعديل')}
      <div class="score-copy"><h2>ملخص تنفيذي — صورة</h2><p class="verdict ${riskClass(v.score)}">${v.score < 25 ? 'إشارات منخفضة' : v.score < 55 ? 'إشارات متوسطة' : 'إشارات مرتفعة'}</p>
      <p class="hint">${esc(file.name)} · ${img.naturalWidth}×${img.naturalHeight} · ${(file.size / 1024).toFixed(0)} كيلوبايت</p>
      <p class="hint">التحليل إحصائي محلي. لا يجزم بأن الصورة مزيّفة أو أصلية.</p></div></div></div>`), box.firstChild);
    saveHistory({ type: 'media', score: v.score, ts: nowISO(), label: 'فحص صورة' });
  } catch (e) {
    box.innerHTML = '<div class="card"><p class="err">تعذّر قراءة الصورة: ' + esc(e.message) + '</p></div>';
  } finally { MEDIA_TARGET = '#media-result'; }
}

function initAI() {
  const key = store.get('openaiKey', '');
  $('#ai-key').value = key;
  $('#ai-state').textContent = key ? 'مفتاح محفوظ في هذا المتصفح فقط.' : 'لا يوجد مفتاح محفوظ.';
  $('#ai-use').checked = !!key && store.get('aiUse', false);
  $('#ai-save').addEventListener('click', () => {
    const v = $('#ai-key').value.trim();
    if (!v) { toast('اكتب المفتاح أولًا'); return; }
    store.set('openaiKey', v); store.set('aiUse', true); $('#ai-use').checked = true;
    $('#ai-state').textContent = 'تم الحفظ في هذا المتصفح فقط.';
    toast('حُفظ المفتاح محليًا');
  });
  $('#ai-del').addEventListener('click', () => {
    store.del('openaiKey'); $('#ai-key').value = ''; $('#ai-use').checked = false;
    $('#ai-state').textContent = 'حُذف المفتاح من المتصفح.'; toast('حُذف المفتاح');
  });
  $('#ai-use').addEventListener('change', (e) => store.set('aiUse', e.target.checked));
}

function initSession() {
  let s = store.get('session', '');
  if (!s) { s = 'DAR3-SESSION-' + Math.random().toString(36).slice(2, 6).toUpperCase(); store.set('session', s); }
  $('#sess-code').value = s;
  $('#sess-new').addEventListener('click', () => {
    const n = 'DAR3-SESSION-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    store.set('session', n); $('#sess-code').value = n; toast('جلسة جديدة: ' + n);
  });
  $('#sess-copy').addEventListener('click', () => copyText($('#sess-code').value));
}

function initEvents() {
  // scan
  $('#scan-go').addEventListener('click', runScan);
  $('#scan-clear').addEventListener('click', () => { $('#scan-input').value = ''; $('#scan-result').innerHTML = ''; });
  $('#scan-file').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) scanImageFile(f); });
  $('#cmp-go').addEventListener('click', runCompare);
  $('#scan-input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) runScan(); });

  // bulk
  $('#bulk-go').addEventListener('click', runBulk);
  $('#bulk-clear').addEventListener('click', () => { $('#bulk-input').value = ''; $('#bulk-result').innerHTML = ''; });

  // phish
  $('#phish-go').addEventListener('click', async () => {
    const txt = $('#phish-input').value.trim();
    if (!txt) { toast('الصق نص الرسالة أولًا'); return; }
    const res = analyzePhishing(txt);
    renderPhish(res);
    if ($('#ai-use').checked && store.get('openaiKey', '')) {
      const btn = $('#phish-result [data-ai-explain]');
      if (btn) phishLLM(res, btn);
    }
  });
  $('#phish-clear').addEventListener('click', () => { $('#phish-input').value = ''; $('#phish-result').innerHTML = ''; });
  $('#phish-sample').addEventListener('click', () => {
    $('#phish-input').value = 'من: خدمة العملاء <support@paypa1-secure.com>\nالموضوع: تحذير أخير — سيتم إغلاق حسابك خلال 24 ساعة\n\nعزيزي العميل،\nلاحظنا نشاطًا غير معتاد على حسابك. لتجنب تجميد الحساب، أكّد بياناتك الآن عبر الرابط:\nhttp://paypa1-secure.com/login/verify\nستحتاج إدخال رقم البطاقة لتأكيد الهوية، ورمز التحقق الذي سيصلك.\nولو تحتاج مساعدة عاجلة راسلنا على واتساب.\n\nإدارة الحماية';
    toast('نُسخ نموذج للتجربة');
  });

  // url
  $('#url-go').addEventListener('click', async () => {
    const v = $('#url-input').value.trim();
    const box = $('#url-result');
    if (!v) { toast('اكتب لينكًا أولًا'); return; }
    box.innerHTML = '<div class="card"><span class="loading">جارٍ تحليل اللينك...</span></div>';
    const res = await scanURL(v);
    box.innerHTML = '';
    const cls = riskClass(res.score.score);
    box.appendChild(htmlToEl(`<div class="card"><div class="score-head">${ringHTML(res.score.score, cls, 'خطورة')}
      <div class="score-copy"><h2>نتيجة تحليل اللينك</h2><p class="verdict ${cls}">${res.score.score < 25 ? 'آمن بنيويًا' : res.score.score < 60 ? 'مشبوه' : 'خطير'}</p>
      <p class="hint">${res.score.signals.length} إشارة. التحليل يعتمد على بنية اللينك والنطاق.</p></div></div></div>`));
    renderURLSections(box, res);
    box.appendChild(actionsBar(`درع — تحليل لينك: ${res.target} · الدرجة ${res.score.score}. ${res.score.signals.map((s) => s.label).join('، ') || 'لا إشارات'}.`));
    saveHistory({ type: 'url', score: res.score.score, ts: res.ts, label: 'تحليل لينك' });
  });
  $('#url-clear').addEventListener('click', () => { $('#url-input').value = ''; $('#url-result').innerHTML = ''; });

  // files
  $('#file-go').addEventListener('click', analyzeFile);
  $('#file-clear').addEventListener('click', () => { $('#file-input').value = ''; $('#file-result').innerHTML = ''; });

  // media
  $('#media-go').addEventListener('click', runMedia);
  $('#media-clear').addEventListener('click', () => { $('#media-file').value = ''; $('#media-result').innerHTML = ''; });

  // qr
  $('#qr-go').addEventListener('click', runQR);
  $('#qr-clear').addEventListener('click', () => { $('#qr-file').value = ''; $('#qr-result').innerHTML = ''; });

  // hygiene
  $('#hygiene-go').addEventListener('click', () => { const r = computeHygiene(); if (r) renderHygiene(r); });
  $('#hygiene-reset').addEventListener('click', () => {
    store.del('hygieneAnswers');
    $$('#hygiene-form input[type=radio]').forEach((i) => { i.checked = false; });
    $$('#hygiene-form .opt').forEach((o) => o.classList.remove('sel'));
    $('#hygiene-result').innerHTML = '';
    toast('أُعيد التعيين');
  });

  // password
  const pwLen = $('#pw-len');
  pwLen.addEventListener('input', () => { $('#pw-len-val').textContent = pwLen.value; });
  $('#pw-gen').addEventListener('click', () => {
    const opts = { upper: $('#pw-upper').checked, lower: $('#pw-lower').checked, digit: $('#pw-digit').checked, sym: $('#pw-sym').checked, amb: $('#pw-amb').checked };
    const pw = generatePassword(Number(pwLen.value), opts);
    $('#pw-out').textContent = pw;
    const sets = (opts.upper ? 26 : 0) + (opts.lower ? 26 : 0) + (opts.digit ? 10 : 0) + (opts.sym ? 25 : 0);
    $('#pw-entropy').textContent = `مساحة الاحتمالات: ${sets} رمزًا · العشوائية التقديرية ${Math.round(pw.length * Math.log2(Math.max(2, sets)))} بت. كلمة بهذا الطول تكفي لحساب مهم.`;
  });
  $('#pw-copy').addEventListener('click', () => { const v = $('#pw-out').textContent; if (v && v !== '—') copyText(v); });
  $('#pw-show').addEventListener('click', () => { const i = $('#pw-check'); i.type = i.type === 'password' ? 'text' : 'password'; $('#pw-show').textContent = i.type === 'password' ? 'أظهر' : 'أخفِ'; });
  $('#pw-check-go').addEventListener('click', () => {
    const v = $('#pw-check').value;
    const box = $('#pw-check-result');
    if (!v) { toast('اكتب كلمة مرور'); return; }
    const s = pwStrength(v);
    const cls = s.score >= 70 ? 'ok' : s.score >= 40 ? 'warn' : 'bad';
    box.innerHTML = `<div class="row" style="justify-content:space-between"><b style="font-size:14px">${s.score >= 70 ? 'قوية' : s.score >= 40 ? 'متوسطة' : 'ضعيفة'}</b><span class="mono tiny">${s.bits} بت تقديرية</span></div>
      <div class="pw-strength">${[0, 1, 2, 3].map((i) => `<i class="${i < Math.ceil(s.score / 25) ? 'on-' + cls : ''}"></i>`).join('')}</div>
      ${s.issues.length ? `<p class="hint" style="color:var(--red)">${s.issues.map(esc).join(' · ')}</p>` : ''}
      ${s.good.length ? `<p class="hint" style="color:var(--green)">${s.good.map(esc).join(' · ')}</p>` : ''}
      <p class="hint">الطول ${s.len} · أنواع الأحرف ${s.classes}/4. التقدير مبني على الطول والتنوع والأنماط الشائعة، وليس على قاعدة تسريبات كاملة.</p>`;
  });
  $('#pw-pwned').addEventListener('click', async () => {
    const v = $('#pw-check').value;
    const box = $('#pw-check-result');
    if (!v) { toast('اكتب كلمة مرور'); return; }
    box.innerHTML = '<p class="loading">جارٍ فحص التسريب...</p>';
    const r = await pwnedCount(v);
    if (!r.ok) { box.innerHTML = `<p class="err">تعذّر الفحص (${esc(r.error)}). جرّب لاحقًا أو افحص يدويًا على haveibeenpwned.com.</p>`; return; }
    box.innerHTML = r.count > 0
      ? `<p class="err" style="font-weight:700">ظهرت ${r.count.toLocaleString('en-US')} مرة في تسريبات معروفة.</p><p class="hint">لا تستخدمها. غيّرها في كل حساب تستخدمها فيه، وفعّل التحقق بخطوتين.</p>`
      : `<p class="ok-t" style="font-weight:700">لم تظهر في التسريبات المعروفة.</p><p class="hint">هذا لا يعني أنها قوية: القاعدة تحتوي التسريبات الشائعة فقط. افحص القوة أيضًا.</p>`;
    box.insertAdjacentHTML('beforeend', `<p class="tiny mt-s">أُرسل أول 5 حروف من بصمة SHA-1 فقط إلى api.pwnedpasswords.com. الكلمة نفسها لم تخرج من متصفحك.</p>`);
  });

  // report
  $('#rep-print').addEventListener('click', () => { buildReport(); setTimeout(() => window.print(), 120); });
  $('#rep-copy').addEventListener('click', () => {
    const r = buildReport();
    if (r.overall == null) { toast('لا توجد نتائج محفوظة'); return; }
    copyText(`درع — تقرير ${r.date}\nمؤشر النظافة الرقمية: ${r.y == null ? '—' : r.y}/100\nفاحص التصيّد: ${r.p == null ? '—' : r.p}/100\nالدرجة العامة: ${r.overall}/100\n${r.code ? 'رمز النتيجة: ' + r.code : ''}`);
  });
  $('#rep-json').addEventListener('click', () => {
    const r = buildReport();
    download('dar3-report.json', JSON.stringify({ report: r, history: store.get('history', []), hygieneAnswers: store.get('hygieneAnswers', {}) }, null, 2));
  });
  $('#rep-refresh').addEventListener('click', () => { buildReport(); toast('حُدّث التقرير'); });
  $('#data-export').addEventListener('click', () => {
    download('dar3-data.json', JSON.stringify({ v: 1, history: store.get('history', []), hygieneAnswers: store.get('hygieneAnswers', {}), watch: store.get('watch', []), session: store.get('session', '') }, null, 2));
  });
  $('#data-import').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (Array.isArray(j.history)) store.set('history', j.history.slice(0, 10));
      if (j.hygieneAnswers) store.set('hygieneAnswers', j.hygieneAnswers);
      if (Array.isArray(j.watch)) store.set('watch', j.watch);
      if (j.session) store.set('session', j.session);
      renderHygieneForm(); buildReport(); renderWatch(); initSession();
      toast('تم الاستيراد');
    } catch (err) { toast('ملف غير صالح'); }
  });
  $('#data-clear').addEventListener('click', () => {
    if (!confirm('حذف كل البيانات المحلية؟ لا يمكن الرجوع.')) return;
    ['history', 'hygieneAnswers', 'watch', 'openaiKey', 'aiUse', 'session', 'lastReport'].forEach((k) => store.del(k));
    renderHygieneForm(); buildReport(); renderWatch(); initAI(); initSession();
    toast('حُذفت البيانات المحلية');
  });

  // coach
  $('#coach-go').addEventListener('click', runCoach);
  $('#coach-clear').addEventListener('click', () => { $('#coach-in').value = ''; $('#coach-result').innerHTML = ''; });
  $('#coach-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    $('#coach-in').value = await f.text();
    runCoach();
  });

  // watch
  $('#watch-add').addEventListener('click', addWatch);
  $('#watch-run').addEventListener('click', runWatch);

  // verify tools
  $('#hdr-go').addEventListener('click', () => {
    const raw = $('#hdr-in').value;
    const box = $('#hdr-result');
    if (!raw.trim()) { toast('الصق الترويسات أولًا'); return; }
    const h = parseHeaders(raw);
    const res = { kind: 'headers', target: 'ترويسات', ts: nowISO(), headers: h, score: scoreHeaders(h) };
    box.innerHTML = '';
    box.appendChild(htmlToEl(`<div class="card"><div class="score-head">${ringHTML(res.score.score, riskClass(res.score.score), 'خطورة')}
      <div class="score-copy"><h2>نتيجة تحليل الترويسات</h2><p class="verdict ${riskClass(res.score.score)}">${res.score.score < 25 ? 'متسقة' : res.score.score < 60 ? 'تحتاج تحققًا' : 'مؤشرات انتحال'}</p>
      <p class="hint">${res.score.signals.length} إشارة · ${h.count} خادمًا في المسار</p></div></div></div>`));
    const wrap = document.createElement('div');
    wrap.className = 'stack';
    renderHeaderSections(wrap, res);
    box.appendChild(wrap);
    box.appendChild(actionsBar(plainSummary(res)));
  });
  $('#hdr-clear').addEventListener('click', () => { $('#hdr-in').value = ''; $('#hdr-result').innerHTML = ''; });
  $('#fp-go').addEventListener('click', runFootprint);
  $('#hibp-go').addEventListener('click', () => {
    const v = $('#hibp-in').value.trim();
    if (!v) { toast('اكتب البريد'); return; }
    $('#hibp-result').innerHTML = `<p class="hint">${link('https://haveibeenpwned.com/account/' + enc(v), 'افتح فحص HIBP لهذا البريد')}</p>
      <p class="hint">لو ظهر في تسريب: غيّر كلمة المرور فورًا، فعّل التحقق بخطوتين، وأنهِ الجلسات النشطة، وراقب محاولات الدخول.</p>`;
  });
  $('#hibp-api').addEventListener('click', async () => {
    const v = $('#hibp-in').value.trim();
    if (!v) { toast('اكتب البريد'); return; }
    const key = prompt('مفتاح HIBP API (يُستخدم مرة واحدة ولا يُخزَّن):');
    if (!key) return;
    $('#hibp-result').innerHTML = '<p class="loading">جارٍ الفحص...</p>';
    try {
      const r = await fetch('https://haveibeenpwned.com/api/v3/breachedaccount/' + enc(v) + '?truncateResponse=false', { headers: { 'hibp-api-key': key } });
      if (r.status === 404) { $('#hibp-result').innerHTML = '<p class="ok-t" style="font-weight:700">لم يظهر هذا البريد في أي تسريب معروف.</p>'; return; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      $('#hibp-result').innerHTML = `<p class="err" style="font-weight:700">ظهر في ${j.length} تسريب.</p>` + j.slice(0, 8).map((b) => `<div class="sig"><div class="sig-h"><b>${esc(b.Title)}</b><span class="tiny">${esc(String(b.BreachDate || '').slice(0, 10))}</span></div><p>${esc((b.DataClasses || []).join(' · '))}</p></div>`).join('') + '<p class="hint mt-s">غيّر كلمة المرور في كل حساب يستخدم هذا البريد، وفعّل التحقق بخطوتين.</p>';
    } catch (e) {
      $('#hibp-result').innerHTML = `<p class="err">تعذّر الفحص من المتصفح (${esc(e.message)}). استخدم اللينك المباشر أعلاه.</p>`;
    }
  });
  $('#dork-domain').addEventListener('input', renderDorks);

  // aware
  $('#aware-go').addEventListener('click', runAware);
  $('#aware-rand').addEventListener('click', () => {
    const auds = ['kids', 'teens', 'staff', 'elders'], ths = ['phish', 'pass', 'social', 'money', 'privacy'];
    $('#aware-aud').value = auds[Math.floor(Math.random() * auds.length)];
    $('#aware-threat').value = ths[Math.floor(Math.random() * ths.length)];
    runAware();
  });

  // iocs
  $('#ioc-go').addEventListener('click', runIOCs);
  $('#ioc-clear').addEventListener('click', () => { $('#ioc-input').value = ''; $('#ioc-result').innerHTML = ''; });
}

/* --------------------------------------------------------------- boot */
function boot() {
  buildTabs();
  applyTheme(store.get('theme', 'light'));
  renderHygieneForm();
  initAI();
  initSession();
  initEvents();
  renderDorks();
  ON_SHOW.report = buildReport;
  ON_SHOW.watch = renderWatch;
  ON_SHOW.hygiene = () => { if (!$('#hygiene-result').innerHTML) renderHygieneForm(); };
  renderRoute();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

/* ========================================================= AI-SITE AUDIT */
let SITE_TARGET = '#site-result';
VIEWS.push('site');
VIEW_TITLES.site = 'فحص المواقع';

const SECRET_PATTERNS = [
  { name: 'OpenAI key', re: /sk-(?:proj-)?[A-Za-z0-9_-]{20,}/g, fix: 'احذف المفتاح من الواجهة، ضعه في متغير بيئة على السيرفر، وأعد توليد المفتاح من لوحة OpenAI.' },
  { name: 'Anthropic key', re: /sk-ant-[A-Za-z0-9_-]{20,}/g, fix: 'أعد توليد المفتاح من Anthropic وضعه على السيرفر فقط.' },
  { name: 'Google API key', re: /AIza[0-9A-Za-z_-]{35}/g, fix: 'قيّد المفتاح بالنطاقات وواجهات محددة من Google Cloud، أو انقله للسيرفر.' },
  { name: 'Google OAuth secret', re: /GOCSPX-[A-Za-z0-9_-]{20,}/g, fix: 'أعد توليد السر من Google Cloud Console ولا تضعه في الواجهة أبدًا.' },
  { name: 'GitHub token', re: /gh[pousr]_[A-Za-z0-9]{30,}/g, fix: 'ألغِ التوكن من GitHub فورًا، واقصر الصلاحيات، واستخدم سيرفرًا وسيطًا.' },
  { name: 'Stripe live key', re: /sk_live_[0-9a-zA-Z]{20,}/g, fix: 'مفتاح Stripe السري لا يظهر في الواجهة إطلاقًا. أعد توليده فورًا وحدّث السيرفر.' },
  { name: 'Stripe test key', re: /sk_test_[0-9a-zA-Z]{20,}/g, fix: 'حتى مفتاح الاختبار لا يُترك في الواجهة؛ انقله للسيرفر.' },
  { name: 'AWS access key', re: /AKIA[0-9A-Z]{16}/g, fix: 'ألغِ المفتاح من IAM فورًا، واستخدم أدوارًا مؤقتة بدل مفاتيح ثابتة.' },
  { name: 'Supabase service key', re: /service_role[^\n]{0,80}?eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, fix: 'مفتاح service_role يتجاوز RLS بالكامل. أعد توليده واجعله على السيرفر فقط.' },
  { name: 'Firebase apiKey', re: /apiKey\s*[:=]\s*["']AIza[0-9A-Za-z_-]{35}["']/g, fix: 'مفتاح Firebase في الواجهة طبيعي، لكن قيّد الـAPI في Google Cloud وفعّل قواعد وصول صارمة.' },
  { name: 'Twilio key', re: /SK[0-9a-fA-F]{32}/g, fix: 'أعد توليد المفتاح، واجعل إرسال الرسائل من السيرفر.' },
  { name: 'SendGrid key', re: /SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}/g, fix: 'ألغِ المفتاح من SendGrid، وأرسل البريد من السيرفر فقط.' },
  { name: 'Hugging Face token', re: /hf_[A-Za-z0-9]{30,}/g, fix: 'أعد توليد التوكن وحدّ صلاحياته.' },
  { name: 'Slack token', re: /xox[baprs]-[0-9A-Za-z-]{10,}/g, fix: 'ألغِ التوكن من Slack فورًا؛ صلاحياته قد تكون واسعة.' },
  { name: 'Private key', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, fix: 'مفتاح خاص في الواجهة يعني اختراقًا مؤكدًا. أعد توليد المفتاح وأبطل القديم.' },
  { name: 'كلمة مرور ثابتة', re: /(?:password|passwd|secret|api[_-]?key|token)\s*[:=]\s*["'][^"'\s]{8,}["']/gi, fix: 'لا تضع أسرارًا في كود الواجهة. انقلها إلى متغيرات بيئة على السيرفر.' }
];
const SENSITIVE_PATHS = [
  { p: '/.env', label: 'ملف متغيرات البيئة', test: (t) => /^[A-Z0-9_]{2,}\s*=/m.test(t), fix: 'انقل .env خارج مجلد الويب أو احجبه في السيرفر، وأعد توليد كل مفتاح ظهر فيه.' },
  { p: '/.env.local', label: 'ملف متغيرات محلي', test: (t) => /^[A-Z0-9_]{2,}\s*=/m.test(t), fix: 'احجب الملف في إعدادات السيرفر (deny) ولا ترفعه مع النشر.' },
  { p: '/.git/config', label: 'مجلد Git مكشوف', test: (t) => /\[core\]/.test(t), fix: 'احجب /.git بالكامل؛ من خلاله يمكن تنزيل الكود بالكامل وسجل التغييرات.' },
  { p: '/config.json', label: 'ملف إعدادات', test: (t) => { try { const j = JSON.parse(t); return typeof j === 'object'; } catch (e) { return false; } }, fix: 'لا تنشر إعدادات فيها مفاتيح. اجعل الإعداد الحساس على السيرفر.' },
  { p: '/package.json', label: 'وصف الحزم', test: (t) => /"dependencies"|"name"\s*:/.test(t), fix: 'ليس خطرًا بحد ذاته، لكنه يكشف التقنيات وإصداراتها. أزل ما لا تحتاجه.' },
  { p: '/backup.zip', label: 'نسخة احتياطية', test: (t) => /^PK/.test(t), fix: 'احذف النسخ الاحتياطية من مجلد الويب وخذها على تخزين منفصل.' },
  { p: '/db.sql', label: 'ملف قاعدة بيانات', test: (t) => /INSERT INTO|CREATE TABLE/i.test(t), fix: 'احذف الملف فورًا من الخادم وأعد توليد كلمات مرور القاعدة.' },
  { p: '/server.js', label: 'كود السيرفر', test: (t) => /require\(|import .* from |express\(/.test(t), fix: 'كود السيرفر لا يُنشر في مجلد الويب. انقله خارج المسار العام.' },
  { p: '/.DS_Store', label: 'ملف نظام', test: (t) => /Bud1/.test(t), fix: 'احجب ملفات النظام وأضفها إلى .gitignore.' }
];
const PROXY = (u) => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u);
async function grab(url, timeout) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout || 16000);
  try {
    const r = await fetch(PROXY(url), { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(t);
    const txt = await r.text();
    return { ok: r.status === 200, status: r.status, text: txt, size: txt.length };
  } catch (e) { clearTimeout(t); return { ok: false, status: 0, error: e.name === 'AbortError' ? 'انتهت المهلة' : 'تعذّر الوصول' }; }
}
function maskSecret(s) {
  const v = String(s).trim();
  if (v.length <= 12) return v.slice(0, 3) + '***';
  return v.slice(0, 6) + '…' + v.slice(-4) + ` (${v.length} حرفًا)`;
}
function scanSecrets(text, where) {
  const hits = [];
  SECRET_PATTERNS.forEach((p) => {
    const re = new RegExp(p.re.source, p.re.flags.includes('g') ? p.re.flags : p.re.flags + 'g');
    let m;
    while ((m = re.exec(text)) && hits.length < 60) {
      const val = m[0];
      if (/["']?(?:password|secret|token)["']?\s*[:=]\s*["'](?:changeme|example|your|xxx|test|placeholder|\*+)/i.test(val)) continue;
      hits.push({ name: p.name, value: maskSecret(val), fix: p.fix, where });
    }
  });
  return hits;
}
function commentsLeak(html) {
  const out = [];
  const re = /<!--([\s\S]{0,600}?)-->/g;
  let m;
  while ((m = re.exec(html))) {
    const c = m[1];
    if (/(todo|fixme|hack|password|passwd|secret|api[_-]?key|token|admin|backdoor|remove before|test account|dev only)/i.test(c)) {
      out.push(c.trim().slice(0, 160));
    }
  }
  return out.slice(0, 8);
}
async function auditSite() {
  if (!ensureConsent()) return;
  const raw = $('#site-input').value.trim().toLowerCase();
  const box = $('#site-result');
  if (!$('#site-consent').checked) { toast('أكّد أولًا أنك تملك الموقع أو لديك تصريح بفحصه'); return; }
  if (!raw) { toast('اكتب الدومين'); return; }
  const domain = raw.replace(/^https?:\/\//, '').split('/')[0];
  const base = 'https://' + domain;
  box.innerHTML = '<div class="card"><span class="loading">جارٍ سحب الصفحة والملفات العامة...</span></div>';
  $('#site-go').disabled = true;
  try {
    const page = await grab(base + '/');
    if (!page.ok || !page.text) {
      box.innerHTML = `<div class="card"><p class="err">تعذّر سحب الصفحة (${esc(page.error || 'HTTP ' + page.status)}). تأكد أن الموقع يعمل وأن الوسيط العام متاح، وحاول لاحقًا.</p></div>`;
      return;
    }
    const html = page.text;
    const findings = [];
    const add = (pri, title, why, fix, evidence) => findings.push({ pri, title, why, fix, evidence });

    // secrets in HTML
    const htmlSecrets = scanSecrets(html, 'HTML');
    // script files
    const srcs = Array.from(new Set((html.match(/<script[^>]+src=["']([^"']+)["']/gi) || []).map((s) => (s.match(/src=["']([^"']+)["']/) || [])[1]).filter(Boolean)));
    const sameOrigin = srcs.filter((s) => !/^https?:\/\//i.test(s) || s.includes(domain)).slice(0, 6);
    const jsFiles = [];
    for (const src of sameOrigin) {
      const url = src.startsWith('http') ? src : base + (src.startsWith('/') ? src : '/' + src);
      const r = await grab(url);
      if (r.ok) jsFiles.push({ url, size: r.size, text: r.text.slice(0, 400000) });
    }
    let jsSecrets = [];
    jsFiles.forEach((f) => { jsSecrets = jsSecrets.concat(scanSecrets(f.text, f.url.replace(base, ''))); });
    const allSecrets = htmlSecrets.concat(jsSecrets);
    const seen = new Set();
    const uniqSecrets = allSecrets.filter((s) => { const k = s.name + s.value; if (seen.has(k)) return false; seen.add(k); return true; });

    if (uniqSecrets.length) {
      const critical = uniqSecrets.filter((s) => /OpenAI|Anthropic|Stripe|AWS|GitHub|Private key|service_role|SendGrid|Twilio|Slack|OAuth|Hugging/.test(s.name));
      add(critical.length ? 1 : 2, `${uniqSecrets.length} مفتاح أو سر ظاهر في كود الواجهة`,
        critical.length ? 'مفاتيح حساسة يمكن استخدامها مباشرة من أي شخص يفتح الصفحة، وقد تكلّف مالًا أو تسرّب بيانات.' : 'أسرار في الواجهة تُقرأ من المتصفح، وأي زائر يستطيع نسخها.',
        critical[0] ? critical[0].fix : 'انقل الأسرار إلى متغيرات بيئة على السيرفر، وأعد توليد أي مفتاح ظهر.',
        uniqSecrets.slice(0, 8).map((s) => `${s.name} في ${s.where}: ${s.value}`).join('\n'));
    }

    // sensitive paths
    const pathResults = [];
    for (const sp of SENSITIVE_PATHS) {
      const r = await grab(base + sp.p, 14000);
      const exposed = r.ok && sp.test(r.text || '');
      pathResults.push({ path: sp.p, label: sp.label, status: r.status, exposed, fix: sp.fix, size: r.size || 0 });
      if (exposed) add(1, `مسار حساس مكشوف: ${sp.p}`, `${sp.label} متاح للقراءة من الإنترنت. أي زائر يستطيع تنزيله.`, sp.fix, `HTTP ${r.status} · ${(r.size / 1024).toFixed(1)} كيلوبايت`);
    }

    // source maps
    const maps = [];
    for (const f of jsFiles.slice(0, 5)) {
      const r = await grab(f.url + '.map', 12000);
      if (r.ok && /"version"\s*:\s*3/.test(r.text || '')) maps.push(f.url.replace(base, '') + '.map');
    }
    if (maps.length) add(2, `${maps.length} خريطة مصدر منشورة`, 'خرائط المصدر تعيد الكود المصدري كاملًا مع أسماء الملفات والتعليقات، وتكشف منطق العمل.', 'أوقف توليد source maps في نسخة الإنتاج (أو ارفعها بشكل خاص).', maps.join('\n'));

    // html comments
    const comments = commentsLeak(html);
    if (comments.length) add(3, `${comments.length} تعليق HTML يكشف معلومات`, 'التعليقات تكشف مسارات أو حسابات اختبار أو ملاحظات داخلية.', 'أزل التعليقات من نسخة الإنتاج عبر خطوة تصغير (minify).', comments.join('\n---\n'));

    // firebase / supabase
    const fb = { apiKey: (html.match(/apiKey\s*[:=]\s*["']([^"']+)["']/) || [])[1], projectId: (html.match(/projectId\s*[:=]\s*["']([^"']+)["']/) || [])[1], authDomain: (html.match(/authDomain\s*[:=]\s*["']([^"']+)["']/) || [])[1], databaseURL: (html.match(/databaseURL\s*[:=]\s*["']([^"']+)["']/) || [])[1] };
    const sbRef = (html.match(/https:\/\/([a-z0-9]{15,})\.supabase\.co/i) || [])[1];
    const sbKey = (html.match(/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/) || [])[0];
    let sbProbe = null;
    if (sbRef && sbKey) {
      try {
        const r = await fetch(`https://${sbRef}.supabase.co/rest/v1/?apikey=${enc(sbKey)}`, { headers: { apikey: sbKey, Authorization: 'Bearer ' + sbKey } });
        sbProbe = { status: r.status, ok: r.ok };
      } catch (e) { sbProbe = { status: 0, ok: false }; }
      add(2, 'مشروع Supabase مكشوف في الواجهة', 'المفتاح العام (anon) في الواجهة طبيعي، لكن أي جدول بلا سياسة RLS يصبح مقروءًا لكل زائر.', 'فعّل RLS على كل الجداول، واكتب سياسات لكل جدول، ولا تستخدم service_role في الواجهة.', `المشروع: ${sbRef}${sbProbe ? ' · واجهة REST: HTTP ' + sbProbe.status : ''}`);
    }
    if (fb.apiKey || fb.projectId) add(3, 'إعداد Firebase في الواجهة', 'إعداد Firebase العلني ليس سرًا، لكن القواعد المفتوحة تجعل قاعدة البيانات مقروءة أو قابلة للكتابة.', 'اضبط Firestore Rules وStorage Rules، وقيّد المفتاح بواجهات محددة، وفعّل App Check.', `projectId: ${fb.projectId || '—'} · databaseURL: ${fb.databaseURL || '—'}`);

    // localStorage keys & internal API paths in JS
    const lsKeys = Array.from(new Set((html + jsFiles.map((f) => f.text).join('\n')).match(/localStorage\.(?:get|set)Item\(\s*["']([^"']{2,40})["']/g) || [])).slice(0, 10);
    const apiPaths = Array.from(new Set((jsFiles.map((f) => f.text).join('\n') + html).match(/["'](\/api\/[a-z0-9_\-\/]{2,40})["']/gi) || [])).slice(0, 10);
    if (apiPaths.length) add(3, 'مسارات API داخلية مكتوبة في الواجهة', 'المسارات المكشوفة تكشف شكل الخدمات الخلفية، وتسهّل تجربة نداءات غير مصرح بها.', 'تحقق أن كل مسار يتحقق من الهوية والصلاحية على السيرفر، ولا تعتمد على إخفاء المسار.', apiPaths.join(' · '));

    // CORS reachability
    let corsOpen = false;
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 6000);
      const r = await fetch(base + '/', { signal: ctrl.signal });
      clearTimeout(t); corsOpen = r.ok;
    } catch (e) {}
    if (corsOpen) add(3, 'الصفحة تُقرأ من أي أصل (CORS مفتوح)', 'فتح القراءة لكل الأصول قد يسمح لمواقع أخرى بقراءة محتوى الصفحات العامة.', 'اقصر CORS على النطاقات التي تحتاجها فقط، ولا تسمح بأي أصل مع بيانات اعتماد.', base + '/');

    findings.sort((a, b) => a.pri - b.pri);
    const score = Math.min(100, findings.reduce((n, f) => n + (f.pri === 1 ? 40 : f.pri === 2 ? 22 : 10), 0));
    renderSiteAudit({ domain, score, findings, pathResults, secrets: uniqSecrets, jsFiles, maps, comments, fb, sbRef, sbProbe, htmlSize: html.length });
  } catch (e) {
    box.innerHTML = '<div class="card"><p class="err">تعذّر إكمال الفحص: ' + esc(e.message) + '</p></div>';
  } finally { $('#site-go').disabled = false; }
}
function renderSiteAudit(r) {
  window.__siteAudit = r;
  logCase({ type: 'site', target: r.domain, score: r.score, extra: { findings: r.findings.map((f) => f.title) } });
  const box = $(SITE_TARGET);
  box.innerHTML = '';
  const cls = riskClass(r.score);
  box.appendChild(htmlToEl(`<div class="card">
    <div class="score-head">${ringHTML(r.score, cls, 'خطورة')}
      <div class="score-copy"><h2>${esc(r.domain)}</h2>
        <p class="verdict ${cls}">${r.findings.length ? r.findings.length + ' مشكلة تحتاج إصلاح' : 'لا مشاكل ظاهرة'}</p>
        <p class="hint">فحص قراءة عامة: ${(r.htmlSize / 1024).toFixed(0)} كيلوبايت HTML · ${r.jsFiles.length} ملف JS · ${r.pathResults.length} مسارًا جُرّب.</p>
        <p class="hint">لم تُجرَ أي محاولة دخول أو كتابة. النتائج تعتمد على ما هو منشور للعموم وقت الفحص.</p>
      </div></div></div>`));
  if (!r.findings.length) {
    box.appendChild(htmlToEl(secBlock('لا مشاكل ظاهرة', '<p class="sec-empty">لم نجد مفاتيح مكشوفة ولا مسارات حساسة متاحة في هذا الفحص السطحي. هذا لا يعني أن الموقع آمن؛ الفحص يغطي الواجهة العامة فقط.</p>')));
  }
  const rows = r.findings.map((f, i) => `<div class="pri"><div class="pri-n">${i + 1}</div><div class="pri-b">
      <b>${esc(f.title)} ${badge(f.pri === 1 ? 'أولوية عالية' : f.pri === 2 ? 'متوسطة' : 'منخفضة', f.pri === 1 ? 'bad' : f.pri === 2 ? 'warn' : 'neutral')}</b>
      <p>${esc(f.why)}</p>
      <p style="color:var(--teal-d);font-weight:700;margin-top:4px">الإصلاح: ${esc(f.fix)}</p>
      ${f.evidence ? `<details class="raw"><summary>الدليل</summary><pre>${esc(f.evidence)}</pre></details>` : ''}
    </div></div>`).join('');
  if (rows) box.appendChild(htmlToEl(secBlock('نصائح الإصلاح مرتبة بالأولوية', rows)));
  if (r.secrets.length) box.appendChild(htmlToEl(secBlock('الأسرار المكتشفة (مقنّعة)', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>النوع</th><th>القيمة</th><th>الموضع</th></tr></thead><tbody>${r.secrets.map((s) => `<tr><td>${esc(s.name)}</td><td class="mono ltr">${esc(s.value)}</td><td class="mono">${esc(s.where)}</td></tr>`).join('')}</tbody></table></div><p class="hint mt-s">القيم مقنّعة عمدًا. الأداة لا تحتفظ بها ولا ترسلها لأي جهة.</p>`)));
  box.appendChild(htmlToEl(secBlock('المسارات التي جُرّبت', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>المسار</th><th>الوصف</th><th>الحالة</th><th>النتيجة</th></tr></thead><tbody>${r.pathResults.map((p) => `<tr><td class="mono ltr">${esc(p.path)}</td><td>${esc(p.label)}</td><td class="num">${p.status || '—'}</td><td>${p.exposed ? badge('مكشوف', 'bad') : p.status === 401 || p.status === 403 ? badge('محمي', 'ok') : badge('غير موجود', 'neutral')}</td></tr>`).join('')}</tbody></table></div>`)));
  box.appendChild(htmlToEl(secBlock('ملفات الفحص', kv([
    ['ملفات JS المسحوبة', r.jsFiles.length ? r.jsFiles.map((f) => `<span class="mono ltr">${esc(f.url.replace(/^https?:\/\/[^/]+/, ''))} (${(f.size / 1024).toFixed(0)}ك)</span>`).join('<br>') : '—'],
    ['خرائط مصدر', r.maps.length ? r.maps.map(esc).join('<br>') : 'لا يوجد'],
    ['تعليقات مكشوفة', r.comments.length ? String(r.comments.length) : 'لا يوجد'],
    ['Firebase', r.fb && (r.fb.projectId || r.fb.apiKey) ? `projectId: ${esc(r.fb.projectId || '—')}` : 'غير مكتشف'],
    ['Supabase', r.sbRef ? `${esc(r.sbRef)}${r.sbProbe ? ' · REST: ' + r.sbProbe.status : ''}` : 'غير مكتشف']
  ]))));
  box.appendChild(actionsBar(`درع — فحص موقع ${r.domain}: الدرجة ${r.score}/100 · ${r.findings.length} مشكلة. ${r.findings.slice(0, 3).map((f) => f.title).join('، ')}.`));
  const dl = htmlToEl('<div class="row gap wrap no-print"><button class="btn ghost sm" type="button">صدّر JSON</button></div>');
  dl.children[0].addEventListener('click', () => download(`dar3-site-${r.domain}.json`, JSON.stringify(r, null, 2)));
  box.appendChild(dl);
}
(function initSite() {
  const go = $('#site-go');
  if (!go) return;
  go.addEventListener('click', auditSite);
  $('#site-clear').addEventListener('click', () => { $('#site-input').value = ''; $('#site-result').innerHTML = ''; });
  ON_SHOW.site = () => {};
})();

/* ============================================================ CASE FILE */
VIEWS.push('case');
VIEW_TITLES.case = 'ملف القضية';

async function sha256Hex(str) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch (e) { return ''; }
}
function consentStamp() { return store.get('consent', ''); }
function ensureConsent() {
  if (consentStamp()) return true;
  const ok = confirm('قبل الفحص: هل تفحص أصلًا تملكه أو لديك تصريح بفحصه؟\n\nالفحص دفاعي للقراءة العامة فقط، ولا يجوز استخدامه على أصول أو بيانات أشخاص آخرين بدون إذنهم.');
  if (ok) { const ts = nowISO(); store.set('consent', ts); logCase({ type: 'consent', target: 'موافقة الاستخدام', score: null, extra: { consent: ts } }); toast('سُجّلت الموافقة في ملف القضية'); }
  return ok;
}
async function logCase({ type, target, score, extra }) {
  const ts = nowISO();
  const hash = await sha256Hex(JSON.stringify({ type, target, score, extra: extra || null, ts }).slice(0, 200000));
  const list = store.get('cases', []);
  list.unshift({ id: 'C-' + Date.now().toString(36).toUpperCase(), ts, type, target: String(target || '').slice(0, 120), score, hash, consent: consentStamp(), summary: (extra && extra.summary) || '' });
  store.set('cases', list.slice(0, 100));
}
const CASE_LABEL = { scan: 'فحص شامل', phish: 'فاحص التصيّد', site: 'فحص موقع', media: 'فحص وسائط', url: 'محلل روابط', iocs: 'مؤشرات', consent: 'موافقة' };
function renderCases() {
  const list = store.get('cases', []);
  const body = $('#case-body');
  if (!body) return;
  if (!list.length) { body.innerHTML = '<div class="card"><p class="sec-empty">لا سجلات بعد. أي فحص تقوم به يُضاف هنا تلقائيًا مع بصمته.</p></div>'; return; }
  const rows = list.map((c) => `<tr><td class="mono">${esc(c.id)}</td><td>${esc(fmtDateTime(c.ts))}</td><td>${esc(CASE_LABEL[c.type] || c.type)}</td><td class="mono" style="word-break:break-all">${esc(c.target)}</td><td class="num">${c.score == null ? '—' : c.score}</td><td class="mono" style="font-size:11px">${esc((c.hash || '').slice(0, 16))}…</td></tr>`).join('');
  body.innerHTML = `<div class="sheet">
    <div class="rep-head"><div><h2>ملف القضية — درع</h2><p class="rep-meta">درع · ${esc(fmtDate(nowISO()))}</p></div>
      <div style="text-align:left"><div class="mono" style="font-size:22px;font-weight:700">${list.length}</div><div class="tiny">سجلًا</div></div></div>
    <p class="hint">الموافقة المسجلة: ${consentStamp() ? esc(fmtDateTime(consentStamp())) : 'غير مسجلة'} · كل بصمة SHA-256 محسوبة محليًا من نتيجة الفحص لحظة إنشائها.</p>
    <div class="tbl-wrap" style="border:0"><table class="tbl" style="min-width:660px"><thead><tr><th>المعرّف</th><th>الوقت</th><th>النوع</th><th>الهدف</th><th>الدرجة</th><th>البصمة</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="sig-line"><span>أداة تعليمية للفحص الدفاعي — التكنولوجيون المصريون</span><span>${esc(fmtDateTime(nowISO()))}</span></div>
  </div>`;
}
(function initCase() {
  const p = $('#case-print'); if (!p) return;
  p.addEventListener('click', () => window.print());
  $('#case-export').addEventListener('click', () => download('dar3-case-file.json', JSON.stringify({ generated: nowISO(), consent: consentStamp(), cases: store.get('cases', []) }, null, 2)));
  $('#case-copy').addEventListener('click', () => {
    const l = store.get('cases', []);
    copyText(`درع — ملف القضية (${l.length} سجلًا)\n` + l.slice(0, 10).map((c) => `${c.id} · ${c.ts.slice(0, 16).replace('T', ' ')} · ${CASE_LABEL[c.type] || c.type} · ${c.target}${c.score == null ? '' : ' · ' + c.score}`).join('\n'));
  });
  $('#case-clear').addEventListener('click', () => {
    if (!confirm('حذف سجل ملف القضية؟')) return;
    store.del('cases'); renderCases(); toast('حُذف السجل');
  });
  ON_SHOW.case = renderCases;
})();

/* ==================================================== ARABIC QUERY BUILDER */
const AR_STOP = ['في', 'من', 'على', 'عن', 'فيه', 'فيها', 'التي', 'الذي', 'مع', 'أو', 'و', 'إلى', 'هو', 'هي', 'كل', 'بعد', 'قبل', 'بين'];
function buildArabicQueries(input) {
  const raw = String(input || '').trim();
  if (!raw) return [];
  const words = raw.replace(/[؟?.,،]/g, ' ').split(/\s+/).filter((w) => w && !AR_STOP.includes(w));
  const kw = words.filter((w) => !/^(pdf|excel|word|صورة|صور|حكومي|مصري|مصر|بي دي اف|اكسل|وورد)$/i.test(w));
  const phrase = kw.slice(0, 4).join(' ') || raw;
  const wantsPdf = /pdf|بي دي اف|بي دي إف/i.test(raw);
  const wantsXls = /excel|اكسل|إكسل|جدول/i.test(raw);
  const wantsDoc = /word|وورد|مستند/i.test(raw);
  const wantsImg = /صورة|صور|image|photo/i.test(raw);
  const wantsGov = /حكومي|وزارة|مصلحة|هيئة/i.test(raw);
  const wantsEgy = /مصري|مصر|egypt/i.test(raw);
  const site = wantsGov && wantsEgy ? 'site:gov.eg' : wantsGov ? 'site:gov' : wantsEgy ? 'site:eg' : '';
  const ftype = wantsPdf ? 'filetype:pdf' : wantsXls ? 'filetype:xlsx' : wantsDoc ? 'filetype:docx' : wantsImg ? 'filetype:jpg' : 'filetype:pdf';
  const q = [];
  q.push({ s: [site, ftype, `"${phrase}"`].filter(Boolean).join(' '), why: `«${site || 'كل الويب'}» يحدد النطاق، و«${ftype}» يحدد نوع الملف، والنص بين علامتي تنصيص يبحث عن العبارة كما هي.` });
  q.push({ s: [site, `"${phrase}"`, '(filetype:pdf OR filetype:docx OR filetype:xlsx)'].filter(Boolean).join(' '), why: 'قوسان مع OR يوسّعان الأنواع في استعلام واحد بدل ثلاثة.' });
  q.push({ s: [site, `intitle:"${phrase}"`].filter(Boolean).join(' '), why: 'intitle يبحث في عنوان الصفحة فقط، ويصل إلى صفحات فهرستها بعنوانها.' });
  q.push({ s: `"${phrase}" -site:facebook.com -site:pinterest.com`, why: 'علامة الناقص تستثني مواقع تعيد نشر المحتوى وتشوّش النتائج.' });
  q.push({ s: [site, `"${phrase}"`, 'inurl:(report OR study OR stats OR احصائيات OR تقرير)'].filter(Boolean).join(' '), why: 'inurl يبحث في عنوان URL، ومناسب للتقارير والدراسات.' });
  q.push({ s: `"${phrase}" site:reliefweb.int OR site:unhcr.org OR site:worldbank.org`, why: 'مصادر دولية موثوقة للتقارير والبيانات الرسمية.' });
  return q.slice(0, 6);
}
(function initArabicQuery() {
  const b = $('#aq-go'); if (!b) return;
  b.addEventListener('click', () => {
    const qs = buildArabicQueries($('#aq-in').value);
    const host = $('#aq-result');
    if (!qs.length) { host.innerHTML = '<p class="hint">اكتب طلبك أولًا.</p>'; return; }
    host.innerHTML = qs.map((x, i) => `<div class="dork"><div class="dork-b"><b>استعلام ${i + 1}</b><code>${esc(x.s)}</code><p>${esc(x.why)}</p></div>
      <div class="row gap"><a class="btn ghost sm" href="https://www.google.com/search?q=${enc(x.s)}" target="_blank" rel="noopener noreferrer">افتح</a></div></div>`).join('') +
      '<p class="hint mt-s">الأوامر مقترحة وتحتاج تعديلًا حسب هدفك. راجع النتائج بنفسك ولا تجمع بيانات أفراد.</p>';
  });
})();

/* ================================================ ARABIC USERNAME FOOTPRINT */
const AR2LAT = { 'ا': 'a', 'أ': 'a', 'إ': 'a', 'آ': 'a', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'g', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'dh', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'o', 'ي': 'i', 'ى': 'a', 'ة': 'a', 'ء': '', 'ئ': 'e', 'ؤ': 'o' };
const PLATFORMS = [
  ['GitHub', 'https://github.com/'], ['X', 'https://x.com/'], ['Instagram', 'https://instagram.com/'],
  ['Facebook', 'https://facebook.com/'], ['TikTok', 'https://tiktok.com/@'], ['YouTube', 'https://youtube.com/@'],
  ['Reddit', 'https://reddit.com/user/'], ['Telegram', 'https://t.me/'], ['LinkedIn', 'https://linkedin.com/in/'],
  ['Pinterest', 'https://pinterest.com/'], ['Snapchat', 'https://snapchat.com/add/'], ['Medium', 'https://medium.com/@'],
  ['Behance', 'https://behance.net/'], ['Dribbble', 'https://dribbble.com/'], ['GitLab', 'https://gitlab.com/'],
  ['Twitch', 'https://twitch.tv/'], ['SoundCloud', 'https://soundcloud.com/'], ['Spotify', 'https://open.spotify.com/user/'],
  ['Steam', 'https://steamcommunity.com/id/'], ['Kaggle', 'https://kaggle.com/']
];
function usernameVariants(name) {
  const raw = String(name || '').trim();
  if (!raw) return [];
  const parts = raw.split(/\s+/);
  const tr = (w) => w.split('').map((c) => (AR2LAT[c] != null ? AR2LAT[c] : c)).join('').toLowerCase().replace(/[^a-z0-9]/g, '');
  const translit = parts.map(tr).join('');
  const firstT = tr(parts[0] || '');
  const out = new Set();
  if (translit) out.add(translit);
  if (firstT && firstT !== translit) out.add(firstT);
  const base = translit || firstT || 'user';
  [base + '1', base + '_', base + '123', base + '.official', base + '.eg'].forEach((v) => out.add(v));
  return Array.from(out).filter((x) => x && x.length > 2).slice(0, 14);
}
(function initUsername() {
  const b = $('#un-go'); if (!b) return;
  b.addEventListener('click', () => {
    const v = usernameVariants($('#un-in').value);
    const host = $('#un-result');
    if (!v.length) { host.innerHTML = '<p class="hint">اكتب اسمًا أولًا.</p>'; return; }
    host.innerHTML = `<p class="hint">التنويعات: ${v.map((x) => `<button class="btn ghost sm" type="button" data-un="${esc(x)}" style="margin:2px">${esc(x)}</button>`).join('')}</p><div id="un-links" class="mt"></div>`;
    const show = (name) => {
      $('#un-links').innerHTML = `<p class="hint">روابط الفحص للاسم <b class="mono ltr">${esc(name)}</b> — تُفتح يدويًا، ولا تُجمع نتائجها.</p>
        <div class="row gap wrap">${PLATFORMS.map(([n, u]) => `<a class="btn ghost sm" href="${esc(u + encodeURIComponent(name))}" target="_blank" rel="noopener noreferrer">${esc(n)}</a>`).join('')}</div>`;
    };
    show(v[0]);
    $$('[data-un]', host).forEach((btn) => btn.addEventListener('click', () => show(btn.dataset.un)));
  });
})();

/* ================================================== TEXT SIMILARITY CLUSTER */
function tokenize(t) {
  const words = String(t).toLowerCase().match(/[\u0600-\u06FF]{2,}|[a-z]{3,}|#[\u0600-\u06FFa-z0-9_]+/g) || [];
  return new Set(words);
}
function jaccard(a, b) {
  let inter = 0;
  a.forEach((x) => { if (b.has(x)) inter++; });
  return inter / (a.size + b.size - inter || 1);
}
function clusterTexts(texts) {
  const sets = texts.map(tokenize);
  const pairs = [];
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) pairs.push({ i, j, s: jaccard(sets[i], sets[j]) });
  pairs.sort((a, b) => b.s - a.s);
  const parent = texts.map((_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  pairs.filter((p) => p.s >= 0.35).forEach((p) => { const a = find(p.i), b = find(p.j); if (a !== b) parent[a] = b; });
  const groups = {};
  texts.forEach((_, i) => { const r = find(i); (groups[r] = groups[r] || []).push(i); });
  return { pairs, groups: Object.values(groups).filter((g) => g.length > 1) };
}
(function initSim() {
  const b = $('#sim-go'); if (!b) return;
  b.addEventListener('click', () => {
    const texts = $('#sim-in').value.split(/\n\s*\n/).map((s) => s.trim()).filter((s) => s.length > 10);
    const host = $('#sim-result');
    if (texts.length < 2) { host.innerHTML = '<p class="hint">الصق نصين على الأقل، وبينهما سطر فارغ.</p>'; return; }
    const { pairs, groups } = clusterTexts(texts);
    const top = pairs.slice(0, 12);
    host.innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>النص أ</th><th>النص ب</th><th>التشابه</th></tr></thead><tbody>
      ${top.map((p) => `<tr><td>#${p.i + 1}</td><td>#${p.j + 1}</td><td class="num">${Math.round(p.s * 100)}%</td></tr>`).join('')}</tbody></table></div>
      <p class="hint mt-s">${groups.length ? groups.length + ' مجموعة متشابهة: ' + groups.map((g) => '{' + g.map((i) => '#' + (i + 1)).join(', ') + '}').join(' · ') : 'لا مجموعات فوق عتبة 35%.'}</p>
      <p class="hint">التشابه على الكلمات والهاشتاجات فقط، ولا يحكم على الأسلوب أو المصدر.</p>`;
  });
  $('#sim-clear').addEventListener('click', () => { $('#sim-in').value = ''; $('#sim-result').innerHTML = ''; });
})();

/* ==================================================== SPOOFABILITY CHECK */
VIEWS.push('spoof');
VIEW_TITLES.spoof = 'قابلية الانتحال';

function detectESP(mx) {
  const j = (mx || []).join(' ').toLowerCase();
  if (!j) return { name: 'لا يوجد سجل MX', note: 'النطاق لا يستقبل بريدًا أصلًا.' };
  const map = [
    ['google', 'Google Workspace / Gmail'], ['googlemail', 'Google Workspace / Gmail'], ['gmail-smtp-in', 'Google'],
    ['outlook', 'Microsoft 365 / Outlook'], ['protection.outlook', 'Microsoft 365'], ['hotmail', 'Microsoft'],
    ['hostinger', 'Hostinger'], ['zoho', 'Zoho Mail'], ['yandex', 'Yandex Mail'], ['mail.ru', 'Mail.ru'],
    ['proton', 'Proton Mail'], ['icloud', 'iCloud Mail'], ['secureserver', 'GoDaddy'], ['amazonaws', 'Amazon SES'],
    ['mimecast', 'Mimecast'], ['barracuda', 'Barracuda'], ['proofpoint', 'Proofpoint'], ['pphosted', 'Proofpoint'],
    ['messagelabs', 'Symantec'], ['trendmicro', 'Trend Micro'], ['spamtitan', 'SpamTitan'], ['hornetsecurity', 'Hornetsecurity'],
    ['mailgun', 'Mailgun'], ['sendgrid', 'SendGrid'], ['mailchimp', 'Mailchimp'], ['titan', 'Titan (Hostinger)']
  ];
  const hit = map.find(([frag]) => j.includes(frag));
  return hit ? { name: hit[1], note: '' } : { name: 'مزود غير معروف', note: 'السجلات لا تطابق مزودًا شائعًا.' };
}
function spoofFromData(d) {
  const spf = d.spf || { found: false };
  const dmarc = d.dmarc || { found: false };
  const dkim = d.dkim || [];
  const mx = (d.dns && d.dns.mx) || d.mx || [];
  const esp = detectESP(mx);
  const s = [];
  const add = (w, label, detail) => s.push({ w, label, detail });
  if (!spf.found) add(35, 'لا يوجد SPF', 'أي خادم على الإنترنت يستطيع إرسال بريد باسم النطاق، ولا شيء يمنعه.');
  else if (/^\+?all$/i.test(spf.all || '')) add(40, 'SPF يسمح للجميع (+all)', 'السجل يصرّح لكل خادم في العالم بالإرسال باسم النطاق.');
  else if (/^\?all$/i.test(spf.all || '')) add(22, 'SPF محايد (?all)', 'لا يحكم بالرفض ولا بالسماح، فتترك القرار للمستقبل.');
  else if (/^~all$/i.test(spf.all || '')) add(15, 'SPF ضعيف (~all)', 'الرسالة المنتحلة تُوسم كـsoftfail فقط، وكثير من المزودات تقبلها.');
  if (!dmarc.found) add(35, 'لا يوجد DMARC', 'لا توجد سياسة تخبر المستقبل بما يفعل بالرسائل التي تفشل في SPF وDKIM.');
  else if (/^none$/i.test(dmarc.p || '')) add(28, 'DMARC بلا تنفيذ (p=none)', 'السياسة تراقب فقط ولا ترفض ولا تحجر.');
  else if (/^quarantine$/i.test(dmarc.p || '')) add(12, 'DMARC يحجر (p=quarantine)', 'الرسالة المنتحلة تذهب للسبام عادةً، وقد تمر في بعض المسارات.');
  if (dmarc.found && dmarc.pct && Number(dmarc.pct) < 100) add(5, 'DMARC جزئي', `pct=${dmarc.pct} يعني أن السياسة تُطبق على جزء من الرسائل فقط.`);
  if (dmarc.found && !dmarc.rua) add(3, 'لا تقارير DMARC', 'بدون rua لن تعرف من يحاول انتحال نطاقك.');
  if (!dkim.length) add(15, 'لا DKIM ظاهر', 'جُرّبت المحددات الشائعة فقط؛ غياب DKIM يجعل DMARC يعتمد على SPF وحده.');
  s.sort((a, b) => b.w - a.w);
  const score = Math.min(100, s.reduce((n, x) => n + x.w, 0));
  const verdict = score >= 60 ? 'قابل للانتحال بسهولة' : score >= 25 ? 'ممكن يعدي جزئيًا' : 'محمي إلى حد كبير';
  const delivery = score >= 60
    ? 'رسالة منتحلة من هذا النطاق تصل إلى صندوق الوارد في أغلب المزودات، لأن لا شيء يرفضها.'
    : score >= 25
      ? 'رسالة منتحلة غالبًا تنتهي في السبام، وقد تصل للوارد في المزودات المتسامحة أو عبر مسار ينجح فيه SPF.'
      : 'رسالة منتحلة تُرفض أو تُحجر في معظم المزودات، لأن DMARC يطلب الرفض وSPF صارم.';
  const actions = [];
  if (!spf.found || !/-all$/i.test(spf.all || '')) actions.push('اضبط SPF على مزود بريدك الفعلي فقط، واختمه بـ -all بدل ~all أو ?all.');
  if (!dmarc.found) actions.push('أضف سجل DMARC على _dmarc بالنطاق: v=DMARC1; p=quarantine; rua=mailto:dmarc@نطاقك; ثم ارفعه إلى p=reject بعد أسبوعين من المراقبة.');
  else if (!/^reject$/i.test(dmarc.p || '')) actions.push('ارفع سياسة DMARC تدريجيًا من none إلى quarantine ثم reject، وراقب تقارير rua قبل كل خطوة.');
  if (!dkim.length) actions.push('فعّل DKIM من لوحة مزود البريد وحدّد المحدد (selector) الذي يستخدمه، ثم تحقق بظهور p= في السجل.');
  actions.push('أضف MTA-STS وTLS-RPT لو مزودك يدعمهما، لتشترط TLS في التسليم.');
  actions.push('راقب تقارير DMARC أسبوعيًا؛ هي التي تكشف محاولات الانتحال باسمك.');
  return { score, verdict, delivery, signals: s, actions, esp, spf, dmarc, dkim, mx };
}
async function runSpoof() {
  if (!ensureConsent()) return;
  const raw = $('#spoof-input').value.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  const box = $('#spoof-result');
  if (!raw || !raw.includes('.')) { toast('اكتب نطاقًا صحيحًا'); return; }
  box.innerHTML = '<div class="card"><span class="loading">جارٍ قراءة سجلات البريد...</span></div>';
  $('#spoof-go').disabled = true;
  try {
    const [mx, txt, dmarcTxt] = await Promise.all([dnsQuery(raw, 'MX'), dnsQuery(raw, 'TXT'), dnsQuery('_dmarc.' + raw, 'TXT')]);
    const sels = ['default', 'google', 'selector1', 'selector2', 'k1', 'mail', 's1', 'dkim'];
    const dk = await Promise.all(sels.map((x) => dnsQuery(x + '._domainkey.' + raw, 'TXT', 6000)));
    const dkim = sels.map((x, i) => ({ selector: x, found: !!(dk[i].ok && (dk[i].answers || []).some((t) => /v=DKIM1|p=/.test(t))) })).filter((x) => x.found);
    const res = spoofFromData({ spf: parseSPF(txt.ok ? txt.answers : []), dmarc: parseDMARC(dmarcTxt.ok ? dmarcTxt.answers : []), dkim, dns: { mx: mx.ok ? mx.answers : [] } });
    renderSpoof(raw, res, box);
    logCase({ type: 'spoof', target: raw, score: res.score, extra: { verdict: res.verdict } });
  } catch (e) {
    box.innerHTML = '<div class="card"><p class="err">تعذّر الفحص: ' + esc(e.message) + '</p></div>';
  } finally { $('#spoof-go').disabled = false; }
}
function renderSpoof(domain, r, host) {
  const cls = riskClass(r.score);
  host = host || $('#spoof-result');
  host.innerHTML = '';
  host.appendChild(htmlToEl(`<div class="card">
    <div class="score-head">${ringHTML(r.score, cls, 'قابلية الانتحال')}
      <div class="score-copy"><h2>${esc(domain)}</h2>
        <p class="verdict ${cls}">${esc(r.verdict)}</p>
        <p class="hint">${esc(r.delivery)}</p>
        <p class="hint">مزود البريد: ${esc(r.esp.name)}${r.esp.note ? ' — ' + esc(r.esp.note) : ''} · الدرجة الأعلى تعني انتحالًا أسهل.</p>
      </div></div>
    <div class="disclaimer mt"><b>تنبيه:</b> الأداة تقييم سياسات، مش إرسال بريد فعلي، ومفيش أي محاولة انتحال. جرّب الاختبار الحقيقي على نطاقك فقط.</div>
  </div>`));
  host.appendChild(htmlToEl(secBlock('لماذا هذه النتيجة', r.signals.length ? r.signals.map((s) => `<div class="ind"><div class="ind-w">+${s.w}</div><div class="ind-b"><b>${esc(s.label)}</b><p>${esc(s.detail)}</p></div></div>`).join('') : '<p class="sec-empty">سياسات النطاق صارمة: SPF ينتهي بـ -all وDMARC يطلب الرفض.</p>')));
  host.appendChild(htmlToEl(secBlock('السياسات كما هي الآن', kv([
    ['SPF', r.spf.found ? `${badge(r.spf.strict ? 'صارم' : 'غير صارم', r.spf.strict ? 'ok' : 'warn')} <span class="mono ltr" style="display:block;margin-top:6px">${esc(r.spf.raw)}</span>` : badge('غير موجود', 'bad')],
    ['DMARC', r.dmarc.found ? `${badge('p=' + (r.dmarc.p || '—'), r.dmarc.enforcing ? 'ok' : 'warn')} <span class="mono ltr" style="display:block;margin-top:6px">${esc(r.dmarc.raw)}</span>` : badge('غير موجود', 'bad')],
    ['pct / sp', r.dmarc.found ? `${esc(r.dmarc.pct || '100')} / ${esc(r.dmarc.sp || '—')}` : '—'],
    ['rua', r.dmarc.found && r.dmarc.rua ? esc(r.dmarc.rua) : 'لا يوجد'],
    ['DKIM', r.dkim.length ? r.dkim.map((k) => badge(k.selector, 'ok')).join(' ') : badge('لا محدد ظاهر', 'warn')],
    ['MX', r.mx.length ? r.mx.map((m) => `<span class="mono">${esc(m)}</span>`).join('<br>') : 'لا يوجد']
  ]), { badge: extTag('Cloudflare DoH') })));
  host.appendChild(htmlToEl(secBlock('الخطوات بالترتيب', `<ol class="actions">${r.actions.map((a) => `<li>${esc(a)}</li>`).join('')}</ol>`)));
  host.appendChild(htmlToEl(secBlock('كيف تتأكد بنفسك', `<ol class="actions">
      <li>أنشئ صندوقًا خارجيًا (Gmail أو Outlook) وأرسل منه رسالة إلى بريد على نطاقك.</li>
      <li>افتح ترويسات الرسالة المستقبلة واقرأ Authentication-Results: يجب أن ترى spf=pass وdkim=pass وdmarc=pass.</li>
      <li>اختبر مسار الانتحال بأداة إرسال تجريبية على نطاقك فقط، ثم اقرأ النتيجة في الترويسات لا في صندوق الوارد.</li>
      <li>لو ظهر spf=fail مع dmarc=pass فالسياسة تعمل؛ ولو ظهر dmarc=fail فراجع SPF وDKIM أولًا.</li>
    </ol><p class="hint mt-s">لا تجرّب أي اختبار انتحال على نطاق لا تملكه.</p>`)));
  host.appendChild(actionsBar(`درع — قابلية انتحال ${domain}: ${r.score}/100 (${r.verdict}). ${r.signals.map((s) => s.label).join('، ') || 'لا إشارات'}. مزود البريد: ${r.esp.name}.`));
}
(function initSpoof() {
  const b = $('#spoof-go'); if (!b) return;
  b.addEventListener('click', runSpoof);
  $('#spoof-clear').addEventListener('click', () => { $('#spoof-input').value = ''; $('#spoof-result').innerHTML = ''; });
})();

/* late-registered views need one more route pass */
try { renderRoute(); } catch (e) {}

/* ================================================================ WIZARDS */
VIEWS.unshift('home');
VIEWS.push('task');
VIEW_TITLES.home = 'الرئيسية';
VIEW_TITLES.task = 'مهمة';

const TRAIN_TEMPLATES = [
  {
    id: 'account', name: 'تعليق حساب',
    subject: 'تنبيه: سيتم تعليق حسابك خلال 24 ساعة',
    body: 'مرحبًا {{الاسم}}،\n\nلاحظنا نشاطًا غير معتاد على حسابك في {{الشركة}}. لتفادي تعليق الحساب، أكّد بياناتك خلال 24 ساعة من خلال الرابط أدناه.\n\nإدارة الحماية',
    cta: 'تأكيد الحساب الآن'
  },
  {
    id: 'invoice', name: 'فاتورة مستحقة',
    subject: 'فاتورة رقم 4821 مستحقة الدفع',
    body: 'عزيزي {{الاسم}}،\n\nالفاتورة رقم 4821 بمبلغ 3,450 ج.م مستحقة اليوم. لو تم السداد بالفعل تجاهل الرسالة، وإلا استخدم الرابط لمراجعة التفاصيل.\n\nقسم الحسابات — {{الشركة}}',
    cta: 'مراجعة الفاتورة'
  },
  {
    id: 'password', name: 'تحديث كلمة مرور',
    subject: 'مطلوب: تحديث كلمة المرور',
    body: 'مرحبًا {{الاسم}}،\n\nوفقًا لسياسة {{الشركة}} الأمنية، يجب تحديث كلمة المرور كل 90 يومًا. انتهت صلاحية كلمة المرور الحالية، ويمكنك تحديثها من الرابط.\n\nفريق تقنية المعلومات',
    cta: 'تحديث كلمة المرور'
  },
  {
    id: 'reward', name: 'عرض مكافأة',
    subject: 'مكافأة أداء {{الاسم}} جاهزة للاستلام',
    body: 'مبروك {{الاسم}}،\n\nتم ترشيحك لمكافأة أداء هذا الربع من {{الشركة}}. لاستلام المكافأة، أكّد بياناتك خلال 48 ساعة.\n\nإدارة الموارد البشرية',
    cta: 'استلام المكافأة'
  },
  {
    id: 'doc', name: 'مشاركة مستند',
    subject: '{{الاسم}}، تمت مشاركة مستند معك',
    body: 'مرحبًا {{الاسم}}،\n\nشاركك أحد الزملاء في {{الشركة}} مستندًا بعنوان «خطة الربع القادم». افتح المستند لمراجعته والموافقة عليه.\n\nمساحة العمل المشتركة',
    cta: 'فتح المستند'
  }
];
const PY_SCRIPT = (subject, cta) => `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
درع — سكربت حملة تدريبية (Phishing Simulation)
للاستخدام في ورش تدريب على أصولك ومتدربيك بموافقة صريحة فقط.

قواعد أساسية:
1) الـ From يكون نطاقك أنت (مثال: training@your-domain.com) — لا تحاول انتحال نطاق آخر.
2) الاسم الظاهر (Display Name) هو المتغيّر المسموح: {{الاسم}} أو {{الشركة}}.
3) لا تجمع كلمات مرور ولا أي بيانات من المتدرب. صفحة الهبوط تعليمية فقط.
4) أبلغ المتدربين قبل الحملة أن هناك اختبارًا قادمًا، وبعدها اعرض النتائج للتعلّم لا للعقاب.
"""
import csv, smtplib, ssl, time, sys
from email.message import EmailMessage
from email.utils import formataddr

SMTP_HOST = "smtp.your-domain.com"
SMTP_PORT = 587
SMTP_USER = "training@your-domain.com"
SMTP_PASS = "ضع-كلمة-المرور-هنا"
FROM_NAME = "{{الشركة}} — إدارة الحماية"
FROM_ADDR = "training@your-domain.com"
LANDING_URL = "https://your-domain.example/dar3/training.html"  # بدّله برابط صفحتك
SUBJECT = ${JSON.stringify(subject)}
CSV_PATH = "targets.csv"   # الأعمدة: email,name
DELAY_SECONDS = 3

BODY = """مرحبًا {{الاسم}},

""" + ${JSON.stringify(cta)} + """ من هنا:
""" + LANDING_URL + """

لو لم تكن تتوقع هذه الرسالة، فهذا اختبار توعية وليس هجومًا حقيقيًا.
"""

def main():
    ctx = ssl.create_default_context()
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as server:
        server.starttls(context=ctx)
        server.login(SMTP_USER, SMTP_PASS)
        with open(CSV_PATH, newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                name = (row.get("name") or "").strip() or "زميلنا"
                to = (row.get("email") or "").strip()
                if not to:
                    continue
                msg = EmailMessage()
                msg["Subject"] = SUBJECT
                msg["From"] = formataddr((FROM_NAME, FROM_ADDR))
                msg["To"] = to
                msg.set_content(BODY.replace("{{الاسم}}", name))
                try:
                    server.send_message(msg)
                    print("sent:", to)
                except Exception as e:
                    print("failed:", to, e, file=sys.stderr)
                time.sleep(DELAY_SECONDS)

if __name__ == "__main__":
    main()
`;

const WIZARDS = {
  domain: {
    title: 'فحص دومين', caseType: 'scan', icon: '01',
    sub: 'تسجيل النطاق، السجلات، حماية البريد، الشهادات، والأرشيف في تقرير واحد.',
    steps: [
      { t: 'النطاق', render: (c) => `<p class="wiz-step">الخطوة 1 من 4</p>
          <label class="lbl" for="wz-domain">النطاق</label>
          <input class="inp ltr" id="wz-domain" dir="ltr" placeholder="example.com" value="${esc(c.domain || '')}" autocomplete="off">
          <p class="hint mt-s">اكتب النطاق فقط بلا https أو مسار.</p>`,
        validate: (c) => { c.domain = ($('#wz-domain').value || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0]; return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(c.domain) ? '' : 'اكتب نطاقًا صحيحًا'; } },
      { t: 'الفحص', action: async (c) => { if (!ensureConsent()) throw new Error('تحتاج الموافقة على الفحص'); c.res = await scanDomain(c.domain); }, render: () => '<p class="loading">جارٍ جمع البيانات من المصادر العامة...</p>' },
      { t: 'الملخص', render: (c) => execCard(c.res) + (c.res.kind === 'domain' ? readinessCard(c.res) : '') + `<div class="mt">${secBlock('أهم الإشارات', (c.res.score.signals.length ? c.res.score.signals.slice(0, 5).map((x) => `<div class="ind"><div class="ind-w">+${x.w}</div><div class="ind-b"><b>${esc(x.label)}</b><p>${esc(x.detail)}</p></div></div>`).join('') : '<p class="sec-empty">لا إشارات سلبية.</p>'))}</div>` },
      { t: 'التفاصيل والحفظ', render: (c) => `<div id="wz-detail"></div>`, after: (c) => { const d = $('#wz-detail'); if (d && c.res) renderDomainSections(d, c.res); } }
    ]
  },
  site: {
    title: 'فحص موقع', caseType: 'site', icon: '02',
    sub: 'مفاتيح مكشوفة في الواجهة، مسارات حساسة، خرائط مصدر، وإعداد Firebase وSupabase.',
    steps: [
      { t: 'النطاق والموافقة', render: (c) => `<p class="wiz-step">الخطوة 1 من 4</p>
          <label class="lbl" for="wz-site">النطاق</label>
          <input class="inp ltr" id="wz-site" dir="ltr" placeholder="example.com" value="${esc(c.domain || '')}" autocomplete="off">
          <label class="chk mt"><input type="checkbox" id="wz-consent"> أؤكد أنني أملك هذا الموقع أو لدي تصريح بفحصه</label>
          <p class="hint mt-s">فحص قراءة عامة فقط عبر وسيط CORS، بلا محاولة دخول أو كتابة.</p>`,
        validate: (c) => {
          c.domain = ($('#wz-site').value || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
          if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(c.domain)) return 'اكتب نطاقًا صحيحًا';
          if (!$('#wz-consent').checked) return 'أكّد أنك تملك الموقع أو لديك تصريح';
          return '';
        } },
      { t: 'الفحص', action: async (c) => {
          if (!ensureConsent()) throw new Error('تحتاج الموافقة على الفحص');
          $('#site-input').value = c.domain; $('#site-consent').checked = true;
          SITE_TARGET = '#wz-site-out';
          await auditSite();
          SITE_TARGET = '#site-result';
          c.res = window.__siteAudit;
          if (!c.res) throw new Error('تعذّر سحب الصفحة');
        }, render: () => '<div id="wz-site-out"><p class="loading">جارٍ سحب الصفحة وفحص المسارات...</p></div>' },
      { t: 'النتائج', render: (c) => `<div id="wz-site-view"></div>`, after: (c) => { const d = $('#wz-site-view'); if (d && c.res) renderSiteAudit(c.res); } },
      { t: 'الحفظ', render: (c) => `<p class="hint">النتيجة محفوظة في ملف القضية. تقدر تصدّرها PDF من الزر تحت.</p>` }
    ]
  },
  phish: {
    title: 'تحليل رسالة تصيّد', caseType: 'phish', icon: '03',
    sub: '16 قاعدة معلنة تفحص النص محليًا وتعطي درجة وتوصية عملية.',
    steps: [
      { t: 'النص', render: (c) => `<p class="wiz-step">الخطوة 1 من 4</p>
          <label class="lbl" for="wz-phish">الصق الرسالة أو اللينك</label>
          <textarea class="ta" id="wz-phish" rows="8" placeholder="من: ...&#10;الموضوع: ...&#10;&#10;نص الرسالة...">${esc(c.text || '')}</textarea>`,
        validate: (c) => { c.text = ($('#wz-phish').value || '').trim(); return c.text.length > 15 ? '' : 'الصق نصًا أطول'; } },
      { t: 'التحليل', action: async (c) => { c.res = analyzePhishing(c.text); }, render: () => '<p class="loading">جارٍ التحليل بالقواعد...</p>' },
      { t: 'النتيجة', render: (c) => `<div id="wz-phish-view"></div>`, after: (c) => { const d = $('#wz-phish-view'); if (d && c.res) { PHISH_TARGET = '#wz-phish-view'; renderPhish(c.res); PHISH_TARGET = '#phish-result'; } } },
      { t: 'الحفظ', render: () => '<p class="hint">النتيجة في ملف القضية. التوصية العملية ظاهرة في الخطوة السابقة.</p>' }
    ]
  },
  spoof: {
    title: 'فحص قابلية الانتحال', caseType: 'spoof', icon: '04',
    sub: 'هل يستطيع أحد إرسال بريد يظهر كأنه من نطاقك؟',
    steps: [
      { t: 'النطاق', render: (c) => `<p class="wiz-step">الخطوة 1 من 3</p>
          <label class="lbl" for="wz-spoof">النطاق</label>
          <input class="inp ltr" id="wz-spoof" dir="ltr" placeholder="example.com" value="${esc(c.domain || '')}" autocomplete="off">`,
        validate: (c) => { c.domain = ($('#wz-spoof').value || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0]; return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(c.domain) ? '' : 'اكتب نطاقًا صحيحًا'; } },
      { t: 'القراءة', action: async (c) => {
          if (!ensureConsent()) throw new Error('تحتاج الموافقة على الفحص');
          const [mx, txt, dm] = await Promise.all([dnsQuery(c.domain, 'MX'), dnsQuery(c.domain, 'TXT'), dnsQuery('_dmarc.' + c.domain, 'TXT')]);
          const sels = ['default', 'google', 'selector1', 'selector2', 'k1', 'mail', 's1', 'dkim'];
          const dk = await Promise.all(sels.map((x) => dnsQuery(x + '_domainkey.' + c.domain, 'TXT', 6000).catch(() => ({ ok: false }))));
          const dkim = sels.map((x, i) => ({ selector: x, found: !!(dk[i] && dk[i].ok && (dk[i].answers || []).some((t) => /v=DKIM1|p=/.test(t))) })).filter((x) => x.found);
          c.res = spoofFromData({ spf: parseSPF(txt.ok ? txt.answers : []), dmarc: parseDMARC(dm.ok ? dm.answers : []), dkim, dns: { mx: mx.ok ? mx.answers : [] } });
        }, render: () => '<p class="loading">جارٍ قراءة SPF وDMARC وDKIM...</p>' },
      { t: 'النتيجة والحفظ', render: (c) => `<div id="wz-spoof-view"></div>`, after: (c) => { const d = $('#wz-spoof-view'); if (d && c.res) renderSpoof(c.domain, c.res, d); } }
    ]
  },
  training: {
    title: 'حملة تدريبية', caseType: 'training', icon: '05',
    sub: 'قالب رسالة تدريبية، صفحة هبوط تعليمية، وسكربت إرسال تشغّله من جهازك.',
    steps: [
      { t: 'القالب', render: (c) => `<p class="wiz-step">الخطوة 1 من 5</p>
          <div class="stack-sm">${TRAIN_TEMPLATES.map((t) => `<label class="opt${c.tpl === t.id ? ' sel' : ''}" style="align-items:flex-start"><input type="radio" name="wz-tpl" value="${t.id}" ${c.tpl === t.id ? 'checked' : ''}><span><b>${esc(t.name)}</b><br><span class="hint">${esc(t.subject)}</span></span></label>`).join('')}</div>`,
        validate: (c) => { const r = document.querySelector('input[name="wz-tpl"]:checked'); if (!r) return 'اختر قالبًا'; c.tpl = r.value; return ''; } },
      { t: 'المتغيرات', render: (c) => {
          const t = TRAIN_TEMPLATES.find((x) => x.id === c.tpl) || TRAIN_TEMPLATES[0];
          return `<p class="wiz-step">الخطوة 2 من 5</p>
          <div class="grid2"><div><label class="lbl" for="wz-company">اسم الشركة ({{الشركة}})</label><input class="inp" id="wz-company" value="${esc(c.company || 'شركتك')}"></div>
          <div><label class="lbl" for="wz-name">اسم تجريبي ({{الاسم}})</label><input class="inp" id="wz-name" value="${esc(c.name || 'المتدرب')}"></div></div>
          <hr class="divider">
          <p class="lbl">المعاينة</p>
          <div class="sheet" style="max-width:100%;padding:16px">
            <p class="tiny">الموضوع</p><p style="font-weight:700;margin:0 0 10px">${esc(t.subject.replace(/\{\{الاسم\}\}/g, c.name || 'المتدرب').replace(/\{\{الشركة\}\}/g, c.company || 'شركتك'))}</p>
            <p class="tiny">من</p><p style="margin:0 0 10px">${esc((c.company || 'شركتك'))} — إدارة الحماية &lt;training@نطاقك&gt;</p>
            <div style="white-space:pre-wrap;font-size:14px">${esc(t.body.replace(/\{\{الاسم\}\}/g, c.name || 'المتدرب').replace(/\{\{الشركة\}\}/g, c.company || 'شركتك'))}</div>
            <p class="mt"><span class="btn sm" style="pointer-events:none">${esc(t.cta)}</span></p>
          </div>`;
        },
        validate: (c) => { c.company = ($('#wz-company').value || '').trim() || 'شركتك'; c.name = ($('#wz-name').value || '').trim() || 'المتدرب'; return ''; } },
      { t: 'السكربت', render: (c) => {
          const t = TRAIN_TEMPLATES.find((x) => x.id === c.tpl) || TRAIN_TEMPLATES[0];
          c.script = PY_SCRIPT(t.subject.replace(/\{\{الاسم\}\}/g, c.name || 'المتدرب').replace(/\{\{الشركة\}\}/g, c.company || 'شركتك'), t.cta);
          return `<p class="wiz-step">الخطوة 3 من 5</p>
          <p class="hint">نزّل السكربت وملف CSV، وضع بريد نطاقك في الإعدادات، ثم شغّله من جهازك. الاسم الظاهر هو المتغيّر، أما عنوان المرسل فيبقى نطاقك أنت.</p>
          <div class="row gap wrap">
            <button class="btn ghost sm" type="button" id="wz-dl-py">نزّل السكربت (Python)</button>
            <button class="btn ghost sm" type="button" id="wz-dl-csv">نزّل نموذج CSV</button>
            <button class="btn ghost sm" type="button" id="wz-copy-py">انسخ السكربت</button>
            <a class="btn ghost sm" href="training.html" target="_blank" rel="noopener">صفحة الهبوط التعليمية</a>
          </div>
          <textarea class="ta mono mt" rows="12" id="wz-script" dir="ltr" style="text-align:left;font-size:11.5px">${esc(c.script)}</textarea>`;
        },
        after: () => {
          const dl = (name, text, type) => download(name, text, type);
          const py = () => $('#wz-script').value;
          $('#wz-dl-py').onclick = () => dl('dar3-simulation.py', py(), 'text/x-python;charset=utf-8');
          $('#wz-dl-csv').onclick = () => dl('targets.csv', '\ufeffemail,name\nahmed@example.com,أحمد\nsara@example.com,سارة\n', 'text/csv;charset=utf-8');
          $('#wz-copy-py').onclick = () => copyText(py());
        } },
      { t: 'النتائج', render: (c) => `<p class="wiz-step">الخطوة 4 من 5</p>
          <p class="hint">سجّل ما حدث بعد الحملة. لا تُدخل أسماء أفراد، أرقامًا كافية فقط.</p>
          <div class="grid2">
            <div><label class="lbl" for="wz-sent">عدد المرسَل</label><input class="inp" id="wz-sent" type="number" min="0" value="${c.sent || 20}"></div>
            <div><label class="lbl" for="wz-click">عدد من ضغط</label><input class="inp" id="wz-click" type="number" min="0" value="${c.clicked || 4}"></div>
            <div><label class="lbl" for="wz-report">عدد من أبلغ</label><input class="inp" id="wz-report" type="number" min="0" value="${c.reported || 2}"></div>
          </div>`,
        validate: (c) => {
          c.sent = Number($('#wz-sent').value || 0); c.clicked = Number($('#wz-click').value || 0); c.reported = Number($('#wz-report').value || 0);
          if (!c.sent) return 'أدخل عدد المرسَل';
          if (c.clicked > c.sent) return 'عدد من ضغط أكبر من المرسَل';
          return '';
        } },
      { t: 'التقرير', render: (c) => {
          const rate = Math.round((c.clicked / (c.sent || 1)) * 100);
          const rep = Math.round((c.reported / (c.sent || 1)) * 100);
          return `<p class="wiz-step">الخطوة 5 من 5</p>
          <div class="sheet" style="max-width:100%">
            <h2>تقرير حملة تدريبية</h2>
            <p class="rep-meta">درع · ${esc(fmtDate(nowISO()))}</p>
            <div class="sheet-scores">
              <div class="sheet-score"><div class="t">نسبة الضغط</div><div class="n">${rate}%</div><div class="t">${rate <= 10 ? 'وعي جيد' : rate <= 30 ? 'يحتاج تدريبًا' : 'خطر مرتفع'}</div></div>
              <div class="sheet-score"><div class="t">نسبة التبليغ</div><div class="n">${rep}%</div><div class="t">${rep >= 40 ? 'سلوك صحيح' : 'شجّع التبليغ'}</div></div>
            </div>
            <table><thead><tr><th>البند</th><th>العدد</th></tr></thead><tbody>
              <tr><td>مرسَل</td><td>${c.sent}</td></tr><tr><td>ضغط الرابط</td><td>${c.clicked}</td></tr><tr><td>أبلغ</td><td>${c.reported}</td></tr>
            </tbody></table>
            <p class="hint mt">القالب: ${esc((TRAIN_TEMPLATES.find((x) => x.id === c.tpl) || {}).name || '—')} · الشركة: ${esc(c.company || '—')}</p>
            <div class="sig-line"><span>أداة تعليمية للفحص الدفاعي — التكنولوجيون المصريون</span><span>${esc(fmtDateTime(nowISO()))}</span></div>
          </div>
          <div class="disclaimer mt"><b>أخلاقيات:</b> الحملة على متدربين بموافقة، بلا جمع كلمات مرور، وصفحة الهبوط تعليمية فقط. النتائج للتعلّم لا للعقاب.</div>`;
        } }
    ]
  }
};

const WIZ = { id: null, step: 0, ctx: {}, done: {}, busy: false };
function saveWiz() {
  try { store.set('wiz', { id: WIZ.id, step: WIZ.step, domain: WIZ.ctx.domain || '', tpl: WIZ.ctx.tpl || '' }); } catch (e) {}
}
function openWizard(id, resume) {
  const def = WIZARDS[id]; if (!def) return;
  WIZ.id = id; WIZ.step = 0; WIZ.done = {};
  WIZ.ctx = resume || {};
  location.hash = 'task';
  renderWizard();
}
function renderWizard() {
  const def = WIZARDS[WIZ.id];
  const root = $('#task-root');
  if (!root) return;
  if (!def) {
    root.innerHTML = `<div class="view-head"><h1>مهمة</h1><p class="lead">لم تُفتح مهمة بعد. ابدأ من الرئيسية.</p></div>
      <div class="card"><a class="btn primary" href="#home">الرئيسية</a></div>`;
    return;
  }
  const st = def.steps[WIZ.step];
  root.innerHTML = `<div class="view-head"><h1>${esc(def.title)}</h1><p class="lead">${esc(def.sub)}</p></div>
    <div class="wiz-bar">${def.steps.map((s, i) => `<span class="wiz-dot ${i < WIZ.step ? 'done' : i === WIZ.step ? 'on' : ''}">${i + 1}</span>${i < def.steps.length - 1 ? '<i></i>' : ''}`).join('')}</div>
    <div class="card" id="wiz-body">${st.render(WIZ.ctx)}</div>
    <div class="wiz-actions no-print">
      <button class="btn ghost" type="button" id="wz-prev" ${WIZ.step === 0 ? 'disabled' : ''}>السابق</button>
      <button class="btn primary" type="button" id="wz-next">${WIZ.step === def.steps.length - 1 ? 'أنهِ واحفظ' : (st.action ? 'شغّل ثم تابع' : 'التالي')}</button>
      <button class="btn ghost" type="button" id="wz-exit">خروج</button>
    </div>`;
  if (st.after) { try { st.after(WIZ.ctx); } catch (e) { console.error(e); } }
  $('#wz-next').onclick = wizNext;
  $('#wz-prev').onclick = () => { if (WIZ.step > 0) { WIZ.step--; saveWiz(); renderWizard(); } };
  $('#wz-exit').onclick = () => { saveWiz(); location.hash = 'home'; };
  saveWiz();
}
async function wizNext() {
  if (WIZ.busy) return;
  const def = WIZARDS[WIZ.id];
  const st = def.steps[WIZ.step];
  if (st.validate) { const err = st.validate(WIZ.ctx); if (err) { toast(err); return; } }
  if (st.action && !WIZ.done[WIZ.step]) {
    WIZ.busy = true;
    const body = $('#wiz-body');
    const prev = body.innerHTML;
    body.innerHTML = '<p class="loading">جارٍ التنفيذ...</p>';
    try {
      await st.action(WIZ.ctx);
      WIZ.done[WIZ.step] = true;
      WIZ.busy = false;
      WIZ.step = Math.min(WIZ.step + 1, def.steps.length - 1);
      saveWiz(); renderWizard();
    } catch (e) {
      WIZ.busy = false;
      body.innerHTML = prev;
      toast('تعذّر: ' + e.message);
    }
    return;
  }
  if (WIZ.step === def.steps.length - 1) { finishWizard(); return; }
  WIZ.step++; saveWiz(); renderWizard();
}
async function finishWizard() {
  const def = WIZARDS[WIZ.id];
  const c = WIZ.ctx;
  const score = c.res && (c.res.score ? (typeof c.res.score === 'number' ? c.res.score : c.res.score.score) : null);
  const target = c.domain || (c.res && c.res.target) || (c.text ? 'نص رسالة' : '—');
  await logCase({ type: def.caseType, target, score, extra: { summary: def.title } });
  store.del('wiz');
  $('#task-root').innerHTML = `<div class="card">
    <h2>تم حفظ المهمة في ملف القضية</h2>
    <p class="hint">${esc(def.title)} · ${esc(String(target))}${score == null ? '' : ' · الدرجة ' + score} · ${esc(fmtDate(nowISO()))}</p>
    <div class="row gap wrap mt">
      <a class="btn primary" href="#case">افتح ملف القضية</a>
      <button class="btn ghost" type="button" onclick="window.print()">اطبع / PDF</button>
      <a class="btn ghost" href="#home">مهمة أخرى</a>
    </div>
  </div>`;
}
function renderHome() {
  const tasks = $('#home-tasks');
  if (!tasks) return;
  const cards = [
    ['domain', 'فحص دومين', 'تسجيل النطاق وسجلاته وحماية بريده.'],
    ['site', 'فحص موقع', 'مفاتيح مكشوفة ومسارات متروكة.'],
    ['phish', 'حلّل رسالة تصيّد', 'درجة خطر وتوصية عملية.'],
    ['spoof', 'فحص قابلية الانتحال', 'هل يمكن انتحال بريد نطاقك؟'],
    ['training', 'حملة تدريبية', 'قالب رسالة وسكربت إرسال.']
  ];
  tasks.innerHTML = cards.map(([id, t, d]) => `<a class="task" href="#task" data-open="${id}">
      <span class="task-n">${WIZARDS[id].icon}</span><b>${esc(t)}</b><span>${esc(d)}</span>
      <span class="task-foot">${WIZARDS[id].steps.length} خطوات · نتيجة في ملف القضية</span></a>`).join('') +
    `<a class="task" href="#case" style="justify-content:center"><span class="task-n">06</span><b>ملف القضية</b><span>كل النتائج مع البصمة والتصدير.</span><span class="task-foot">سجل محلي</span></a>`;
  $$('[data-open]', tasks).forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openWizard(a.dataset.open); }));
  const w = store.get('wiz', null);
  const resume = $('#home-resume');
  if (resume) {
    resume.innerHTML = w && w.id && WIZARDS[w.id] ? `<div class="card" style="border-color:var(--teal)">
      <div class="row" style="justify-content:space-between;gap:10px;flex-wrap:wrap">
        <div><b>عندك مهمة لم تُكمل: ${esc(WIZARDS[w.id].title)}</b><p class="hint" style="margin:2px 0 0">توقفت عند الخطوة ${w.step + 1}${w.domain ? ' · ' + esc(w.domain) : ''}</p></div>
        <div class="row gap wrap"><button class="btn primary sm" type="button" id="wz-resume">استكمل</button><button class="btn ghost sm" type="button" id="wz-discard">ابدأ من جديد</button></div>
      </div></div>` : '';
    if (w && WIZARDS[w.id]) {
      $('#wz-resume').onclick = () => openWizard(w.id, { domain: w.domain, tpl: w.tpl });
      $('#wz-discard').onclick = () => { store.del('wiz'); renderHome(); };
    }
  }
  const mini = $('#home-case-mini');
  if (mini) {
    const l = store.get('cases', []);
    mini.innerHTML = l.length ? `<p class="hint">${l.length} سجلًا · آخرها ${esc(CASE_LABEL[l[0].type] || l[0].type)} (${esc(fmtDate(l[0].ts))})</p>` : '<p class="hint">لا سجلات بعد.</p>';
  }
}
ON_SHOW.home = renderHome;
ON_SHOW.task = () => renderWizard();
(function initWiz() {
  try { renderHome(); } catch (e) {}
  $$('#nav a[data-wizard]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    openWizard(a.dataset.wizard);
    const side = document.querySelector('.side');
    if (side && window.innerWidth < 980) { side.classList.remove('open'); const sc = $('#scrim'); if (sc) sc.hidden = true; }
  }));
})();

/* ============================================== OWNER-FACING READINESS */
function readinessScore(d) {
  let s = 0; const parts = [];
  const add = (w, ok, label) => { if (ok) s += w; parts.push({ w, ok, label }); };
  add(22, !!(d.spf && d.spf.found && d.spf.strict), 'SPF صارم');
  add(24, !!(d.dmarc && d.dmarc.found && d.dmarc.enforcing), 'DMARC منفّذ');
  add(14, (d.dkim || []).length > 0, 'DKIM');
  add(10, d.dnssec === true, 'DNSSEC');
  add(10, !!(d.crt && d.crt.ok && d.crt.count > 0), 'شهادة TLS');
  add(8, !!(d.wayback && d.wayback.ok && d.wayback.snapshot), 'أرشيف');
  add(6, (d.dns && d.dns.mx || []).length > 0, 'بريد يعمل');
  add(6, !(d.takeover || []).length, 'لا استيلاء على نطاقات فرعية');
  return { score: Math.min(100, s), parts };
}
const OWNER_ITEMS = {
  spf: { pri: 1, title: 'لا يوجد SPF صارم', why: 'أي خادم يستطيع إرسال بريد يظهر أنه من نطاقك، فيصل للعملاء والمتدربين باسمك.', step: 'أضف سجل TXT: v=spf1 include:<مزودك> -all، واحذف أي include لا تستخدمه.', effort: 'منخفض · 10 دقائق' },
  dmarc: { pri: 1, title: 'DMARC غير موجود أو غير منفّذ', why: 'بدون سياسة رفض، الرسائل المنتحلة باسمك تصل للوارد ولا أحد يوقفها.', step: 'أضف _dmarc: v=DMARC1; p=quarantine; rua=mailto:dmarc@نطاقك. ارفعها إلى p=reject بعد أسبوعين من مراجعة التقارير.', effort: 'منخفض · 15 دقيقة + متابعة أسبوعين' },
  dkim: { pri: 2, title: 'DKIM غير مفعّل', why: 'غياب التوقيع يجعل مصادقة رسائلك تعتمد على SPF وحده، وأي تحويل يكسرها.', step: 'فعّل DKIM من لوحة مزود البريد، وحدّد الـselector، وتأكد من ظهور p= في السجل.', effort: 'منخفض · 20 دقيقة' },
  dnssec: { pri: 3, title: 'DNSSEC غير مفعّل', why: 'التلاعب في سجلات DNS لا يُكتشف، وقد يوجّه زوارك إلى خادم آخر.', step: 'فعّل DNSSEC من مسجّل النطاق ثم أضف سجل DS عند مزود الـDNS.', effort: 'متوسط · 30 دقيقة' },
  cert: { pri: 2, title: 'لا شهادة TLS مسجلة', why: 'بدون شهادة سليمة يظهر تحذير للمتصفح، ويفقد الزائر الثقة فورًا.', step: 'أصدر شهادة من مزودك أو Let’s Encrypt، وفعّل التجديد التلقائي.', effort: 'منخفض · 10 دقائق' },
  archive: { pri: 4, title: 'لا أرشيف للموقع', why: 'بدون أرشيف لا تعرف كيف كان موقعك سابقًا، ولا تستطيع كشف تغيير غير مصرح به.', step: 'أضف الموقع إلى Wayback (يحفظ تلقائيًا)، واحتفظ بنسخة داخلية دورية.', effort: 'منخفض · 5 دقائق' },
  takeover: { pri: 1, title: 'نطاق فرعي على خدمة قابلة للاستيلاء', why: 'مهاجم يستطيع حجز الاسم على الخدمة نفسها ويستخدم نطاقك في التصيّد.', step: 'احذف سجلات CNAME غير المستخدمة، أو استعد الخدمة وأعد التحقق من الملكية.', effort: 'متوسط · 30 دقيقة' },
  newdomain: { pri: 2, title: 'نطاق جديد يحتاج بناء سمعة', why: 'النطاقات الجديدة تبدأ بسمعة منخفضة، ورسائلك قد تذهب للسبام حتى لو الإعداد سليم.', step: 'اضبط SPF وDKIM وDMARC من اليوم الأول، أرسل بحجم صغير ثابت، وراقب تقارير DMARC.', effort: 'متوسط · مستمر أول ٣ أشهر' },
  olddomain: { pri: 3, title: 'نطاق قديم يحتاج تنظيفًا', why: 'النطاقات القديمة تتراكم فيها نطاقات فرعية منسية وشهادات منتهية وسجلات لا يعرفها أحد.', step: 'اجرد كل سجلات DNS والشهادات، واحذف ما لا تستخدمه، وأعد إصدار الشهادات القريبة من الانتهاء.', effort: 'مرتفع · نصف يوم' },
  mx: { pri: 3, title: 'لا سجل MX', why: 'لو كنت تستقبل بريدًا فهذا خلل، ولو لا تستقبله فوجوده يمنع إساءة استخدام الاسم.', step: 'اضبط MX لمزودك أو أضف سجل null MX (0 .) إن لم تستخدم البريد.', effort: 'منخفض · 10 دقائق' }
};
function ownerAdvice(d) {
  const items = [];
  const push = (key) => { if (OWNER_ITEMS[key] && !items.some((x) => x.key === key)) items.push({ key, ...OWNER_ITEMS[key] }); };
  if (!(d.spf && d.spf.found && d.spf.strict)) push('spf');
  if (!(d.dmarc && d.dmarc.found && d.dmarc.enforcing)) push('dmarc');
  if (!(d.dkim || []).length) push('dkim');
  if ((d.takeover || []).length) push('takeover');
  if (!(d.crt && d.crt.ok && d.crt.count > 0)) push('cert');
  if (d.dnssec !== true) push('dnssec');
  if (!(d.dns && d.dns.mx || []).length) push('mx');
  if (!(d.wayback && d.wayback.ok && d.wayback.snapshot)) push('archive');
  const age = d.rdap && d.rdap.ok && d.rdap.created ? daysBetween(d.rdap.created, nowISO()) : null;
  if (age != null && age < 365) push('newdomain');
  if (age != null && age > 365 * 5) push('olddomain');
  items.sort((a, b) => a.pri - b.pri);
  return items.slice(0, 6);
}
function ownerSection(d) {
  const items = ownerAdvice(d);
  const age = d.rdap && d.rdap.ok && d.rdap.created ? daysBetween(d.rdap.created, nowISO()) : null;
  const ageLine = age == null ? 'عمر النطاق غير معروف، فابدأ بالإعدادات الأساسية ثم راقب.'
    : age < 365 ? `عمر النطاق ${age} يومًا: سمعة جديدة، فالإعداد الصحيح من البداية أهم من أي تحسين لاحق.`
    : age > 365 * 5 ? `عمر النطاق ${age} يومًا: نطاق قديم، فأكبر خطر هو السجلات والشهادات المنسية.`
    : `عمر النطاق ${age} يومًا: راجع الإعدادات ثم راقب التغييرات الدورية.`;
  const rows = items.length ? items.map((it, i) => `<div class="pri"><div class="pri-n">${i + 1}</div><div class="pri-b">
      <b>${esc(it.title)}</b>
      <p>${esc(it.why)}</p>
      <p style="color:var(--teal-d);font-weight:700;margin-top:4px">الخطوة: ${esc(it.step)}</p>
      <p class="tiny">الجهد: ${esc(it.effort)}</p></div></div>`).join('')
    : '<p class="sec-empty">الإعدادات الأساسية سليمة. الأولوية الآن: مراقبة التغييرات وتحديث الشهادات.</p>';
  return secBlock('لو أنت صاحب الموقع', `<p class="sec-note">${esc(ageLine)}</p>${rows}`);
}
function readinessCard(d) {
  const r = readinessScore(d);
  const cls = r.score >= 75 ? 'ok' : r.score >= 45 ? 'warn' : 'bad';
  return `<div class="card">
    <div class="score-head">${ringHTML(r.score, cls, 'جاهزية')}
      <div class="score-copy"><h2>جاهزية الموقع</h2>
        <p class="verdict ${cls}">${r.score >= 75 ? 'جاهز' : r.score >= 45 ? 'ناقص' : 'غير جاهز'}</p>
        <p class="hint">درجة مستقلة عن درجة الخطر: تقيس جاهزيتك أنت كصاحب موقع (بريد، شهادة، DNSSEC، أرشيف).</p>
        <div class="row gap wrap">${r.parts.map((p) => `<span class="badge ${p.ok ? 'ok' : 'neutral'}">${p.ok ? '' : '−'}${p.w}/${p.w} ${esc(p.label)}</span>`).join(' ')}</div>
      </div></div></div>`;
}
(function hookOwner() {
  const origDomain = renderDomainSections;
  renderDomainSections = function (box, d) {
    origDomain(box, d);
    box.appendChild(htmlToEl(ownerSection(d)));
  };
  const origScan = renderScanResult;
  renderScanResult = function (res) {
    origScan(res);
    if (res.kind === 'domain') {
      const box = $('#scan-result');
      const bar = box.querySelector('.row.no-print');
      const card = htmlToEl(readinessCard(res));
      if (bar) box.insertBefore(card, bar); else box.appendChild(card);
    }
  };
  const origSite = renderSiteAudit;
  renderSiteAudit = function (r) {
    origSite(r);
    const box = $(SITE_TARGET);
    const items = r.findings.length ? r.findings.map((f, i) => `<div class="pri"><div class="pri-n">${i + 1}</div><div class="pri-b"><b>${esc(f.title)}</b><p>${esc(f.why)}</p><p style="color:var(--teal-d);font-weight:700;margin-top:4px">الخطوة: ${esc(f.fix)}</p><p class="tiny">الجهد: ${f.pri === 1 ? 'منخفض · ابدأ اليوم' : f.pri === 2 ? 'متوسط · هذا الأسبوع' : 'منخفض · عند الفرصة'}</p></div></div>`).join('') : '<p class="sec-empty">لا بنود تحتاج إصلاحًا في هذا الفحص.</p>';
    box.appendChild(htmlToEl(secBlock('لو أنت صاحب الموقع', items)));
  };
  // spoof section heading is already owner-oriented
  try { renderHome(); renderRoute(); } catch (e) {}
})();

/* ================================================== COST OF MISSING SECURITY */
(function initCost() {
  const go = $('#c-go'); if (!go) return;
  const calc = () => {
    const emp = Math.max(1, Number($('#c-emp').value || 20));
    const rate = Math.max(1, Number($('#c-rate').value || 80));
    const hours = Math.max(1, Number($('#c-hours').value || 6));
    const prob = Math.min(100, Math.max(1, Number($('#c-prob').value || 35))) / 100;
    const resp = Math.max(0, Number($('#c-resp').value || 0));
    const downtime = emp * hours * rate;
    const annualDowntime = Math.round(downtime * prob);
    const annualResp = Math.round(resp * prob);
    const churn = Math.round(annualDowntime * 0.15);
    const total = annualDowntime + annualResp + churn;
    const fmt = (n) => n.toLocaleString('ar-EG-u-nu-latn') + ' ج.م';
    $('#c-out').innerHTML = `<div class="score-head">
        <div class="score-copy"><h3 style="font-size:15px;margin:0 0 4px">الخسارة السنوية المتوقعة</h3>
          <p class="verdict warn" style="font-size:26px;margin:0">${fmt(total)}</p>
          <p class="hint">تعطل: ${fmt(annualDowntime)} · استجابة: ${fmt(annualResp)} · فقدان عملاء تقديري (15%): ${fmt(churn)}</p>
          <p class="hint">لو إجراء وقائي بكلفة أقل من ${fmt(Math.round(total * 0.5))} يقلل الاحتمال إلى النصف، فهو مربح بمقاييس هذا التقدير.</p>
        </div></div>
      <p class="tiny mt-s">النموذج افتراضي: ساعات التعطل × أجر الساعة × احتمال الحادث، مضافًا إليها الاستجابة وفقدان عملاء تقديري. ليس تنبؤًا، بل ترتيب حجم يساعد في المقارنة.</p>`;
  };
  go.addEventListener('click', calc);
  calc();
})();

/* ================================================ NAV DRAWER + PWA INSTALL */
(function initShell() {
  const side = document.querySelector('.side');
  const btn = $('#menu-btn');
  const scrim = $('#scrim');
  const close = () => {
    if (!side) return;
    side.classList.remove('open');
    if (scrim) scrim.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  };
  if (btn && side) {
    btn.addEventListener('click', () => {
      const open = side.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (scrim) scrim.hidden = !open;
    });
  }
  if (scrim) scrim.addEventListener('click', close);
  $$('#nav a').forEach((a) => a.addEventListener('click', () => { if (window.innerWidth < 980) close(); }));

  // open the group that holds the active view
  const syncGroups = () => {
    const active = document.querySelector('#nav a[aria-current="page"]');
    $$('.grp').forEach((g) => {
      const has = g.querySelector('a[aria-current="page"]');
      if (has && !g.open) g.open = true;
      if (!has && g.querySelector('a') && g !== active?.closest('.grp') && g.open && !g.dataset.userOpen) g.open = false;
    });
    if (active && active.closest('.grp')) active.closest('.grp').open = true;
  };
  $$('.grp > summary').forEach((s) => s.addEventListener('click', () => { s.parentElement.dataset.userOpen = '1'; }));
  const origRoute = renderRoute;
  renderRoute = function () { origRoute(); try { syncGroups(); } catch (e) {} };

  // install prompt
  let deferred = null;
  const ib = $('#install-btn');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferred = e;
    if (ib) { ib.hidden = false; }
  });
  if (ib) ib.addEventListener('click', async () => {
    if (!deferred) { toast('التثبيت متاح من قائمة المتصفح: إضافة إلى الشاشة الرئيسية'); return; }
    deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null; ib.hidden = true;
    toast(outcome === 'accepted' ? 'تم تثبيت درع' : 'لم يتم التثبيت');
  });
  window.addEventListener('appinstalled', () => { if (ib) ib.hidden = true; });
})();
