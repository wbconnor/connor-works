# Westerville Startup Guild: v1 Design Document

> A directory of small business owner/operators, makers, side hustlers and service providers in and around Westerville, Ohio.
>
> **Audience:** Claude Code (implementation) and Brent (owner/admin).
> **Status:** v1 spec, derived from `DESIGN.md` (the full vision). Items marked **[ASSUMPTION]** are defaults chosen during design and can be changed. §17 lists open decisions, and §16 lists what's deferred past v1.

---

## 1. Overview

Most visitors come to find a local business to support. They search, filter and browse without an account. Signed-in users can suggest new businesses and edits. Business owners claim their listings and manage them. Admins moderate.

v1 aims to launch a trustworthy, searchable directory seeded with the ~115 businesses in `businesses.md`, with a moderation workflow.

Paths in this doc are written relative to the app's base, shown as `{base}`. During the experiment phase the app is a path zone and `{base}` is `/startup-guild/westerville` (§17.1). Keep the base in one config value and build every link from it, so a later move to its own domain is a config change plus redirects.

---

## 2. Decisions

| Topic | Decision |
|---|---|
| Stack | Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS |
| Hosting | Railway: its own service in the shared `connor-works` project, as a path zone on connor.works (§17.1) |
| Database | Its own `westerville_startup_guild` database and login role on the shared Postgres instance. ORM: Prisma |
| Search | Postgres only: full-text search + `pg_trgm` + curated search terms on categories and businesses (§7) |
| Visitor location | Never asked for with the browser prompt. Where distances are measured from is open (§17.2) |
| Map | No map view in v1. Distances only; detail pages link out to directions |
| Auth | Passwordless email sign-in: the user enters their email and types a 6-digit code we send them (§14.1). No OAuth, no passwords |
| Email to users | Resend, with this app's own API key (`EMAIL.md` Part 2). Sign-in codes always; notifications by email or in-app only, the user's choice (§11) |
| Email to admins | The main site's existing `/api/notify` endpoint (`ARCHITECTURE.md` §12) |
| Images | Cloudflare R2: this app's own bucket and custom subdomain (`ARCHITECTURE.md` §6) |
| Cookies | Session cookie (signed-in users only) and one optional "near" preference, both scoped to `Path={base}`. No tracking, so no consent banner; footer link to the privacy policy |
| Spam protection | Cloudflare Turnstile (a free, usually invisible CAPTCHA alternative that checks a real person is submitting) + per-user and per-IP rate limits on every form that writes data or sends email |
| Cookie prefix | `wsg_` |

---

## 3. Roles

| Role | Can do |
|---|---|
| Visitor (anonymous) | Search, filter, browse, view businesses, report a problem, request removal of a listing (§10.5) |
| User (signed in) | All of the above, plus suggest new businesses, suggest edits, save businesses and claim a business |
| Owner | A user with a verified ownership of at least one business. Edits and unpublishes their own listings without approval (§10.3) |
| Admin | Reviews the moderation queue, verifies claims, edits any listing, suspends listings and users, writes admin notes, manages categories and attributes |
| Super admin | Everything an admin can do, plus promoting users to admin and demoting admins |

Roles are stored as a single `role` field on the user. "Owner" isn't a role: it's derived from verified ownerships, which admins create when they approve a claim (§10.2). The first super admin is set with a one-off script (`pnpm set-role <user-id> super_admin`).

---

## 4. Pages and routes

### 4.1 Public

| Route | Page |
|---|---|
| `{base}` | Home (§5.1) |
| `{base}/search` | Search results with filters. Every search is a URL (§7.4) |
| `{base}/search/advanced` | Advanced search: strict mode and the full filter panel |
| `{base}/category/[slug]` | Category page: a pre-filtered search with a short intro. Good for SEO |
| `{base}/business/[slug]` | Business detail (§5.3) |
| `{base}/about` | What the guild is and how listings work |
| `{base}/privacy` | Privacy policy, including how to delete your account |
| `{base}/request-removal/[slug]` | Removal request form for a listing (no sign-in needed) |
| `{base}/sign-in` | Enter email, then enter the 6-digit code |

### 4.2 Signed in

| Route | Page |
|---|---|
| `{base}/welcome` | First sign-in only: display name and notification preference (§11.1) |
| `{base}/suggest` | Suggest a new business |
| `{base}/business/[slug]/suggest-edit` | Suggest an edit |
| `{base}/business/[slug]/claim` | Claim this business (§10.2) |
| `{base}/account` | Profile, notification preference, saved businesses, my businesses, my submissions and their status, notifications |
| `{base}/account/businesses/[slug]` | Owner editor for a business they own |

### 4.3 Admin (`{base}/admin`)

