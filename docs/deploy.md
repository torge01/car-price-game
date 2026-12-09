# Deploying the car price game

This guide takes you from an empty account to a live game. It is written for the owner, so every step is spelled out. Read it once from start to finish before you begin.

Throughout this guide, placeholders look like this:

- `<your-email>`: the email address you will log in with
- `<your-site>`: the web address of the deployed game, for example `your-project.vercel.app`
- `<your-project-ref>`: the short ID of your Supabase project (see step 2.1)

Replace each placeholder with your own value. Never share keys, passwords or the `EXTENSION_TOKEN` with anyone.

## What you will need

- A GitHub account with this repository in it
- A Supabase account (free plan)
- A Vercel account (Hobby plan, free)
- An Anthropic account, with API access
- Google Chrome, version 116 or later, on your computer
- A computer with Node.js 20 or later and `npm` installed

---

## 1. Generate your secret values

You will need two random secrets: `CRON_SECRET` and `EXTENSION_TOKEN`. The admin key you type into the Chrome extension later is the same value as `EXTENSION_TOKEN`, not a third secret. Create each one like this:

```bash
openssl rand -hex 32
```

Run it twice, once for each secret. Each result is a long string of 64 characters. Copy each one into a password manager, and label it (for example `CRON_SECRET`). You will paste them into Vercel in step 5.

`openssl` is already installed on macOS and most Linux systems. On Windows, run the command in Git Bash or WSL.

---

## 2. Create the Supabase project

Supabase stores the database, the photos and the admin login.

1. Go to <https://supabase.com>, sign in, and click **New project**.
2. Choose the **Free** plan. Give the project a name, set a strong database password (save it in your password manager), choose a region close to Turkey, and click **Create new project**. Wait a minute or two until it is ready.
3. Note the project ref. It is the short code in the project's URL, `https://supabase.com/dashboard/project/<your-project-ref>`.
4. Note the two keys you need, found in **Project Settings → API**:
   - the project URL, which looks like `https://<your-project-ref>.supabase.co`
   - the **anon** (public) key
   - the **service_role** key (this is secret)

   Newer dashboards label these as "publishable" and "secret" keys, and show the old `anon` / `service_role` keys under **Legacy API keys**. Supabase retires the legacy keys in early 2027, so use the new ones: the **publishable** key (`sb_publishable_…`) goes into `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and the **secret** key (`sb_secret_…`) goes into `SUPABASE_SERVICE_ROLE_KEY`. The variable names stay the same.

### 2.1 Apply the database migrations

The database tables are defined in the `supabase/migrations` folder of this repository. Apply them from your computer, from inside the project folder. First install the project's tools once (this also installs the Supabase command-line tool):

```bash
npm install
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

- `supabase login` opens a browser window. Approve it.
- `supabase link` asks for the database password you saved in step 2.
- `--remote` matters: this version of the Supabase tool (3.x) aims at the local Docker copy by default. The first line it prints names the target; it must say your project, not `local stack`.
- `--dry-run` only lists what would be applied: migrations `0001` to `0004`. Then run the real `db push --remote`, answer `Y`, and it should end without errors.

If `db push` reports an error, copy the message and do not continue until it is resolved.

---

## 3. Set the authentication rules

Still in the Supabase dashboard:

1. Go to **Authentication → Sign In / Providers → Email**.
   - Turn **OFF** "Allow new users to sign up". This stops strangers from creating accounts.
   - Turn **ON** "Confirm email".
   - Save.
2. Go to **Authentication → URL Configuration**.
   - Set **Site URL** to `https://<your-site>`.
   - Under **Redirect URLs**, add `https://<your-site>/admin/auth/callback`.
   - Save.

If you do not know your site address yet, come back to this step after step 5, once Vercel has given you one. Then fill in both fields.

> **Email sender restriction (as of writing; check the Supabase docs).** Supabase's built-in email service only delivers to addresses that belong to members of your Supabase organisation team, and it is rate-limited to a few emails per hour. So either use the email address of your own Supabase account as `ADMIN_EMAIL`, or set up custom SMTP under **Authentication → SMTP Settings** (any email provider that gives you SMTP details works). Without one of these, the login link may never arrive.

### 3.1 Create the owner account

Only the email address in `ADMIN_EMAIL` can enter `/admin`. The owner account has to exist before you can log in.

1. Go to **Authentication → Users** and click **Add user → Create new user**.
2. Enter `<your-email>` as the email address.
3. Set a long, random password and save it in your password manager. You will not type it into the game. The game sends a login link to your email instead.
4. Tick **Auto Confirm User**, so the email counts as confirmed.
5. Click **Create user**.

---

## 4. Create the Anthropic key

