'use strict';
/* The answers of the assistant in the demo, where nobody is signed in and no model is called: fixed rules choose
   one of the same tools (assistant-tools.js), so every figure, row and link is the one the real answer shows. */

const demoAnswer = (() => {
  const RULES = [
    [/חשבונית|חשבוניות/, invoices], [/פנטהאוז|חברות|החברה|קונטרקט|בייסיק/, companies], [/לא שילם|לא שילמו|חייב|חוב|פתוח/, debts],
    [/ערים|עיר|איפה|אזור/, cities], [/הכי (חזק|טוב|רווחי|גדול)|שיא/, best], [/מתוכנן|תכנון|מסלול|היום הבא|עצירות/, planned],
    [/ביט|פייבוקס|בהעברה|שיטת|שיטות|אמצעי|איך שילמו/, methods], [/נכשל|לא נמסר/, fails], [/כמה אספקות|ממוצע|כמה עבדתי|ימי עבודה/, counts],
    [/התקבל|הכנסות|הכנסה|נכנס|קיבלתי|הרווחתי/, income],
  ];
  const iso = d => `${dayY(d)}-${pad(dayM(d))}-${pad(dayD(d))}`;
  const bold = s => `**${s}**`;

  async function look(name, input = {}) {
    const r = await AssistantTools.run(name, input, 'demo');
    if (r.error) return { said: r.content, rows: [] };
    const { title, facts } = JSON.parse(r.content);
    return { title, f: facts, said: facts['תוצאה'], rows: r.shown.rows, source: r.shown.source, link: r.shown.link };
  }
  /* what a tool found, in words. A tool that found nothing says so itself */
  const tell = (r, words) => ({ text: r.said ?? words(r.f), rows: r.rows, source: r.source ?? '', link: r.link ?? null });

  /* the month that the question names, the last one that had this name, or the one that runs now */
  function monthOf(s) {
    const now = monOf(TODAY), m = [...Array(12)].map((_, i) => addMon(now, -i)).find(m => s.includes(mname(m))) ?? now;
    return { month: `${Math.floor(m / 100)}-${pad(m % 100)}`, name: mname(m), runs: m === now };
  }

  async function debts() {
    return tell(await look('unpaid_customers', { min_amount: 0 }), f => !f['חובות'] ? 'כל הלקוחות שילמו. אין סכום פתוח.'
      : `${many(f['לקוחות'], 'לקוח אחד עוד לא שילם', 'לקוחות עוד לא שילמו')}, ביחד ${bold(f['ביחד'])}.`);
  }
  async function invoices() {
    return tell(await look('invoices_to_send'), f => {
      const n = f['לקוחות שביקשו חשבונית והיא לא נשלחה'];
      return n ? `${many(n, 'לקוח אחד ביקש חשבונית', 'לקוחות ביקשו חשבונית')} והיא עוד לא נשלחה.` : 'אין חשבונית שמחכה. כל מי שביקש חשבונית כבר קיבל.';
    });
  }
  async function companies(s) {
    const { month, name, runs } = monthOf(s);
    return tell(await look('companies_month', { month }), f => {
      const late = f['חודשים אחרים שהסתיימו ועוד לא התקבלו'], all = f['נרשם על החודש, ביחד'];
      return (!all ? `על ${name} עוד לא התקבלו ${bold(f['עוד לא התקבל'])}.` : runs ? `על ${name} נרשמו עד עכשיו ${bold(all)} לשלוש החברות. הסכום נגבה אחרי סוף החודש.` : `על ${name} נרשמו ${bold(all)} לשלוש החברות.`)
        + (!runs && f['מזה עוד לא התקבל'] ? (f['מזה עוד לא התקבל'] === all ? ' הסכום עוד לא התקבל.' : ` מזה עוד לא התקבלו ${f['מזה עוד לא התקבל']}.`) : '')
        + (Array.isArray(late) ? `\n\nמחודשים אחרים עוד לא התקבל: ${late.join('; ')}.` : '');
    });
  }
  async function best(s) {
    const { month, name } = monthOf(s);
    return tell(await look('best_days', { month, limit: 3, weakest: false }), f => {
      const n = f['עצירות באותו יום'];
      return `היום החזק ביותר ב${name} היה ${f['היום החזק']}: ${bold(f['סכום'])}` + (n ? `, ${n === 1 ? 'בעצירה אחת' : `ב-${n} עצירות`}.` : '.');
    });
  }
  function dayWords(r) {
    return tell(r, f => {
      const n = many(f['עצירות'], 'עצירה אחת', 'עצירות'), wait = f['תעודות שמחכות לאישור'], [when] = r.title.split(' · ');
      if (f['יציאה']) {
        return `${when}: ${bold(n)}. יציאה ב-${f['יציאה']} מ${f['יוצאים מ']}, ${f['שים לב'] ? 'ושעת הסיום לא ידועה, כי יש כתובת שלא אותרה' : `סיום משוער ב-${f['סיום משוער']}`}${f['ק״מ בערך'] ? `, כ-${f['ק״מ בערך']} ק״מ` : ''}.`
          + (wait ? `\n\n${many(wait, 'תעודה אחת עוד מחכה', 'תעודות עוד מחכות')} לאישור ליום הזה.` : '');
      }
      if (!f['התקבל מלקוחות']) return `${when}: ${bold(n)}. לא נרשמו מסירות ביום הזה.`;
      return `${when}: ${bold(n)}. התקבלו ${bold(f['התקבל מלקוחות'])} מלקוחות, ונרשמו ${bold(f['נרשם לחברות'])} לפנטהאוז.`;
    });
  }
  const day = async d => dayWords(await look('day', { date: iso(d) }));
  async function planned() { return dayWords(await look('next_planned_day')); }
  async function cities(s) {
    const { month, name } = monthOf(s);
    return tell(await look('cities', { month }), f => `רוב העבודה ב${name} הייתה ב${f['הכי הרבה'].join(' וב')}: ${many(f['אספקות שם'], 'אספקה אחת', 'אספקות')}${f['הכי הרבה'].length > 1 ? ' בכל אחת' : ''}.`);
  }
  async function methods(s) {
    const { month, name } = monthOf(s);
    return tell(await look('payment_methods', { month }), f => `ב${name} התקבלו ${bold(f['התקבל מלקוחות'])} מלקוחות. לפי שיטת התשלום:`);
  }
  async function fails(s) {
    const { month, name } = monthOf(s);
    return tell(await look('failed_deliveries', { month }), f => f['נכשלו'] ? `${many(f['נכשלו'], 'אספקה אחת נכשלה', 'אספקות נכשלו')} ב${name}.` : `אף אספקה לא נכשלה ב${name}.`);
  }
  async function counts(s) {
    const { month, name } = monthOf(s), r = await look('month_summary', { month }), v = l => r.rows.find(x => x.label === l).value;
    return { ...tell(r, () => `ב${name} היו ${bold(many(+v('אספקות'), 'אספקה אחת', 'אספקות'))} ב-${v('ימי עבודה')} ימי עבודה, בממוצע ${v('אספקות ליום בממוצע')} ליום. ההכנסה הממוצעת לאספקה: ${bold(v('הכנסה ממוצעת לאספקה'))}.`), rows: [] };
  }
  async function income(s) {
    const { month, name, runs } = monthOf(s), r = await look('month_summary', { month }), v = l => r.rows.find(x => x.label === l).value;
    return { ...tell(r, () => `ב${name} התקבלו ${bold(v('התקבל מלקוחות'))} מלקוחות פרטיים, ונרשמו ${bold(v('נרשם לחברות, לגבייה אחרי סוף החודש'))} לשלוש החברות${runs ? ', לגבייה אחרי סוף החודש' : ''}. ביחד: ${bold(v('לקוחות וחברות ביחד'))}.`), rows: [] };
  }
  async function person(name) {
    return tell(await look('customer', { name }), f => f['לקוחות מתאימים'] ? 'יש כמה לקוחות שמתאימים לשם הזה:' : `${bold(f['שם'])}:`);
  }

  const words = s => s.replace(/[?!.,;:"]/g, ' ').split(/\s+/).filter(Boolean);
  return async q => {
    const s = q.trim();
    if (/^(תשלח|שלח|תסמן|סמן|תמחק|מחק|תשנה|שנה|תעדכן|עדכן|תוסיף|הוסף|תבטל|בטל)(\s|$)/.test(s))
      return { text: 'אני רק קורא נתונים. אני לא משנה, לא מוחק ולא שולח הודעות. את זה עושים במסכים עצמם, והודעות שולחים ב-WhatsApp.', rows: [], source: '', link: null };
    const names = [...new Set(S.d.map(x => x.name).filter(Boolean))], full = names.find(n => s.includes(n));
    if (full) return person(full);
    const at = /(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?/.exec(s);
    if (at && +at[2] >= 1 && +at[2] <= 12) {
      /* without a year, the closest day with this date */
      const near = [-1, 0, 1].map(i => dayNum(dayY(TODAY) + i, +at[2], +at[1])).sort((a, b) => Math.abs(dayDiff(a, TODAY)) - Math.abs(dayDiff(b, TODAY)));
      const d = at[3] ? dayNum(+at[3], +at[2], +at[1]) : near[0];
      return ofDate(toDate(d)) === d ? day(d) : { text: `אין תאריך כזה: ${at[0]}.`, rows: [], source: '', link: null };
    }
    for (const [word, n] of [['אתמול', -1], ['מחר', 1]]) if (words(s).some(w => w.replace(/^[לב]/, '') === word)) return day(addDays(TODAY, n));
    if (/(^|\s)היום[?\s]*$/.test(s)) return day(TODAY);
    const rule = RULES.find(([r]) => r.test(s));
    if (rule) return rule[1](s);
    /* only a family name, or a first name, or two of the three names: the most words that belong to one customer */
    const said = words(s), parts = names.map(n => n.split(' ').filter(w => w.length > 2 && said.includes(w))).sort((a, b) => b.length - a.length)[0];
    if (parts?.length) return person(parts.join(' '));
    return { text: 'על השאלה הזו אין תשובה מוכנה בהדגמה. אפשר לשאול על לקוח בשמו, על תאריך כמו 8.12, או אחת מהשאלות שלמטה. באתר האמיתי העוזר מבין גם ניסוחים אחרים, כל עוד התשובה נמצאת בנתונים.', rows: [], source: '', link: null };
  };
})();
