# Westerville Startup Guild: v1 Design Document

> A directory of small business owner/operators, makers, side hustlers and service providers in and around Westerville, Ohio.
>
> **Audience:** Claude Code (implementation) and Brent (owner/admin).
> **Status:** v1 spec, derived from `DESIGN.md` (the full vision). Items marked **[ASSUMPTION]** are defaults chosen during design and can be changed. §17 lists open decisions, and §16 lists what's deferred past v1.

---

## 1. Overview

Most visitors come to find a local business to support. They search, filter and browse without an account. Signed-in users can suggest new businesses and edits. Business owners claim their listings and manage them. Admins moderate.

v1 aims to launch a trustworthy, searchable directory seeded with the ~115 businesses in `businesses.md`, with a moderation workflow.

Paths in this doc are written relative to the app's base, shown as `{base}`. The base is `/` on a dedicated domain or a path prefix on connor.works (§17.1).

---

## 2. Decisions

| Topic | Decision |
|---|---|
| Stack | Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS |
| Hosting | Railway: its own service in the shared `connor-works` project. Domain vs. path zone is still open (§17.1) |
| Database | Its own `westerville_startup_guild` database and login role on the shared Postgres instance. ORM: Prisma |
| Search | Postgres only: full-text search + `pg_trgm` + curated category search terms (§7) |
| Visitor location | Inferred from the IP address, **never asked for**. No browser geolocation prompt (§8) |
| Map | No map view in v1. Distances to business locations are calculated from Uptown Westerville |
| Auth | User edit: we had Oauth here, but I got email working, and I don't want to rely on Google or Facebook |
| Email to users | User edit: review this flow |
| Email to admins | The main site's existing `/api/notify` endpoint (`ARCHITECTURE.md` §12) |
| Images | Cloudflare R2: this app's own bucket and custom subdomain (`ARCHITECTURE.md` §6) |
| Cookies | Session cookie (signed-in users only) and one optional "near" preference. No tracking, so no consent banner; footer link to the privacy policy |
| Spam protection | Cloudflare Turnstile + per-user and per-IP rate limits on every submission form |
| Cookie prefix | `wsg_` |

---

## 3. Roles

| Role | Can do |
|---|---|
| Visitor (anonymous) | Search, filter, browse, view businesses, request removal of a listing (§10.5) |
| User (signed in) | All of the above, plus suggest new businesses, suggest edits and claim a business |
| Owner | A user with a verified ownership of at least one business. Edits and unpublishes their own listings without approval (§10.3) |
| Admin | Reviews the moderation queue, edits any listing, suspends listings and users, writes admin notes, manages categories and attributes |
| Super admin | Everything an admin can do, plus promoting and demoting users to admin and owner |

Roles are stored as a single `role` field on the user. "Owner" isn't a role: it's derived from verified ownerships. The first super admin is set with a one-off script (`pnpm set-role <user-id> super_admin`).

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
| `{base}/privacy` | Privacy policy, including Facebook's required data deletion instructions |
| `{base}/request-removal/[slug]` | Removal request form for a listing (no sign-in needed) |
| `{base}/sign-in` | "Continue with Google" / "Continue with Facebook" |

### 4.2 Signed in

| Route | Page |
|---|---|
| `{base}/suggest` | Suggest a new business |
| `{base}/business/[slug]/suggest-edit` | Suggest an edit |
| `{base}/business/[slug]/claim` | Claim this business (§10.2) |
| `{base}/account` | Profile, my businesses, my submissions and their status, notifications |
| `{base}/account/businesses/[slug]` | Owner editor for a business they own |

### 4.3 Admin (`{base}/admin`)

| Route | Page |
|---|---|
| `{base}/admin` | Moderation queue (§12.1) |
| `{base}/admin/businesses` | All businesses, filterable by status, claimed and source |
| `{base}/admin/businesses/[slug]` | Admin view: edit, status, owners, relations, admin notes, history |
| `{base}/admin/users` | Users: suspend and unsuspend; super admins also change roles |
| `{base}/admin/taxonomy` | Categories (with search terms) and attributes |
| `{base}/admin/audit` | Audit log |

`{base}/admin` and `{base}/account` are excluded from search engines (`noindex` and robots rules).

