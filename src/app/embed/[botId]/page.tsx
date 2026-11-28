import type { Metadata } from 'next';
import { ChatApp } from '@/components/chat/ChatApp';

export const metadata: Metadata = { title: 'Omega', robots: { index: false } };

export default async function EmbedPage(props: {
  params: Promise<{ botId: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const { botId } = await props.params;
  const { mode } = await props.searchParams;
  return <ChatApp botId={botId} mode={mode === 'inline' ? 'inline' : 'panel'} />;
}
