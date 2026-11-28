// One schema for both engines: PGlite locally and in tests, Postgres (Supabase) in production.
// Every statement is safe to run again.
export const SCHEMA_SQL = `
create table if not exists bots (
  id text primary key,
  name text not null,
  business_name text not null,
  language text not null default 'sr',
  tone text not null default 'friendly',
  facts text not null default '',
  rules text not null default '',
  greeting text not null default '',
  suggestions jsonb not null default '[]'::jsonb,
  model text not null default 'anthropic/claude-haiku-5.5',
  accent_color text not null default '#C9A75E',
  position text not null default 'right',
  allowed_origins jsonb not null default '[]'::jsonb,
  notify_email text,
  handoff_phone text,
  handoff_email text,
  privacy_url text,
  strict_amounts boolean not null default true,
  monthly_message_limit integer not null default 2000,
  canary text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Added after the first release; safe to run on a database that already has it.
alter table bots add column if not exists theme text not null default 'light';

create table if not exists sources (
  id serial primary key,
  bot_id text not null references bots(id) on delete cascade,
  kind text not null,
  title text not null,
  url text,
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists sources_bot_idx on sources(bot_id);

create table if not exists chunks (
  id serial primary key,
  bot_id text not null references bots(id) on delete cascade,
  source_id integer not null references sources(id) on delete cascade,
  heading text,
  text text not null
);
create index if not exists chunks_bot_idx on chunks(bot_id);

create table if not exists conversations (
  id text primary key,
  bot_id text not null references bots(id) on delete cascade,
  visitor_hash text not null,
  page_url text,
  needs_human boolean not null default false,
  flagged boolean not null default false,
  message_count integer not null default 0,
  started_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create index if not exists conversations_bot_idx on conversations(bot_id, last_message_at desc);

create table if not exists messages (
  id text not null,
  conversation_id text not null references conversations(id) on delete cascade,
  position integer not null,
  role text not null,
  parts jsonb not null,
  created_at timestamptz not null default now(),
  primary key (conversation_id, id)
);

create table if not exists leads (
  id serial primary key,
  bot_id text not null references bots(id) on delete cascade,
  conversation_id text references conversations(id) on delete set null,
  kind text not null,
  name text not null,
  email text,
  phone text,
  note text,
  details jsonb not null default '{}'::jsonb,
  consent boolean not null default false,
  status text not null default 'new',
  created_at timestamptz not null default now()
);
create index if not exists leads_bot_idx on leads(bot_id, created_at desc);

create table if not exists events (
  id serial primary key,
  bot_id text not null references bots(id) on delete cascade,
  conversation_id text,
  kind text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists events_bot_idx on events(bot_id, created_at desc);

create table if not exists rate_hits (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (key, window_start)
);

create table if not exists usage_monthly (
  bot_id text not null references bots(id) on delete cascade,
  month text not null,
  messages integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  primary key (bot_id, month)
);
`;
