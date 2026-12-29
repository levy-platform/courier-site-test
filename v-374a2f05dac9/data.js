'use strict';
/* What every screen reads. The shapes are in apps/site/CONTRACT.md.
   A day is a number, 20261225, and a month is a number, 202612, so they compare and sort as they are.
   Nothing here adds up money: every sum comes from the engine (the app's own rules) inside S. */

const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const CO = { furn: 'פנטהאוז רהיטים', cont: 'פנטהאוז קונטרקט', basic: 'פנטהאוז בייסיק' };
const KEYS = ['furn', 'cont', 'basic'];
const KIND = { delivery: 'תעודת משלוח', order: 'הזמנה', transfer: 'העברה בין מחסנים', service: 'קריאת שירות' };
/* The marks of the mover's legend, by the names and in the order of the app: four types of a certificate, a payment that was not
   received, and an invoice that was asked for. MARK_CLASS is the look of each, the same on every screen. */
const MARK = { ...KIND, unpaid: 'לא שולם', asked: 'ביקש חשבונית' }, MARK_CLASS = { ...Object.fromEntries(Object.keys(KIND).map(k => [k, 'k-' + k])), unpaid: 'due', asked: 'asked' };
const markH = k => `<b class="mk ${MARK_CLASS[k]}">${MARK[k]}</b>`;
const METHODS = ['ביט', 'פייבוקס', 'העברה', 'אחר'];

/* [lon, lat, name] */
const CITY = {
  hadera: [34.919, 32.434, 'חדרה'], netanya: [34.862, 32.329, 'נתניה'], kadima: [34.913, 32.277, 'קדימה'],
  udim: [34.848, 32.268, 'אודים'], rishpon: [34.822, 32.2, 'רשפון'], herzliya: [34.843, 32.166, 'הרצליה'],
  raanana: [34.871, 32.184, 'רעננה'], kfarsaba: [34.907, 32.178, 'כפר סבא'], hod: [34.893, 32.15, 'הוד השרון'],
  ramhash: [34.84, 32.146, 'רמת השרון'], pt: [34.887, 32.087, 'פתח תקווה'], rosh: [34.957, 32.096, 'ראש העין'],
  tlv: [34.786, 32.08, 'תל אביב'], rg: [34.824, 32.07, 'רמת גן'], givat: [34.812, 32.064, 'גבעתיים'],
  bb: [34.836, 32.086, 'בני ברק'], ono: [34.857, 32.06, 'קריית אונו'], yehud: [34.89, 32.033, 'יהוד'],
  holon: [34.779, 32.016, 'חולון'], batyam: [34.757, 32.023, 'בת ים'], rishon: [34.789, 31.971, 'ראשון לציון'],
  nes: [34.798, 31.929, 'נס ציונה'], rehovot: [34.811, 31.894, 'רחובות'], yavne: [34.739, 31.878, 'יבנה'],
  lod: [34.895, 31.951, 'לוד'], ramla: [34.871, 31.929, 'רמלה'], shoham: [34.945, 32, 'שוהם'],
  modiin: [35.01, 31.898, 'מודיעין'],
};
const pad = n => String(n).padStart(2, '0');
const sum = a => a.reduce((x, y) => x + y, 0);
/* While the sums are locked (lock.js) the engine gives `true` in place of each: there is a sum, and it is hidden. Never add these up. */
const DOTS = '••••';
/* A sum in words: the sign or its name on either side (between two numbers both go: only one is the sum, and nobody knows which), also with the marks of direction between them, with spaces between the thousands and with a few numbers before one sign. The same as `_sum` in site_lock.dart */
const SUM = (() => {
  const GAP = '[\\s\\u200b-\\u200f\\u061c\\u202a-\\u202e\\u2060-\\u2069\\ufeff]*', NUM = '(?<!\\d)(?:\\d{1,3}(?:[^\\S\\r\\n]\\d{3}(?!\\d))+(?:\\.\\d+)?|\\d+(?:[,.]\\d+)*)', NUMS = `${NUM}(?:${GAP}(?:[-–−,/+*x×]|או|עד)${GAP}${NUM})*`;
  const SIGN = '(?:₪|[Nn][Ii][Ss]|[Ii][Ll][Ss])', WORD = `(?<![א-ת])ב?(?:ש[ "״“”׳'’.]{0,2}ח|שקל(?:ים)?)(?![א-ת])`;
  return new RegExp(`(?:[-−]${GAP})?(?:${SIGN}|${WORD})${GAP}[:=]?${GAP}[-−]?${GAP}${NUMS}|[-−]?${NUMS}${GAP}(?:(?:אלף|אלפים|[Kk])${GAP})?(?:[-−.(=:]+${GAP})?(?:${SIGN}|${WORD})(?:${GAP}[-−]?${GAP}${NUMS})?`, 'g');
})();
const fmt = n => n === true ? DOTS : (Math.round(n * 100) / 100).toLocaleString('en-US');
const nis = n => n === true ? DOTS : '₪' + fmt(n);
const hm = t => pad(Math.floor(t / 60) % 24) + ':' + pad(Math.round(t) % 60);
const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

