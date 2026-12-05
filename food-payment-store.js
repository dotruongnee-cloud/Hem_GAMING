'use strict';

const fs = require('node:fs');
const path = require('node:path');

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function getNextReference(payments) {
  const lastNumber = payments.reduce((maximum, payment) => {
    const match = /^DH(\d+)$/.exec(payment.reference);
    return match ? Math.max(maximum, Number(match[1])) : maximum;
  }, 0);
  return `DH${String(lastNumber + 1).padStart(3, '0')}`;
}

function isValidPayment(payment) {
  const validItems = Array.isArray(payment?.items) && payment.items.length > 0 &&
    payment.items.every((item) => item &&
      typeof item.id === 'string' && item.id &&
      typeof item.name === 'string' && item.name &&
      Number.isInteger(item.unitPrice) && item.unitPrice >= 0 &&
      Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= 99 &&
      item.lineTotal === item.unitPrice * item.quantity &&
      (item.recipe === undefined || Array.isArray(item.recipe)));
  const isLegacyReference = typeof payment?.reference === 'string' &&
    /^HEM[A-F0-9]{10}$/.test(payment.reference);
  const isNewReference = typeof payment?.reference === 'string' && /^DH\d{3,}$/.test(payment.reference);
  const expectedTransferMemo = 'LoaVang TKPLD6CB';
  const legacyTransferMemo = `LoaVang TKPLD6CB ${payment?.reference}`;
  const validTransferMemo = payment?.paymentMethod === 'transfer'
    ? payment?.transferMemo === expectedTransferMemo ||
      payment?.transferMemo === legacyTransferMemo ||
      (isLegacyReference && (payment.transferMemo === undefined || payment.transferMemo === null))
    : payment?.transferMemo === undefined || payment.transferMemo === null;
  return Boolean(payment &&
    typeof payment.id === 'string' && payment.id &&
    (isLegacyReference || isNewReference) &&
    (payment.paymentMethod === 'transfer' || payment.paymentMethod === 'cash') &&
    validTransferMemo &&
    (payment.pcNumber === null ||
      (Number.isInteger(payment.pcNumber) && payment.pcNumber >= 1 && payment.pcNumber <= 40)) &&
    (payment.seatName === undefined ||
      (typeof payment.seatName === 'string' && payment.seatName.trim() && payment.seatName.length <= 80)) &&
    (payment.note === undefined ||
      (typeof payment.note === 'string' && payment.note.length <= 300)) &&
    validItems &&
    Number.isSafeInteger(payment.total) && payment.total >= 0 &&
    payment.total === payment.items.reduce((sum, item) => sum + item.lineTotal, 0) &&
    Number.isFinite(payment.createdAt) && Number.isFinite(payment.expiresAt) &&
    payment.expiresAt > payment.createdAt &&
    ['preparing', 'pending', 'confirming', 'paid', 'cancelled', 'expired'].includes(payment.status) &&
    (payment.customerNotifiedAt === null || Number.isFinite(payment.customerNotifiedAt)) &&
    (payment.orderId === null || typeof payment.orderId === 'string') &&
    (payment.paidAt === null || Number.isFinite(payment.paidAt)) &&
    (payment.confirmedBy === null || typeof payment.confirmedBy === 'string') &&
    (payment.transactionReference === null || typeof payment.transactionReference === 'string') &&
    (payment.status === 'paid'
      ? typeof payment.orderId === 'string' && Number.isFinite(payment.paidAt) &&
        typeof payment.confirmedBy === 'string' && payment.confirmedBy.length > 0 &&
        (payment.paymentMethod === 'transfer'
          ? payment.transactionReference === null ||
            (typeof payment.transactionReference === 'string' && payment.transactionReference.length > 0)
          : typeof payment.transactionReference === 'string' && payment.transactionReference.length > 0)
      : payment.status === 'confirming'
        ? payment.orderId === null && payment.paidAt === null && payment.confirmedBy === null &&
          (payment.transactionReference === null || typeof payment.transactionReference === 'string')
        : payment.orderId === null && payment.paidAt === null &&
          payment.confirmedBy === null && payment.transactionReference === null));
}

function validatePayments(payments) {
  if (!Array.isArray(payments) || !payments.every(isValidPayment)) {
    throw new Error('Invalid food payment data.');
  }
  const ids = new Set();
  const references = new Set();
  for (const payment of payments) {
    if (ids.has(payment.id) || references.has(payment.reference)) {
      throw new Error('Duplicate food payment ID or reference.');
    }
    ids.add(payment.id);
    references.add(payment.reference);
  }
}

