begin;
create extension if not exists pg_cron;
create table if not exists analytics_private.company_daily(
 day date default (now() at time zone 'Asia/Seoul')::date,
 company text not null check(length(company)<=75),
 product text not null check(product in ('prisa','prisa-e','prisa-3d','prisa-uv','prisa-c','uv-stand','bpd','infinitemarker4')),
 views bigint not null default 1,primary key(day,company,product));
alter table analytics_private.company_daily enable row level security;
revoke all on analytics_private.company_daily from public,anon,authenticated;
create or replace function public.company_add(p_company text,p_product text) returns void language sql security definer set search_path='' as $$
insert into analytics_private.company_daily as d(company,product) values(p_company,p_product) on conflict(day,company,product) do update set views=d.views+1;
$$;
revoke all on function public.company_add(text,text) from public,anon,authenticated;
grant execute on function public.company_add(text,text) to service_role;
create or replace function public.company_report(p_start date,p_end date) returns jsonb language plpgsql security definer set search_path='' as $$
begin
if auth.uid() is distinct from '3be6094d-994e-4f8a-95db-7eb0cf602e32'::uuid then raise exception 'admin only' using errcode='42501'; end if;
return (select coalesce(jsonb_agg(r),'[]'::jsonb) from (select company,day,product,views from analytics_private.company_daily where day between greatest(p_start,(now() at time zone 'Asia/Seoul')::date-29) and p_end) r);
end $$;
revoke all on function public.company_report(date,date) from public,anon;
grant execute on function public.company_report(date,date) to authenticated;
select cron.schedule('kh-company-retention','0 15 * * *',$task$delete from analytics_private.company_daily where day < (now() at time zone 'Asia/Seoul')::date-29$task$);
commit;
