-- MailPulse local intelligence layer. Gmail remains the source of truth;
-- these tables are the index, analytics, contacts, and campaign store.

create table if not exists mp_settings (
  user_id text primary key,
  timezone text not null default 'Africa/Casablanca',
  send_delay_ms integer not null default 8000,
  max_campaign_size integer not null default 50,
  retry_count integer not null default 2,
  sender_name text,
  sender_email text,
  default_signature_id text,
  auto_sync boolean not null default true,
  sync_interval_min integer not null default 15,
  sync_depth text not null default '90d',
  theme text not null default 'dark',
  ai_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists mp_accounts (
  user_id text primary key,
  google_email text,
  display_name text,
  photo_url text,
  connected boolean not null default false,
  connected_at timestamptz,
  last_sync_at timestamptz,
  last_sync_status text,
  last_sync_error text,
  last_gmail_ok_at timestamptz,
  history_id text,
  messages_synced integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists mp_email_messages (
  id text primary key,
  user_id text not null,
  gmail_message_id text not null,
  thread_id text not null,
  internal_date timestamptz,
  from_email text,
  from_name text,
  to_emails text not null default '[]',
  cc_emails text not null default '[]',
  bcc_emails text not null default '[]',
  subject text,
  snippet text,
  body_text text,
  body_html text,
  direction text not null,
  is_read boolean not null default true,
  is_starred boolean not null default false,
  is_important boolean not null default false,
  has_attachments boolean not null default false,
  label_ids text not null default '[]',
  size_bytes integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, gmail_message_id)
);

create index if not exists mp_email_user_date_idx
  on mp_email_messages (user_id, internal_date desc);
create index if not exists mp_email_user_from_idx
  on mp_email_messages (user_id, from_email);
create index if not exists mp_email_user_dir_idx
  on mp_email_messages (user_id, direction);
create index if not exists mp_email_user_read_idx
  on mp_email_messages (user_id, is_read);
create index if not exists mp_email_user_thread_idx
  on mp_email_messages (user_id, thread_id);
create index if not exists mp_email_gmail_id_idx
  on mp_email_messages (gmail_message_id);

create table if not exists mp_email_threads (
  id text primary key,
  user_id text not null,
  gmail_thread_id text not null,
  subject text,
  participants text not null default '[]',
  snippet text,
  message_count integer not null default 0,
  first_message_at timestamptz,
  last_message_at timestamptz,
  is_inbox boolean not null default false,
  is_read boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, gmail_thread_id)
);

create index if not exists mp_thread_user_last_idx
  on mp_email_threads (user_id, last_message_at desc);

create table if not exists mp_labels (
  id text primary key,
  user_id text not null,
  gmail_label_id text not null,
  name text not null,
  type text,
  messages_total integer,
  messages_unread integer,
  unique (user_id, gmail_label_id)
);

create table if not exists mp_contacts (
  id text primary key,
  user_id text not null,
  email text not null,
  first_name text,
  last_name text,
  company text,
  position text,
  phone text,
  linkedin_url text,
  website text,
  notes text,
  custom_message text,
  source text not null default 'manual',
  last_interaction_at timestamptz,
  messages_received integer not null default 0,
  messages_sent integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, email)
);

create index if not exists mp_contacts_user_email_idx
  on mp_contacts (user_id, email);

create table if not exists mp_contact_lists (
  id text primary key,
  user_id text not null,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists mp_contact_list_members (
  list_id text not null,
  contact_id text not null,
  primary key (list_id, contact_id)
);

create table if not exists mp_signatures (
  id text primary key,
  user_id text not null,
  name text not null,
  body text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists mp_templates (
  id text primary key,
  user_id text not null,
  name text not null,
  subject_template text not null,
  body_template text not null,
  is_html boolean not null default false,
  signature_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists mp_campaigns (
  id text primary key,
  user_id text not null,
  name text not null,
  template_id text,
  list_id text,
  status text not null default 'DRAFT',
  send_mode text not null default 'send',
  scheduled_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  delay_ms integer not null default 8000,
  max_recipients integer not null default 50,
  from_identity text,
  attachment_name text,
  attachment_mime text,
  attachment_data text,
  total_recipients integer not null default 0,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  skipped_count integer not null default 0,
  replied_count integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mp_campaigns_user_idx
  on mp_campaigns (user_id, created_at desc);
create index if not exists mp_campaigns_status_idx
  on mp_campaigns (user_id, status);

create table if not exists mp_campaign_recipients (
  id text primary key,
  campaign_id text not null,
  contact_id text,
  email text not null,
  first_name text,
  last_name text,
  company text,
  position text,
  custom_message text,
  personalized_subject text,
  personalized_body text,
  gmail_message_id text,
  gmail_thread_id text,
  status text not null default 'PENDING',
  error_message text,
  sent_at timestamptz,
  reply_detected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, email)
);

create index if not exists mp_recip_campaign_status_idx
  on mp_campaign_recipients (campaign_id, status);
create index if not exists mp_recip_thread_idx
  on mp_campaign_recipients (gmail_thread_id);

create table if not exists mp_audit_logs (
  id text primary key,
  user_id text not null,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists mp_audit_user_idx
  on mp_audit_logs (user_id, created_at desc);

create table if not exists mp_sync_jobs (
  id text primary key,
  user_id text not null,
  kind text not null,
  status text not null,
  messages_synced integer not null default 0,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists mp_attachments (
  id text primary key,
  user_id text not null,
  name text not null,
  mime text not null,
  size_bytes integer not null,
  data_base64 text not null,
  created_at timestamptz not null default now()
);
