import { Suspense, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { navItems } from './SpotlightBottomNav';

export default function AnimatedOutlet() {
  const { pathname } = useLocation();
  const outlet = useOutlet();
  const index = navItems.findIndex(item => item.to === pathname);
  const previous = useRef(index);
  const from = previous.current;
  const direction = Math.sign(index - from);
  useLayoutEffect(() => { previous.current = index; }, [index]);
  return <Suspense fallback={<div className="route-loader" role="status" aria-label="Loading page" />}>
    <RouteFrame key={pathname} pathname={pathname} index={index} direction={direction}>
      {outlet}
    </RouteFrame>
  </Suspense>;
}

// Keep the arrival vector fixed while data observers update the destination.
function RouteFrame({ pathname, index, direction, children }) {
  const [origin] = useState(() => ({
    '--route-x': (index < 0 ? 0 : direction * 10) + 'px',
    '--route-y': index < 0 ? '10px' : '0px',
  }));
  return (
    <div className="astra-route" data-entry={pathname === '/add-expense' || pathname.startsWith('/edit-expense/')}
      style={origin}>
      {children}
    </div>
  );
}
