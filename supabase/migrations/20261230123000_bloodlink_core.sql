create table if not exists public.users (
  id text primary key,
  email varchar(255) not null unique,
  full_name varchar(150) not null,
  password_hash varchar(255) not null,
  role varchar(30) not null default 'donor',
  is_active boolean not null default true,
  email_verified boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists ix_users_email on public.users (email);

create table if not exists public.refresh_tokens (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  token_hash varchar(64) not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index if not exists ix_refresh_tokens_user_id on public.refresh_tokens (user_id);

create table if not exists public.donor_profiles (
  id text primary key,
  user_id text not null unique references public.users(id) on delete cascade,
  blood_group varchar(3) not null,
  city varchar(100) not null,
  district varchar(100),
  is_available boolean not null default true,
  is_verified boolean not null default false,
  last_donation_date date,
  created_at timestamptz not null default now()
);
create index if not exists ix_donor_profiles_blood_group on public.donor_profiles (blood_group);
create index if not exists ix_donor_profiles_city on public.donor_profiles (city);
create index if not exists ix_donor_profiles_district on public.donor_profiles (district);
create index if not exists ix_donor_profiles_user_id on public.donor_profiles (user_id);

create table if not exists public.blood_requests (
  id text primary key,
  requester_id text not null references public.users(id) on delete cascade,
  blood_group varchar(3) not null,
  units_required integer not null check (units_required between 1 and 20),
  hospital_name varchar(180) not null,
  city varchar(100) not null,
  district varchar(100),
  required_by date not null,
  urgency varchar(20) not null default 'normal',
  notes text,
  status varchar(30) not null default 'pending',
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists ix_blood_requests_requester_id on public.blood_requests (requester_id);
create index if not exists ix_blood_requests_blood_group on public.blood_requests (blood_group);
create index if not exists ix_blood_requests_city on public.blood_requests (city);
create index if not exists ix_blood_requests_district on public.blood_requests (district);
create index if not exists ix_blood_requests_status on public.blood_requests (status);

create table if not exists public.conversations (
  id text primary key,
  created_by text not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id text not null references public.conversations(id) on delete cascade,
  user_id text not null references public.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists ix_conversation_members_user_id on public.conversation_members (user_id);

create table if not exists public.messages (
  id text primary key,
  conversation_id text not null references public.conversations(id) on delete cascade,
  sender_id text not null references public.users(id) on delete cascade,
  content text not null,
  delivered boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ix_messages_conversation_id on public.messages (conversation_id);
create index if not exists ix_messages_sender_id on public.messages (sender_id);
create index if not exists ix_messages_created_at on public.messages (created_at);

create table if not exists public.notifications (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  kind varchar(40) not null,
  title varchar(160) not null,
  preview varchar(300) not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ix_notifications_user_id on public.notifications (user_id);

alter table public.users enable row level security;
alter table public.refresh_tokens enable row level security;
alter table public.donor_profiles enable row level security;
alter table public.blood_requests enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.conversation_members enable row level security;
alter table public.notifications enable row level security;
