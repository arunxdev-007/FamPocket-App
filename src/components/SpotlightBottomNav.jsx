import { motion } from 'framer-motion';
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
  return <nav aria-label="Primary" className="pocket-dock md:hidden">
    {navItems.map(({to,label,icon:Icon,end})=>{
      const active = pathname === to;
      return <NavLink key={to} to={to} end={end} className={active?'current':''}>
        {active && <motion.span layoutId="dock-selection" className="dock-selection"
          transition={{type:'spring',stiffness:460,damping:36,mass:0.85}} />}
        <Icon size={21} strokeWidth={active?2.4:1.8} />
        <span>{label}</span>
      </NavLink>;
    })}
    {showFab && <AddExpenseFab onClick={onAddExpense} />}
  </nav>;
}
