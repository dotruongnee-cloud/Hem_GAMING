'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const { isIP } = require('node:net');
require('dotenv').config({
  path: process.env.FNET_SYNC_ENV_FILE || path.resolve(__dirname, '..', '.env')
});
const mysql = require('mysql2/promise');

const BATCH_SIZE = 500;
const MAX_API_ATTEMPTS = 3;
const MYSQL_ATTEMPTS = 3;
const MACHINE_SYNC_INTERVAL_MS = 12_000;
const RECENT_USERS_SYNC_INTERVAL_MS = 90_000;
const FULL_USERS_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;
const USERS_ENDPOINT_PATH = '/api/fnet/sync-users';
const MACHINES_ENDPOINT_PATH = '/api/fnet/sync-machines';
const USER_COLUMNS = [
  'UserId',
  'UserName',
  'FirstName',
  'MiddleName',
  'LastName',
  'Phone',
  'Email',
  'RemainMoney',
  'FreeMoney',
  'PromotionMoney',
  'LastLoginDate',
  'UserType',
  'Status'
].join(', ');
const FULL_USERS_QUERY =
  `SELECT ${USER_COLUMNS} FROM usertb WHERE UserType = 2 AND Status = 1 ORDER BY UserId`;
const RECENT_USERS_QUERY =
  `SELECT ${USER_COLUMNS} FROM usertb WHERE UserType = 2 AND Status = 1 ` +
  'AND LastLoginDate >= CURDATE() - INTERVAL 2 DAY ORDER BY UserId';
const MACHINES_QUERY = `
  SELECT log.MachineName, log.Status, log.UserId, log.EnterDate, log.EnterTime, log.TimeUsed, log.EndDate
  FROM systemlogtb AS log
  INNER JOIN (
    SELECT MachineName,
      MAX(CONCAT(EnterDate, ' ', COALESCE(EnterTime, '00:00:00'))) AS LatestEntry
    FROM systemlogtb
    WHERE EnterDate >= CURDATE() - INTERVAL 2 DAY
      AND MachineName REGEXP '^MAY(0[1-9]|[1-3][0-9]|40)$'
    GROUP BY MachineName
  ) AS latest
    ON latest.MachineName = log.MachineName
    AND latest.LatestEntry = CONCAT(log.EnterDate, ' ', COALESCE(log.EnterTime, '00:00:00'))
  WHERE log.EnterDate >= CURDATE() - INTERVAL 2 DAY
    AND log.MachineName REGEXP '^MAY(0[1-9]|[1-3][0-9]|40)$'
  ORDER BY log.MachineName`;

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function isPrivateOrLoopbackIpv4(hostname) {
  if (hostname === 'localhost') return true;
  if (isIP(hostname) !== 4) return false;
  const [first, second] = hostname.split('.').map(Number);
  return first === 10 ||
    first === 127 ||
    first === 192 && second === 168 ||
    first === 172 && second >= 16 && second <= 31;
}

function getSyncEndpoint(rawUrl, endpointPath = USERS_ENDPOINT_PATH) {
  const baseUrl = new URL(rawUrl);
  if (baseUrl.protocol !== 'https:' &&
      !(baseUrl.protocol === 'http:' && isPrivateOrLoopbackIpv4(baseUrl.hostname))) {
    throw new Error('Use HTTPS for public API URLs; HTTP is only allowed on a private LAN.');
  }
  return new URL(endpointPath, baseUrl);
}

function signRequestBody(secret, body, timestamp = Date.now()) {
  const timestampHeader = String(timestamp);
  const signature = crypto.createHmac('sha256', secret)
    .update(timestampHeader)
    .update('.')
    .update(body)
    .digest('hex');
  return {
    'content-type': 'application/json',
    'x-timestamp': timestampHeader,
    'x-signature': signature
  };
}

function toSourceUser(row) {
  return {
    UserId: Number(row.UserId),
    UserName: row.UserName ?? '',
    FirstName: row.FirstName ?? '',
    MiddleName: row.MiddleName ?? '',
    LastName: row.LastName ?? '',
    Phone: row.Phone ?? '',
    Email: row.Email ?? '',
    RemainMoney: Number(row.RemainMoney ?? 0),
    FreeMoney: Number(row.FreeMoney ?? 0),
    PromotionMoney: Number(row.PromotionMoney ?? 0),
    LastLoginDate: row.LastLoginDate ?? null,
    UserType: Number(row.UserType),
    Status: Number(row.Status)
  };
}

