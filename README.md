# 📅 Scheduler — Calendly-Style Appointment App

A lean, working Calendly clone built with **PHP (Slim 4)** on the backend and **React 18** on the frontend. Built within a 4-5 hour timeframe, focused on the core scheduling loop.

---

## Live Demo Flow

1. Visit `/book/demo-host` → pick a date → pick a slot → enter details → booked ✅
2. Register at `/login` to get your own booking link
3. Manage bookings + availability at `/admin`

---

## Project Structure

```
calendly-app/
├── backend/          ← PHP / Slim 4 API
│   ├── public/
│   │   └── index.php              ← Single entry point
│   ├── src/
│   │   ├── Controllers/
│   │   │   ├── AuthController.php   ← Register / Login (JWT)
│   │   │   └── BookingController.php ← Slots, bookings, admin, availability
│   │   ├── Database/
│   │   │   └── Connection.php       ← PDO singleton (SQLite/MySQL)
│   │   ├── Middleware/
│   │   │   ├── AuthMiddleware.php   ← JWT validation
│   │   │   └── CorsMiddleware.php   ← CORS headers
│   │   └── Services/
│   │       ├── SlotService.php      ← Core slot generation algorithm
│   │       └── MailService.php      ← PHPMailer email notifications
│   ├── database/
│   │   └── schema.sql               ← Table definitions + seed data
│   ├── composer.json
│   └── .env.example
│
└── frontend/         ← React 18 / Vite
    ├── src/
    │   ├── App.jsx                  ← Router setup
    │   ├── main.jsx
    │   ├── components/
    │   │   ├── LandingPage.jsx      ← Hero / marketing page
    │   │   ├── Auth/
    │   │   │   └── LoginPage.jsx    ← Login + Register (unified)
    │   │   ├── Booking/
    │   │   │   └── BookingPage.jsx  ← Full booking flow (calendar → slots → form → confirmation)
    │   │   └── Admin/
    │   │       └── AdminPage.jsx    ← Booking list + availability editor
    │   ├── hooks/
    │   │   └── useAuth.js           ← Auth context
    │   └── services/
    │       └── api.js               ← Axios API client
    ├── index.html
    ├── package.json
    └── vite.config.js
```

---

## Installation & Setup

### Prerequisites
- PHP 8.1+ with `ext-pdo`, `ext-sqlite3` (or MySQL)
- Composer
- Node.js 18+
- npm

---

### Backend

```bash
cd backend

# 1. Install dependencies
composer install

# 2. Configure environment
cp .env.example .env
# Edit .env — at minimum, set JWT_SECRET to something random

# 3. Create the database directory
mkdir -p database
# SQLite database is created automatically on first request
# (schema.sql is executed, demo host is seeded)

# 4. Start the server
composer start
# → API listening on http://localhost:8000
```

**MySQL instead of SQLite:**
```env
DB_DRIVER=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=calendly_clone
DB_USER=root
DB_PASS=
```
Then create the DB manually and run `schema.sql`:
```bash
mysql -u root -e "CREATE DATABASE calendly_clone"
mysql -u root calendly_clone < database/schema.sql
```

---

### Frontend

```bash
cd frontend

# 1. Install dependencies
npm install

# 2. Start development server
npm run dev
# → http://localhost:5173

# 3. Build for production
npm run build
```

The Vite dev server proxies `/api/*` to `http://localhost:8000` automatically.

---

## Default Demo Credentials

| Role | Email | Password |
|------|-------|----------|
| Host | `admin@demo.com` | `password` |

Booking link: `http://localhost:5173/book/demo-host`

---

## API Reference

### Public Endpoints

| Method | URL | Description |
|--------|-----|-------------|
| `POST` | `/api/auth/register` | Create account |
| `POST` | `/api/auth/login` | Login → get JWT |
| `GET` | `/api/hosts/{slug}/slots?from=&to=` | Available slots |
| `POST` | `/api/hosts/{slug}/bookings` | Create booking |
| `POST` | `/api/bookings/{id}/cancel?token=` | Cancel booking |
| `GET` | `/api/health` | Health check |

### Protected Endpoints (JWT Bearer Token)

| Method | URL | Description |
|--------|-----|-------------|
| `GET` | `/api/admin/bookings` | List host's bookings |
| `GET` | `/api/admin/availability` | Get availability rules |
| `PUT` | `/api/admin/availability` | Save availability rules |

#### Example: Get Slots
```bash
curl "http://localhost:8000/api/hosts/demo-host/slots?from=2024-03-01&to=2024-03-31"
```

Response:
```json
{
  "host": { "name": "Demo Host", "slug": "demo-host" },
  "timezone": "America/New_York",
  "slots": [
    { "start": "2024-03-04 09:00:00", "end": "2024-03-04 09:30:00", "available": true },
    { "start": "2024-03-04 09:30:00", "end": "2024-03-04 10:00:00", "available": false }
  ]
}
```

#### Example: Create Booking
```bash
curl -X POST "http://localhost:8000/api/hosts/demo-host/bookings" \
  -H "Content-Type: application/json" \
  -d '{
    "guest_name": "Alice Smith",
    "guest_email": "alice@example.com",
    "guest_notes": "Looking forward to it!",
    "slot_start": "2024-03-04 09:00:00"
  }'
```

