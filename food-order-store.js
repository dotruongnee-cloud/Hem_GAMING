'use strict';

const fs = require('fs');
const path = require('path');

function cloneOrder(order) {
  return { ...order, items: order.items.map((item) => ({ ...item })) };
}

function isValidOrder(order) {
  if (!order || typeof order.id !== 'string' || !order.id ||
      !Number.isInteger(order.orderNumber) || order.orderNumber < 1 ||
      !Number.isInteger(order.pcNumber) || order.pcNumber < 1 || order.pcNumber > 40 ||
      !Array.isArray(order.items) || order.items.length === 0 ||
      !Number.isInteger(order.total) || order.total < 0 ||
      !Number.isFinite(order.createdAt) || typeof order.createdBy !== 'string' ||
      !['pending', 'completed'].includes(order.status)) return false;

  const itemIds = new Set();
  const itemsAreValid = order.items.every((item) => {
    if (!item || typeof item.id !== 'string' || !item.id || itemIds.has(item.id) ||
        typeof item.name !== 'string' || !item.name ||
        !Number.isInteger(item.unitPrice) || item.unitPrice < 0 ||
        !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99 ||
        item.lineTotal !== item.unitPrice * item.quantity) return false;
    itemIds.add(item.id);
    return true;
  });
  if (!itemsAreValid || order.total !== order.items.reduce((sum, item) => sum + item.lineTotal, 0)) return false;

  if (order.status === 'completed') {
    return Number.isFinite(order.completedAt) &&
      typeof order.completedBy === 'string' && typeof order.shiftKey === 'string' &&
      typeof order.shiftLabel === 'string';
  }
  return order.completedAt === null && order.completedBy === null &&
    order.shiftKey === null && order.shiftLabel === null;
}

function validateOrders(orders) {
  if (!Array.isArray(orders) || !orders.every(isValidOrder)) {
    throw new Error('Invalid food order data.');
  }
  const ids = new Set();
  const numbers = new Set();
  for (const order of orders) {
    if (ids.has(order.id) || numbers.has(order.orderNumber)) {
      throw new Error('Duplicate food order ID or number.');
    }
    ids.add(order.id);
    numbers.add(order.orderNumber);
  }
}

function createFoodOrderStore({ file = process.env.FOOD_ORDER_FILE || path.join(__dirname, 'food-orders.json') } = {}) {
  let orders = [];

  function save(nextOrders) {
    validateOrders(nextOrders);
    const tempFile = `${file}.tmp`;
    try {
      fs.writeFileSync(tempFile, JSON.stringify(nextOrders, null, 2), 'utf8');
      fs.renameSync(tempFile, file);
      orders = nextOrders;
    } catch (err) {
      try { fs.rmSync(tempFile, { force: true }); } catch {}
      throw err;
    }
  }

  return {
    async initialize() {
      if (!fs.existsSync(file)) return;
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      validateOrders(parsed);
      orders = parsed.map(cloneOrder);
    },
    async getAll() {
      return orders.map(cloneOrder);
    },
    async create(order) {
      const orderNumber = orders.reduce((max, existing) => Math.max(max, existing.orderNumber), 0) + 1;
      const nextOrder = {
        ...order,
        orderNumber,
        status: 'pending',
        completedAt: null,
        completedBy: null,
        shiftKey: null,
        shiftLabel: null
      };
      if (!isValidOrder(nextOrder)) throw new Error('Invalid food order.');
      save([...orders, nextOrder]);
      return cloneOrder(nextOrder);
    },
    async complete(id, completion) {
      const existing = orders.find((order) => order.id === id);
      if (!existing || existing.status !== 'pending') return null;
      const completedOrder = {
        ...existing,
        status: 'completed',
        completedAt: completion.completedAt,
        completedBy: completion.completedBy,
        shiftKey: completion.shiftKey,
        shiftLabel: completion.shiftLabel
      };
      if (!isValidOrder(completedOrder)) throw new Error('Invalid food order completion.');
      save(orders.map((order) => order.id === id ? completedOrder : order));
      return cloneOrder(completedOrder);
    },
    async close() {}
  };
}

function createMemoryFoodOrderStore() {
  let orders = [];
  return {
    async initialize() {},
    async getAll() {
      return orders.map(cloneOrder);
    },
    async create(order) {
      const orderNumber = orders.reduce((max, existing) => Math.max(max, existing.orderNumber), 0) + 1;
      const nextOrder = {
        ...order,
        orderNumber,
        status: 'pending',
        completedAt: null,
        completedBy: null,
        shiftKey: null,
        shiftLabel: null
      };
      if (!isValidOrder(nextOrder)) throw new Error('Invalid food order.');
      orders = [...orders, nextOrder];
      return cloneOrder(nextOrder);
    },
    async complete(id, completion) {
      const existing = orders.find((order) => order.id === id);
      if (!existing || existing.status !== 'pending') return null;
      const completedOrder = {
        ...existing,
        status: 'completed',
        completedAt: completion.completedAt,
        completedBy: completion.completedBy,
        shiftKey: completion.shiftKey,
        shiftLabel: completion.shiftLabel
      };
      if (!isValidOrder(completedOrder)) throw new Error('Invalid food order completion.');
      orders = orders.map((order) => order.id === id ? completedOrder : order);
      return cloneOrder(completedOrder);
    },
    async close() {}
  };
}

module.exports = {
  createFoodOrderStore,
  createMemoryFoodOrderStore,
  isValidOrder
};