function hasDuplicateTransactionReference(payments, paymentId, method, reference) {
  if (method !== 'transfer' || typeof reference !== 'string') return false;
  const normalizedReference = reference.trim().toLocaleUpperCase('en-US');
  return payments.some((payment) =>
    payment.id !== paymentId &&
    (payment.status === 'paid' || payment.status === 'confirming') &&
    payment.paymentMethod === 'transfer' &&
    payment.transactionReference?.trim().toLocaleUpperCase('en-US') === normalizedReference);
}

function createDuplicateTransactionError() {
  const error = new Error('Mã giao dịch này đã được ghi nhận cho một yêu cầu khác.');
  error.code = 'DUPLICATE_PAYMENT_REFERENCE';
  return error;
}

function createFoodPaymentStore({
  file = process.env.FOOD_PAYMENT_FILE || path.join(__dirname, 'food-payments.json')
} = {}) {
  let payments = [];

  function save(nextPayments) {
    validatePayments(nextPayments);
    const temporaryFile = `${file}.tmp`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(temporaryFile, JSON.stringify(nextPayments, null, 2), 'utf8');
    fs.renameSync(temporaryFile, file);
    payments = nextPayments;
  }

  function expirePending(now = Date.now()) {
    const nextPayments = payments.map((payment) =>
      payment.status === 'pending' && payment.expiresAt <= now
        ? { ...payment, status: 'expired' }
        : payment);
    if (nextPayments.some((payment, index) => payment !== payments[index])) save(nextPayments);
  }

  return {
    async initialize() {
      if (!fs.existsSync(file)) return;
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      validatePayments(parsed);
      payments = parsed.map((payment) => ({
        ...payment,
        status: payment.status === 'confirming'
          ? 'pending'
          : payment.status === 'preparing'
            ? 'cancelled'
            : payment.status,
        transactionReference: payment.status === 'confirming' ? null : payment.transactionReference
      }));
      expirePending();
    },
    async create(payment) {
      const now = payment.createdAt;
      expirePending(now);
      if (payments.some((existing) => existing.id === payment.id)) {
        throw new Error('Duplicate food payment ID.');
      }
      const reference = payment.reference || getNextReference(payments);
      if (payments.some((existing) => existing.reference === reference)) {
        throw new Error('Duplicate food payment reference.');
      }
      const nextPayment = {
        ...payment,
        reference,
        transferMemo: payment.paymentMethod === 'transfer'
          ? 'LoaVang TKPLD6CB'
          : null,
        status: 'preparing',
        customerNotifiedAt: null,
        orderId: null,
        paidAt: null,
        confirmedBy: null,
        transactionReference: null
      };
      if (!isValidPayment(nextPayment)) throw new Error('Invalid food payment.');
      save([...payments, nextPayment]);
      return clone(nextPayment);
    },
    async activate(id) {
      const existing = payments.find((payment) => payment.id === id && payment.status === 'preparing');
      if (!existing) return null;
      if (existing.expiresAt <= Date.now()) {
        const expired = { ...existing, status: 'expired' };
        save(payments.map((payment) => payment.id === id ? expired : payment));
        return null;
      }
      const updated = { ...existing, status: 'pending' };
      save(payments.map((payment) => payment.id === id ? updated : payment));
      return clone(updated);
    },
    async getAll() {
      expirePending();
      return clone(payments);
    },
    async getPending() {
      expirePending();
      return clone(payments
        .filter((payment) => payment.status === 'pending')
        .sort((a, b) => a.createdAt - b.createdAt));
    },
    async getById(id) {
      expirePending();
      const payment = payments.find((item) => item.id === id);
      return payment ? clone(payment) : null;
    },
    async notifyCustomerPaid(id) {
      expirePending();
      const existing = payments.find((payment) => payment.id === id);
      if (!existing || existing.status !== 'pending') return null;
      if (existing.customerNotifiedAt !== null) return clone(existing);
      const updated = { ...existing, customerNotifiedAt: Date.now() };
      save(payments.map((payment) => payment.id === id ? updated : payment));
      return clone(updated);
    },
    async beginConfirmation(id, transactionReference = null) {
      expirePending();
      const existing = payments.find((payment) => payment.id === id);
      if (!existing || existing.status !== 'pending') return null;
      if (hasDuplicateTransactionReference(payments, id, existing.paymentMethod, transactionReference)) {
        throw createDuplicateTransactionError();
      }
      const updated = { ...existing, status: 'confirming', transactionReference };
      save(payments.map((payment) => payment.id === id ? updated : payment));
      return clone(updated);
    },
    async markPaid(id, confirmation) {
      const existing = payments.find((payment) => payment.id === id);
      if (!existing || (existing.status !== 'pending' && existing.status !== 'confirming')) return null;
      if (hasDuplicateTransactionReference(payments, id, existing.paymentMethod, confirmation.transactionReference)) {
        throw createDuplicateTransactionError();
      }
      const updated = {
        ...existing,
        status: 'paid',
        orderId: confirmation.orderId,
        paidAt: confirmation.paidAt,
        confirmedBy: confirmation.confirmedBy,
        transactionReference: confirmation.transactionReference
      };
      if (!isValidPayment(updated)) throw new Error('Invalid food payment confirmation.');
      save(payments.map((payment) => payment.id === id ? updated : payment));
      return clone(updated);
    },
    async releaseConfirmation(id) {
      const existing = payments.find((payment) => payment.id === id);
      if (!existing || existing.status !== 'confirming') return null;
      const updated = { ...existing, status: 'pending', transactionReference: null };
      save(payments.map((payment) => payment.id === id ? updated : payment));
      return clone(updated);
    },
    async cancel(id) {
      expirePending();
      const existing = payments.find((payment) => payment.id === id);
      if (!existing || !['preparing', 'pending'].includes(existing.status)) return null;
      const updated = { ...existing, status: 'cancelled' };
      save(payments.map((payment) => payment.id === id ? updated : payment));
      return clone(updated);
    },
    async close() {}
  };
}