function chunkRecords(records, batchSize = BATCH_SIZE) {
  const chunks = [];
  for (let offset = 0; offset < records.length; offset += batchSize) {
    chunks.push(records.slice(offset, offset + batchSize));
  }
  return chunks;
}

function formatDate(value) {
  if (value == null || value === '') return null;
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return String(value).slice(0, 10);
}

function formatTime(value) {
  if (value == null || value === '') return null;
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString().slice(11, 19);
  }
  const text = String(value);
  const match = text.match(/(?:^|\s)(\d{2}:\d{2}:\d{2})(?:\.\d+)?$/);
  return match ? match[1] : text;
}

function toMachineSnapshot(rows) {
  const latestRows = new Map();
  for (const row of rows) {
    if (!latestRows.has(row.MachineName)) latestRows.set(row.MachineName, row);
  }

  return Array.from({ length: 40 }, (_value, index) => {
    const MachineName = `MAY${String(index + 1).padStart(2, '0')}`;
    const row = latestRows.get(MachineName);
    if (!row) {
      return {
        MachineName,
        status: 'offline',
        UserId: null,
        EnterDate: null,
        EnterTime: null,
        TimeUsed: null
      };
    }

    const sourceStatus = Number(row.Status);
    const active = row.EndDate == null;
    const status = !active
      ? 'offline'
      : sourceStatus === 3
        ? 'occupied'
        : sourceStatus === 1 || sourceStatus === 2
          ? 'available'
          : 'offline';
    const userId = status === 'occupied' && row.UserId != null
      ? Number(row.UserId)
      : null;

    return {
      MachineName,
      status,
      UserId: Number.isSafeInteger(userId) && userId > 0 ? userId : null,
      EnterDate: formatDate(row.EnterDate),
      EnterTime: formatTime(row.EnterTime),
      TimeUsed: row.TimeUsed == null ? null : row.TimeUsed
    };
  });
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function postPayload(endpoint, secret, payload, label, fetchImpl = fetch) {
  const body = JSON.stringify(payload);
  for (let attempt = 1; attempt <= MAX_API_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: signRequestBody(secret, body),
        body
      });
      if (response.ok) return response.json();

      const responseText = await response.text();
      const error = new Error(
        `API rejected ${label} (HTTP ${response.status}): ${responseText.slice(0, 500)}`
      );
      if (response.status < 500) error.retryable = false;
      if (error.retryable === false || attempt === MAX_API_ATTEMPTS) throw error;
      console.error(`${error.message}; retrying (${attempt}/${MAX_API_ATTEMPTS}).`);
    } catch (error) {
      if (error.retryable === false || attempt === MAX_API_ATTEMPTS) throw error;
      console.error(`API request failed for ${label}; retrying (${attempt}/${MAX_API_ATTEMPTS}): ${error.message}`);
    }
    await delay(1000 * (2 ** (attempt - 1)));
  }
  throw new Error(`Could not send ${label}.`);
}

function isRetryableMysqlError(error) {
  return error.fatal === true || [
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'EHOSTUNREACH',
    'PROTOCOL_CONNECTION_LOST'
  ].includes(error.code);
}

function createFnetPool() {
  const port = Number(process.env.FNET_MYSQL_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('FNET_MYSQL_PORT must be a valid TCP port.');
  }
  return mysql.createPool({
    host: requiredEnv('FNET_MYSQL_HOST'),
    port,
    database: requiredEnv('FNET_MYSQL_DATABASE'),
    user: requiredEnv('FNET_MYSQL_USER'),
    password: requiredEnv('FNET_MYSQL_PASSWORD'),
    dateStrings: true,
    waitForConnections: true,
    connectionLimit: 2,
    connectTimeout: 10000
  });
}

async function queryFnet(pool, sql) {
  for (let attempt = 1; attempt <= MYSQL_ATTEMPTS; attempt += 1) {
    let connection;
    let discardConnection = false;
    try {
      connection = await pool.getConnection();
      await connection.query('SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED');
      const [rows] = await connection.query(sql);
      return rows;
    } catch (error) {
      discardConnection = Boolean(error.fatal);
      if (!isRetryableMysqlError(error) || attempt === MYSQL_ATTEMPTS) throw error;
      console.error(`FNet MySQL connection failed; retrying (${attempt}/${MYSQL_ATTEMPTS}): ${error.message}`);
    } finally {
      if (connection) {
        if (discardConnection) connection.destroy();
        else connection.release();
      }
    }
    await delay(1000 * (2 ** (attempt - 1)));
  }
  throw new Error('Could not query FNet MySQL.');
}

