# Lightweight WhatsApp Shop Template

Plain HTML, CSS and JavaScript. No build step, no npm. You only need a web browser.

| File | What it does |
|---|---|
| `config.js` | Shop name, colours, WhatsApp number, keys, sample products |
| `index.html` | The shop customers see |
| `app.js` | Shop logic (also used by the dashboard) |
| `admin.html` | Owner dashboard at `/admin.html` |
| `README.md` | This guide |

Keep all files together in the same folder.

## 1. Create the Supabase project

1. Sign up at <https://supabase.com> and click **New project**.
2. Choose a name, a strong database password and the region closest to your customers.
3. Wait until the project is ready.

## 2. Create the database

Open **SQL Editor**, paste **all** of the SQL below and click **Run**. It is safe to run again.

```sql
-- ============ TABLES ============
create table if not exists public.products (
  id             uuid primary key default gen_random_uuid(),
  item_code      text not null unique default ('SKU-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  name           text not null,
  category       text default '',
  offer_label    text default '',
  price          numeric(12,2) not null check (price >= 0),
  original_price numeric(12,2) check (original_price >= 0),
  description    text default '',
  image_url      text default '',
  in_stock       boolean not null default true,
  created_at     timestamptz not null default now()
);

create table if not exists public.store_settings (
  id            int primary key default 1 check (id = 1),
  banner_text   text default '',
  banner_active boolean not null default false
);

insert into public.store_settings (id, banner_text, banner_active)
values (1, 'Christmas Sale: Up to 30% Off!', false)
on conflict (id) do nothing;

-- ============ API ACCESS (required on new Supabase projects) ============
grant usage on schema public to anon, authenticated;
grant select on public.products, public.store_settings to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant insert, update on public.store_settings to authenticated;
grant all on public.products, public.store_settings to service_role;

-- ============ WHO IS THE SHOP OWNER? ============
-- Only a signed-in user marked as "owner" (step 3) can change anything.
create or replace function public.is_shop_owner()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'owner', false);
$$;

grant execute on function public.is_shop_owner() to anon, authenticated;

-- ============ ROW LEVEL SECURITY ============
alter table public.products       enable row level security;
alter table public.store_settings enable row level security;

drop policy if exists "Anyone can view products" on public.products;
create policy "Anyone can view products" on public.products
  for select to anon, authenticated using (true);

drop policy if exists "Owner can add products" on public.products;
create policy "Owner can add products" on public.products
  for insert to authenticated with check (public.is_shop_owner());

drop policy if exists "Owner can edit products" on public.products;
create policy "Owner can edit products" on public.products
  for update to authenticated using (public.is_shop_owner()) with check (public.is_shop_owner());

drop policy if exists "Owner can delete products" on public.products;
create policy "Owner can delete products" on public.products
  for delete to authenticated using (public.is_shop_owner());

drop policy if exists "Anyone can view settings" on public.store_settings;
create policy "Anyone can view settings" on public.store_settings
  for select to anon, authenticated using (true);

drop policy if exists "Owner can add settings" on public.store_settings;
create policy "Owner can add settings" on public.store_settings
  for insert to authenticated with check (public.is_shop_owner());

drop policy if exists "Owner can edit settings" on public.store_settings;
create policy "Owner can edit settings" on public.store_settings
  for update to authenticated using (public.is_shop_owner()) with check (public.is_shop_owner());

-- ============ IMAGE STORAGE ============
-- A "public" bucket lets anyone VIEW an image by its link.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Owner can list product images" on storage.objects;
create policy "Owner can list product images" on storage.objects
  for select to authenticated using (bucket_id = 'product-images' and public.is_shop_owner());

drop policy if exists "Owner can upload product images" on storage.objects;
create policy "Owner can upload product images" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images' and public.is_shop_owner());

drop policy if exists "Owner can update product images" on storage.objects;
create policy "Owner can update product images" on storage.objects
  for update to authenticated using (bucket_id = 'product-images' and public.is_shop_owner());

drop policy if exists "Owner can delete product images" on storage.objects;
create policy "Owner can delete product images" on storage.objects
  for delete to authenticated using (bucket_id = 'product-images' and public.is_shop_owner());
```

