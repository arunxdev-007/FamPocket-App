import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';

const COLORS = ['#FF8A3D', '#2FB3A0', '#7C8CF8', '#C084FC', '#F0A8C0', '#EAB308'];

export default function GoalForm({ onCreate, onCancel }) {
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [date, setDate] = useState('');
  const [color, setColor] = useState(COLORS[0]);

  function submit() {
    if (!name.trim() || !target) return;
    onCreate({
      name: name.trim(),
      target_amount: parseFloat(target) || 0,
      ...(date ? { target_date: date } : {}),
      color,
    });
  }

  return (
    <Card className="space-y-3.5 rounded-[22px] p-4">
      <div>
        <Label className="mb-1.5">Goal name</Label>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Goa Vacation" autoFocus />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="mb-1.5">Target amount</Label>
          <Input type="number" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="50000" />
        </div>
        <div>
          <Label className="mb-1.5">Target date</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <div>
        <Label className="mb-1.5">Color</Label>
        <div className="flex gap-2">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className={`w-8 h-8 rounded-full transition-transform ${color === c ? 'ring-2 ring-offset-2 ring-ring scale-110' : ''}`}
              style={{ backgroundColor: c }}
              aria-label={`Pick color ${c}`}
            />
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <Button onClick={submit} className="flex-1" disabled={!name.trim() || !target}>Create goal</Button>
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  );
}