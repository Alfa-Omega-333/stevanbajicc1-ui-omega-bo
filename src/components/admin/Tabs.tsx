'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { path: '', label: 'Pregled' },
  { path: '/knowledge', label: 'Sadržaj' },
  { path: '/settings', label: 'Podešavanja' },
  { path: '/install', label: 'Ugradnja' },
  { path: '/conversations', label: 'Razgovori' },
  { path: '/leads', label: 'Kontakti' },
];

export function Tabs({ botId, className }: { botId: string; className?: string }) {
  const pathname = usePathname();
  const base = `/admin/bots/${botId}`;
  return (
    <nav className={className} aria-label="Delovi asistenta">
      {TABS.map((tab) => {
        const href = base + tab.path;
        const current = tab.path === '' ? pathname === base : pathname.startsWith(href);
        return (
          <Link key={tab.path} href={href} aria-current={current ? 'page' : undefined}>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