## 3. Create the shop owner login

1. Go to **Authentication → Users → Add user → Create new user**.
2. Enter the owner's email and a strong password, tick **Auto Confirm User**, and create it.
3. Go to **SQL Editor** and run this, with the owner's email:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"owner"}'::jsonb
where email = 'owner@example.com';
```

It should report **1 row** affected. If it says 0 rows, the email does not match.

4. Go to **Authentication → Sign In / Providers**, turn **off** "Allow new users to sign up", and save.

## 4. Connect the shop

In Supabase, copy:

- **Project URL** (the **Connect** button at the top), like `https://abcdxyz.supabase.co`
- **Publishable key** (**Project Settings → API Keys**), starting with `sb_publishable_`. The older `anon` key also works for now, but Supabase is retiring it.

Paste them into `config.js`:

```js
supabaseUrl: 'https://abcdxyz.supabase.co',
supabaseAnonKey: 'sb_publishable_xxxxxxxxxxxx',
```

The publishable key is meant to be public. **Never** use a `secret` or `service_role` key.

Also in `config.js`, set your shop name, **WhatsApp number**, address and links.
In `index.html`, edit the Open Graph tags at the very top. For link previews, upload a picture named `og-image.jpg` (about 1200×630) with your files and put your real site address in `og:image` and `og:url`.

## 5. Put it online with GitHub + Netlify

**GitHub (stores the files)**

1. Sign up at <https://github.com> and click **New repository**. Name it, e.g. `my-shop`, and create it.
2. Click **uploading an existing file** (or **Add file → Upload files**).
3. Drag in all the files (the files themselves, not the folder) and click **Commit changes**.

**Netlify (publishes the site)**

1. Sign up at <https://netlify.com> using your GitHub account.
2. Click **Add new project → Import an existing project → GitHub** and pick `my-shop`.
3. Leave **Build command** empty and **Publish directory** empty (or `.`).
4. Click **Deploy**. You get an address like `https://something.netlify.app`. You can rename it in the project settings.

Your shop is at that address and your dashboard is at `/admin.html`.

**To change something later:** open the file on GitHub, click the pencil icon, edit, and **Commit changes**. Netlify updates the site automatically.

**GitHub Pages (demos only):** in the repository, **Settings → Pages → Deploy from a branch → main / (root) → Save**.

## 6. Test before sharing

- [ ] The shop shows your products, not the sample ones
- [ ] You can sign in at `/admin.html` and add a product with a photo
- [ ] "Order on WhatsApp" opens a chat with **your** number
- [ ] The banner appears after you tick **Active** and save (refresh the shop)

## Good to know

- **Sample products** appear when Supabase is not set up or cannot be reached. Once live, set `fallbackProducts: []` in `config.js`.
- **Free plans have limits.** A free Supabase project can be paused after about a week without activity. Open its dashboard to restore it.
- **Orders are not saved anywhere.** They arrive only as WhatsApp messages. Always check the price in the message against your own list, because a customer can edit a message before sending.
- **The cart** is stored in the customer's own browser.
- **Offers** pill shows the Offers category plus any discounted item. **Best Sales** also shows items whose badge contains "Best".
- **New shop?** Copy the files, create a new Supabase project, repeat steps 2 to 5.

## Troubleshooting

| Problem | Fix |
|---|---|
| Still shows sample products | Check the URL and key in `config.js`, and that the SQL ran |
| "permission denied for table" | Run the SQL in step 2 again (the `grant` lines) |
| "Not allowed" in the dashboard | Run the owner SQL in step 3, then sign out and in |
| Login fails | Check the user is confirmed, and reset the password in Supabase |
