begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'b@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

insert into accounts (user_id, name, type, opening_balance_paise)
values ('00000000-0000-0000-0000-0000000000a1', 'A Bank', 'primary_bank', 1000000);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);

do $$
declare n int;
begin
  select count(*) into n from accounts;
  if n <> 0 then raise exception 'RLS FAIL: user B can read user A accounts'; end if;
  update accounts set name = 'hijacked';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS FAIL: user B updated user A accounts'; end if;
  delete from accounts;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS FAIL: user B deleted user A accounts'; end if;
  begin
    insert into accounts (user_id, name, type) values ('00000000-0000-0000-0000-0000000000a1', 'forged', 'cash');
    raise exception 'RLS FAIL: user B inserted a row for user A';
  exception when insufficient_privilege or check_violation then
    null;
  end;
end $$;

select 'RLS isolation OK' as result;
rollback;
