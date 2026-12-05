'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const foodMenu = require('./food-menu.json');
const { isValidOrder: isValidLegacyOrder } = require('./food-order-store');

const POS_DATA_VERSION = 1;
const PRODUCT_TYPES = new Set(['food', 'drink', 'retail', 'service']);
const PRODUCT_IMAGE_PATH = /^\/uploads\/products\/[0-9a-f-]+\.(?:jpg|png|webp|gif)$/i;
const ORDER_STATUSES = new Set(['pending', 'preparing', 'completed', 'cancelled', 'refunded']);
const MAX_ORDER_ITEMS = 100;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createStoreError(message, code = 'INVALID_INPUT') {
  const error = new Error(message);
  error.code = code;
  return error;
}

function isPositiveNumber(value) {
  return Number.isFinite(value) && value > 0;
}

function isValidRecipe(recipe) {
  if (!Array.isArray(recipe) || recipe.length > 100) return false;
  const seen = new Set();
  return recipe.every((line) => {
    if (!line || typeof line.inventoryItemId !== 'string' ||
        !line.inventoryItemId || seen.has(line.inventoryItemId) ||
        !isPositiveNumber(line.quantity)) return false;
    seen.add(line.inventoryItemId);
    return true;
  });
}

function isValidCatalogItem(item) {
  return Boolean(item && typeof item.id === 'string' && item.id &&
    typeof item.name === 'string' && item.name.trim() &&
    typeof item.category === 'string' && item.category.trim() &&
    typeof item.description === 'string' &&
    Number.isInteger(item.price) && item.price >= 0 &&
    typeof item.icon === 'string' &&
    (item.imageUrl === undefined || (typeof item.imageUrl === 'string' &&
      item.imageUrl.length <= 160 &&
      (item.imageUrl === '' || PRODUCT_IMAGE_PATH.test(item.imageUrl)))) &&
    PRODUCT_TYPES.has(item.type) &&
    typeof item.enabled === 'boolean' &&
    typeof item.archived === 'boolean' &&
    isValidRecipe(item.recipe));
}

function isValidInventoryItem(item) {
  if (!item || typeof item.id !== 'string' || !item.id ||
      typeof item.name !== 'string' || !item.name.trim() ||
      typeof item.category !== 'string' ||
      typeof item.baseUnit !== 'string' || !item.baseUnit.trim() ||
      !Number.isFinite(item.onHand) || item.onHand < 0 ||
      !Number.isFinite(item.lowStockAt) || item.lowStockAt < 0 ||
      typeof item.tracked !== 'boolean' ||
      typeof item.archived !== 'boolean' ||
      !Array.isArray(item.units) || item.units.length === 0) return false;

  const unitNames = new Set();
  let includesBaseUnit = false;
  for (const unit of item.units) {
    if (!unit || typeof unit.name !== 'string' || !unit.name.trim() ||
        !isPositiveNumber(unit.factor)) return false;
    const key = unit.name.trim().toLocaleLowerCase('vi');
    if (unitNames.has(key)) return false;
    unitNames.add(key);
    if (key === item.baseUnit.trim().toLocaleLowerCase('vi') && unit.factor === 1) {
      includesBaseUnit = true;
    }
  }
  return includesBaseUnit;
}

