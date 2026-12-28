import { Lightbulb, Wallet, PieChart, ArrowLeftRight, Target, Search, TrendingDown, ShieldCheck } from 'lucide-react';

const PROMPTS = [
  { icon: PieChart, label: 'Analyze my spending', text: 'Analyze my spending this month. Where did my money go?' },
  { icon: ArrowLeftRight, label: 'Compare this month', text: 'Compare this month with last month. Did my spending increase?' },
  { icon: Wallet, label: 'How much money do I have?', text: 'How much money do I have in total, and how much is in my bank vs cash?' },
  { icon: Target, label: 'Check my budget', text: 'Am I over my budget? Which category is using most of my budget?' },
  { icon: Search, label: 'Show biggest expenses', text: 'Show my biggest expenses this month.' },
  { icon: TrendingDown, label: 'Find unusual spending', text: 'Find any unusual spending or spikes in my expenses.' },
  { icon: Lightbulb, label: 'Help me save money', text: 'Give me practical tips to save money based on my actual spending.' },
  { icon: ShieldCheck, label: 'Who spent the most?', text: 'Who spent the most in my family this month?' },
];

export default function QuickPrompts({ onPick }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {PROMPTS.map((p) => (
        <button
          key={p.label}
          onClick={() => onPick(p.text)}
          className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-left text-xs font-medium text-foreground hover:border-primary/40 hover:bg-accent transition-colors motion-card"
        >
          <p.icon className="w-4 h-4 text-primary shrink-0" />
          <span className="leading-tight">{p.label}</span>
        </button>
      ))}
    </div>
  );
}