begin;
create or replace function public.kh_backup_snapshot() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is distinct from '3be6094d-994e-4f8a-95db-7eb0cf602e32'::uuid or (coalesce(auth.jwt()->>'aal','')<>'aal2' and exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified')) then raise exception 'admin only'; end if;
 return jsonb_build_object('inquiries',(select coalesce(jsonb_agg(t),'[]') from public.inquiries t),'sales',(select coalesce(jsonb_agg(t),'[]') from public.inquiry_sales t),'files',(select coalesce(jsonb_agg(t),'[]') from public.inquiry_attachment_files t),'views',(select coalesce(jsonb_agg(t),'[]') from analytics_private.page_views t),'ai',(select coalesce(jsonb_agg(t),'[]') from analytics_private.ai_entries t),'company',(select coalesce(jsonb_agg(t),'[]') from analytics_private.company_daily t));
end $$;
revoke all on function public.kh_backup_snapshot() from public,anon;
grant execute on function public.kh_backup_snapshot() to authenticated;
commit;
begin;
do $$
begin
 if not exists(select 1 from auth.users where id='3be6094d-994e-4f8a-95db-7eb0cf602e32' and email_confirmed_at is not null and lower(email)='owen@kooky.co.kr') or exists(select 1 from public.admin_profiles where user_id is distinct from '3be6094d-994e-4f8a-95db-7eb0cf602e32') then raise exception 'Review admin membership'; end if;
end $$;
create or replace function public.kh_admin_ok() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(auth.uid()='3be6094d-994e-4f8a-95db-7eb0cf602e32'::uuid and ((auth.jwt()->>'aal')='aal2' or not exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified')),false)
$$;
revoke all on function public.kh_admin_ok() from public,anon;
grant execute on function public.kh_admin_ok() to authenticated;
alter policy owen_admin_select_inquiries on public.inquiries using ((select public.kh_admin_ok()));
alter policy owen_admin_update_inquiries on public.inquiries using ((select public.kh_admin_ok())) with check ((select public.kh_admin_ok()));
alter policy owen_admin_delete_inquiries on public.inquiries using ((select public.kh_admin_ok()));
drop policy if exists admins_select_all_inquiries on public.inquiries;
drop policy if exists admins_update_all_inquiries on public.inquiries;
drop policy if exists admins_delete_all_inquiries on public.inquiries;
alter policy manage_sales on public.inquiry_sales using ((select public.kh_admin_ok())) with check ((select public.kh_admin_ok()));
create or replace function public.kh_security_counts() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.kh_admin_ok() then raise exception 'admin only'; end if;
 return jsonb_build_object('inquiries',(select count(*) from public.inquiries where created_at>now()-interval '15 minutes'),'uploads',(select count(*) from public.inquiry_attachment_files where created_at>now()-interval '15 minutes'),'logins',(select count(*) from auth.audit_log_entries where created_at>now()-interval '15 minutes' and payload->>'action'='login'),'blocked',(select count(*) from inquiry_security.scans where blocked),'pending',(select count(*) from public.inquiry_attachment_files f left join inquiry_security.scans s using(object_path) where s.object_path is null),'attempts',(select coalesce(max(attempts),0) from inquiry_security.attachment_attempts where updated_at>now()-interval '15 minutes'));
end $$;
revoke all on function public.kh_security_counts() from public,anon;
grant execute on function public.kh_security_counts() to authenticated;
create table if not exists inquiry_security.scans(
 object_path text primary key references public.inquiry_attachment_files(object_path) on delete cascade,
 blocked boolean not null, checked_at timestamptz not null default now());
revoke all on inquiry_security.scans from public,anon,authenticated;
alter table inquiry_security.scans enable row level security;
create or replace function public.kh_scan_result(p_path text,p_blocked boolean) returns void language plpgsql security definer set search_path='' as $
begin
 if not public.kh_admin_ok() then raise exception 'admin only'; end if;
 insert into inquiry_security.scans as s(object_path,blocked) values(p_path,p_blocked)
 on conflict(object_path) do update set checked_at=now(),blocked=s.blocked or excluded.blocked;
end $;
create or replace function public.kh_scan_state(p_code text) returns text language plpgsql stable security definer set search_path='' as $
begin
 if not public.kh_admin_ok() then raise exception 'admin only'; end if;
 return coalesce((select case when s.blocked then 'blocked' else 'checked' end from inquiry_security.scans s join public.inquiry_attachment_files f using(object_path) where f.inquiry_code=p_code),'pending');
end $;
revoke all on function public.kh_scan_result(text,boolean), public.kh_scan_state(text) from public,anon;
grant execute on function public.kh_scan_result(text,boolean), public.kh_scan_state(text) to authenticated;
notify pgrst,'reload schema';
commit;
