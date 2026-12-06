create type account_type as enum ('primary_bank','secondary_bank','savings','cash','upi','other');
create type txn_kind as enum ('income','expense','family_support','transfer_out','transfer_in','refund','reimbursement','recovery');
create type category_kind as enum ('income','expense');
create type bonus_status as enum ('expected','received','cancelled');
create type recurrence_unit as enum ('week','month','year','custom_days');
create type goal_priority as enum ('low','medium','high');

create function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  currency char(3) not null default 'INR',
  locale text not null default 'en-IN',
  timezone text not null default 'Asia/Kolkata',
  theme text not null default 'dark' check (theme in ('dark','light')),
  budget_rollover boolean not null default false,
  alert_thresholds smallint[] not null default '{70,90,100}',
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type account_type not null,
  opening_balance_paise bigint not null default 0,
  currency char(3) not null default 'INR',
  description text,
  is_liability boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  kind category_kind not null,
  parent_id uuid,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, kind, name),
  foreign key (parent_id, user_id) references categories (id, user_id) on delete set null (parent_id)
);

create table merchants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);

create table family_recipients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  relation text not null,
  notes text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null,
  kind txn_kind not null,
  amount_paise bigint not null check (amount_paise > 0),
  occurred_on date not null,
  category_id uuid,
  merchant_id uuid,
  recipient_id uuid,
  refund_of uuid,
  income_source text,
  description text,
  payment_method text,
  reference_no text,
  notes text,
  purpose text,
  is_recoverable boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references accounts (id, user_id) on delete restrict,
  foreign key (category_id, user_id) references categories (id, user_id) on delete set null (category_id),
  foreign key (merchant_id, user_id) references merchants (id, user_id) on delete set null (merchant_id),
  foreign key (recipient_id, user_id) references family_recipients (id, user_id) on delete set null (recipient_id),
  foreign key (refund_of, user_id) references transactions (id, user_id) on delete set null (refund_of),
  check (kind <> 'family_support' or recipient_id is not null),
  check (kind <> 'income' or income_source is not null),
  check (is_recoverable = false or kind = 'family_support')
);

create table transaction_transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  out_txn_id uuid not null,
  in_txn_id uuid not null,
  created_at timestamptz not null default now(),
  unique (out_txn_id),
  unique (in_txn_id),
  check (out_txn_id <> in_txn_id),
  foreign key (out_txn_id, user_id) references transactions (id, user_id) on delete cascade,
  foreign key (in_txn_id, user_id) references transactions (id, user_id) on delete cascade
);

create table budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null,
  amount_paise bigint not null check (amount_paise >= 0),
  alert_thresholds smallint[],
  rollover boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category_id),
  foreign key (category_id, user_id) references categories (id, user_id) on delete cascade
);

create table financial_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  target_paise bigint not null check (target_paise > 0),
  target_date date,
  priority goal_priority not null default 'medium',
  is_emergency_fund boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index one_emergency_fund_per_user on financial_goals (user_id) where is_emergency_fund;

create table goal_allocations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null,
  amount_paise bigint not null check (amount_paise <> 0),
  allocated_on date not null default current_date,
  note text,
  created_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references financial_goals (id, user_id) on delete cascade
);

create table recurring_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  kind txn_kind not null check (kind in ('income','expense','family_support')),
  amount_paise bigint not null check (amount_paise > 0),
  account_id uuid not null,
  category_id uuid,
  merchant_id uuid,
  recipient_id uuid,
  income_source text,
  unit recurrence_unit not null,
  interval_count smallint not null default 1 check (interval_count > 0),
  next_due_on date not null,
  last_confirmed_on date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (account_id, user_id) references accounts (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references categories (id, user_id) on delete set null (category_id),
  foreign key (merchant_id, user_id) references merchants (id, user_id) on delete set null (merchant_id),
  foreign key (recipient_id, user_id) references family_recipients (id, user_id) on delete set null (recipient_id)
);

create table bonus_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bonus_type text not null,
  expected_paise bigint not null check (expected_paise >= 0),
  actual_paise bigint check (actual_paise > 0),
  expected_on date,
  received_on date,
  status bonus_status not null default 'expected',
  income_txn_id uuid,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (income_txn_id, user_id) references transactions (id, user_id) on delete set null (income_txn_id),
  check (status <> 'received' or (actual_paise is not null and received_on is not null))
);

create table attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  transaction_id uuid not null,
  storage_path text not null,
  file_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp','application/pdf')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  created_at timestamptz not null default now(),
  foreign key (transaction_id, user_id) references transactions (id, user_id) on delete cascade
);

create index on accounts (user_id);
create index on transactions (user_id, occurred_on desc);
create index on transactions (user_id, account_id, occurred_on);
create index on transactions (user_id, kind, occurred_on);
create index on transactions (user_id, category_id);
create index on transactions (user_id, recipient_id);
create index on transactions (user_id, merchant_id);
create index on goal_allocations (user_id, goal_id);
create index on recurring_templates (user_id, next_due_on) where is_active;
create index on bonus_records (user_id, status);
create index on attachments (transaction_id);

