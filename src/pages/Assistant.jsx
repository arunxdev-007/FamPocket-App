import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Send, Sparkles, Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import MonthNavigator from '@/components/MonthNavigator';
import MessageBubble from '@/components/ai/MessageBubble';
import QuickPrompts from '@/components/ai/QuickPrompts';
import ActionConfirmation from '@/components/ai/ActionConfirmation';
import ExpenseDraftCard from '@/components/ai/ExpenseDraftCard';
import { detectDraftCorrection } from '@/lib/draftCorrection';
import { useMonthParam } from '@/hooks/useMonthParam';
import { useCurrentUser, useFamilyGroup, useFamilyMembers, useCategories, useExpenses, useRefreshFamily } from '@/hooks/useFamilyData';
import { executeCreateExpense, executeEditExpense, executeDeleteExpense, resolveCategory } from '@/lib/aiActions';
import { monthFullLabel } from '@/lib/format';
import { answer } from '@/lib/assistant';
import { useToast } from '@/components/ui/use-toast';
import { staggerContainer, staggerItem } from '@/lib/motion';

export default function Assistant() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { data: user } = useCurrentUser();
  const { data: group } = useFamilyGroup(user?.family_group_id);
  const { data: members = [] } = useFamilyMembers(user?.family_group_id);
  const { data: categories = [] } = useCategories(user?.family_group_id);
  const { data: expenses = [] } = useExpenses(user?.family_group_id);
  const refresh = useRefreshFamily();
  const { month, setMonth, shift } = useMonthParam();

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [executingId, setExecutingId] = useState(null);
  const scrollRef = useRef(null);
  const pinned = useRef(true);
  const composer = useRef(null);
  const savingRef = useRef(new Set());
  const symbol = group?.currency_symbol || '₹';

  useEffect(() => {
    if (scrollRef.current && pinned.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: document.documentElement.dataset.quiet==='true'||window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }, [messages.length, loading]);

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function catIdFromName(name) {
    if (!name) return '';
    return resolveCategory(categories, name)?.id || '';
  }

  // Merge an AI draft-correction into the current draft values. The AI echoes
  // full values; merge keeps any field it omitted on the existing draft so user
  // edits survive unless the correction explicitly overrides them.
  function mergeDraftValues(current, action) {
    return {
      amount: action.amount != null ? String(action.amount) : current?.amount,
      categoryId: action.category_name != null ? catIdFromName(action.category_name) : current?.categoryId,
      categoryName: action.category_name != null ? action.category_name : current?.categoryName,
      paymentMethod: action.payment_method != null ? action.payment_method : current?.paymentMethod,
      date: action.date != null ? action.date : current?.date,
      note: action.note != null ? action.note : current?.note,
    };
  }

  async function send(text) {
    const content = (text ?? input).trim();
    if (!content || loading) return;
    pinned.current = true;
    const userMsg = { role: 'user', content };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput('');
    setLoading(true);

    // Send pending create-expense drafts so the AI can correct one in place
    // instead of spawning a new card for every follow-up message.
    const pendingDrafts = newMessages
      .filter((m) => m.proposed_action?.type === 'create_expense' && m.actionState === 'pending' && m.draftId)
      .map((m) => ({
        draft_id: m.draftId,
        amount: m.draftValues?.amount,
        category_name: m.draftValues?.categoryName,
        payment_method: m.draftValues?.paymentMethod,
        date: m.draftValues?.date,
        note: m.draftValues?.note,
      }));

    // Client-side correction of a pending draft. The flash model won't return
    // structured correction fields, so handle common phrasings locally; the
    // draft card refreshes in place instead of spawning a new card.
    if (pendingDrafts.length) {
      const correction = detectDraftCorrection(content, pendingDrafts, categories);
      if (correction) {
        setMessages((prev) => {
          const updated = prev.map((m) => {
            if (m.draftId === correction.draftId && m.actionState === 'pending') {
              const merged = { ...m.draftValues };
              if (correction.patch.amount != null) merged.amount = correction.patch.amount;
              if (correction.patch.categoryId) { merged.categoryId = correction.patch.categoryId; merged.categoryName = correction.patch.category_name; }
              if (correction.patch.payment_method) merged.paymentMethod = correction.patch.payment_method;
              if (correction.patch.date) merged.date = correction.patch.date;
              if (correction.patch.note != null) merged.note = correction.patch.note;
              return { ...m, draftValues: merged, revision: (m.revision || 0) + 1 };
            }
            return m;
          });
          return [...updated, { role: 'assistant', content: correction.summary }];
        });
        setLoading(false);
        return;
      }
    }

    try {
      const data = answer({ text: content, month, group, expenses, members, categories, user, today: todayStr() });
      const action = data.proposed_action || null;
      const reply = data.reply || 'I could not process that right now.';

      // The AI is correcting an existing pending draft → patch it in place.
      if (action?.draft_id && pendingDrafts.some((d) => d.draft_id === action.draft_id)) {
        setMessages((prev) => prev.map((m) => {
          if (m.draftId === action.draft_id && m.actionState === 'pending') {
            return { ...m, draftValues: mergeDraftValues(m.draftValues, action), revision: (m.revision || 0) + 1 };
          }
          return m;
        }));
        setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
        return;
      }

      // New create-expense draft → render an editable expense card.
      if (action?.type === 'create_expense') {
        const draftId = `d_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const draftValues = {
          amount: action.amount != null ? String(action.amount) : '',
          categoryId: catIdFromName(action.category_name),
          categoryName: action.category_name || '',
          paymentMethod: action.payment_method || '',
          date: action.date || todayStr(),
          note: action.note != null ? action.note : content,
        };
        setMessages((prev) => [...prev, {
          role: 'assistant',
          content: reply,
          proposed_action: action,
          draftId,
          draftValues,
          actionState: 'pending',
        }]);
        return;
      }

      // edit/delete → keep the existing confirmation card.
      if (action) {
        setMessages((prev) => [...prev, {
          role: 'assistant',
          content: reply,
          proposed_action: action,
          actionState: 'pending',
        }]);
        return;
      }

      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
    } catch (err) {
      const status = err?.response?.status || err?.status;
      let msg = "I couldn't retrieve your Fampocket data right now. Please try again.";
      if (status === 401) msg = 'Your session has expired. Please log in again to use FamPocket Assistant.';
      else if (status === 429) msg = "You're asking a lot of questions! Give me a moment and try again.";
      setMessages((prev) => [...prev, { role: 'assistant', content: msg }]);
    } finally {
      setLoading(false);
    }
  }

  function updateDraft(msgIndex, values) {
    setMessages((prev) => prev.map((m, i) => (i === msgIndex ? { ...m, draftValues: values } : m)));
  }

  async function saveDraft(msgIndex) {
    const msg = messages[msgIndex];
    if (!msg?.draftValues || (msg.actionState !== 'pending' && msg.actionState !== 'error')) return;
    // Synchronous guard: prevents a double-tap from submitting twice before the
    // 'saving' state re-renders and disables the Save button.
    if (savingRef.current.has(msgIndex)) return;
    const v = msg.draftValues;
    const amountNum = Number(v.amount);
    if (!(amountNum > 0) || amountNum > 1e12 || !/^\d+(?:\.\d{1,2})?$/.test(String(v.amount)) || !v.categoryId || !v.paymentMethod || !v.date) {
      toast({ title: 'Check the amount, category, payment method and date.', variant: 'destructive' });
      return;
    }

    savingRef.current.add(msgIndex);
    setMessages((prev) => prev.map((m, i) => (i === msgIndex ? { ...m, actionState: 'saving' } : m)));

    try {
      const action = {
        type: 'create_expense',
        amount: amountNum,
        category_name: v.categoryName,
        payment_method: v.paymentMethod,
        date: v.date,
        note: (v.note || '').trim(),
      };
      await executeCreateExpense({ familyGroupId: user.family_group_id, categories, action });
      refresh();
      setMessages((prev) => prev.map((m, i) => (i === msgIndex ? {
        ...m,
        actionState: 'done',
        draftValues: { ...v },
        actionNote: `Expense added successfully: ${symbol}${amountNum.toLocaleString('en-IN', { maximumFractionDigits: 2 })} for ${v.categoryName}.`,
      } : m)));
    } catch (err) {
      setMessages((prev) => prev.map((m, i) => (i === msgIndex ? {
        ...m,
        actionState: 'error',
        actionNote: err?.message || 'Could not save the expense. Please try again.',
      } : m)));
      toast({ title: 'Save failed', description: err?.message, variant: 'destructive' });
    } finally {
      savingRef.current.delete(msgIndex);
    }
  }

  function cancelDraft(msgIndex) {
    setMessages((prev) => prev.map((m, i) => (i === msgIndex ? { ...m, actionState: 'cancelled' } : m)));
  }

  async function confirmAction(msgIndex, editedAction) {
    const msg = messages[msgIndex];
    if (!msg?.proposed_action || msg.actionState !== 'pending') return;
    const action = editedAction || msg.proposed_action;
    setExecutingId(msgIndex);
    try {
      const familyGroupId = user.family_group_id;
      if (action.type === 'create_expense') {
        await executeCreateExpense({ familyGroupId, categories, action });
        markAction(msgIndex, 'done', 'Expense added âœ… Balances and budgets updated.');
      } else if (action.type === 'delete_expense') {
        const existing = expenses.find((e) => e.id === action.expense_id);
        await executeDeleteExpense({ familyGroupId, existing });
        markAction(msgIndex, 'done', 'Expense deleted âœ… Balance restored.');
      } else if (action.type === 'edit_expense') {
        const existing = expenses.find((e) => e.id === action.expense_id);
        await executeEditExpense({ familyGroupId, categories, existing, action });
        markAction(msgIndex, 'done', 'Expense updated âœ… Balances adjusted.');
      }
      refresh();
    } catch (err) {
      markAction(msgIndex, 'error', err?.message || 'Action failed. Please try again.');
      toast({ title: 'Action failed', description: err?.message, variant: 'destructive' });
    } finally {
      setExecutingId(null);
    }
  }

  function cancelAction(msgIndex) {
    setMessages((prev) =>
      prev.map((m, i) => (i === msgIndex ? { ...m, actionState: 'cancelled' } : m))
    );
  }

  function markAction(msgIndex, state, note) {
    setMessages((prev) =>
      prev.map((m, i) => (i === msgIndex ? { ...m, actionState: state, actionNote: note } : m))
    );
  }

  function resetChat() {
    setMessages([]);
    composer.current?.focus({ preventScroll: true });
  }

  const empty = messages.length === 0;

  return (
    <motion.div
      variants={staggerContainer(0.05)}
      initial="initial"
      animate="animate"
      className="astra-chat flex flex-col h-[calc(100vh-7rem)] md:h-[calc(100vh-4rem)]"
    >
      {/* Header */}
      <motion.header variants={staggerItem} className="flex items-center gap-2 mb-3">
        <button
          onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-accent transition-colors shrink-0"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold leading-tight truncate">FamPocket Assistant</h1>
            <p className="text-[11px] text-muted-foreground leading-tight">On-device calculations · No cloud AI</p>
          </div>
        </div>
        {messages.length > 0 && (
          <button onClick={resetChat} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-accent transition-colors shrink-0" aria-label="New chat">
            <RotateCcw className="w-4 h-4" />
          </button>
        )}
      </motion.header>

      {/* Month context */}
      <motion.div variants={staggerItem} className="mb-3">
        <div className="surface-card rounded-[20px] p-2">
          <MonthNavigator month={month} onPrev={() => shift(-1)} onNext={() => shift(1)} onPick={setMonth} />
        </div>
      </motion.div>

      {/* Messages */}
      <div ref={scrollRef} role="log" aria-label="Conversation" aria-relevant="additions" tabIndex={0}
        onScroll={e => {
          const box = e.currentTarget;
          pinned.current = box.scrollHeight - box.scrollTop - box.clientHeight < 64;
        }} className="flex-1 overflow-y-auto space-y-4 pr-1 -mr-1 overscroll-contain">
        {empty ? (
          <motion.div variants={staggerItem} className="space-y-5 pt-2">
            <div className="surface-hero relative overflow-hidden rounded-[22px] p-5">
              <div className="relative">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-white/10 bg-white/[0.07]">
                    <Sparkles className="h-4 w-4 text-white" />
                  </div>
                  <span className="text-[13.5px] font-semibold text-white">Your monthly review</span>
                </div>
                <p className="mt-2.5 text-[12.5px] leading-relaxed text-white/85">
                  I use records on this device for {monthFullLabel(month)}. Check sync status before relying on totals.
                  Try “Add 120 for food by cash” to review an expense draft.
                </p>
              </div>
            </div>
            <div>
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2.5">Try asking</h2>
              <QuickPrompts onPick={(t) => send(t)} />
            </div>
          </motion.div>
        ) : (
          <>
            {messages.map((m, i) => (
              <MessageBubble key={i} message={m}>
                {m.proposed_action?.type === 'create_expense' && m.draftId ? (
                  <ExpenseDraftCard
                    revision={m.revision}
                    value={m.draftValues}
                    categories={categories}
                    symbol={symbol}
                    state={m.actionState}
                    errorNote={m.actionNote}
                    onChange={(vals) => updateDraft(i, vals)}
                    onSave={() => saveDraft(i)}
                    onCancel={() => { cancelDraft(i); composer.current?.focus({ preventScroll: true }); }}
                  />
                ) : m.proposed_action && m.actionState === 'pending' ? (
                  <ActionConfirmation
                    action={m.proposed_action}
                    categories={categories}
                    symbol={symbol}
                    executing={executingId === i}
                    onConfirm={(a) => confirmAction(i, a)}
                    onCancel={() => { cancelAction(i); composer.current?.focus({ preventScroll: true }); }}
                  />
                ) : null}
                {m.proposed_action?.type !== 'create_expense' && m.actionNote && m.actionState !== 'pending' && (
                  <p role={m.actionState === 'error' ? 'alert' : 'status'} className={`astra-outcome text-xs mt-1.5 ${m.actionState === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>
                    {m.actionNote}
                  </p>
                )}
              </MessageBubble>
            ))}
            {loading && (
              <div role="status" className="flex gap-2.5 justify-start">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-primary" />
                </div>
                <div className="rounded-2xl bg-card border border-border px-4 py-3 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  <span className="text-xs text-muted-foreground">Thinking…</span>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Input */}
      <div className="pt-3 border-t border-border">
        <div className="flex items-center gap-2">
          <Input
            ref={composer} aria-label="Ask about your money"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
            placeholder="Ask about your money…"
            disabled={loading}
            className="h-11 rounded-full"
          />
          <Button
            onClick={() => send()}
            disabled={loading || !input.trim()}
            size="icon"
            className="h-11 w-11 rounded-full shrink-0"
            aria-label="Send"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}