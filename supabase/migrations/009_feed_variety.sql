-- 009: Feed variety — spread each artist's tracks out instead of showing them back-to-back.
-- Every artist's best track comes first (ranked by score), then every artist's 2nd best, and so on.
-- Same scoring as before (subscriptions, freshness, completion, votes, ratings). Safe to re-run.
create or replace function public.get_feed(p_limit int default 10, p_offset int default 0,
  p_mode text default 'foryou', p_genres text[] default null)
returns setof public.tracks language sql stable security invoker as $$
  with me as (select auth.uid() u),
  pref as (select coalesce(p_genres, nullif((select genres from profiles where id = (select u from me)), '{}')) g),
  c as (select track_id, avg(case when completed then 1 else 0 end)::real as completion, count(*) as n
        from views where created_at > now() - interval '14 days' group by track_id),
  v as (select track_id, sum(weight) as w from votes where week = date_trunc('week', now())::date group by track_id),
  r as (select track_id, avg(stars) as s, count(*) as n from ratings group by track_id),
  scored as (
    select t.id,
      (case when exists(select 1 from follows f where f.follower_id = (select u from me) and f.artist_id = t.artist_id) then 3 else 0 end)
      + greatest(0, 7 - extract(epoch from now() - t.created_at) / 86400) * 0.5
      + coalesce(c.completion, 0.5) * least(coalesce(c.n,0), 50) / 10.0
      + ln(1 + coalesce(v.w, 0))
      + coalesce((r.s - 3) * least(r.n, 20) / 20.0, 0) as score,
      t.artist_id, t.created_at
    from tracks t
    cross join pref
    left join c on c.track_id = t.id left join v on v.track_id = t.id left join r on r.track_id = t.id
    where t.status = 'live'
      and (pref.g is null or t.genre = any(pref.g))
      and not exists (select 1 from hidden_artists h where h.user_id = (select u from me) and h.artist_id = t.artist_id)
      and (p_mode <> 'subscribed' or exists (select 1 from follows f where f.follower_id = (select u from me) and f.artist_id = t.artist_id))
  ),
  ranked as (
    select s.*, row_number() over (partition by s.artist_id order by s.score desc, s.created_at desc) as rk
    from scored s
  )
  select t.* from ranked x join tracks t on t.id = x.id
  order by x.rk, x.score desc, x.created_at desc, x.id
  limit p_limit offset p_offset
$$;
