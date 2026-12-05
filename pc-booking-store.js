'use strict';

const fs = require('fs');
const path = require('path');

const VALID_ROOMS = new Set(['Phòng máy lạnh 24/7', 'Phòng hút thuốc (không máy lạnh)']);

function cloneBookings(bookings) {
  return bookings.map((booking) => ({ ...booking }));
}

function isValidBooking(booking) {
  return booking && typeof booking.id === 'string' &&
    Number.isInteger(booking.number) && booking.number >= 1 && booking.number <= 40 &&
    typeof booking.name === 'string' && booking.name.length > 0 && booking.name.length <= 80 &&
    (booking.phoneLastFour === null ||
      typeof booking.phoneLastFour === 'string' && /^\d{4}$/.test(booking.phoneLastFour)) &&
    (booking.arrivalAt == null ||
      Number.isSafeInteger(booking.arrivalAt) && booking.arrivalAt > 0 &&
      Number.isFinite(new Date(booking.arrivalAt).getTime())) &&
    VALID_ROOMS.has(booking.room) && Number.isFinite(booking.createdAt);
}

function createJsonPcBookingStore({ file = process.env.PC_BOOKING_FILE || path.join(__dirname, 'pc-bookings.json') } = {}) {
  let bookings = [];

  return {
    async initialize() {
      if (!fs.existsSync(file)) return [];
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!Array.isArray(parsed) || !parsed.every(isValidBooking)) throw new Error('Invalid PC booking data.');
      bookings = parsed.map(({ id, number, name, phoneLastFour, room, arrivalAt, createdAt }) => ({
        id,
        number,
        name,
        phoneLastFour,
        room,
        ...(arrivalAt == null ? {} : { arrivalAt }),
        createdAt
      }));
      return cloneBookings(bookings);
    },
    async getAll() {
      return cloneBookings(bookings);
    },
    async saveAll(updatedBookings) {
      const next = cloneBookings(updatedBookings);
      const tempFile = `${file}.tmp`;
      try {
        fs.writeFileSync(tempFile, JSON.stringify(next, null, 2), 'utf8');
        fs.renameSync(tempFile, file);
        bookings = next;
      } catch (err) {
        try { fs.rmSync(tempFile, { force: true }); } catch {}
        throw err;
      }
    },
    async close() {}
  };
}

function createMemoryPcBookingStore() {
  let bookings = [];
  return {
    async initialize() {
      return cloneBookings(bookings);
    },
    async getAll() {
      return cloneBookings(bookings);
    },
    async saveAll(updatedBookings) {
      bookings = cloneBookings(updatedBookings);
    },
    async close() {}
  };
}

module.exports = { createJsonPcBookingStore, createMemoryPcBookingStore };
