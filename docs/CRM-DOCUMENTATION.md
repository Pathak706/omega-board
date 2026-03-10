# OmegaBoard CRM Module Documentation

A comprehensive Investment CRM & Operations platform built for Mudra Capital. This module adds dedicated CRM capabilities (Contacts, Companies, Deals, Pipeline) on top of OmegaBoard's project management foundation.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Tech Stack](#tech-stack)
3. [Database Schema](#database-schema)
4. [API Endpoints](#api-endpoints)
5. [Frontend Pages](#frontend-pages)
6. [Screenshots](#screenshots)
7. [Seed Data](#seed-data)
8. [Development Setup](#development-setup)

---

## Architecture Overview

```
frontend/          React 18 + Vite + TailwindCSS
  src/
    pages/         CRM page components
    services/      API client modules (axios)
    components/    Shared layout & UI components
    store/         Zustand auth store

backend/           Node.js + Express + TypeScript
  src/
    modules/       Feature modules (contacts, companies, deals)
      contacts/    routes.ts, controller.ts, service.ts
      companies/   routes.ts, controller.ts, service.ts
      deals/       routes.ts, controller.ts, service.ts
    config/        Database (Prisma), env
    middleware/     Auth (JWT), validation (Zod)
    utils/         Response helpers, errors

backend/prisma/    PostgreSQL schema + migrations
```

Each backend module follows the same pattern:
- **routes.ts** - Express router with Zod validation middleware
- **controller.ts** - Request handling with `asyncHandler`, response via `sendSuccess`/`sendPaginated`
- **service.ts** - Business logic with Prisma queries

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, TypeScript, Vite, TailwindCSS |
| State | Zustand (auth), React local state |
| Routing | React Router v6 |
| Icons | lucide-react |
| Notifications | react-hot-toast |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL (Docker, port 5435) |
| ORM | Prisma |
| Validation | Zod |
| Auth | JWT (access + refresh tokens) |
| IDs | CUID (not UUID) |

---

## Database Schema

### Enums

| Enum | Values |
|------|--------|
| `ContactType` | INVESTOR, FOUNDER, PARTNER, ADVISOR, LP_CONTACT, OTHER |
| `ContactStatus` | ACTIVE, INACTIVE, PROSPECT, CHURNED |
| `LeadSource` | REFERRAL, WEBSITE, CONFERENCE, COLD_OUTREACH, INBOUND, NETWORK, OTHER |
| `CompanyType` | PORTFOLIO_COMPANY, LP, CO_INVESTOR, FUND_ENTITY, SERVICE_PROVIDER, OTHER |
| `CompanyStage` | PRE_SEED, SEED, SERIES_A, SERIES_B, SERIES_C, GROWTH, PRE_IPO, PUBLIC, ACQUIRED, DEFUNCT |
| `DealStage` | SOURCING, SCREENING, DUE_DILIGENCE, IC_REVIEW, TERM_SHEET, NEGOTIATION, CLOSING, CLOSED_WON, CLOSED_LOST, ON_HOLD |
| `DealType` | INVESTMENT, FUNDRAISING, CO_INVESTMENT, SECONDARY, EXIT |

### Models

#### Contact
| Field | Type | Description |
|-------|------|-------------|
| id | String (CUID) | Primary key |
| firstName, lastName | String | Contact name |
| email | String? | Email (unique per workspace) |
| phone | String? | Phone number |
| title | String? | Job title |
| type | ContactType | INVESTOR, FOUNDER, etc. |
| status | ContactStatus | ACTIVE, INACTIVE, etc. |
| source | LeadSource? | How they were sourced |
| leadScore | Int | 0-100 score |
| companyId | String? | FK to Company |
| ownerId | String? | FK to User (assigned owner) |
| tags | String[] | Freeform tags |
| customFields | Json | Arbitrary key-value data |
| linkedinUrl | String? | LinkedIn profile URL |
| notes | String? | Free text notes |

**Relations:** company (Company), owner (User), activities (CrmActivity[]), dealContacts (DealContact[])

#### Company
| Field | Type | Description |
|-------|------|-------------|
| id | String (CUID) | Primary key |
| name | String | Company name |
| type | CompanyType | PORTFOLIO_COMPANY, LP, etc. |
| stage | CompanyStage? | Funding stage |
| industry | String? | Industry vertical |
| website | String? | Website URL |
| description | String? | About the company |
| headquarters | String? | Location |
| employeeCount | Int? | Headcount |
| totalFunding | Float? | Total funding raised |
| lastRoundSize | Float? | Most recent round size |
| valuation | Float? | Current valuation |
| ownershipPct | Float? | Fund's ownership percentage |
| commitmentAmount | Float? | LP commitment amount |
| calledAmount | Float? | Capital called from LP |
| tags | String[] | Freeform tags |

**Relations:** contacts (Contact[]), deals (Deal[])

#### Deal
| Field | Type | Description |
|-------|------|-------------|
| id | String (CUID) | Primary key |
| name | String | Deal name |
| type | DealType | INVESTMENT, FUNDRAISING, etc. |
| stage | DealStage | Pipeline stage |
| value | Float? | Deal value in USD |
| probability | Int | 0-100 win probability |
| expectedClose | DateTime? | Target close date |
| actualClose | DateTime? | Actual close date |
| description | String? | Deal description |
| instrument | String? | Investment instrument |
| leadInvestor | String? | Lead investor name |
| boardSeat | Boolean | Whether fund gets board seat |
| companyId | String? | FK to Company |
| lostReason | String? | Why deal was lost |
| tags | String[] | Freeform tags |

**Relations:** company (Company), dealContacts (DealContact[]), stageHistory (DealStageHistory[])

#### DealContact (Junction)
| Field | Type | Description |
|-------|------|-------------|
| dealId | String | FK to Deal |
| contactId | String | FK to Contact |
| role | String? | Contact's role in the deal |

#### DealStageHistory
| Field | Type | Description |
|-------|------|-------------|
| dealId | String | FK to Deal |
| fromStage | DealStage? | Previous stage |
| toStage | DealStage | New stage |
| changedById | String | FK to User who changed it |
| notes | String? | Reason for change |

---

## API Endpoints

All endpoints require `Authorization: Bearer <token>` header.

### Auth

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/auth/login` | Login, returns JWT tokens |
| POST | `/api/v1/auth/refresh` | Refresh access token |

### Contacts

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/contacts/workspace/:workspaceId` | List contacts (paginated, filterable) |
| POST | `/api/v1/contacts/workspace/:workspaceId` | Create contact |
| GET | `/api/v1/contacts/:id` | Get contact detail |
| PATCH | `/api/v1/contacts/:id` | Update contact |
| DELETE | `/api/v1/contacts/:id` | Soft delete contact |

**List Filters:** `search`, `type`, `status`, `companyId`, `ownerId`, `tags`, `page`, `limit`

### Companies

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/companies/workspace/:workspaceId` | List companies (paginated, filterable) |
| POST | `/api/v1/companies/workspace/:workspaceId` | Create company |
| GET | `/api/v1/companies/:id` | Get company detail |
| PATCH | `/api/v1/companies/:id` | Update company |
| DELETE | `/api/v1/companies/:id` | Soft delete company |

**List Filters:** `search`, `type`, `stage`, `page`, `limit`

### Deals

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/deals/workspace/:workspaceId` | List deals (paginated, filterable) |
| GET | `/api/v1/deals/workspace/:workspaceId/pipeline` | Pipeline data grouped by stage (with deals) |
| GET | `/api/v1/deals/workspace/:workspaceId/metrics` | Aggregated pipeline metrics |
| POST | `/api/v1/deals/workspace/:workspaceId` | Create deal |
| GET | `/api/v1/deals/:id` | Get deal detail |
| PATCH | `/api/v1/deals/:id` | Update deal |
| PATCH | `/api/v1/deals/:id/stage` | Update deal stage (creates history entry) |
| DELETE | `/api/v1/deals/:id` | Soft delete deal |
| POST | `/api/v1/deals/:id/contacts` | Link contact to deal |
| DELETE | `/api/v1/deals/:id/contacts/:contactId` | Unlink contact from deal |
| GET | `/api/v1/deals/:id/history` | Get stage change history |

**List Filters:** `search`, `stage`, `type`, `ownerId`, `companyId`, `page`, `limit`

### Response Formats

**Success (single entity):**
```json
{
  "success": true,
  "data": { ... }
}
```

**Success (paginated list):**
```json
{
  "success": true,
  "data": [ ... ],
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 42,
      "totalPages": 3
    }
  }
}
```

---

## Frontend Pages

### Navigation

The CRM module is accessible via the sidebar under the **CRM** section (emerald/green theme):
- Contacts
- Companies
- Deals
- Pipeline

### Routes

| Route | Component | Description |
|-------|-----------|-------------|
| `/crm/contacts` | ContactsListPage | Contacts table with search & filters |
| `/crm/contacts/:contactId` | ContactDetailPage | Contact profile with info cards |
| `/crm/companies` | CompaniesListPage | Companies table with type/stage filters |
| `/crm/companies/:companyId` | CompanyDetailPage | Company profile with financials |
| `/crm/deals` | DealsListPage | Deals table with stage/type badges |
| `/crm/deals/pipeline` | DealsPipelinePage | Kanban board grouped by stage |
| `/crm/deals/:dealId` | DealDetailPage | Deal detail with progress bar & history |

### Services

| File | Functions |
|------|-----------|
| `services/contacts.ts` | `list`, `get`, `create`, `update`, `delete` |
| `services/companies.ts` | `list`, `get`, `create`, `update`, `delete` |
| `services/deals.ts` | `list`, `get`, `create`, `update`, `delete`, `pipeline`, `metrics`, `updateStage`, `linkContact`, `unlinkContact`, `history` |

---

## Screenshots

### 1. Login Page
![Login Page](screenshots/01-login-page.png)

Clean login with gradient branding, email/password fields, and sign-in button.

---

### 2. Dashboard & Sidebar
![Dashboard & Sidebar](screenshots/02-dashboard-sidebar.png)

Main dashboard with the CRM sidebar navigation section showing Contacts, Companies, Deals, and Pipeline links.

---

### 3. Contacts List
![Contacts List](screenshots/03-contacts-list.png)

Contacts table with columns: Name (with email), Company, Type badge, Status badge, Lead Score, Owner, Actions. Features search bar, type filter, status filter, and "New Contact" button. Shows 15+ seeded contacts across all types (FOUNDER, INVESTOR, ADVISOR, LP_CONTACT, PARTNER) and statuses (ACTIVE, INACTIVE, PROSPECT, CHURNED).

---

### 4. Contact Detail
![Contact Detail](screenshots/04-contact-detail.png)

Contact profile page for **Arjun Mehta** (CEO & Co-Founder at NovaTech AI). Features:
- Header card with avatar initials, name, title, company link, FOUNDER/ACTIVE badges
- Contact Info section: email, phone, LinkedIn link, source, lead score progress bar (92/100)
- Details section: notes, tags (Technical, Serial Entrepreneur), created/updated dates
- Edit button opens modal form

---

### 5. Companies List
![Companies List](screenshots/05-companies-list.png)

Companies table with columns: Name, Type badge, Stage badge, Industry, Contacts count, Deals count. Features search, type filter, stage filter, and "New Company" button. Shows 11 seeded companies including portfolio companies, LPs, co-investors, fund entities, and service providers.

---

### 6. Company Detail
![Company Detail](screenshots/06-company-detail.png)

Company profile page showing:
- Header with name, type/stage badges, industry, website link
- Company Info: description, headquarters, employee count, founded year
- Financials: total funding, last round size, valuation, ownership percentage
- Related contacts and deals sections

---

### 7. Deals List
![Deals List](screenshots/07-deals-list.png)

Deals table with columns: Name, Company, Stage (color-coded badge), Type badge, Value (USD formatted), Probability (%), Expected Close date, Actions. Features search, stage filter (10 options), type filter (5 options), and "New Deal" button. Shows 14 seeded deals across all pipeline stages.

---

### 8. Deal Detail
![Deal Detail](screenshots/08-deal-detail.png)

Deal detail page for **FinStack Solutions - Series C Co-invest** showing:
- Header with deal name, company link (FinStack Solutions), TERM_SHEET/CO_INVESTMENT badges
- Stage progress bar (SOURCING through CLOSED_WON) with current stage highlighted
- Deal Info: value ($12,000,000), probability bar (70%), expected close date, instrument (Preferred Equity)
- Details: board seat (Yes), description, tags (Series C, FinTech, Co-invest)
- Contacts table with linked contacts and their roles
- Stage History timeline showing transitions with timestamps

---

### 9. Pipeline (Kanban)
![Pipeline Kanban](screenshots/09-pipeline-kanban.png)

Kanban board view with:
- Summary bar: Total Deals (14), Pipeline Value ($75,800,000), Avg Deal Size ($5,414,286)
- 10 color-coded stage columns: Sourcing (blue), Screening (indigo), Due Diligence (purple), IC Review (pink), Term Sheet (orange), Negotiation (amber), Closing (yellow), Closed Won (emerald), Closed Lost (red), On Hold (gray)
- Each column shows deal count badge and total value
- Deal cards display: name, company, value, probability, expected close date
- Left/right arrow buttons to move deals between stages

---

### 10. Pipeline (Wide View)
![Pipeline Wide](screenshots/10-pipeline-wide.png)

1920px wide view of the pipeline showing more columns simultaneously. Horizontally scrollable for full pipeline visibility.

---

## Seed Data

The CRM is seeded with realistic investment fund data:

### Companies (11 total)

| Company | Type | Stage | Industry |
|---------|------|-------|----------|
| NovaTech AI | PORTFOLIO_COMPANY | SERIES_A | AI/ML |
| GreenLeaf Biotech | PORTFOLIO_COMPANY | SEED | CleanTech |
| FinStack Solutions | PORTFOLIO_COMPANY | SERIES_C | FinTech |
| CloudNine Health | PORTFOLIO_COMPANY | PRE_SEED | HealthTech |
| DataForge Analytics | PORTFOLIO_COMPANY | SERIES_B | Data Analytics |
| TechStartup Inc | PORTFOLIO_COMPANY | SEED | Technology |
| Meridian Capital Partners | LP | - | Financial Services |
| Apex Ventures | CO_INVESTOR | - | Venture Capital |
| Quantum Dynamics | PORTFOLIO_COMPANY | SERIES_C | Quantum Computing |
| EduPath Learning | PORTFOLIO_COMPANY | PRE_SEED | EdTech |
| Baker & Associates LLP | SERVICE_PROVIDER | - | Legal |

### Contacts (15+ total)

| Contact | Type | Status | Company |
|---------|------|--------|---------|
| Arjun Mehta | FOUNDER | ACTIVE | NovaTech AI |
| Priya Sharma | FOUNDER | ACTIVE | GreenLeaf Biotech |
| Vikram Patel | FOUNDER | ACTIVE | FinStack Solutions |
| Dr. Kavita Reddy | FOUNDER | ACTIVE | CloudNine Health |
| Ravi Krishnan | FOUNDER | ACTIVE | DataForge Analytics |
| Lisa Zhang | FOUNDER | ACTIVE | Quantum Dynamics |
| Omar Al-Rashid | INVESTOR | ACTIVE | Meridian Capital |
| Sarah Chen | INVESTOR | ACTIVE | Apex Ventures |
| Rajesh Gupta | INVESTOR | ACTIVE | - (Angel) |
| Michael Torres | ADVISOR | ACTIVE | - |
| Anika Desai | LP_CONTACT | PROSPECT | - |
| James Wright | PARTNER | ACTIVE | Baker & Associates |
| Neha Kapoor | FOUNDER | CHURNED | - |
| David Kim | INVESTOR | INACTIVE | - |

### Deals (14 total across all stages)

| Deal | Stage | Value | Company |
|------|-------|-------|---------|
| Series A - TechStartup | SOURCING | $5,000,000 | - |
| EduPath Learning - Angel Round | SOURCING | $300,000 | EduPath Learning |
| CloudNine Health - Pre-Seed | SOURCING | $500,000 | CloudNine Health |
| GreenLeaf Biotech - Seed Extension | SCREENING | $3,000,000 | GreenLeaf Biotech |
| NovaTech AI - Series A Follow-on | DUE_DILIGENCE | $5,000,000 | NovaTech AI |
| DataForge Analytics - Series B | IC_REVIEW | $8,000,000 | DataForge Analytics |
| FinStack Solutions - Series C Co-invest | TERM_SHEET | $12,000,000 | FinStack Solutions |
| Quantum Dynamics - Secondary Purchase | NEGOTIATION | $4,500,000 | Quantum Dynamics |
| Meridian Capital - Fund II Commitment | CLOSING | $15,000,000 | Meridian Capital |
| NovaTech AI - Seed Investment | CLOSED_WON | $2,500,000 | NovaTech AI |
| FinStack Solutions - Series A | CLOSED_WON | $5,000,000 | FinStack Solutions |
| GreenLeaf Biotech - Seed | CLOSED_WON | $2,000,000 | GreenLeaf Biotech |
| TechStartup Inc - Series A | CLOSED_LOST | $3,000,000 | TechStartup Inc |
| Apex Ventures - Fund III Co-GP | ON_HOLD | $10,000,000 | Apex Ventures |

---

## Development Setup

### Prerequisites
- Node.js 20+
- Docker (for PostgreSQL)
- pnpm or npm

### Quick Start

```bash
# 1. Start PostgreSQL
docker start omega-postgres
# Or create: docker run --name omega-postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=omega -p 5435:5432 -d postgres:15

# 2. Install dependencies
cd omega-board-main
npm install

# 3. Push schema to database
cd backend
npx prisma db push

# 4. Start backend (port 3001)
npx tsx src/index.ts

# 5. Start frontend (port 5173) - in another terminal
cd frontend
npm run dev
```

### Environment Variables

**Backend (.env):**
```
DATABASE_URL=postgresql://postgres:postgres@localhost:5435/omega
JWT_SECRET=your-secret-key
JWT_REFRESH_SECRET=your-refresh-secret
PORT=3001
```

### Test Account
- Email: `test@example.com`
- Password: `test123`
- Workspace ID: `cmmep1t0u000bl23cf714v7b6`

### Deployment (Railway)
```bash
railway up --service backend --detach
railway up --service frontend --detach
```
- Frontend: https://frontend-production-4b588.up.railway.app
- Backend: https://backend-production-7127.up.railway.app