async function main() {
  const apiUrl = requiredEnv('FNET_SYNC_API_URL');
  const usersEndpoint = getSyncEndpoint(apiUrl, USERS_ENDPOINT_PATH);
  const machinesEndpoint = getSyncEndpoint(apiUrl, MACHINES_ENDPOINT_PATH);
  const secret = requiredEnv('FNET_SYNC_SECRET');
  if (secret.length < 32) throw new Error('FNET_SYNC_SECRET must contain at least 32 characters.');

  const pool = createFnetPool();
  const runningJobs = new Map();
  const timers = [];

  async function syncUsers(fullSync) {
    const rows = await queryFnet(pool, fullSync ? FULL_USERS_QUERY : RECENT_USERS_QUERY);
    const users = rows.map(toSourceUser);
    const mode = fullSync ? 'full member sync' : 'recent member sync';
    console.log(`${mode}: found ${users.length} eligible members.`);

    let synced = 0;
    for (const [index, batch] of chunkRecords(users).entries()) {
      const batchNumber = index + 1;
      const result = await postPayload(
        usersEndpoint,
        secret,
        { users: batch },
        `${mode} batch ${batchNumber}`
      );
      synced += result.synced;
      console.log(
        `${mode} batch ${batchNumber}: received=${result.received}, synced=${result.synced}, ` +
        `skipped=${result.skipped}, totalMembers=${result.totalMembers}.`
      );
    }
    console.log(`${mode} complete: ${synced}/${users.length} records upserted.`);
  }

  async function syncMachines() {
    const rows = await queryFnet(pool, MACHINES_QUERY);
    const machines = toMachineSnapshot(rows);
    const result = await postPayload(machinesEndpoint, secret, { machines }, 'machine snapshot');
    console.log(`Machine sync complete: ${result.synced}/40 machines.`);
  }

  async function runJob(name, job) {
    if (runningJobs.has(name)) {
      console.log(`${name} skipped because the previous run is still in progress.`);
      return runningJobs.get(name);
    }
    const run = Promise.resolve()
      .then(job)
      .finally(() => runningJobs.delete(name));
    runningJobs.set(name, run);
    return run;
  }

  if (process.argv.includes('--once')) {
    try {
      await Promise.all([
        runJob('machine sync', syncMachines),
        runJob('full member sync', () => syncUsers(true))
      ]);
    } finally {
      await pool.end();
    }
    return;
  }

  timers.push(setInterval(() => {
    void runJob('machine sync', syncMachines).catch((error) => {
      console.error(`machine sync failed: ${error.message}`);
    });
  }, MACHINE_SYNC_INTERVAL_MS));
  timers.push(setInterval(() => {
    void runJob('member sync', () => syncUsers(false)).catch((error) => {
      console.error(`recent member sync failed: ${error.message}`);
    });
  }, RECENT_USERS_SYNC_INTERVAL_MS));
  timers.push(setInterval(() => {
    void runJob('member sync', () => syncUsers(true)).catch((error) => {
      console.error(`daily full member sync failed: ${error.message}`);
    });
  }, FULL_USERS_SYNC_INTERVAL_MS));

  void runJob('machine sync', syncMachines).catch((error) => {
    console.error(`machine sync failed: ${error.message}`);
  });
  void runJob('member sync', () => syncUsers(true)).catch((error) => {
    console.error(`daily full member sync failed: ${error.message}`);
  });
  console.log('FNet sync service running: machines every 12s, recent members every 90s, full members every 24h.');

  await new Promise((resolve) => {
    process.once('SIGINT', resolve);
    process.once('SIGTERM', resolve);
  });
  timers.forEach(clearInterval);
  await Promise.all(Array.from(runningJobs.values(), (job) => job.catch(() => {})));
  await pool.end();
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`FNet sync failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  BATCH_SIZE,
  chunkRecords,
  getSyncEndpoint,
  signRequestBody,
  toMachineSnapshot,
  toSourceUser
};
