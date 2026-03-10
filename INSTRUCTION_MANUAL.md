# Mudra Capital — Wealth Management CRM Instruction Manual

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Contact Management (Customers)](#2-contact-management-customers)
3. [Wealth Management Board](#3-wealth-management-board)
   - 3.1 [Service (Service Tasks)](#31-service-service-tasks)
   - 3.2 [Sale (Investment Tracking)](#32-sale-investment-tracking)
   - 3.3 [Products (Product Catalog)](#33-products-product-catalog)
   - 3.4 [Channel (Activity Worklog)](#34-channel-activity-worklog)
   - 3.5 [Accounting / Taxation / GST](#35-accounting--taxation--gst-phase-2)
4. [Deals & Pipeline](#4-deals--pipeline)
5. [Portal Login (Phase 2)](#5-portal-login-phase-2)
6. [Quick Reference](#6-quick-reference)

---

## 1. System Overview

### What is the Mudra Capital CRM?

The Mudra Capital CRM is a purpose-built Wealth Management Operations platform. It handles the full lifecycle of client relationships — from first contact through investment tracking, recurring service workflows, and deal management. The system is structured around the Mudra Capital operating model:

```
Customers → Contact Management
Wealth Management Board
  ├── Service (Cash Flow Mgmt, Goal Setting, Gap Analysis, Portfolio Review)
  ├── Sale (Lump Sum Investment/Purchase, STP/SWP)
  ├── Products (Mutual Fund, Insurance → Term/Health, Loan → Project)
  ├── Channel (Online, Offline, Face 2 Face)
  └── Accounting / Taxation / GST (Phase 2)
Portal Login (Phase 2)
```

### How to Access

- **URL**: `http://localhost:4002` (frontend) / `http://localhost:4001` (backend API)
- **Login**: Use your registered email and password. JWT-based authentication.

### Navigation

The sidebar contains two sections:

**Main Navigation**
- Dashboard

**CRM Navigation**
- Contacts
- Companies
- Deals
- Pipeline
- Products
- Investments
- Service Tasks
- Worklog

---

## 2. Contact Management (Customers)

Contacts are the foundation of the CRM. Every client, prospect, partner, and advisor is stored here. Investments, service tasks, and deals all link back to contacts.

### 2.1 Contacts List

**Route:** `/crm/contacts`

**Purpose:** Central registry of all people the firm interacts with — clients, prospects, investors, partners, and more.

#### Contact Types

| Type | Use For |
|------|---------|
| CLIENT | Active wealth management clients |
| PROSPECT_CLIENT | Potential clients in the pipeline |
| INVESTOR | External investors |
| FOUNDER | Company founders |
| PARTNER | Business partners |
| ADVISOR | Financial advisors |
| LP_CONTACT | Limited partner contacts |
| OTHER | Any other contact |

#### Contact Statuses

| Status | Meaning |
|--------|---------|
| ACTIVE | Currently engaged |
| INACTIVE | No longer active |
| PROSPECT | Potential client, not yet onboarded |
| CHURNED | Previously active, now lost |

#### Lead Sources

Tracks how the contact was acquired:

`REFERRAL`, `WALK_IN`, `SOCIAL_MEDIA`, `WEBSITE`, `CONFERENCE`, `COLD_OUTREACH`, `INBOUND`, `NETWORK`, `OTHER`

#### How To Use

**Create a Contact:**
1. Click the **"New Contact"** button (top right).
2. Fill in the required fields: First Name, Last Name, Email.
3. Select Type, Status, and Source from the dropdowns.
4. Optionally add phone number, company link, and notes.
5. Click **Create**.

**Search & Filter:**
- Use the **search bar** to find contacts by name or email.
- Use the **Type** dropdown to filter by contact type.
- Use the **Status** dropdown to filter by status.
- Filters and search work together.

**Delete a Contact:**
- Click the trash icon on any row. You will be asked to confirm.

**View Details:**
- Click any row to navigate to the contact detail page.

---

### 2.2 Contact Detail

**Route:** `/crm/contacts/:id`

**Purpose:** Full profile of a single contact with all linked records.

#### What It Shows

- **Header:** Full name, type badge, status badge.
- **Contact Info:** Email, phone, company link.
- **Portal Access:** Whether the client has portal access enabled.
- **Linked Records:**
  - Deals (count)
  - Investments (count)
  - Service Tasks (count)
- **Notes:** Free-text notes field.
- **Metadata:** Created date, created by.

#### How To Edit

1. Click the **"Edit"** button in the header.
2. Modify any fields in the inline edit form.
3. Click **"Save"** to persist changes, or **"Cancel"** to discard.

---

### 2.3 Companies List

**Route:** `/crm/companies`

**Purpose:** Registry of organizations — clients' employers, partner firms, or any business entity.

#### Company Types

`CLIENT`, `PARTNER`, `VENDOR`, `PROSPECT`, `OTHER`

#### Company Stages

`LEAD`, `QUALIFIED`, `ACTIVE`, `INACTIVE`, `CHURNED`

#### How To Use

**Create a Company:**
1. Click **"New Company"**.
2. Fill in the required Name field.
3. Select type and stage.
4. Optionally add industry, website, address, and description.
5. Click **Create**.

**Search & Filter:**
- Search by company name.
- Filter by type and stage.

**Delete / View:** Same pattern as contacts — trash icon to delete, click row for details.

---

### 2.4 Company Detail

**Route:** `/crm/companies/:id`

**Purpose:** Full company profile with linked contacts and deals.

#### What It Shows

- Company name, type, stage, industry
- Website and address
- Linked contacts and deals
- Financial summary (if applicable)
- Metadata (created date, created by)

#### How To Edit

Same edit/save/cancel flow as Contact Detail.

---

## 3. Wealth Management Board

This is the core of the Mudra Capital operating model. It covers the four active pillars: **Service**, **Sale**, **Products**, and **Channel**.

---

### 3.1 Service (Service Tasks)

Service tasks represent recurring client servicing workflows — the proactive work advisors do for clients on a regular basis.

#### Service Task Types (maps to the org chart)

| Task Type | Org Chart Item |
|-----------|---------------|
| CASH_FLOW_REVIEW | Cash Flow Mgmt |
| GOAL_TRACKING | Goal Setting |
| GAP_ANALYSIS | Gap Analysis |
| PORTFOLIO_REVIEW | Portfolio Review |
| GENERAL | General servicing |

---

#### 3.1.1 Service Tasks List

**Route:** `/crm/service-tasks`

**Purpose:** View and manage all client service tasks across the team.

##### Overdue Alert

If any tasks are past their due date and not completed, a red alert banner appears at the top:

> "X tasks are overdue and need attention"

##### Task Properties

| Field | Description |
|-------|-------------|
| Title | Short description of the task |
| Type | One of the 5 types above |
| Priority | LOW, MEDIUM, HIGH |
| Status | PENDING, IN_PROGRESS, COMPLETED |
| Due Date | When the task should be completed |
| Client | Linked contact |
| Assigned To | Team member responsible |
| Recurring | Whether it auto-repeats |
| Recurrence | WEEKLY, MONTHLY, QUARTERLY, ANNUALLY |

##### How To Use

**Create a Service Task:**
1. Click **"New Task"** (top right).
2. Select the **Client** from the dropdown.
3. Enter a **Title** (e.g., "Q1 Portfolio Review for Mr. Shah").
4. Select **Type**, **Priority**, and **Due Date**.
5. Optionally set the task as **Recurring** and choose a frequency.
6. Optionally add a description.
7. Click **Create**.

**Filter Tasks:**
- **Type dropdown:** Filter by task type (Portfolio Review, Goal Tracking, etc.).
- **Status dropdown:** Filter by PENDING, IN_PROGRESS, or COMPLETED.

**Mark Complete (from list):**
- Click the green checkmark button on any pending/in-progress task.
- If the task is recurring, a new task is automatically created with the next due date.

**View Details:**
- Click any row to open the task detail page.

**Delete:**
- Click the trash icon. Confirm when prompted.

---

#### 3.1.2 Service Task Detail

**Route:** `/crm/service-tasks/:id`

**Purpose:** Full view of a single service task with complete/edit actions.

##### What It Shows

- **Header:** Task title, type, client name, status badge (with OVERDUE highlight if past due).
- **Details Grid:** Type, Priority, Due Date, Status, Completion Date (if done), Client (clickable link), Assigned To.
- **Recurrence Info:** If recurring, shows a blue banner: "Recurring monthly/quarterly/etc."
- **Description:** Full task description.
- **Metadata:** Created date, created by.

##### Actions

**Mark Complete:**
1. Click **"Mark Complete"** button.
2. The task status changes to COMPLETED with today's completion date.
3. If recurring, a toast confirms: "Completed! Next recurring task created."
4. The next task is auto-created with the due date offset by the recurrence frequency.

**Edit Task:**
1. Click **"Edit"**.
2. Modify title, type, priority, due date, or description.
3. Click **"Save"** or **"Cancel"**.

##### Recurrence Logic

When a recurring task is completed:
- **WEEKLY** → next due date = current due + 7 days
- **MONTHLY** → next due date = current due + 1 month
- **QUARTERLY** → next due date = current due + 3 months
- **ANNUALLY** → next due date = current due + 1 year

---

### 3.2 Sale (Investment Tracking)

Investments track every financial product purchased by a client. This maps to the **Sale** section of the org chart: Lump Sum purchases, STP/SWP setups, insurance policies, and loans.

---

#### 3.2.1 Investments List

**Route:** `/crm/investments`

**Purpose:** Track all client investments and compute Assets Under Management (AUM).

##### Summary Cards

At the top of the page, summary cards show:
- **Total AUM** — Sum of all active investment amounts (in INR).
- **By Status** — Count and amount for each status (PENDING, ACTIVE, MATURED, CANCELLED).

##### Investment Statuses

| Status | Meaning |
|--------|---------|
| PENDING | Purchase initiated, not yet active |
| ACTIVE | Currently live investment |
| MATURED | Investment has reached maturity date |
| CANCELLED | Investment was cancelled |

##### How To Use

**Create an Investment:**
1. Click **"New Investment"** (top right).
2. Select the **Client** from the dropdown (loads up to 100 contacts).
3. Select the **Product** from the dropdown (loads up to 100 products).
4. Enter the **Amount** in INR.
5. Select **Status** (defaults to PENDING).
6. Set **Purchase Date** (defaults to today).
7. Optionally set **Maturity Date**.
8. Optionally enter a **Reference** (policy number, folio number, etc.).
9. Optionally add **Notes**.
10. Click **Create**.

**Filter by Status:**
- Use the status dropdown to show only PENDING, ACTIVE, MATURED, or CANCELLED investments.

**Delete:**
- Click the trash icon on any row. Confirm when prompted.
- Summary cards update automatically after deletion.

**View Details:**
- Click any row to open the investment detail page.

---

#### 3.2.2 Investment Detail

**Route:** `/crm/investments/:id`

**Purpose:** Full view of a single investment with edit capability.

##### What It Shows

- **Header:** Investment amount (formatted in INR), product name, client name, status badge.
- **Investment Details:** Amount, Status, Purchase Date, Maturity Date, Renewal Date, Reference.
- **Linked Records:**
  - **Client** — Clickable link to contact detail.
  - **Product** — Clickable link to product detail.
- **Notes:** Free-text notes.
- **Metadata:** Created date, created by.

##### How To Edit

1. Click **"Edit"** in the header.
2. Modify amount, status, dates, reference, or notes.
3. Click **"Save"** or **"Cancel"**.

---

### 3.3 Products (Product Catalog)

The product catalog is the master list of all financial products offered by Mudra Capital. This maps directly to the **Products** branch of the org chart.

#### Product Categories (from org chart)

| Category | Sub-Categories | Org Chart Mapping |
|----------|---------------|-------------------|
| MUTUAL_FUND | LUMP_SUM, STP, SWP | Mutual Fund → Lump Sum, STP, SWP |
| INSURANCE | TERM, HEALTH | Insurance → Term, Health |
| LOAN | PROJECT | Loan → Project |

---

#### 3.3.1 Products List

**Route:** `/crm/products`

**Purpose:** Manage the master catalog of financial products.

##### Product Fields

| Field | Description |
|-------|-------------|
| Name | Product name (e.g., "HDFC Top 100 Growth") |
| Category | MUTUAL_FUND, INSURANCE, or LOAN |
| Sub-Category | LUMP_SUM, STP, SWP, TERM, HEALTH, PROJECT |
| Provider | Issuing company (e.g., "HDFC AMC", "LIC") |
| Commission Rate | Percentage commission earned on this product |
| Active | Whether the product is currently offered |
| Description | Optional detailed description |

##### How To Use

**Create a Product:**
1. Click **"New Product"** (top right).
2. Enter the **Name**.
3. Select **Category** and **Sub-Category**.
4. Enter the **Provider** name.
5. Optionally set a **Commission Rate** (%).
6. Optionally add a **Description**.
7. Click **Create**.

**Search & Filter:**
- Use the **search bar** to find products by name.
- Use the **Category** dropdown to filter by Mutual Fund, Insurance, or Loan.

**Delete:**
- Click the trash icon. Confirm when prompted.

**View Details:**
- Click any row to open the product detail page.

---

#### 3.3.2 Product Detail

**Route:** `/crm/products/:id`

**Purpose:** Full view of a single product with edit capability.

##### What It Shows

- **Header:** Product name, category/sub-category subtitle.
- **Details Grid:** Category, Sub-Category, Provider, Commission Rate, Status (Active/Inactive), Investment Count.
- **Description:** Full product description.
- **Metadata:** Created date, created by.

##### How To Edit

1. Click **"Edit"** in the header.
2. Modify name, category, sub-category, provider, commission rate, description, or active status.
3. The **Active** checkbox toggles whether the product is currently offered.
4. Click **"Save"** or **"Cancel"**.

---

### 3.4 Channel (Activity Worklog)

The worklog tracks daily activities across different channels. This maps to the **Channel** section of the org chart: Online, Offline, and Face 2 Face interactions.

---

#### 3.4.1 Worklog

**Route:** `/crm/worklog`

**Purpose:** Daily activity diary for tracking all client and operational interactions.

##### Four Tabs

The worklog is organized into 4 tabs, each representing a category of work:

| Tab | Purpose |
|-----|---------|
| **Operational Work** | Day-to-day ops tasks (follow-ups, paperwork, admin) |
| **Sales** | Sales-related activities (pitches, closings, proposals) |
| **Schedule** | Scheduled meetings and calls |
| **Referral** | Referral-related activities |

##### Activity Types

| Type | Description |
|------|-------------|
| CALL | Phone call with client/prospect |
| EMAIL | Email correspondence |
| MEETING | In-person or virtual meeting |
| NOTE | Internal note or observation |
| TASK | Action item or to-do |
| SITE_VISIT | Physical site visit |

##### Channels (from org chart)

| Channel | Org Chart Mapping |
|---------|-------------------|
| ONLINE | Online interactions (email, video call, portal) |
| OFFLINE | Offline interactions (phone, paperwork) |
| F2F | Face 2 Face meetings |

##### How To Use

**Log an Activity:**
1. Click **"Log Activity"** button.
2. Select the **Tab/Category** (Operational, Sales, Schedule, Referral).
3. Select **Activity Type** (Call, Email, Meeting, etc.).
4. Select **Channel** (Online, Offline, F2F).
5. Optionally link to a **Contact** and/or **Deal**.
6. Enter the **Subject** and **Description**.
7. Set the **Date**.
8. Click **Create**.

**Toggle Complete:**
- Click the checkbox on any activity to mark it as done/undone.

**View Metrics:**
- Each tab shows activity counts and completion rates.

---

### 3.5 Accounting / Taxation / GST (Phase 2)

> This section is planned for Phase 2 and is not yet built.

Will include:
- Accounting integration
- Tax computation and reporting
- GST management

---

## 4. Deals & Pipeline

Deals track sales opportunities from initial qualification through to closure.

---

### 4.1 Deals List

**Route:** `/crm/deals`

**Purpose:** Track all sales opportunities and their progress.

#### Deal Stages

`LEAD`, `QUALIFIED`, `PROPOSAL`, `NEGOTIATION`, `WON`, `LOST`

#### Deal Types

`NEW_BUSINESS`, `RENEWAL`, `UPSELL`, `CROSS_SELL`

#### How To Use

**Create a Deal:**
1. Click **"New Deal"** (top right).
2. Enter deal **Title** and **Value**.
3. Select **Stage**, **Type**, and linked **Contact**.
4. Optionally link a **Company**.
5. Set expected close date.
6. Click **Create**.

**Search & Filter:**
- Search by deal title.
- Filter by stage and type.

**Delete / View:** Trash icon to delete, click row for detail page.

---

### 4.2 Deal Detail

**Route:** `/crm/deals/:id`

**Purpose:** Full deal profile with stage progression and history.

#### What It Shows

- Deal title, value, stage, type
- Linked contact and company (clickable links)
- Expected close date
- Stage history
- Notes
- Metadata

#### How To Edit

Same edit/save/cancel flow as other detail pages.

---

### 4.3 Pipeline (Kanban Board)

**Route:** `/crm/deals/pipeline`

**Purpose:** Visual drag-and-drop board showing deals organized by stage.

#### How To Use

- Deals appear as cards in columns: LEAD → QUALIFIED → PROPOSAL → NEGOTIATION → WON / LOST.
- **Drag a deal** from one column to another to update its stage.
- **Summary metrics** at the top show total deal value by stage.
- Click any deal card to navigate to its detail page.

---

## 5. Portal Login (Phase 2)

> This section is planned for Phase 2 and is not yet built.

Will include:
- Client-facing portal where clients can log in
- View their own investments, service task status, and documents
- Contact fields `portalAccess`, `portalLastLogin`, and `customerPortalId` are already in the schema, ready for Phase 2

---

## 6. Quick Reference

### Sidebar Routes

| Sidebar Item | Route | Section |
|-------------|-------|---------|
| Contacts | `/crm/contacts` | Contact Management |
| Companies | `/crm/companies` | Contact Management |
| Deals | `/crm/deals` | Deals & Pipeline |
| Pipeline | `/crm/deals/pipeline` | Deals & Pipeline |
| Products | `/crm/products` | Wealth Mgmt → Products |
| Investments | `/crm/investments` | Wealth Mgmt → Sale |
| Service Tasks | `/crm/service-tasks` | Wealth Mgmt → Service |
| Worklog | `/crm/worklog` | Wealth Mgmt → Channel |

### Entity Types & Statuses

| Entity | Statuses / Categories |
|--------|-----------------------|
| Contact | Types: CLIENT, PROSPECT_CLIENT, INVESTOR, FOUNDER, PARTNER, ADVISOR, LP_CONTACT, OTHER |
| Contact Status | ACTIVE, INACTIVE, PROSPECT, CHURNED |
| Company | Types: CLIENT, PARTNER, VENDOR, PROSPECT, OTHER |
| Company Stage | LEAD, QUALIFIED, ACTIVE, INACTIVE, CHURNED |
| Deal Stage | LEAD, QUALIFIED, PROPOSAL, NEGOTIATION, WON, LOST |
| Deal Type | NEW_BUSINESS, RENEWAL, UPSELL, CROSS_SELL |
| Product Category | MUTUAL_FUND, INSURANCE, LOAN |
| Product Sub-Category | LUMP_SUM, STP, SWP, TERM, HEALTH, PROJECT |
| Investment Status | PENDING, ACTIVE, MATURED, CANCELLED |
| Service Task Type | PORTFOLIO_REVIEW, GOAL_TRACKING, GAP_ANALYSIS, CASH_FLOW_REVIEW, GENERAL |
| Service Task Priority | LOW, MEDIUM, HIGH |
| Service Task Status | PENDING, IN_PROGRESS, COMPLETED |
| Activity Type | CALL, EMAIL, MEETING, NOTE, TASK, SITE_VISIT |
| Activity Channel | ONLINE, OFFLINE, F2F |

### Data Relationships

```
Contact (Client)
  ├── Investments [] ──→ Product
  ├── Service Tasks []
  ├── Deals []
  └── Activities (Worklog) []

Company
  ├── Contacts []
  └── Deals []

Product
  └── Investments []

Workspace (tenant)
  ├── Contacts []
  ├── Companies []
  ├── Deals []
  ├── Products []
  ├── Investments []
  ├── Service Tasks []
  └── Activities []
```

### Org Chart → CRM Mapping

```
Handwritten Org Chart              CRM Module
─────────────────────              ──────────
Customers                     →    Contacts + Companies
Wealth Management Board
  ├── Service                 →    Service Tasks (5 types)
  │     ├── Cash Flow Mgmt    →    CASH_FLOW_REVIEW task type
  │     ├── Goal Setting      →    GOAL_TRACKING task type
  │     ├── Gap Analysis      →    GAP_ANALYSIS task type
  │     └── Portfolio Review  →    PORTFOLIO_REVIEW task type
  ├── Sale                    →    Investments module
  │     ├── Lump Sum          →    Product sub-cat: LUMP_SUM
  │     └── STP/SWP           →    Product sub-cats: STP, SWP
  ├── Products                →    Products module
  │     ├── Mutual Fund       →    Category: MUTUAL_FUND
  │     ├── Insurance         →    Category: INSURANCE
  │     │     ├── Term        →    Sub-cat: TERM
  │     │     └── Health      →    Sub-cat: HEALTH
  │     └── Loan              →    Category: LOAN
  │           └── Project     →    Sub-cat: PROJECT
  ├── Channel                 →    Worklog (Activity Tracking)
  │     ├── Online            →    Channel: ONLINE
  │     ├── Offline           →    Channel: OFFLINE
  │     └── Face 2 Face       →    Channel: F2F
  └── Accounting/Tax/GST      →    Phase 2 (not yet built)
Portal Login                  →    Phase 2 (schema ready)
```

---

*Last updated: March 2026*
