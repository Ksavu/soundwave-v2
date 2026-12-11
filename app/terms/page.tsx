import Link from 'next/link'
import LegalPage from '@/components/LegalPage'
import { LEGAL } from '@/lib/legal'

export const metadata = { title: 'Terms of Service' }

export default function TermsPage() {
  const L = LEGAL
  return (
    <LegalPage eyebrow="Legal" title="Terms of Service">
      <p>These terms are an agreement between you and {L.operator} for using {L.service} ({L.site}). By creating an account or using the site you agree to them. If you don’t agree, please don’t use {L.service}.</p>

      <h2>1. Who can use Votune</h2>
      <p>You must be at least {L.minAge} years old. You are responsible for your account and for keeping your password safe. One person per account; don’t impersonate anyone.</p>

      <h2>2. Your content</h2>
      <ul>
        <li><b>You keep ownership</b> of the music, videos, artwork and text you upload.</li>
        <li>You give us a worldwide, non-exclusive, royalty-free licence to host, store, transcode, stream, display and share your content on {L.service} (including in Reels, charts, previews and share links) for as long as it stays on the service. The licence ends when you delete the content, except for copies kept briefly in backups or where needed for legal reasons.</li>
        <li><b>You promise you have all the rights</b> needed for everything you upload — including the recording, composition, lyrics, samples, beats and cover art — and that it doesn’t infringe anyone’s rights. Uploading other people’s music without permission is not allowed.</li>
        <li>VIP (subscribers-only) drops are shown only to your subscribers, but we cannot guarantee that a subscriber won’t record or share them.</li>
      </ul>

      <h2>3. Rules</h2>
      <p>Don’t upload or post content that is stolen, illegal, hateful, harassing, sexually explicit, violent, or that promotes self-harm; don’t spam; don’t use bots, multiple accounts or paid schemes to inflate plays, votes, ratings, subscribers or TunePoints; don’t try to break or overload the service. See <Link href="/safety">Trust &amp; Safety</Link>.</p>

      <h2>4. Charts and votes</h2>
      <p>Weekly charts are based on community votes and listening, reset every Monday. Each account gets one vote per track per week, and new accounts may count less. Paid promotions never change chart positions. We may remove votes or plays we believe are fake, and remove tracks from charts that break these rules.</p>

      <h2>5. TunePoints and rewards</h2>
      <p>TunePoints are a loyalty feature with <b>no cash value</b>. They can’t be bought, sold, transferred or exchanged for money. We may change how points are earned, the rewards available and their cost, and we may remove points gained by breaking these terms. Some rewards depend on artists’ permission and availability; if we can’t deliver a reward, we refund the points.</p>

      <h2>6. Creator plans and Live</h2>
      <p>Creator plans and Live access are granted at our discretion based on the eligibility rules shown on the site. Any paid features will have their price and terms shown before you pay.</p>

      <h2>7. Moderation and termination</h2>
      <p>We may remove content, limit features or suspend accounts that break these terms or the law, or after valid copyright notices. Repeat infringers will be banned. You can stop using {L.service} at any time and ask us to delete your account.</p>

      <h2>8. Demo content</h2>
      <p>Some tracks are marked <b>DEMO</b>. They use placeholder audio to show how the service works and are not official releases of the named artists.</p>

      <h2>9. Disclaimers and liability</h2>
      <p>{L.service} is provided “as is” and “as available”. We don’t guarantee it will always be available or error-free, and we are not responsible for content posted by users. To the extent the law allows, we are not liable for indirect or consequential losses, and our total liability is limited to the amount you paid us in the 12 months before the claim (or €50 if you paid nothing). Nothing here limits rights you have under mandatory consumer law.</p>

      <h2>10. Changes and law</h2>
      <p>We may update these terms; if changes are significant we will tell you on the site or by email, and continued use means you accept them. These terms are governed by the laws of {L.country}, without affecting mandatory consumer protections where you live.</p>

      <h2>11. Contact</h2>
      <p><a href={`mailto:${L.contactEmail}`}>{L.contactEmail}</a> · Copyright: <Link href="/copyright">copyright policy</Link></p>
    </LegalPage>
  )
}
