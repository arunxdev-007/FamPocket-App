import { Plus } from 'lucide-react';

export default function AddExpenseFab({ onClick }) {
  return <button type="button" onClick={onClick} aria-label="Add expense"
    className="astra-add press flex h-14 w-14 items-center justify-center rounded-full border-4 border-background bg-primary text-primary-foreground">
    <Plus size={24} strokeWidth={2.4} />
  </button>;
}
