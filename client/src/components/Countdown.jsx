import { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';

/** Shows mm:ss until `until`, and calls onExpire once when it reaches zero. */
export default function Countdown({ until, onExpire, className = '' }) {
  const [now, setNow] = useState(() => Date.now());
  const remaining = Math.max(0, new Date(until).getTime() - now);

  useEffect(() => {
    if (remaining === 0) {
      onExpire?.();
      return undefined;
    }
    const t = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(t);
  }, [now, remaining, onExpire]);

  const m = String(Math.floor(remaining / 60000)).padStart(2, '0');
  const s = String(Math.floor((remaining % 60000) / 1000)).padStart(2, '0');
  const urgent = remaining < 60000;
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono tabular-nums ${urgent ? 'text-rose-600' : ''} ${className}`}>
      <Timer size={15} />
      {m}:{s}
    </span>
  );
}
