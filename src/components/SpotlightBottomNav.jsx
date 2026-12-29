import { useRef,useEffect } from 'react'
import {useNavigate} from 'react-router-dom'
import { NavLink, useLocation } from 'react-router-dom';
import { Home, PieChart, Target, Users, Settings } from 'lucide-react';
import AddExpenseFab from '@/components/AddExpenseFab';

// Single source of truth for the five FamPocket tabs — shared with Layout's
// desktop sidebar so adding a tab updates both surfaces at once.
export const navItems = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/insights', label: 'Insights', icon: PieChart },
  { to: '/goals', label: 'Goals', icon: Target },
  { to: '/family', label: 'Family', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];


export default function SpotlightBottomNav({showFab=false,onAddExpense}) {
  const {pathname}=useLocation();
  const index = navItems.findIndex(item => item.to === pathname);
  const nav=useNavigate()
  const ref=useRef(null),drag=useRef(null),ignore=useRef(0)
  useEffect(()=>{
    const update=()=>ref.current?.classList.toggle('compact',window.scrollY>150)
    window.addEventListener('scroll',update,{passive:true});update()
    return ()=>window.removeEventListener('scroll',update)
  },[])
  function move(e){
    const d=drag.current
    if(!d||d.id!==e.pointerId||Math.abs(e.clientX-d.start)<7&&!d.moved)return
    d.moved=true
    const el=e.currentTarget
    el.setPointerCapture(e.pointerId)
    const v=Math.min(4,Math.max(0,5*(e.clientX-d.left)/d.width-.5))
    d.slot=Math.round(v)
    el.style.setProperty('--drag',v)
    if(document.documentElement.dataset.quiet!=='true')el.style.setProperty('--glide',((v-d.slot)*86+50)+'%')
    el.classList.add('tracking')
  }
  function end(e){
    const d=drag.current;drag.current=null
    e.currentTarget.style.removeProperty('--drag')
    e.currentTarget.style.removeProperty('--glide')
    e.currentTarget.classList.remove('tracking')
    if(d?.moved&&e.type==='pointerup'){
      ignore.current=performance.now()+330
      if(d.slot!==index)nav(navItems[d.slot].to)
    }
  }
  return <nav ref={ref} aria-label="Primary"  className="pocket-dock md:hidden">
    <div className="astra-tabs" onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0)return
      ignore.current=0
      const {width,left}=e.currentTarget.getBoundingClientRect()
      drag.current={width,left,start:e.clientX,id:e.pointerId}
    }} onClickCapture={e=>{if(e.detail&&performance.now()<ignore.current){e.preventDefault();e.stopPropagation()}}}
    onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      {index >= 0 && <span className="dock-selection" aria-hidden="true" style={{ '--slot': index }} />}
    {navItems.map(({to,label,icon:Icon,end})=>{
      const active = pathname === to;
      return <NavLink draggable={false} key={to} data-tab={label} to={to} end={end} className={active?'current':''}>
        <Icon size={21} strokeWidth={active?2.4:1.8} />
        <span>{label}</span>
      </NavLink>;
    })}
    </div>
    {showFab && <AddExpenseFab onClick={onAddExpense} />}
  </nav>;
}