/* ---- days and months ---- */
const dayNum = (y, m, d) => y * 10000 + m * 100 + d;
const dayY = d => Math.floor(d / 10000), dayM = d => Math.floor(d / 100) % 100, dayD = d => d % 100;
const monOf = d => Math.floor(d / 100);
const toDate = d => new Date(dayY(d), dayM(d) - 1, dayD(d));
const ofDate = t => dayNum(t.getFullYear(), t.getMonth() + 1, t.getDate());
const addDays = (d, n) => ofDate(new Date(dayY(d), dayM(d) - 1, dayD(d) + n));
const dayDiff = (a, b) => Math.round((Date.UTC(dayY(a), dayM(a) - 1, dayD(a)) - Date.UTC(dayY(b), dayM(b) - 1, dayD(b))) / 864e5);
const addMon = (m, n) => { const i = Math.floor(m / 100) * 12 + m % 100 - 1 + n; return Math.floor(i / 12) * 100 + i % 12 + 1; };
const daysIn = m => new Date(Math.floor(m / 100), m % 100, 0).getDate();
const monDays = m => [...Array(daysIn(m))].map((_, i) => m * 100 + i + 1);
const mname = m => MONTHS[m % 100 - 1];
const mtitle = m => mname(m) + ' ' + Math.floor(m / 100);
const wdi = d => toDate(d).getDay();
const wdL = d => 'אבגדהוש'[wdi(d)];
const dd = d => pad(dayD(d)) + '/' + pad(dayM(d)) + '/' + dayY(d);
const dshort = d => dayD(d) + '.' + dayM(d);
/* with the year when it is not this one: the site shows more than a year of days */
const dshortY = d => dshort(d) + (dayY(d) === dayY(TODAY) ? '' : '.' + dayY(d));
const dlong = d => 'יום ' + WEEKDAYS[wdi(d)] + ', ' + dshort(d) + '.' + dayY(d);

/* ---- S is the engine's last snapshot. Read it, never write to it: changes go through ENGINE.run ---- */
let S = ENGINE.snapshot(), TODAY = S.today ?? ofDate(new Date());
const PLACE = new Proxy({}, { get: (_, k) => S.places[k], has: (_, k) => k in S.places, ownKeys: () => Object.keys(S.places), getOwnPropertyDescriptor: (_, k) => ({ enumerable: true, configurable: true, value: S.places[k] }) });
function takeSnapshot() { S = ENGINE.snapshot(); TODAY = S.today ?? TODAY; }

const byId = id => S.d.find(x => x.id === id);
/* a customer whose name was erased is still a customer */
const who = x => x.name || (x.kind === 'transfer' ? KIND.transfer + (x.co ? ' · ' + CO[x.co] : '') : 'ללא שם');
/* the customer of a debt. The server writes «בלי שם» for one without a name, as the app's own debts have it. */
const debtName = x => { const s = byId(x.stop); return x.name && x.name !== 'בלי שם' ? x.name : s ? who(s) : 'ללא שם'; };
const live = x => x.done && !x.fail;
/* k: 'recv' is what private customers paid, a company key is what that company owes. when: a day or a month. */
const total = (k, when) => S.sums[when]?.[k] ?? 0;
const coTotal = when => S.sums[when]?.companies ?? 0;
const allTotal = when => S.sums[when]?.all ?? 0;
const dayTotal = allTotal;
/* the stops behind a sum, for a list or a count. Never add them up. One that failed is there when money was written for it. */
const inWhen = (x, when) => when > 999999 ? x.day === when : monOf(x.day) === when;
const parts = (k, when) => S.d.filter(x => x.done && inWhen(x, when) && (k === 'recv' ? x.got > 0 : x.cos[k] > 0));
const unpaid = () => S.debts;
const invDue = () => S.d.filter(x => live(x) && x.req && !x.sent).sort((a, b) => a.day - b.day);
const dayStops = day => S.d.filter(x => x.day === day);
const dayInfo = day => S.days[day];
/* days with a delivery that ended, or with a sum that was written in the tables. The engine says which, and every screen counts by it. */
const workDays = when => S.worked.filter(d => !when || d === when || monOf(d) === when);
/* a day whose money was only written in the tables */
const moneyDay = d => !dayStops(d).length && S.worked.includes(d);
const MONEY_DAY = 'סכום מהטבלאות';
const planDays = () => [...new Set(S.d.filter(x => isPlan(x.day)).map(x => x.day))].sort((a, b) => a - b);
const isPlan = day => { const i = S.days[day]; return i ? i.state === 'plan' || i.state === 'live' : day >= TODAY; };
const planOf = day => S.days[day] ?? { state: 'plan', order: [], wait: 0, ...S.newDay };

