# Reading and closing user reports (owner)

Reports from users (comments, reviews, users) are stored in the `Report` table. There is no
moderation screen yet; use these commands from `apps/web`.

```bash
cd /Users/awashington/MyCode/savepoint/apps/web

# Development database (uses .env.local)
pnpm reports:list                 # open reports, oldest first
pnpm reports:list --all           # every report, including closed ones
pnpm reports:handle <id>          # you dealt with it
pnpm reports:handle <id> dismiss  # nothing to do

# Production: pull the env into a temporary file, run, then delete the file
npx vercel env pull /private/tmp/prod.env --environment=production
DATABASE_URL=$(grep '^DIRECT_URL=' /private/tmp/prod.env | cut -d= -f2- | tr -d '"') \
  /Users/awashington/Library/pnpm/pnpm exec tsx scripts/reports.ts list
DATABASE_URL=$(grep '^DIRECT_URL=' /private/tmp/prod.env | cut -d= -f2- | tr -d '"') \
  /Users/awashington/Library/pnpm/pnpm exec tsx scripts/reports.ts handle <id>
rm /private/tmp/prod.env
```

Each report shows what was reported **as it read when reported** (so it still makes sense if the
author edits or deletes it), the reason, the reporter's optional note, and how many reports that
item has. To remove a comment or review, use the database directly for now (set `deletedAt`).
Reporters are never told the outcome, and the reported person is never told they were reported.
