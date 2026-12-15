# Westerville Startup Guild: v1 Design Document

> A directory of small business owner/operators, makers, side hustlers and service providers in and around Westerville, Ohio.
>
> **Audience:** Claude Code (implementation) and Brent (owner/admin).
> **Status:** v1 spec, derived from `DESIGN.md` (the full vision). Items marked **[ASSUMPTION]** are defaults chosen during design and can be changed. §18 lists open decisions, and §17 lists what's deferred past v1. App-specific deploy steps, including the seed data import, are in `DEPLOY.md`.

---

## 1. Overview

Most visitors come to find a local business to support. They search, filter and browse without an account. Signed-in users can suggest new businesses and edits. Business owners claim their listings, manage them and see how people find them (§13). Admins moderate.

v1 aims to launch a trustworthy, searchable directory seeded with the ~115 businesses in `businesses.md`, with a moderation workflow.

The app is a path zone on connor.works during the experiment phase (§18.1). It owns `/startup-guild`. Westerville's pages live under `/startup-guild/westerville`, written in this doc as `{base}`. Keep the base in one config value and build every link from it, so a later move to its own domain is a config change plus redirects.

---

## 2. Decisions

| Topic | Decision |
|---|---|
| Stack | Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS |
| Hosting | Railway: its own service in the shared `connor-works` project, as a path zone on connor.works (§18.1) |
| Database | Its own `westerville_startup_guild` database and login role on the shared Postgres instance. ORM: Prisma |
| Search | Postgres only: full-text search + `pg_trgm` + curated search terms on categories and businesses (§7) |
| Visitor location | Never asked for with the browser prompt. Distances are measured from Uptown Westerville, or from a signed-in user's saved area (§8) |
| Map | No map view in v1. Distances only; detail pages link out to directions |
| Auth | Email and password, with email verification and a password reset flow (§15.1). No OAuth |
| Email to users | Resend, with this app's own API key (`EMAIL.md` Part 2), through an outbox that retries and survives the daily limit (§11.3) |
| Email to admins | The main site's existing `/api/notify` endpoint (`ARCHITECTURE.md` §12) |
| Images | Cloudflare R2: this app's own bucket and custom subdomain (`ARCHITECTURE.md` §6). Cropped in the browser before upload (§15.2) |
| Insights | A first-class feature: anonymous, aggregate counts of views, saves, searches, referrals and visitor areas, for owners and admins (§13) |
| Cookies | The session cookie only, for signed-in users. No tracking cookies, so no consent banner; footer link to the privacy policy |
| Spam protection | Cloudflare Turnstile (a free, usually invisible CAPTCHA alternative that checks a real person is submitting) + per-user and per-IP rate limits on every form that writes data or sends email |
| Cookie prefix | `wsg_` |

---

## 3. Roles

| Role | Can do |
|---|---|
| Visitor (anonymous) | Search, filter, browse, view businesses, report a problem, request removal of a listing (§10.5) |
| User (signed in) | All of the above, plus suggest new businesses, suggest edits, save businesses, set their area for distances and claim a business. Submitting anything requires a verified email |
| Owner | A user with a verified ownership of at least one business. Edits, unpublishes and removes their own listings without approval (§10.3, §10.5). Sees Insights for their business and its categories (§13.3) |
| Admin | Reviews the moderation queue, verifies claims, edits any listing, suspends listings and users, writes admin notes, manages categories, attributes and service areas, sees all Insights |
| Super admin | Everything an admin can do, plus promoting users to admin and demoting admins |

Roles are stored as a single `role` field on the user. "Owner" isn't a role: it's derived from verified ownerships, which admins create when they approve a claim (§10.2). The first super admin is set with a one-off script (`pnpm set-role <user-id> super_admin`).

---

## 4. Pages and routes

### 4.1 Guild network

| Route | Page |
|---|---|
| `/startup-guild` | Network landing page (§5.7): title, short description, a Westerville card and a "Request a guild for my city" card |
| `/startup-guild/request` | Request a guild for another city (§5.7) |
| `/startup-guild/api/health` | Health check |

### 4.2 Public

| Route | Page |
|---|---|
| `{base}` | Home (§5.1) |
| `{base}/search` | Search results with filters. Every search is a URL (§7.4) |
| `{base}/search/advanced` | Advanced search: strict mode and the full filter panel |
| `{base}/category/[slug]` | Category page: a pre-filtered search with a short intro. Good for SEO |
| `{base}/business/[slug]` | Business detail (§5.3) |
| `{base}/about` | About the guild (§5.8) |
| `{base}/about/password-managers` | What password managers are, with links to popular ones (§5.9) |
| `{base}/privacy` | Privacy policy, including what Insights collect and how to delete your account |
| `{base}/request-removal/[slug]` | Removal request form for a listing (no sign-in needed) |
| `{base}/sign-in` | Email and password, with a "Forgot password?" link |
| `{base}/sign-up` | Create an account (§5.6) |
| `{base}/forgot-password` | Request a password reset email (§15.1) |
| `{base}/reset-password` | Set a new password from the emailed link (§15.1) |

### 4.3 Signed in

| Route | Page |
|---|---|
| `{base}/welcome` | First sign-in only: notification preference and optional area for distances (§11.1, §8) |
| `{base}/suggest` | Suggest a new business |
| `{base}/business/[slug]/suggest-edit` | Suggest an edit |
| `{base}/business/[slug]/claim` | Claim this business (§10.2) |
| `{base}/account` | Profile, password, notification preference, area, saved businesses, my businesses, my submissions and their status, notifications |
| `{base}/account/businesses/[slug]` | Owner editor for a business they own (§5.5) |
| `{base}/account/businesses/[slug]/insights` | Owner Insights (§13.3) |

### 4.4 Admin (`{base}/admin`)

| Route | Page |
|---|---|
| `{base}/admin` | Moderation queue (§12.1) |
| `{base}/admin/businesses` | All businesses, filterable by status, claimed and source |
| `{base}/admin/businesses/[slug]` | Admin view: edit, status, owners, relations, admin notes, history |
| `{base}/admin/users` | Users: suspend and unsuspend; super admins also change roles |
| `{base}/admin/taxonomy` | Categories (with search terms), attributes and service areas |
| `{base}/admin/insights` | Site-wide Insights (§13.4) |
| `{base}/admin/guild-requests` | Requests for guilds in other cities (§5.7) |
| `{base}/admin/audit` | Audit log |

`{base}/admin`, `{base}/account`, `{base}/welcome`, `{base}/sign-in`, `{base}/sign-up`, `{base}/forgot-password` and `{base}/reset-password` are excluded from search engines (`noindex` and robots rules).

---

## 5. UI

Mobile-first. Most local discovery happens on phones. Cards and filters must work one-handed on a narrow screen before they're laid out for desktop.

### 5.1 Home page

From top to bottom:

