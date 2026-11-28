import Link from 'next/link';
import { formatDateTime } from '@/lib/admin/format';
import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';
import styles from '../../../../admin.module.css';

export default async function ConversationsPage(props: { params: Promise<{ botId: string }> }) {
  const { botId } = await props.params;
  const conversations = await repo.listConversations(await database(), botId, 200);

  if (conversations.length === 0) {
    return <p className={styles.empty}>Još nema razgovora. Pojaviće se ovde čim neko napiše prvu poruku.</p>;
  }

  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Poslednja poruka</th>
            <th>Poruka</th>
            <th>Stanje</th>
            <th>Stranica</th>
          </tr>
        </thead>
        <tbody>
          {conversations.map((conversation) => (
            <tr key={conversation.id}>
              <td>
                <Link href={`/admin/bots/${botId}/conversations/${conversation.id}`}>
                  {formatDateTime(conversation.lastMessageAt)}
                </Link>
              </td>
              <td>{conversation.messageCount}</td>
              <td>
                {conversation.needsHuman && (
                  <span className={styles.tag} data-kind="warn">
                    Traži osobu
                  </span>
                )}{' '}
                {conversation.flagged && (
                  <span className={styles.tag} data-kind="alert">
                    Za proveru
                  </span>
                )}
              </td>
              <td className={styles.muted}>{conversation.pageUrl ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