The game uses Anthropic's API to read listing text and to check photos. The model is `claude-haiku-5-5`, which is cheap. Expect roughly $3 to $10 a month.

1. Go to <https://console.anthropic.com> and sign in.
2. Open **Settings → Limits** (or **Billing**, depending on the console version). Set a **monthly spend limit** of **$10**. This is a hard cap. Set it before you create the key.
3. Open **Settings → API Keys** and create a new key. Name it `car-price-game`.
4. Copy the key into your password manager now. The console shows it only once. It is a secret.

---

## 5. Deploy on Vercel

1. Go to <https://vercel.com>, sign in, and make sure you are on the **Hobby** plan.
2. Click **Add New → Project**, choose **Import Git Repository**, and pick this repository. If it is not listed, click **Adjust GitHub App Permissions** and give Vercel access to it.
3. Leave the framework as **Next.js** and the build settings at their defaults.
4. Expand **Environment Variables** and add each variable below. Paste the value exactly, with no spaces around it.

| Variable | Secret? | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | No | `https://<your-project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No | the anon (public) key from step 2 |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | the service_role key from step 2 |
| `ANTHROPIC_API_KEY` | **Yes** | the key from step 4 |
| `ADMIN_EMAIL` | No | `<your-email>` |
| `CRON_SECRET` | **Yes** | the first secret from step 1 |
| `EXTENSION_TOKEN` | **Yes** | the second secret from step 1 (the extension's admin key is this same value) |

Keep the secret variables out of screenshots and chat messages. Only the server should ever see them. The two values that start with `NEXT_PUBLIC_` are safe to be public.

5. Click **Deploy** and wait for the build to finish.
6. Vercel gives you the address of the site, for example `https://<your-site>`. Write it down, and go back to step 3 if you have not yet entered it in Supabase.

**Function region.** `vercel.json` also sets `"regions": ["fra1"]`, so the server code runs in Frankfurt, next to a Supabase project in Central EU (Frankfurt). Vercel's default is Washington, D.C., which would add a transatlantic round trip to every database call. If you chose a different Supabase region, change `fra1` to the matching Vercel region.

**Vercel Cron.** The file `vercel.json` in the repository tells Vercel to call `/api/cron/cleanup` every day at 01:00 UTC. Vercel sends the `CRON_SECRET` automatically with each call, so you do not need to do anything else. After the first deploy, look for the cron job in the project's Vercel dashboard (under its Cron Jobs section). If it is not there, check that `vercel.json` is in the repository root.

If you change any environment variable later, go to **Deployments**, open the latest one, and click **Redeploy**. Changes do not apply to a build that is already running.

---

## 6. Install the Chrome extension

The extension is how you send listings from the listing site into the game. It runs only in your own browser and only when you click its button. Its own guide is `extension/README.md` in this repository. Read it if anything below is unclear.

1. Open a terminal in the project folder and build the extension:

   ```bash
   npm install
   node extension/build.mjs
   ```

   This creates a folder named `extension/dist`. There is no separate npm script for it.

2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `extension/dist` folder inside the project.
5. Right-click the extension's entry and open its **Options** page.
6. Fill in the three fields:
   - **Oyun sitesi adresi** (game site address): `https://<your-site>`
   - **Yönetici anahtarı** (admin key): the `EXTENSION_TOKEN` value from step 1
   - **Supabase adresi (isteğe bağlı)** (Supabase address, optional): `https://<your-project-ref>.supabase.co`
7. Click **Kaydet** (Save). Chrome asks you to allow access to those sites. Click **Allow**. If you do not see the prompt, click Save again.

Chrome 116 or later is required. Check your version under **Settings → About Chrome**.

---

## 7. Final checks

Work through this list on the live site. Do not skip any item.