create function validate_transfer_pair() returns trigger language plpgsql as $$
declare o transactions; i transactions;
begin
  select * into o from transactions where id = new.out_txn_id;
  select * into i from transactions where id = new.in_txn_id;
  if o.kind <> 'transfer_out' or i.kind <> 'transfer_in' then
    raise exception 'transfer pair must be transfer_out and transfer_in';
  end if;
  if o.amount_paise <> i.amount_paise or o.occurred_on <> i.occurred_on then
    raise exception 'transfer legs must match in amount and date';
  end if;
  if o.account_id = i.account_id then
    raise exception 'transfer accounts must differ';
  end if;
  return new;
end $$;

create constraint trigger transfer_pair_valid
after insert or update on transaction_transfers
deferrable initially deferred
for each row execute function validate_transfer_pair();

create function create_transfer(p_from uuid, p_to uuid, p_amount bigint, p_date date, p_notes text default null)
returns uuid language plpgsql security invoker as $$
declare uid uuid := auth.uid(); o uuid; i uuid; t uuid;
begin
  insert into transactions (user_id, account_id, kind, amount_paise, occurred_on, notes, description)
  values (uid, p_from, 'transfer_out', p_amount, p_date, p_notes, 'Transfer out') returning id into o;
  insert into transactions (user_id, account_id, kind, amount_paise, occurred_on, notes, description)
  values (uid, p_to, 'transfer_in', p_amount, p_date, p_notes, 'Transfer in') returning id into i;
  insert into transaction_transfers (user_id, out_txn_id, in_txn_id) values (uid, o, i) returning id into t;
  return t;
end $$;

create function update_transfer(p_transfer uuid, p_from uuid, p_to uuid, p_amount bigint, p_date date, p_notes text default null)
returns void language plpgsql security invoker as $$
declare t transaction_transfers;
begin
  select * into t from transaction_transfers where id = p_transfer;
  if not found then raise exception 'transfer not found'; end if;
  update transactions set account_id = p_from, amount_paise = p_amount, occurred_on = p_date, notes = p_notes where id = t.out_txn_id;
  update transactions set account_id = p_to, amount_paise = p_amount, occurred_on = p_date, notes = p_notes where id = t.in_txn_id;
end $$;

create function delete_transfer(p_transfer uuid)
returns void language plpgsql security invoker as $$
declare t transaction_transfers;
begin
  select * into t from transaction_transfers where id = p_transfer;
  if not found then raise exception 'transfer not found'; end if;
  delete from transactions where id in (t.out_txn_id, t.in_txn_id);
end $$;

create function receive_bonus(p_bonus uuid, p_account uuid, p_amount bigint, p_date date)
returns uuid language plpgsql security invoker as $$
declare uid uuid := auth.uid(); b bonus_records; txn uuid;
begin
  select * into b from bonus_records where id = p_bonus for update;
  if not found then raise exception 'bonus not found'; end if;
  if b.status <> 'expected' then raise exception 'bonus is not in expected status'; end if;
  insert into transactions (user_id, account_id, kind, amount_paise, occurred_on, income_source, description)
  values (uid, p_account, 'income', p_amount, p_date, 'bonus', b.bonus_type) returning id into txn;
  update bonus_records set status = 'received', actual_paise = p_amount, received_on = p_date, income_txn_id = txn where id = p_bonus;
  return txn;
end $$;

create view account_balances with (security_invoker = true) as
select
  a.id as account_id,
  a.user_id,
  a.opening_balance_paise + coalesce(sum(
    case t.kind
      when 'income' then t.amount_paise
      when 'refund' then t.amount_paise
      when 'reimbursement' then t.amount_paise
      when 'recovery' then t.amount_paise
      when 'transfer_in' then t.amount_paise
      else -t.amount_paise
    end), 0)::bigint as balance_paise
from accounts a
left join transactions t on t.account_id = a.id and t.user_id = a.user_id
group by a.id, a.user_id, a.opening_balance_paise;

do $$
declare t text;
begin
  foreach t in array array['profiles','user_settings','accounts','categories','merchants','family_recipients','transactions','budgets','financial_goals','recurring_templates','bonus_records'] loop
    execute format('create trigger %I before update on %I for each row execute function set_updated_at()', t || '_updated', t);
  end loop;
end $$;

do $$
declare t text; col text;
begin
  foreach t in array array['profiles','user_settings','accounts','categories','merchants','family_recipients','transactions','transaction_transfers','budgets','financial_goals','goal_allocations','recurring_templates','bonus_records','attachments'] loop
    col := case when t = 'profiles' then 'id' else 'user_id' end;
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy %I on %I for select to authenticated using (%I = (select auth.uid()))', t || '_select', t, col);
    execute format('create policy %I on %I for insert to authenticated with check (%I = (select auth.uid()))', t || '_insert', t, col);
    execute format('create policy %I on %I for update to authenticated using (%I = (select auth.uid())) with check (%I = (select auth.uid()))', t || '_update', t, col, col);
    execute format('create policy %I on %I for delete to authenticated using (%I = (select auth.uid()))', t || '_delete', t, col);
  end loop;
end $$;

create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)));
  insert into user_settings (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

revoke all on function handle_new_user() from public, anon, authenticated;
