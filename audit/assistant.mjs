import assert from 'node:assert/strict';
import { answer } from '../src/lib/assistant.js';
const row = { date:'2026-12-01', amount:12.50, category_name:'Food', family_group_id:'family', created_by_id:'self' };
const context = {
  month:'2026-12', today:'2026-12-02', group:{id:'family',monthly_budget:100,currency_symbol:'₹'},
  user:{id:'self',family_group_id:'family'}, categories:[{name:'Food'}], members:[],
  expenses:[row, {...row, amount:4.99,created_by_id:'other'}, {...row, date:'2026-11-01'},
    {...row, deleted_at:'deleted'}, {...row, family_group_id:'other',amount:1500}]
};
const ask = text => answer({ ...context, text });
assert.match(ask('Analyze my spending').reply,/₹12.5/);
assert.match(ask('Check family budget').reply,/₹82.51/);
assert.match(ask('Compare family spending').reply,/₹4.99/);
assert.match(ask('செலவு').reply,/₹17.49/);
const draft = ask('Add 40 for food by cash yesterday').proposed_action;
assert.equal(draft.payment_method,'cash');
assert.equal(draft.date,'2026-12-01');
assert.equal(draft.amount,40);
assert.equal(context.expenses.length,5);
assert.equal(ask('delete everything').proposed_action,undefined);
console.log('Assistant scope, totals, Tamil and draft PASS');
