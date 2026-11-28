import { notFound } from 'next/navigation';
import { Tabs } from '@/components/admin/Tabs';
import { readableOn } from '@/components/chat/color';
import { BrandMark } from '@/components/chat/BrandMark';
import * as repo from '@/lib/db/repo';
import { database } from '@/lib/runtime';
import styles from '../../../admin.module.css';

export default async function BotLayout(props: { children: React.ReactNode; params: Promise<{ botId: string }> }) {
  const { botId } = await props.params;
  const bot = await repo.getBot(await database(), botId);
  if (!bot) notFound();

  return (
    <>
      <div className={styles.botHead}>
        <span className={styles.botMark} style={{ background: bot.accentColor, color: readableOn(bot.accentColor) }}>
          <BrandMark size={26} />
        </span>
        <div>
          <h1>{bot.name}</h1>
          <p>
            {bot.businessName}
            {!bot.active && <span className={styles.off}> – isključen</span>}
          </p>
        </div>
      </div>
      <Tabs botId={bot.id} className={styles.tabs} />
      {props.children}
    </>
  );
}
