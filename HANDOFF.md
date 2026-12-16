# Handoff — member accounts and Services (9 Dec 2026)

Where the work stands, so the next session can pick it up. Delete this file once everything below is done
and `DESIGN.md` is updated.

## Done on 16 December 2026: shared posts and the admin page

Marketplace, housing and services share one `Post` table, and `/admin` is built (see `CLAUDE.md` → Posts, Admin page;
`Sidro Data Model.html` has the diagram). The local database was moved with `node scripts/move-to-posts.js`; a backup from right before
is outside the repo (never commit a backup: the repo is public). Going back = restore that backup **and** the code before this change.

**Any other copy of the database** (another computer) must run `node scripts/move-to-posts.js` before starting this code,
never `npx prisma db push` first: that would delete everything people posted.

Where the notes below say `landlord_status`, `ProviderProfile.status`, "Editor" or `/api/services/admin/…`, that is how it was before this change.

Left over:
- Only marketplace items have a Report button. Places, services and profiles need one.
- Nobody gets an email when they're approved, rejected or blocked; they see it on the site.

## The decision

Instead of separate "landlord" and "service provider" accounts, there is **one non-student account type, `member`**.
A member turns on what they use Sidro for: **Rent out places** and/or **Offer services**. Each needs an admin's
approval once. Old `landlord` accounts keep working as members who rent out places. See `CLAUDE.md` → Accounts.

Services moved out of Settle In and became their own platform at **`/services`** (API: `/api/services`),
open to students, members (professionals) and Sidro itself.

## First steps on your computer

1. `cd server && node scripts/move-to-posts.js && npx prisma generate`.
2. `cd server && npm test` → 139 tests should pass. `cd client && npm run lint && npm run build`.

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

## Done on 14 Dec 2026 (client)

`npx prisma db push` was run on the local Docker database (it only added `ProviderProfile`). Everything from the
old to-do list is built:
- `Pages/services/`: `ServicesPage` (filter sidebar, search, sort, "By Sidro" band, pager), `ServicePage`, `ServiceFormPage`
  (members without a filled-in provider profile, and `NOT_A_PROVIDER` answers, go to the profile first), `MyServicesPage`
  (provider status on top), `ProviderProfilePage` (`/services/profile`), `ProviderPage` (`/services/providers/:id`),
  `ServicesLayout`. Old `/settle-in/services/…` addresses redirect (`SettleServicesRedirect`), filters kept.
- Member sign-up (`LandlordRegisterPage.jsx`): "Not a student? Create an account" with Rent out places / Offer services
  (`?for=services` ticks services), posts to `/api/users/register-member`. Texts in `authCopy.js`, tab "Not a student".
- My profile: "What you use Sidro for" card (`#uses`), My services link; members who don't host see "Member".
- Editor: "Providers to review" (AJPES link for businesses; Approve is off until the profile is filled in).
- Settle In tab row has no Services tab. Slovenian lines, tab titles and `DESIGN.md` updated.
- Clicked through as a guest and as a member (sign-up → provider profile → offer → My services → turn on housing).
  **Not clicked through as a student or as the admin** (no test accounts for those): the admin review screens
  are untested in the browser.
- A test member `sv-test-provider@example.test` (id 9, confirmed by hand in the database) with one pending test service
  is in the local database: use it to try approving as the admin, then delete it.

## To do

The old Settle In service pages, `settle/serviceOptions.js` and the styles only they used were deleted (14 Dec).

1. Click through as a student and as the admin (approve the test member and its service, then delete the test account).
2. Then delete this file.

## Still open (product)

- A new name for "Settle In" (ideas so far: Pristan / Harbour, Kompas / Compass, Luka / Port).
- Faculty boards with notes and file sharing, student discounts, events — planned, not started.
- Študentski boni: don't scrape the app; ask ŠOU / MGDS, make a public-information request, or link out.
