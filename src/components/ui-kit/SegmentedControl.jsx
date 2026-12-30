import { memo } from 'react';
import { cn } from '@/lib/utils';

// One track survives selection changes. The browser can retarget its current
// transform without measuring a departing button or rendering a second copy.
function SegmentedControl({ options = [], value, onChange, className = '', small = false }) {
  const selected = options.findIndex(item => item.value === value);
  function move(event, index) {
    const last = options.length - 1;
    const next = {
      ArrowLeft: index ? index - 1 : last,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next == null) return;
    event.preventDefault();
    event.currentTarget.parentElement.querySelectorAll('[role=tab]')[next].focus();
    if (next !== selected) onChange(options[next].value);
  }
  return (
    <div role="tablist" className={cn('segments', className)}
      style={{ '--count': options.length }}>
      {selected >= 0 && <span aria-hidden="true" className="segment-rail">
        <i style={{ transform: 'translateX(' + selected * 100 + '%)' }} />
      </span>}
      {options.map((opt, index) => (
        <button key={opt.value} type="button" role="tab"
          aria-selected={index === selected}
          tabIndex={index === Math.max(selected, 0) ? 0 : -1}
          onKeyDown={event => move(event, index)}
          onClick={() => onChange(opt.value)}
          className={cn('flex items-center justify-center gap-1.5 font-medium',
            small ? 'text-[11.5px]' : 'text-[12.5px]')}>
          {opt.icon && <opt.icon className={cn('shrink-0', small ? 'w-3.5 h-3.5' : 'w-4 h-4')} />}
          <span>{opt.label}</span>
        </button>
      ))}
    </div>
  );
}

export default memo(SegmentedControl);
