# connor.works — Email Guide

How mail works at `@connor.works`: setup, DNS, maintenance and troubleshooting. `DEPLOY.md` covers the rest of the infrastructure.

- **Part 1: Setup:** the Purelymail mailbox and its DNS records. Done once.
- **Part 2: App email (Resend):** how app-sent mail coexists with the mailbox.
- **Part 3: Maintenance:** what to check, and when.
- **Part 4: Reference:** final DNS records, client settings, troubleshooting, leaving Purelymail.

**Where things live**

| Thing | Provider | Cost |
|---|---|---|
| Mailboxes, receiving, personal sending (`brent@connor.works` etc.) | [Purelymail](https://purelymail.com), Simple plan | $10/year |
| Mail sent by the apps (`/api/notify`, mail to users) | [Resend](https://resend.com), free plan (3,000/month, 100/day) | $0 |
| DNS records for both | Cloudflare (`DEPLOY.md` §1.6) | $0 |
| DMARC report collection | Cloudflare DMARC Management | $0 |

The two never overlap: Purelymail owns the root MX and SPF, and Resend signs with its own DKIM key and uses the `send.` subdomain for bounces. Personal mail never uses the apps' Resend quota, and a busy app day can't stop you replying to someone.

**Don't turn on Cloudflare Email Routing or Resend's inbound mail on the root.** Both want the root MX record, which belongs to Purelymail.

---

## Part 1: Setup

### 1.1 Create the Purelymail account

1. Sign up at https://purelymail.com and choose the **Simple** plan ($10/year, no hard limits on users, domains or storage). The account you create is the admin account. It can use a throwaway `@purelymail.com` username at first; the real `@connor.works` mailboxes come in 1.4.
2. **Turn on two-factor authentication** (account settings → Security): TOTP or a security key. Purelymail doesn't offer SMS codes.
3. Save the backup codes and the account password in your password manager. Backup codes only work on the website, not in mail apps.

### 1.2 Add the domain

1. **Manage → Domains → Add new domain → `connor.works`.**
2. Purelymail shows the records to add, including an **ownership TXT record** whose value is unique to your account. Keep that page open. The values below match Purelymail's docs, but if the page shows something different, the page wins.

### 1.3 Add the DNS records in Cloudflare

**Cloudflare → connor.works → DNS → Records.** Every mail record is **DNS only** (grey cloud). Cloudflare can't proxy MX records, and a proxied DKIM CNAME breaks signing.

First remove anything left over from other mail setups: any other `MX @` records, any other `TXT @` record starting `v=spf1`, and Email Routing if it's on (**Email → Email Routing → Settings → Disable**). A name may have only **one** SPF record. Two SPF records make SPF fail for every message.

| Type | Name | Value | Notes |
|---|---|---|---|
| MX | `@` | `mailserver.purelymail.com`, priority `50` | Where mail for `@connor.works` goes |
| TXT | `@` | `v=spf1 include:_spf.purelymail.com ~all` | SPF: Purelymail may send as connor.works |
| TXT | `@` | `purelymail_ownership_proof=…` | Exact value from the Add Domain page |
| CNAME | `purelymail1._domainkey` | `key1.dkimroot.purelymail.com` | DKIM, DNS only |
| CNAME | `purelymail2._domainkey` | `key2.dkimroot.purelymail.com` | DKIM, DNS only |
| CNAME | `purelymail3._domainkey` | `key3.dkimroot.purelymail.com` | DKIM, DNS only |
| TXT | `_dmarc` | see 1.6 | DMARC |

The DKIM records are CNAMEs on purpose: Purelymail rotates the keys behind them, so you never touch them again.

Purelymail's own instructions offer DMARC as a `CNAME _dmarc → dmarcroot.purelymail.com`. Use your own TXT record instead (1.6) so the policy and the reports stay under your control.

Back in Purelymail, click **Check DNS records**. Verification usually takes a few minutes and can take a few hours. Check from your Mac:

```sh
dig MX connor.works +short                          # 50 mailserver.purelymail.com.
dig TXT connor.works +short                         # one v=spf1 record, plus the ownership proof
dig CNAME purelymail1._domainkey.connor.works +short  # key1.dkimroot.purelymail.com.
dig TXT _dmarc.connor.works +short
```

### 1.4 Create mailboxes and routing

Purelymail doesn't charge per user, so separate mailboxes cost nothing.

- **Users** (Manage → Users) are real mailboxes with their own login, e.g. `brent@connor.works`. Create one per person.
- **Routing rules** (Manage → Routing) send addresses somewhere without a mailbox. A rule matches an exact address, an address prefix, "any address that isn't a user", or every address. The most specific rule wins (exact beats prefix, and the longest prefix wins). A rule overrides a user with the same address, so that user's mailbox stays empty.

Suggested starting set:

| Address | Where it goes | Why |
|---|---|---|
| `brent@` | user mailbox | Personal address |
| `hello@` | rule → `brent@` | Public contact address for the site |
| `postmaster@`, `abuse@` | rule → `brent@` | Mail providers expect them to exist |
| `dmarc@` | rule → `brent@` | Only if you don't use Cloudflare DMARC Management (1.6) |
| `notify@` | rule → `brent@` | `NOTIFY_EMAIL_FROM` for `/api/notify`; replies would otherwise bounce |
| anything else | no catch-all | Avoids catching spam sent to made-up addresses |

A catch-all ("any address that isn't a user" → `brent@`) is handy if you like giving each site its own address (`netflix@connor.works`). Purelymail's **symbolic subaddressing** does the same job with less spam: with it on, `brent+netflix@connor.works` delivers to `brent@`.

To keep a copy of mail **and** forward it elsewhere, use a Sieve filter instead of a routing rule, because routing rules redirect.

### 1.5 Connect mail apps

Use the full address as the username. If 2FA is on, each app needs its own **app password** (account settings → App passwords; choose the IMAP and SMTP scopes). Create one per device, so you can revoke a lost phone without touching anything else.

| | Server | Port | Security |
|---|---|---|---|
| IMAP (incoming) | `imap.purelymail.com` | 993 | SSL/TLS |
| SMTP (outgoing) | `smtp.purelymail.com` | 465 | SSL/TLS (587 with STARTTLS if the app needs it) |
| Webmail | https://inbox.purelymail.com | | |
| Admin | https://purelymail.com/manage/ | | |

Apple Mail, Thunderbird, Fastmail-style clients and the Gmail mobile app (Add account → Other) all take these settings. Avoid POP3: it's supported, but it fights with having mail on more than one device. Calendars and contacts (CalDAV and CardDAV) are included if you want them; the URLs are under Manage.

**If you want this mail inside Gmail on the web**, forward rather than fetch: add a Sieve filter that keeps a copy and redirects to your Gmail address. Gmail's web app has been dropping support for fetching mail from other accounts, so don't rely on it.

### 1.6 DMARC

DMARC tells receiving servers what to do with mail that claims to be from connor.works but fails SPF and DKIM, and sends you reports about it.

1. **Cloudflare → Email → DMARC Management → Enable.** It's free, gives you a report address, and turns the raw XML reports into a dashboard. It can create the `_dmarc` record for you. Otherwise, add it yourself:

   ```
   TXT  _dmarc  "v=DMARC1; p=none; rua=mailto:<address Cloudflare gives you>"
   ```

2. Leave `p=none` (monitor only) for **2–4 weeks** while both Purelymail and Resend send real mail. In DMARC Management, check that every legitimate source passes: Purelymail (DKIM `connor.works`, selector `purelymail1–3`) and Resend/Amazon SES (DKIM `connor.works`, selector `resend`).
3. Then tighten it: `p=quarantine`. After another few clean weeks, optionally `p=reject`. Each step only changes the `p=` value.

Don't skip ahead to `p=reject`: if something legitimate fails (say, a new service sending as connor.works), its mail just disappears.

### 1.7 Test

- [ ] Send from an outside account (e.g. Gmail) to `brent@connor.works`. It arrives.
- [ ] Reply from Purelymail. In Gmail, **⋮ → Show original** shows `SPF: PASS`, `DKIM: PASS` and `DMARC: PASS`.
- [ ] Send to the address from https://www.mail-tester.com and score 9/10 or better.
- [ ] Mail to `hello@` and `postmaster@` lands in `brent@`.
- [ ] Mail to a made-up address (`zzz@connor.works`) bounces, unless you chose a catch-all.
- [ ] Every app password and the 2FA backup codes are saved in the password manager.

Send a test notify email from a child app:

ssh into the service

`railway ssh --service meridian-underground`

Set the path so we have access to Node and then send the test email

```
export PATH=/mise/installs/node/26.13.1/bin:$PATH
node -e 'fetch(process.env.MAIN_SITE_URL + "/api/notify", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.NOTIFY_API_KEY }, body: JSON.stringify({ app: "meridian-underground", subject: "Test", text: "Sent from the meridian-underground container" }) }).then(async (r) => console.log(r.status, await r.text()))'
```

---

## Part 2: App email (Resend)

The apps send through Resend: `/api/notify` today (`ARCHITECTURE.md` §12), and later mail to users such as RSVP confirmations. Setup is in `DEPLOY.md` §1.9. How it fits with Purelymail:

- **Resend's DNS records don't clash with Purelymail's.** Resend adds a DKIM TXT at `resend._domainkey`, plus CNAMEs on the `send` and `rsend` subdomains for bounces (older Resend domains use an MX and an SPF TXT on `send` instead). Leave the root SPF alone: it only lists Purelymail, and Resend's mail passes DMARC through its own DKIM signature and its `send.connor.works` SPF.
- **Keep Resend sending-only.** Leave its inbound ("receiving") feature off, because it needs the root MX.
- **Sender addresses:** send from addresses that exist in Purelymail (`notify@`, `hello@`), or set a `reply_to` that does. Otherwise a user who hits Reply gets a bounce.
- **Use one API key per app,** with **Sending access** and limited to the `connor.works` domain. That way a leaked key can only send mail and can be revoked without touching the other apps.
- **Watch the free limits:** 100 emails a day and 3,000 a month, counted per recipient. Admin notifications won't come close. If an app starts sending to many users, check the Resend dashboard's usage before launch. The next tier is $20/month.

---

## Part 3: Maintenance

Once set up, email needs very little attention. Calendar reminders for the yearly items are worth setting.

### Yearly

- **Renew the domain at Namecheap.** This matters most: if `connor.works` lapses, mail stops arriving and anyone who registers the domain could receive your mail. Turn on **auto-renew** and keep the card on file current.
- **Renew Purelymail.** It's billed yearly, so keep the payment method current and watch for the renewal email. If it lapses, mail stops being delivered.
- **Review app passwords** (Purelymail account settings). Revoke ones for devices you no longer use.
- **Review Resend API keys.** Delete keys for apps that no longer exist.
- **Back up the mailbox** (below).

### Monthly, for the first few months; quarterly after

- **Check the DMARC dashboard** in Cloudflare. Look for legitimate sources that fail (fix their DNS) and for unknown sources sending as connor.works (that's spoofing, which `p=quarantine` or `p=reject` stops).
- **Check the spam folder** for real mail that was misfiled, and adjust filters.

### When something changes

| Change | What to do |
|---|---|
| A new service needs to send as `@connor.works` (newsletter tool, form service, …) | Prefer a subdomain (e.g. `news.connor.works`) so it can't hurt the main domain's reputation. If it must use the root, add its `include:` to the **one** root SPF record (at most 10 DNS lookups in total) and add its DKIM records. Watch DMARC reports before relying on it. |
| A new person needs an address | Purelymail → Users → Add. Free. |
| Lost or replaced device | Revoke that device's app password, then create a new one for the new device. |
| Rotating a Resend key | Create the new key, update the variable on the Railway service and deploy (`DEPLOY.md` §3.5), then delete the old key. |
| Editing DNS in Cloudflare | Don't touch the mail records unless you mean to. Mail records are never proxied (orange cloud). |

### Backups

Purelymail stores mail redundantly, but that protects against their hardware failing, not against you deleting something or the account lapsing. Once a year, download a copy over IMAP:

- **Thunderbird:** add the account, right-click each folder → *Properties → Synchronization → Download*. Then copy Thunderbird's profile folder to backup storage. Or
- **Command line:** `brew install isync`, then use `mbsync` with the IMAP settings from 1.5. This keeps a plain-files Maildir copy you can update incrementally.

---

## Part 4: Reference

### 4.1 Full mail DNS for connor.works

The complete set of mail records when everything in this guide is set up. Values in `<>` come from the provider's dashboard.

| Type | Name | Value | Owner |
|---|---|---|---|
| MX | `@` | `mailserver.purelymail.com` (50) | Purelymail |
| TXT | `@` | `v=spf1 include:_spf.purelymail.com ~all` | Purelymail |
| TXT | `@` | `purelymail_ownership_proof=<…>` | Purelymail |
| CNAME | `purelymail1._domainkey` | `key1.dkimroot.purelymail.com` | Purelymail |
| CNAME | `purelymail2._domainkey` | `key2.dkimroot.purelymail.com` | Purelymail |
| CNAME | `purelymail3._domainkey` | `key3.dkimroot.purelymail.com` | Purelymail |
| TXT | `resend._domainkey` | `<DKIM key from Resend>` | Resend |
| CNAME | `send` | `<target from Resend>` | Resend |
| CNAME | `rsend` | `<target from Resend>` | Resend |
| TXT | `_dmarc` | `v=DMARC1; p=<none→quarantine→reject>; rua=mailto:<…>` | You |

All DNS only. Domains added to Resend before about August 2026 have an MX and a TXT on `send` instead of the two CNAMEs.

### 4.2 Troubleshooting

| Symptom | Likely cause | Check |
|---|---|---|
| Mail to `@connor.works` bounces or never arrives | MX missing or wrong, or the domain isn't verified in Purelymail | `dig MX connor.works +short`; Purelymail → Domains shows the domain as verified |
| Mail to one address bounces | No user or routing rule for it | Purelymail → Users and Routing |
| A user's mailbox is empty but mail "was delivered" | A routing rule for that address overrides the mailbox | Purelymail → Routing |
| Sent mail goes to recipients' spam | SPF, DKIM or DMARC failing | Gmail **Show original**; mail-tester.com; DMARC dashboard |
| SPF fails for everything | Two SPF records at `@`, or more than 10 lookups | `dig TXT connor.works +short` should show exactly one `v=spf1` |
| DKIM fails | A DKIM CNAME is proxied (orange) or mistyped | `dig CNAME purelymail1._domainkey.connor.works +short` |
| A mail app won't log in | 2FA is on and it's using the account password | Use an app password with the IMAP and SMTP scopes |
| App emails stop sending | Resend daily or monthly limit, or a revoked key | Resend dashboard → Logs and Usage; the app's Railway logs |

### 4.3 Leaving Purelymail

Nothing here locks you in: the addresses belong to the domain, not the provider.

1. Set up the new provider and create the same mailboxes.
2. Copy the mail across over IMAP (the new provider's import tool, `imapsync`, or Thunderbird dragging folders between accounts).
3. In Cloudflare, swap the MX, root SPF and DKIM records for the new provider's. Leave Resend's records and `_dmarc` alone, apart from checking the DMARC reports afterwards.
4. Keep the Purelymail account for a week or two so mail still in transit to the old MX isn't lost, then cancel it.
