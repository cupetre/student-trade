# Sidro / Anchor — notes for Claude

A platform for students in Slovenia: Marketplace, Housing, Settle In (guides, cost of living) and Services.
The name follows the language: **Sidro** in Slovenian, **Anchor** in English (`client/src/lib/brand.js`).
The repo folder and some old names still say StudentTrade / Kampus.

Read `DESIGN.md` before UI work (colours, components, navigation, roles, change log).
`HANDOFF.md` lists what is half-built right now: read it first when you pick up work.

## Stack and commands

- `client/`: React 19 + Vite + react-router 7. Plain CSS per page, no UI library.
  - `npm run dev`, `npm run lint` (must stay clean), `npm run build`
- `server/`: Express 5 + Prisma 6 + Postgres, socket.io for messages. JWT auth.
  - `npm run dev`, `npm test` (node --test; tests use `tests/fakePrisma.js`, no database needed)
  - Schema changes: edit `prisma/schema.prisma`, then `npx prisma db push` and `npx prisma generate`, and make `db/schema.sql`
    again (the command is at its top). Never `db push` a database that still has `ListingItem`: run `node scripts/move-to-posts.js` first,
    or everything people posted is deleted.
- `docker-compose.yml` runs the local Postgres.
- Hosting plan: Hetzner cloud (small regular plan), not set up yet.

## Accounts (one place: `server/lib/accounts.js`, client: `client/src/lib/useCurrentUser.js`)

- `student` — signed up with a university email. Uses Marketplace, Housing, Settle In, Services.
- `member` — anyone else, any email. Turns on what they use Sidro for:
  - "Rent out places" and "Offer services" are one `MemberUse` row each (waiting / approved / rejected; an admin approves).
    The pages still get them as `landlord_status` and `provider_status` (pending / approved / rejected).
  - Always use the helpers (`isMember`, `hostsPlaces`, `approvedHost`, `approvedProvider`, `offersServices`). The old role `landlord` is gone.
- "Continue with Google" is for members only, never students (`server/lib/googleLogin.js`). Those accounts may have no password:
  check `hashedpassword` before comparing. The button needs `GOOGLE_CLIENT_ID` in `server/.env`.
- `admin` — the owner. Services offered by an admin show as "By Sidro" / "By Anchor".
- Blocked (`User.blocked_at`): can't log in, every request is refused (`server/lib/session.js`) and their posts are hidden. Lists of posts
  must include `OWNER_NOT_BLOCKED`.
- Marketplace and Settle In are for students only (`StudentOnly` guard). Housing is for students and
  members who rent out places (`HostsOrStudents`). Services are open to every account.

## Posts (`server/lib/posts.js`)

- A marketplace item, a place and a service are all a row in `Post` (title, price, city, status, owner, photos, likes, reports, chat topics)
  plus one details row: `MarketDetails`, `HousingDetails` or `ServiceDetails`. `flatPost` puts them together, `splitPost` takes them apart.
- The database stores one set of words (waiting, live, paused, done, rejected, removed, archived). Each page keeps its own
  (`available`, `active`, `pending_review`, `sold`, `filled`): translate with `pageStatus` / `storedStatus`.
- Ids are shared: always ask for the `type` too, so `/housing/12` can't open a desk.

## Admin page (`/admin`, `server/lib/adminRules.js`)

- To review · Reports · People · Content (guides and cost numbers) · History. Every address under `/api/admin` is behind `requireAdmin`.
- Every decision is saved in the same transaction as its `AdminAction` row, which is never changed or deleted.
- Rejecting, removing and blocking need a reason. Owners see the one on their post or approval; only admins see why someone is blocked.
- Admins never see private chats, and accounts can't be deleted from here.

## Services rules (`server/lib/serviceRules.js`)

- Kinds on every card: `sidro` (admin), `student`, `professional` (member with an approved provider profile).
- Every new service is reviewed by an admin. Members' services only show once their provider profile is approved.
- "Certified translation" only for court interpreters: the admin checks the Ministry of Justice register and gives the `court_interpreter` badge.
- Not offered on purpose: doing someone's exam, assignment or graded project (tutoring is fine), and health
  services (massage, chiropractic …) until we know what proof of qualification to ask for.
- Guests see services without students' names. Any logged-in account can message a provider (opens a chat with a topic).
- Sidro takes no part in payments.

## Conventions

- **Language.** Every visible text goes through `const t = useT()` with the English text as the key.
  Slovenian goes in `client/src/lib/sl.js` (formal "vi"; plural forms as functions; server messages matched by `patterns`).
  Add the Slovenian line in the same change as the English text. Auth pages use `Pages/authCopy.js` instead.
- **CSS prefixes:** `hs-` housing/shared app, `si-` Settle In, `sv-` Services, `sp-` profiles, `ad-` admin, `auth-` login/sign-up.
  Colours only from the tokens in `client/src/index.css` (`--c-*`), plus `--radius*`, `--page-max`, `--page-pad`.
- Comments explain *why* in plain English, short. Keep files the way they are written (CRLF line endings on Windows are fine).
- Keep server rules in pure functions in `server/lib/*` and test them in `server/tests/`.
- Lint the client and run the server tests before saying something is done.

## Working with the owner (Hristijan)

- Don't take screenshots after every style change; only when asked.
- Don't commit or push unless asked. Don't delete files without asking.
- Never reuse the dev database password that was once committed in the public repo; secrets live in `.env` (git-ignored).
- Plans and product docs live in the claude.ai project "Student Trade" (Settle In plan, Hetzner checklist);
  code decisions go in `DESIGN.md` (change log at the bottom).
