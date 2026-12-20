# Deploy Closet Agent to the cloud

One-time setup, then how to deploy and add clothes. After this, the app runs on Azure, your data lives in Supabase,
and you open it from your phone.

```text
Phone ──HTTPS──▶ Azure Container Apps (the app, sleeps when idle)
                    ├──▶ Supabase Postgres (items, outfits)
                    ├──▶ Supabase Storage  (photos)
                    ├──▶ Supabase Auth     (your login)
                    └──▶ Claude API
Mac: import_wardrobe.py ──▶ Supabase (new clothes)
GitHub Actions ──▶ builds the image ──▶ updates the Azure app
```

Expected hosting cost: $0 per month (free plans). Claude API cost is the same as before.

Do the steps in order. Keep a private note of the values you copy (marked **copy**); never commit them.

## 1. Supabase (database, photos, login)

1. Sign up at <https://supabase.com> and create a **new project** (Free plan). Region: one near you, e.g. **Canada (Central)** (this
   project uses **East US (Ohio)**). Save the database password it shows. Put the Azure app in the matching region (step 3).
2. **Turn off sign-ups**: Authentication → Sign In / Providers → turn **off** "Allow new users to sign up". Keep the
   Email provider on.
3. **Create your login**: Authentication → Users → Add user → Create new user: your email and a strong password, tick
   "Auto confirm user". This is the only account that can use the app.
4. **Photo bucket**: Storage → New bucket → name `closet`, **Public bucket off** (private).
5. **Tables**: nothing to do. The move in step 2 creates them (from `pipeline/schema.sql`, with Row Level Security on,
   so Supabase's public API can't read them).
6. **copy** these values:
   - The **Project URL** on the project's home page (also under Project Settings → API / REST API) → `SUPABASE_URL`,
     exactly `https://<project id>.supabase.co`. If the page shows `…supabase.co/rest/v1/`, leave out `/rest/v1/`:
     with it, photo uploads fail with `PGRST125 Invalid path`.
   - Project Settings → API Keys → **Legacy API keys** tab → `anon` `public` → `SUPABASE_ANON_KEY`, and
     `service_role` `secret` → `SUPABASE_SERVICE_ROLE_KEY` (the service role key can do anything: never put it in the
     browser, a commit, or a chat)
   - Connect (top bar) → Connection string → **Method: Transaction pooler** (a dropdown) → the URI (host
     `….pooler.supabase.com`, port **6543**), with your database password filled in → `DATABASE_URL`. Not "Direct
     connection": that one is IPv6 only, and Azure can't reach it.

## 2. Your Mac: cloud keys and the one-time move

1. Copy `closet-agent/.env.cloud.example` to `closet-agent/.env.cloud` and fill in `DATABASE_URL`, `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`. The file is git-ignored. Only the Python scripts read it; the local web app never does.
2. **python.org Python on a Mac only:** if Python says `CERTIFICATE_VERIFY_FAILED`, run once
   `open "/Applications/Python 3.15/Install Certificates.command"` (that installer doesn't set up HTTPS certificates).
3. Move your data (once; no Claude calls; your `closet.db` and photos are only read):

   ```bash
   cd closet-agent/pipeline
   ../.venv/bin/python migrate_to_supabase.py
   ```

   It uploads every photo (wardrobe photos shrunk to WebP, about 16 MB in total), then copies all rows with their ids,
   and prints `items 183 → 183`, `outfits 6 → 6`, `outfit_items 21 → 21`. If it stops halfway, run it again: it writes
   rows only after every upload worked. It refuses to run once the cloud has data.

## 3. Azure (the app)

All in the Azure portal, <https://portal.azure.com>. First create a free account at <https://azure.microsoft.com/free>
(a card is asked for, but this setup stays in the free grants). Signing in to the portal without one fails with
`AADSTS90072 … does not exist in tenant 'Microsoft Services'`. Check Subscriptions shows one **Active** subscription.

1. **Container App** (it also creates the resource group): search "Container Apps" → Create.
   - Basics: Resource group → **Create new resource group** → `closet-agent`. Name `closet-agent`. Region: the one
     closest to your Supabase database (this project: **East US**, for Ohio). Then Container Apps environment →
     **Create new environment** (grey until the resource group is set) → name `closet-agent-env`, only the
     **Consumption** workload profile, zone redundancy **Disabled**, **Monitoring** tab: Logs destination **Don't save
     logs** (Log Analytics would bill for log storage).
   - Container: tick **Use quickstart image**. Its CPU, memory and port are fixed while ticked; change them in step 2.
   - Review + create: **check the Region line** before Create (it can jump to another region when the environment is
     created).
2. **After it's created**, on the app's page:
   - Ingress → target port **3000** → Save.
   - Containers → Edit and deploy → the container: CPU **0.5**, memory **1 Gi**; Scale tab: min replicas **0**, max
     **1** → Create. Min 0 means it costs nothing while idle; the first visit after a quiet time takes a few seconds
     longer.
3. **Secrets** (Settings → Secrets → Add, type Container Apps Secret): `anthropic-api-key`, `database-url`,
   `supabase-anon-key`, `supabase-service-role-key` with the values from step 1.6 and your Anthropic key.
4. **Environment variables** (Application → Containers → Edit and deploy → the container → Environment variables):

   | Name                        | Source           | Value                       |
   | --------------------------- | ---------------- | --------------------------- |
   | `ANTHROPIC_API_KEY`         | Reference secret | `anthropic-api-key`         |
   | `DATABASE_URL`              | Reference secret | `database-url`              |
   | `SUPABASE_ANON_KEY`         | Reference secret | `supabase-anon-key`         |
   | `SUPABASE_SERVICE_ROLE_KEY` | Reference secret | `supabase-service-role-key` |
   | `SUPABASE_URL`              | Manual entry     | your Project URL            |

   (`CLOSET_CLOUD=1` is already in the image. Without all five, the app stops at start instead of running unprotected.)

5. **copy** the app's **Application Url** (the Container App's Overview → Essentials, right side), e.g.
   `https://closet-agent.<something>.eastus.azurecontainerapps.io`.
