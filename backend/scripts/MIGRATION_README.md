# Monday.com Full Migration Guide

## Overview

This migration script imports all data from Monday.com into your Project Manager application with **100% reliability** through automatic retry passes and adaptive rate limiting.

## Key Features

- **Automatic Retry Passes**: Failed boards are automatically retried up to 3 times
- **Adaptive Rate Limiting**: Automatically adjusts delays based on API responses
- **Checkpoint/Resume**: Can resume interrupted migrations
- **Complexity-Based Delays**: Larger boards get longer delays to avoid timeouts
- **Gentle Mode**: Extra conservative timing for overnight runs

## Usage

### Prerequisites

1. Ensure the backend server is running or database is accessible
2. Set environment variables (or use defaults in script):
   - `MONDAY_API_TOKEN` - Your Monday.com API token
   - `TARGET_USER_EMAIL` - Email of user who will own imported data

### Commands

```bash
# Navigate to backend directory
cd backend

# DRY RUN (recommended first)
npx tsx scripts/full-migration.ts --dry-run

# LIVE MIGRATION (actually imports data)
npx tsx scripts/full-migration.ts

# GENTLE MODE - Extra conservative timing (recommended for overnight)
npx tsx scripts/full-migration.ts --gentle

# RESUME - Continue from checkpoint after interruption
npx tsx scripts/full-migration.ts --resume

# VERBOSE mode (shows more details)
npx tsx scripts/full-migration.ts --verbose

# Specific boards only
npx tsx scripts/full-migration.ts --boards=123456,789012

# Combine options
npx tsx scripts/full-migration.ts --gentle --verbose
```

## Cron Job Setup for Overnight Migration

### Option 1: Using crontab (Linux/Mac)

```bash
# Edit crontab
crontab -e

# Add this line to run at 2:00 AM
0 2 * * * cd /Users/admin/Desktop/Workspace/project-manager/backend && /Users/admin/.nvm/versions/node/v24.12.0/bin/node /Users/admin/Desktop/Workspace/project-manager/node_modules/tsx/dist/cli.mjs scripts/full-migration.ts >> /var/log/monday-migration.log 2>&1
```

### Option 2: Using launchd (Mac - Recommended)

Create file: `~/Library/LaunchAgents/com.projectmanager.monday-migration.plist`

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.projectmanager.monday-migration</string>
    <key>ProgramArguments</key>
    <array>
        <string>/Users/admin/.nvm/versions/node/v24.12.0/bin/node</string>
        <string>/Users/admin/Desktop/Workspace/project-manager/node_modules/tsx/dist/cli.mjs</string>
        <string>scripts/full-migration.ts</string>
    </array>
    <key>WorkingDirectory</key>
    <string>/Users/admin/Desktop/Workspace/project-manager/backend</string>
    <key>StartCalendarInterval</key>
    <dict>
        <key>Hour</key>
        <integer>2</integer>
        <key>Minute</key>
        <integer>0</integer>
    </dict>
    <key>StandardOutPath</key>
    <string>/tmp/monday-migration.log</string>
    <key>StandardErrorPath</key>
    <string>/tmp/monday-migration-error.log</string>
    <key>EnvironmentVariables</key>
    <dict>
        <key>MONDAY_API_TOKEN</key>
        <string>YOUR_TOKEN_HERE</string>
        <key>TARGET_USER_EMAIL</key>
        <string>mbeldar94@gmail.com</string>
    </dict>
