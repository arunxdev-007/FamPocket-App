import { Suspense, useLayoutEffect, useRef } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { navItems } from './SpotlightBottomNav';

export default function AnimatedOutlet() {
  const { pathname } = useLocation();
  const outlet = useOutlet();
  const reduced = useReducedMotion();
  const index = navItems.findIndex(item => item.to === pathname);
  const previous = useRef(index);
  const direction = Math.sign(index - previous.current);
  useLayoutEffect(() => { previous.current = index; }, [index]);
  return <Suspense fallback={<div className="route-loader" role="status" aria-label="Loading page" />}>
    <motion.div key={pathname}
      initial={reduced ? false : {opacity:0.6,x:index < 0 ? 0 : direction * 18,y:index < 0 ? 14 : 0}}
      animate={{opacity:1,x:0,y:0}}
      transition={{duration:0.24,ease:[0.2,0.82,0.25,1]}}>
      {outlet}
    </motion.div>
  </Suspense>;
}