| Route | Page |
|---|---|
| `{base}/admin` | Moderation queue (§12.1) |
| `{base}/admin/businesses` | All businesses, filterable by status, claimed and source |
| `{base}/admin/businesses/[slug]` | Admin view: edit, status, owners, relations, admin notes, history |
| `{base}/admin/users` | Users: suspend and unsuspend; super admins also change roles |
| `{base}/admin/taxonomy` | Categories (with search terms) and attributes |
| `{base}/admin/search` | Search insights: top queries and queries with no results (§7.5) |
| `{base}/admin/audit` | Audit log |

`{base}/admin`, `{base}/account` and `{base}/welcome` are excluded from search engines (`noindex` and robots rules).

---

## 5. UI

Mobile-first. Most local discovery happens on phones. Cards and filters must work one-handed on a narrow screen before they're laid out for desktop.

### 5.1 Home page

From top to bottom:

1. **Search bar**, large and prominent, with an "Advanced search" link below it.
2. **Category chips**: 8–12 top-level categories, plus a "All categories" link.
3. **Featured businesses**: 12 cards (6 on mobile, with a "Show 6 more" button) showing an image, business name and category. The image is the logo or first photo, or the category icon if there's neither (most imported listings). The selection rotates daily and fairly (§12.3): no business is featured twice until every published business has been featured once.
4. **Recently viewed**: the visitor's last few business pages, read from their own browser (§13). Hidden when empty.
5. **Preset searches**, as cards. Each one is a link to a search URL (§7.4):
   - **New to the guild**: sorted by date added, newest first.
   - **New businesses**: founded in the last 2 years.
   - **In season now**: businesses open for the season.
   - **Near you**: sorted by distance (§8).

"New to the guild" and "New businesses" sound alike, so each card includes a one-line explanation.

### 5.2 Search results