</dict>
</plist>
```

Load the job:
```bash
launchctl load ~/Library/LaunchAgents/com.projectmanager.monday-migration.plist
```

### Option 3: One-time overnight run (simplest)

```bash
# Schedule to run at 2 AM tonight
echo "cd /Users/admin/Desktop/Workspace/project-manager/backend && npx tsx scripts/full-migration.ts" | at 2:00 AM
```

Or use nohup to run now in background:
```bash
cd /Users/admin/Desktop/Workspace/project-manager/backend
nohup npx tsx scripts/full-migration.ts > migration.log 2>&1 &
```

## What Gets Imported

| Monday.com | Your App | Notes |
|------------|----------|-------|
| Workspaces | Workspaces | Created if not exists |
| Boards | Boards | With mondayId tracking |
| Groups | ItemGroups | Preserves colors |
| Items | Items | All column values |
| Subitems | Items (with parentId) | Linked to parent |
| Columns | Columns | Type mapping |
| Person columns | PEOPLE type | Names stored as text |
| Comments/Updates | Comments | With author info |
| Attachments | Attachments | Links preserved |

## Person Column Handling

Person columns are imported as follows:
- **If user email matches**: Links to existing app user
- **If no match**: Stores person name as text in the value

To enable full user mapping, ensure users exist in the app with matching emails before migration.

## Rate Limiting (Enhanced for 100% Reliability)

The script includes robust rate limit handling:

### API Level (per request)
- **10 retries** per API call (up from 5)
- **Exponential backoff**: 30s → 45s → 67s → 100s → 150s → ... up to 5 minutes
- **Adaptive throttling**: Automatically increases delays when rate limited
- **Network error recovery**: Handles connection resets and timeouts

### Board Level (automatic retry passes)
- **3 retry passes** for failed boards
- **1-2 minute cooldown** between retry passes
- **Complexity-based delays**: Boards with more items get longer delays
  - Standard mode: 3s base + 20ms per item (max 30s)
  - Gentle mode: 5s base + 50ms per item (max 60s)

### Checkpoint System
- Progress saved after each pass
- Use `--resume` to continue interrupted migrations
- Checkpoint cleared automatically on 100% success

## Migration Reports

Reports are saved to: `backend/migration-reports/`

Each report includes:
- Statistics (boards, items, users, retry passes)
- User mapping results
- Workspace mapping
- Board-by-board results with timing
- Errors and warnings

## Troubleshooting

### Rate Limit Errors (429)
- Script automatically retries with exponential backoff
- Adaptive delay increases automatically
- Use `--gentle` mode for extra conservative timing

### Gateway Timeout (504/502)
- Script retries automatically up to 10 times
- Large boards (8000+ items) may need multiple attempts
- Script will retry in next pass if needed

### Interrupted Migration
- Use `--resume` flag to continue from checkpoint
- Already completed boards are skipped
- Failed boards are retried automatically

### Board Already Imported
- Boards with existing `mondayId` are skipped
- To re-import, delete the board first from database

## Re-running Migration

The script is fully idempotent:
- Already imported boards are skipped (by mondayId)
- Safe to run multiple times
- Failed boards will be retried automatically
- Use `--resume` for interrupted migrations

---

## Heroku Deployment Guide

### Step 1: Prepare Your Application

Ensure your `package.json` has the correct scripts:

```json
{
  "scripts": {
    "start": "node dist/index.js",
    "build": "tsc",
    "migrate": "npx tsx scripts/full-migration.ts --gentle"
  }
}
```

### Step 2: Create Heroku App

```bash
# Login to Heroku
heroku login

# Create a new app
heroku create your-app-name

# Or connect to existing app
heroku git:remote -a your-app-name
```

### Step 3: Add PostgreSQL Database

```bash
# Add Heroku Postgres addon
heroku addons:create heroku-postgresql:essential-0

# Verify database is attached
heroku config | grep DATABASE_URL
```

### Step 4: Set Environment Variables

```bash
# Set required environment variables
heroku config:set NODE_ENV=production
heroku config:set MONDAY_API_TOKEN="your-monday-api-token"
heroku config:set TARGET_USER_EMAIL="mbeldar94@gmail.com"
heroku config:set JWT_SECRET="your-jwt-secret"
```

### Step 5: Deploy Application

```bash
# Push to Heroku
git push heroku main

# Run database migrations
heroku run npx prisma migrate deploy

# Verify deployment
heroku open
```

### Step 6: Run Monday.com Migration (One-Time)

**Option A: Using Heroku Run (Recommended for overnight)**

```bash
# Run migration with gentle mode (recommended)
heroku run --size=standard-2x "npx tsx scripts/full-migration.ts --gentle" --app your-app-name

# Or with nohup for very long migrations
heroku run:detached "npx tsx scripts/full-migration.ts --gentle" --app your-app-name
```

**Option B: Using Heroku Scheduler (For scheduled runs)**

```bash
# Add scheduler addon
heroku addons:create scheduler:standard

# Open scheduler dashboard
heroku addons:open scheduler

# Add job: npx tsx scripts/full-migration.ts --gentle --resume
# Schedule: Daily at 2:00 AM UTC
```

**Option C: Using One-Off Dyno**

```bash
# Start a one-off dyno that stays running
heroku ps:exec --dyno=run.1 --app your-app-name

# Then run the migration
npx tsx scripts/full-migration.ts --gentle
```

### Step 7: Monitor Migration

```bash
# View logs
heroku logs --tail --app your-app-name

# Check dyno status
heroku ps --app your-app-name
```

### Step 8: Verify Migration

```bash
# Connect to Heroku database and check counts
heroku pg:psql --app your-app-name

# In psql:
SELECT COUNT(*) FROM boards;
SELECT COUNT(*) FROM items;
SELECT COUNT(*) FROM workspaces;
\q
```

### Heroku Tips

1. **Use Standard-2X dynos** for migration (more memory for large boards)
2. **Run during off-peak hours** (2-6 AM) to minimize Monday.com rate limits
3. **Use `--gentle` flag** for Heroku to avoid memory issues
4. **Use `--resume`** if migration times out (Heroku has 24h limit for run:detached)
5. **Monitor with `heroku logs --tail`** during migration

### Cost Estimate

| Resource | Cost |
|----------|------|
| Basic Dyno | $7/month |
| Postgres Essential-0 | $5/month |
| One-off Migration Dyno | ~$0.50 (one-time) |
| **Total** | ~$12.50/month + one-time migration |