function isValidOrder(order) {
  if (!order || typeof order.id !== 'string' || !order.id ||
      !Number.isInteger(order.orderNumber) || order.orderNumber < 1 ||
      !(order.pcNumber === null || (Number.isInteger(order.pcNumber) && order.pcNumber >= 1 && order.pcNumber <= 40)) ||
      !Array.isArray(order.items) || order.items.length === 0 ||
      !Number.isInteger(order.total) || order.total < 0 ||
      !Number.isFinite(order.createdAt) || typeof order.createdBy !== 'string' ||
      !ORDER_STATUSES.has(order.status)) return false;
  if ((order.seatName !== undefined &&
      (typeof order.seatName !== 'string' || !order.seatName.trim() || order.seatName.length > 80)) ||
      (order.note !== undefined &&
      (typeof order.note !== 'string' || order.note.length > 300))) return false;

  const itemIds = new Set();
  const itemsAreValid = order.items.every((item) => {
    if (!item || typeof item.id !== 'string' || !item.id || itemIds.has(item.id) ||
        typeof item.name !== 'string' || !item.name ||
        !Number.isInteger(item.unitPrice) || item.unitPrice < 0 ||
        !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99 ||
        item.lineTotal !== item.unitPrice * item.quantity ||
        (item.recipe !== undefined && !isValidRecipe(item.recipe))) return false;
    itemIds.add(item.id);
    return true;
  });
  if (!itemsAreValid || order.total !== order.items.reduce((sum, item) => sum + item.lineTotal, 0)) return false;
  const validOrderItemIds = new Set(order.items.map((item) => item.id));
  const isValidItemIdList = (itemIds) => Array.isArray(itemIds) &&
    itemIds.length <= validOrderItemIds.size &&
    itemIds.every((id, index) => typeof id === 'string' &&
      validOrderItemIds.has(id) && itemIds.indexOf(id) === index);
  if ((order.readyItemIds !== undefined && !isValidItemIdList(order.readyItemIds)) ||
      (order.deliveredItemIds !== undefined && !isValidItemIdList(order.deliveredItemIds))) return false;
  const readyItemIds = new Set(order.readyItemIds || []);
  if ((order.deliveredItemIds || []).some((id) => !readyItemIds.has(id))) return false;
  if (order.deliveryBatches !== undefined && (!Array.isArray(order.deliveryBatches) ||
      !order.deliveryBatches.every((batch) => batch &&
        typeof batch.id === 'string' && batch.id &&
        Number.isFinite(batch.deliveredAt) &&
        typeof batch.deliveredBy === 'string' &&
        isValidItemIdList(batch.itemIds) && batch.itemIds.length > 0))) return false;

  if (order.source !== undefined && !['website', 'staff', 'pos'].includes(order.source)) return false;
  if (order.idempotencyKey !== undefined &&
      (typeof order.idempotencyKey !== 'string' || !order.idempotencyKey)) return false;
  if (order.paymentMethod !== undefined && !['cash', 'transfer', 'other'].includes(order.paymentMethod)) return false;
  const hasCashReceived = order.cashReceived !== undefined;
  const hasChangeDue = order.changeDue !== undefined;
  if (hasCashReceived !== hasChangeDue ||
      hasCashReceived && (
        order.source !== 'pos' ||
        order.paymentMethod !== 'cash' ||
        !Number.isSafeInteger(order.cashReceived) ||
        order.cashReceived < order.total ||
        order.cashReceived > 1000000000 ||
        !Number.isSafeInteger(order.changeDue) ||
        order.changeDue !== order.cashReceived - order.total
      )) return false;
  if (order.paymentReference !== undefined &&
      (typeof order.paymentReference !== 'string' || !order.paymentReference)) return false;
  if (order.shiftId !== undefined && (typeof order.shiftId !== 'string' || !order.shiftId)) return false;
  if (order.refundShiftId !== undefined &&
      (typeof order.refundShiftId !== 'string' || !order.refundShiftId)) return false;

  const hasCompletion = Number.isFinite(order.completedAt) &&
    typeof order.completedBy === 'string' &&
    typeof order.shiftKey === 'string' &&
    typeof order.shiftLabel === 'string';
  const hasNoCompletion = order.completedAt === null &&
    order.completedBy === null &&
    order.shiftKey === null &&
    order.shiftLabel === null;

  if (order.status === 'pending' || order.status === 'preparing') {
    return hasNoCompletion && order.cancelledAt == null && order.refundedAt == null;
  }
  if (order.status === 'completed') return hasCompletion && order.cancelledAt == null && order.refundedAt == null;
  if (order.status === 'cancelled') {
    return hasNoCompletion && Number.isFinite(order.cancelledAt) &&
      typeof order.cancelledBy === 'string';
  }
  return hasCompletion && Number.isFinite(order.refundedAt) &&
    typeof order.refundedBy === 'string';
}

function isValidShift(shift) {
  const isCashAmount = (value) => Number.isSafeInteger(value) && value >= 0 && value <= 1000000000;
  const isOptionalText = (value) => value === null || (typeof value === 'string' && value.length <= 300);
  if (!shift || typeof shift.id !== 'string' || !shift.id ||
      !['active', 'handed_over', 'closed'].includes(shift.status) ||
      !Number.isFinite(shift.startedAt) ||
      typeof shift.receivedBy !== 'string' || !shift.receivedBy.trim() ||
      !isCashAmount(shift.openingCash) ||
      typeof shift.openingNote !== 'string' ||
      !isOptionalText(shift.receivedFrom) ||
      !isOptionalText(shift.handoverFromShiftId) ||
      typeof shift.endNote !== 'string' ||
      !isOptionalText(shift.handedOverTo)) return false;

  if (shift.status === 'active') {
    return shift.endedAt === null && shift.endedBy === null &&
      shift.closingCash === null && shift.expectedCash === null && shift.cashDifference === null &&
      shift.handedOverTo === null;
  }
  return Number.isFinite(shift.endedAt) &&
    typeof shift.endedBy === 'string' && shift.endedBy.trim() &&
    isCashAmount(shift.closingCash) &&
    Number.isSafeInteger(shift.expectedCash) && shift.expectedCash >= 0 &&
    Number.isSafeInteger(shift.cashDifference) &&
    (shift.status === 'handed_over'
      ? typeof shift.handedOverTo === 'string' && shift.handedOverTo.trim()
      : shift.handedOverTo === null);
}

function createSeedCatalog(menu) {
  return menu.map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    description: item.description,
    price: item.price,
    icon: item.icon || '',
    type: item.category === 'Thức uống' ? 'drink' : 'food',
    enabled: true,
    archived: false,
    recipe: []
  }));
}

function createEmptyState(menu) {
  return {
    version: POS_DATA_VERSION,
    catalog: createSeedCatalog(menu),
    inventory: [],
    receipts: [],
    ledger: [],
    orders: [],
    shifts: []
  };
}

