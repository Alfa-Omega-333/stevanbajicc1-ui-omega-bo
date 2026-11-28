import Link from 'next/link';
import { setLeadStatus } from '@/app/admin/actions';
import { formatDateTime } from '@/lib/admin/format';
import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';
import styles from '../../../../admin.module.css';

export default async function LeadsPage(props: { params: Promise<{ botId: string }> }) {
  const { botId } = await props.params;
  const leads = await repo.listLeads(await database(), botId);

  if (leads.length === 0) {
    return (
      <p className={styles.empty}>
        Još nema kontakata. Pojaviće se ovde kad posetilac pošalje formu za kontakt ili termin.
      </p>
    );
  }

  return (
    <>
      <div className={styles.pageHead}>
        <p className={styles.muted}>{leads.length} ukupno</p>
        <a href={`/admin/bots/${botId}/leads/export`} className={styles.buttonQuiet}>
          Preuzmi kao tabelu (CSV)
        </a>
      </div>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Primljeno</th>
              <th>Vrsta</th>
              <th>Ime</th>
              <th>Kontakt</th>
              <th>Detalji</th>
              <th>Stanje</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => (
              <tr key={lead.id}>
                <td>
                  {lead.conversationId ? (
                    <Link href={`/admin/bots/${botId}/conversations/${lead.conversationId}`}>{formatDateTime(lead.createdAt)}</Link>
                  ) : (
                    formatDateTime(lead.createdAt)
                  )}
                </td>
                <td>{lead.kind === 'booking' ? 'Termin' : 'Kontakt'}</td>
                <td>{lead.name}</td>
                <td>
                  {lead.phone && <div>{lead.phone}</div>}
                  {lead.email && <div>{lead.email}</div>}
                </td>
                <td>
                  {lead.details.service ? <div>Usluga: {String(lead.details.service)}</div> : null}
                  {lead.details.preferredTime ? <div>Vreme: {String(lead.details.preferredTime)}</div> : null}
                  {lead.note && <div className={styles.muted}>{lead.note}</div>}
                </td>
                <td>
                  <form action={setLeadStatus.bind(null, botId, lead.id, lead.status === 'done' ? 'new' : 'done')}>
                    <button type="submit" className={styles.buttonQuiet}>
                      {lead.status === 'done' ? 'Obrađen' : 'Označi kao obrađen'}
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
