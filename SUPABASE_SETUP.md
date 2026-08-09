# Supabase Setup Guide for Freelancer CRM

## Step 1: Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and sign in
2. Click **"New Project"**
3. Fill in:
   - **Organization**: Select or create one
   - **Project Name**: `freelancer-crm`
   - **Database Password**: Choose a strong password (save it!)
   - **Region**: Choose the closest to you
4. Click **"Create new project"**
5. Wait 1-2 minutes for the project to be ready

## Step 2: Get Your API Keys

1. In your project dashboard, go to **Settings** → **API**
2. Copy these values:
   - **Project URL** (looks like `https://xxxx.supabase.co`)
   - **anon/public key** (long string starting with `eyJ...`)
   - **service_role key** (keep this secret!)

## Step 3: Set Up Environment Variables

1. Copy `.env.local.example` to `.env.local`:
   ```bash
   cp .env.local.example .env.local
   ```

2. Edit `.env.local` and fill in your keys:
   ```
   NEXT_PUBLIC_SUPABASE_URL=your_project_url_here
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
   ```

## Step 4: Create Database Schema

1. In your Supabase dashboard, go to **SQL Editor**
2. Click **"New query"**
3. Copy the contents of `supabase/migrations/0001_initial_schema.sql`
4. Paste it into the SQL editor
5. Click **"Run"** to execute the migration

This migration is **idempotent** (safe to run again) and creates:
- All tables (`profiles`, `clients`, `projects`, `milestones`, `tasks`, `subtasks`, `time_entries`, `calendar_events`, `invoices`, `invoice_items`, `expenses`, `notes`, `contracts`, `documents`, `activities`, `knowledge_base`, `settings`), indexes, constraints, and RLS policies
- A `handle_new_user` trigger that **auto-creates a profile row for every new signup** (the app's `upsertProfile()` is the idempotent fallback — no duplicates are possible)
- A `NOTIFY pgrst, 'reload schema'` statement that refreshes the PostgREST schema cache so the API sees the tables immediately

> `src/database/schema.sql` remains the source-of-truth reference. The migration is the executable version.

### Verify the schema was applied

From the project root, run:

```bash
node scripts/diagnose-db.mjs
```

It connects with the anon key from `.env.local` (same access as the app) and reports whether every table is visible to the API — no secrets are printed, no data is modified.

## Step 5: Create Your First User

1. Go to **Authentication** → **Users** in your Supabase dashboard
2. Click **"Add user"**
3. Enter your email and password
4. Click **"Create user"**

## Step 6: Create Storage Buckets (Optional)

If you want to upload files later:

1. Go to **Storage** in your Supabase dashboard
2. Create these buckets:
   - `avatars` (for user profile pictures)
   - `documents` (for uploaded files)
   - `contracts` (for contract files)

Set each bucket to **Private** (not public).

## Step 7: Test the Connection

1. Run the development server:
   ```bash
   npm run dev
   ```

2. Open http://localhost:3000
3. You should see the login page
4. Sign in with the user you created in Step 5

## Troubleshooting

### "Invalid API key" error
- Double-check your `.env.local` file
- Make sure there are no extra spaces or quotes around the keys
- Restart the dev server after changing environment variables

### "Row Level Security" error
- Make sure you ran `supabase/migrations/0001_initial_schema.sql`
- Check that RLS policies are enabled in the Supabase dashboard

### "PGRST205 — Could not find the table 'public.profiles' in the schema cache"
- This means PostgREST cannot see the table, which happens when the schema was never applied to **this** project (or was applied to a different project)
- Verify which project `.env.local` points to (`NEXT_PUBLIC_SUPABASE_URL`) matches the project you ran the migration in
- Run the migration in the **SQL Editor** of the correct project — it ends with `NOTIFY pgrst, 'reload schema'` which refreshes the schema cache
- Confirm with `node scripts/diagnose-db.mjs`

### Tables not found
- Go to **Table Editor** in Supabase to verify tables exist
- Check the SQL Editor for any errors when running the migration
