import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import FollowButton from '@/components/FollowButton'
import ShareButton from '@/components/ShareButton'
import Community, { type CPost, type CReply } from '@/components/Community'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'
import { posterUrl, type Track } from '@/lib/types'

type P = { params: Promise<{ handle: string }>; searchParams: Promise<{ tab?: string; sort?: string }> }
const TABS = [['home', 'Home'], ['songs', 'Songs'], ['albums', 'Albums'], ['videos', 'Videos'], ['community', 'Community']] as const
type Tab = typeof TABS[number][0]
const n = (x: number) => x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${(x / 1e3).toFixed(1)}K` : String(x)
const dur = (s: number | null) => s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : ''

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { handle } = await params
  const { sb } = await getSessionProfile()
  const { data: p } = await sb.from('profiles').select('name,bio,avatar_url').eq('handle', handle.toLowerCase()).single()
  if (!p) return { title: `@${handle}` }
  return { title: p.name, description: p.bio || `${p.name} on Votune`, openGraph: { title: `${p.name} on Votune`, images: p.avatar_url ? [{ url: p.avatar_url }] : undefined } }
}

export const dynamic = 'force-dynamic'

export default async function ArtistPage({ params, searchParams }: P) {
  const { handle } = await params
  const sp = await searchParams
  const tab: Tab = (TABS.some(t => t[0] === sp.tab) ? sp.tab : 'home') as Tab
  const { sb, user, profile: me } = await getSessionProfile()
  const { data: p } = await sb.from('profiles').select('*').eq('handle', handle.toLowerCase()).single()
  if (!p) notFound()
  const own = user?.id === p.id
  const byLabel = !!user && p.managed && p.label_id === user.id
  const canManage = own || byLabel
  const base = `/a/${p.handle}`

  const [{ data: stats }, { data: tracks }, { data: f }, { data: label }, { data: rosterList }, { data: albums }] = await Promise.all([
    sb.from('artist_stats').select('*').eq('artist_id', p.id).single(),
    sb.from('tracks').select('*').eq('artist_id', p.id).order('created_at', { ascending: false }),
    user ? sb.from('follows').select('artist_id').eq('follower_id', user.id).eq('artist_id', p.id).maybeSingle() : Promise.resolve({ data: null }),
    p.label_id ? sb.from('profiles').select('handle,name').eq('id', p.label_id).single() : Promise.resolve({ data: null }),
    p.is_label ? sb.from('profiles').select('handle,name,avatar_url').eq('label_id', p.id).order('created_at') : Promise.resolve({ data: null }),
    sb.from('albums').select('id,title,kind,year,cover_url').eq('artist_id', p.id).order('year', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }),
  ])
  const all = ((tracks ?? []) as Track[]).filter(t => t.status === 'live' || (canManage && t.status !== 'removed'))
  const live = all.filter(t => t.status === 'live')
  const { data: ts } = live.length ? await sb.from('track_stats').select('track_id,plays').in('track_id', live.map(t => t.id)) : { data: [] }
  const plays = new Map((ts ?? []).map(s => [s.track_id as string, Number(s.plays ?? 0)]))
  const popular = [...live].sort((a, b) => (plays.get(b.id) ?? 0) - (plays.get(a.id) ?? 0))
  const liveAlbumIds = new Set(live.filter(t => t.album_id).map(t => t.album_id))
  const shownAlbums = (albums ?? []).filter(a => liveAlbumIds.has(a.id) || canManage)
  const singles = all.filter(t => !t.album_id)
  const videos = all.filter(t => !t.is_audio)
  const subscribers = Number(stats?.subscribers ?? 0)

  // "Fans also like": other artists in the same genre
  const { data: similar } = tab === 'home' && p.primary_genre
    ? await sb.from('profiles').select('handle,name,avatar_url').eq('primary_genre', p.primary_genre).eq('role', 'artist').neq('id', p.id).limit(8)
    : { data: [] }

  // Community
  let posts: CPost[] = [], locked = 0
  if (tab === 'community') {
    const { data: rows } = await sb.from('posts').select('id,body,image_url,subscribers_only,created_at').eq('artist_id', p.id).order('created_at', { ascending: false }).limit(50)
    const ids = (rows ?? []).map(r => r.id)
    const [{ data: likes }, { data: reps }, { count }] = await Promise.all([
      ids.length ? sb.from('post_likes').select('post_id,user_id').in('post_id', ids) : Promise.resolve({ data: [] }),
      ids.length ? sb.from('post_replies').select('id,post_id,body,created_at,user_id,user:profiles!post_replies_user_id_fkey(handle,name,avatar_url)').in('post_id', ids).order('created_at') : Promise.resolve({ data: [] }),
      supabaseAdmin().from('posts').select('id', { count: 'exact', head: true }).eq('artist_id', p.id).eq('subscribers_only', true).eq('hidden', false),
    ])
    posts = (rows ?? []).map(r => ({ ...r,
      likes: (likes ?? []).filter(l => l.post_id === r.id).length,
      liked: !!user && (likes ?? []).some(l => l.post_id === r.id && l.user_id === user.id),
      replies: (reps ?? []).filter(x => x.post_id === r.id) as unknown as CReply[] }))
    locked = (count ?? 0) - posts.filter(x => x.subscribers_only).length
  }

  const TrackRow = ({ t, i }: { t: Track; i: number }) => {
    const img = posterUrl(t)
    return (
      <Link href={`${base}/play?from=${t.id}${tab === 'songs' && sp.sort === 'new' ? '&sort=new' : ''}`} className="song-row">
        <span className="no">{i + 1}</span>
        {img ? <img src={img} alt="" /> : <span className="song-ph">♪</span>}
        <span className="song-t"><b>{t.title}</b>
          <small>{t.vip && <span className="vip-tag">VIP</span>} {!t.is_audio ? 'Video · ' : ''}{t.genre}{t.status !== 'live' ? ` · ${t.status}` : ''}</small></span>
        <span className="muted small-text hide-sm">{n(plays.get(t.id) ?? 0)} plays</span>
        <span className="muted small-text">{dur(t.duration)}</span>
      </Link>
    )
  }
  const Tiles = ({ list }: { list: Track[] }) => (
    <div className="a-shelf">{list.map(t => {
      const img = posterUrl(t)
      return <Link key={t.id} href={`/t/${t.id}`} className="a-tile">{img ? <img src={img} alt="" /> : <span className="ph">♪</span>}
        <b>{t.title}</b><small>{t.status !== 'live' ? t.status : t.vip ? '🔒 VIP' : t.genre}</small></Link>
    })}</div>
  )
  const AlbumTiles = () => (
    <div className="a-shelf">{shownAlbums.map(a => (
      <Link key={a.id} href={`/album/${a.id}`} className="a-tile">{a.cover_url ? <img src={a.cover_url} alt="" /> : <span className="ph">💿</span>}
        <b>{a.title}</b><small>{a.kind}{a.year ? ` · ${a.year}` : ''}</small></Link>
    ))}</div>
  )
  const Section = ({ title, more, children }: { title: string; more?: string; children: React.ReactNode }) => (
    <section className="a-section"><div className="row-between"><h2>{title}</h2>{more && <Link href={more} className="muted small-text">See all →</Link>}</div>{children}</section>
  )

  return (
    <div className="artist-page">
      <header className="a-hero" style={p.banner_url ? { backgroundImage: `url(${p.banner_url})` } : undefined}>
        <div className="a-hero-fade" />
        <div className="a-hero-inner">
          {p.avatar_url ? <img src={p.avatar_url} alt="" className="a-avatar" /> : <div className="a-avatar">{p.name.slice(0, 1).toUpperCase()}</div>}
          <div className="a-id">
            <div className="tags">
              {p.is_label ? <span className="label-badge">Label</span> : <span className="tag">{p.role === 'artist' ? 'Artist' : 'Listener'}</span>}
              {label && <Link href={`/a/${label.handle}`} className="label-badge">Label: {label.name}</Link>}
              {p.primary_genre && <span className="tag">{p.primary_genre}</span>}
              {p.badge === 'supporter' && <span className="tag supporter">✦ Supporter</span>}
              {p.is_demo && <span className="tag demo">DEMO</span>}
            </div>
            <h1>{p.name}{p.verified && <span className="tick">✓</span>}</h1>
            <p className="a-meta">@{p.handle} · <b>{n(subscribers)}</b> subscriber{subscribers === 1 ? '' : 's'} · {live.length} track{live.length === 1 ? '' : 's'}</p>
            {p.bio && <p className="a-bio">{p.bio}</p>}
            <div className="a-buttons">
              {live.length > 0 && <Link href={`${base}/play`} className="btn primary">▶ Play</Link>}
              {live.length > 1 && <Link href={`${base}/play?shuffle=1`} className="btn">🔀 Shuffle</Link>}
              {byLabel ? <Link className="btn ghost" href="/label">Manage artist</Link>
                : own ? <Link className="btn ghost" href="/me">Edit profile</Link>
                : <FollowButton artistId={p.id} userId={user?.id ?? null} initial={!!f} />}
              <ShareButton title={`${p.name} on Votune`} />
            </div>
          </div>
        </div>
      </header>

      <nav className="a-tabs">{TABS.map(([k, label]) => (
        <Link key={k} href={k === 'home' ? base : `${base}?tab=${k}`} className={tab === k ? 'active' : ''} scroll={false}>{label}</Link>
      ))}</nav>

      <div className="container a-body">
        {tab === 'home' && <>
          {rosterList && rosterList.length > 0 && <Section title="Artists">
            <div className="roster left">{rosterList.map(r => (
              <Link key={r.handle} href={`/a/${r.handle}`}>{r.avatar_url ? <img src={r.avatar_url} alt="" /> : <span className="ph">{r.name.slice(0, 1).toUpperCase()}</span>}{r.name}</Link>
            ))}</div></Section>}
          {popular.length > 0 && <Section title="Top songs" more={live.length > 5 ? `${base}?tab=songs` : undefined}>
            <div className="song-list">{popular.slice(0, 5).map((t, i) => <TrackRow key={t.id} t={t} i={i} />)}</div></Section>}
          {shownAlbums.length > 0 && <Section title="Albums & EPs" more={shownAlbums.length > 6 ? `${base}?tab=albums` : undefined}><AlbumTiles /></Section>}
          {singles.length > 0 && <Section title="Singles"><Tiles list={singles.slice(0, 12)} /></Section>}
          {videos.length > 0 && <Section title="Videos" more={videos.length > 6 ? `${base}?tab=videos` : undefined}><Tiles list={videos.slice(0, 12)} /></Section>}
          {(similar ?? []).length > 0 && <Section title="Fans also like">
            <div className="roster left">{similar!.map(r => (
              <Link key={r.handle} href={`/a/${r.handle}`}>{r.avatar_url ? <img src={r.avatar_url} alt="" /> : <span className="ph">{r.name.slice(0, 1).toUpperCase()}</span>}{r.name}</Link>
            ))}</div></Section>}
          {!all.length && !rosterList?.length && <p className="muted center-text">No releases yet.</p>}
        </>}

        {tab === 'songs' && <Section title="Songs">
          <div className="seg"><Link href={`${base}?tab=songs`} className={sp.sort !== 'new' ? 'on' : ''}>Popular</Link><Link href={`${base}?tab=songs&sort=new`} className={sp.sort === 'new' ? 'on' : ''}>Newest</Link></div>
          <div className="song-list">{(sp.sort === 'new' ? all : [...popular, ...all.filter(t => t.status !== 'live')]).map((t, i) => <TrackRow key={t.id} t={t} i={i} />)}</div>
          {!all.length && <p className="muted">No songs yet.</p>}
        </Section>}

        {tab === 'albums' && <Section title="Albums & EPs">{shownAlbums.length ? <AlbumTiles /> : <p className="muted">No albums yet.</p>}</Section>}
        {tab === 'videos' && <Section title="Videos">{videos.length ? <Tiles list={videos} /> : <p className="muted">No videos yet.</p>}</Section>}

        {tab === 'community' && <Community artistId={p.id} artist={{ handle: p.handle, name: p.name, avatar_url: p.avatar_url }}
          posts={posts} canPost={canManage} lockedCount={locked} subscribed={!!f}
          me={user && me ? { id: user.id, handle: me.handle, name: me.name, avatar_url: me.avatar_url } : null} />}
      </div>
    </div>
  )
}