function validateState(state) {
  if (!state || state.version !== POS_DATA_VERSION ||
      !Array.isArray(state.catalog) || !state.catalog.every(isValidCatalogItem) ||
      !Array.isArray(state.inventory) || !state.inventory.every(isValidInventoryItem) ||
      !Array.isArray(state.receipts) || !Array.isArray(state.ledger) ||
      (state.shifts !== undefined && (!Array.isArray(state.shifts) || !state.shifts.every(isValidShift))) ||
      !Array.isArray(state.orders) || !state.orders.every(isValidOrder)) {
    throw new Error('Invalid HEM POS data.');
  }

  const uniqueIds = (items) => {
    const ids = new Set();
    for (const item of items) {
      if (ids.has(item.id)) return false;
      ids.add(item.id);
    }
    return true;
  };
  const shifts = state.shifts || [];
  if (!uniqueIds(state.catalog) || !uniqueIds(state.inventory) || !uniqueIds(shifts)) {
    throw new Error('Duplicate HEM POS data ID.');
  }
  if (shifts.filter((shift) => shift.status === 'active').length > 1) {
    throw new Error('Multiple active HEM shifts.');
  }
  const shiftIds = new Set(shifts.map((shift) => shift.id));
  if (shifts.some((shift) => shift.handoverFromShiftId && !shiftIds.has(shift.handoverFromShiftId)) ||
      state.orders.some((order) =>
        (order.shiftId && !shiftIds.has(order.shiftId)) ||
        (order.refundShiftId && !shiftIds.has(order.refundShiftId)))) {
    throw new Error('Shift references missing HEM data.');
  }

  const catalogIds = new Set(state.catalog.map((item) => item.id));
  const inventoryIds = new Set(state.inventory.map((item) => item.id));
  if (state.catalog.some((item) => item.recipe.some((line) => !inventoryIds.has(line.inventoryItemId)))) {
    throw new Error('Catalog recipe references missing inventory.');
  }
  for (const order of state.orders) {
    if (order.items.some((item) => (item.recipe || []).some((line) => !inventoryIds.has(line.inventoryItemId)))) {
      throw new Error('Order recipe references missing inventory.');
    }
  }
  if (state.orders.some((order) => order.items.some((item) => !catalogIds.has(item.id)))) {
    throw new Error('Order references missing catalog item.');
  }
  const orderIds = new Set();
  const orderNumbers = new Set();
  const idempotencyKeys = new Set();
  for (const order of state.orders) {
    if (orderIds.has(order.id) || orderNumbers.has(order.orderNumber)) {
      throw new Error('Duplicate order ID or number.');
    }
    if (order.idempotencyKey && idempotencyKeys.has(order.idempotencyKey)) {
      throw new Error('Duplicate POS idempotency key.');
    }
    orderIds.add(order.id);
    orderNumbers.add(order.orderNumber);
    if (order.idempotencyKey) idempotencyKeys.add(order.idempotencyKey);
  }
}

