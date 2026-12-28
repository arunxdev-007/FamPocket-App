// Lightweight client-side detection of natural-language corrections to a
// pending AI expense draft. The Gemini flash model reliably returns structured
// create_expense actions but won't populate the action fields for *correction*
// messages (it answers in prose instead). This handles the common correction
// phrasings locally so the draft updates in place; anything ambiguous or
// question-like falls through to the AI.

function shiftDateStr(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function todayStr() {
  return shiftDateStr(0);
}

// Returns { draftId, patch, summary } when `message` is a clear correction to
// the most recent pending draft, else null. Conservative by design: questions
// and read/analysis requests are never intercepted.
export function detectDraftCorrection(message, pendingDrafts, categories) {
  if (!pendingDrafts?.length) return null;
  const raw = (message || '').trim();
  const m = ' ' + raw.toLowerCase() + ' ';
  // Questions and analysis requests go to the AI, even with a draft pending.
  if (raw.includes('?')) return null;
  if (/\b(how much|what|compare|who|balance|budget|biggest|largest|total|show|list|did i|did we|summary|tell me)\b/.test(m)) return null;

  const draft = pendingDrafts[pendingDrafts.length - 1];
  const patch = {};
  const changes = [];

  // Amount: "amount to 100", "change amount to ₹100", "make it 100", "set to 100"
  const amtMatch =
    m.match(/(?:amount|amt)\s*(?:to|=|:)?\s*₹?\s*(\d+(?:\.\d+)?)/) ||
    m.match(/\b(?:change|make|set|update)\b\s*(?:it|the amount|amount)?\s*(?:to|=|:)?\s*₹?\s*(\d+(?:\.\d+)?)/);
  if (amtMatch) {
    patch.amount = amtMatch[1];
    changes.push(`amount â†’ ₹${amtMatch[1]}`);
  }

  // Payment method â€” only when the message is clearly about the draft's payment.
  if (/\b(cash|upi|card|bank)\b/.test(m) && /\b(paid by|pay by|use|via|payment|method|make it|change to|switch to)\b/.test(m)) {
    if (/\bcash\b/.test(m)) { patch.payment_method = 'cash'; changes.push('payment â†’ Cash'); }
    else if (/\bupi\b/.test(m)) { patch.payment_method = 'upi'; changes.push('payment â†’ UPI'); }
    else if (/\bcard\b/.test(m)) { patch.payment_method = 'card'; changes.push('payment â†’ Card'); }
    else { patch.payment_method = 'bank_transfer'; changes.push('payment â†’ Bank'); }
  }

  // Category â€” match one of the user's actual categories alongside a correction verb.
  for (const c of categories) {
    const cn = (c.name || '').toLowerCase();
    if (cn && m.includes(cn) && /\b(categor|make|change|set|switch)\b/.test(m)) {
      patch.categoryId = c.id;
      patch.category_name = c.name;
      changes.push(`category â†’ ${c.name}`);
      break;
    }
  }

  // Date
  if (/\byesterday\b/.test(m)) { patch.date = shiftDateStr(-1); changes.push('date â†’ yesterday'); }
  else if (/\btoday\b/.test(m) && /\b(date|set|change)\b/.test(m)) { patch.date = todayStr(); changes.push('date â†’ today'); }

  // Note: "change note to X", "set note to X"
  const noteMatch = m.match(/(?:note|memo)\s*(?:to|=|:)?\s*(.+)/);
  if (noteMatch && /\b(change|set|make|update)\b/.test(m)) {
    const noteText = noteMatch[1].trim().replace(/^["']|["']$/g, '');
    if (noteText) { patch.note = noteText; changes.push('note updated'); }
  }

  if (!changes.length) return null;
  return { draftId: draft.draft_id, patch, summary: `Updated: ${changes.join(', ')}.` };
}