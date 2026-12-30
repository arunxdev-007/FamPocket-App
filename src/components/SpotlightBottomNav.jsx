import { useRef,useEffect } from 'react'
import { useNavigate, NavLink, useLocation } from 'react-router-dom';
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
  useEffect(() => {
    const node = ref.current.querySelector('.astra-tabs')
    return () => {
      drag.current = null
      node.classList.remove('tracking')
      node.style.removeProperty('--drag')
    }
  }, [pathname])

  function move(e) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.start
    if (!d.moved) {
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return
      const {width, left} = e.currentTarget.getBoundingClientRect()
      Object.assign(d, {width, left, moved:true})
      e.currentTarget.setPointerCapture(e.pointerId)
      e.currentTarget.classList.add('tracking')
    }
    const v = Math.max(0, Math.min(navItems.length - 1,
      navItems.length * (e.clientX - d.left) / d.width - .5))
    d.slot = Math.round(v)
    e.currentTarget.style.setProperty('--drag', v)
  }
  function end(e) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.moved) return
    e.currentTarget.style.removeProperty('--drag')
    e.currentTarget.classList.remove('tracking')
    if (e.type === 'pointerup') {
      ignore.current = performance.now() + 330
      if (d.slot !== index) nav(navItems[d.slot].to)
    }
  }
  return <nav ref={ref} aria-label="Primary"  className="pocket-dock md:hidden">
    <div className="astra-tabs" onPointerDown={e=>{
      if(!e.isPrimary||e.button!==0)return
      ignore.current=0
      drag.current={start:e.clientX,y:e.clientY,id:e.pointerId}
    }} onClickCapture={e=>{if(e.detail&&performance.now()<ignore.current){e.preventDefault();e.stopPropagation()}}}
    onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={e=>{if(e.target===e.currentTarget)end(e)}}
    onPointerLeave={e=>{if(!drag.current?.moved)end(e)}}>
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