function createPosStore(options = {}) {
  const hasExplicitFile = Object.prototype.hasOwnProperty.call(options, 'file');
  const file = options.file || process.env.POS_DATA_FILE || path.join(__dirname, 'pos-data.json');
  const legacyOrdersFile = Object.prototype.hasOwnProperty.call(options, 'legacyOrdersFile')
    ? options.legacyOrdersFile
    : hasExplicitFile ? null : (process.env.FOOD_ORDER_FILE || path.join(__dirname, 'food-orders.json'));
  const menu = options.foodMenu || foodMenu;
  let state = createEmptyState(menu);

  function save(nextState) {
    validateState(nextState);
    const tempFile = `${file}.tmp`;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(tempFile, JSON.stringify(nextState, null, 2), 'utf8');
      fs.renameSync(tempFile, file);
      state = nextState;
    } catch (error) {
      try { fs.rmSync(tempFile, { force: true }); } catch {}
      throw error;
    }
  }

  function getNextOrderNumber(orders) {
    return orders.reduce((max, order) => Math.max(max, order.orderNumber), 0) + 1;
  }

  function getInventoryItem(id, items = state.inventory) {
    return items.find((item) => item.id === id);
  }

  function getRecipeNeeds(items) {
    const needs = new Map();
    items.forEach((orderItem) => {
      (orderItem.recipe || []).forEach((line) => {
        needs.set(line.inventoryItemId, (needs.get(line.inventoryItemId) || 0) +
          line.quantity * orderItem.quantity);
      });
    });
    return needs;
  }

  function getAvailability(items) {
    for (const [inventoryItemId, requiredQuantity] of getRecipeNeeds(items)) {
      const inventoryItem = getInventoryItem(inventoryItemId);
      if (!inventoryItem || inventoryItem.archived) {
        return { available: false, reason: 'Nguyên liệu chưa có trong kho.' };
      }
      if (!inventoryItem.tracked) {
        return { available: false, reason: `Chưa kiểm kê tồn kho ${inventoryItem.name}.` };
      }
      if (inventoryItem.onHand + 1e-9 < requiredQuantity) {
        return { available: false, reason: `Không đủ ${inventoryItem.name} trong kho.` };
      }
    }
    return { available: true, reason: '' };
  }

  function applySale(nextState, order, actor, timestamp, eventType = 'sale') {
    const needs = getRecipeNeeds(order.items);
    if (eventType === 'sale') {
      for (const [inventoryItemId, requiredQuantity] of needs) {
        const inventoryItem = getInventoryItem(inventoryItemId, nextState.inventory);
        if (!inventoryItem || inventoryItem.archived) {
          throw createStoreError('Nguyên liệu trong công thức không còn trong kho.', 'INVENTORY_SETUP_REQUIRED');
        }
        if (!inventoryItem.tracked) {
          throw createStoreError(`Cần kiểm kê tồn kho ${inventoryItem.name} trước khi bán.`, 'INVENTORY_SETUP_REQUIRED');
        }
        if (inventoryItem.onHand + 1e-9 < requiredQuantity) {
          throw createStoreError(`Không đủ ${inventoryItem.name} trong kho.`, 'INSUFFICIENT_STOCK');
        }
      }
    }

    const ledgerEntries = [];
    const inventory = nextState.inventory.map((inventoryItem) => {
      const quantity = needs.get(inventoryItem.id);
      if (!quantity) return inventoryItem;
      const delta = eventType === 'sale' ? -quantity : quantity;
      const updatedItem = { ...inventoryItem, onHand: inventoryItem.onHand + delta };
      ledgerEntries.push({
        id: crypto.randomUUID(),
        inventoryItemId: inventoryItem.id,
        itemName: inventoryItem.name,
        type: eventType,
        delta,
        balanceAfter: updatedItem.onHand,
        referenceId: order.id,
        actor,
        note: eventType === 'sale' ? `Bán đơn #${order.orderNumber}` : `Hoàn kho đơn #${order.orderNumber}`,
        createdAt: timestamp
      });
      return updatedItem;
    });
    return {
      ...nextState,
      inventory,
      ledger: [...nextState.ledger, ...ledgerEntries]
    };
  }

  function normalizeOrder(order, status, completion = {}) {
    return {
      ...order,
      orderNumber: getNextOrderNumber(state.orders),
      status,
      completedAt: completion.completedAt ?? null,
      completedBy: completion.completedBy ?? null,
      shiftKey: completion.shiftKey ?? null,
      shiftLabel: completion.shiftLabel ?? null,
      ...(completion.shiftId ? { shiftId: completion.shiftId } : {}),
      cancelledAt: null,
      cancelledBy: null,
      refundedAt: null,
      refundedBy: null
    };
  }

  function validateAndSaveOrder(nextState, order) {
    if (!isValidOrder(order)) throw new Error('Invalid HEM order.');
    save(nextState);
    return clone(order);
  }

  function getActiveShiftRecord() {
    return (state.shifts || []).find((shift) => shift.status === 'active') || null;
  }

  function getPendingHandover() {
    const shifts = state.shifts || [];
    const receivedHandoverIds = new Set(shifts.map((shift) => shift.handoverFromShiftId).filter(Boolean));
    return shifts.slice().reverse().find((shift) =>
      shift.status === 'handed_over' && !receivedHandoverIds.has(shift.id)) || null;
  }

  function calculateExpectedCash(shift) {
    const total = state.orders.reduce((amount, order) => {
      if (order.paymentMethod !== 'cash') return amount;
      if (order.status === 'completed' && order.shiftId === shift.id) return amount + order.total;
      if (order.status === 'refunded' && (order.refundShiftId || order.shiftId) === shift.id) {
        return amount - order.total;
      }
      return amount;
    }, shift.openingCash);
    return Math.max(0, total);
  }

  function summarizeShift(shift) {
    return shift.status === 'active'
      ? { ...clone(shift), expectedCash: calculateExpectedCash(shift) }
      : clone(shift);
  }

  function validateLegacyOrders(orders) {
    if (!Array.isArray(orders) || !orders.every(isValidLegacyOrder)) {
      throw new Error('Invalid legacy food order data.');
    }
    const ids = new Set();
    const numbers = new Set();
    for (const order of orders) {
      if (ids.has(order.id) || numbers.has(order.orderNumber)) {
        throw new Error('Duplicate legacy food order ID or number.');
      }
      ids.add(order.id);
      numbers.add(order.orderNumber);
    }
  }

  return {
    async initialize() {
      if (fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (Array.isArray(parsed)) {
          validateLegacyOrders(parsed);
          const migrated = createEmptyState(menu);
          migrated.orders = parsed.map((order) => ({
            ...order,
            source: order.createdBy === 'Khách đặt website' ? 'website' : 'staff',
            items: order.items.map((item) => ({ ...item, recipe: [] })),
            cancelledAt: null,
            cancelledBy: null,
            refundedAt: null,
            refundedBy: null
          }));
          save(migrated);
          return;
        }
        validateState(parsed);
        state = { ...clone(parsed), shifts: Array.isArray(parsed.shifts) ? clone(parsed.shifts) : [] };
        return;
      }

      const freshState = createEmptyState(menu);
      if (legacyOrdersFile && legacyOrdersFile !== file && fs.existsSync(legacyOrdersFile)) {
        const legacyOrders = JSON.parse(fs.readFileSync(legacyOrdersFile, 'utf8'));
        validateLegacyOrders(legacyOrders);
        freshState.orders = legacyOrders.map((order) => ({
          ...order,
          source: order.createdBy === 'Khách đặt website' ? 'website' : 'staff',
          items: order.items.map((item) => ({ ...item, recipe: [] })),
          cancelledAt: null,
          cancelledBy: null,
          refundedAt: null,
          refundedBy: null
        }));
      }
      state = freshState;
      if (freshState.orders.length) save(freshState);
    },
    async getCatalog({ includeDisabled = true } = {}) {
      return clone(state.catalog.filter((item) => includeDisabled || (item.enabled && !item.archived)));
    },
    async getPublicCatalog() {
      return state.catalog
        .filter((item) => item.enabled && !item.archived)
        .map((item) => {
          const availability = getAvailability([{ id: item.id, quantity: 1, recipe: item.recipe }]);
          return {
            id: item.id,
            name: item.name,
            category: item.category,
            description: item.description,
            price: item.price,
            icon: item.icon,
            imageUrl: item.imageUrl || '',
            type: item.type,
            available: availability.available,
            availabilityReason: availability.reason
          };
        });
    },
    async getProductAvailability(items) {
      return getAvailability(items);
    },
    async createCatalogItem(data) {
      const item = {
        id: crypto.randomUUID(),
        name: data.name,
        category: data.category,
        description: data.description || '',
        price: data.price,
        icon: data.icon || '',
        imageUrl: data.imageUrl === undefined ? '' : data.imageUrl,
        type: data.type || 'food',
        enabled: data.enabled !== false,
        archived: false,
        recipe: data.recipe || []
      };
      if (!isValidCatalogItem(item)) throw createStoreError('Thông tin sản phẩm không hợp lệ.');
      if (item.recipe.some((line) => !getInventoryItem(line.inventoryItemId))) {
        throw createStoreError('Công thức có nguyên liệu không tồn tại.');
      }
      save({ ...state, catalog: [...state.catalog, item] });
      return clone(item);
    },
    async updateCatalogItem(id, data) {
      const existing = state.catalog.find((item) => item.id === id && !item.archived);
      if (!existing) return null;
      const updated = {
        ...existing,
        name: data.name,
        category: data.category,
        description: data.description || '',
        price: data.price,
        icon: data.icon || '',
        imageUrl: data.imageUrl === undefined ? existing.imageUrl || '' : data.imageUrl,
        type: data.type,
        enabled: data.enabled !== false,
        recipe: data.recipe || []
      };
      if (!isValidCatalogItem(updated)) throw createStoreError('Thông tin sản phẩm không hợp lệ.');
      if (updated.recipe.some((line) => !getInventoryItem(line.inventoryItemId))) {
        throw createStoreError('Công thức có nguyên liệu không tồn tại.');
      }
      save({ ...state, catalog: state.catalog.map((item) => item.id === id ? updated : item) });
      return clone(updated);
    },
    async archiveCatalogItem(id) {
      const existing = state.catalog.find((item) => item.id === id && !item.archived);
      if (!existing) return null;
      const archived = { ...existing, enabled: false, archived: true };
      save({ ...state, catalog: state.catalog.map((item) => item.id === id ? archived : item) });
      return clone(archived);
    },
    async getInventory() {
      return clone(state.inventory);
    },
    async getInventorySnapshot() {
      return state.inventory.map((item) => ({
        ...clone(item),
        lowStock: item.tracked && item.onHand <= item.lowStockAt,
        outOfStock: item.tracked && item.onHand <= 0
      }));
    },
    async createInventoryItem(data) {
      const item = {
        id: crypto.randomUUID(),
        name: data.name,
        category: data.category || '',
        baseUnit: data.baseUnit,
        units: data.units,
        onHand: 0,
        lowStockAt: data.lowStockAt ?? 0,
        tracked: false,
        archived: false
      };
      if (!isValidInventoryItem(item)) throw createStoreError('Thông tin mặt hàng kho không hợp lệ.');
      save({ ...state, inventory: [...state.inventory, item] });
      return clone(item);
    },
    async updateInventoryItem(id, data) {
      const existing = getInventoryItem(id);
      if (!existing || existing.archived) return null;
      if (data.baseUnit !== existing.baseUnit && existing.tracked) {
        throw createStoreError('Không thể đổi đơn vị gốc sau khi đã ghi nhận tồn kho.', 'BASE_UNIT_LOCKED');
      }
      const updated = {
        ...existing,
        name: data.name,
        category: data.category || '',
        baseUnit: data.baseUnit,
        units: data.units,
        lowStockAt: data.lowStockAt ?? 0
      };
      if (!isValidInventoryItem(updated)) throw createStoreError('Thông tin mặt hàng kho không hợp lệ.');
      save({ ...state, inventory: state.inventory.map((item) => item.id === id ? updated : item) });
      return clone(updated);
    },
    async archiveInventoryItem(id) {
      const existing = getInventoryItem(id);
      if (!existing || existing.archived) return null;
      if (state.catalog.some((product) => product.recipe.some((line) => line.inventoryItemId === id))) {
        throw createStoreError('Mặt hàng đang nằm trong công thức. Hãy gỡ khỏi công thức trước.', 'INVENTORY_ITEM_IN_USE');
      }
      const archived = { ...existing, archived: true };
      save({ ...state, inventory: state.inventory.map((item) => item.id === id ? archived : item) });
      return clone(archived);
    },
    async receiveStock({ lines, actor, note = '' }) {
      if (!Array.isArray(lines) || lines.length === 0 || lines.length > 100) {
        throw createStoreError('Phiếu nhập cần có từ 1 đến 100 dòng hàng.');
      }
      if (typeof actor !== 'string' || !actor.trim()) throw createStoreError('Thiếu nhân viên tạo phiếu nhập.');

      const preparedLines = lines.map((line) => {
        if (!line || typeof line.inventoryItemId !== 'string' ||
            !isPositiveNumber(line.quantity) ||
            !Number.isInteger(line.unitCost) || line.unitCost < 0) {
          throw createStoreError('Số lượng, đơn vị hoặc giá nhập không hợp lệ.');
        }
        const item = getInventoryItem(line.inventoryItemId);
        if (!item || item.archived) throw createStoreError('Có mặt hàng không còn trong danh sách kho.');
        const unit = item.units.find((option) => option.name === line.unit);
        if (!unit) throw createStoreError(`Đơn vị ${line.unit || ''} không được cấu hình cho ${item.name}.`);
        return {
          inventoryItemId: item.id,
          itemName: item.name,
          quantity: line.quantity,
          unit: unit.name,
          factor: unit.factor,
          baseQuantity: line.quantity * unit.factor,
          unitCost: line.unitCost,
          lineTotal: line.quantity * line.unitCost
        };
      });

      const receiptNumber = state.receipts.reduce((max, receipt) => Math.max(max, receipt.receiptNumber), 0) + 1;
      const receipt = {
        id: crypto.randomUUID(),
        receiptNumber,
        actor: actor.trim(),
        note: String(note).trim().slice(0, 300),
        createdAt: Date.now(),
        lines: preparedLines
      };
      const additions = new Map();
      preparedLines.forEach((line) => additions.set(
        line.inventoryItemId,
        (additions.get(line.inventoryItemId) || 0) + line.baseQuantity
      ));

      const ledgerEntries = [];
      const inventory = state.inventory.map((item) => {
        const amount = additions.get(item.id);
        if (!amount) return item;
        const updated = { ...item, onHand: item.onHand + amount, tracked: true };
        const receiptLines = preparedLines.filter((line) => line.inventoryItemId === item.id);
        receiptLines.forEach((line) => ledgerEntries.push({
          id: crypto.randomUUID(),
          inventoryItemId: item.id,
          itemName: item.name,
          type: 'received',
          delta: line.baseQuantity,
          balanceAfter: updated.onHand,
          referenceId: receipt.id,
          actor: receipt.actor,
          note: `Phiếu nhập #${receiptNumber} · ${line.quantity} ${line.unit}`,
          createdAt: receipt.createdAt
        }));
        return updated;
      });

      save({
        ...state,
        inventory,
        receipts: [...state.receipts, receipt],
        ledger: [...state.ledger, ...ledgerEntries]
      });
      return clone(receipt);
    },
    async countStock({ inventoryItemId, countedQuantity, actor, note = '' }) {
      if (typeof inventoryItemId !== 'string' || !Number.isFinite(countedQuantity) || countedQuantity < 0) {
        throw createStoreError('Số lượng kiểm kê không hợp lệ.');
      }
      if (typeof actor !== 'string' || !actor.trim()) throw createStoreError('Thiếu nhân viên kiểm kê.');
      const item = getInventoryItem(inventoryItemId);
      if (!item || item.archived) return null;
      const delta = countedQuantity - item.onHand;
      const timestamp = Date.now();
      const updated = { ...item, onHand: countedQuantity, tracked: true };
      const entry = {
        id: crypto.randomUUID(),
        inventoryItemId: item.id,
        itemName: item.name,
        type: 'count',
        delta,
        balanceAfter: countedQuantity,
        referenceId: crypto.randomUUID(),
        actor: actor.trim(),
        note: String(note).trim().slice(0, 300) || 'Kiểm kê tồn kho',
        createdAt: timestamp
      };
      save({
        ...state,
        inventory: state.inventory.map((current) => current.id === item.id ? updated : current),
        ledger: [...state.ledger, entry]
      });
      return { item: clone(updated), ledgerEntry: clone(entry) };
    },
    async getReceipts() {
      return clone(state.receipts.slice().sort((a, b) => b.createdAt - a.createdAt));
    },
    async getLedger() {
      return clone(state.ledger.slice().sort((a, b) => b.createdAt - a.createdAt));
    },
    async getAll() {
      return clone(state.orders);
    },
    async getActiveShift() {
      const shift = getActiveShiftRecord();
      return shift ? summarizeShift(shift) : null;
    },
    async getShiftSnapshot() {
      const shifts = state.shifts || [];
      const activeShift = getActiveShiftRecord();
      return {
        activeShift: activeShift ? summarizeShift(activeShift) : null,
        latestShift: shifts.length ? summarizeShift(shifts[shifts.length - 1]) : null,
        pendingHandover: getPendingHandover() ? summarizeShift(getPendingHandover()) : null,
        history: shifts.slice(-20).reverse().map(summarizeShift)
      };
    },
    async receiveShift({ actor, openingCash, note = '' }) {
      const cleanActor = typeof actor === 'string' ? actor.trim().slice(0, 80) : '';
      if (!cleanActor) throw createStoreError('Thiếu nhân viên nhận ca.');
      if (!Number.isSafeInteger(openingCash) || openingCash < 0 || openingCash > 1000000000) {
        throw createStoreError('Tiền đầu ca phải là số nguyên từ 0đ đến 1.000.000.000đ.');
      }
      if (getActiveShiftRecord()) throw createStoreError('Đang có ca hoạt động. Hãy bàn giao hoặc kết ca trước.');

      const pendingHandover = getPendingHandover();
      const shift = {
        id: crypto.randomUUID(),
        status: 'active',
        startedAt: Date.now(),
        receivedBy: cleanActor,
        openingCash,
        openingNote: String(note).trim().slice(0, 300),
        receivedFrom: pendingHandover ? pendingHandover.receivedBy : null,
        handoverFromShiftId: pendingHandover ? pendingHandover.id : null,
        endedAt: null,
        endedBy: null,
        closingCash: null,
        expectedCash: null,
        cashDifference: null,
        endNote: '',
        handedOverTo: null
      };
      save({ ...state, shifts: [...(state.shifts || []), shift] });
      return summarizeShift(shift);
    },
    async endShift({ actor, closingCash, note = '', handedOverTo = '' }) {
      const cleanActor = typeof actor === 'string' ? actor.trim().slice(0, 80) : '';
      const cleanRecipient = typeof handedOverTo === 'string' ? handedOverTo.trim().slice(0, 80) : '';
      if (!cleanActor) throw createStoreError('Thiếu nhân viên kết ca.');
      if (!Number.isSafeInteger(closingCash) || closingCash < 0 || closingCash > 1000000000) {
        throw createStoreError('Tiền kiểm đếm phải là số nguyên từ 0đ đến 1.000.000.000đ.');
      }
      if (handedOverTo && !cleanRecipient) throw createStoreError('Tên nhân viên nhận bàn giao chưa hợp lệ.');
      const activeShift = getActiveShiftRecord();
      if (!activeShift) throw createStoreError('Không có ca đang hoạt động để kết thúc.');

      const expectedCash = calculateExpectedCash(activeShift);
      const closedShift = {
        ...activeShift,
        status: cleanRecipient ? 'handed_over' : 'closed',
        endedAt: Date.now(),
        endedBy: cleanActor,
        closingCash,
        expectedCash,
        cashDifference: closingCash - expectedCash,
        endNote: String(note).trim().slice(0, 300),
        handedOverTo: cleanRecipient || null
      };
      save({
        ...state,
        shifts: (state.shifts || []).map((shift) => shift.id === activeShift.id ? closedShift : shift)
      });
      return clone(closedShift);
    },
    async create(order) {
      if (order.idempotencyKey) {
        const existing = state.orders.find((item) => item.idempotencyKey === order.idempotencyKey);
        if (existing) return clone(existing);
      }
      const nextOrder = normalizeOrder(order, 'pending');
      const nextState = { ...state, orders: [...state.orders, nextOrder] };
      return validateAndSaveOrder(nextState, nextOrder);
    },
    async markPreparing(id) {
      const existing = state.orders.find((order) => order.id === id);
      if (!existing || !['pending', 'preparing'].includes(existing.status)) return null;
      if (existing.status === 'preparing') return clone(existing);
      const updated = { ...existing, status: 'preparing' };
      return validateAndSaveOrder({
        ...state,
        orders: state.orders.map((order) => order.id === id ? updated : order)
      }, updated);
    },
    async markItemsReady(id, itemIds) {
      const existing = state.orders.find((order) => order.id === id);
      if (!existing || !['pending', 'preparing'].includes(existing.status)) return null;
      if (!Array.isArray(itemIds) || itemIds.length === 0 ||
          itemIds.some((itemId, index) => typeof itemId !== 'string' ||
            !existing.items.some((item) => item.id === itemId) ||
            itemIds.indexOf(itemId) !== index)) {
        throw createStoreError('Chọn ít nhất một món hợp lệ để đánh dấu đã làm xong.');
      }
      const readyItemIds = new Set(existing.readyItemIds || []);
      itemIds.forEach((itemId) => readyItemIds.add(itemId));
      const updated = { ...existing, readyItemIds: Array.from(readyItemIds) };
      return validateAndSaveOrder({
        ...state,
        orders: state.orders.map((order) => order.id === id ? updated : order)
      }, updated);
    },
    async deliverItems(id, itemIds, completion) {
      const existing = state.orders.find((order) => order.id === id);
      if (!existing || !['pending', 'preparing'].includes(existing.status)) return null;
      if (!Array.isArray(itemIds) || itemIds.length === 0 ||
          itemIds.some((itemId, index) => typeof itemId !== 'string' ||
            !existing.items.some((item) => item.id === itemId) ||
            itemIds.indexOf(itemId) !== index)) {
        throw createStoreError('Chọn ít nhất một món hợp lệ để gửi tới máy.');
      }
      const readyItemIds = new Set(existing.readyItemIds || []);
      const deliveredItemIds = new Set(existing.deliveredItemIds || []);
      if (itemIds.some((itemId) => !readyItemIds.has(itemId) || deliveredItemIds.has(itemId))) {
        throw createStoreError('Chỉ gửi món đã làm xong và chưa gửi tới máy.');
      }

      itemIds.forEach((itemId) => deliveredItemIds.add(itemId));
      const deliveredIds = Array.from(deliveredItemIds);
      const deliveryBatch = {
        id: crypto.randomUUID(),
        itemIds: [...itemIds],
        deliveredAt: completion.deliveredAt,
        deliveredBy: completion.deliveredBy
      };
      const allItemsDelivered = existing.items.every((item) => deliveredItemIds.has(item.id));
      const updated = {
        ...existing,
        readyItemIds: Array.from(readyItemIds),
        deliveredItemIds: deliveredIds,
        deliveryBatches: [...(existing.deliveryBatches || []), deliveryBatch],
        ...(allItemsDelivered ? {
          status: 'completed',
          completedAt: completion.completedAt,
          completedBy: completion.completedBy,
          shiftKey: completion.shiftKey,
          shiftLabel: completion.shiftLabel,
          ...((existing.paymentMethod === 'cash' && existing.shiftId)
            ? { shiftId: existing.shiftId }
            : completion.shiftId ? { shiftId: completion.shiftId } : {})
        } : {})
      };
      let nextState = state;
      if (allItemsDelivered) {
        nextState = applySale(state, updated, completion.completedBy, completion.completedAt);
      }
      nextState = {
        ...nextState,
        orders: nextState.orders.map((order) => order.id === id ? updated : order)
      };
      return {
        order: validateAndSaveOrder(nextState, updated),
        deliveryBatch
      };
    },
    async complete(id, completion) {
      const existing = state.orders.find((order) => order.id === id);
      if (!existing || existing.status === 'cancelled' || existing.status === 'refunded') return null;
      if (existing.status === 'completed') return clone(existing);

      const allItemIds = existing.items.map((item) => item.id);
      const deliveredItemIds = new Set(existing.deliveredItemIds || []);
      allItemIds.forEach((itemId) => deliveredItemIds.add(itemId));
      const deliveryBatch = {
        id: crypto.randomUUID(),
        itemIds: allItemIds.filter((itemId) => !(existing.deliveredItemIds || []).includes(itemId)),
        deliveredAt: completion.completedAt,
        deliveredBy: completion.completedBy
      };
      const completedOrder = {
        ...existing,
        readyItemIds: allItemIds,
        deliveredItemIds: Array.from(deliveredItemIds),
        deliveryBatches: deliveryBatch.itemIds.length
          ? [...(existing.deliveryBatches || []), deliveryBatch]
          : existing.deliveryBatches || [],
        status: 'completed',
        completedAt: completion.completedAt,
        completedBy: completion.completedBy,
        shiftKey: completion.shiftKey,
        shiftLabel: completion.shiftLabel,
        ...((existing.paymentMethod === 'cash' && existing.shiftId)
          ? { shiftId: existing.shiftId }
          : completion.shiftId ? { shiftId: completion.shiftId } : {})
      };
      let nextState = applySale(state, completedOrder, completion.completedBy, completion.completedAt);
      nextState = {
        ...nextState,
        orders: nextState.orders.map((order) => order.id === id ? completedOrder : order)
      };
      return validateAndSaveOrder(nextState, completedOrder);
    },
    async createSale(order, completion) {
      if (order.idempotencyKey) {
        const existing = state.orders.find((item) => item.idempotencyKey === order.idempotencyKey);
        if (existing) return clone(existing);
      }
      const sale = normalizeOrder(order, 'completed', completion);
      let nextState = applySale(state, sale, completion.completedBy, completion.completedAt);
      nextState = { ...nextState, orders: [...nextState.orders, sale] };
      return validateAndSaveOrder(nextState, sale);
    },
    async cancel(id, cancellation) {
      const existing = state.orders.find((order) => order.id === id);
      if (!existing || !['pending', 'preparing'].includes(existing.status) ||
          (existing.deliveredItemIds || []).length > 0) return null;
      const cancelledOrder = {
        ...existing,
        status: 'cancelled',
        cancelledAt: cancellation.cancelledAt,
        cancelledBy: cancellation.cancelledBy
      };
      const nextState = {
        ...state,
        orders: state.orders.map((order) => order.id === id ? cancelledOrder : order)
      };
      return validateAndSaveOrder(nextState, cancelledOrder);
    },
    async refund(id, refund) {
      const existing = state.orders.find((order) => order.id === id);
      if (!existing || existing.status === 'cancelled') return null;
      if (existing.status === 'refunded') return clone(existing);
      if (existing.status !== 'completed') return null;
      const refundedOrder = {
        ...existing,
        status: 'refunded',
        refundedAt: refund.refundedAt,
        refundedBy: refund.refundedBy,
        ...(refund.refundShiftId ? { refundShiftId: refund.refundShiftId } : {})
      };
      let nextState = applySale(state, refundedOrder, refund.refundedBy, refund.refundedAt, 'refund');
      nextState = {
        ...nextState,
        orders: nextState.orders.map((order) => order.id === id ? refundedOrder : order)
      };
      return validateAndSaveOrder(nextState, refundedOrder);
    },
    async close() {}
  };
}

module.exports = {
  createPosStore,
  isValidOrder,
  validateState
};
