import Link from 'next/link'
import LegalPage from '@/components/LegalPage'
import { LEGAL } from '@/lib/legal'

export const metadata = { title: 'Copyright Policy' }

export default function CopyrightPage() {
  const L = LEGAL
  return (
    <LegalPage eyebrow="Legal" title="Copyright Policy">
      <p>{L.service} respects artists’ rights. Creators may only upload music, videos and artwork they own or have permission to use. If you believe something on {L.service} infringes your copyright, tell us and we will act quickly.</p>

      <h2>Report a track</h2>
      <p>Signed-in users can tap <b>⚑ Safety → “Stolen / copyrighted music”</b> on any reel. Rights holders can also email <a href={`mailto:${L.copyrightEmail}`}>{L.copyrightEmail}</a> with:</p>
      <ol>
        <li>Your name, contact details, and who you represent (if acting for someone else).</li>
        <li>The work you own (title, artist, and a link if available).</li>
        <li>The link to the content on {L.site} (for example <code>{L.site}/t/…</code>).</li>
        <li>A statement that you believe in good faith the use isn’t authorised by you, your agent or the law.</li>
        <li>A statement that the information is accurate and that you are the rights holder or authorised to act for them.</li>
        <li>Your physical or electronic signature.</li>
      </ol>
      <p>We review notices, remove or disable access to infringing content, and notify the uploader.</p>

      <h2>Counter-notice</h2>
      <p>If your content was removed and you believe it was a mistake or you have permission, email <a href={`mailto:${L.copyrightEmail}`}>{L.copyrightEmail}</a> with the removed link, an explanation, proof of your rights if possible, and your contact details. We may restore the content if the claim is not pursued.</p>

      <h2>Repeat infringers</h2>
      <p>Accounts that repeatedly upload infringing content are permanently banned, and their TunePoints and rewards are forfeited.</p>

      <p className="muted small-text">Misusing this process (for example, filing false claims) may have legal consequences. See also our <Link href="/terms">Terms</Link>.</p>
    </LegalPage>
  )
}
