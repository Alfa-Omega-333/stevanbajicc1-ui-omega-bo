import type { Metadata } from 'next';
import Link from 'next/link';
import { logout } from '@/app/admin/actions';
import { BrandMark } from '@/components/chat/BrandMark';
import { requireAdmin } from '@/lib/auth/admin';
import { modelMode } from '@/lib/runtime';
import styles from '../admin.module.css';

export const metadata: Metadata = { title: 'Panel · Alfa & Omega', robots: { index: false } };

const MODE_LABEL = {
  anthropic: null,
  gateway: null,
  demo: 'Demo režim: bez AI modela',
  unconfigured: 'AI model nije podešen',
} as const;

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const mode = MODE_LABEL[modelMode()];
  return (
    <>
      <header className={styles.bar}>
        <Link href="/admin" className={styles.brand}>
          <BrandMark size={30} metal />
          <span>Alfa &amp; Omega</span>
          <i>Panel</i>
        </Link>
        {mode && <span className={styles.mode}>{mode}</span>}
        <Link href="/" className={styles.barLink}>
          Sajt
        </Link>
        <form action={logout}>
          <button type="submit">Odjava</button>
        </form>
      </header>
      <main className={styles.main}>{children}</main>
    </>
  );
}
