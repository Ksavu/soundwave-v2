import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import FollowButton from '@/components/FollowButton'
import { getSessionProfile } from '@/lib/supabase/server'
import { posterUrl, type Track } from '@/lib/types'

type P = { params: Promise<{ handle: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { handle } = await params
  return { title: `@${handle}` }
}

export const dynamic = 'force-dynamic'

export default async function ArtistPage({ params }: P) {
  const { handle } = await params
  const { sb, user } = await getSessionProfile()
  const { data: p } = await sb.from('profiles').select('*').eq('handle', handle.toLowerCase()).single()
  if (!p) notFound()
  const [{ data: stats }, { data: tracks }, { data: f }] = await Promise.all([
    sb.from('artist_stats').select('*').eq('artist_id', p.id).single(),
    sb.from('tracks').select('*').eq('artist_id', p.id).order('created_at', { ascending: false }),
    user ? sb.from('follows').select('artist_id').eq('follower_id', user.id).eq('artist_id', p.id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const own = user?.id === p.id
  const byLabel = !!user && p.managed && p.label_id === user.id
  const [{ data: label }, { data: rosterList }, { data: albums }] = await Promise.all([
    p.label_id ? sb.from('profiles').select('handle,name').eq('id', p.label_id).single() : Promise.resolve({ data: null }),
    p.is_label ? sb.from('profiles').select('handle,name,avatar_url').eq('label_id', p.id).order('created_at') : Promise.resolve({ data: null }),
    sb.from('albums').select('id,title,kind,year,cover_url').eq('artist_id', p.id).order('year', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }),
  ])
  const liveAlbumIds = new Set((tracks ?? []).filter(t => t.status === 'live' && t.album_id).map(t => t.album_id))
  const shownAlbums = (albums ?? []).filter(a => liveAlbumIds.has(a.id) || own || byLabel)
  const list = (tracks ?? []) as Track[]
  return (
    <div className="container profile">
      <div className="banner" style={p.banner_url ? { backgroundImage: `url(${p.banner_url})` } : undefined} />
      <div className="profile-head">
        {p.avatar_url ? <img src={p.avatar_url} alt="" className="avatar-lg" /> : <div className="avatar-lg">{p.name.slice(0, 1).toUpperCase()}</div>}
        <h1>{p.name}{p.verified && <span className="tick">✓</span>}</h1>
        <div className="tags center">
          <span className="tag">{p.role === 'artist' ? 'Creator' : 'Listener'}</span>
          {p.badge === 'supporter' && <span className="tag supporter">✦ Verified Supporter</span>}
          {p.primary_genre && <span className="tag">{p.primary_genre}</span>}
          {p.is_demo && <span className="tag demo">DEMO</span>}
          {p.is_label && <span className="label-badge">Label</span>}
          {label && <Link href={`/a/${label.handle}`} className="label-badge">Label: {label.name}</Link>}
        </div>
        <p className="muted">@{p.handle}</p>
        <div className="counts">
          <div><b>{Number(stats?.subscribers ?? 0).toLocaleString()}</b><span>Subscribers</span></div>
          <div><b>{Number(stats?.releases ?? 0)}</b><span>Releases</span></div>
        </div>
        {p.bio && <p className="bio">{p.bio}</p>}
        {rosterList && rosterList.length > 0 && <div className="roster">{rosterList.map(r => (
          <Link key={r.handle} href={`/a/${r.handle}`}>{r.avatar_url ? <img src={r.avatar_url} alt="" /> : <span className="ph">{r.name.slice(0, 1).toUpperCase()}</span>}{r.name}</Link>
        ))}</div>}
        {byLabel ? <Link className="btn ghost" href="/label">Manage artist</Link>
          : own ? <Link className="btn ghost" href="/me">Edit profile</Link>
          : <FollowButton artistId={p.id} userId={user?.id ?? null} initial={!!f} />}
      </div>
      {shownAlbums.length > 0 && <>
        <h2>Albums &amp; EPs</h2>
        <div className="albums-row">{shownAlbums.map(a => (
          <Link key={a.id} href={`/album/${a.id}`}>{a.cover_url ? <img src={a.cover_url} alt="" /> : <span className="ph">💿</span>}
            {a.title}<small>{a.kind}{a.year ? ` · ${a.year}` : ''}</small></Link>
        ))}</div>
        <h2>All tracks</h2>
      </>}
      <div className="grid">
        {list.filter(t => t.status === 'live' || ((own || byLabel) && t.status !== 'removed')).map(t => {
          const img = posterUrl(t)
          return (
            <Link key={t.id} href={`/t/${t.id}`} className="tile">
              {img ? <img src={img} alt="" /> : <div className="tile-ph">♪</div>}
              <span className="tile-title">{t.title}</span>
              {t.status !== 'live' && <span className="badge">{t.status}</span>}
              {t.status === 'live' && t.vip && <span className="badge">🔒 VIP</span>}
            </Link>
          )
        })}
        {!list.length && <p className="muted">No releases yet.</p>}
      </div>
    </div>
  )
}
