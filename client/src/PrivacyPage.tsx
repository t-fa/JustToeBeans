import { CONTACT_EMAIL, PRIVACY_UPDATED } from "./site";

function Contact() {
  return CONTACT_EMAIL ? (
    <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
  ) : (
    <mark>[contact email not set]</mark>
  );
}

/**
 * Plain-language privacy notice. Keep it in step with what the site actually
 * stores: update it when uploads, accounts or analytics are added.
 */
export function PrivacyPage() {
  const updated = new Date(`${PRIVACY_UPDATED}T00:00:00`).toLocaleDateString(undefined, { dateStyle: "long" });

  return (
    <article className="prose">
      <h2>Privacy</h2>
      <p className="muted">Last updated {updated}</p>

      <p>
        Just Toe Beans is a small hobby site for sharing photos of cat toe beans. We collect as little as we
        can, we don't show ads, we don't use analytics or tracking, and we never sell or share your data.
      </p>

      <h3>What we store</h3>
      <ul>
        <li>
          <strong>A visitor cookie.</strong> The first time you like, comment or upload, your browser
          gets a cookie called <code>jtb_visitor</code> holding a random ID. It lets us count one like per
          browser and limit comment spam. It contains nothing about you, isn't used to track you anywhere else,
          and expires after a year. Just looking at the site sets no cookies. Because it's needed for the
          features you choose to use, we don't ask for consent to set it.
        </li>
        <li>
          <strong>Your likes,</strong> linked to that random ID.
        </li>
        <li>
          <strong>Your comments.</strong> These are public and shown as "Anonymous". They're also linked to
          your random ID, so we can enforce rate limits and remove spam.
        </li>
        <li>
          <strong>Photos you upload,</strong> and the description you give them. Before storing a photo we
          re-encode it, which removes all of its hidden metadata, including the location where it was taken
          and the camera details. Every upload is checked by a person before it appears on the site.
        </li>
        <li>
          <strong>Server logs.</strong> Like almost every website, our hosting providers may briefly log
          technical details of requests, such as IP addresses, to keep the site running and secure.
        </li>
      </ul>

      <h3>Who handles it</h3>
      <p>
        The site runs on <a href="https://fly.io/legal/privacy-policy">Fly.io</a> (the app),{" "}
        <a href="https://neon.com/privacy-policy">Neon</a> (the database) and{" "}
        <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare</a> (images and the domain). They store and
        process the data above only to provide those services to us.
      </p>

      <h3>How long we keep it</h3>
      <p>
        Likes, comments and approved photos stay until you ask us to remove them or we remove them for breaking
        the rules. Photos we don't approve are deleted straight away; we keep only a note that something was
        rejected and why. The
        cookie expires after a year; you can delete it any time in your browser settings, after which your past
        likes, comments and uploads can no longer be linked to your browser.
      </p>

      <h3>Your rights</h3>
      <p>
        You can ask us to show you, correct or delete data about you. Email <Contact /> and tell us which
        comments or images are yours. If you're in the EU or UK, you also have the right to complain to your
        local data protection authority.
      </p>

      <p>
        <a href="/">← Back to the beans</a>
      </p>
    </article>
  );
}
