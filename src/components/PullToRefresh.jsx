import { useEffect, useRef, useState } from 'react';
import { Loader2, ChevronDown } from 'lucide-react';

const THRESHOLD = 70;
const MAX_PULL = 100;

// Native-feeling pull-to-refresh for touch devices. Attaches to the window so it
// works with the app's window-scroll layout, only activating when the page is
// scrolled to the very top. Desktop/mouse users are unaffected (no touch events).
export default function PullToRefresh({ onRefresh, children }) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [active, setActive] = useState(false);

  const startY = useRef(null);
  const pullRef = useRef(0);
  const refreshingRef = useRef(false);

  useEffect(() => {
    function onTouchStart(e) {
      if (window.scrollY > 0 || refreshingRef.current) {
        startY.current = null;
        return;
      }
      startY.current = e.touches[0].clientY;
      setActive(true);
    }

    function onTouchMove(e) {
      if (startY.current == null || refreshingRef.current) return;
      const dy = e.touches[0].clientY - startY.current;
      if (window.scrollY <= 0 && dy > 0) {
        e.preventDefault();
        const p = Math.min(dy * 0.5, MAX_PULL);
        pullRef.current = p;
        setPull(p);
      }
    }

    function endPull() {
      if (startY.current == null) return;
      startY.current = null;
      setActive(false);
      if (pullRef.current >= THRESHOLD && !refreshingRef.current) {
        refreshingRef.current = true;
        setRefreshing(true);
        pullRef.current = 0;
        setPull(0);
        Promise.resolve(onRefresh?.()).finally(() => {
          refreshingRef.current = false;
          setRefreshing(false);
        });
      } else {
        pullRef.current = 0;
        setPull(0);
      }
    }

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', endPull);
    window.addEventListener('touchcancel', endPull);
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', endPull);
      window.removeEventListener('touchcancel', endPull);
    };
  }, [onRefresh]);

  const progress = Math.min(pull / THRESHOLD, 1);

  return (
    <div className="relative">
      <div
        className="flex items-center justify-center overflow-hidden text-primary"
        style={{
          height: refreshing ? 48 : pull,
          opacity: pull > 2 || refreshing ? 1 : 0,
          transition: active ? 'none' : 'height 0.25s ease, opacity 0.2s ease',
        }}
      >
        <div
          style={{
            transform: refreshing ? 'none' : `rotate(${progress * 180}deg)`,
            transition: active ? 'none' : 'transform 0.2s ease',
          }}
        >
          {refreshing ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <ChevronDown className="w-5 h-5" style={{ opacity: progress }} />
          )}
        </div>
      </div>
      {children}
    </div>
  );
}