---

## 5. UI

Mobile-first. Most local discovery happens on phones. Cards and filters must work one-handed on a narrow screen before they're laid out for desktop.

### 5.1 Home page

From top to bottom:

1. **Search bar**, large and prominent, with an "Advanced search" link below it.
2. **Category chips**: 8–12 top-level categories, plus a "All categories" link.
3. **Featured businesses**: User edit: a grid of 6 cards on mobile and up to 12 on larger displays showing an image, business name and category. Featured businesses are selected nearly randomly - without duplication: a business shouldn't be featured twice until all other businesses have been featured once.
4. **Preset searches**, as cards. Each one is a link to a search URL (§7.4):
   - **New to the guild**: sorted by date added, newest first.
   - **New businesses**: founded in the last 2 years.
   - **In season now**: businesses open for the season.
   - **Near you**: sorted by distance from the visitor's approximate location (§8).

"New to the guild" and "New businesses" sound alike, so each card includes a one-line explanation.

### 5.2 Search results

- A list of business cards: logo or category icon, name, categories, short description, area ("Uptown Westerville", "Serves Westerville and Sunbury") and approximate distance.
- Sort: relevance (the default when there's a query), distance, newest added, name.
- 24 results per page.
- Filters sit beside the results on desktop and in a bottom sheet on mobile. Active filters show as removable chips above the results.
- **Empty state:** suggest loosening the filters or turning off strict mode, and link to "Suggest a business".

### 5.3 Business detail page

- Name, logo, photo gallery (up to 8 photos).
- Categories and attribute badges (e.g. "Woman owned").
- Short description, then the long description.
- Contact: tap-to-call phone numbers, website, social links, shop and booking links.
- Location:
  - **Storefront:** full address and a "Get directions" link that opens the visitor's maps app. User edit: I'm concerned about business location information becoming out-of-date and sending a user to a wrong address (same goes for hours of operation).
  - **Home-based, mobile or online:** the area or service area only. Never a home address.
- Hours, if provided. Seasonal months, if seasonal.
- Year founded and ownership type, if known.
- Status line: **"Managed by the owner"** for claimed listings. For unclaimed listings: "This listing was created from public community posts. **Is this your business?** Claim it or request removal."
- Related businesses (same owner, sister businesses).
- Actions: Suggest an edit, Claim this business, Request removal.
- Admins see an extra panel with status controls, owners and admin notes.
- Includes schema.org `LocalBusiness` JSON-LD and Open Graph tags.

### 5.4 Account page

- Display name, sign-in method and sign-out.
- **Notifications**: the inbox for v1 communication (§11.1). A badge in the site header shows the unread count.
- **My submissions**: every suggestion, edit and claim, with its status and the admin's note if it was rejected.
- **My businesses**: links to the owner editor.

### 5.5 Owner editor

A form covering every public field (§6.2), plus photos and an **Unpublish listing** button (reversible; it doesn't delete the listing). Owners can't change the slug, suspend status or `featured` flag.

---

## 6. Data model

Every table has `id` (cuid), `created_at` and `updated_at` unless noted. Soft deletes use `deleted_at`.

### 6.1 Users and auth

**users**
- `display_name`
- `email` (nullable: Facebook doesn't always return one), `email_verified` (from the provider)
- `image_url` (from the provider)
- `role`: `user` | `admin` | `super_admin`
- `status`: `active` | `suspended`, plus `suspended_reason`
- `last_sign_in_at`, `deleted_at`

The auth library also manages its own `accounts` (one row per linked Google or Facebook login) and `sessions` tables.

### 6.2 Businesses

**businesses**
- `slug` (unique, from the name; changes keep a redirect, see `business_slug_history`)
- `name` (required)
- `short_description` (required, max 200 characters)
- `long_description` (optional, Markdown, max ~3,000 characters)
- `ownership_type`: `sole_proprietor` | `llc` | `corporation` | `partnership` | `employee_owned` | `cooperative` | `nonprofit` | `franchise` | `unknown`
- `location_type`: `storefront` | `home_based` | `mobile` | `online`
- `service_area` (free text, e.g. "Westerville, Sunbury and Galena")
- `owner_display_name` (optional, shown publicly, e.g. "Maya Steiger")
- `date_founded` (date) and `date_founded_precision`: `year` | `month` | `day` (most owners only know the year)
- `seasonal_months` (int array, 1–12; empty means year-round)
- `hours` (jsonb, per weekday open/close ranges, plus a free-text note like "by appointment")
- `status`: `pending` | `published` | `unpublished` | `suspended` | `rejected`
- `suspended_reason`, `suspended_at`, `suspended_by`
- `featured` (boolean)
- `source`: `community_thread` | `user_suggestion` | `owner` | `admin`, plus `source_note`
- `added_by` (user, nullable for imported listings)
- `published_at` (used for "new to the guild"; `created_at` is when the row was made, which may be before approval)
- `search_vector` (generated `tsvector`, §7.1)
- `deleted_at`

"Claimed" isn't stored: a business is claimed when it has a verified ownership. Counts like number of locations are calculated, not stored.

**business_locations**
- `business_id`, `label` (e.g. "Uptown shop")
- `street`, `city`, `state`, `zip`
- `latitude`, `longitude` (from geocoding, §9)
- `is_primary`
- `show_address` (default `false` for `home_based`, `true` for `storefront`)

Every business needs at least an approximate point (a ZIP centroid is fine) so distance filters work. Home-based businesses store the exact point only if the owner provides an address, and the public page only shows the city.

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
- `search_terms` (text array: e.g. Bakery → `cake, cupcake, donut, bread, baker, pastry, cookies, gluten free`) user edit: I don't know if search terms should be per category or per business. Maybe both?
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
- `verification_method`: `website_code` | `facebook_code` | `admin_manual`
- `verified_at`, `verified_by`
- `revoked_at`

**business_relations**
- `business_a_id`, `business_b_id`
- `type`: `same_owner` | `parent_franchise` | `partner` | `other`
- `note`

### 6.5 Moderation and communication

**submissions**: everything a user asks an admin to approve.
- `type`: `new_business` | `edit` | `claim` | `removal` | `owner_edit_review`
- `business_id` (null for `new_business` until approved)
- `submitted_by` (user, null for anonymous removal requests)
- `proposed_data` (jsonb: the full proposed business for `new_business`, changed fields only for `edit`)
- `message` (the submitter's note)
- `contact_info` (free text, removal requests only: how to reach the requester, e.g. a phone number or Facebook profile)
- `verification_code` (claims only, §10.2)
- `status`: `pending` | `approved` | `rejected` | `withdrawn` | `reviewed` (for `owner_edit_review`)
- `reviewed_by`, `reviewed_at`, `review_note` (shown to the submitter)

**notifications**: the in-app inbox (§11.1).
- `user_id`, `kind` (e.g. `submission_approved`), `submission_id`, `business_id`, `message`, `read_at`

**admin_notes**: internal notes on a business, only visible to admins.
- `business_id`, `author_id`, `parent_id` (for replies), `body`, `deleted_at`

**audit_log**: append-only, no `updated_at`.
- `actor_id` (null for system jobs), `action` (e.g. `business.suspend`, `user.role_change`), `entity_type`, `entity_id`
- `before`, `after` (jsonb), `reason`

Every admin action, owner edit, role change, status change and import writes an audit row.

---

## 7. Search

The directory will have hundreds of businesses, not millions. Postgres handles this easily, with no separate search service.

### 7.1 Indexing

- Extensions: `pg_trgm` and `unaccent`. Both are trusted extensions, so a Prisma migration running as the app's role can create them.
- `businesses.search_vector` combines, with weights:
  - **A:** name
  - **B:** category names and their `search_terms`, short description
  - **C:** long description, service area, owner display name
- Keep it up to date in the same transaction that writes the business, its categories or a category's search terms (an app-level helper, not triggers across tables).
- GIN indexes on `search_vector` and a trigram index on `name`.

### 7.2 Fuzzy mode (default)

A business matches if any of these match. Results are ranked by a weighted mix of the three:

1. **Full-text** match against `search_vector`, with English stemming ("bakers" → "baker").
2. **Trigram similarity** on the name, to catch misspellings ("Ordonez Florring").
3. **Category expansion:** each query word is compared, with trigram similarity, to every category's `search_terms`. Businesses in matching categories are included at a lower rank. This is how "donut" finds bakeries and "bakry" still works.

Admins grow the `search_terms` lists over time. The admin search page shows recent queries with no results (stored as a simple daily count per query, with no visitor data) so gaps are easy to spot. User edit: Is this "recent queries with no results" stored in the database? I didn't see a table for it. I also wonder if we should save counts on all search terms that are queried so that we can collect insights.

User edit: should we also allow users and/or owners to suggest search terms?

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
- Within X miles (1, 3, 5, 10, 25) of the visitor's approximate location (§8)
- Has a website
- Claimed by owner

All search state lives in the URL query string, e.g. `?q=cake&cat=bakery&own=-employee_owned&within=5`. Searches are shareable and bookmarkable, and preset searches are just stored URLs.

---

## 8. Visitor location (no prompt)

v1 never shows the browser's location permission prompt. Location is estimated on the server for each request, used for distances and the "within X miles" filter, and **never stored**.

### 8.1 How it's estimated, in order

1. **The visitor's own choice.** A small "Near: Westerville ▾" control next to the search results lets anyone type a ZIP code or pick a neighborhood (Uptown, Polaris, Genoa, Sunbury, …). It's saved in the `wsg_near` cookie. This is optional and never pops up on its own.
2. **Cloudflare's visitor location headers** (`cf-iplatitude`, `cf-iplongitude`, `cf-postal-code`), turned on with the "Add visitor location headers" Managed Transform. Free on all Cloudflare plans, but only works for **proxied** (orange cloud) hostnames.
3. **MaxMind GeoLite2** City database, looked up locally from the client IP, as a fallback if the Cloudflare headers are missing.
4. **Default: Uptown Westerville**, when the estimate is unavailable or more than 30 miles from Westerville (e.g. a mobile carrier IP that resolves to another state).

### 8.2 Being honest about accuracy

IP location is often only accurate to the city, and mobile carrier IPs can be badly off. So the UI always says where distances are measured from ("Distances from Westerville (approximate) · Change"), rounds distances to the nearest mile, and labels them "about".

### 8.3 Implementation notes

- If the app is a path zone, requests reach it through the main site's rewrites. Verify that the Cloudflare headers and the real client IP (`X-Forwarded-For`) survive the extra hop before relying on them.
- Reading headers makes a page dynamic. Keep location-dependent parts (distances, "Near you") in a small dynamic section so the rest of the page can still be cached.

---

## 9. Data import

`businesses.md` is a copy of a community Facebook thread: 115 entries separated by `---`. Entries are inconsistent. The first line is usually the poster's name, which may be the owner, a fan or a username. They contain links, phone numbers and free text in no fixed order.

### 9.1 Pipeline

1. **Parse** (`scripts/import/parse.ts`): split entries, pull out URLs, phone numbers and emails with patterns, and write the remaining text to a staging JSON file, one object per entry.
2. **Clean up** by hand, with LLM help if useful: business name, short description, categories and location type for each entry. Mark entries that aren't businesses, or are outside the service area, as skipped. The output is a reviewed JSON file checked into the repo.
3. **Geocode** addresses with the U.S. Census Geocoder (free, no API key, US addresses). Entries without an address get the centroid of their town or ZIP.
4. **Load** (`scripts/import/load.ts`): insert as `published` with `source = community_thread`, no ownership and no identity attributes. Idempotent: re-running updates existing rows matched by a stable import key instead of creating duplicates.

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

A suspended listing's owner can still view and edit it, and sees the reason. They can reply through a "Request review" button, which creates a submission. Deleting (setting `deleted_at`) is admin-only and is used for removal requests.

### 10.2 Claiming a business

User edit: let's just implement manual verification by admins for now.

### 10.3 Owner edits

Owner edits go live immediately. Changes to the name, categories or website and social links also create an `owner_edit_review` submission, so an admin can review the change after the fact and revert it if it's abuse. Everything is recorded in the audit log.

### 10.4 Suggestions from users

Suggestions for a new business, and suggested edits to an existing business, are `pending` submissions. An admin approves or rejects them, and can edit the proposed data before approving. When an owner exists, suggested edits to their listing are also shown to the owner on their account page.

User edit: when receiving suggestions, we should ask the submitter if they are the owner, and if so we should invite them to create an account and submit ownership verification, but also let them know it's not required.

### 10.5 Removal requests

Anyone can request removal of a listing, without signing in. The form asks for a reason and optional contact info, and is protected by Turnstile. Admins handle these first in the queue. When the requester is the owner of an unclaimed listing, the listing is removed (`deleted_at`) with no further proof required: a wrongly removed listing is a small cost compared to listing someone who doesn't want it.

User edit: I don't know what Turnstile is, and I'm worried about abuse with this flow: "When the requester is the owner of an unclaimed listing, the listing is removed" -- ownership needs verified, and so the user would have to go through that process before we could trust that they're actually the owner.

---

## 11. Communication without email

User edit: we are going to have email for v1 so we may need to make changes in this documentation, also I do not want to rely on Facebook or Google for Oauth.

| Need | v1 approach |
|---|---|
| Password resets | No passwords. |
| Telling a user their submission was approved or rejected | In-app notification and the status on their account page (§11.1) |
| Verifying a claim | Website code, Facebook code or manual admin check (§10.2) |
| Telling admins there's work in the queue | The main site's `/api/notify` endpoint (§11.2) |
| Contacting someone who asked for a removal | The contact info they left on the form, used manually by an admin |

### 11.1 In-app notifications

- Written to `notifications` when a submission the user made is reviewed, when they're made an owner, when their listing is suspended or unsuspended, and when someone suggests an edit to a listing they own.
- A badge in the header shows the unread count. The account page lists them and marks them read.

User edit: since we'll have the ability to send email for v1, we should ask the user how they would like to be notified: keep notifications in the app or send an email.

### 11.2 Admin alerts

Call the main site's `/api/notify` (`ARCHITECTURE.md` §12) over Railway's private network when a submission is created. Send at most one email per hour, summarizing the queue ("4 new submissions, 1 removal request"), so a busy day doesn't flood the inbox. Removal requests alert immediately. This works whether or not the app is a path zone, as long as it's in the same Railway project.

---

## 12. Admin

### 12.1 Moderation queue

One list, oldest first, grouped by type. Removal requests come first, then claims, new businesses, edits and owner edit reviews. Each item shows a diff (proposed vs. current) for edits, and approve, reject (with a note to the submitter) and "edit then approve" actions.

User edit: requests should be grouped by business ID, so that an older request does not implement work which is supersceded by a newer one.

### 12.2 Other admin tools

- **Business admin view:** all fields, status changes (suspending requires a reason), owners (add, verify, revoke), related businesses, admin notes (threaded) and the business's audit history.
- **Users:** search, suspend and unsuspend (suspended users can't submit anything). Super admins can promote users to admin and demote admins. Admins can't change their own role.
- **Taxonomy:** create, rename and reorder categories, and edit search terms. Attributes, with the `self_identified_only` flag.
- **Audit log:** filterable by actor, entity and action.

User edit: I removed "- **Featured:** toggle `featured` on any published business." because I want featured businesses to be more random than allowing admins to toggle it.

---

## 13. Privacy and trust

- **What's stored:** for signed-in users their submissions. For anonymous visitors, **nothing**: no visitor IDs, no view history, no stored IP addresses or locations.
- **Cookies:** the session cookie (signed-in users) and `wsg_near` (only if the visitor sets it). Neither is used for tracking, so v1 shows a footer notice and privacy policy link instead of a consent banner.
- **Analytics**: Cloudflare Web Analytics, which is cookieless and doesn't track individuals.
- **People in the seed data** were listed from a public thread without being asked. Every unclaimed listing offers claim and removal (§5.3, §10.5), and imported data follows §9.2.
- **Identity attributes** are self-identified by owners only (§6.3).
- **Home addresses** are never public unless the owner chooses to show them (§6.2).

User edit: I removed references to Facebook Oauth, I might want to improve analytics, but that could be a v2 feature.

---

## 14. Tech details

### 14.1 Auth

- Session cookie name starts with `wsg_`.
- Suspended users are signed out and can't sign back in.

User edit: removed "- **Better Auth** **[ASSUMPTION]** with the Google and Facebook providers, Prisma adapter and database sessions." because I don't want Facebook

### 14.2 Images

- Owners and admins upload images. Users suggesting a business don't, in v1.
- Accept JPEG, PNG, WebP and HEIC up to 10 MB. Resize with `sharp` on upload to WebP at 400 px (cards and logos) and 1600 px (gallery), and strip EXIF data, which can include GPS coordinates.
- Store in this app's own R2 bucket, served from its own custom subdomain. Pre-sizing on upload matters because child apps run with `images.unoptimized: true`.

### 14.3 Caching

- Business pages, category pages and the home page are cached (`'use cache'`) and invalidated by tag when a business, category or featured flag changes.
- Search results and anything location-dependent render dynamically.

### 14.4 Rate limits

Per user and per IP, stored in Postgres (no Redis needed at this scale) - 10 submissions per user per day, 3 removal requests per IP per hour, 5 claim attempts per user per day.

User edit: we should let the user know they're hitting these limits

### 14.5 SEO

- Business and category pages are server-rendered with unique titles and descriptions, JSON-LD and Open Graph images (the logo or first photo).
- A sitemap lists every published business and category. How it's served depends on §17.1: its own `/sitemap.xml` on a dedicated domain, or linked from the main site's sitemap if it's a path zone.

User edit: I could put some of this stuff at the root level (connor.works (main-site)) if it would help

### 14.6 Testing

- Unit tests for search ranking (a fixture set of businesses and queries with expected top results, including misspellings and category expansion), the filter URL format, location fallbacks and the import parser.
- Integration tests for submission approval, claiming, owner edits and permission checks per role.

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

User edit: please view "User comment" in the table below

| Feature | Why it waits | User comment |
|---|---|
| Likes and favorites | Needs a clear difference between the two (public endorsement vs. private bookmark) and enough users to matter | v1 could enable the "private bookmark" for now and we could hold off on the "public endorsement" |
| Anonymous visitor profiles and "recently viewed" | Raises privacy questions and needs a consent notice. v1 stores nothing about anonymous visitors | If there is a way to make the consent notice unobtrusive, then I would be OK with adding it. I want visitors to be able to easily return to businesses they have visited |
| View counts for owners | Needs bot filtering and per-visitor de-duplication | I really want to add this, so I would like to plan out rudimentary bot filtering - I do not want the user to see a blank screen with a spinner on it. Ideally I would like the app to determine if the user is a bot by tracking the speed of interaction with the site. I'm open to other suggestions |
| Semantic search (embeddings) | Only if curated search terms prove insufficient | I don't understand this well enough to comment on it, but our search strategy seems pretty good so far. |

---

## 17. Open decisions

### 17.1 Domain or path zone

| | Own domain (e.g. `westervillestartupguild.com`) | Path zone (e.g. `connor.works/westerville`) |
|---|---|---|
| Brand | A community site with its own identity | Reads as part of a personal site |
| SEO | Own `robots.txt` and `/sitemap.xml` | Sitemap and robots rules go through the main site |
| Workspace support | The zone registry, rewrites and docs are path-only today; needs new support (a domain field in the registry, DNS steps in `DEPLOY.md`) | Works with the existing `new-child-app` skill |
| Cost | A domain registration | None |

User edit: We're going to run this as a Path Zone during the initial, experiment phase. If it's popular, I'll move it to its own domain and redirect users. I was thinking `connor.works/startup-guild/westerville` (unless we change the name §17.3)

### 17.2 Service area

**[ASSUMPTION]** Businesses based within about 10 miles of Uptown Westerville, which covers Westerville, Genoa Township, Sunbury, Galena, Lewis Center and north Columbus. Businesses outside it can be listed if they serve the area, but the seed data will need a decision per entry.

User edit: Location info should be optional. I think we should worry less about the business location, and just assume that if they've made it to the list that they are nearby or serve the area. If I misunderstood the question here, please let me know.

### 17.3 Name and scope

"Startup Guild" suggests membership and new businesses, but the directory includes established businesses and doesn't have members. Confirm the name still fits, or make "join the guild" mean claiming a listing.

User edit: I was unsure about the name as well, feel free to make suggestions if you would like