- [ ] Open `https://<your-site>/admin`. You are sent to the login page. Enter `<your-email>` and click **Giriş bağlantısı gönder** (Send login link). Open the email and click the link. You should land on the admin page.
- [ ] The magic link arrives at `ADMIN_EMAIL` (if it does not, see the email sender note in step 3).
- [ ] Open one real listing on the listing site. Click the **Oyuna ekle** (Add to game) button that the extension adds. Wait until the review page opens and confirm the car details look right.
- [ ] Send one long listing with 15 or more photos. Watch the wait. It can take longer than 30 seconds, and the review page must still open when it finishes.
- [ ] In the review page, look at every photo for a readable number plate (photos are not scanned automatically). If you see one, click **Bulanıklaştır** under that photo, drag a box over the plate and use **Seçili alanı bulanıklaştır** (blur the selected area) before you approve. Also check the top-left corner of each photo: the listing number printed there must be fully hidden by the automatic blur patch.
- [ ] Set the price, then approve the car into tomorrow's slot.
- [ ] A live or pulled car can be opened from `/admin` (each schedule day lists its cars, and the last 7 days are listed too), and its photos can be removed.
- [ ] Open `https://<your-site>/` on a phone. It should show "Bugünün arabaları yakında" (Today's cars coming soon) until a day has five approved cars. Once it does, the game starts.
- [ ] Check that the cron route refuses calls without the secret. Run this in a terminal:

  ```bash
  curl -i https://<your-site>/api/cron/cleanup
  ```

  The first line of the answer must say `HTTP/2 401` (or `HTTP/1.1 401`).

- [ ] Optional, recommended: add a rate limit for guesses (see step 7.1).

### 7.1 Optional: rate-limit guesses

Anyone can send guesses to `/api/guess`, and the game does not sign or throttle them in code. Without a limit, a script could submit many fake guesses and skew the public histograms. If your Vercel plan has the Firewall, add a rate-limit rule: in the project, open **Firewall → Configuration → Add Rule**, match the path `/api/guess`, and limit it to about 30 requests per minute per IP address. This is optional and depends on your plan ("if available on your plan"); the game works without it.

---

## 8. Costs and limits

**Supabase, free plan.** The free plan includes a small database, a small amount of file storage and a monthly transfer allowance. Exact numbers change over time, so check **Project Settings → Usage** in the dashboard. Two things to know:

- Free projects pause after about a week with no activity. If the game stops responding, open the Supabase dashboard and restore the project.
- Old photos are deleted automatically (see below), so storage stays small.

**Vercel, Hobby plan.** The Hobby plan allows one cron job per day, which is what this project uses. Each server function may run for at most 60 seconds. The listing upload is the longest step, and it is set to the 60 second maximum.

**Anthropic.** A few dollars a month for normal use. The $10 monthly limit you set in step 4 is a hard cap: once it is reached, AI checks stop until the next month. The game still works. The owner types each price by hand.

**Photo retention.** The game keeps the cleaned photos only as long as they are useful:

- The original uploads are deleted as soon as a car is approved.
- The public photos of a car are deleted 30 days after the car's play date. The daily cron job does this.
- Any original that was left behind (for example if a delete failed) is cleaned up by the same daily job, and unused uploads older than 7 days are removed.

---

## 9. Troubleshooting

**The magic link does not arrive.**
- Check your spam or junk folder, and wait a couple of minutes.
- Supabase's built-in email sender allows only a few emails per hour. If you requested several links, wait an hour and try once more.
- As of writing, the built-in sender also only delivers to members of your Supabase organisation team (check the Supabase docs). Use your Supabase account's email as `ADMIN_EMAIL`, or configure custom SMTP under **Authentication → SMTP Settings**.
- Confirm that `<your-email>` exactly matches the user in **Authentication → Users**, and that the user is confirmed.
- Confirm that `https://<your-site>/admin/auth/callback` is listed under **Redirect URLs** in step 3. If the link opens an error page instead of the admin page, this is the usual cause.
- Confirm that `ADMIN_EMAIL` in Vercel is the same address.

**The extension shows "Ayarlar: anahtar hatalı"** (settings: key is wrong).
- The admin key in the extension's options does not match `EXTENSION_TOKEN` in Vercel. Paste the value again, with no extra spaces, and click **Kaydet**.
- If you changed `EXTENSION_TOKEN` in Vercel, you must also redeploy (step 5).

**The extension shows "Bağlantı hatası"** (connection error).
- Check the **Oyun sitesi adresi** field: it must start with `https://` and be the address of the live site, with no typo.
- Open that address in a normal browser tab. If it does not load, the deployment has a problem. Check the **Deployments** tab in Vercel.
- Open the options page and click **Kaydet** again, then accept the permission prompt. Chrome asks again when an address changes.
- Check the Supabase address field, if you filled it in.

**The build stops with `INVALID_CRON_SECRET` ("contains leading or trailing whitespace").**
- The value has a hidden space or line break, often from copying terminal output (for example `openssl rand -hex 32 | pbcopy` copies the final line break too). Copy the value, run `pbpaste | tr -d '[:space:]' | pbcopy` to strip it, check with `pbpaste | wc -c` (64 for the two secrets), then paste it into Vercel and your password manager again and redeploy. Do the same for `EXTENSION_TOKEN`: Vercel does not check it, but a hidden line break makes the extension report a wrong key.

**The cron route returns something other than 401 without the secret.**
- Check that `CRON_SECRET` is set in Vercel and that you redeployed after setting it. If it is missing, the route refuses every call, which is the safe behaviour.

For anything else, note what you were doing and the exact message on screen, and keep the Vercel and Supabase logs for that time.
