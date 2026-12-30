import { memo } from 'react';

// Fine engraved lines on the statement's edge, separate from the data plot.
export default memo(function StatementMark() {
  return (
    <svg aria-hidden="true" className="statement-mark" viewBox="0 0 168 96"
      fill="none" stroke="currentColor" strokeWidth=".65">
      {Array.from({ length: 14 }, (_, i) =>
        <path key={i} d={`M${i * 4} -1 Q${64 + i * 5} ${114 - i * 6} 169 ${78 - i * 5}`} />
      )}
    </svg>
  );
});
