-- Persistent conversation storage for MCP AI Workspace
-- Apply with: supabase db push
create extension if not exists pgcrypto;

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  title text not null default 'گفتگوی جدید',
  model text,
  provider text,
  status text not null default 'active' check (status in ('active','archived','deleted')),
  message_count integer not null default 0,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists conversations_workspace_updated_idx
  on public.conversations(workspace_id, updated_at desc) where status <> 'deleted';

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sequence bigint generated always as identity,
  role text not null check (role in ('system','user','assistant','tool')),
  content text not null default '',
  model text,
  status text not null default 'complete' check (status in ('pending','streaming','complete','failed')),
  token_estimate integer,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(conversation_id, sequence)
);
create index if not exists messages_conversation_sequence_idx on public.messages(conversation_id, sequence);

create table if not exists public.tool_calls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  message_id uuid references public.messages(id) on delete set null,
  server_name text,
  tool_name text not null,
  arguments jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued','running','succeeded','failed','cancelled','unknown')),
  external_call_id text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists tool_calls_conversation_created_idx on public.tool_calls(conversation_id, created_at);

create table if not exists public.tool_results (
  id uuid primary key default gen_random_uuid(),
  tool_call_id uuid not null references public.tool_calls(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  result jsonb not null default '{}'::jsonb,
  text_excerpt text,
  is_error boolean not null default false,
  byte_size integer,
  created_at timestamptz not null default now()
);
create index if not exists tool_results_call_idx on public.tool_results(tool_call_id);

create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  message_id uuid references public.messages(id) on delete set null,
  workspace_id uuid not null,
  file_name text not null,
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null,
  storage_path text not null unique,
  checksum_sha256 text,
  extracted_text text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists attachments_conversation_idx on public.attachments(conversation_id, created_at);

create table if not exists public.conversation_summaries (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  from_sequence bigint not null,
  through_sequence bigint not null,
  summary text not null,
  key_facts jsonb not null default '[]'::jsonb,
  decisions jsonb not null default '[]'::jsonb,
  open_tasks jsonb not null default '[]'::jsonb,
  model text,
  created_at timestamptz not null default now(),
  unique(conversation_id, through_sequence)
);
create index if not exists summaries_conversation_idx on public.conversation_summaries(conversation_id, through_sequence desc);

create table if not exists public.context_snapshots (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  through_sequence bigint not null,
  estimated_tokens integer not null default 0,
  context_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists context_snapshots_conversation_idx on public.context_snapshots(conversation_id, created_at desc);

create table if not exists public.model_usage (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  message_id uuid references public.messages(id) on delete set null,
  provider text,
  model text,
  prompt_tokens integer,
  completion_tokens integer,
  total_tokens integer,
  estimated boolean not null default false,
  created_at timestamptz not null default now()
);

-- Workspace isolation is enforced by server-side ownership checks. Browser roles
-- receive no direct table/storage access; only the server service-role key is used.
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.tool_calls enable row level security;
alter table public.tool_results enable row level security;
alter table public.attachments enable row level security;
alter table public.conversation_summaries enable row level security;
alter table public.context_snapshots enable row level security;
alter table public.model_usage enable row level security;

-- Private bucket: files are never exposed through public URLs.
insert into storage.buckets (id, name, public, file_size_limit)
values ('conversation-files', 'conversation-files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;
