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
5. **Tables**: SQL Editor → New query → paste all of `closet-agent/pipeline/schema.sql` → Run. It creates the three
   tables and turns on Row Level Security, so Supabase's public API can't read them.
6. **copy** these values:
   - Project Settings → Data API → **Project URL** → `SUPABASE_URL`
   - Project Settings → API Keys → **Legacy API keys** tab → `anon` `public` → `SUPABASE_ANON_KEY`, and
     `service_role` `secret` → `SUPABASE_SERVICE_ROLE_KEY` (the service role key can do anything: never put it in the
     browser, a commit, or a chat)
   - Connect (top bar) → **Transaction pooler** → the URI (port **6543**), with your database password filled in →
     `DATABASE_URL`

## 2. Your Mac: cloud keys and the one-time move

1. Copy `closet-agent/.env.cloud.example` to `closet-agent/.env.cloud` and fill in `DATABASE_URL`, `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`. The file is git-ignored. Only the Python scripts read it; the local web app never does.
2. Move your data (once; no Claude calls; your `closet.db` and photos are only read):

   ```bash
   cd closet-agent/pipeline
   ../.venv/bin/python migrate_to_supabase.py
   ```

   It uploads every photo (wardrobe photos shrunk to WebP, about 16 MB in total), then copies all rows with their ids,
   and prints `items 183 → 183`, `outfits 6 → 6`, `outfit_items 21 → 21`. If it stops halfway, run it again: it writes
   rows only after every upload worked. It refuses to run once the cloud has data.

## 3. Azure (the app)

All in the Azure portal, <https://portal.azure.com>. Sign up for a free account if you don't have one (a card is
asked for, but this setup stays in the free grants).

1. **Resource group**: search "Resource groups" → Create → name `closet-agent`, region **East US 2** (closest to the Supabase database in Ohio; for a
   Supabase project in Canada (Central), use Canada Central).
2. **Container App**: search "Container Apps" → Create.
   - Basics: resource group `closet-agent`, name `closet-agent`, the same region as the resource group. Container Apps environment →
     Create new → name `closet-agent-env`, plan **Consumption only**. In the environment's **Monitoring** tab set
     Logs destination to **Don't save logs** (Log Analytics would bill for log storage).
   - Container: tick **Use quickstart image** for now (the first deploy replaces it). CPU **0.5**, memory **1 Gi**.
   - Ingress: **enabled**, traffic from **anywhere**, target port **3000**.
   - Create.
3. **Scaling** (the app's page → Application → Scale): min replicas **0**, max replicas **1**. Min 0 means it costs
   nothing while idle; the first visit after a quiet time takes a few seconds longer.
4. **Secrets** (Settings → Secrets → Add, type Container Apps Secret): `anthropic-api-key`, `database-url`,
   `supabase-anon-key`, `supabase-service-role-key` with the values from step 1.6 and your Anthropic key.
5. **Environment variables** (Application → Containers → Edit and deploy → the container → Environment variables):

   | Name                        | Source           | Value                       |
   | --------------------------- | ---------------- | --------------------------- |
   | `ANTHROPIC_API_KEY`         | Reference secret | `anthropic-api-key`         |
   | `DATABASE_URL`              | Reference secret | `database-url`              |
   | `SUPABASE_ANON_KEY`         | Reference secret | `supabase-anon-key`         |
   | `SUPABASE_SERVICE_ROLE_KEY` | Reference secret | `supabase-service-role-key` |
   | `SUPABASE_URL`              | Manual entry     | your Project URL            |

   (`CLOSET_CLOUD=1` is already in the image. Without all five, the app stops at start instead of running unprotected.)

6. **copy** the app's **Application Url** (Overview), e.g. `https://closet-agent.<something>.eastus2.azurecontainerapps.io`.
7. **A cost alert**: search "Cost Management" → Budgets → Add → scope your subscription, amount **$1** per month,
   alert at 100% to your email. You'll hear about it if anything starts costing money.

## 4. GitHub Actions may update the app (no password stored)

1. Search "Microsoft Entra ID" → App registrations → New registration → name `closet-agent-deploy` → Register.
   **copy** its Application (client) ID and Directory (tenant) ID.
2. In that registration: Certificates & secrets → Federated credentials → Add credential → scenario **GitHub Actions
   deploying Azure resources** → Organization `sShaoya`, Repository `Closet-Agent`, Entity **Branch**, Branch `main`
   → Add. **While stage-3 isn't merged yet**, add a second one the same way for Branch `stage-3` (delete it after the
   merge).
3. Resource group `closet-agent` → Access control (IAM) → Add role assignment → role **Contributor** → members:
   `closet-agent-deploy` → Review + assign. (It can change only this resource group.)
4. **copy** your Subscription ID (search "Subscriptions").
5. GitHub repo → Settings → Secrets and variables → Actions:
   - Secrets: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`
   - Variables: `AZURE_CONTAINER_APP` = `closet-agent`, `AZURE_RESOURCE_GROUP` = `closet-agent`

## 5. First deploy

1. GitHub → Actions → **Deploy** → Run workflow (branch `main`). It runs the checks, builds the image, pushes it to
   `ghcr.io/sshaoya/closet-agent`, and points the app at it. (GitHub only offers "Run workflow" for workflows on
   `main`.) **Before stage-3 is merged:** the workflow runs by itself on every push to `stage-3` instead (a temporary
   trigger in `deploy.yml`).
2. The first time only: the image starts **private**, so Azure can't pull it and the last step fails. Make it public:
   GitHub → your profile → Packages → `closet-agent` → Package settings → Change visibility → **Public**. Then run the
   workflow again. (The image holds code only: no data, no keys.)
3. On your phone, open the Application Url, sign in with the account from step 1.3, and check the Wardrobe, Stats and
   Calendar show your clothes. Tip: "Add to Home Screen" for one-tap access.

## Daily use

- **Deploy a new version**: merge to `main`, then Actions → Deploy → Run workflow.
- **Add clothes**: put the photos in `database/wardrobe/<category>/<subcategory>/` on the Mac, then
  `../.venv/bin/python import_wardrobe.py` in `closet-agent/pipeline/` (Claude tags each new photo: one call each).
  Each photo is uploaded first, then tagged, then saved; a photo whose upload failed is tried again next time.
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
