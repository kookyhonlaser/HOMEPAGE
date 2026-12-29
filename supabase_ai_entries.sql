begin;
create table if not exists analytics_private.ai_entries (
  visit_day date not null default (now() at time zone 'Asia/Seoul')::date,
  visitor_id uuid not null,
  channel text not null check(channel in ('chatgpt','perplexity','copilot','gemini','claude')),
  primary key (visit_day,visitor_id,channel)
);
alter table analytics_private.ai_entries enable row level security;
revoke all on analytics_private.ai_entries from public,anon,authenticated;

create or replace function public.record_ai_entry(p_visitor_id uuid,p_channel text)
returns void language sql security definer set search_path='' as $$
  insert into analytics_private.ai_entries(visitor_id,channel)
  values(p_visitor_id,p_channel) on conflict do nothing;
$$;
revoke all on function public.record_ai_entry(uuid,text) from public,anon,authenticated;
grant execute on function public.record_ai_entry(uuid,text) to anon,authenticated;

create or replace function public.ai_entry_stats(p_start date,p_end date)
returns table(channel text, visitors bigint) language sql stable security definer set search_path='' as $$
  select e.channel,count(*) from analytics_private.ai_entries e
  where auth.uid()='3be6094d-994e-4f8a-95db-7eb0cf602e32'::uuid
    and p_end-p_start between 0 and 365 and e.visit_day between p_start and p_end
  group by e.channel order by count(*) desc;
$$;
revoke all on function public.ai_entry_stats(date,date) from public,anon,authenticated;
grant execute on function public.ai_entry_stats(date,date) to authenticated;
commit;
do $$
declare def text := pg_get_functiondef('public.record_page_view(uuid,uuid,text)'::regprocedure);
begin
 if strpos(def,'''infinitemarker4.html''')=0 and strpos(def,'''why-kookyhon-laser.html''')>0 then
 execute replace(def,'''why-kookyhon-laser.html''',$pages$'why-kookyhon-laser.html','infinitemarker4.html','cases','marking_service','products/prisa3d','3d-laser-marking.html','prisa.html','prisa-e.html','prisa-3d.html','prisa-uv.html','prisa-c.html','bpd.html','uv-stand.html','case-glass-laser-marking.html','case-plastic-cap-qr-laser-marking.html','fly-laser-marking.html','video-fly-character.html','video-fly-data-matrix.html','video-vision-inspection.html'$pages$);
 end if;
end $$;
