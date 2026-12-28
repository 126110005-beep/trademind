-- One saved copy of the app's data per signed-in user.
create table public.user_state (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 5000000),
  updated_at timestamptz not null default now()
);

alter table public.user_state enable row level security;
revoke all on public.user_state from anon, authenticated;
grant select, insert, update, delete on public.user_state to authenticated;

create policy "read own state" on public.user_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own state" on public.user_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own state" on public.user_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "delete own state" on public.user_state for delete to authenticated using ((select auth.uid()) = user_id);

-- The server, not the browser, decides the version stamp used to detect conflicts.
create function public.stamp_user_state() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
create trigger stamp_user_state before insert or update on public.user_state for each row execute function public.stamp_user_state();
