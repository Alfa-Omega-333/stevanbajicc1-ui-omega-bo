'use client';

import { useEffect, useState } from 'react';

/** The sign on the door: it is open, whatever the hour. */
export function OpenNow({ className }: { className?: string }) {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    const tick = () =>
      setTime(new Date().toLocaleTimeString('sr-Latn-RS', { hour: '2-digit', minute: '2-digit', hour12: false }));
    tick();
    const timer = setInterval(tick, 20_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <p className={className}>
      <span aria-hidden="true" />
      {time ? `Otvoreno. Sada je ${time}.` : 'Otvoreno.'}
    </p>
  );
}
