# FNet synchronization

The FNet Windows host runs this read-only sync worker against MySQL 5.7. It
syncs eligible members every 90 seconds, does a full member refresh every 24
hours, and refreshes the 40 machine states every 12 seconds.

The source connection runs:

```sql
SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;
```

before each query. Member queries select only the required fields, never select
`Password`, and filter `UserType = 2 AND Status = 1`. Recent syncs additionally
filter `LastLoginDate >= CURDATE() - INTERVAL 2 DAY`. Machine queries filter
`EnterDate >= CURDATE() - INTERVAL 2 DAY` and choose the latest EnterDate /
EnterTime record for each `MAY01` through `MAY40`.

Machine status mapping is `Status = 3` with `EndDate IS NULL` → `occupied`,
`Status = 1` with `EndDate IS NULL` → `available`, and every other result (or
no row within the two-day window) → `offline`.

## Backend configuration

Set these only on the machine running the Express API:

```env
FNET_SYNC_SECRET=<a random secret of at least 32 characters>
FNET_MEMBERS_FILE=<durable path>/fnet-members.json
FNET_MACHINES_FILE=<durable path>/fnet-machines.json
```

Generate the secret locally with PowerShell:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Configure the same secret on the FNet host. Requests use `X-Timestamp` (Unix
milliseconds) and `X-Signature` (lowercase hex HMAC-SHA256 of
`timestamp + "." + exact JSON request body`). The API rejects timestamps 60
seconds old or newer than 60 seconds in the future, invalid signatures and
replayed signatures.

Endpoints:

- `POST /api/fnet/sync-users`: 1–500 member records; upserts by FNet `UserId`.
- `POST /api/fnet/sync-machines`: requires one complete snapshot containing
  all 40 unique machine names.

The repository's backend has no SQL database for website users. Synced records
are persisted to JSON stores using write-to-temp-and-rename atomic updates;
FNet is accessed read-only. Machine status is merged into `/api/pcs` and the
live `pcs_update` Socket.IO event. Public machine status does not expose
FNet `UserId`; member ID and session details are sent only to authenticated
cashier sockets. Website reservations and manual maintenance states take
precedence over the FNet machine status.

## FNet Windows host configuration

Create a separate local `.env` for the worker on the FNet host. Do not copy
these MySQL credentials to Vercel or commit them:

```env
FNET_MYSQL_HOST=127.0.0.1
FNET_MYSQL_PORT=3306
FNET_MYSQL_DATABASE=fnet
FNET_MYSQL_USER=<read-only MySQL user>
FNET_MYSQL_PASSWORD=<MySQL password>
FNET_SYNC_API_URL=http://192.168.1.241:3001
FNET_SYNC_SECRET=<same random secret configured on the backend>
```

For a public API host, use HTTPS instead of HTTP. Prefer a MySQL user granted
only `SELECT` on `fnet.usertb` and `fnet.systemlogtb`.

Install dependencies and run the persistent worker:

```powershell
npm install
npm run sync:fnet
```

For a single full member and machine sync instead of a persistent worker:

```powershell
node scripts/sync-fnet.js --once
```

The worker retries transient MySQL and API connection failures three times
with backoff and logs batch-level results without logging member details or
credentials. If a batch fails, rerunning is safe because member IDs are
upserted and machine updates replace a complete 40-machine snapshot.

The MySQL password previously shared in chat should be rotated before
production use. Put the replacement in the FNet host's ignored `.env` file.