6. **A cost alert**: search "Cost Management" → Budgets → Add → scope your subscription, amount **$1** per month,
   alert at 100% to your email. You'll hear about it if anything starts costing money.

## 4. GitHub Actions may update the app (no password stored)

1. Search "Microsoft Entra ID" → App registrations → New registration → name `closet-agent-deploy` → Register.
   **copy** its Application (client) ID and Directory (tenant) ID.
2. In that registration: Certificates & secrets → Federated credentials → Add credential → scenario **GitHub Actions
   deploying Azure resources** → Organization `sShaoya` (ID `97773301`), Repository `Closet-Agent` (ID `1464949770`),
   Entity **Branch**, Branch `main` → Add. The IDs are asked because GitHub sends ID-based subjects; the Subject
   identifier must read `repo:sShaoya@97773301/Closet-Agent@1464949770:ref:refs/heads/main`. (Find the IDs with
   `gh api users/sShaoya -q .id` and `gh api repos/sShaoya/Closet-Agent -q .id`.) To deploy from another branch
   before it's merged, add a second credential for that branch (and a temporary `push` trigger), and delete both after.
3. Resource group `closet-agent` → Access control (IAM) → Add role assignment → role **Container Apps Contributor**
   (Job function roles tab) → members: `closet-agent-deploy` → Review + assign. It can manage only the Container Apps
   in this resource group. (If that role is missing: Privileged administrator roles tab → Contributor.)
4. **copy** your Subscription ID (search "Subscriptions").
5. GitHub repo → Settings → Secrets and variables → Actions:
   - Secrets: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`
   - Variables: `AZURE_CONTAINER_APP` = `closet-agent`, `AZURE_RESOURCE_GROUP` = `closet-agent`

## 5. First deploy

1. GitHub → Actions → **Deploy** → Run workflow (branch `main`). It runs the checks, builds the image, pushes it to
   `ghcr.io/sshaoya/closet-agent`, and points the app at it. (GitHub only offers "Run workflow" for workflows on
   `main`.) Later deploys work the same way: it never runs by itself.
2. The first time only: the image starts **private**, so Azure can't pull it and the last step fails. Make it public:
   GitHub → your profile → Packages → `closet-agent` → Package settings → Change visibility → **Public**. Then run the
   workflow again. (The image holds code only: no data, no keys.)
3. On your phone, open the Application Url, sign in with the account from step 1.3, and check the Wardrobe, Stats and
   Calendar show your clothes. Tip: "Add to Home Screen" for one-tap access.

## Daily use

- **Deploy a new version**: merge to `main`, then Actions → Deploy → Run workflow.
- **When `pipeline/schema.sql` changed** (e.g. `view-chat-photos` added `outfits.draft_id`, `import-photo-updates`
  added `items.checksum`): before the deploy, run
  once in `closet-agent/pipeline/`: `../.venv/bin/python -c "import db; db.connect()"`. It runs `schema.sql` on the
  cloud database. Every line is safe to run again, and it changes no data. Then check Supabase → Table Editor →
  the changed table has the new column. Without it, the app fails after the deploy.
- **Add clothes**: put the photos directly in `database/wardrobe/` on the Mac (one flat folder, no subfolders), then
  `../.venv/bin/python import_wardrobe.py` in `closet-agent/pipeline/` (Claude tags each new photo: one call each).
  Each photo is uploaded first, then tagged, then saved; a photo whose upload failed is tried again next time. Your
  own label (category, colours, …) goes in `label_app.py`, whenever you like; the import's report counts photos that
  have no label yet. Browse your photos by your labels in `wardrobe_page.py`.
- **Replace, move or delete a photo**: the import compares each photo's checksum (a fingerprint of the file).
  - Replaced under the same name → uploaded again and re-tagged (one call); the item keeps its id and outfits. The
    app shows the new photo after a reload.
  - Renamed (same photo, new file name) → a warning "looks like item N", and nothing is added. Rename it back, or
    to keep the new name: in Supabase set the item's `name` to it **and `checksum` to empty**, and rename its key in
    `manual_labels.json`; the next import uploads the photo under the new name (no Claude call).
  - Deleted from the Mac → a warning only; the item stays in the app.
- **Local dev** (`./dev.sh`) uses the local copy in `database/pglite/`, not the cloud. It doesn't see changes made in
  the cloud.

## Costs to watch

| Where                     | Free limit                                   | What would cost money                         |
| ------------------------- | -------------------------------------------- | --------------------------------------------- |
| Azure Container Apps      | about 100 hours of active use a month        | min replicas above 0                          |
| Azure logs                | none used                                    | turning on Log Analytics                      |
| GitHub Actions + registry | free for a public repo and public image      | making the repo private                       |
| Supabase                  | 500 MB database, 1 GB storage, 5 GB download | far more photos; check Settings → Usage       |
| Claude API                | (paid, as before)                            | chat, outfit photos, recommendations, imports |

A free Supabase project **pauses after 7 days without use** (it emails you first). Resume it from the Supabase
dashboard; nothing is lost.
