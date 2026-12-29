import { Suspense, useLayoutEffect, useRef } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { navItems } from './SpotlightBottomNav';

export default function AnimatedOutlet() {
  const { pathname } = useLocation();
  const outlet = useOutlet();
  const index = navItems.findIndex(item => item.to === pathname);
  const previous = useRef(index);
  const direction = Math.sign(index - previous.current);
  useLayoutEffect(() => { previous.current = index; }, [index]);
  return <Suspense fallback={<div className="route-loader" role="status" aria-label="Loading page" />}>
    <div key={pathname} className="astra-route"
      style={{ '--route-x': (index < 0 ? 0 : direction * 8) + 'px', '--route-y': index < 0 ? '10px' : '0px' }}>
      {outlet}
    </div>
  </Suspense>;
}
