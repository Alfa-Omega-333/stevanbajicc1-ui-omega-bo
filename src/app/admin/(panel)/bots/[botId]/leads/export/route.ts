import { isAdmin } from '@/lib/auth/admin';
import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';

/** A spreadsheet treats a cell that starts with = + - @ as a formula; a leading quote stops that. */
function cell(value: unknown): string {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(_request: Request, context: { params: Promise<{ botId: string }> }) {
  if (!(await isAdmin())) return new Response('Unauthorized', { status: 401 });
  const { botId } = await context.params;
  const leads = await repo.listLeads(await database(), botId, 5000);
  const header = ['Datum', 'Vrsta', 'Ime', 'Telefon', 'E-mail', 'Usluga', 'Željeno vreme', 'Napomena', 'Status'];
  const rows = leads.map((lead) =>
    [
      lead.createdAt.toISOString().slice(0, 16).replace('T', ' '),
      lead.kind === 'booking' ? 'Termin' : 'Kontakt',
      lead.name, lead.phone, lead.email, lead.details.service, lead.details.preferredTime, lead.note,
      lead.status === 'done' ? 'Obrađen' : 'Nov',
    ].map(cell).join(','),
  );
  // The byte-order mark makes Excel read the Serbian letters correctly.
  const csv = '﻿' + [header.map(cell).join(','), ...rows].join('\r\n');
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="kontakti-${botId}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
