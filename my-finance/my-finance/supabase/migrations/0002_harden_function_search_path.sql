alter function public.set_updated_at() set search_path = public, pg_temp;
alter function public.validate_transfer_pair() set search_path = public, pg_temp;
alter function public.create_transfer(uuid, uuid, bigint, date, text) set search_path = public, pg_temp;
alter function public.update_transfer(uuid, uuid, uuid, bigint, date, text) set search_path = public, pg_temp;
alter function public.delete_transfer(uuid) set search_path = public, pg_temp;
alter function public.receive_bonus(uuid, uuid, bigint, date) set search_path = public, pg_temp;
