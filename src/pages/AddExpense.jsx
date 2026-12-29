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

  if (user?.family_role === 'viewer') return <p role="status">Your family access is read-only.</p>;
  return (
    <div className="entry-sheet space-y-4" data-full={full}>
      <button className="grip" aria-label="Expand expense sheet" aria-pressed={full} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);start.current=[e.clientY,e.timeStamp]}}
        onPointerMove={e=>{if(start.current)e.currentTarget.closest('.astra-route')?.style.setProperty('--pull',Math.max(-20,Math.min(44,(e.clientY-start.current[0])*.55))+'px')}}
        onPointerCancel={e=>{start.current=null;e.currentTarget.closest('.astra-route')?.style.removeProperty('--pull')}}
        onPointerUp={e=>{
          if(!start.current)return
          const dy=e.clientY-start.current[0],dt=Math.max(1,e.timeStamp-start.current[1])
          start.current=null
          e.currentTarget.closest('.astra-route')?.style.removeProperty('--pull')
          setFull(Math.abs(dy)>24||Math.abs(dy)>7&&Math.abs(dy/dt)>.4?dy<0:!full)
        }}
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