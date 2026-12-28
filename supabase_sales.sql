-- Apply once in the same Supabase project before publishing the admin pages.
begin;
create table public.inquiry_sales (
  inquiry_id bigint primary key references public.inquiries(id) on delete cascade,
  stage text not null check (stage in ('new','contact','sample','quoted','won','lost','excluded')),
  quoted boolean not null default false,
  follow_up date,
  note text not null default '' check (length(note)<=2000),
  check (stage <> 'quoted' or quoted)
);
alter table public.inquiry_sales enable row level security;
revoke all on public.inquiry_sales from public, anon, authenticated;
grant select, insert, update on public.inquiry_sales to authenticated;
create policy manage_sales on public.inquiry_sales for all to authenticated
using ((select auth.uid()) = '3be6094d-994e-4f8a-95db-7eb0cf602e32'::uuid)
with check ((select auth.uid()) = '3be6094d-994e-4f8a-95db-7eb0cf602e32'::uuid);

-- One cohort per inquiry creation date. Quoted remains independent of win/loss.
create function public.sales_summary(p_start date,p_end date)
returns table(channel text, leads bigint, quotes bigint, purchases bigint, quoted_wins bigint)
language sql stable security invoker set search_path = '' as $$
  select coalesce(substring(split_part(i.message,E'\n',1)
    from '^\[공개항목\].*;source=([a-z_]{2,24})$'),'unknown') as channel,
    count(*), count(*) filter(where s.quoted), count(*) filter(where s.stage='won'),
    count(*) filter(where s.quoted and s.stage='won')
  from public.inquiries i left join public.inquiry_sales s on s.inquiry_id=i.id
  where (select auth.uid()) = '3be6094d-994e-4f8a-95db-7eb0cf602e32'::uuid
    and i.created_at >= (p_start::timestamp at time zone 'Asia/Seoul')
    and i.created_at < ((p_end+1)::timestamp at time zone 'Asia/Seoul')
    and s.stage is distinct from 'excluded'
  group by 1
$$;
revoke all on function public.sales_summary(date,date) from public, anon;
grant execute on function public.sales_summary(date,date) to authenticated;
notify pgrst, 'reload schema';
commit;
