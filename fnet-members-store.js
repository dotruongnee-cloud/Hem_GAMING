'use strict';

const fs = require('node:fs');
const path = require('node:path');

function invalidInput(message) {
  const error = new Error(message);
  error.code = 'INVALID_INPUT';
  return error;
}

function requiredText(value, field, maxLength) {
  if (typeof value !== 'string' || value.length > maxLength) {
    throw invalidInput(`Trường ${field} không hợp lệ.`);
  }
  return value.trim();
}

function normalizeMoney(value, field) {
  const amount = value == null ? 0 : Number(value);
  if (!Number.isSafeInteger(amount)) throw invalidInput(`Trường ${field} không hợp lệ.`);
  return amount;
}

function normalizeLastLoginDate(value) {
  if (value == null || value === '' || value === '0000-00-00') return null;
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw invalidInput('Trường LastLoginDate không hợp lệ.');
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw invalidInput('Trường LastLoginDate không hợp lệ.');
  }
  return value;
}

function normalizeFnetMember(user) {
  if (!user || typeof user !== 'object' || Array.isArray(user)) {
    throw invalidInput('Mỗi hội viên phải là một object.');
  }
  if (Number(user.UserType) !== 2 || Number(user.Status) !== 1) return null;

  const fnetUserId = Number(user.UserId);
  if (!Number.isSafeInteger(fnetUserId) || fnetUserId <= 0) {
    throw invalidInput('UserId phải là số nguyên dương.');
  }
  const firstName = requiredText(user.FirstName ?? '', 'FirstName', 100);
  const middleName = requiredText(user.MiddleName ?? '', 'MiddleName', 100);
  const lastName = requiredText(user.LastName ?? '', 'LastName', 100);

  return {
    fnetUserId,
    username: requiredText(user.UserName ?? '', 'UserName', 128),
    firstName,
    middleName,
    lastName,
    fullName: [firstName, middleName, lastName].filter(Boolean).join(' '),
    phone: requiredText(user.Phone ?? '', 'Phone', 32),
    email: requiredText(user.Email ?? '', 'Email', 254),
    remainMoney: normalizeMoney(user.RemainMoney, 'RemainMoney'),
    freeMoney: normalizeMoney(user.FreeMoney, 'FreeMoney'),
    promotionMoney: normalizeMoney(user.PromotionMoney, 'PromotionMoney'),
    lastLoginDate: normalizeLastLoginDate(user.LastLoginDate),
    syncedAt: Date.now()
  };
}

function isValidMember(member) {
  return member &&
    Number.isSafeInteger(member.fnetUserId) && member.fnetUserId > 0 &&
    ['username', 'firstName', 'middleName', 'lastName', 'fullName', 'phone', 'email']
      .every((field) => typeof member[field] === 'string') &&
    ['remainMoney', 'freeMoney', 'promotionMoney', 'syncedAt']
      .every((field) => Number.isSafeInteger(member[field])) &&
    (member.lastLoginDate === null ||
      typeof member.lastLoginDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(member.lastLoginDate));
}

function validateMembers(members) {
  if (!Array.isArray(members) || !members.every(isValidMember)) {
    throw new Error('Invalid FNet member data.');
  }
  const ids = new Set();
  for (const member of members) {
    if (ids.has(member.fnetUserId)) throw invalidInput('Trùng UserId trong một lô hội viên.');
    ids.add(member.fnetUserId);
  }
}

function createJsonFnetMemberStore({
  file = process.env.FNET_MEMBERS_FILE || path.join(__dirname, 'fnet-members.json')
} = {}) {
  let members = [];

  return {
    async initialize() {
      if (!fs.existsSync(file)) return;
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      validateMembers(parsed);
      members = parsed;
    },
    async upsertMany(updates) {
      validateMembers(updates);
      const nextById = new Map(members.map((member) => [member.fnetUserId, member]));
      for (const member of updates) nextById.set(member.fnetUserId, member);
      const next = [...nextById.values()].sort((a, b) => a.fnetUserId - b.fnetUserId);
      const tempFile = `${file}.tmp`;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(tempFile, JSON.stringify(next, null, 2), 'utf8');
        fs.renameSync(tempFile, file);
        members = next;
      } catch (error) {
        try { fs.rmSync(tempFile, { force: true }); } catch {}
        throw error;
      }
      return { upserted: updates.length, total: members.length };
    },
    async getAll() {
      return members.map((member) => ({ ...member }));
    },
    async close() {}
  };
}

function createMemoryFnetMemberStore() {
  let members = [];
  return {
    async initialize() {},
    async upsertMany(updates) {
      validateMembers(updates);
      const nextById = new Map(members.map((member) => [member.fnetUserId, member]));
      for (const member of updates) nextById.set(member.fnetUserId, member);
      members = [...nextById.values()].sort((a, b) => a.fnetUserId - b.fnetUserId);
      return { upserted: updates.length, total: members.length };
    },
    async getAll() {
      return members.map((member) => ({ ...member }));
    },
    async close() {}
  };
}

module.exports = {
  createJsonFnetMemberStore,
  createMemoryFnetMemberStore,
  normalizeFnetMember
};
