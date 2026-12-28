import { fampocket } from '@/api/famPocketClient';

const PAYMENT_METHODS = ['cash', 'upi', 'card', 'bank_transfer', 'other'];

// Resolve a free-text category name (from the AI) to an actual Fampocket category.
// Case-insensitive, prefers exact then includes match. Returns null if none.
export function resolveCategory(categories, name) {
  if (!name || !categories?.length) return null;
  const target = name.trim().toLowerCase();
  let match = categories.find((c) => c.name.toLowerCase() === target);
  if (!match) match = categories.find((c) => c.name.toLowerCase().includes(target) || target.includes(c.name.toLowerCase()));
  return match || null;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function validPayment(p) {
  return PAYMENT_METHODS.includes(p) ? p : 'upi';
}

// Confirmed AI expenses use the same backend transaction and notifications as
// expenses created through the form.
export async function executeCreateExpense({ familyGroupId, categories, action }) {
  const cat = resolveCategory(categories, action.category_name);
  const paymentMethod = validPayment(action.payment_method);
  const amount = Number(action.amount);
  if (!amount || amount <= 0) throw new Error('Invalid amount');
  if (!cat) throw new Error('Please pick a category');

  const payload = {
    family_group_id: familyGroupId,
    category_id: cat.id,
    category_name: cat.name,
    amount,
    date: action.date || today(),
    note: (action.note || '').trim(),
    payment_method: paymentMethod,
    is_recurring: false,
    receipt_url: '',
  };

  await fampocket.entities.Expense.create(payload);

  return { ...payload, category: cat };
}

// Execute a confirmed edit-expense action. Reverses the old balance effect and
// applies the new one (mirrors ExpenseForm's edit path).
export async function executeEditExpense({ familyGroupId, categories, existing, action }) {
  if (!existing) throw new Error('Expense not found');
  const changes = action.changes || {};
  const cat = changes.category_name ? resolveCategory(categories, changes.category_name) : null;
  const paymentMethod = validPayment(changes.payment_method || existing.payment_method);
  const amount = changes.amount != null ? Number(changes.amount) : existing.amount;
  if (!amount || amount <= 0) throw new Error('Invalid amount');

  const payload = {
    category_id: cat?.id || existing.category_id,
    category_name: cat?.name || existing.category_name,
    amount,
    date: changes.date || existing.date,
    note: changes.note != null ? changes.note : existing.note,
    payment_method: paymentMethod,
    is_recurring: existing.is_recurring,
    receipt_url: existing.receipt_url,
  };

  await fampocket.entities.Expense.update(existing.id, payload);
  return { ...payload, id: existing.id, category: cat };
}

// Execute a confirmed delete-expense action. Restores the balance, then removes.
export async function executeDeleteExpense({ familyGroupId, existing }) {
  if (!existing) throw new Error('Expense not found');
  await fampocket.entities.Expense.delete(existing.id);
  return { id: existing.id };
}

export const AI_PAYMENT_METHODS = [
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'other', label: 'Other' },
];