- A list of business cards: logo or category icon, name, categories, short description, area ("Uptown Westerville", "Serves Westerville and Sunbury") and approximate distance when the business has a location.
- Sort: relevance (the default when there's a query), distance, newest added, name. Sorting by distance puts businesses without a location last.
- 24 results per page.
- Filters sit beside the results on desktop and in a bottom sheet on mobile. Active filters show as removable chips above the results.
- **Empty state:** suggest loosening the filters or turning off strict mode, and link to "Suggest a business".

### 5.3 Business detail page

- Name, logo, photo gallery (up to 8 photos).
- Categories and attribute badges (e.g. "Woman owned").
- Short description, then the long description.
- Contact: tap-to-call phone numbers, website, social links, shop and booking links.
- Location, if the business has one:
  - **Storefront:** full address and a "Get directions" link that opens the visitor's maps app.
  - **Home-based, mobile or online:** the area or service area only. Never a home address.
- Hours, if provided. Seasonal months, if seasonal.
- **Freshness line** under the address and hours: "Address and hours confirmed by the owner, March 2027" or "From community posts, not yet confirmed". When the details are unconfirmed or were last confirmed more than 12 months ago, add "Check with the business before visiting". See §10.6.
- Year founded and ownership type, if known.
- Status line: **"Managed by the owner"** for claimed listings. For unclaimed listings: "This listing was created from public community posts. **Is this your business?** Claim it or request removal."
- Related businesses (same owner, sister businesses).
- Actions: Save (signed in), Report a problem, Suggest an edit, Claim this business, Request removal.
- Admins see an extra panel with status controls, owners and admin notes.
- Includes schema.org `LocalBusiness` JSON-LD and Open Graph tags.

### 5.4 Account page

- Display name, email, notification preference (§11.1) and sign-out.
- **Notifications**: the in-app inbox (§11.1). A badge in the site header shows the unread count.
- **Saved**: businesses the user bookmarked. Private; nobody else sees them.
- **My submissions**: every suggestion, edit, claim and report, with its status and the admin's note if it was rejected.
- **My businesses**: links to the owner editor, with each listing's view counts (§13.1).
- **Delete my account** (§13).

### 5.5 Owner editor

A form covering every public field (§6.2), plus photos, a **"Details are still correct"** button (§10.6) and an **Unpublish listing** button (reversible; it doesn't delete the listing). Owners can't change the slug or suspend status. Shows the listing's daily views for the last 30 days (§13.1).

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
- `last_sign_in_at`, `deleted_at`

The auth library also manages its own tables for sessions and one-time sign-in codes.

**bookmarks**: `user_id`, `business_id` (unique together). No `updated_at`.

### 6.2 Businesses

**businesses**
- `slug` (unique, from the name; changes keep a redirect, see `business_slug_history`)
- `name` (required)
- `short_description` (required, max 200 characters)
- `long_description` (optional, Markdown, max ~3,000 characters)
- `keywords` (text array, max 10 entries of 30 characters each: extra search terms specific to this business, e.g. `sourdough, wedding cakes`; §7.1)
- `ownership_type`: `sole_proprietor` | `llc` | `corporation` | `partnership` | `employee_owned` | `cooperative` | `nonprofit` | `franchise` | `unknown`
- `location_type`: `storefront` | `home_based` | `mobile` | `online` | `unknown`
- `service_area` (free text, e.g. "Westerville, Sunbury and Galena")
- `owner_display_name` (optional, shown publicly, e.g. "Maya Steiger")
- `date_founded` (date) and `date_founded_precision`: `year` | `month` | `day` (most owners only know the year)
- `seasonal_months` (int array, 1–12; empty means year-round)
- `hours` (jsonb, per weekday open/close ranges, plus a free-text note like "by appointment")
- `details_confirmed_at`, `details_confirmed_by` (§10.6)
- `last_featured_on` (date, nullable; §12.3)
- `status`: `pending` | `published` | `unpublished` | `suspended` | `rejected`
- `suspended_reason`, `suspended_at`, `suspended_by`
- `source`: `community_thread` | `user_suggestion` | `owner` | `admin`, plus `source_note`
- `added_by` (user, nullable for imported listings)
- `published_at` (used for "new to the guild"; `created_at` is when the row was made, which may be before approval)
- `search_vector` (generated `tsvector`, §7.1)
- `deleted_at`

"Claimed" isn't stored: a business is claimed when it has a verified ownership. Counts like number of locations are calculated, not stored.

**business_locations** (optional: a business can have none)
- `business_id`, `label` (e.g. "Uptown shop")
- `street`, `city`, `state`, `zip` (each optional; a city or ZIP alone is enough)
- `latitude`, `longitude` (from geocoding, §9)
- `is_primary`
- `show_address` (default `false` for `home_based`, `true` for `storefront`)

Location is optional (§17.3). A business with no location is listed normally, shows its service area if it has one, sorts last by distance, and is left out of "within X miles" filters. Home-based businesses store the exact point only if the owner provides an address, and the public page only shows the city.

**business_contacts**
- `business_id`
- `type`: `phone` | `email` | `website` | `facebook` | `instagram` | `tiktok` | `etsy` | `shop` | `booking` | `other`
- `value`, `label` (optional, e.g. "Text only"), `sort_order`

**business_images**
- `business_id`, `storage_key`, `width`, `height`, `alt_text`, `is_logo`, `sort_order`, `uploaded_by`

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
- `slug`, `name`, `group` (e.g. `identity`, `practices`), `description`
- `self_identified_only` (boolean). When true, only the business's verified owner can set it. Used for identity attributes such as woman owned, minority owned, Black owned, veteran owned and LGBTQ+ owned.

**business_attributes**: `business_id`, `attribute_id`, `set_by` (user).

Identity attributes are never set from imported data or user suggestions, only by the owner (or an admin acting on the owner's explicit request, which is recorded in the audit log).

### 6.4 Ownership and relations

**ownerships**
- `user_id`, `business_id` (unique together)
- `role`: `owner` | `manager`
- `verification_method`: `admin_manual` (the only method in v1; the enum leaves room for automatic methods later, §16)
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
- `proposed_data` (jsonb: the full proposed business for `new_business`, changed fields only for `edit`)
- `base_data` (jsonb, `edit` only: the current values of the changed fields when the edit was submitted, so the queue can spot stale edits, §12.1)
- `message` (the submitter's note; for claims, how the admin can verify them, §10.2)
- `report_reason` (`report` only): `wrong_address` | `wrong_hours` | `closed` | `wrong_contact` | `other`
- `contact_email` (anonymous reports and removal requests only), `email_confirmed_at` (removal requests stay out of the queue until the requester confirms, §10.5)
- `status`: `pending` | `approved` | `rejected` | `withdrawn` | `superseded` | `reviewed` (for `owner_edit_review` and `report`)
- `reviewed_by`, `reviewed_at`, `review_note` (shown to the submitter)

`contact_email` is cleared 90 days after the submission is resolved.

**notifications**: the in-app inbox (§11.1).
- `user_id`, `kind` (e.g. `submission_approved`), `submission_id`, `business_id`, `message`, `read_at`, `emailed_at`

**admin_notes**: internal notes on a business, only visible to admins.
- `business_id`, `author_id`, `parent_id` (for replies), `body`, `deleted_at`

**audit_log**: append-only, no `updated_at`.
- `actor_id` (null for system jobs), `action` (e.g. `business.suspend`, `user.role_change`), `entity_type`, `entity_id`
- `before`, `after` (jsonb), `reason`

Every admin action, owner edit, role change, status change and import writes an audit row.

### 6.6 Counters

These tables hold counts only, with no visitor or user data. None has `id`, `created_at` or `updated_at`.

**search_query_days** (§7.5): `query`, `day`, `searches`, `zero_result_searches`. Unique on `query, day`.

**business_view_days** (§13.1): `business_id`, `day`, `views`. Unique on `business_id, day`.

**view_dedupe** (§13.1): `hash`, `day`. Unique on `hash`. Rows older than today are deleted daily.

---

## 7. Search

The directory will have hundreds of businesses, not millions. Postgres handles this easily, with no separate search service.

### 7.1 Indexing

- Extensions: `pg_trgm` and `unaccent`. Both are trusted extensions, so a Prisma migration running as the app's role can create them.
- `businesses.search_vector` combines, with weights:
  - **A:** name
  - **B:** category names and their `search_terms`, the business's own `keywords`, short description
  - **C:** long description, service area, owner display name
- Keep it up to date in the same transaction that writes the business, its categories or a category's search terms (an app-level helper, not triggers across tables).
- GIN indexes on `search_vector` and a trigram index on `name`.

Search terms live in both places. Category `search_terms` cover synonyms for the whole category ("donut" finds every bakery). Business `keywords` cover what's specific to one business ("sourdough", "quinceañera"). Keywords are weighted below the name and capped at 10 so keyword stuffing doesn't pay, and owner changes to them trigger an after-the-fact review (§10.3).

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
- Ownership type
- Location type (storefront, home-based, mobile, online)
- Attributes
- In season now / seasonal / year-round
- Founded (date range)
- Added to the guild (date range)
- Within X miles (1, 3, 5, 10, 25) (§8). Businesses without a location are left out, and the results say how many were left out
- Has a website
- Claimed by owner

All search state lives in the URL query string, e.g. `?q=cake&cat=bakery&own=-employee_owned&within=5`. Searches are shareable and bookmarkable, and preset searches are just stored URLs.

### 7.5 Search insights

Every search with a query adds to a daily count in `search_query_days` (§6.6), so admins can see what people look for and where the directory has gaps.

- Count only the first page of a search, not pagination or filter changes.
- Normalize the query first: lowercase, trimmed, whitespace collapsed, cut to 100 characters. Skip queries that look like an email address or phone number.
- Skip requests from known bots by user agent (e.g. the `isbot` package).
- Write the count after the response is sent (`after()`), so it doesn't slow searches down.
- Delete rows older than 13 months.

`{base}/admin/search` shows the top queries and the queries with no results for the last 30 days. Admins close gaps by adding category search terms or business keywords.

Users don't suggest category search terms directly in v1: the no-results list already shows what people searched for. They can suggest business keywords as part of a suggested edit, and owners edit their own (§10.3).

---

## 8. Visitor location (no prompt)

v1 never shows the browser's location permission prompt. Location is estimated on the server for each request, used for distances and the "within X miles" filter, and **never stored**.

> **Open (§17.2):** whether to keep the IP-based estimate below or always measure from Uptown Westerville unless the visitor picks somewhere else.

### 8.1 How it's estimated, in order

1. **The visitor's own choice.** A small "Near: Westerville ▾" control next to the search results lets anyone type a ZIP code or pick a neighborhood (Uptown, Polaris, Genoa, Sunbury, …). It's saved in the `wsg_near` cookie. This is optional and never pops up on its own.
2. **Cloudflare's visitor location headers** (`cf-iplatitude`, `cf-iplongitude`, `cf-postal-code`), turned on with the "Add visitor location headers" Managed Transform. Free on all Cloudflare plans, but only works for **proxied** (orange cloud) hostnames.
3. **MaxMind GeoLite2** City database, looked up locally from the client IP, as a fallback if the Cloudflare headers are missing.
4. **Default: Uptown Westerville**, when the estimate is unavailable or more than 30 miles from Westerville (e.g. a mobile carrier IP that resolves to another state).

### 8.2 Being honest about accuracy

IP location is often only accurate to the city, and mobile carrier IPs can be badly off. So the UI always says where distances are measured from ("Distances from Westerville (approximate) · Change"), rounds distances to the nearest mile, and labels them "about".

### 8.3 Implementation notes

- Requests reach the app through the main site's rewrites. Verify that the Cloudflare headers and the real client IP (`X-Forwarded-For`) survive the extra hop before relying on them.
- Reading headers makes a page dynamic. Keep location-dependent parts (distances, "Near you") in a small dynamic section so the rest of the page can still be cached.

---

## 9. Data import

`businesses.md` is a copy of a community Facebook thread: 115 entries separated by `---`. Entries are inconsistent. The first line is usually the poster's name, which may be the owner, a fan or a username. They contain links, phone numbers and free text in no fixed order.

### 9.1 Pipeline

1. **Parse** (`scripts/import/parse.ts`): split entries, pull out URLs, phone numbers and emails with patterns, and write the remaining text to a staging JSON file, one object per entry.
2. **Clean up** by hand, with LLM help if useful: business name, short description, categories and location type (`unknown` if the entry doesn't say) for each entry. Mark entries that aren't businesses as skipped. Every real business in the thread is included (§17.3). The output is a reviewed JSON file checked into the repo.
3. **Geocode** addresses with the U.S. Census Geocoder (free, no API key, US addresses). Entries that name only a town or ZIP get its centroid. Entries with no location get no `business_locations` row.
4. **Load** (`scripts/import/load.ts`): insert as `published` with `source = community_thread`, no ownership, no identity attributes, no hours, and `details_confirmed_at` left empty. Idempotent: re-running updates existing rows matched by a stable import key instead of creating duplicates.

### 9.2 Privacy rules for imported data

- Don't publish the poster's name as `owner_display_name` unless the entry makes clear they're the owner. Owners can add it after claiming.
- Don't import home addresses. Use the town only.
- Every imported listing shows the "Is this your business? Claim it or request removal" notice (§5.3).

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

A suspended listing's owner can still view and edit it, and sees the reason. They can reply through a "Request review" button, which creates a submission. Deleting (setting `deleted_at`) is admin-only and is used for verified removal requests.

### 10.2 Claiming a business

v1 verifies every claim by hand. Automatic methods are deferred (§16).

1. A signed-in user opens **Claim this business** and says whether they're the owner or a manager.
2. The form asks how an admin can confirm it, with a few prompts and a free-text box: "Call the phone number on the listing and ask for me", "Message the business's Facebook or Instagram page", "I can reply from the business email address", or anything else.
3. The claim is a `claim` submission. In the queue the admin also sees, automatically, whether the user's email address or its domain matches the listing's email or website. That's strong evidence, but never approves a claim by itself.
4. The admin checks through the listing's own contact details, then approves or rejects. Approval creates an `ownerships` row with `verification_method = admin_manual`, switches the listing's status line to "Managed by the owner", and notifies the user (§11.1).

A business can have several owners or managers. Admins can also add, verify and revoke ownerships from the business admin view.

### 10.3 Owner edits

Owner edits go live immediately. Changes to the name, categories, keywords or website and social links also create an `owner_edit_review` submission, so an admin can review the change after the fact and revert it if it's abuse. Everything is recorded in the audit log.

### 10.4 Suggestions from users

Suggestions for a new business, and suggested edits to an existing business, are `pending` submissions. An admin approves or rejects them, and can edit the proposed data before approving. When an owner exists, suggested edits to their listing are also shown to the owner on their account page and sent to them as a notification.

Suggestion forms ask **"Is this your business?"** (`submitter_relationship`). If the answer is owner or manager:

- The confirmation page says: "Thanks! If you'd like to manage this listing yourself, you can claim it. It's optional; we'll review your suggestion either way." It links to the claim form, or for a new business, says the claim link will arrive when the listing is approved.
- The approval notification for a new business repeats the claim link.
- The admin sees the answer in the queue and can verify the claim at the same time if the submitter also sent a claim.

### 10.5 Removal requests

Anyone can request removal of a listing without signing in, but a removal is never automatic. Nobody's word that they're the owner is trusted until it's verified.

1. The form asks for a reason, the requester's relationship to the listing and an email address. It's protected by Turnstile and rate limits.
2. The app emails a confirmation link. The request reaches the queue only once it's confirmed. This stops drive-by and bot requests and gives the admin a way to reply.
3. Confirmed removal requests are first in the queue and alert the admin immediately (§11.2).
4. The admin verifies the requester through the listing's own contact details, the same way as a claim (§10.2). If the request looks credible, the admin can unpublish the listing while checking, since unpublishing is reversible and costs a legitimate listing little. Once verified, the admin deletes the listing. If it can't be verified, the admin restores it and replies to the requester.

The quickest path for a real owner is to sign in, claim the listing and unpublish it themselves. The request form and the confirmation email both say so.

A removal request for a claimed listing from someone who isn't its owner is handled like a report: the admin looks into it and contacts the owner.

### 10.6 Keeping details current

Addresses and hours go out of date, and a wrong address sends someone to the wrong place. v1 limits that in four ways:

- **Show how fresh the details are.** `details_confirmed_at` is set when the owner saves the listing or clicks "Details are still correct", or when an admin checks them. The detail page shows the date, and warns when details are unconfirmed or more than 12 months old (§5.3).
- **Imported listings start with no hours.** Hours are only shown once an owner or admin has entered them.
- **Ask owners to confirm.** Every 6 months, owners get a notification (§11.1): "Is your listing still correct?" with a one-click "Still correct" link and a link to the editor. A listing whose owner hasn't confirmed in 12 months is flagged in the admin businesses list.
- **Let visitors report problems in one tap.** "Report a problem" on the detail page offers Wrong address, Wrong hours, Permanently closed, Wrong contact info and Other, with an optional note. It doesn't need a sign-in (Turnstile and rate limits instead) and creates a `report` submission. Reports on a claimed listing also notify the owner. Several "Permanently closed" reports raise the listing's place in the queue.

---

## 11. Communication

| Need | v1 approach |
|---|---|
| Signing in | A 6-digit code by email (§14.1). There are no passwords, so no resets. Account recovery is access to the email address |
| Changing email address | Enter the new address and confirm it with a code sent there |
| Telling a user their submission was approved or rejected | Notification (§11.1) and the status on their account page |
| Verifying a claim | Manual admin check (§10.2) |
| Confirming a removal request | A confirmation link emailed to the requester (§10.5) |
| Telling admins there's work in the queue | The main site's `/api/notify` endpoint (§11.2) |
| Replying to someone who asked for a removal or reported a problem | The email they left, used manually by an admin |

### 11.1 Notifications

- A notification is created when a submission the user made is reviewed, when they're made an owner, when their listing is suspended or unsuspended, when someone suggests an edit to or reports a problem with a listing they own, and for the 6-monthly "still correct?" check (§10.6).
- Every notification is written to `notifications` and shows in the in-app inbox, whatever the user's preference. A badge in the header shows the unread count. The account page lists them and marks them read.
- **Email preference:** on first sign-in the welcome page asks "How should we tell you about your listings and suggestions?" with two choices: **Email me** (preselected **[ASSUMPTION]**) or **Only show them on the site**. Users change it on the account page. Emails go out only when `email_notifications` is on, except suspension notices, which are always emailed.
- Every notification email has a "Stop emailing me" link that turns `email_notifications` off in one click, and matching `List-Unsubscribe` headers.
- All notifications go through one `notify(user, kind, data)` function that writes the inbox row and sends the email if the user wants it.

### 11.2 Admin alerts

Call the main site's `/api/notify` (`ARCHITECTURE.md` §12) over Railway's private network when a submission is created. Send at most one email per hour, summarizing the queue ("4 new submissions, 1 removal request"), so a busy day doesn't flood the inbox. Confirmed removal requests alert immediately.

### 11.3 Sending email

- Send through Resend with this app's own API key (`RESEND_API_KEY`), limited to sending on `connor.works` (`EMAIL.md` Part 2).
- From `Westerville Startup Guild <guild@connor.works>` **[ASSUMPTION]**. Add `guild@` as an alias in Purelymail first, so replies don't bounce (`EMAIL.md` Part 1).
- Resend's free plan allows 100 emails a day and 3,000 a month **across all connor.works apps**. Sign-in codes will be most of this app's mail. That's plenty at launch, but check Resend's usage page after launch and before any promotion. The next tier is $20/month.
- Keep email templates plain: a short message, one link, the app's name. No tracking pixels or tracked links.

---

## 12. Admin

### 12.1 Moderation queue

Pending submissions are **grouped by business**, so the admin sees everything about one listing together and an older request can't undo a newer one.

- **Group order:** groups containing a confirmed removal request come first, then claims, then by the oldest pending item in the group.
- **Inside a group:** items newest first. For edits, a combined view shows each changed field with its current value and every proposed value, with who proposed it and when. The newest proposal for each field is selected by default.
- **Stale edits:** each edit stores the values it was based on (`base_data`). If a field has changed since the edit was submitted, the queue marks it "changed since submitted" so the admin doesn't overwrite newer data by accident.
- **Superseded edits:** when the admin approves values for a business, any other pending edit whose fields have all been decided is marked `superseded`. Its submitter gets a gentle note ("A newer change to this listing covered your suggestion. Thanks!") rather than a rejection.
- **New-business suggestions** have no business yet, so they're grouped by likely duplicate instead: a similar name (trigram), or the same website or phone, matched against existing listings and other pending suggestions. The admin can merge a duplicate into the existing listing as an edit.
- Each item has approve, reject (with a note to the submitter) and "edit then approve" actions.

### 12.2 Other admin tools

- **Business admin view:** all fields, status changes (suspending requires a reason), owners (add, verify, revoke), related businesses, admin notes (threaded), a "details checked" button that sets `details_confirmed_at`, and the business's audit history.
- **Users:** search, suspend and unsuspend (suspended users can't submit anything). Super admins can promote users to admin and demote admins. Admins can't change their own role.
- **Taxonomy:** create, rename and reorder categories, and edit search terms. Attributes, with the `self_identified_only` flag.
- **Search insights** (§7.5).
- **Audit log:** filterable by actor, entity and action.

### 12.3 Featured rotation

There's no manual "featured" flag. Once a day (Ohio time), the app picks 12 published businesses ordered by `last_featured_on` (never featured first, then longest ago), breaking ties at random, and sets their `last_featured_on` to today. Ordering by the oldest date guarantees no business repeats until every other published business has had a turn, and newly published businesses get a turn soon. With ~115 businesses, a full cycle takes about 10 days.

Pick lazily on the first home page request of the day, inside a transaction with an advisory lock so two requests can't both pick. The day's selection is the businesses whose `last_featured_on` is today, so it's stable all day and the home page can cache it until midnight.

---

## 13. Privacy and trust

- **What's stored:** for signed-in users, their email, display name, notification preference, saved businesses and submissions. For anonymous visitors, **nothing on the server**: no visitor IDs, no view history, no stored IP addresses or locations. View counts and search counts (§6.6) are totals with no visitor data.
- **Recently viewed** is kept in the visitor's own browser (`localStorage`, the last 20 businesses with name, slug and image) and never sent to the server. A "Clear" link sits next to it. Because nothing leaves the device and it's used only to show the visitor their own history, it needs no consent banner. The privacy policy explains it.
- **Cookies:** the session cookie (signed-in users) and `wsg_near` (only if the visitor sets it). Neither is used for tracking, so v1 shows a footer notice and privacy policy link instead of a consent banner.
- **Analytics**: Cloudflare Web Analytics, which is cookieless and doesn't track individuals.
- **Account deletion:** users can delete their account from the account page. It removes their personal data (email, display name, bookmarks, notifications), keeps their approved contributions without their name, and revokes their ownerships.
- **People in the seed data** were listed from a public thread without being asked. Every unclaimed listing offers claim and removal (§5.3, §10.5), and imported data follows §9.2.
- **Identity attributes** are self-identified by owners only (§6.3).
- **Home addresses** are never public unless the owner chooses to show them (§6.2).

### 13.1 View counts for owners

Owners see how many people viewed each listing, per day for the last 30 days, without anyone being tracked and without a challenge page or spinner.

- **Count with a beacon, not the page request.** The detail page sends a small `navigator.sendBeacon()` request after it has been visible for 5 seconds. Most bots and link previewers never run JavaScript or never stay that long, so they never count. Visitors don't notice anything.
- **Drop obvious bots.** Ignore beacons whose user agent is a known bot (`isbot`), and requests without a valid page token (a short-lived signed value embedded in the page, so the endpoint can't simply be called in a loop).
- **De-duplicate without IDs.** Hash the IP address, user agent, business and a random salt that changes every day and is never stored long-term. If `view_dedupe` already has the hash for today, skip it. Delete yesterday's hashes and salt each day, so no visitor can be followed across days.
- **Store totals only:** increment `business_view_days` for the business and day.
- Rate-limit the beacon endpoint per IP. Admins and the listing's own owners aren't counted.

This keeps the counts approximate but honest. Label them "about" in the owner editor, like distances.

---

## 14. Tech details

### 14.1 Auth

- **Better Auth** **[ASSUMPTION]** with its email OTP plugin, the Prisma adapter and database sessions.
- **Sign in with a code, not a link.** Many visitors will arrive from Facebook, whose in-app browser is a separate browser: a magic link opens in the phone's main browser instead, and the user ends up signed in somewhere they weren't. A 6-digit code works in any browser. Codes expire after 10 minutes and allow 5 wrong tries.
- A first sign-in creates the account and goes to `{base}/welcome` (§4.2).
- Session cookie name starts with `wsg_`, scoped to `Path={base}`.
- Suspended users are signed out and can't sign back in.

### 14.2 Images

- Owners and admins upload images. Users suggesting a business don't, in v1.
- Accept JPEG, PNG, WebP and HEIC up to 10 MB. Resize with `sharp` on upload to WebP at 400 px (cards and logos) and 1600 px (gallery), and strip EXIF data, which can include GPS coordinates.
- Store in this app's own R2 bucket, served from its own custom subdomain. Pre-sizing on upload matters because child apps run with `images.unoptimized: true`.

### 14.3 Caching

- Business pages, category pages and the home page are cached (`'use cache'`) and invalidated by tag when a business or category changes. The featured section is cached until midnight (§12.3).
- Search results and anything location-dependent render dynamically.

### 14.4 Rate limits

Per user and per IP, stored in Postgres (no Redis needed at this scale):

| Action | Limit |
|---|---|
| Sign-in codes | 3 per email per 15 minutes, 10 per IP per hour |
| Suggestions and edits | 10 per user per day |
| Claims | 5 per user per day |
| Reports | 10 per IP per day |
| Removal requests | 3 per IP per hour |

When someone hits a limit, the form says so plainly, with when they can try again: "You've sent 10 suggestions today. Thank you! You can send more tomorrow." Never fail silently or show a generic error. Server actions and API routes return HTTP 429 with the same message.

### 14.5 SEO

- Business and category pages are server-rendered with unique titles and descriptions, JSON-LD and Open Graph images (the logo or first photo).
- The app serves its own sitemap at `{base}/sitemap.xml`, listing every published business and category.
- The main site owns `/robots.txt` and `/sitemap.xml`. It needs two small changes, which the `new-child-app` skill makes: a `childAppDisallow` block for `{base}/admin`, `{base}/account` and `{base}/welcome`, and a `Sitemap:` line in `robots.txt` pointing at the app's sitemap.
- Also add a project card for the guild on the connor.works home page (`app/projects.ts`).

### 14.6 Testing

- Unit tests for search ranking (a fixture set of businesses and queries with expected top results, including misspellings, category expansion and business keywords), the filter URL format, location fallbacks, featured rotation fairness, query normalization and the import parser.
- Integration tests for sign-in, submission approval, queue grouping and superseding, claiming, removal confirmation, owner edits, rate-limit messages and permission checks per role.

---

## 15. Seeded taxonomy

Start with categories drawn from the seed data, e.g.:

- **Home services:** fencing, flooring, handyman and installation, landscaping and plants, cleaning
- **Food & drink:** bakery, catering, specialty foods
- **Health & beauty:** aesthetics, salon, fitness, wellness
- **Arts & education:** performing arts, dance, music lessons, tutoring
- **Travel & events:** travel agent, event planning, photography
- **Makers & retail:** crafts, clothing, gifts
- **Professional services:** consulting, marketing, finance, real estate

Finalize the list during import (§9.1, step 2), when every business has been looked at.

---

## 16. Deferred past v1

Private bookmarks (§5.4), recently viewed (§13) and owner view counts (§13.1) moved into v1.

| Feature | Why it waits |
|---|---|
| Public endorsements ("likes") | Needs enough users to mean something, and a design that resists gaming |
| Map view | Needs a map library and tiles. The list with distances covers the basic need |
| Automatic claim verification | E.g. a code in a `<meta>` tag on the business website, or a code sent to the email on the listing. Manual checks are enough at this scale (§10.2) |
| Richer analytics | Cloudflare Web Analytics and the counters in §6.6 cover v1 |
| Semantic search (embeddings) | Matches by meaning instead of words, so "something for my kid's birthday" could find party entertainers. Only worth it if curated search terms prove insufficient |
| Public reviews or comments | Needs its own moderation design |
| User-uploaded photos on suggestions | Moderation load |

---

## 17. Open decisions

### 17.1 Path and future domain (decided)

The app runs as a **path zone** during the experiment phase. If it catches on, it moves to its own domain, and the main site redirects the old URLs.

- The zone registry only supports single-segment prefixes, so the app claims **`/startup-guild`** and puts its pages under `/startup-guild/westerville`. That leaves room for other towns in the same app later. `/startup-guild` itself redirects to `/startup-guild/westerville`.
- Asset prefix `/wsg-static`, cookie prefix `wsg_`, health check at `/startup-guild/api/health`.
- If the name changes (§17.4), the prefix changes with it. Settle the name before running `new-child-app`.
- Moving domains later: change the base config value (§1), add 301 redirects on the main site from `/startup-guild/westerville/*` to the new domain, give the app its own `robots.txt` and sitemap, and remove its registry entry. Sessions don't carry over to a new domain, so users sign in again once.

### 17.2 Where distances are measured from

The Map row in an earlier draft said distances are calculated from Uptown Westerville, while §8 estimates the visitor's location from their IP address. Pick one:

- **IP estimate (§8 as written):** "Near you" means something without asking. Needs the Cloudflare headers to survive the main site's rewrite, plus MaxMind as a fallback, and is often only accurate to the city on mobile.
- **Uptown by default, plus the "Near:" picker:** simpler, nothing to verify or maintain, and honest. "Near you" becomes "Near Uptown" until the visitor picks a ZIP or neighborhood.

Recommendation: **Uptown plus the picker** for v1, since the directory covers a small area and IP estimates are rough there anyway. Add Cloudflare's headers later if visitors want it.

### 17.3 Service area (decided)

Location is optional. Every real business in the community thread is listed, on the assumption that a business that made the list is nearby or serves the area. Businesses without a location are still searchable and browsable; they just can't appear in distance filters (§6.2, §7.4).

### 17.4 Name and scope

"Startup Guild" suggests membership and new businesses, but the directory includes established businesses and doesn't have members. Options:

| Name | Path | Notes |
|---|---|---|
| Westerville Startup Guild | `/startup-guild/westerville` | Keep it, and make "join the guild" mean claiming your listing |
| Westerville Small Business Guild | `/small-business-guild/westerville` | Keeps "guild" and the claim-to-join idea; drops "startup" |
| Hometown Guild: Westerville | `/hometown-guild/westerville` | Works for other towns later; "guild" still means owners who've claimed |
| Westerville Local | `/local/westerville` | Plain and descriptive; no membership implied |
| Made in Westerville | `/made-in/westerville` | Warm, but undersells service businesses |
