import { formatCurrency, shiftMonthKey } from './format.js';

const cents = row => Math.round(row.amount * 100);
const total = rows => rows.reduce((sum, row) => sum + cents(row), 0);

export function answer({ text, month, group, expenses, members, categories, user, today }) {
  if (!group || !user?.family_group_id || group.id !== user.family_group_id)
    return { reply: 'Open your family dashboard and sync before asking about spending.' };
  const q = text.trim().toLowerCase();
  const money = n => formatCurrency(n / 100, group.currency_symbol);
  const draft = q.match(/(?:^|\s)(?:add|log|record|spent|paid|செலவு|பதிவு)\s+(?:an?\s+)?(?:expense\s+)?(?:of\s+)?[₹$€£]?\s*(\d+(?:\.\d{1,2})?)(?=\s|$)/u);
  if (draft && Number(draft[1]) > 0 && Number(draft[1]) <= 1e12) {
    if (user.family_role === 'viewer') return { reply: 'Your family access is read-only.' };
    const category = categories.find(c => q.includes(c.name.toLowerCase()));
    const date = q.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] ||
      (/yesterday|நேற்று/.test(q) ? new Date(Date.parse(today) - 86400000).toISOString().slice(0,10) : today);
    return { reply: 'Review the amount, category, payment and date before saving.', proposed_action: {
      type: 'create_expense', amount: Number(draft[1]), category_name: category?.name || '',
      payment_method: /cash|ரொக்கம்/.test(q) ? 'cash' : /card/.test(q) ? 'card' : /upi/.test(q) ? 'upi' : '',
      date, note: text.slice(draft[0].length).replace(/^\s*(?:for|on)\s+/i, '').trim(),
    } };
  }
  if (/balance|how much money|bank vs|இருப்பு/.test(q)) {
    const bank = Math.round(group.bank_balance * 100), cash = Math.round(group.cash_balance * 100);
    return { reply: `Bank ${money(bank)} · Cash ${money(cash)} · Total ${money(bank + cash)}` };
  }
  if (!/spen|paid|budget|month|expense|save|unusual|compare|cost|spent|செலவு|மாதம்|சேமி|வரவு/.test(q))
    return { reply: 'I can summarize spending, compare months, check balances or prepare an expense. Try “Add 120 for food by cash”.' };
  const mine = /\b(my|mine|i spent)\b|என் /.test(q) && !/family|budget|who/.test(q);
  const scope = expenses.filter(e => !e.deleted_at && e.family_group_id === group.id && (!mine || e.created_by_id === user.id));
  const compare = /compare|increase|versus|vs |ஒப்பிட/.test(q);
  const selected = q.match(/\b\d{4}-(?:0[1-9]|1[0-2])\b/)?.[0] ||
    (!compare && /last month|கடந்த மாதம்/.test(q) ? shiftMonthKey(month, -1) : month);
  const rows = scope.filter(e => e.date.startsWith(selected));
  const spent = total(rows);
  const prior = total(scope.filter(e => e.date.startsWith(shiftMonthKey(selected, -1))));
  const tamil = /[\u0b80-\u0bff]/.test(q);
  const lines = [tamil ? `${selected} · ${rows.length} பதிவுகள் · செலவு ${money(spent)}` :
    `${selected} · ${mine ? 'Personal' : 'Family'} spending **${money(spent)}** from ${rows.length} recorded expenses.`];
  if (compare) lines.push(`Previous month ${money(prior)}. Change ${money(spent - prior)}.`);
  if (/budget|வரவு/.test(q)) {
    const budget = Math.round(group.monthly_budget * 100);
    lines.push(budget ? `Current family limit ${money(budget)}. ${money(Math.abs(budget - spent))} ${budget >= spent ? 'remaining' : 'over budget'}.` : 'No monthly family budget is set.');
  }
  const byMember = /who|member|யார்/.test(q);
  const sums = new Map();
  for (const row of rows) {
    const key = byMember ? members.find(m => m.user_id === row.created_by_id)?.user_name || 'Former member' : row.category_name || 'Uncategorized';
    sums.set(key, (sums.get(key) || 0) + cents(row));
  }
  const ranked = [...sums].sort((a,b) => b[1] - a[1]);
  for (const [key,value] of ranked.slice(0,3)) lines.push(`- ${key} · ${money(value)}`);
  if (rows.length && /biggest|unusual|spike/.test(q)) {
    const largest = rows.reduce((a,b) => cents(a) > cents(b) ? a : b);
    lines.push(`Largest entry on ${largest.date} was ${money(cents(largest))}. ${rows.length < 3 ? 'Too few entries to assess a spike.' : 'Monthly average per entry was ' + money(Math.round(spent / rows.length)) + '.'}`);
  }
  if (ranked.length && /save|சேமி/.test(q)) lines.push(`If flexible, reducing ${ranked[0][0]} by 10% would free up ${money(Math.round(ranked[0][1] / 10))}.`);
  return { reply: lines.join('\n') };
}
