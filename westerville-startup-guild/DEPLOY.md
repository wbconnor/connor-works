# Westerville Startup Guild: Deploy Notes

> App-specific deploy steps. Workspace-wide steps (Railway service, database, DNS, R2) are in the root `DEPLOY.md`.

---

## 1. Seed data import

`businesses.md` is a copy of a community Facebook thread: 115 entries separated by `---`. Entries are inconsistent. The first line is usually the poster's name, which may be the owner or a fan of the business. They contain links, phone numbers and free text in no fixed order.

Run the import once against a new database, after migrations and before launch. It's safe to re-run (step 4).

### 1.1 Pipeline

1. **Parse** (`scripts/import/parse.ts`): split entries, pull out URLs, phone numbers and emails with patterns, and write the remaining text to a staging JSON file, one object per entry.
2. **Clean up** by hand, with LLM help if useful: business name, short description, categories, service areas and location type (`unknown` if the entry doesn't say) for each entry. Mark entries that aren't businesses as skipped. Every real business in the thread is included (`DESIGN-v1.md` §18.3). Finalize the category list at the same time (`DESIGN-v1.md` §16). The output is a reviewed JSON file checked into the repo.
3. **Geocode** addresses with the U.S. Census Geocoder (free, no API key, US addresses). Entries that name only a town or ZIP get its centroid. Entries with no location get no `business_locations` row.
4. **Load** (`scripts/import/load.ts`): insert as `published` with `source = community_thread`, no ownership, no identity attributes, no hours, and `details_confirmed_at` left empty. Idempotent: re-running updates existing rows matched by a stable import key instead of creating duplicates.

Against production, run the load script from your machine with the production `DATABASE_URL` through Railway's TCP proxy, or with `railway run`. Never commit the production URL.

### 1.2 Privacy rules for imported data

- Don't publish the poster's name as `owner_display_name` unless the entry makes clear they're the owner. Owners can add it after claiming.
- Don't import home addresses. Use the town only.
- Every imported listing shows the "Is this your business? Claim it or request removal" notice (`DESIGN-v1.md` §5.3).
