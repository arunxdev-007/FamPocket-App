import { useState,useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import ExpenseForm from '@/components/ExpenseForm';
import { useCurrentUser, useExpenses } from '@/hooks/useFamilyData';

export default function AddExpense() {
  const [full,setFull]=useState(false);
  const start=useRef(null)
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const { data: expenses = [] } = useExpenses(user?.family_group_id);
  const existing = id ? expenses.find((e) => e.id === id) : null;

  // Movement stays on the sheet. A cancellation returns to the last detent
  // without submitting, dismissing or remounting the form.
  function grab(e) {
    if (!e.isPrimary || e.button !== 0) return
    const sheet=e.currentTarget.parentElement
    e.currentTarget.setPointerCapture(e.pointerId)
    const origin=Number.parseFloat((getComputedStyle(sheet).translate || '').split(' ')[1]) || 0
    start.current={id:e.pointerId, y:e.clientY, time:e.timeStamp, origin, sheet}
  }
  function pull(e) {
    const d=start.current
    if (!d || e.pointerId!==d.id || document.documentElement.dataset.quiet==='true') return
    const y=d.origin + e.clientY - d.y
    const offset=y<0 ? y*.22 : y>36 ? 36+(y-36)*.22 : y
    d.sheet.style.transition='none'
    d.sheet.style.translate='0 '+Math.max(-12,Math.min(54,offset))+'px'
  }
  function settle(e) {
    const d=start.current
    if (!d || d.id!==e.pointerId) return
    start.current=null
    d.sheet.style.removeProperty('transition')
    d.sheet.style.removeProperty('translate')
    if (e.type!=='pointerup') return
    const dy=e.clientY-d.y
    const speed=Math.abs(dy)/Math.max(1,e.timeStamp-d.time)
    if (Math.abs(dy)<6) setFull(v=>!v)
    else if (Math.abs(dy)>18 || speed>.4) setFull(dy<0)
  }

  if (user?.family_role === 'viewer') return <p role="status">Your family access is read-only.</p>;
  return (
    <div className="entry-sheet space-y-4" data-full={full}>
      <button className="grip" aria-label="Expand expense sheet" aria-pressed={full}
        onPointerDown={grab} onPointerMove={pull} onPointerCancel={settle}
        onPointerUp={settle} onLostPointerCapture={settle}
        onClick={e=>{if(!e.detail)setFull(v=>!v)}}/>
      <div className="flex items-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Back"
          className="press flex h-9 w-9 items-center justify-center rounded-full border border-border/70 bg-card text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-[18px] w-[18px]" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-[19px] font-bold leading-tight tracking-[-0.02em]">
            {id ? 'Edit expense' : 'Add expense'}
          </h1>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground">
            {id ? 'Update the details below' : 'Log a new family transaction'}
          </p>
        </div>
      </div>
      {id && !existing && <p role="status">This expense is unavailable on this device. Check sync and try again.</p>}
      {user?.family_group_id && (!id || existing) && (
        <ExpenseForm familyGroupId={user.family_group_id} user={user} existing={existing} />
      )}
    </div>
  );
}