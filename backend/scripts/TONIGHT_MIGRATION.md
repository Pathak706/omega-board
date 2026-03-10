# Tonight's Migration Plan (Dec 29, 2025)

## CRITICAL: Monday.com subscription ends tomorrow!

### Pre-Migration Checklist

1. **Updates limit increased** ✅ (10 → 100 per item)
2. **Comments display added** ✅ (ItemDetailModal now fetches from API)
3. **Verification script created** ✅

---

## Step 1: Run Fresh Full Migration

```bash
# Set your Monday.com API token
export MONDAY_API_TOKEN="your_token_here"

# Run full migration (this will take several hours)
cd backend
npx tsx scripts/full-migration.ts
```

### What This Migrates:
- All workspaces
- All boards
- All items & subitems
- All column values
- **Up to 100 updates/comments per item** (increased from 10)
- All attachments
- User mappings

---

## Step 2: Verify Migration

```bash
# Dry run - just check for missing data
npx tsx scripts/verify-migration.ts --dry-run

# If issues found, sync missing data
npx tsx scripts/verify-migration.ts --sync
```

---

## Step 3: Heroku Cron Job Setup

Add to Procfile or use Heroku Scheduler:

```bash
# One-time verification (add to Heroku Scheduler)
heroku run npx tsx scripts/verify-migration.ts --dry-run --app your-app-name
```

---

## Known Issues Being Addressed

| Issue | Status | Notes |
|-------|--------|-------|
| Updates not showing in sidebar | ✅ Fixed | Click item name to see updates |
| Data cutoff Dec 18 | 🔄 Tonight | Re-run full migration |
| Probability showing "100%" | ⏳ P1 | Status column type issue |
| Missing summary row | ⏳ P2 | Future enhancement |
| Board search/tree nav | ⏳ P2 | Future enhancement |

---

## After Migration Verification

Test these scenarios:

1. **Updates Display**
   - Go to any board (e.g., Projects Roster Board)
   - Click on an item name
   - Modal should show "Updates" section with migrated comments

2. **Data Completeness**
   - Check item counts match Monday.com
   - Verify recent items (after Dec 18) are present

3. **Column Values**
   - Check status/label columns display correctly
   - Verify people columns show correct assignments

---

## Emergency Contacts

If migration fails:
1. Check Heroku logs: `heroku logs --tail`
2. Check migration reports in `backend/migration-reports/`
3. Re-run with specific board: `--board=BOARD_ID`

---

## Post-Migration TODO

- [ ] Fix Probability column display (status type)
- [ ] Add cumulative summary row
- [ ] Add global board search
- [ ] Add tree navigation for boards