Response:
```json
{
  "success": true,
  "booking": {
    "id": 1,
    "slot_start": "2024-03-04 09:00:00",
    "slot_end":   "2024-03-04 09:30:00",
    "guest_name": "Alice Smith",
    "host_name":  "Demo Host",
    "cancel_url": "http://localhost:8000/api/bookings/1/cancel?token=abc123..."
  }
}
```

---

## Data Model Design

### ER Diagram (Plain Description)

```
users ─────────────────────────────────────────────────────────┐
│ id (PK)                                                       │
│ name, email (UNIQUE), password (bcrypt), slug (UNIQUE)       │
│ timezone, created_at                                          │
└───────────────────┬────────────────────────────────┬─────────┘
                    │ 1:N                             │ 1:N
                    ▼                                 ▼
     availability_rules                         bookings
     │ id (PK)                                 │ id (PK)
     │ user_id (FK → users)                   │ host_id (FK → users)
     │ day_of_week (0–6)                      │ guest_name, guest_email
     │ start_time, end_time                   │ guest_notes
     │ is_active                              │ slot_start (UTC datetime)
     └───────────────                         │ slot_end   (UTC datetime)
                                              │ duration_mins (30)
     blocked_dates                            │ status (confirmed/cancelled)
     │ id (PK)                                │ cancel_token (UNIQUE random)
     │ user_id (FK → users)                   │ UNIQUE(host_id, slot_start) ← KEY
     │ blocked_date (YYYY-MM-DD)              └──────────────────────────────
     │ reason
     │ UNIQUE(user_id, blocked_date)
     └───────────────
```

### Key Design Decisions

**1. `UNIQUE(host_id, slot_start)` on bookings**
This is the primary anti-double-booking guard. Even in a race condition where two guests submit simultaneously, only one INSERT can win at the database level. The `409 Conflict` response is generated from a caught `PDOException` with UNIQUE violation code.

**2. All times stored in UTC**
`slot_start` / `slot_end` are always UTC. The frontend converts to the visitor's local timezone using `Date.toLocaleTimeString()` — no timezone math on the server.

**3. Slot generation is computed, not stored**
Available slots are computed on every GET request from `availability_rules` minus `blocked_dates` minus confirmed `bookings`. This means the source of truth is always live — no stale slot records.

**4. `cancel_token` for self-service cancellation**
A random 48-char hex token is stored with each booking. The guest gets a cancel link in their confirmation email that doesn't require login — exactly like Calendly.

**5. `availability_rules` vs `blocked_dates`**
Recurring patterns (Mon–Fri 9-5) live in `availability_rules`. One-off overrides (public holidays, vacations) go in `blocked_dates`. This separation keeps the common case (adding a recurring schedule) simple.

---

## AI Tools & Libraries Used

| Tool / Library | Why |
|---|---|
| **Claude AI** | Scaffolding architecture decisions, generating boilerplate, code review |
| **Slim 4** | Lightweight PHP micro-framework — perfect for a clean JSON API without Laravel overhead |
| **firebase/php-jwt** | Industry-standard JWT for stateless auth |
| **PHPMailer** | Reliable SMTP email sending with good error handling |
| **PDO + SQLite** | Zero-config SQL for development; swap to MySQL for prod with one env var |
| **React 18** | Hooks + functional components = clean state management for multi-step booking flow |
| **React Router v6** | Client-side routing for SPA feel |
| **date-fns** | Immutable date utilities — ideal for calendar grid generation without moment.js bloat |
| **Axios** | HTTP client with interceptors for clean JWT attachment |
| **Lucide React** | Lightweight, consistent icon set |
| **Vite** | Instant HMR dev server with built-in API proxy |

---

## UX Decisions

**Minimal-click booking flow:** Calendar → click day → click slot → click "Confirm →" → fill form → submit. 5 clicks max before you're done.

**State machine, not conditional soup:** The booking page uses a `step` variable (`'calendar' → 'slots' → 'form' → 'confirmed'`) so the UI progression is always predictable and easy to extend.

**Booked slots shown (not hidden):** Unavailable slots are shown greyed-out rather than hidden — users can see demand and know the calendar is live.

**Optimistic error for 409 conflicts:** If two users race for the same slot, the loser gets a clear message and is sent back to pick again — no silent failures.

**Timezone-aware display:** Slots are stored in UTC, displayed in the visitor's local timezone using the browser's `Intl` API. No server-side timezone math required.

---

## Trade-offs (Time Constraints)

| What | Chosen shortcut | Production alternative |
|------|-----------------|------------------------|
| Real-time updates | None (load once) | WebSockets or polling |
| Slot length | Fixed 30 min | Configurable per event type |
| No-show tracking | Status column exists, not used | Webhook / no-show flow |
| Google Calendar sync | Not included | OAuth + GCal API |
| Tests | Manual only | PHPUnit + Vitest |
| Rate limiting | None | Redis + sliding window |
| Image/avatar | Letter avatars | Gravatar / upload |

---

## Commit Strategy (Recommended)

```
feat: initial project structure
feat(db): schema + seed data  
feat(backend): auth register/login with JWT
feat(backend): slot service + GET /slots
feat(backend): POST /bookings with double-book prevention
feat(backend): admin routes (bookings, availability)
feat(frontend): vite setup + routing
feat(frontend): landing page
feat(frontend): login/register page
feat(frontend): booking calendar + slot picker
feat(frontend): booking form + confirmation screen
feat(frontend): admin dashboard (bookings + availability editor)
feat(mail): email notifications via PHPMailer
docs: README + data model explanation
```
