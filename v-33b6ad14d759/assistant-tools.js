'use strict';
/* The closed list of what the assistant can look up. Every tool only reads. The model chooses a tool and words
   the answer; the figures come from the engine's snapshot (S), already written the way they appear on the screen.
   The same names are in supabase/functions/site-assistant/tools.ts, and the shape is in CONTRACT.md there.

   The sum of a day or a month is always the engine's (S.sums). Only a list that the engine has no sum for, such as
   the deliveries that fit a search, is added up here, from the engine's sum of each delivery. */

const AssistantTools = (() => {
  const MAX_ROWS = 40, MAX_MONTHS = 24;

  /* ---- words and dates. A day is 20261225 and a month 202612, as everywhere on the page ---- */
  const count = (n, one, many) => n === 1 ? one : n + ' ' + many;
  const nDel = n => count(n, 'אספקה אחת', 'אספקות');
  const nowM = () => monOf(TODAY);
  const monthName = m => Math.floor(m / 100) === dayY(TODAY) ? mname(m) : mtitle(m);
  const date = d => dshort(d) + (dayY(d) === dayY(TODAY) ? '' : '.' + dayY(d));
  const weekday = d => 'יום ' + WEEKDAYS[wdi(d)];
  /* agorot, so that a long sum stays exact */
  const add = list => list.reduce((a, b) => a + Math.round(b * 100), 0) / 100;

  class NotFound extends Error {}
  /* While the sums are locked no tool answers. A hidden sum is `true`, which would be added up as 1, and an order by sum, a
     percent or a count above a sum would give away what is hidden. The drawer is closed then too (assistant.js). */
  const SHUT = 'הסכומים נעולים. התשובה תגיע אחרי שמקלידים את הסיסמה לסכומים.';
  function wantMonth(s) {
    if (!s) return nowM();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) throw new NotFound('חודש כותבים YYYY-MM.');
    return +s.replace('-', '');
  }
  function wantDay(s) {
    const p = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''), day = p && dayNum(+p[1], +p[2], +p[3]);
    if (!p || ofDate(toDate(day)) !== day) throw new NotFound('תאריך כותבים YYYY-MM-DD, והוא חייב להיות קיים.');
    return day;
  }
  /* months that were not loaded are an error for the model, and never look empty */
  async function need(from, to = from) {
    const r = await ENGINE.ensure(from, to);
    if (!r.ok) throw new NotFound(r.message || 'הנתונים לא נטענו.');
    takeSnapshot();
  }

  /* ---- the engine's sums of one delivery ---- */
  const received = x => x.done ? x.got : 0;
  const owed = x => x.done && !x.paid ? S.debts.find(d => d.stop === x.id)?.amt ?? add([x.priv, -x.got]) : 0;
  const company = (x, k) => x.done ? k ? x.cos[k] ?? 0 : x.coAmt : 0;
  /* sums that are written on a stop that was not delivered yet */
  const expected = x => x.done ? 0 : x.priv;
  const expectedCompany = (x, k) => x.done ? 0 : k ? x.cos[k] ?? 0 : x.coAmt;
  const inMonth = m => S.d.filter(x => monOf(x.day) === m);
  /* the engine writes sums of 0 also for a month that has nothing in it */
  const hasMonth = m => Object.values(S.sums[m] ?? {}).some(Boolean) || inMonth(m).length > 0;

  /* ---- what the button under an answer opens ---- */
  const attr = o => Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
  /* cells of a table: rows and columns as the sheet counts them, where row 1 is the 1st of the month in «תזרים» */
  const xl = (f, m, r, c, r2, c2) => attr({ act: 'xl', f, m, sel: [r, c, r2, c2].join() });
  const link = {
    day: (day, stop) => attr({ act: 'day', day, stop }),
    page: (to, tab) => attr({ act: 'go', to, tab }),
    cash: (day, c, c2) => xl('cash', monOf(day), dayD(day), c, dayD(day), c2),
    received: m => xl('cash', m, 1, 2, daysIn(m), 2),
    companies: m => xl('cash', m, daysIn(m) + 1, 3, daysIn(m) + 1, 5),
    /* the figures were found, so a sheet that cannot say its row only opens at the top */
    invoice(x) { let row = 0; try { row = x && XL.rowOf(x.id); } catch (e) { console.error('assistant link', e); } row ||= 1; return xl('cust', x ? monOf(x.day) : nowM(), row, 6, row, 7); },
    methods: (m, n) => xl('cust', m, 1, 5, Math.max(1, n), 5),
  };

  const empty = (title, text) => ({ title, facts: { 'תוצאה': text }, rows: [], source: '' });
  const noMonth = m => {
    const open = S.coDebts.filter(c => c.month === m).map(c => c.amt);
    return empty(monthName(m), `אין אספקות רשומות ב${monthName(m)}.` + (open.length ? ` ידוע רק שעוד לא התקבלו מהחברות ${nis(add(open))} על ${monthName(m)}.` : ''));
  };
  /* what a month's sums still lack, or null when nothing is missing */
  function partial(m) {
    if (m > nowM()) return 'החודש עוד לא התחיל';
    if (m === nowM()) return 'החודש עוד רץ';
    const n = inMonth(m).filter(x => !x.done).length;
    return n ? `החודש נגמר, אבל ${count(n, 'לעצירה אחת', 'עצירות')} בלי רישום מסירה` : null;
  }

  /* ---- one delivery in one line ---- */
  const companies = x => KEYS.filter(k => x.cos[k] > 0);
  /* a transfer is called by its companies, and a stop can have several */
  const title = x => !x.name && x.kind === 'transfer' && companies(x).length > 1 ? KIND.transfer + ' · ' + companies(x).map(k => CO[k]).join(', ') : who(x);
  const toCompanies = (x, f) => companies(x).length > 1 ? companies(x).map(k => `${CO[k]} ${nis(f(x, k))}`).join(', ') : nis(f(x)) + ' לחברה';
  /* what the mover typed may hold a phone or the address, and those stay on the screen */
  const note = x => [x.addr, x.street].filter(Boolean).reduce((s, a) => s.replaceAll(a, '(כתובת)'), x.note ?? '').replace(/\+?\d(?:[\s().-]*\d){6,}/g, '(טלפון)');
  function state(x) {
    if (x.fail) return 'נכשלה';
    if (!x.done) return [x.day < TODAY ? 'לא נרשמה מסירה' : 'מתוכנן', expected(x) ? nis(expected(x)) : ''].filter(Boolean).join(' · ');
    const left = owed(x), got = received(x), out = [];
    if (got) out.push(nis(got) + (left ? ' · שולם' : ''));
    if (left) out.push(nis(left) + ' · לא שולם');
    if (!out.length && company(x)) out.push(toCompanies(x, company));
    return out.join(', ') || 'בלי סכום';
  }

  /* a sum that was typed over in the tables and belongs to no delivery: what the total has and the rows do not */
  const loose = (k, days) => add(days.flatMap(d => [total(k, d), ...dayStops(d).map(x => k === 'recv' ? -received(x) : -company(x, k))]));
  const looseFacts = (keys, days) => {
    const list = keys.map(k => [k, loose(k, days)]).filter(([, v]) => v).map(([k, v]) => `${k === 'recv' ? 'התקבל מלקוחות' : CO[k]}: ${nis(v)}`);
    return list.length ? { [LOOSE]: list } : {};
  };
  const LOOSE = 'נכתב בטבלה בלי אספקה, ולא נספר כאן';

  function summary(m) {
    const all = inMonth(m), lv = all.filter(live), days = workDays(m).length;
    return {
      deliveries: lv.length, days, recv: total('recv', m), companies: coTotal(m), all: allTotal(m), paid: lv.filter(x => received(x) > 0).length,
      failed: all.filter(x => x.done && x.fail).length,
      owed: add(lv.map(owed)),
      perDay: days ? Math.round(lv.length / days * 10) / 10 : 0,
      perDelivery: lv.length ? Math.round(allTotal(m) / lv.length) : 0,
      perWorkDay: days ? Math.round(allTotal(m) / days) : 0,
      planned: all.filter(x => !x.done).length,
    };
  }

  /* the hours of a day in its order, as the day's own screen has them: null after a place that was not located */
  function hoursOf(day, p) {
    const t = timesFor(day, p.order), at = new Map(t.legs.map(l => [l.id, l]));
    return { at, finish: t.finish, rough: t.rough, are: t.are, kms: t.whole ? t.kms : 0, lost: t.finish == null || t.legs.some(l => l.arr == null), dep: t.dep };
  }
  const hour = (t, rough) => t == null ? 'לא ידוע' : hourT(t, rough);
  /* why the hours are an estimate. The model is told to say «בערך» of what is called «הערכה» */
  const estimate = ({ is, at }) => is === 'old' ? `הערכה. הן חושבו ב-${whenT(at)}, והפקקים אולי השתנו` : is === 'part' ? 'חלקן הערכה, אלה עם ≈: Google לא החזיר את כל הזמנים'
    : is === 'changed' ? 'הערכה. המסלול השתנה אחרי החישוב האחרון' : is === 'order' ? 'הערכה. הסדר הזה עוד לא חושב' : 'הערכה לפי מרחק, בלי הפקקים';
  const PRESS = '. במסך היום אפשר ללחוץ «חשב זמנים»';
  function dayResult(day) {
    const ds = dayStops(day), when = `${weekday(day)}, ${date(day)}`, past = day < TODAY, wait = dayInfo(day)?.wait;
    if (!ds.length && !dayTotal(day)) {
      return past ? { ...empty(when, `אין אספקות רשומות ב-${date(day)}.` + (wait ? ` ${count(wait, 'תעודה אחת מחכה', 'תעודות מחכות')} לאישור.` : '')), source: 'לפי «תזרים»: השורה של אותו יום ריקה', link: ['הצג בטבלה', link.cash(day, 0, 5)] }
        : { ...empty(when, `אין עדיין עצירות ל-${date(day)}.` + (wait ? ` ${count(wait, 'תעודה אחת מחכה', 'תעודות מחכות')} לאישור.` : '')), source: 'לפי תכנון הימים', link: ['פתח את היום', link.day(day)] };
    }
    if (!ds.length || ds.some(x => x.done)) {
      const list = [...ds].sort((a, b) => b.done - a.done || a.t - b.t);
      return {
        title: when,
        facts: {
          'עצירות': ds.length, 'נמסרו': ds.filter(live).length, 'נכשלו': ds.filter(x => x.fail).length,
          'עוד לא נמסרו': ds.filter(x => !x.done).length,
          'התקבל מלקוחות': nis(total('recv', day)), 'נרשם לחברות': nis(coTotal(day)),
          'לקוחות עוד לא שילמו': nis(add(ds.map(owed))), 'ביחד': nis(dayTotal(day)),
        },
        rows: list.map(x => ({ label: title(x), value: state(x) })),
        source: `לפי «תזרים»: השורה של ${date(day)}`, link: ['הצג בטבלה', link.cash(day, 2, 5)],
      };
    }
    const expects = { 'צפוי מלקוחות': nis(add(ds.map(x => expected(x)))), 'צפוי מהחברות': nis(add(ds.map(x => expectedCompany(x)))) };
    if (past) {
      return {
        title: when + ' · לא נרשמו מסירות', facts: { 'עצירות': ds.length, 'שים לב': 'היום עבר ולא נרשמו בו מסירות, ולכן הסכומים לא נספרו', ...expects },
        rows: ds.map(x => ({ label: title(x) + (x.city ? ', ' + x.city : ''), value: state(x) })),
        source: 'לפי תכנון הימים', link: ['פתח את היום', link.day(day)],
      };
    }
    const p = planOf(day), t = hoursOf(day, p);
    return {
      title: when + ' · מתוכנן',
      facts: {
        'עצירות': ds.length, 'יציאה': hm(t.dep) + (t.dep === toMin(p.dep) ? '' : ` (השעה ${p.dep} כבר עברה, ולכן נספר מעכשיו)`), 'יוצאים מ': /^start-/.test(p.start) ? 'כתובת אחרת, שנבחרה ליום הזה' : PLACE[p.start]?.name ?? 'לא נקבע', 'סיום משוער': hour(t.finish, t.rough),
        ...(t.kms ? { 'ק״מ בערך': t.kms } : {}),
        ...(/exact|typed/.test(t.are.is) ? {} : { 'השעות': estimate(t.are) + (/changed|order|never/.test(t.are.is) ? PRESS : '') }),
        ...(t.lost ? { 'שים לב': 'יש מקום שלא אותר, ולכן אין שעה לעצירות שמשם והלאה' } : {}),
        ...expects,
        ...(dayTotal(day) ? { 'כבר נכתב בטבלה ליום הזה': nis(dayTotal(day)) } : {}),
        ...(wait ? { 'תעודות שמחכות לאישור': wait } : {}),
      },
      rows: [...t.at].map(([id, l], i) => { const x = byId(id); return { label: `${i + 1} · ${title(x)}${x.city ? ', ' + x.city : ''}`, value: l.arr == null ? 'אין שעה' : hourT(l.arr, l.rough) }; }),
      source: 'לפי תכנון היום, בסדר העצירות של עכשיו', link: ['פתח את תכנון היום', link.day(day)],
    };
  }

  /* the days a search covers. Without dates: a year back, and the days that are planned */
  async function range(from, to) {
    const a = from ? wantDay(from) : 0, b = to ? wantDay(to) : 0;
    if (a && b && a > b) throw new NotFound('התאריך הראשון מאוחר מהאחרון.');
    const m1 = a ? monOf(a) : b ? addMon(monOf(b), -12) : addMon(nowM(), -12);
    const m2 = b ? monOf(b) : a > addMon(nowM(), 2) * 100 ? monOf(a) : addMon(nowM(), 2);
    if (addMon(m1, MAX_MONTHS) < m2) throw new NotFound(`אפשר לחפש עד ${MAX_MONTHS} חודשים בכל פעם.`);
    await need(m1, m2);
    return { a: a || m1 * 100 + 1, b: b || m2 * 100 + daysIn(m2), note: { 'טווח החיפוש': `${date(a || m1 * 100 + 1)} עד ${date(b || m2 * 100 + daysIn(m2))}` } };
  }
  const within = ({ a, b }) => S.d.filter(x => x.day >= a && x.day <= b).sort((x, y) => x.day - y.day || x.t - y.t);
  function sums(list, k) {
    const n = f => list.filter(f).length, money = f => nis(add(list.map(x => f(x, k)))), planned = n(x => !x.done);
    return {
      'עצירות': list.length, 'נמסרו': n(live), 'נכשלו': n(x => x.done && x.fail), 'מתוכננות': planned,
      'התקבל מלקוחות': money(received), 'לקוחות עוד לא שילמו': money(owed), [k ? 'נרשם לחברה' : 'נרשם לחברות']: money(company),
      ...(planned ? { 'צפוי מלקוחות בעצירות המתוכננות': money(expected), 'צפוי מהחברות בעצירות המתוכננות': money(expectedCompany) } : {}),
    };
  }
  /* a sum over several months is also said month by month, so that nobody takes it for the sum of one */
  function byMonth(list, k) {
    const months = [...new Set(list.map(x => monOf(x.day)))];
    if (months.length < 2) return {};
    return { 'לפי חודשים': months.map(m => {
      const own = list.filter(x => monOf(x.day) === m), money = f => add(own.map(x => f(x, k)));
      const said = [[k ? '' : 'מלקוחות', k ? 0 : money(received)], [k ? 'לחברה' : 'לחברות', money(company)]].filter(([, v]) => v).map(([w, v]) => `${nis(v)} ${w}`);
      return [`${monthName(m)}: ${count(own.length, 'עצירה אחת', 'עצירות')}`, ...said].join(', ');
    }) };
  }
  const line = x => ({ label: [title(x), date(x.day), x.city].filter(Boolean).join(' · '), value: state(x) });
  const companyLine = k => x => ({
    ...line(x),
    value: x.fail ? 'נכשלה' : x.done ? nis(company(x, k)) + ' לחברה' : `מתוכנן · ${nis(expectedCompany(x, k))} לחברה`,
  });

  /* amt is what is left. Beside what was received it has to say so, or it reads as the whole sum */
  const owes = d => d.got ? `נשארו ${nis(d.amt)} · התקבלו ${nis(d.got)}` : nis(d.amt);

  const RUN = {
    async unpaid_customers({ min_amount }) {
      const list = unpaid().filter(u => u.amt >= min_amount);
      return {
        title: min_amount > 0 ? `חובות של ${nis(min_amount)} ומעלה` : 'לקוחות שעוד לא שילמו',
        facts: { 'חובות': list.length, 'לקוחות': new Set(list.map(u => u.name + '|' + u.phone)).size, 'ביחד': nis(add(list.map(u => u.amt))) },
        rows: list.map(u => ({ label: `${u.name} · ${date(u.day)}`, value: owes(u) })),
        source: 'לפי «לקוחות»: הסכומים שמסומנים «לא שולם»', link: ['פתח בגבייה', link.page('collect', 'cust')],
      };
    },
    async invoices_to_send() {
      const when = await range('', ''), list = within(when).filter(x => live(x) && x.req && !x.sent);
      return {
        title: 'חשבוניות שמחכות', facts: { 'לקוחות שביקשו חשבונית והיא לא נשלחה': list.length, ...when.note },
        rows: list.map(x => ({ label: `${who(x)} · ${date(x.day)}`, value: x.no ? 'מס׳ ' + x.no : 'עוד בלי מספר' })),
        source: 'לפי «לקוחות»: «חש׳» בתכלת, ו«נשלח» ריק', link: ['הצג בטבלה', link.invoice(list[0])],
      };
    },
    async companies_month({ month }) {
      const m = wantMonth(month);
      await need(m);
      const late = S.coDebts.filter(c => c.month !== m), mine = S.coDebts.filter(c => c.month === m);
      const older = {
        'חודשים אחרים שהסתיימו ועוד לא התקבלו': late.length ? late.map(c => `${CO[c.co]}, ${monthName(c.month)}: ${owes(c)}`) : 'אין',
        /* the month that still runs is not in «גבייה» yet, and that is not the same as nothing */
        ...(m !== nowM() && coTotal(nowM()) > 0 ? { [`${monthName(nowM())}, שעוד רץ`]: `נרשמו עד עכשיו ${nis(coTotal(nowM()))}, לגבייה אחרי סוף החודש` } : {}),
      };
      if (!hasMonth(m)) {
        /* only what is still open is known here, and the rest must not look like zero */
        return !mine.length ? noMonth(m) : {
          title: 'עוד לא התקבל · ' + monthName(m), facts: { 'חודש': monthName(m), 'עוד לא התקבל': nis(add(mine.map(c => c.amt))), 'שים לב': 'הסכום המלא של החודש לא נמצא כאן, רק מה שעוד לא התקבל', ...older },
          rows: mine.map(c => ({ label: CO[c.co], value: owes(c) })), source: 'לפי «גבייה»: חודשים שעוד לא התקבלו', link: ['פתח בגבייה', link.page('collect', 'co')],
        };
      }
      return {
        title: 'שלוש החברות · ' + monthName(m),
        facts: {
          'חודש': monthName(m), 'חברות': KEYS.length, 'נרשם על החודש, ביחד': nis(coTotal(m)),
          ...(mine.length ? { 'מזה עוד לא התקבל': nis(add(mine.map(c => c.amt))) } : {}),
          'מצב': m >= nowM() ? partial(m) + ', והסכום נגבה אחרי סופו' : mine.length ? 'עוד לא התקבל: ' + mine.map(c => `${CO[c.co]}, ${owes(c)}`).join('; ') : `אין ב«גבייה» סכום פתוח על ${monthName(m)}`,
          ...older,
        },
        rows: KEYS.map(k => ({ label: CO[k], value: nis(total(k, m)) })),
        source: `לפי «תזרים»: שורת הסיכום של ${monthName(m)}${late.length ? ', ולפי «גבייה» על חודשים אחרים' : ''}`, link: ['הצג בטבלה', link.companies(m)],
      };
    },
    async best_days({ month, limit, weakest }) {
      const m = wantMonth(month);
      await need(m);
      const all = monDays(m).filter(d => dayTotal(d) > 0).sort((a, b) => (weakest ? -1 : 1) * (dayTotal(b) - dayTotal(a))), list = all.slice(0, limit), top = list[0], what = weakest ? 'הימים החלשים' : 'הימים החזקים';
      if (!top) return empty(what + ' · ' + monthName(m), `אין יום עם סכום ב${monthName(m)}.`);
      const same = all.filter(d => d !== top && dayTotal(d) === dayTotal(top));
      return {
        title: what + ' · ' + monthName(m),
        facts: { 'ימים ברשימה': list.length, [weakest ? 'היום החלש' : 'היום החזק']: `${weekday(top)}, ${date(top)}`, 'סכום': nis(dayTotal(top)), 'עצירות באותו יום': dayStops(top).length, ...(same.length ? { 'אותו סכום בדיוק גם ב': same.map(d => `${weekday(d)}, ${date(d)}`) } : {}), 'שים לב': 'רק ימים שיש בהם סכום' },
        rows: list.map(d => ({ label: `${date(d)} · ${weekday(d)}`, value: nis(dayTotal(d)) })),
        source: 'לפי «תזרים»: סכום כל שורה, לקוחות וחברות יחד', link: ['הצג בטבלה', link.cash(top, 2, 5)],
      };
    },
    async day(input) {
      const day = wantDay(input.date);
      await need(monOf(day));
      return dayResult(day);
    },
    async next_planned_day() {
      await need(nowM(), addMon(nowM(), 2));
      const next = Math.min(...S.d.filter(x => !x.done && x.day >= TODAY).map(x => x.day));
      return next < Infinity ? dayResult(next) : { ...empty('היום המתוכנן הבא', `אין יום מתוכנן עם עצירות עד סוף ${mtitle(addMon(nowM(), 2))}.`), source: 'לפי תכנון הימים', link: ['פתח את היומן', link.page('calendar')] };
    },
    async cities({ month }) {
      const m = wantMonth(month), by = new Map();
      await need(m);
      for (const x of inMonth(m).filter(live)) by.set(x.city || 'בלי עיר', (by.get(x.city || 'בלי עיר') || 0) + 1);
      if (!by.size) return empty('ערים · ' + monthName(m), `אין אספקות ב${monthName(m)}.`);
      const list = [...by].sort((a, b) => b[1] - a[1]);
      return {
        title: 'ערים · ' + monthName(m), facts: { 'ערים': list.length, 'הכי הרבה': list.filter(c => c[1] === list[0][1]).map(c => c[0]), 'אספקות שם': list[0][1] },
        rows: list.map(([c, n]) => ({ label: c, value: nDel(n) })), drawn: 5,
        source: 'לפי הכתובות של האספקות שהסתיימו', link: ['פתח בנתונים', link.page('data')],
      };
    },
    async payment_methods({ month }) {
      const m = wantMonth(month), by = {};
      await need(m);
      if (!hasMonth(m)) return noMonth(m);
      const paid = inMonth(m).filter(x => received(x) > 0);
      if (!paid.length && !total('recv', m)) return empty('שיטות תשלום · ' + monthName(m), `לא התקבל תשלום מלקוח ב${monthName(m)}.`);
      for (const x of paid) (by[x.method || 'לא צוין'] ||= []).push(received(x));
      const extra = loose('recv', monDays(m));
      const list = Object.entries(by).map(([k, v]) => [k, add(v), v.length]).sort((a, b) => b[1] - a[1]);
      return {
        title: 'שיטות תשלום · ' + monthName(m), facts: { 'התקבל מלקוחות': nis(total('recv', m)), ...(extra ? { 'נכתב בטבלה בלי אספקה': nis(extra) } : {}), 'אספקות לכל שיטה': list.map(([k, , n]) => `${k}: ${n}`) },
        rows: [...list.map(([k, v]) => ({ label: k, value: nis(v) })), ...(extra ? [{ label: 'נכתב בטבלה בלי אספקה', value: nis(extra) }] : [])],
        source: 'לפי «לקוחות»: העמודה «תשלום»', link: ['הצג בטבלה', link.methods(m, paid.length)],
      };
    },
    async failed_deliveries({ month }) {
      const m = wantMonth(month);
      await need(m);
      if (!hasMonth(m)) return noMonth(m);
      const list = inMonth(m).filter(x => x.done && x.fail).sort((a, b) => a.day - b.day);
      return {
        title: 'אספקות שנכשלו · ' + monthName(m), facts: { 'נכשלו': list.length },
        rows: list.map(x => ({ label: `${title(x)} · ${date(x.day)}`, value: note(x) || 'בלי סיבה' })),
        source: 'לפי שאלון המסירה של כל עצירה', link: ['פתח ב«ימים שעברו»', link.page('history')],
      };
    },
    async month_summary({ month }) {
      const m = wantMonth(month);
      await need(m);
      if (!hasMonth(m)) return noMonth(m);
      const s = summary(m);
      return {
        title: 'סיכום · ' + monthName(m),
        facts: { 'חודש': monthName(m), 'מצב': partial(m) ?? 'חודש שלם', ...(s.planned ? { 'עצירות בלי מסירה': s.planned } : {}), 'חלק החברות מהסכום': s.all ? percent(s.companies / s.all) : 'אין' },
        rows: [
          { label: 'אספקות', value: String(s.deliveries) }, { label: 'ימי עבודה', value: String(s.days) },
          { label: 'אספקות ליום בממוצע', value: String(s.perDay) }, { label: 'הכנסה ממוצעת לאספקה', value: nis(s.perDelivery) }, { label: 'הכנסה ממוצעת ליום עבודה', value: nis(s.perWorkDay) },
          { label: 'התקבל מלקוחות', value: nis(s.recv) }, { label: 'אספקות שהתקבל עליהן כסף מהלקוח', value: String(s.paid) },
          { label: 'נרשם לחברות, לגבייה אחרי סוף החודש', value: nis(s.companies) },
          { label: 'לקוחות וחברות ביחד', value: nis(s.all) }, { label: 'לקוחות עוד לא שילמו', value: nis(s.owed) },
          { label: 'אספקות שנכשלו', value: String(s.failed) },
        ],
        source: 'לפי «תזרים» ו«פירוט»', link: ['הצג בטבלה', link.received(m)],
      };
    },
    async compare_months({ month_a, month_b }) {
      const a = wantMonth(month_a), b = wantMonth(month_b);
      if (a === b) return empty('השוואת חודשים', 'זה אותו חודש.');
      await need(a);
      await need(b);
      for (const m of [a, b]) if (!hasMonth(m)) return noMonth(m);
      const x = summary(a), y = summary(b), na = monthName(a), nb = monthName(b);
      const row = (label, p, q, show) => {
        const d = add([q, -p]);
        return { label, value: `${show(p)} ← ${show(q)}`, change: d === 0 ? 'בלי שינוי' : `${d > 0 ? 'יותר' : 'פחות'} ב${nb}: ${show(Math.abs(d))}${p ? ` (${Math.round(Math.abs(d) / p * 100)}%)` : ''}` };
      };
      return {
        title: `${na} ← ${nb}`,
        facts: { 'מ': na, 'אל': nb, ...(partial(a) || partial(b) ? { 'שים לב': [a, b].filter(partial).map(m => `${monthName(m)}: ${partial(m)}`).join('; ') + '. לכן ההשוואה חלקית' } : {}) },
        rows: [
          row('לקוחות וחברות ביחד', x.all, y.all, nis), row('התקבל מלקוחות', x.recv, y.recv, nis),
          ...KEYS.map(k => row(CO[k], total(k, a), total(k, b), nis)),
          row('אספקות', x.deliveries, y.deliveries, String), row('ימי עבודה', x.days, y.days, String), row('הכנסה ממוצעת לאספקה', x.perDelivery, y.perDelivery, nis),
        ],
        source: 'לפי «תזרים» של שני החודשים', link: ['פתח בנתונים', link.page('data')],
      };
    },
    async customer({ name }) {
      const words = clean(name).split(' ').filter(Boolean);
      if (!words.length) throw new NotFound('חסר שם.');
      const when = await range('', ''), all = within(when).filter(x => x.name && words.every(w => clean(x.name).includes(w)));
      const same = all.filter(x => clean(x.name) === clean(name)), list = same.length ? same : all;
      if (!list.length) return { title: name, facts: { 'תוצאה': `לא נמצא לקוח בשם «${name}».`, ...when.note }, rows: [], source: '' };
      /* the same name in two spellings is one customer */
      const names = [...new Map(list.map(x => [clean(x.name), x.name])).values()];
      if (names.length > 1) {
        return {
          title: 'כמה לקוחות מתאימים', facts: { 'לקוחות מתאימים': names.length },
          rows: names.map(n => { const own = list.filter(x => clean(x.name) === clean(n)); return { label: n, value: own.length === 1 ? date(own[0].day) : nDel(own.length) }; }),
          source: 'לפי «לקוחות» ותכנון הימים', link: ['פתח ב«ימים שעברו»', link.page('history')],
        };
      }
      const last = list[list.length - 1], asked = list.filter(x => x.req);
      return {
        title: names[0],
        facts: {
          'שם': names[0], ...sums(list), ...byMonth(list),
          'חשבונית': !asked.length ? 'לא ביקשו' : asked.map(x => `${date(x.day)}: ${x.sent ? 'נשלחה' : 'ביקשו, ועוד לא נשלחה'}${x.no ? ' (מס׳ ' + x.no + ')' : ''}`),
          'שיטת תשלום': [...new Set(list.map(x => x.method).filter(Boolean))].join(', ') || 'לא נרשמה', ...when.note,
        },
        /* the street is for the screen only */
        rows: list.map(x => ({ label: [date(x.day), x.city].filter(Boolean).join(' · '), seen: `${date(x.day)} · ${x.addr}`, value: state(x) + (received(x) && !owed(x) ? ' · שולם' : '') })),
        source: 'לפי «לקוחות» ותכנון הימים', link: ['פתח את האספקה', link.day(last.day, last.id)],
      };
    },
    async find_deliveries({ from, to, text, company: k, status }) {
      const when = await range(from, to), words = clean(text).split(' ').filter(Boolean);
      const is = { done: live, planned: x => !x.done, failed: x => x.done && x.fail, unpaid: x => owed(x) > 0 }[status] || (() => true);
      const pool = within(when).filter(x => is(x) && (!k || x.co === k || x.cos[k] > 0));
      const hay = x => clean([title(x), x.addr, x.city, x.cert, x.note, KIND[x.kind]].join(' '));
      /* whole words first, so that the city יהוד does not bring בן יהודה street */
      const whole = pool.filter(x => { const own = hay(x).split(' '); return words.every(w => own.includes(w)); });
      const list = whole.length ? whole : pool.filter(x => words.every(w => hay(x).includes(w)));
      const typed = !words.length && (!status || status === 'done') ? Object.keys(S.sums).map(Number).filter(d => d > 999999 && d >= when.a && d <= when.b) : [];
      return {
        title: 'חיפוש באספקות',
        facts: { ...when.note, ...(text ? { 'חיפוש': text } : {}), ...(k ? { 'חברה': CO[k] } : {}), ...sums(list, k), ...byMonth(list, k), ...looseFacts(k ? [k] : ['recv', ...KEYS], typed) },
        rows: list.map(k && status !== 'unpaid' ? companyLine(k) : line),
        source: 'לפי האספקות שמתאימות לחיפוש', link: list.length === 1 ? ['פתח את האספקה', link.day(list[0].day, list[0].id)] : ['פתח ב«ימים שעברו»', link.page('history')],
      };
    },
    /* the only arithmetic that the model can ask for, on figures that a result already gave */
    async calculate({ operation, values, money }, known) {
      const found = new Set(known.flatMap(figures)), show = money ? nis : fmt, [first, ...rest] = values;
      if (values.length < 2 || values.length > MAX_ROWS) throw new NotFound('צריך בין 2 ל-40 מספרים.');
      const strange = values.filter(v => !found.has(Math.abs(v)));
      if (strange.length) throw new NotFound(`המספרים האלה לא נמצאו בתוצאות קודמות: ${strange.join(' ; ')}`);
      if (['average', 'percent'].includes(operation) && (rest.length !== 1 || !rest[0])) throw new NotFound('לחלוקה צריך שני מספרים, והשני לא אפס.');
      const [sign, out] = {
        sum: [' + ', () => show(add(values))],
        difference: [' − ', () => show(add([first, ...rest.map(v => -v)]))],
        average: [' ÷ ', () => show(Math.round(first / rest[0] * 100) / 100)],
        percent: [' מתוך ', () => percent(first / rest[0])],
      }[operation];
      const text = values.map((v, i) => i && operation === 'average' ? fmt(v) : show(v)).join(sign), result = out();
      return { title: 'חישוב', facts: { 'חישוב': text, 'תוצאה': result }, rows: [{ label: text, value: result }], source: `חישוב: ${text} = ${result}` };
    },
  };
  const percent = part => fmt(Math.round(part * 1000) / 10) + '%';
  const figures = content => (content.match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g) || []).map(n => +n.replaceAll(',', ''));
  /* ״ and " are the same, and so are two spaces and one */
  function clean(s) { return String(s ?? '').toLowerCase().replace(/[״"׳'`]/g, '').replace(/[\s,·-]+/g, ' ').trim(); }

  return {
    names: Object.keys(RUN),
    /* Never throws. `known` is what earlier tools answered, for `calculate`. `content` goes to the model; `shown` stays on the page, and the drawer draws from it. */
    async run(name, input, id, known = []) {
      try {
        if (!Object.hasOwn(RUN, name)) throw new NotFound('אין כלי כזה.');
        if (LOCK.on()) throw new NotFound(SHUT);
        const { title, facts, rows, source, link, drawn = MAX_ROWS } = await RUN[name](input, known);
        if (LOCK.on()) throw new NotFound(SHUT);   /* it closed while a month was loaded */
        const cut = rows.slice(0, MAX_ROWS), more = rows.length - cut.length;
        const seen = rows.slice(0, drawn).map(r => ({ label: r.seen ?? r.label, value: r.value }));
        if (rows.length > drawn) seen.push({ label: `ועוד ${rows.length - drawn}`, value: '' });
        return {
          content: JSON.stringify({ id, title, facts, rows: cut.map(({ seen: _, ...r }) => r), ...(more ? { more } : {}), source }),
          shown: { id, rows: seen, source, link },
        };
      } catch (e) {
        if (!(e instanceof NotFound)) console.error('assistant tool ' + name, e);
        return { content: e instanceof NotFound ? e.message : 'הנתונים לא נטענו.', error: true };
      }
    },
  };
})();
