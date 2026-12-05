'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PC_STATUSES = new Set(['available', 'occupied', 'reserved', 'maintenance']);

function validateStatusChange(number, status, member) {
  if (!Number.isInteger(number) || number < 1 || number > 40 || !PC_STATUSES.has(status)) {
    throw new Error('Invalid PC number or status.');
  }
  if (member && (status !== 'reserved' || typeof member.id !== 'string' || member.id.length > 100 || !member.id ||
      typeof member.name !== 'string' || !member.name.trim() ||
      member.name.trim().length > 80 ||
      !(member.phoneLastFour === null ||
        typeof member.phoneLastFour === 'string' && /^\d{4}$/.test(member.phoneLastFour)))) {
    throw new Error('Invalid PC member details.');
  }
}

function updatePcStatus(pc, status, member) {
  const updated = { ...pc, status, updatedAt: Date.now() };
  if (status === 'occupied') {
    updated.gamingSessionId = pc.status === 'occupied' &&
      typeof pc.gamingSessionId === 'string' &&
      /^[a-f0-9-]{36}$/i.test(pc.gamingSessionId)
      ? pc.gamingSessionId
      : crypto.randomUUID();
  } else {
    delete updated.gamingSessionId;
  }
  if (status === 'reserved' && member) {
    updated.bookingId = member.id;
    updated.memberName = member.name.trim();
    updated.memberPhoneLastFour = member.phoneLastFour;
  } else {
    delete updated.bookingId;
    delete updated.memberName;
    delete updated.memberPhoneLastFour;
  }
  return updated;
}

function hasBookingMemberDetails(state) {
  return state.status === 'reserved' &&
    typeof state.bookingId === 'string' && state.bookingId.length > 0 && state.bookingId.length <= 100 &&
    typeof state.memberName === 'string' && Boolean(state.memberName.trim()) && state.memberName.trim().length <= 80 &&
    (state.memberPhoneLastFour === null ||
      typeof state.memberPhoneLastFour === 'string' && /^\d{4}$/.test(state.memberPhoneLastFour));
}

function hasUnlinkedMemberDetails(states) {
  return Object.values(states || {}).some((state) =>
    (state?.bookingId || state?.memberName || state?.memberPhoneLastFour) && !hasBookingMemberDetails(state));
}

function getPcZone(number) {
  if (number >= 1 && number <= 14) return 'Dàn Thường';
  if (number >= 15 && number <= 30) return 'Dàn VIP';
  if (number >= 31 && number <= 40) return 'Dàn Thi Đấu';
  return '';
}

function createDefaultPcStates() {
  return Array.from({ length: 40 }, (_value, index) => ({
    number: index + 1,
    status: 'available',
    updatedAt: 0,
    zone: getPcZone(index + 1)
  }));
}

function readPcStates(file) {
  if (!fs.existsSync(file)) return { states: createDefaultPcStates(), hasUnlinkedMemberDetails: false };

  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  const states = createDefaultPcStates();
  let hasMissingGamingSession = false;
  Object.values(parsed || {}).forEach((state) => {
    const number = Number(state?.number);
    if (Number.isInteger(number) && number >= 1 && number <= 40 && PC_STATUSES.has(state.status)) {
      const gamingSessionId = typeof state.gamingSessionId === 'string' &&
        /^[a-f0-9-]{36}$/i.test(state.gamingSessionId)
        ? state.gamingSessionId
        : null;
      if (state.status === 'occupied' && !gamingSessionId) hasMissingGamingSession = true;
      states[number - 1] = {
        number,
        status: state.status,
        updatedAt: Number(state.updatedAt) || 0,
        zone: getPcZone(number),
        ...(state.status === 'occupied'
          ? { gamingSessionId: gamingSessionId || crypto.randomUUID() }
          : {}),
        ...(hasBookingMemberDetails(state)
          ? {
            bookingId: state.bookingId,
            memberName: state.memberName.trim().slice(0, 80),
            memberPhoneLastFour: state.memberPhoneLastFour
          }
          : {})
      };
    }
  });
  return {
    states,
    hasUnlinkedMemberDetails: hasUnlinkedMemberDetails(parsed),
    hasMissingGamingSession
  };
}

function writePcStates(file, states) {
  const tempFile = `${file}.tmp`;
  try {
    fs.writeFileSync(tempFile, JSON.stringify(states, null, 2), 'utf8');
    fs.renameSync(tempFile, file);
  } catch (err) {
    try { fs.rmSync(tempFile, { force: true }); } catch {}
    throw err;
  }
}

function createJsonPcStore({ file = process.env.PC_STATE_FILE || path.join(__dirname, 'pc-states.json') } = {}) {
  let pcs = [];
  let initialized = false;

  return {
    async initialize() {
      if (initialized) return;
      const state = readPcStates(file);
      pcs = state.states;
      if (!fs.existsSync(file) || state.hasUnlinkedMemberDetails || state.hasMissingGamingSession) {
        writePcStates(file, pcs);
      }
      initialized = true;
    },
    async getAll() {
      if (!initialized) throw new Error('PC store has not been initialized.');
      return pcs.map((pc) => ({ ...pc }));
    },
    async setStatus(number, status, member = null) {
      if (!initialized) throw new Error('PC store has not been initialized.');
      validateStatusChange(number, status, member);
      const updated = pcs.map((pc) => pc.number === number ? updatePcStatus(pc, status, member) : pc);
      writePcStates(file, updated);
      pcs = updated;
      return this.getAll();
    },
    async close() {}
  };
}

function createMemoryPcStore() {
  let pcs = createDefaultPcStates();
  return {
    async initialize() {},
    async getAll() {
      return pcs.map((pc) => ({ ...pc }));
    },
    async setStatus(number, status, member = null) {
      validateStatusChange(number, status, member);
      pcs = pcs.map((pc) => pc.number === number ? updatePcStatus(pc, status, member) : pc);
      return this.getAll();
    },
    async close() {}
  };
}

module.exports = { createJsonPcStore, createMemoryPcStore, getPcZone };