function createMemoryFoodPaymentStore() {
  const payments = [];
  return {
    async initialize() {},
    async create(payment) {
      const reference = payment.reference || getNextReference(payments);
      if (payments.some((existing) => existing.id === payment.id ||
          existing.reference === reference)) {
        throw new Error('Duplicate food payment ID or reference.');
      }
      const nextPayment = {
        ...payment,
        reference,
        transferMemo: payment.paymentMethod === 'transfer'
          ? 'LoaVang TKPLD6CB'
          : null,
        status: 'preparing',
        customerNotifiedAt: null,
        orderId: null,
        paidAt: null,
        confirmedBy: null,
        transactionReference: null
      };
      if (!isValidPayment(nextPayment)) throw new Error('Invalid food payment.');
      payments.push(clone(nextPayment));
      return clone(nextPayment);
    },
    async activate(id) {
      const payment = payments.find((item) => item.id === id && item.status === 'preparing');
      if (!payment || payment.expiresAt <= Date.now()) return null;
      payment.status = 'pending';
      return clone(payment);
    },
    async getAll() { return clone(payments); },
    async getPending() {
      const now = Date.now();
      payments.forEach((payment) => {
        if (payment.status === 'pending' && payment.expiresAt <= now) payment.status = 'expired';
      });
      return clone(payments.filter((payment) => payment.status === 'pending').sort((a, b) => a.createdAt - b.createdAt));
    },
    async getById(id) {
      const payment = payments.find((item) => item.id === id);
      if (payment?.status === 'pending' && payment.expiresAt <= Date.now()) payment.status = 'expired';
      return payment ? clone(payment) : null;
    },
    async notifyCustomerPaid(id) {
      const payment = payments.find((item) => item.id === id && item.status === 'pending');
      if (!payment) return null;
      payment.customerNotifiedAt = Date.now();
      return clone(payment);
    },
    async beginConfirmation(id, transactionReference = null) {
      const payment = payments.find((item) => item.id === id && item.status === 'pending' && item.expiresAt > Date.now());
      if (!payment) return null;
      if (hasDuplicateTransactionReference(payments, id, payment.paymentMethod, transactionReference)) {
        throw createDuplicateTransactionError();
      }
      payment.status = 'confirming';
      payment.transactionReference = transactionReference;
      return clone(payment);
    },
    async markPaid(id, confirmation) {
      const payment = payments.find((item) => item.id === id && ['pending', 'confirming'].includes(item.status));
      if (!payment) return null;
      if (hasDuplicateTransactionReference(payments, id, payment.paymentMethod, confirmation.transactionReference)) {
        throw createDuplicateTransactionError();
      }
      Object.assign(payment, {
        status: 'paid',
        orderId: confirmation.orderId,
        paidAt: confirmation.paidAt,
        confirmedBy: confirmation.confirmedBy,
        transactionReference: confirmation.transactionReference
      });
      if (!isValidPayment(payment)) throw new Error('Invalid food payment confirmation.');
      return clone(payment);
    },
    async releaseConfirmation(id) {
      const payment = payments.find((item) => item.id === id && item.status === 'confirming');
      if (!payment) return null;
      payment.status = 'pending';
      payment.transactionReference = null;
      return clone(payment);
    },
    async cancel(id) {
      const payment = payments.find((item) => item.id === id && ['preparing', 'pending'].includes(item.status));
      if (!payment) return null;
      payment.status = 'cancelled';
      return clone(payment);
    },
    async close() {}
  };
}

module.exports = {
  createFoodPaymentStore,
  createMemoryFoodPaymentStore,
  isValidPayment,
  hasDuplicateTransactionReference
};
