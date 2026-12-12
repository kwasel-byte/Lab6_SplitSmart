# SplitSmart

SplitSmart tracks shared group expenses. Create a group, add members by name, then record who paid and who shared each expense. Expand a history entry to see the individual shares.

## Run locally

From this prototype directory:

```bash
npm ci
npx prisma db push
npm run dev
```

Open <http://localhost:3000>. Prisma creates `prisma/dev.db` by default. An existing `DATABASE_URL` in the environment or a local `.env` can point to another SQLite database. Keep that file to retain your data. The schema update adds the SplitSmart tables alongside `EnvironmentCheck`.

Amounts are stored in integer cents. Extra cents are assigned to selected participants in the order they joined the group. A positive balance means the member is owed money and a negative balance means the member owes money.

## Checks

```bash
npm run lint
npm run build
```
