'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MACHINE_STATUSES = new Set(['available', 'occupied', 'offline']);

function invalidInput(message) {
  const error = new Error(message);
  error.code = 'INVALID_INPUT';
  return error;
}

function normalizeOptionalText(value, field, maxLength = 64) {
  if (value == null || value === '') return null;
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value !== 'string' || value.length > maxLength) {
    throw invalidInput(`Trường ${field} không hợp lệ.`);
  }
  return value;
}

function normalizeFnetMachine(machine) {
  if (!machine || typeof machine !== 'object' || Array.isArray(machine)) {
    throw invalidInput('Mỗi máy phải là một object.');
  }
  if (typeof machine.MachineName !== 'string' ||
      !/^MAY(?:0[1-9]|[1-3][0-9]|40)$/.test(machine.MachineName)) {
    throw invalidInput('MachineName phải nằm trong MAY01 đến MAY40.');
  }
  if (!MACHINE_STATUSES.has(machine.status)) {
    throw invalidInput('Trạng thái máy FNet không hợp lệ.');
  }

  const userId = machine.UserId == null || machine.UserId === '' ? null : Number(machine.UserId);
  if (userId !== null && (!Number.isSafeInteger(userId) || userId <= 0)) {
    throw invalidInput('UserId của máy không hợp lệ.');
  }
  let timeUsed = machine.TimeUsed ?? null;
  if (typeof timeUsed === 'number') {
    if (!Number.isFinite(timeUsed) || timeUsed < 0) throw invalidInput('TimeUsed không hợp lệ.');
  } else if (timeUsed !== null) {
    if (typeof timeUsed !== 'string' || timeUsed.length > 64) {
      throw invalidInput('TimeUsed không hợp lệ.');
    }
  }

  return {
    machineName: machine.MachineName,
    number: Number(machine.MachineName.slice(3)),
    status: machine.status,
    userId: machine.status === 'occupied' ? userId : null,
    enterDate: normalizeOptionalText(machine.EnterDate, 'EnterDate'),
    enterTime: normalizeOptionalText(machine.EnterTime, 'EnterTime'),
    timeUsed,
    syncedAt: Date.now()
  };
}

function isValidMachine(machine) {
  return machine &&
    /^MAY(?:0[1-9]|[1-3][0-9]|40)$/.test(machine.machineName) &&
    Number.isInteger(machine.number) && machine.number === Number(machine.machineName.slice(3)) &&
    MACHINE_STATUSES.has(machine.status) &&
    (machine.userId === null || Number.isSafeInteger(machine.userId) && machine.userId > 0) &&
    (machine.enterDate === null || typeof machine.enterDate === 'string') &&
    (machine.enterTime === null || typeof machine.enterTime === 'string') &&
    (machine.timeUsed === null || typeof machine.timeUsed === 'string' ||
      typeof machine.timeUsed === 'number' && Number.isFinite(machine.timeUsed) && machine.timeUsed >= 0) &&
    Number.isSafeInteger(machine.syncedAt);
}

function validateSnapshot(machines) {
  if (!Array.isArray(machines) || machines.length !== 40 || !machines.every(isValidMachine)) {
    throw invalidInput('Đồng bộ máy phải có đủ 40 bản ghi hợp lệ.');
  }
  const numbers = new Set(machines.map((machine) => machine.number));
  if (numbers.size !== 40) throw invalidInput('Danh sách máy bị trùng hoặc thiếu máy.');
}

function createJsonFnetMachineStore({
  file = process.env.FNET_MACHINES_FILE || path.join(__dirname, 'fnet-machines.json')
} = {}) {
  let machines = [];

  return {
    async initialize() {
      if (!fs.existsSync(file)) return;
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      validateSnapshot(parsed);
      machines = parsed;
    },
    async replaceAll(updates) {
      validateSnapshot(updates);
      const next = updates.slice().sort((a, b) => a.number - b.number);
      const tempFile = `${file}.tmp`;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(tempFile, JSON.stringify(next, null, 2), 'utf8');
        fs.renameSync(tempFile, file);
        machines = next;
      } catch (error) {
        try { fs.rmSync(tempFile, { force: true }); } catch {}
        throw error;
      }
      return machines.map((machine) => ({ ...machine }));
    },
    async getAll() {
      return machines.map((machine) => ({ ...machine }));
    },
    async close() {}
  };
}

function createMemoryFnetMachineStore() {
  let machines = [];
  return {
    async initialize() {},
    async replaceAll(updates) {
      validateSnapshot(updates);
      machines = updates.slice().sort((a, b) => a.number - b.number);
      return machines.map((machine) => ({ ...machine }));
    },
    async getAll() {
      return machines.map((machine) => ({ ...machine }));
    },
    async close() {}
  };
}

module.exports = {
  createJsonFnetMachineStore,
  createMemoryFnetMachineStore,
  normalizeFnetMachine
};