1. **Search bar**, large and prominent, with an "Advanced search" link below it.
2. **Category chips**: 8–12 top-level categories, plus a "All categories" link.
3. **Featured businesses**: 12 cards (6 on mobile, with a "Show 6 more" button) showing the card image (§15.2), business name and category. Listings without a photo show the category icon (most imported listings). The selection rotates daily and fairly (§12.3): no business is featured twice until every published business has been featured once.
4. **Recently viewed**: the visitor's last few business pages, read from their own browser (§14). Hidden when empty.
5. **Preset searches**, as cards. Each one is a link to a search URL (§7.4) and has a muted one-line explanation under its title:
   - **New to the guild**: sorted by date added, newest first.
   - **New businesses**: founded in the last 2 years.
   - **In season now**: businesses open for the season.
   - **Near Uptown** (or **Near you** for a signed-in user with a saved area): sorted by distance (§8).
   - **Most viewed**: sorted by views in the last 30 days (§13.2). View counts themselves are never shown publicly.

"New to the guild" and "New businesses" sound alike, so their explanations matter most.

### 5.2 Search results

- A list of business cards: card image or category icon, name, categories, short description, service areas ("Serves Westerville and Sunbury") and approximate distance when the business has a location.
- Sort: relevance (the default when there's a query), distance, most viewed, newest added, name. Sorting by distance puts businesses without a location last.
- 24 results per page.
- Filters sit beside the results on desktop and in a bottom sheet on mobile. Active filters show as removable chips above the results.
- **Empty state:** suggest loosening the filters or turning off strict mode, and link to "Suggest a business".

### 5.3 Business detail page

- Banner image (the cover photo's banner crop, §15.2), name, logo, photo gallery (up to 8 photos).
- Categories and attribute badges (e.g. "Woman owned", "Black owned", "LGBTQ+ friendly").
- Short description, then the long description.
- Contact: tap-to-call phone numbers, website, social links, shop and booking links.
- Service areas.
- Location, if the business has one:
  - **Storefront:** full address and a "Get directions" link that opens the visitor's maps app. When the details are unconfirmed or older than 12 months (§10.6), the link first opens a short dialog: "This address comes from community posts and hasn't been confirmed by the owner recently. You may want to check with the business before you go." with **Get directions anyway** and **Cancel**.
  - **Home-based, mobile or online:** the city or service areas only. A street address is shown only if the owner turns on `show_address`.
- Hours, if provided. Seasonal months, if seasonal.
- **Freshness line** under the address and hours: "Address and hours confirmed by the owner, March 2027" or "From community posts, not yet confirmed". When the details are unconfirmed or were last confirmed more than 12 months ago, add "Check with the business before visiting". See §10.6.
- Year founded and ownership type, if known.
- Status line: **"Managed by the owner"** for claimed listings. For unclaimed listings: "This listing was created from public community posts. **Is this your business?** Claim it or request removal."
- Related businesses (same owner, sister businesses).
- Actions: Save (signed in), Report a problem, Suggest an edit, Claim this business, Request removal.
- Admins see an extra panel with status controls, owners and admin notes.
- Includes schema.org `LocalBusiness` JSON-LD and Open Graph tags.

### 5.4 Account page

- Display name, email (change with confirmation, §15.1), password (change by entering the current one), notification preference (§11.1), area for distances (§8) and sign-out.
- **Notifications**: the in-app inbox (§11.1). A badge in the site header shows the unread count.
- **Saved**: businesses the user bookmarked. Private; nobody else sees them.
- **My submissions**: every suggestion, edit, claim and report, with its status and the admin's note if it was rejected.
- **My businesses**: links to the owner editor and Insights for each listing.
- **Delete my account** (§14).

### 5.5 Owner editor

A form covering every public field (§6.2), plus:

- **Photos**, with the cropper and previews (§15.2).
- **"Details are still correct"** (§10.6).
- **Unpublish listing**: hides it from the public; the owner can republish at any time.
- **Remove listing**: deletes it from the directory right away (§10.5), after a confirmation dialog. Only an admin can restore it.
- A summary of the last 7 days of views and saves, linking to the full Insights page (§13.3).

Owners can't change the slug or suspend status.

### 5.6 Sign up, sign in and passwords

- **Sign up:** display name, email, password and Turnstile. After sign-up the user is signed in and gets a verification email. They can browse and save businesses right away, but must verify their email before submitting anything (§15.1). Then `{base}/welcome` (§4.3).
- **Sign in:** email and password, a "Forgot password?" link and a link to sign up.
- **Password fields** (sign up, reset and change password) share one component:
  - A live checklist of the rules (§15.1): "At least 10 characters" and "At least one special character (like ! or #)". Each item ticks as it's met.
  - A show/hide toggle instead of a "confirm password" field, which works better with password managers.
  - `autocomplete="new-password"` and `passwordrules="minlength: 10; required: special;"`, so browsers and password managers generate a password that passes.
  - This sentence under the field: "Everyone should use a **password manager** to create a strong, unique password for every website they visit, including this one." The words "password manager" link to `{base}/about/password-managers` (§5.9), opening in a new tab so the form isn't lost.

### 5.7 Guild network landing page (`/startup-guild`)

- Title ("Startup Guild") and a short description: local directories of small businesses, run by and for each community.
- A card for **Westerville**, linking to `{base}`, with a one-line description and the number of listed businesses.
- A card for **Request a guild for my city**, linking to `/startup-guild/request`. The form asks for city, state, an optional note ("Why your city?") and an optional email to hear back, with Turnstile and rate limits. Requests are stored in `guild_requests` (§6.5), listed in the admin area and included in the hourly admin summary (§11.2).

### 5.8 About page (`{base}/about`)

Draft copy, to be expanded by Brent. Bracketed text is a placeholder.

> **About the Westerville Startup Guild**
>
> The Westerville Startup Guild is a free directory of small, local businesses in and around Westerville, Ohio: owner-operators, makers, side hustles and service providers. It's here to make them easy to find and support.
>
> **Where the listings come from.** The first listings came from a community thread where neighbors shared businesses they run or love. Since then, anyone can suggest a business, and every suggestion is reviewed before it's published.
>
> **How listings work.** A listing marked "Managed by the owner" has been claimed and is kept up to date by the business itself. Other listings were created from community posts, so check the details with the business before you visit. If a listing is yours, you can claim it for free, update it, unpublish it or remove it. Anyone can report a problem or suggest an edit.
>
> **What we don't do.** There are no ads and no paid placement. Featured businesses rotate so every business gets a turn. We don't track you, sell your data or use tracking cookies. Insights for business owners are anonymous totals (see the privacy policy). 
>
> User edit: In the future I hope to offer a paid option for businesses to access better Insights, and an option to allow users to turn on tracking -- but users would always be able to see their "tracking profile" so that they know what is being supplied to businesses.
>
> **Who runs it.** User edit: My name is Brent, and my greatest hope for this website is to be part of a movement to disrupt the Monopoly game which is currently running our lives. I hope that by making it easier for users to search small, local businesses we can take a chunk out of the mega corporations' bottom line. I believe that keeping our money in the community as much as possible is the best way to regrow what we're losing to the mega corps siphoning value out of our communities.
>
> **Get in touch.** Email guild@connor.works. To help keep your accounts safe, read [why we recommend a password manager]({base}/about/password-managers).

### 5.9 Password managers page (`{base}/about/password-managers`)

Draft copy:

> **Why you should use a password manager**
>
> A password manager is an app that creates, stores and fills in your passwords for you. You remember one strong password to unlock it, and it remembers the rest.
>
> **Why it matters.** When a website is breached, attackers try the stolen email and password on other sites. If you reuse passwords, one breach can unlock your email, bank and social media. A password manager makes it easy to use a different, strong password everywhere, because you never have to remember or type them.
>
> **Getting started.**
> 1. Pick a password manager from the list below and install it on your phone and in your web browser.
> 2. Choose a strong master password. A passphrase of four or more random words is strong and easy to remember.
> 3. Turn on two-factor authentication for the password manager itself.
> 4. Change your most important passwords first: email, banking, then everything else as you sign in.
>
> **Popular password managers**
> - **[Bitwarden](https://bitwarden.com)**: free, open source and works on every device. A good place to start.
> - **[1Password](https://1password.com)**: paid, polished, with good family plans.
> - **[Proton Pass](https://proton.me/pass)**: free plan available, from the makers of Proton Mail.
>
> We don't earn anything from these links.

External links use `rel="noopener noreferrer"`.

---

## 6. Data model

Every table has `id` (cuid), `created_at` and `updated_at` unless noted. Soft deletes use `deleted_at`.

### 6.1 Users and auth

**users**
- `display_name`
- `email` (required, unique, lowercase), `email_verified_at`
- `role`: `user` | `admin` | `super_admin`
- `status`: `active` | `suspended`, plus `suspended_reason`
- `email_notifications` (boolean, chosen on the welcome page, §11.1)
- `home_latitude`, `home_longitude` (nullable, rounded to 2 decimal places, about 1 km; §8), `home_label` (e.g. "43081" or "Genoa Township")
- `last_sign_in_at`, `deleted_at`

The auth library manages its own tables for password hashes, sessions and email verification and reset tokens (§15.1).

**bookmarks**: `user_id`, `business_id` (unique together). No `updated_at`.

### 6.2 Businesses

**businesses**
- `slug` (unique, from the name; changes keep a redirect, see `business_slug_history`)
- `name` (required)
- `short_description` (required, max 200 characters)
- `long_description` (optional, max 2,000 characters, limited Markdown: paragraphs, bold, italic, bullet and numbered lists, and links. Headings, images, tables and raw HTML aren't allowed: a leading `#` is shown as plain text. Rendered through a sanitizer, with links marked `rel="nofollow ugc noopener"`)
- `keywords` (text array, max 10 entries of 30 characters each: extra search terms specific to this business, e.g. `sourdough, wedding cakes`; §7.1)
- `ownership_type`: `sole_proprietor` | `llc` | `corporation` | `partnership` | `employee_owned` | `cooperative` | `nonprofit` | `franchise` | `unknown`
- `location_type`: `storefront` | `home_based` | `mobile` | `online` | `unknown`
- `owner_display_name` (optional, shown publicly, e.g. "Maya Steiger")
- `year_founded` (integer, optional)
- `seasonal_months` (int array, 1–12; empty means year-round)
- `hours` (jsonb, per weekday open/close ranges, plus a free-text note like "by appointment")
- `details_confirmed_at`, `details_confirmed_by` (§10.6)
- `last_featured_on` (date, nullable; §12.3)
- `status`: `pending` | `published` | `unpublished` | `suspended` | `rejected`
- `suspended_reason`, `suspended_at`, `suspended_by`
- `source`: `community_thread` | `user_suggestion` | `owner` | `admin`, plus `source_note`
- `added_by` (user, nullable for imported listings)
- `published_at` (used for "new to the guild"; `created_at` is when the row was made, which may be before approval)
- `search_vector` (`tsvector` kept up to date by app code, not a Postgres generated column, because it reads other tables; §7.1)
- `deleted_at`, `deleted_by`

"Claimed" isn't stored: a business is claimed when it has a verified ownership. Counts like number of locations are calculated, not stored.

**service_areas**: places a business serves. Admins add, rename and reorder them.
- `slug`, `name`, `sort_order`
- Seeded with Westerville, Sunbury, Galena, New Albany, Delaware, Columbus, Polaris, Worthington and Minerva Park.

**business_service_areas**: `business_id`, `service_area_id` (unique together). A business can serve many areas. Users can propose a new area in a suggestion (§10.4); an admin creates it when approving.

**business_locations** (optional: a business can have none)
- `business_id`, `label` (e.g. "Uptown shop")
- `street`, `city`, `state`, `zip` (each optional; a city or ZIP alone is enough)
- `latitude`, `longitude` (from geocoding)
- `is_primary`
- `show_address` (default `false` for `home_based`, `true` for `storefront`; only the owner or an admin acting on their request can turn it on for a home-based business)

Location is optional (§18.3). A business with no location is listed normally, shows its service areas, sorts last by distance, and is left out of "within X miles" filters.

**business_contacts**
- `business_id`
- `type`: `phone` | `email` | `website` | `facebook` | `instagram` | `tiktok` | `etsy` | `shop` | `booking` | `other`
- `value`, `label` (optional, e.g. "Text only"), `sort_order`

**business_images**
- `business_id`, `storage_key` (the normalized master image, §15.2), `width`, `height`, `alt_text` (required)
- `kind`: `logo` | `cover` | `gallery`. At most one logo and one cover per business
- `crops` (jsonb: a crop rectangle per use, e.g. `{ "card": {x, y, w, h}, "banner": {…}, "og": {…} }`)
- `sort_order`, `uploaded_by`

**business_slug_history**
- `business_id`, `old_slug` (unique). Old URLs redirect to the current slug.

### 6.3 Taxonomy

**categories**
- `slug`, `name`, `parent_id` (two levels: e.g. Food & Drink → Bakery)
- `description` (shown on the category page)
- `search_terms` (text array: e.g. Bakery → `cake, cupcake, donut, bread, baker, pastry, cookies`). Generic synonyms that apply to every business in the category. Specific terms go in `businesses.keywords`.
- `icon`, `sort_order`

**business_categories**: `business_id`, `category_id`, `is_primary`. At least one per business.

**attributes**
- `slug`, `name`, `group` (e.g. `identity`, `welcoming`, `practices`), `description`
- `owner_only` (boolean). When true, only the business's verified owner can set it, or an admin acting on the owner's explicit request (recorded in the audit log). It's never set from imported data or user suggestions.

Seed attributes include the identity attributes woman owned, minority owned, Black owned, veteran owned and LGBTQ+ owned, and the welcoming attribute LGBTQ+ friendly. All of them are `owner_only`: identity is self-identified, and a "friendly" badge is a promise only the business can make.

**business_attributes**: `business_id`, `attribute_id`, `set_by` (user).

### 6.4 Ownership and relations

**ownerships**
- `user_id`, `business_id` (unique together)
- `role`: `owner` | `manager`
- `verification_method`: `admin_manual`
- `verified_at`, `verified_by`
- `revoked_at`

**business_relations**
- `business_a_id`, `business_b_id`
- `type`: `same_owner` | `parent_franchise` | `partner` | `other`
- `note`

### 6.5 Moderation and communication

**submissions**: everything a user asks an admin to approve.
- `type`: `new_business` | `edit` | `claim` | `report` | `removal` | `owner_edit_review`
- `business_id` (null for `new_business` until approved)
- `submitted_by` (user, null for anonymous reports and removal requests)
- `submitter_relationship`: `owner` | `manager` | `customer` | `other` (asked on suggestions, claims and removal requests)
- `proposed_data` (jsonb: the full proposed business for `new_business`, changed fields only for `edit`, including any proposed new service areas)
- `base_data` (jsonb, `edit` only: the current values of the changed fields when the edit was submitted, so the queue can spot stale edits, §12.1)
- `message` (the submitter's note; for claims, how the admin can verify them, §10.2)
- `report_reason` (`report` only): `wrong_address` | `wrong_hours` | `closed` | `wrong_contact` | `other`
- `contact_email` (anonymous reports and removal requests only), `email_confirmed_at` (§10.5)
- `status`: `pending` | `approved` | `rejected` | `withdrawn` | `superseded` | `reviewed` (for `owner_edit_review` and `report`)
- `reviewed_by`, `reviewed_at`, `review_note` (shown to the submitter)

`contact_email` is cleared 90 days after the submission is resolved.

Child records (contacts, locations, service areas, categories, attributes) go into `proposed_data` and `base_data` through one generic list diff: rows added, removed and changed, keyed by row id, with a staleness check per row. Don't write special-case diff code for each kind. Later child records, such as products and services (§17), should fit the same diff without new queue logic.

**notifications**: the in-app inbox (§11.1).
- `user_id`, `kind` (e.g. `submission_approved`), `submission_id`, `business_id`, `message`, `read_at`, `emailed_at`

**email_outbox**: every email the app sends (§11.3).
- `to`, `kind`, `priority` (1 = account security, 2 = confirmations, 3 = notifications), `subject`, `body`
- `attempts`, `next_attempt_at`, `sent_at`, `last_error`
- Sent rows are deleted after 30 days.

**guild_requests**: requests for a guild in another city (§5.7).
- `city`, `state`, `note`, `email` (optional), `status`: `new` | `noted` | `planned` | `declined`

**admin_notes**: internal notes on a business, only visible to admins.
- `business_id`, `author_id`, `parent_id` (for replies), `body`, `deleted_at`

**audit_log**: append-only, no `updated_at`.
- `actor_id` (null for system jobs), `action` (e.g. `business.suspend`, `user.role_change`), `entity_type`, `entity_id`
- `before`, `after` (jsonb), `reason`

Every admin action, owner edit, role change, status change, password reset, email change and import writes an audit row.

### 6.6 Insights counters

These tables hold daily totals only, with no visitor or user identifiers (§13). None has `id`, `created_at` or `updated_at`. Rows older than 13 months are deleted.

| Table | Columns | Unique on |
|---|---|---|
| **search_query_days** | `day`, `query`, `searches`, `zero_result_searches` | `day, query` |
| **business_view_days** | `day`, `business_id`, `views`, `saves` | `day, business_id` |
| **category_view_days** | `day`, `category_id`, `views` | `day, category_id` |
| **business_referral_days** | `day`, `business_id`, `source_type` (`search` \| `category` \| `featured` \| `preset` \| `related` \| `direct` \| `external`), `source_value` (the normalized query, category slug or preset name; empty otherwise), `visits` | `day, business_id, source_type, source_value` |
| **visitor_area_days** | `day`, `business_id` (null for site-wide), `area` (§13.1), `visits` | `day, business_id, area` |

---

## 7. Search

The directory will have hundreds of businesses, not millions. Postgres handles this easily, with no separate search service.

### 7.1 Indexing

- Extensions: `pg_trgm` and `unaccent`. Both are trusted extensions, so a Prisma migration running as the app's role can create them.
- `businesses.search_vector` combines, with weights:
  - **A:** name
  - **B:** category names and their `search_terms`, the business's own `keywords`, short description
  - **C:** long description, service area names, owner display name
- Keep it up to date in the same transaction that writes the business, its categories, its service areas or a category's search terms (an app-level helper, not triggers across tables).
- GIN indexes on `search_vector` and a trigram index on `name`.

Search terms live in both places. Category `search_terms` cover synonyms for the whole category ("donut" finds every bakery). Business `keywords` cover what's specific to one business ("sourdough", "quinceañera"). Keywords are weighted below the name and capped at 10 so keyword stuffing doesn't pay, and owner changes to them trigger an after-the-fact review (§10.3).

**Keep search ready for more result types.** Businesses are the only search results in v1, but products and services will become searchable later (§17). So keep the query-building code (normalizing, building the `tsquery`, category expansion) separate from the code that searches the `businesses` table, and have result cards take a typed result rather than a business row. Adding products should then mean a second search target and card type, not a rewrite.

### 7.2 Fuzzy mode (default)

A business matches if any of these match. Results are ranked by a weighted mix of the three:

1. **Full-text** match against `search_vector`, with English stemming ("bakers" → "baker").
2. **Trigram similarity** on the name, to catch misspellings ("Ordonez Florring").
3. **Category expansion:** each query word is compared, with trigram similarity, to every category's `search_terms`. Businesses in matching categories are included at a lower rank. This is how "donut" finds bakeries and "bakry" still works.

### 7.3 Strict mode (advanced search)

Every query word must appear in the name or descriptions, after stemming. No typo tolerance and no category expansion.

### 7.4 Filters

Every value of every filter has three states: **Any / Only / Exclude**. For example: Ownership type → Employee owned → Exclude shows every business that isn't employee owned.

Filters:
- Category (multiple; each value has its own state)
- Service area (multiple; each value has its own state)
- Ownership type
- Location type (storefront, home-based, mobile, online)
- Attributes
- In season now / seasonal / year-round
- Year founded (range)
- Added to the guild (date range)
- Within X miles (1, 3, 5, 10, 25) of Uptown or the user's saved area (§8). Businesses without a location are left out, and the results say how many were left out
- Has a website
- Claimed by owner

All search state lives in the URL query string, e.g. `?q=cake&cat=bakery&area=sunbury&own=-employee_owned&within=5&sort=popular`. Searches are shareable and bookmarkable, and preset searches are just stored URLs.

Users don't suggest category search terms directly in v1: the no-results list in Insights (§13.4) already shows what people searched for. They can suggest business keywords as part of a suggested edit, and owners edit their own (§10.3).

---

## 8. Visitor location

v1 never asks for precise location, so the browser's location permission prompt never appears.

- **Anonymous visitors:** distances are measured from Uptown Westerville. The UI says so ("Distances from Uptown Westerville"), rounds to the nearest mile and labels distances "about".
- **Signed-in users** can set an area on the welcome page or account page: a ZIP code, a neighborhood from a short list (Uptown, Polaris, Genoa, Sunbury, …) or a home address. The app geocodes it, stores only the point rounded to about 1 km and a short label (the ZIP or neighborhood, or for an address just its city), and **discards the address itself**. Distances and "Near you" then use that point, and the UI says "Distances from your area (43081) · Change".
- **Insights** record a coarse visitor area (city-level, from Cloudflare's IP location headers) as anonymous daily totals only (§13.1). It's never used to personalize anything or stored per visitor.

Because anonymous distances are the same for everyone, search results for anonymous visitors don't depend on request headers. Signed-in distances are rendered dynamically.

---

## 9. Data import

The ~115 seed listings come from `businesses.md`, a copy of a community Facebook thread. The pipeline (parse, clean up, geocode, load) and the privacy rules for imported data are in `DEPLOY.md` §1.

---

## 10. Listing lifecycle and moderation

### 10.1 Statuses

| Status | Visible to the public | Set by |
|---|---|---|
| `pending` | No | A new suggestion awaiting review |
| `published` | Yes | Admin approval, import, or owner republishing |
| `unpublished` | No | Owner or admin; reversible |
| `suspended` | No | Admin only, with a required reason shown to the owner |
| `rejected` | No | Admin, for a new-business suggestion that won't be listed |

A suspended listing's owner can still view and edit it, and sees the reason. They can reply through a "Request review" button, which creates a submission. Deleting (setting `deleted_at`) is used for removals: by a verified owner directly, or by an admin after a verified removal request (§10.5).

### 10.2 Claiming a business

v1 verifies every claim by hand.

1. A signed-in user with a verified email opens **Claim this business** and says whether they're the owner or a manager.
2. The form asks how an admin can confirm it, with a few prompts and a free-text box: "Call the phone number on the listing and ask for me", "Message the business's Facebook or Instagram page", "I can reply from the business email address", or anything else.
3. The claim is a `claim` submission. In the queue the admin also sees, automatically, whether the user's email address or its domain matches the listing's email or website. That's strong evidence, but never approves a claim by itself.
4. The admin checks through the listing's own contact details, then approves or rejects. Approval creates an `ownerships` row with `verification_method = admin_manual`, switches the listing's status line to "Managed by the owner", and notifies the user (§11.1).

A business can have several owners or managers. Admins can also add, verify and revoke ownerships from the business admin view.

### 10.3 Owner edits

Owner edits go live immediately. Changes to the name, categories, keywords, service areas, attributes or website and social links also create an `owner_edit_review` submission, so an admin can review the change after the fact and revert it if it's abuse. Everything is recorded in the audit log.

### 10.4 Suggestions from users

Suggestions for a new business, and suggested edits to an existing business, are `pending` submissions. An admin approves or rejects them, and can edit the proposed data before approving. When an owner exists, suggested edits to their listing are also shown to the owner on their account page and sent to them as a notification.

The service area picker offers the existing areas plus **"Another area…"**, a free-text box. Proposed areas are shown to the admin, who creates the area when approving (or maps it to an existing one).

Suggestion forms ask **"Is this your business?"** (`submitter_relationship`). If the answer is owner or manager:

- The confirmation page says: "Thanks! If you'd like to manage this listing yourself, you can claim it. It's optional; we'll review your suggestion either way." It links to the claim form, or for a new business, says the claim link will arrive when the listing is approved.
- The approval notification for a new business repeats the claim link.
- The admin sees the answer in the queue and can verify the claim at the same time if the submitter also sent a claim.

### 10.5 Removal requests

Anyone can request removal of a listing. A verified owner's removal happens immediately; every other request is queued and reviewed daily.

- **Verified owners** use **Remove listing** in the owner editor (or the removal page, which sends them there). After a confirmation dialog ("This removes your listing from the directory. To hide it temporarily instead, unpublish it."), the listing is soft-deleted right away (`deleted_at`, `deleted_by`). It's recorded in the audit log and included in the next admin summary. Only an admin can restore it.
- **Signed-in users who aren't the owner** fill in a reason and their relationship to the listing. Their account email is already verified, so no confirmation email is needed.
- **Anonymous requesters** also give an email address. The form is protected by Turnstile and rate limits. The app emails a confirmation link, and the request reaches the queue only once it's confirmed. This stops drive-by and bot requests and gives the admin a way to reply. If the email can't be sent within 24 hours (for example because of the daily email limit, §11.3), the request enters the queue anyway, flagged "email not confirmed", so it isn't lost.
- Queued removal requests are first in the queue (§12.1). The admin verifies the requester through the listing's own contact details, the same way as a claim (§10.2). If the request looks credible, the admin can unpublish the listing while checking, since unpublishing is reversible and costs a legitimate listing little. Once verified, the admin deletes the listing. If it can't be verified, the admin restores it and replies to the requester.

The request form tells an owner of an unclaimed listing that the quickest path is to sign up, claim the listing and remove it themselves.

A removal request for a claimed listing from someone who isn't its owner is handled like a report: the admin looks into it and contacts the owner.

### 10.6 Keeping details current

Addresses and hours go out of date, and a wrong address sends someone to the wrong place. v1 limits that in five ways:

- **Show how fresh the details are.** `details_confirmed_at` is set when the owner saves the listing or clicks "Details are still correct", or when an admin checks them. The detail page shows the date, and warns when details are unconfirmed or more than 12 months old (§5.3).
- **Warn before directions.** For unconfirmed or stale details, "Get directions" opens a short dialog first (§5.3).
- **Imported listings start with no hours.** Hours are only shown once an owner or admin has entered them.
- **Ask owners to confirm.** Every 6 months, owners get a notification (§11.1): "Is your listing still correct?" with a one-click "Still correct" link and a link to the editor. A listing whose owner hasn't confirmed in 12 months is flagged in the admin businesses list.
- **Let visitors report problems in one tap.** "Report a problem" on the detail page offers Wrong address, Wrong hours, Permanently closed, Wrong contact info and Other, with an optional note. It doesn't need a sign-in (Turnstile and rate limits instead) and creates a `report` submission. Reports on a claimed listing also notify the owner. Several "Permanently closed" reports raise the listing's place in the queue.

---

## 11. Communication

| Need | v1 approach |
|---|---|
| Signing in | Email and password (§15.1) |
| Forgotten password | A reset link by email (§15.1) |
| Confirming a new account's or new email address | A verification link by email (§15.1) |
| Telling a user their submission was approved or rejected | Notification (§11.1) and the status on their account page |
| Verifying a claim | Manual admin check (§10.2) |
| Confirming an anonymous removal request | A confirmation link emailed to the requester (§10.5) |
| Telling admins there's work in the queue | The main site's `/api/notify` endpoint (§11.2) |
| Replying to someone who asked for a removal or reported a problem | The email they left, used manually by an admin |

### 11.1 Notifications

- A notification is created when a submission the user made is reviewed, when they're made an owner, when their listing is suspended or unsuspended, when someone suggests an edit to or reports a problem with a listing they own, and for the 6-monthly "still correct?" check (§10.6).
- Every notification is written to `notifications` and shows in the in-app inbox, whatever the user's preference. A badge in the header shows the unread count. The account page lists them and marks them read.
- **Email preference:** on first sign-in the welcome page asks "How should we tell you about your listings and suggestions?" with two choices: **Email me** (preselected) or **Only show them on the site**. Users change it on the account page. Emails go out only when `email_notifications` is on, except suspension notices, which are always emailed.
- Every notification email has a "Stop emailing me" link that turns `email_notifications` off in one click, and matching `List-Unsubscribe` headers.
- All notifications go through one `notify(user, kind, data)` function that writes the inbox row and queues the email if the user wants it.

Account security emails (verification, password reset, "your password was changed", "your email was changed") aren't notifications. They're always sent and don't depend on the preference.

### 11.2 Admin alerts

Call the main site's `/api/notify` (`ARCHITECTURE.md` §12) over Railway's private network when a submission or guild request is created. Send at most one email per hour, summarizing the queue ("4 new submissions, 1 removal request, 1 listing removed by its owner"), so a busy day doesn't flood the inbox.

### 11.3 Sending email

- Send through Resend with this app's own API key (`RESEND_API_KEY`), limited to sending on `connor.works` (`EMAIL.md` Part 2).
- From `Westerville Startup Guild <guild@connor.works>` **[ASSUMPTION]**. Add `guild@` as an alias in Purelymail first, so replies don't bounce (`EMAIL.md` Part 1).
- Keep templates plain: a short message, one link, the app's name. No tracking pixels or tracked links.

**The outbox and the daily limit.** Resend's free plan allows 100 emails a day and 3,000 a month **across all connor.works apps**. With password sign-in, routine use sends little mail (verification, resets, notifications), but a busy day could still hit the limit. So every email goes through `email_outbox` (§6.5):

1. The app tries to send right away. On success it records `sent_at`.
2. On failure (a Resend error, a network problem, or the daily limit), the row stays queued with a backoff (`next_attempt_at`). A small retry job runs every 15 minutes **[ASSUMPTION]**: started from `instrumentation.ts` on server start, since the app runs as one instance.
3. Queued mail goes out in priority order: account security first (resets, verification), then confirmations, then notifications.
4. When the daily limit is hit, the app stops trying until it resets. Pages that promise an email say "Email is running slow right now; it may take a few hours to arrive." Notifications still appear in the in-app inbox straight away.
5. Admin pages show a banner while sending is paused. Admin alerts go through the main site's Resend account too, so they may also be delayed. The app logs the pause, so it shows in Railway's logs either way.

If the limit is hit more than occasionally, upgrade Resend (the next tier is $20/month) rather than adding workarounds.

---

## 12. Admin

### 12.1 Moderation queue

Pending submissions are **grouped by business**, so the admin sees everything about one listing together and an older request can't undo a newer one.

- **Group order:** groups containing a removal request come first, then claims, then by the oldest pending item in the group.
- **Inside a group:** items newest first. For edits, a combined view shows each changed field with its current value and every proposed value, with who proposed it and when. The newest proposal for each field is selected by default.
- **Stale edits:** each edit stores the values it was based on (`base_data`). If a field has changed since the edit was submitted, the queue marks it "changed since submitted" so the admin doesn't overwrite newer data by accident.
- **Superseded edits:** when the admin approves values for a business, any other pending edit whose fields have all been decided is marked `superseded`. Its submitter gets a gentle note ("A newer change to this listing covered your suggestion. Thanks!") rather than a rejection.
- **New-business suggestions** have no business yet, so they're grouped by likely duplicate instead: a similar name (trigram), or the same website or phone, matched against existing listings and other pending suggestions. The admin can merge a duplicate into the existing listing as an edit.
- Each item has approve, reject (with a note to the submitter) and "edit then approve" actions.

### 12.2 Other admin tools

- **Business admin view:** all fields, status changes (suspending requires a reason), owners (add, verify, revoke), related businesses, admin notes (threaded), a "details checked" button that sets `details_confirmed_at`, restoring a removed listing, and the business's audit history.
- **Users:** search, suspend and unsuspend (suspended users can't submit anything). Super admins can promote users to admin and demote admins. Admins can't change their own role.
- **Taxonomy:** create, rename and reorder categories and service areas, and edit search terms. Attributes, with the `owner_only` flag.
- **Insights** (§13.4).
- **Guild requests** (§5.7): a list grouped by city, with a count per city.
- **Audit log:** filterable by actor, entity and action.

### 12.3 Featured rotation

There's no manual "featured" flag. Once a day (Ohio time), the app picks 12 published businesses ordered by `last_featured_on` (never featured first, then longest ago), breaking ties at random, and sets their `last_featured_on` to today. Ordering by the oldest date guarantees no business repeats until every other published business has had a turn, and newly published businesses get a turn soon. With ~115 businesses, a full cycle takes about 10 days.

Pick lazily on the first home page request of the day, inside a transaction with an advisory lock so two requests can't both pick. The day's selection is the businesses whose `last_featured_on` is today, so it's stable all day and the home page can cache it until midnight.

---

## 13. Insights

Insights show owners and admins how people find and use the directory. They're a first-class feature: valuable to business owners and a reason to claim a listing. They're built from **anonymous daily totals** (§6.6). Nothing records who a visitor is or follows one person across pages or days, and there's no challenge page or spinner.

### 13.1 What's collected

- **Searches:** each search with a query adds to `search_query_days`.
  - Count only the first page of a search, not pagination or filter changes.
  - Normalize the query first: lowercase, trimmed, whitespace collapsed, cut to 100 characters. Skip queries that look like an email address or phone number.
- **Views:** a business detail page view adds to `business_view_days`; a category page view adds to `category_view_days`. Views are counted with the "real person" beacon (§13.2), so they're views, not unique people.
- **Saves:** adding a bookmark adds to `saves` in `business_view_days`.
- **Referrals:** how a visitor reached a business page. Search and category pages, the featured grid, presets and related-business links note where the visitor is in the tab's `sessionStorage` (e.g. "search: cake" or "category: bakery"). The detail page's beacon sends that context along, and the server adds to `business_referral_days`. Visitors from other websites count as `external` (from the referrer's domain only), and everyone else as `direct`. `sessionStorage` stays in that browser tab, is cleared when the tab closes and is never sent anywhere except as this one value.
- **Visitor area:** each counted view adds to `visitor_area_days`, for the business and site-wide. The area comes from Cloudflare's visitor location headers (`cf-ipcity`, `cf-region`, turned on with the free "Add visitor location headers" Managed Transform) and is bucketed into the service area names, "Elsewhere in Ohio", "Outside Ohio" or "Unknown". The headers are read and bucketed in the same request and never stored. Verify that the headers survive the main site's rewrite before relying on them.

All counts are written after the response is sent (`after()`), so they don't slow pages down.

### 13.2 Telling people from bots

- **Count with a beacon, not the page request.** Pages send a small `navigator.sendBeacon()` request after they've been visible for 5 seconds. Most bots and link previewers never run JavaScript or never stay that long, so they never count. Visitors don't notice anything.
- **Drop obvious bots.** Ignore requests whose user agent is a known bot (`isbot`), and requests without a valid page token (a short-lived signed value embedded in the page, so the endpoint can't simply be called in a loop). Searches from known bots aren't counted either.
- **Rate-limit** the beacon endpoint per IP.
- **Don't count insiders.** Admins and the listing's own owners aren't counted.

Counts are approximate but honest. Label them "about" wherever they're shown.

### 13.3 Owner Insights

On `{base}/account/businesses/[slug]/insights`, for each listing they own, owners see the **last 7 days**:

- **Views and saves** per day, with the total compared with the previous 7 days.
- **How people found you:** visits by source (search, category, featured, related listings, other websites, direct).
- **Searches that led to you:** the top search queries that led to a visit. A query is shown only if it was searched at least 3 times in the period, so one person's unusual search can't be read back.
- **Where visitors are from:** visits by area. Areas with fewer than 5 visits are merged into "Other".
- **Your categories:** for each of the listing's categories, total category page views and the top searches in that category, plus the listing's share of visits from that category ("You got 18% of visits from the Bakery page"). Owners never see another business's individual numbers.

Longer history and more breakdowns are candidates for premium accounts later (§17).

### 13.4 Admin Insights

`{base}/admin/insights` shows the same views site-wide, for the last 30 days by default:

- Top search queries and **queries with no results**. Admins close gaps by adding category search terms or business keywords.
- Most viewed and most saved businesses and categories.
- Referral sources and visitor areas.
- Per-business Insights for any business, without the 3- and 5-visit thresholds.

### 13.5 "Most viewed"

The "Most viewed" preset and sort (§5.1, §5.2) rank by `business_view_days.views` over the last 30 days. Only the order is public, never the numbers. Because popular listings get more views from being shown first, featured rotation (§12.3) stays the fair way onto the home page.

---

## 14. Privacy and trust

- **What's stored:** for signed-in users, their email, display name, password hash, notification preference, rounded area point (if they set one), saved businesses and submissions. For anonymous visitors, **nothing that identifies them**: no visitor IDs, no view history, no stored IP addresses or locations. Insights are anonymous daily totals (§13).
- **In the visitor's browser:** "Recently viewed" in `localStorage` (the last 20 businesses with name, slug and image, with a "Clear" link) and the current tab's referral context in `sessionStorage` (§13.1). The first never leaves the device. The second is sent only as part of an anonymous count. Neither is a cookie or identifies anyone, so v1 has no consent banner. The privacy policy explains both.
- **Cookies:** only the session cookie, for signed-in users.
- **Analytics**: Cloudflare Web Analytics, which is cookieless and doesn't track individuals, plus Insights (§13).
- **Account deletion:** users can delete their account from the account page. It removes their personal data (email, display name, password hash, area, bookmarks, notifications), keeps their approved contributions without their name, and revokes their ownerships. Anonymous Insights totals are unaffected because they never contained the user.
- **Identity and welcoming attributes** are set by owners only (§6.3).
- **Home addresses** are never public unless the owner chooses to show them (§6.2).

---

## 15. Tech details

### 15.1 Auth

- **Better Auth** **[ASSUMPTION]** with email and password, the Prisma adapter and database sessions (30 days, renewed while in use). It hashes passwords with scrypt and stores verification and reset tokens in its own tables.
- **Password rules**, enforced on the server for sign-up, reset and change, and mirrored in the form's live checklist (§5.6):
  - At least 10 characters (and at most 128).
  - At least one special character: anything that isn't a letter or a number, including a space.
  - **[ASSUMPTION]** Also reject passwords found in known data breaches, using Better Auth's Have I Been Pwned check. It sends only the first 5 characters of the password's hash, never the password.
- **Email verification:** sign-up sends a verification link that expires after 24 hours, with a "Resend link" button on the account page. Unverified users can sign in, browse and save, but can't submit suggestions, edits, claims or removal requests until they verify.
- **Sign-in:** a wrong email or password gets one generic message ("Email or password is incorrect"), so the form doesn't reveal which emails have accounts. After 5 failed attempts for one account in 15 minutes, that account's sign-in pauses for 15 minutes, with a message saying so and a link to reset the password.
- **Password reset:**
  1. `{base}/forgot-password` asks for an email, with Turnstile. It always answers "If there's an account for that email, we've sent a link to reset your password", whether or not the account exists.
  2. The email links to `{base}/reset-password?token=…`. The token is single-use and expires after 1 hour.
  3. The reset page shows the password field (§5.6). On success, all of the user's other sessions are signed out, the user is signed in, and a "Your password was changed" email is sent. If they didn't do it, that email tells them to reset their password again and reply to it.
  4. Resetting a password doesn't unsuspend a suspended user.
- **Changing a password** from the account page needs the current password, signs out other sessions and sends the same "Your password was changed" email.
- **Changing an email address** sends a verification link to the new address; the change applies once it's clicked. The old address gets a notice.
- A first sign-in goes to `{base}/welcome` (§4.3).
- Session cookie name starts with `wsg_`, scoped to `Path=/startup-guild` so one account works across future guild cities.
- Suspended users are signed out and can't sign back in.

### 15.2 Images

Owners and admins upload images. Users suggesting a business don't, in v1.

- **Kinds:** one **logo** (square), one **cover** photo and up to 8 **gallery** photos. The cover provides the card image and the detail page banner.
- **Crop before saving.** After picking a file, the browser shows a cropper (e.g. `react-easy-crop` **[ASSUMPTION]**) with a frame for each use, and **live previews** of how the image will look:
  - Logo: square, previewed in a card and on the detail page.
  - Cover, card crop: 4:3, previewed in a search result card and a featured card.
  - Cover, banner crop: 3:1, previewed as the detail page banner at phone and desktop widths.
  - Cover, Open Graph crop: 1.91:1, previewed as a link preview.
  - Gallery: free crop, previewed as a thumbnail.

  Alt text is required before saving.
- **On the server:** the app receives the original and the crop rectangles, strips EXIF data (which can include GPS coordinates), saves a normalized master (WebP, longest edge 2,400 px) and generates each variant with `sharp`: logo 512 px, card 800×600, banner 1,800×600, Open Graph 1,200×630, gallery 1,600 px with 400 px thumbnails. Crops are stored in `business_images.crops`, so an image can be re-cropped later from the master without uploading it again.
- **Formats:** JPEG, PNG and WebP up to 10 MB. Not HEIC: `sharp`'s prebuilt binaries can't decode it, and iPhones convert HEIC photos to JPEG when they're picked in a browser upload anyway.
- Store in this app's own R2 bucket, served from its own custom subdomain. Pre-sizing matters because child apps run with `images.unoptimized: true`.

### 15.3 Caching

- Business pages, category pages and the home page are cached (`'use cache'`) and tagged. Tags are invalidated when a business, category or service area changes (`updateTag` in Server Actions, so the editor sees their change immediately). The featured section is cached until midnight (§12.3).
- Search results render dynamically.

### 15.4 Rate limits

Per user and per IP, stored in Postgres (no Redis needed at this scale):

| Action | Limit |
|---|---|
| Sign-in attempts | 5 failed per account per 15 minutes (§15.1), 30 per IP per hour |
| Sign-ups | 5 per IP per hour |
| Password reset and verification emails | 3 per email per hour, 10 per IP per hour |
| Suggestions and edits | 10 per user per day |
| Claims | 5 per user per day |
| Reports | 10 per IP per day |
| Removal requests | 3 per IP per hour |
| Guild requests | 3 per IP per day |
| Insights beacon | 120 per IP per hour |

When someone hits a limit, the form says so plainly, with when they can try again: "You've sent 10 suggestions today. Thank you! You can send more tomorrow." Never fail silently or show a generic error. Server actions and API routes return HTTP 429 with the same message. The beacon fails silently, since visitors never see it.

### 15.5 SEO

- Business and category pages are server-rendered with unique titles and descriptions, JSON-LD and Open Graph images (the cover's Open Graph crop, or the logo).
- **Sitemap:** `{base}/sitemap.xml` is generated by a `sitemap.ts` file in the `{base}` route folder, which Next.js supports in any route segment. It reads every published business and category from the database, with `lastModified` from `updated_at`. The result is cached and tagged `sitemap`, and that tag is invalidated whenever a business is published, unpublished, removed or renamed, or a category changes. So the sitemap updates itself; there's nothing to run by hand. Search engines find it through `robots.txt` and re-read it on their own schedule (Google no longer accepts sitemap "pings").
- The main site owns `/robots.txt` and `/sitemap.xml`. It needs two small changes, which the `new-child-app` skill makes: a `childAppDisallow` block for the `noindex` paths in §4.4, and a `Sitemap:` line in `robots.txt` pointing at the app's sitemap.
- Also add a project card for the guild on the connor.works home page (`app/projects.ts`), linking to `/startup-guild`.

### 15.6 Testing

- Unit tests for search ranking (a fixture set of businesses and queries with expected top results, including misspellings, category expansion and business keywords), the filter URL format, password rules, featured rotation fairness, query normalization, area bucketing, the Markdown sanitizer and the import parser.
- Integration tests for sign-up, verification, sign-in lockout, password reset, submission approval, queue grouping and superseding, claiming, owner removal, removal confirmation, the email outbox under a simulated daily limit, owner edits, Insights thresholds, rate-limit messages and permission checks per role.

---

## 16. Seeded taxonomy

Start with categories drawn from the seed data, e.g.:

- **Home Services:** fencing, flooring, handyman and installation, landscaping and plants, cleaning
- **Food & Drink:** bakery, catering, specialty foods
- **Health & Beauty:** aesthetics, salon, fitness, wellness
- **Arts & Education:** performing arts, dance, music lessons, tutoring
- **Travel & Events:** travel agent, event planning, photography
- **Makers & Retail:** crafts, clothing, gifts
- **Professional Services:** consulting, marketing, finance, real estate

Finalize the list during import (`DEPLOY.md` §1.1, step 2), when every business has been looked at. Service areas are seeded as listed in §6.2.

---

## 17. Deferred past v1

| Feature | Why it waits |
|---|---|
| Premium accounts | Ideas so far: owners get limited Insights for free and more with a premium account (longer history, more breakdowns); visitors get premium features for a low annual fee, or by opting in to tracking. Opting in to tracking would need real, revocable consent and privacy policy changes, so design it separately |
| Public endorsements ("likes") | Needs enough users to mean something, and a design that resists gaming |
| Map view | Needs a map library and tiles. The list with distances covers the basic need |
| Two-factor authentication | Better Auth supports it; add it once owners manage listings that matter to them |
| Products and services search | Lets a search for "sourdough bagels" return the locally available products, not only the businesses. A large feature that needs its own design. v1 prepares for it (§6.5, §7.1), and business `keywords` cover the basic need until then. Expected shape: an `offerings` table (name, description, optional price, images, seasonal or availability info) with its own `search_vector`. Offering names also feed into their business's vector. Distance, service areas, attributes and other filters come from the parent business. Open questions: whether `keywords` stay as business tags or move into offerings; showing product and business results as separate sections, since a product match and a business that only matches through category expansion don't rank well against each other; falling back to business results while few listings are claimed; freshness rules for prices and availability (like §10.6); and after-the-fact review of owner changes (§10.3) that doesn't create one queue item per product |
| Semantic search (embeddings) | Matches by meaning instead of words, so "something for my kid's birthday" could find party entertainers. Only worth it if curated search terms prove insufficient |
| Public reviews or comments | Needs its own moderation design |
| User-uploaded photos on suggestions | Moderation load |

---

## 18. Open decisions

### 18.1 Path and future domain (decided)

The app runs as a **path zone** during the experiment phase. If it catches on, it moves to its own domain, and the main site redirects the old URLs.

- The zone registry only supports single-segment prefixes, so the app claims **`/startup-guild`**. Westerville's pages live under `/startup-guild/westerville`, and `/startup-guild` is the network landing page (§5.7).
- Asset prefix `/wsg-static`, cookie prefix `wsg_`, health check at `/startup-guild/api/health`.
- If the name changes (§18.4), the prefix changes with it. Settle the name before running `new-child-app`.
- Moving domains later: change the base config value (§1), add 301 redirects on the main site from `/startup-guild/*` to the new domain, give the app its own `robots.txt` and sitemap, and remove its registry entry. Sessions don't carry over to a new domain, so users sign in again once.

### 18.2 Where distances are measured from (decided)

From Uptown Westerville, or from a signed-in user's saved area (§8). No IP-based location for distances.

### 18.3 Service area (decided)

Location is optional. Every real business in the community thread is listed, on the assumption that a business that made the list is nearby or serves the area. Businesses without a location are still searchable and browsable; they just can't appear in distance filters (§6.2, §7.4). Service areas (§6.2) describe where a business works.

### 18.4 Name and scope

"Startup Guild" suggests membership and new businesses, but the directory includes established businesses and doesn't have members. Options:

| Name | Path | Notes |
|---|---|---|
| Westerville Startup Guild | `/startup-guild/westerville` | Keep it, and make "join the guild" mean claiming your listing |
| Westerville Small Business Guild | `/small-business-guild/westerville` | Keeps "guild" and the claim-to-join idea; drops "startup" |
| Hometown Guild: Westerville | `/hometown-guild/westerville` | Works for other towns later; "guild" still means owners who've claimed |
| Westerville Local | `/local/westerville` | Plain and descriptive; no membership implied |
| Made in Westerville | `/made-in/westerville` | Warm, but undersells service businesses |
