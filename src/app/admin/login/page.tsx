import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { login } from '@/app/admin/actions';
import { adminPassword, isAdmin } from '@/lib/auth/admin';
import styles from '../admin.module.css';

export const metadata: Metadata = { title: 'Prijava · Alfa & Omega', robots: { index: false } };

const ERRORS: Record<string, string> = {
  password: 'Lozinka nije tačna.',
  wait: 'Previše pokušaja. Sačekajte deset minuta.',
};

export default async function LoginPage(props: { searchParams: Promise<{ error?: string }> }) {
  if (await isAdmin()) redirect('/admin');
  const { error } = await props.searchParams;
  const configured = Boolean(adminPassword());
  const usingDevDefault = !process.env.ADMIN_PASSWORD && process.env.NODE_ENV !== 'production';

  return (
    <main className={styles.login}>
      <form action={login} className={styles.loginCard}>
        <p className={styles.eyebrow}>Alfa &amp; Omega</p>
        <h1>Panel za botove</h1>
        {!configured && (
          <p className={styles.problem}>
            Lozinka nije podešena. Dodajte promenljivu ADMIN_PASSWORD u podešavanja aplikacije.
          </p>
        )}
        {error && ERRORS[error] && (
          <p className={styles.problem} role="alert">
            {ERRORS[error]}
          </p>
        )}
        <div className={styles.field}>
          <label htmlFor="password">Lozinka</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus />
          {usingDevDefault && (
            <span className={styles.help}>Na ovom računaru lozinka je „omega-dev“. Pre objave podesite ADMIN_PASSWORD.</span>
          )}
        </div>
        <button type="submit" className={styles.button}>
          Prijavi se
        </button>
      </form>
    </main>
  );
}
