import LegalPage from '@/components/LegalPage'
import { LEGAL } from '@/lib/legal'

export const metadata = { title: 'Privacy Policy' }

export default function PrivacyPage() {
  const L = LEGAL
  return (
    <LegalPage eyebrow="Legal" title="Privacy Policy">
      <p>This policy explains what personal data {L.service} ({L.site}) collects, why, and the choices you have. {L.service} is operated by {L.operator} (“we”, “us”). Contact: <a href={`mailto:${L.contactEmail}`}>{L.contactEmail}</a>.</p>

      <h2>1. What we collect</h2>
      <ul>
        <li><b>Account data</b> — email address, display name, @handle, password (stored encrypted by our auth provider) or, if you use Google sign-in, the name, email and profile photo Google shares with us.</li>
        <li><b>Profile and content</b> — bio, avatar, banner, the music, videos and cover art you upload, captions, comments and reports.</li>
        <li><b>Activity</b> — likes, saves, votes, star ratings, subscriptions, hidden artists, shares, listening/watch time and whether a track was played to the end, TunePoints earned and rewards redeemed, genre preferences.</li>
        <li><b>Technical data</b> — IP address, browser and device type, and request logs kept by our hosting and storage providers for security and reliability.</li>
      </ul>

      <h2>2. Why we use it</h2>
      <ul>
        <li>To run your account and sign you in (contract).</li>
        <li>To host, stream and show your uploads and profile to other listeners (contract).</li>
        <li>To build the Reels feed, weekly charts and recommendations, and to award TunePoints (contract / legitimate interest).</li>
        <li>To prevent spam, vote manipulation, fraud and copyright abuse, and to enforce our Terms (legitimate interest / legal obligation).</li>
        <li>To send account emails such as sign-up confirmation and password resets (contract). We do not send marketing email without your consent.</li>
      </ul>
      <p>We do not sell your personal data and we do not show third-party advertising based on your activity.</p>

      <h2>3. What is public</h2>
      <p>Your @handle, display name, avatar, banner, bio, uploads, comments, subscriber count and supporter badge are visible to everyone. Your email address, likes, saves, votes, ratings, hidden artists and TunePoints balance are not shown publicly.</p>

      <h2>4. Service providers</h2>
      <p>We use trusted providers that process data on our behalf: <b>Supabase</b> (database, sign-in, image storage), <b>Vercel</b> (website hosting), <b>Mux</b> (video and audio processing and streaming), <b>Cloudflare R2</b> (audio file storage), <b>Resend</b> (account emails) and <b>Google</b> (optional sign-in). Some of them may process data outside your country, including in the United States, under appropriate safeguards such as Standard Contractual Clauses.</p>

      <h2>5. Cookies</h2>
      <p>We use only essential cookies: one to keep you signed in, and one to remember your chosen genres. Your browser may also store small preferences (for example, that you closed a banner). We do not use advertising or cross-site tracking cookies.</p>

      <h2>6. How long we keep data</h2>
      <p>We keep your account data while your account is open. If you delete your account, we delete or anonymise your profile, uploads and activity within 30 days, except where we must keep limited records for legal reasons, security or to handle disputes (for example copyright notices). Provider logs are kept for their standard retention periods.</p>

      <h2>7. Your rights</h2>
      <p>Depending on where you live (including under the GDPR and Serbia’s Law on Personal Data Protection), you can ask to access, correct, delete or export your data, object to or restrict certain processing, and withdraw consent. You can edit most profile data yourself on your Me page. For anything else, email <a href={`mailto:${L.contactEmail}`}>{L.contactEmail}</a>. You may also complain to your local data protection authority.</p>

      <h2>8. Children</h2>
      <p>{L.service} is not intended for anyone under {L.minAge}. If you believe a child has created an account, contact us and we will remove it.</p>

      <h2>9. Security</h2>
      <p>Data is sent over encrypted connections, access to the database is restricted by row-level security, and passwords are never stored in plain text. No service is perfectly secure, so please use a strong, unique password.</p>

      <h2>10. Changes</h2>
      <p>We may update this policy. If the changes are significant we will tell you on the site or by email. The date at the top shows the latest version.</p>
    </LegalPage>
  )
}
