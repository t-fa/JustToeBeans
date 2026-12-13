# Launching justtoebeans.com

One-time setup for production: Fly.io runs the app, Neon hosts Postgres,
Cloudflare R2 stores images, and Cloudflare handles DNS. After this, every
merge to `main` deploys automatically.

Expected cost: about $4/month (the Fly machine); Neon and R2 stay within their
free tiers for a site this size.

Work through the steps in order. Commands run from the repository root.

---

## 1. Generate the two passwords

Keep these somewhere safe, such as a password manager. You'll paste them into Fly in step 5.

```bash
node -e "console.log('COOKIE_SECRET', require('crypto').randomBytes(32).toString('base64url'))"
node -e "console.log('ADMIN_TOKEN  ', require('crypto').randomBytes(24).toString('base64url'))"
```

`ADMIN_TOKEN` is the password for `/admin`. `COOKIE_SECRET` signs visitor
cookies; changing it later resets everyone's "liked" state.

## 2. Move DNS to Cloudflare

R2's image domain only works for domains whose DNS is on Cloudflare. The
domain stays registered at Porkbun.

1. Create a Cloudflare account and choose **Add a domain** → `justtoebeans.com` → **Free** plan.
2. Check the imported DNS records. If you use Porkbun email forwarding or other
   records for this domain, make sure they're there.
3. Cloudflare shows two nameservers. In Porkbun: **Domain Management** →
   `justtoebeans.com` → **Authoritative Nameservers** → replace Porkbun's with
   Cloudflare's two.
4. Wait until Cloudflare says the domain is **Active**. This usually takes
   minutes, but can take up to a day.

## 3. Create the R2 bucket

1. Cloudflare dashboard → **R2 Object Storage**. Enabling it asks for a payment
   method even on the free tier.
2. **Create bucket** → name `justtoebeans-images`.
3. Bucket → **Settings** → **Custom Domains** → **Connect Domain** →
   `images.justtoebeans.com`. Cloudflare creates the DNS record for it.
4. R2 overview → **Manage API tokens** → **Create API token**:
   - Permissions: **Object Read & Write**
   - Specify bucket: **Apply to specific buckets only** → `justtoebeans-images`
   - Create, then copy the **Access Key ID** and **Secret Access Key**. They're
     shown once.
5. Note your **Account ID** from the R2 overview page.

## 4. Create the Neon database

1. Create a Neon account and a project named `justtoebeans`. Choose the
   region closest to the Fly region in `fly.toml` (`iad` matches AWS
   **US East (N. Virginia)**).
2. **Connect** → copy the connection string. It looks like
   `postgresql://user:password@ep-…neon.tech/neondb?sslmode=require`.

The app creates its tables itself on first start.

## 5. Create the Fly app and deploy once by hand

1. Create a Fly.io account (it needs a card), then install the CLI and log in:
   ```bash
   brew install flyctl
   fly auth login
   ```
2. Create the app. If the name is taken, pick another, then update `app` in
   `fly.toml` to match.
   ```bash
   fly apps create justtoebeans
   ```
   To run closer to your visitors, change `primary_region` in `fly.toml`
   first; `fly platform regions` lists the options.
3. Store the secrets, replacing the `…` values:
   ```bash
   fly secrets set --stage \
     DATABASE_URL='postgresql://…' \
     COOKIE_SECRET='…' \
     ADMIN_TOKEN='…' \
     R2_ACCOUNT_ID='…' \
     R2_ACCESS_KEY_ID='…' \
     R2_SECRET_ACCESS_KEY='…'
   ```
   The non-secret settings (bucket name, image domain, canonical host) are
   already in `fly.toml`.
4. Deploy:
   ```bash
   fly deploy
   ```
5. Check it at `https://justtoebeans.fly.dev`. It redirects to
   `justtoebeans.com`, which won't work until step 6, so check
   `https://justtoebeans.fly.dev/api/health` instead. It should return
   `{"status":"ok"}`.

## 6. Point justtoebeans.com at Fly

1. Give the app public addresses and request certificates:
   ```bash
   fly ips allocate-v4 --shared
   fly ips allocate-v6
   fly ips list
   fly certs add justtoebeans.com
   fly certs add www.justtoebeans.com
   ```
2. In Cloudflare → `justtoebeans.com` → **DNS**, add the following records. Set
   each one to **DNS only** (grey cloud), so Fly can issue the certificate.

   | Type | Name | Content |
   | --- | --- | --- |
   | A | `@` | the IPv4 address from `fly ips list` |
   | AAAA | `@` | the IPv6 address from `fly ips list` |
   | CNAME | `www` | `justtoebeans.fly.dev` |

3. `fly certs show justtoebeans.com` until it says the certificate is issued,
   then visit https://justtoebeans.com. `www` redirects to the bare domain.

## 7. Turn on automatic deploys

1. Create a deploy token that can only deploy this app:
   ```bash
   fly tokens create deploy -x 999999h
   ```
2. GitHub → repo **Settings** → **Environments** → **New environment** →
   `production`:
   - **Deployment branches and tags** → **Selected branches and tags** → add `main`.
   - **Environment secrets** → **Add secret** → `FLY_API_TOKEN` = the token
     from step 1, the whole line starting `FlyV1`.
3. **Settings** → **Secrets and variables** → **Actions** → **Variables** tab →
   **New repository variable** → `FLY_DEPLOY` = `true`.
4. Optional: require CI before merging. **Settings** → **Rules** → your
   `main` ruleset → **Require status checks to pass** → add
   **Type-check and build**.

From now on, merging a PR to `main` runs the checks and deploys. Watch it
under the repo's **Actions** tab. To deploy without a merge, open
**Actions** → **Deploy** → **Run workflow**.

## 8. Before you share the link

- [ ] Set your contact email in `client/src/site.ts`. The privacy page shows a
      placeholder until you do.
- [ ] Sign in at https://justtoebeans.com/admin, upload a test photo from your
      phone, approve it, and check it appears.

## Day to day

| Task | How |
| --- | --- |
| Review uploads | https://justtoebeans.com/admin |
| See logs | `fly logs` |
| Change a secret | `fly secrets set NAME='value'` (restarts the app) |
| Roll back | `fly releases`, then `fly deploy --image <previous image>` |
| Database console | Neon dashboard → **SQL Editor** |
