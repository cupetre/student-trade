# Handoff — member accounts and Services (9 Dec 2026)

Where the work stands, so the next session can pick it up. Delete this file once everything below is done
and `DESIGN.md` is updated.

## The decision

Instead of separate "landlord" and "service provider" accounts, there is **one non-student account type, `member`**.
A member turns on what they use Sidro for: **Rent out places** and/or **Offer services**. Each needs an admin's
approval once. Old `landlord` accounts keep working as members who rent out places. See `CLAUDE.md` → Accounts.

Services moved out of Settle In and became their own platform at **`/services`** (API: `/api/services`),
open to students, members (professionals) and Sidro itself.

## First steps on your computer

1. `cd server && npx prisma db push && npx prisma generate` — adds the `ProviderProfile` table.
2. Optional, to tidy old accounts: `UPDATE "User" SET role = 'member' WHERE role = 'landlord';`
   (not needed: every check treats both the same).
3. `cd server && npm test` → 119 tests should pass. `cd client && npm run lint && npm run build`.
4. Commit this state before starting the next part.

## Done (server — complete and tested)

- `server/lib/accounts.js` — account kinds and helpers.
- `prisma/schema.prisma` — `ProviderProfile` (display name, headline, about, provider_type individual / sole_trader /
  company, registration_number, website, city, languages, status, reviewed_at).
- Users: `POST /api/users/register-member` `{ fullname, email, phone, password, uses: ['housing','services'] }`
  (`/register-landlord` is an alias that defaults to housing); `PUT /api/users/me/uses { housing, services }`
  turns more on later; the profile answer now includes `provider_status`.
- Housing: members need "rent out places" turned on and approved to post (`postingProblem`).
- Services, `server/routes/serviceRoutes.js`:
  - `GET /api/services?by=sidro|student|professional&category=&q=&language=&city=&online=1&sort=newest|price_asc|price_desc&page=`
    → `{ services, featured, total, page, pages }` (`featured` = Sidro's own, on the first unfiltered page)
  - `GET /api/services/mine` → `{ services, provider_status, needs_approval }`
  - `GET/PUT /api/services/profile/me` — the provider profile (members' changes to name/type/registration number go back to review)
  - `GET /api/services/providers/:id` — a provider's page with their live services
  - `POST /api/services/providers/:id/contact { message }` and `POST /api/services/:id/contact { message }` → `{ chat_id }`
  - `GET /:id`, `POST /`, `PUT /:id`, `PATCH /:id/status`, `DELETE /:id`
  - Admin: `GET /api/services/admin/services`, `PATCH /api/services/admin/services/:id { status, badge }`,
    `GET /api/services/admin/providers`, `PATCH /api/services/admin/providers/:userId { status }`
- Tests: `tests/services.test.js`, `tests/members.test.js`.

## Done (client)

- Nav, footer, route guards and housing pages use the member helpers (`isMember`, `hostsPlaces`, `offersServices`, `homeFor`).
  The platform switch shows Services; members start at `/housing/mine` (if they host) or `/services`.
- Public profiles (`/users/:id`) show a person's services.
- Started the new Services folder `client/src/Pages/services/`: `serviceOptions.js` (categories incl. "Coding and IT",
  kinds, provider types, sorts), `ServiceIcon.jsx` (one icon per category), `ServiceBits.jsx` (`ServiceCard` with the
  kind tag, `KindTag`, `ProviderLine`, `InterpreterBadge`), `Services.css` (`sv-` classes).

## Interim (works, but is the old look)

`/services`, `/services/:id`, `/services/new`, `/services/mine`, `/services/:id/edit` show the **older Settle In
service pages** (`client/src/Pages/settle/Service*.jsx`), now pointed at `/api/services` and open to members.
`/services/profile` and `/services/providers/:id` redirect to `/services` until they're built.
Members can't turn on "Offer services" from the app yet (no UI for it), so for now only students and the admin can offer.

## To do (in this order)

1. **Services browse page** (`Pages/services/ServicesPage.jsx`, replaces the old one in `main.jsx`):
   - Left sidebar of filters on desktop, a "Filters" button that opens them on phones:
     Offered by (Everyone / By Sidro / Students / Professionals), category list with icons, language, city + "Include online".
   - Big search box on top, result count, sort select, pager. Filters live in the address (`?category=&q=…`), like the old page.
   - A dark "By Sidro" band with `featured` on top of the first unfiltered page.
   - Cards: `ServiceCard` from `ServiceBits.jsx` in a `.sv-grid`.
2. **Service page** and **form** in `Pages/services/` (port the old ones): show `KindTag` and the provider with a link to
   their provider page; message box for every logged-in account; form hints say no graded work for others; when the
   API answers `code: 'NOT_A_PROVIDER'`, send the person to the provider profile editor instead of showing the error.
3. **My services** — show `provider_status` (waiting / approved / not approved) at the top for members.
4. **Provider profile editor** `/services/profile` (`PUT /api/services/profile/me`): offering as (individual / sole trader /
   company), business name + registration number for businesses, headline, about, website, city, languages; explain that
   members are checked once before their services show.
5. **Provider page** `/services/providers/:id`: header (picture, name, kind tag, headline, type, city, languages, website),
   about, their services, a message form → `POST /api/services/providers/:id/contact` → `/chatpage?chatId=`.
6. **Member sign-up** — rework `Pages/LandlordRegisterPage.jsx` into "Not a student? Create an account" with two
   checkboxes, "Rent out places" and "Offer services" (at least one), posting to `/api/users/register-member` with `uses`.
   Update the texts in `Pages/authCopy.js` (SL and EN) and the role tabs in `components/AuthShell.jsx`.
7. **My profile** (`Pages/ProfilePage.jsx`): a "What you use Sidro for" card with `id="uses"` for members, buttons that call
   `PUT /api/users/me/uses`, and status tags (waiting / approved) for each. The nav already links to `/profilepage#uses`.
8. **Admin** (`Pages/settle/SettleAdminPage.jsx`): a "Providers to review" section from `/api/services/admin/providers` —
   business name, type, registration number (to look up in the business register), email, approve / reject.
9. Remove the Services tab from `Pages/settle/SettleLayout.jsx` and the old `Pages/settle/Service*.jsx` + `serviceOptions.js`
   once nothing imports them (ask before deleting).
10. Slovenian lines in `lib/sl.js` for every new text; add titles in `components/RouteTitle.jsx`.
11. Update `DESIGN.md` (section 5 Navigation and roles, the change log) and click through as a guest, a student,
    a member and the admin.

## Still open (product)

- A new name for "Settle In" (ideas so far: Pristan / Harbour, Kompas / Compass, Luka / Port).
- Faculty boards with notes and file sharing, student discounts, events — planned, not started.
- Študentski boni: don't scrape the app; ask ŠOU / MGDS, make a public-information request, or link out.
