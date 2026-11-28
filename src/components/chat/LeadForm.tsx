'use client';

import { type FormEvent, useId, useState } from 'react';
import type { Strings } from './strings';
import styles from './chat.module.css';

export type LeadFormInput = {
  kind: 'contact' | 'booking';
  name: string;
  phone?: string;
  email?: string;
  note?: string;
  service?: string;
  preferredTime?: string;
};

type Props = {
  kind?: 'contact' | 'booking';
  reason?: string;
  service?: string;
  t: Strings;
  privacyUrl: string | null;
  onSubmit: (lead: LeadFormInput) => Promise<boolean>;
  onCancel: () => void;
};

export function LeadForm({ kind = 'contact', reason, service, t, privacyUrl, onSubmit, onCancel }: Props) {
  const id = useId();
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? '').trim();
    if (value('name').length < 2) return setProblem(t.needName);
    if (!value('phone') && !value('email')) return setProblem(t.needContact);
    if (!data.get('consent')) return setProblem(t.needConsent);

    setProblem(null);
    setSending(true);
    const ok = await onSubmit({
      kind,
      name: value('name'),
      phone: value('phone') || undefined,
      email: value('email') || undefined,
      note: value('note') || undefined,
      service: value('service') || undefined,
      preferredTime: value('preferredTime') || undefined,
    });
    setSending(false);
    if (!ok) setProblem(t.formFailed);
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <h2>{kind === 'booking' ? t.formBooking : t.formContact}</h2>
      {reason && <p className={styles.formReason}>{reason}</p>}

      <label htmlFor={`${id}-name`}>{t.name}</label>
      <input id={`${id}-name`} name="name" autoComplete="name" maxLength={120} required />

      <label htmlFor={`${id}-phone`}>{t.phone}</label>
      <input id={`${id}-phone`} name="phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={30} />

      <label htmlFor={`${id}-email`}>{t.email}</label>
      <input id={`${id}-email`} name="email" type="email" autoComplete="email" maxLength={200} />

      {kind === 'booking' && (
        <>
          <label htmlFor={`${id}-service`}>{t.service}</label>
          <input id={`${id}-service`} name="service" defaultValue={service ?? ''} maxLength={120} />

          <label htmlFor={`${id}-time`}>{t.preferredTime}</label>
          <input id={`${id}-time`} name="preferredTime" maxLength={120} />
        </>
      )}

      <label htmlFor={`${id}-note`}>
        {t.note} <span>({t.optional})</span>
      </label>
      <textarea id={`${id}-note`} name="note" rows={2} maxLength={1000} />

      <label className={styles.consent}>
        <input type="checkbox" name="consent" />
        <span>
          {t.consent}{' '}
          {privacyUrl && (
            <a href={privacyUrl} target="_blank" rel="noopener noreferrer">
              {t.privacy}
            </a>
          )}
        </span>
      </label>

      {problem && (
        <p className={styles.formProblem} role="alert">
          {problem}
        </p>
      )}

      <div className={styles.formActions}>
        <button type="submit" disabled={sending}>
          {sending ? t.sending : kind === 'booking' ? t.submitBooking : t.submitContact}
        </button>
        <button type="button" onClick={onCancel} disabled={sending}>
          {t.cancel}
        </button>
      </div>
    </form>
  );
}
