const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const crypto = require('crypto');
const multer = require('multer');
const { VietQR } = require('vietqr');
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const { createJsonPcStore } = require('./pc-store');
const { createJsonPcBookingStore } = require('./pc-booking-store');
const { createPosStore } = require('./pos-store');
const { createFoodPaymentStore } = require('./food-payment-store');
const { createJsonFnetMemberStore, normalizeFnetMember } = require('./fnet-members-store');
const { createJsonFnetMachineStore, normalizeFnetMachine } = require('./fnet-machines-store');

const PORT = process.env.PORT || 3001;
const MAX_FNET_SYNC_BATCH_SIZE = 500;
const DATA_FILE = path.join(__dirname, 'chat-sessions.json');
const MAX_MESSAGE_LENGTH = 2000;
const MAX_CLIENT_ID_LENGTH = 128;
const ADMIN_SESSION_COOKIE = 'hem_admin_session';
const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_LOGIN_MAX_ATTEMPTS = 5;
const FOOD_DELIVERY_REPLAY_WINDOW_MS = 15 * 60 * 1000;
const PRODUCT_IMAGE_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif'
};
const vietQR = new VietQR();

function hasProductImageSignature(filePath, mimeType) {
  const buffer = Buffer.alloc(12);
  const file = fs.openSync(filePath, 'r');
  let bytesRead;
  try {
    bytesRead = fs.readSync(file, buffer, 0, buffer.length, 0);
  } finally {
    fs.closeSync(file);
  }
  if (mimeType === 'image/jpeg') return bytesRead >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === 'image/png') return bytesRead >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimeType === 'image/webp') return bytesRead >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  if (mimeType === 'image/gif') return bytesRead >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6));
  return false;
}

function verifyFnetSignature(req, secret, usedSignatures) {
  if (typeof secret !== 'string' || secret.length < 32) return 'unconfigured';
  const timestampHeader = req.get('x-timestamp') || '';
  const signature = (req.get('x-signature') || '').toLowerCase();
  if (!/^\d{13}$/.test(timestampHeader) ||
      !/^[a-f0-9]{64}$/.test(signature) ||
      !Buffer.isBuffer(req.rawBody)) return 'invalid';

  const timestamp = Number(timestampHeader);
  const now = Date.now();
  if (!Number.isSafeInteger(timestamp) || Math.abs(now - timestamp) >= 60_000) return 'expired';

  const expected = crypto.createHmac('sha256', secret)
    .update(timestampHeader)
    .update('.')
    .update(req.rawBody)
    .digest();
  if (!crypto.timingSafeEqual(Buffer.from(signature, 'hex'), expected)) return 'invalid';

  for (const [usedSignature, expiresAt] of usedSignatures) {
    if (expiresAt <= now) usedSignatures.delete(usedSignature);
  }
  if (usedSignatures.has(signature)) return 'replay';
  usedSignatures.set(signature, now + 60_000);
  return null;
}

function getAllowedOrigins() {
  const configuredOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return configuredOrigins.length > 0 ? configuredOrigins : '*';
}

const SCRIPTS = {
  gia_gio: {
    label: 'Bảng giá giờ chơi',
    reply:
      '💰 BẢNG GIÁ HEM GAMING:\n' +
      '• Đồng giá chỉ 10.000đ/giờ (Dàn Thường, Dàn VIP, Dàn Thi Đấu).\n' +
      '• Combo Chơi Sáng (08h - 12h): 30.000đ (tặng 1 nước ngọt 13k).\n' +
      '• Combo Chơi Đêm (23h - 07h): 50.000đ (tặng 1 nước ngọt 13k).'
  },
  cau_hinh: {
    label: 'Cấu hình máy',
    reply:
      '🖥️ CẤU HÌNH MÁY TẠI QUÁN:\n' +
      '• Dàn Thường: Core i5-12100F | RAM 16GB | GTX 1660 Super\n' +
      '• Dàn VIP: Core i5-12400F | RAM 16GB | GTX 1660 Super\n' +
      '• Dàn Thi Đấu: Core i5-12400F | RAM 16GB | RTX 3050\n' +
      'Game cài sẵn: LMHT, Valorant, FC Online, CS2, PUBG, GTA V, The Isle.'
  },
  khuyen_mai: {
    label: 'Khuyến mãi nạp thẻ',
    reply:
      '🎁 KHUYẾN MÃI HOT:\n' +
      '• Nạp 50k: Tặng ngay 1 nước ngọt bất kỳ (13k).\n' +
      '• Nạp 30k: Tặng ngay 1 nước lọc (5k).\n' +
      '• Combo Sáng (08h-12h) 30k & Combo Đêm (23h-07h) 50k đều tặng 1 nước ngọt 13k (đổi Bò Húc/Trà Tắc bù thêm 5k).'
  },
  dia_chi: {
    label: 'Giờ mở cửa & Đặt máy',
    reply:
      '📍 ĐỊA CHỈ & LIÊN HỆ:\n' +
      '• Địa chỉ: Ngã tư Hoàng Hoa Thám (có Phòng máy lạnh 24/7 & Phòng hút thuốc riêng).\n' +
      '• Giờ mở cửa: 24/7 (cả tuần & lễ).\n' +
      '• SĐT / Zalo đặt máy: 0986 566 208 (hỗ trợ chuyển khoản ngân hàng & tiền mặt).'
  }
};

let sessions = {};

function loadSessions() {
  try {
    if (!fs.existsSync(DATA_FILE)) return;
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid session data');
    sessions = data;
  } catch (err) {
    console.error('Không đọc được chat-sessions.json:', err.message);
    sessions = {};
  }
}

function saveSessions() {
  const tempFile = `${DATA_FILE}.tmp`;
  try {
    fs.writeFileSync(tempFile, JSON.stringify(sessions, null, 2), 'utf8');
    fs.renameSync(tempFile, DATA_FILE);
  } catch (err) {
    console.error('Không ghi được chat-sessions.json:', err.message);
    try { fs.rmSync(tempFile, { force: true }); } catch {}
  }
}

function getSortedSessions() {
  return Object.values(sessions).sort((a, b) => b.updatedAt - a.updatedAt);
}

function ensureSession(clientId, name) {
  const now = Date.now();
  if (!sessions[clientId]) {
    sessions[clientId] = {
      clientId,
      name: name || `Khách #${String(clientId).slice(-4)}`,
      needStaff: false,
      online: true,
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          id: `msg_${now}`,
          sender: 'bot',
          text: 'Chào bạn đến với Hem Gaming! Chọn nhanh mục bên dưới hoặc nhắn tin để gặp thu ngân nhé.',
          timestamp: now
        }
      ]
    };
    saveSessions();
  } else {
    sessions[clientId].online = true;
    if (name) sessions[clientId].name = name;
  }
  return sessions[clientId];
}

function normalizeClientId(value) {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  if (!id || id.length > MAX_CLIENT_ID_LENGTH) return null;
  return /^[a-zA-Z0-9_-]+$/.test(id) ? id : null;
}

function normalizeText(value) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, MAX_MESSAGE_LENGTH);
}

function normalizeBookingPhone(value) {
  if (typeof value !== 'string') return null;
  const compact = value.trim().replace(/[\s().-]/g, '');
  const phone = compact.startsWith('+84') ? `0${compact.slice(3)}` : compact;
  return /^0\d{9,10}$/.test(phone) ? phone : null;
}

function toPublicPcBooking(booking) {
  return {
    id: booking.id,
    number: booking.number,
    name: booking.name,
    phoneProvided: Boolean(booking.phoneLastFour),
    phoneMasked: booking.phoneLastFour ? `••••••${booking.phoneLastFour}` : 'Không cung cấp SĐT',
    room: booking.room,
    arrivalAt: booking.arrivalAt ?? null,
    createdAt: booking.createdAt
  };
}

function toPcBookingNotice(booking) {
  return {
    id: booking.id,
    number: booking.number,
    room: booking.room,
    arrivalAt: booking.arrivalAt ?? null,
    createdAt: booking.createdAt
  };
}

function toPublicPcState(pc) {
  return {
    number: pc.number,
    status: pc.status,
    updatedAt: pc.updatedAt,
    zone: pc.zone
  };
}

async function getEffectivePcStates(pcStore, fnetMachineStore) {
  const [pcStates, fnetMachines] = await Promise.all([
    pcStore.getAll(),
    fnetMachineStore.getAll()
  ]);
  const machinesByNumber = new Map(fnetMachines.map((machine) => [machine.number, machine]));
  return pcStates.map((pc) => {
    const machine = machinesByNumber.get(pc.number);
    if (!machine || pc.status === 'reserved' || pc.status === 'maintenance') return pc;
    return {
      ...pc,
      status: machine.status,
      updatedAt: machine.syncedAt,
      fnetMachineName: machine.machineName,
      fnetUserId: machine.userId,
      fnetEnterDate: machine.enterDate,
      fnetEnterTime: machine.enterTime,
      fnetTimeUsed: machine.timeUsed
    };
  });
}

function getShiftForTimestamp(timestamp) {
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(timestamp);
  const localDate = Object.fromEntries(dateParts.map((part) => [part.type, part.value]));
  const hour = Number(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    hourCycle: 'h23'
  }).format(timestamp));
  if (hour >= 8 && hour < 16) {
    return { key: `${localDate.year}-${localDate.month}-${localDate.day}-morning`, label: 'Ca sáng · 08:00–16:00' };
  }
  if (hour >= 16) {
    return { key: `${localDate.year}-${localDate.month}-${localDate.day}-afternoon`, label: 'Ca chiều · 16:00–00:00' };
  }
  return { key: `${localDate.year}-${localDate.month}-${localDate.day}-night`, label: 'Ca khuya · 00:00–08:00' };
}

function validateFoodOrder(data, catalog, { allowCounter = false } = {}) {
  const pcNumber = allowCounter && (data.pcNumber === null || data.pcNumber === undefined || data.pcNumber === '')
    ? null
    : Number(data.pcNumber);
  if ((!allowCounter || pcNumber !== null) && (!Number.isInteger(pcNumber) || pcNumber < 1 || pcNumber > 40)) {
    return { error: 'Chọn máy từ 1 đến 40.' };
  }
  if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > 100) {
    return { error: 'Chọn ít nhất một sản phẩm hợp lệ.' };
  }
  if (data.note !== undefined &&
      (typeof data.note !== 'string' || data.note.length > 300)) {
    return { error: 'Ghi chú không được vượt quá 300 ký tự.' };
  }
  if (data.seatName !== undefined &&
      (typeof data.seatName !== 'string' || !data.seatName.trim() || data.seatName.length > 80)) {
    return { error: 'Tên máy không hợp lệ.' };
  }

  const menuById = new Map(catalog
    .filter((item) => item.enabled && !item.archived)
    .map((item) => [item.id, item]));
  const seenItems = new Set();
  const items = [];
  for (const requestedItem of data.items) {
    if (!requestedItem || typeof requestedItem.id !== 'string' ||
        !Number.isInteger(requestedItem.quantity) || requestedItem.quantity < 1 ||
        requestedItem.quantity > 99 || seenItems.has(requestedItem.id)) {
      return { error: 'Thông tin món hoặc số lượng không hợp lệ.' };
    }
    const menuItem = menuById.get(requestedItem.id);
    if (!menuItem) return { error: 'Có món không nằm trong menu hiện tại.' };
    seenItems.add(requestedItem.id);
    items.push({
      id: menuItem.id,
      name: menuItem.name,
      unitPrice: menuItem.price,
      quantity: requestedItem.quantity,
      lineTotal: menuItem.price * requestedItem.quantity,
      recipe: menuItem.recipe.map((line) => ({ ...line }))
    });
  }

  return {
    pcNumber,
    items,
    total: items.reduce((sum, item) => sum + item.lineTotal, 0),
    ...(typeof data.seatName === 'string' ? { seatName: data.seatName.trim() } : {}),
    ...(typeof data.note === 'string' ? { note: data.note.trim() } : {})
  };
}

function getPcNumberFromSeatName(seatName) {
  const match = /(?:^|[-_ ])(?:MAY|MÁY|PC)[-_ ]?0*(\d{1,2})$/i.exec(seatName);
  const number = match ? Number(match[1]) : null;
  return Number.isInteger(number) && number >= 1 && number <= 40 ? number : null;
}

function getBankQrConfig() {
  const config = {
    bankBin: process.env.HEM_QR_BANK_BIN || '',
    accountNumber: process.env.HEM_QR_BANK_ACCOUNT || '',
    accountName: process.env.HEM_QR_ACCOUNT_NAME || ''
  };
  if (!/^\d{6}$/.test(config.bankBin) ||
      !/^[A-Za-z0-9]{6,19}$/.test(config.accountNumber) ||
      config.accountName.trim().length < 3 ||
      config.accountName.length > 100) return null;
  return { ...config, accountName: config.accountName.trim() };
}

async function createVietQrDataUrl(config, amount, transferMemo) {
  const result = await vietQR.genQRCodeBase64({
    bank: config.bankBin,
    accountNumber: config.accountNumber,
    accountName: config.accountName,
    amount: String(amount),
    memo: transferMemo,
    media: 'png'
  });
  const generated = result.data;
  if (generated.code !== '00' || typeof generated.data?.qrDataURL !== 'string' ||
      !generated.data.qrDataURL.startsWith('data:image/png;base64,')) {
    throw new Error(`Không thể tạo mã VietQR: ${generated.desc || 'dữ liệu không hợp lệ'}`);
  }
  return generated.data.qrDataURL;
}

function createServer({
  pcStore = createJsonPcStore(),
  bookingStore = createJsonPcBookingStore(),
  posStore = createPosStore(),
  foodPaymentStore = createFoodPaymentStore(),
  fnetMemberStore = createJsonFnetMemberStore(),
  fnetMachineStore = createJsonFnetMachineStore(),
  bankQrConfig = getBankQrConfig(),
  fnetSyncSecret = process.env.FNET_SYNC_SECRET || '',
  adminUsername = process.env.HEM_ADMIN_USERNAME || '',
  adminPassword = process.env.HEM_ADMIN_PASSWORD || '',
  productImageDir = process.env.PRODUCT_IMAGE_DIR || path.join(__dirname, 'uploads', 'products')
} = {}) {
  loadSessions();
  const pendingPcBookings = new Map();
  const adminSessions = new Map();
  const loginAttempts = new Map();
  const usedFnetSignatures = new Map();
  let io;
  const ready = Promise.all([
    pcStore.initialize(),
    bookingStore.initialize(),
    posStore.initialize(),
    foodPaymentStore.initialize(),
    fnetMemberStore.initialize(),
    fnetMachineStore.initialize()
  ])
    .then(async ([, bookings]) => {
      for (const booking of bookings) {
        pendingPcBookings.set(booking.number, booking);
        await pcStore.setStatus(booking.number, 'reserved', {
          id: booking.id,
          name: booking.name,
          phoneLastFour: booking.phoneLastFour
        });
      }
    });

  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: getAllowedOrigins() }));
  app.use(express.json({
    limit: '2mb',
    verify(req, _res, buffer) {
      req.rawBody = Buffer.from(buffer);
    }
  }));
  app.use('/uploads/products', express.static(productImageDir, {
    dotfiles: 'deny',
    immutable: true,
    index: false,
    maxAge: '1d'
  }));
  const uploadProductImage = multer({
    storage: multer.diskStorage({
      destination(_req, _file, callback) {
        fs.mkdir(productImageDir, { recursive: true }, (error) => callback(error, productImageDir));
      },
      filename(_req, file, callback) {
        callback(null, `${crypto.randomUUID()}${PRODUCT_IMAGE_EXTENSIONS[file.mimetype]}`);
      }
    }),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter(_req, file, callback) {
      if (!PRODUCT_IMAGE_EXTENSIONS[file.mimetype]) {
        const error = new Error('Chỉ hỗ trợ ảnh JPG, PNG, WebP hoặc GIF.');
        error.code = 'INVALID_IMAGE_TYPE';
        callback(error);
        return;
      }
      callback(null, true);
    }
  }).single('image');

  function getCookieValue(header, name) {
    if (typeof header !== 'string') return '';
    const cookie = header.split(';').map((part) => part.trim())
      .find((part) => part.startsWith(`${name}=`));
    return cookie ? cookie.slice(name.length + 1) : '';
  }

  async function getFoodOrderSnapshot() {
    const [orders, paymentRequests, shiftSnapshot] = await Promise.all([
      posStore.getAll(),
      foodPaymentStore.getPending(),
      posStore.getShiftSnapshot()
    ]);
    return {
      cancelledOrders: orders.filter((order) => order.status === 'cancelled')
        .sort((a, b) => b.cancelledAt - a.cancelledAt),
      refundedOrders: orders.filter((order) => order.status === 'refunded')
        .sort((a, b) => b.refundedAt - a.refundedAt),
      paymentRequests: paymentRequests.map((payment) => ({
        id: payment.id,
        reference: payment.reference,
        status: payment.status,
        paymentMethod: payment.paymentMethod,
        pcNumber: payment.pcNumber,
        seatName: payment.seatName || '',
        items: payment.items.map((item) => ({
          id: item.id,
          name: item.name,
          quantity: item.quantity,
          lineTotal: item.lineTotal
        })),
        total: payment.total,
        note: payment.note || '',
        createdAt: payment.createdAt,
        expiresAt: payment.expiresAt,
        customerNotifiedAt: payment.customerNotifiedAt,
        transferMemo: payment.transferMemo
      })),
      activeOrders: orders.filter((order) => order.status === 'pending' || order.status === 'preparing')
        .map((order) => ({
          ...order,
          readyItemIds: order.readyItemIds || [],
          deliveredItemIds: order.deliveredItemIds || [],
          deliveryBatches: order.deliveryBatches || []
        })),
      completedOrders: orders.filter((order) => order.status === 'completed')
        .sort((a, b) => b.completedAt - a.completedAt)
        .map((order) => ({
          ...order,
          readyItemIds: order.readyItemIds || [],
          deliveredItemIds: order.deliveredItemIds || [],
          deliveryBatches: order.deliveryBatches || []
        })),
      currentShiftKey: getShiftForTimestamp(Date.now()).key,
      shiftSnapshot
    };
  }

  async function publishFoodOrderSnapshot() {
    io.to('admins').emit('food_orders_update', await getFoodOrderSnapshot());
  }

  function toFoodDeliveryNotice(order, batch) {
    const itemsById = new Map(order.items.map((item) => [item.id, item]));
    return {
      id: batch.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      pcNumber: order.pcNumber,
      deliveredAt: batch.deliveredAt,
      items: batch.itemIds.map((id) => itemsById.get(id))
        .filter(Boolean)
        .map((item) => ({ id: item.id, name: item.name, quantity: item.quantity }))
    };
  }

  function publishFoodDelivery(order, batch) {
    if (!batch || !Number.isInteger(order.pcNumber)) return;
    io.to(`food_machine_${order.pcNumber}`).emit('food_order_delivery', toFoodDeliveryNotice(order, batch));
  }

  function getAdminUsername(req) {
    const sessionId = getCookieValue(req.headers.cookie, ADMIN_SESSION_COOKIE);
    return adminSessions.get(sessionId)?.username || 'Thu ngân';
  }

  function respondWithPosError(res, error, fallback) {
    const conflictCodes = new Set([
      'INSUFFICIENT_STOCK',
      'INVENTORY_SETUP_REQUIRED',
      'BASE_UNIT_LOCKED',
      'INVENTORY_ITEM_IN_USE',
      'DUPLICATE_PAYMENT_REFERENCE'
    ]);
    const status = conflictCodes.has(error.code) ? 409 :
      error.code === 'INVALID_INPUT' ? 400 : 500;
    if (status === 500) console.error(fallback, error.message);
    return res.status(status).json({
      error: status === 500 ? 'Không thể lưu dữ liệu. Vui lòng thử lại.' : error.message
    });
  }

  function isAdminSessionValid(sessionId) {
    if (!sessionId) return false;
    const session = adminSessions.get(sessionId);
    if (!session) return false;
    if (session.expiresAt <= Date.now()) {
      revokeAdminSession(sessionId);
      return false;
    }
    return true;
  }

  function revokeAdminSession(sessionId) {
    const session = adminSessions.get(sessionId);
    if (!session) return;
    clearTimeout(session.expiryTimer);
    adminSessions.delete(sessionId);
    if (!io) return;
    for (const socket of io.sockets.sockets.values()) {
      if (socket.data.adminSessionId === sessionId) socket.disconnect(true);
    }
  }

  function isAdminRequest(req) {
    const sessionId = getCookieValue(req.headers.cookie, ADMIN_SESSION_COOKIE);
    return isAdminSessionValid(sessionId);
  }

  function requireAdmin(req, res, next) {
    res.set('Cache-Control', 'no-store');
    if (isAdminRequest(req)) return next();
    res.setHeader('Set-Cookie', adminCookie('', req, 0));
    return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
  }

  function constantTimeStringEqual(candidate, configured) {
    const candidateHash = crypto.createHash('sha256').update(candidate, 'utf8').digest();
    const configuredHash = crypto.createHash('sha256').update(configured, 'utf8').digest();
    return crypto.timingSafeEqual(candidateHash, configuredHash);
  }

  function shouldUseSecureCookie(req) {
    const forwardedProtocol = req.get('x-forwarded-proto')?.split(',')[0].trim();
    return process.env.NODE_ENV === 'production' || req.secure || forwardedProtocol === 'https';
  }

  function adminCookie(sessionId, req, maxAge) {
    const secure = shouldUseSecureCookie(req) ? '; Secure' : '';
    return `${ADMIN_SESSION_COOKIE}=${sessionId}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
  }

  function sendAdminPage(req, res) {
    res.set('Cache-Control', 'no-store');
    if (isAdminRequest(req)) {
      return res.sendFile(path.join(__dirname, 'admin.html'));
    }
    res.setHeader('Set-Cookie', adminCookie('', req, 0));
    return res.sendFile(path.join(__dirname, 'admin-login.html'));
  }

  function requireAdminSocket(socket) {
    if (isAdminSessionValid(socket.data.adminSessionId)) return true;
    socket.leave('admins');
    socket.emit('admin_auth_error', { message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
    return false;
  }

  function checkLoginRateLimit(ipAddress) {
    const now = Date.now();
    const attempts = (loginAttempts.get(ipAddress) || [])
      .filter((timestamp) => now - timestamp < ADMIN_LOGIN_WINDOW_MS);
    if (attempts.length >= ADMIN_LOGIN_MAX_ATTEMPTS) {
      loginAttempts.set(ipAddress, attempts);
      return Math.ceil((ADMIN_LOGIN_WINDOW_MS - (now - attempts[0])) / 1000);
    }
    attempts.push(now);
    loginAttempts.set(ipAddress, attempts);
    return 0;
  }

  app.get('/health', async (_req, res) => {
    try {
      await ready;
      res.json({ ok: true });
    } catch (err) {
      console.error('Không khởi tạo được kho trạng thái máy:', err.message);
      res.status(503).json({ ok: false });
    }
  });
  function authenticateFnetRequest(req, res) {
    const failure = verifyFnetSignature(req, fnetSyncSecret, usedFnetSignatures);
    if (!failure) return true;
    if (failure === 'unconfigured') {
      res.status(503).json({ error: 'Đồng bộ FNet chưa được cấu hình.' });
    } else {
      res.status(401).json({ error: 'Chữ ký FNet không hợp lệ hoặc đã hết hạn.' });
    }
    return false;
  }

  app.post('/api/fnet/sync-users', async (req, res) => {
    if (!authenticateFnetRequest(req, res)) return;
    if (!Array.isArray(req.body?.users) ||
        req.body.users.length === 0 ||
        req.body.users.length > MAX_FNET_SYNC_BATCH_SIZE) {
      return res.status(400).json({
        error: `users phải là mảng có từ 1 đến ${MAX_FNET_SYNC_BATCH_SIZE} hội viên.`
      });
    }

    try {
      await ready;
      const members = [];
      let skipped = 0;
      for (const sourceUser of req.body.users) {
        const member = normalizeFnetMember(sourceUser);
        if (!member) {
          skipped += 1;
          continue;
        }
        members.push(member);
      }
      const result = await fnetMemberStore.upsertMany(members);
      return res.json({
        received: req.body.users.length,
        synced: result.upserted,
        skipped,
        totalMembers: result.total
      });
    } catch (error) {
      if (error.code === 'INVALID_INPUT') {
        return res.status(400).json({ error: error.message });
      }
      console.error('Không lưu được dữ liệu hội viên FNet:', error.message);
      return res.status(500).json({ error: 'Không thể lưu dữ liệu hội viên FNet.' });
    }
  });
  app.post('/api/fnet/sync-machines', async (req, res) => {
    if (!authenticateFnetRequest(req, res)) return;
    if (!Array.isArray(req.body?.machines) || req.body.machines.length !== 40) {
      return res.status(400).json({ error: 'machines phải chứa đủ 40 bản ghi.' });
    }

    try {
      await ready;
      const machines = req.body.machines.map(normalizeFnetMachine);
      await fnetMachineStore.replaceAll(machines);
      await emitPcStates();
      return res.json({ synced: machines.length, machines: machines.length });
    } catch (error) {
      if (error.code === 'INVALID_INPUT') {
        return res.status(400).json({ error: error.message });
      }
      console.error('Không lưu được trạng thái máy FNet:', error.message);
      return res.status(500).json({ error: 'Không thể lưu trạng thái máy FNet.' });
    }
  });
  app.post('/admin/login', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (typeof adminUsername !== 'string' || !adminUsername ||
        typeof adminPassword !== 'string' || !adminPassword) {
      return res.status(503).json({ error: 'Đăng nhập thu ngân chưa được cấu hình trên máy chủ.' });
    }

    const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
    const retryAfter = checkLoginRateLimit(ipAddress);
    if (retryAfter > 0) {
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'Quá nhiều lần đăng nhập không thành công. Vui lòng thử lại sau.' });
    }

    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!constantTimeStringEqual(username, adminUsername) ||
        !constantTimeStringEqual(password, adminPassword)) {
      return res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
    }

    loginAttempts.delete(ipAddress);
    const sessionId = crypto.randomBytes(32).toString('hex');
    const expiryTimer = setTimeout(() => revokeAdminSession(sessionId), ADMIN_SESSION_TTL_MS);
    expiryTimer.unref?.();
    adminSessions.set(sessionId, {
      username,
      expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
      expiryTimer
    });
    res.setHeader('Set-Cookie', adminCookie(sessionId, req, ADMIN_SESSION_TTL_MS / 1000));
    return res.json({ ok: true });
  });
  app.get('/admin/session', requireAdmin, (req, res) => {
    res.set('Cache-Control', 'no-store');
    const sessionId = getCookieValue(req.headers.cookie, ADMIN_SESSION_COOKIE);
    const session = adminSessions.get(sessionId);
    const displayName = session.username.toLowerCase() === 'dotruong' ? 'Truong' : 'Thu ngân';
    return res.json({ displayName });
  });
  app.get('/api/admin/fnet-members', requireAdmin, async (_req, res) => {
    try {
      await ready;
      res.json({ members: await fnetMemberStore.getAll() });
    } catch (err) {
      console.error('Không tải được danh sách hội viên FNet:', err.message);
      res.status(503).json({ error: 'Không thể tải danh sách hội viên.' });
    }
  });
  app.get('/api/catalog', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await ready;
      res.json({ items: await posStore.getPublicCatalog() });
    } catch (err) {
      console.error('Không tải được danh mục dịch vụ:', err.message);
      res.status(503).json({ error: 'Không thể tải danh mục dịch vụ.' });
    }
  });
  app.get('/api/admin/catalog', requireAdmin, async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await ready;
      const items = await posStore.getCatalog();
      const inventory = await posStore.getInventorySnapshot();
      const catalog = await Promise.all(items.map(async (item) => ({
        ...item,
        availability: await posStore.getProductAvailability([{
          id: item.id,
          quantity: 1,
          recipe: item.recipe
        }])
      })));
      res.json({ items: catalog, inventory });
    } catch (err) {
      console.error('Không tải được catalog thu ngân:', err.message);
      res.status(503).json({ error: 'Không thể tải danh mục sản phẩm.' });
    }
  });
  app.post('/api/admin/product-images', requireAdmin, (req, res) => {
    uploadProductImage(req, res, (error) => {
      if (error) {
        const tooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
        return res.status(tooLarge ? 413 : 400).json({
          error: tooLarge ? 'Ảnh không được vượt quá 5 MB.' : error.message
        });
      }
      if (!req.file) return res.status(400).json({ error: 'Chọn một ảnh để tải lên.' });
      if (!hasProductImageSignature(req.file.path, req.file.mimetype)) {
        try {
          fs.unlinkSync(req.file.path);
        } catch (unlinkError) {
          console.error('Không thể xóa ảnh sản phẩm không hợp lệ:', unlinkError.message);
        }
        return res.status(400).json({ error: 'Tệp tải lên không phải ảnh hợp lệ.' });
      }
      return res.status(201).json({ imageUrl: `/uploads/products/${req.file.filename}` });
    });
  });
  app.post('/api/admin/catalog', requireAdmin, async (req, res) => {
    try {
      await ready;
      const item = await posStore.createCatalogItem(req.body && typeof req.body === 'object' ? req.body : {});
      return res.status(201).json({ item });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể tạo sản phẩm:');
    }
  });
  app.patch('/api/admin/catalog/:id', requireAdmin, async (req, res) => {
    try {
      await ready;
      const item = await posStore.updateCatalogItem(
        req.params.id,
        req.body && typeof req.body === 'object' ? req.body : {}
      );
      if (!item) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });
      return res.json({ item });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể cập nhật sản phẩm:');
    }
  });
  app.delete('/api/admin/catalog/:id', requireAdmin, async (req, res) => {
    try {
      await ready;
      const item = await posStore.archiveCatalogItem(req.params.id);
      if (!item) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });
      return res.json({ item });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể lưu trạng thái sản phẩm:');
    }
  });
  app.get('/api/admin/inventory', requireAdmin, async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await ready;
      const [items, receipts, ledger] = await Promise.all([
        posStore.getInventorySnapshot(),
        posStore.getReceipts(),
        posStore.getLedger()
      ]);
      res.json({
        items,
        receipts,
        ledger,
        alerts: {
          lowStock: items.filter((item) => item.lowStock && !item.outOfStock),
          outOfStock: items.filter((item) => item.outOfStock)
        }
      });
    } catch (err) {
      console.error('Không tải được dữ liệu kho:', err.message);
      res.status(503).json({ error: 'Không thể tải dữ liệu kho.' });
    }
  });
  app.post('/api/admin/inventory/items', requireAdmin, async (req, res) => {
    try {
      await ready;
      const item = await posStore.createInventoryItem(req.body && typeof req.body === 'object' ? req.body : {});
      return res.status(201).json({ item });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể tạo mặt hàng kho:');
    }
  });
  app.patch('/api/admin/inventory/items/:id', requireAdmin, async (req, res) => {
    try {
      await ready;
      const item = await posStore.updateInventoryItem(
        req.params.id,
        req.body && typeof req.body === 'object' ? req.body : {}
      );
      if (!item) return res.status(404).json({ error: 'Không tìm thấy mặt hàng kho.' });
      return res.json({ item });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể cập nhật mặt hàng kho:');
    }
  });
  app.delete('/api/admin/inventory/items/:id', requireAdmin, async (req, res) => {
    try {
      await ready;
      const item = await posStore.archiveInventoryItem(req.params.id);
      if (!item) return res.status(404).json({ error: 'Không tìm thấy mặt hàng kho.' });
      return res.json({ item });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể lưu trạng thái mặt hàng kho:');
    }
  });
  app.post('/api/admin/inventory/receipts', requireAdmin, async (req, res) => {
    try {
      await ready;
      const receipt = await posStore.receiveStock({
        ...(req.body && typeof req.body === 'object' ? req.body : {}),
        actor: getAdminUsername(req)
      });
      return res.status(201).json({ receipt });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể ghi phiếu nhập kho:');
    }
  });
  app.post('/api/admin/inventory/counts', requireAdmin, async (req, res) => {
    try {
      await ready;
      const result = await posStore.countStock({
        ...(req.body && typeof req.body === 'object' ? req.body : {}),
        actor: getAdminUsername(req)
      });
      if (!result) return res.status(404).json({ error: 'Không tìm thấy mặt hàng kho.' });
      return res.json(result);
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể ghi nhận kiểm kê kho:');
    }
  });
  app.get('/api/menu', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await ready;
      const items = await posStore.getPublicCatalog();
      return res.json({
        items: items.map((item) => ({
          ...item,
          category: item.category.toLocaleLowerCase('vi') === 'combo'
            ? 'Combo'
            : item.type === 'drink' ? 'Nước uống' : 'Đồ ăn',
          subcategory: item.category,
          status: item.available ? 'available' : 'sold_out'
        }))
      });
    } catch (err) {
      console.error('Không tải được menu công khai:', err.message);
      return res.status(503).json({ error: 'Không thể tải thực đơn.' });
    }
  });
  app.get('/api/admin/food-menu', requireAdmin, async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await ready;
      const menu = await posStore.getCatalog({ includeDisabled: false });
      res.json({ menu });
    } catch (err) {
      console.error('Không tải được menu thu ngân:', err.message);
      res.status(503).json({ error: 'Không thể tải menu thu ngân.' });
    }
  });
  app.get('/api/admin/food-orders', requireAdmin, async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await ready;
      res.json(await getFoodOrderSnapshot());
    } catch (err) {
      console.error('Không tải được đơn F&B:', err.message);
      res.status(503).json({ error: 'Không thể tải dữ liệu đơn F&B.' });
    }
  });
  app.get('/api/orders', requireAdmin, async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await ready;
      const snapshot = await getFoodOrderSnapshot();
      return res.json({
        orders: [
          ...snapshot.activeOrders,
          ...snapshot.completedOrders,
          ...snapshot.cancelledOrders,
          ...snapshot.refundedOrders
        ].sort((a, b) => b.createdAt - a.createdAt),
        paymentRequests: snapshot.paymentRequests
      });
    } catch (err) {
      console.error('Không tải được danh sách đơn:', err.message);
      return res.status(503).json({ error: 'Không thể tải danh sách đơn hàng.' });
    }
  });
  app.patch('/api/orders/:id', requireAdmin, async (req, res) => {
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    if (!['preparing', 'completed', 'cancelled'].includes(data.status)) {
      return res.status(400).json({ error: 'Trạng thái đơn hàng không hợp lệ.' });
    }
    try {
      await ready;
      const existing = (await posStore.getAll()).find((order) => order.id === req.params.id);
      if (!existing) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      if (existing.status === data.status) return res.json({ order: existing });

      let order = null;
      if (data.status === 'preparing' && existing.status === 'pending') {
        order = await posStore.markPreparing(existing.id);
      } else if (data.status === 'completed' && existing.status === 'preparing') {
        const completedAt = Date.now();
        const shift = getShiftForTimestamp(completedAt);
        const activeShift = await posStore.getActiveShift();
        order = await posStore.complete(existing.id, {
          completedAt,
          completedBy: getAdminUsername(req),
          shiftKey: shift.key,
          shiftLabel: shift.label,
          ...(activeShift ? { shiftId: activeShift.id } : {})
        });
        const deliveryBatch = order?.deliveryBatches?.[order.deliveryBatches.length - 1];
        if (deliveryBatch?.deliveredAt === completedAt) publishFoodDelivery(order, deliveryBatch);
      } else if (data.status === 'cancelled' &&
          ['pending', 'preparing'].includes(existing.status)) {
        order = await posStore.cancel(existing.id, {
          cancelledAt: Date.now(),
          cancelledBy: getAdminUsername(req)
        });
      }

      if (!order) {
        return res.status(409).json({ error: 'Không thể chuyển đơn sang trạng thái đã chọn.' });
      }
      await publishFoodOrderSnapshot();
      return res.json({ order });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể cập nhật trạng thái đơn hàng:');
    }
  });
  app.post('/api/admin/shifts/receive', requireAdmin, async (req, res) => {
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    try {
      await ready;
      const shift = await posStore.receiveShift({
        actor: getAdminUsername(req),
        openingCash: data.openingCash,
        note: data.note
      });
      await publishFoodOrderSnapshot();
      return res.status(201).json({ shift, shiftSnapshot: await posStore.getShiftSnapshot() });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể nhận ca:');
    }
  });
  app.post('/api/admin/shifts/end', requireAdmin, async (req, res) => {
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    try {
      await ready;
      const shift = await posStore.endShift({
        actor: getAdminUsername(req),
        closingCash: data.closingCash,
        note: data.note,
        handedOverTo: data.handedOverTo
      });
      await publishFoodOrderSnapshot();
      return res.json({ shift, shiftSnapshot: await posStore.getShiftSnapshot() });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể kết ca:');
    }
  });
  app.post('/api/admin/food-orders', requireAdmin, async (req, res) => {
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    try {
      await ready;
      const catalog = await posStore.getCatalog({ includeDisabled: false });
      const validatedOrder = validateFoodOrder(data, catalog);
      if (validatedOrder.error) return res.status(400).json({ error: validatedOrder.error });
      const availability = await posStore.getProductAvailability(validatedOrder.items);
      if (!availability.available) return res.status(409).json({ error: availability.reason });
      const order = await posStore.create({
        id: crypto.randomUUID(),
        pcNumber: validatedOrder.pcNumber,
        items: validatedOrder.items,
        total: validatedOrder.total,
        createdAt: Date.now(),
        createdBy: getAdminUsername(req),
        source: 'staff'
      });
      await publishFoodOrderSnapshot();
      return res.status(201).json({ order });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể tạo đơn F&B:');
    }
  });
  async function createFoodPaymentRequest(req, res, { allowSeatName = false } = {}) {
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    if (!['transfer', 'cash'].includes(data.paymentMethod)) {
      return res.status(400).json({ error: 'Chọn chuyển khoản QR hoặc tiền mặt.' });
    }
    if (allowSeatName &&
        (typeof data.seatName !== 'string' || !data.seatName.trim() || data.seatName.length > 80)) {
      return res.status(400).json({ error: 'Không xác định được tên máy trạm.' });
    }
    if (data.paymentMethod === 'transfer' && !bankQrConfig) {
      return res.status(503).json({ error: 'Thanh toán QR chưa được cấu hình. Vui lòng liên hệ thu ngân.' });
    }
    try {
      await ready;
      const catalog = await posStore.getCatalog({ includeDisabled: false });
      const orderData = allowSeatName
        ? { ...data, pcNumber: getPcNumberFromSeatName(data.seatName.trim()) }
        : data;
      const validatedOrder = validateFoodOrder(orderData, catalog, { allowCounter: allowSeatName });
      if (validatedOrder.error) return res.status(400).json({ error: validatedOrder.error });
      if (data.paymentMethod === 'transfer' && validatedOrder.total < 1) {
        return res.status(400).json({ error: 'Số tiền chuyển khoản phải lớn hơn 0đ.' });
      }
      const availability = await posStore.getProductAvailability(validatedOrder.items);
      if (!availability.available) return res.status(409).json({ error: availability.reason });
      const createdAt = Date.now();
      let payment = await foodPaymentStore.create({
        id: crypto.randomUUID(),
        paymentMethod: data.paymentMethod,
        ...validatedOrder,
        createdAt,
        expiresAt: createdAt + 15 * 60 * 1000
      });
      const paymentId = payment.id;
      let qrDataUrl = null;
      try {
        if (payment.paymentMethod === 'transfer') {
          qrDataUrl = await createVietQrDataUrl(bankQrConfig, payment.total, payment.transferMemo);
        }
        payment = await foodPaymentStore.activate(payment.id);
        if (!payment) {
          throw new Error('Yêu cầu thanh toán đã hết hạn trước khi tạo mã QR.');
        }
      } catch (error) {
        await foodPaymentStore.cancel(paymentId);
        throw error;
      }
      await publishFoodOrderSnapshot();
      return res.status(201).json({
        payment: {
          id: payment.id,
          reference: payment.reference,
          transferMemo: payment.transferMemo,
          paymentMethod: payment.paymentMethod,
          pcNumber: payment.pcNumber,
          seatName: payment.seatName || '',
          items: payment.items.map((item) => ({
            id: item.id,
            name: item.name,
            quantity: item.quantity,
            lineTotal: item.lineTotal
          })),
          note: payment.note || '',
          total: payment.total,
          createdAt: payment.createdAt,
          expiresAt: payment.expiresAt,
          status: payment.status,
          qrUrl: qrDataUrl,
          bankInfo: payment.paymentMethod === 'transfer'
            ? {
              bankBin: bankQrConfig.bankBin,
              accountNumber: bankQrConfig.accountNumber,
              accountName: bankQrConfig.accountName
            }
            : null
        }
      });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể tạo yêu cầu thanh toán F&B:');
    }
  }
  app.post('/api/food-orders', (req, res) => createFoodPaymentRequest(req, res));
  app.post('/api/orders', (req, res) => createFoodPaymentRequest(req, res, { allowSeatName: true }));
  app.get('/api/food-payments/:id', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await ready;
      const payment = await foodPaymentStore.getById(req.params.id);
      if (!payment) return res.status(404).json({ error: 'Không tìm thấy yêu cầu thanh toán.' });
      if (payment.status === 'expired') await publishFoodOrderSnapshot();
      const order = payment.orderId
        ? (await posStore.getAll()).find((item) => item.id === payment.orderId)
        : null;
      return res.json({
        payment: {
          id: payment.id,
          status: payment.status,
          paymentMethod: payment.paymentMethod,
          total: payment.total,
          reference: payment.reference,
          createdAt: payment.createdAt,
          expiresAt: payment.expiresAt,
          customerNotifiedAt: payment.customerNotifiedAt,
          order: order ? {
            id: order.id,
            orderNumber: order.orderNumber,
            pcNumber: order.pcNumber,
            seatName: order.seatName || '',
            status: order.status,
            createdAt: order.createdAt,
            readyItemIds: order.readyItemIds || [],
            deliveredItemIds: order.deliveredItemIds || []
          } : null
        }
      });
    } catch (err) {
      console.error('Không thể tải trạng thái thanh toán F&B:', err.message);
      return res.status(503).json({ error: 'Không thể tải trạng thái thanh toán.' });
    }
  });
  app.post('/api/food-payments/:id/notify', async (req, res) => {
    try {
      await ready;
      const payment = await foodPaymentStore.notifyCustomerPaid(req.params.id);
      if (!payment) return res.status(409).json({ error: 'Yêu cầu thanh toán đã hết hạn hoặc được xử lý.' });
      await publishFoodOrderSnapshot();
      io.to('admins').emit('food_payment_notice', {
        id: payment.id,
        reference: payment.reference,
        paymentMethod: payment.paymentMethod,
        total: payment.total,
        customerNotifiedAt: payment.customerNotifiedAt
      });
      return res.json({ ok: true, customerNotifiedAt: payment.customerNotifiedAt });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể gửi thông báo thanh toán:');
    }
  });
  app.post('/api/admin/food-payments/:id/confirm', requireAdmin, async (req, res) => {
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    const amount = data.amount === undefined ? null : Number(data.amount);
    const transactionReference = typeof data.transactionReference === 'string'
      ? data.transactionReference.trim().toLocaleUpperCase('en-US')
      : '';
    let confirmationStarted = false;
    try {
      await ready;
      const payment = await foodPaymentStore.getById(req.params.id);
      if (!payment) return res.status(404).json({ error: 'Không tìm thấy yêu cầu thanh toán.' });
      if (payment.status === 'paid' && payment.orderId) {
        const existingOrder = (await posStore.getAll()).find((order) => order.id === payment.orderId);
        if (existingOrder) return res.json({ order: existingOrder, payment });
      }
      if (payment.status !== 'pending') {
        return res.status(409).json({ error: 'Yêu cầu đã hết hạn hoặc đang được xử lý.' });
      }
      if (payment.paymentMethod === 'transfer' && payment.customerNotifiedAt === null) {
        return res.status(409).json({ error: 'Khách chưa báo đã chuyển khoản; chưa thể xác nhận.' });
      }
      if (amount !== null && (!Number.isSafeInteger(amount) || amount !== payment.total)) {
        return res.status(400).json({ error: 'Số tiền nhận phải khớp chính xác với số tiền của yêu cầu.' });
      }
      if (transactionReference &&
          (transactionReference.length < 3 || transactionReference.length > 80)) {
        return res.status(400).json({ error: 'Mã giao dịch ngân hàng không hợp lệ.' });
      }
      const claimed = await foodPaymentStore.beginConfirmation(
        payment.id,
        payment.paymentMethod === 'transfer' ? transactionReference : null
      );
      if (!claimed) return res.status(409).json({ error: 'Yêu cầu đã được thu ngân khác xử lý hoặc đã hết hạn.' });
      confirmationStarted = true;

      const idempotencyKey = `food-payment:${payment.id}`;
      let order = (await posStore.getAll()).find((item) => item.idempotencyKey === idempotencyKey);
      if (!order) {
        const activeShift = await posStore.getActiveShift();
        order = await posStore.create({
          id: crypto.randomUUID(),
          idempotencyKey,
          pcNumber: payment.pcNumber,
          ...(payment.seatName ? { seatName: payment.seatName } : {}),
          items: payment.items,
          total: payment.total,
          ...(payment.note ? { note: payment.note } : {}),
          createdAt: Date.now(),
          createdBy: 'Khách đặt website',
          source: 'website',
          paymentMethod: payment.paymentMethod,
          paymentReference: payment.reference,
          ...(activeShift ? { shiftId: activeShift.id } : {})
        });
      }
      const confirmed = await foodPaymentStore.markPaid(payment.id, {
        orderId: order.id,
        paidAt: Date.now(),
        confirmedBy: getAdminUsername(req),
        transactionReference: payment.paymentMethod === 'transfer'
          ? transactionReference || null
          : 'Tiền mặt tại quầy'
      });
      if (!confirmed) throw new Error('Không thể lưu xác nhận thanh toán.');
      confirmationStarted = false;
      await publishFoodOrderSnapshot();
      return res.json({ order, payment: confirmed });
    } catch (err) {
      if (confirmationStarted) await foodPaymentStore.releaseConfirmation(req.params.id);
      return respondWithPosError(res, err, 'Không thể xác nhận thanh toán F&B:');
    }
  });
  app.post('/api/admin/food-payments/:id/cancel', requireAdmin, async (req, res) => {
    try {
      await ready;
      const payment = await foodPaymentStore.cancel(req.params.id);
      if (!payment) return res.status(409).json({ error: 'Yêu cầu đã hết hạn hoặc được xử lý.' });
      await publishFoodOrderSnapshot();
      return res.json({ payment });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể hủy yêu cầu thanh toán:');
    }
  });
  app.post('/api/admin/pos-sales', requireAdmin, async (req, res) => {
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    if (typeof data.idempotencyKey !== 'string' || !/^[a-zA-Z0-9._:-]{8,128}$/.test(data.idempotencyKey)) {
      return res.status(400).json({ error: 'Mã giao dịch chưa hợp lệ. Vui lòng thử thanh toán lại.' });
    }
    if (!['cash', 'transfer', 'other'].includes(data.paymentMethod)) {
      return res.status(400).json({ error: 'Chọn phương thức thanh toán hợp lệ.' });
    }
    try {
      await ready;
      const catalog = await posStore.getCatalog({ includeDisabled: false });
      const validatedOrder = validateFoodOrder(data, catalog, { allowCounter: true });
      if (validatedOrder.error) return res.status(400).json({ error: validatedOrder.error });
      if (data.paymentMethod === 'cash' &&
          (!Number.isSafeInteger(data.cashReceived) || data.cashReceived < validatedOrder.total ||
            data.cashReceived > 1000000000)) {
        return res.status(400).json({
          error: 'Tiền khách đưa phải là số nguyên hợp lệ và đủ thanh toán.'
        });
      }
      const completedAt = Date.now();
      const shift = getShiftForTimestamp(completedAt);
      const activeShift = await posStore.getActiveShift();
      const username = getAdminUsername(req);
      const order = await posStore.createSale({
        id: crypto.randomUUID(),
        idempotencyKey: data.idempotencyKey,
        ...validatedOrder,
        createdAt: completedAt,
        createdBy: username,
        source: 'pos',
        paymentMethod: data.paymentMethod,
        ...(data.paymentMethod === 'cash'
          ? {
            cashReceived: data.cashReceived,
            changeDue: data.cashReceived - validatedOrder.total
          }
          : {})
      }, {
        completedAt,
        completedBy: username,
        shiftKey: shift.key,
        shiftLabel: shift.label,
        ...(activeShift ? { shiftId: activeShift.id } : {})
      });
      await publishFoodOrderSnapshot();
      return res.status(201).json({ order });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể hoàn tất giao dịch POS:');
    }
  });
  app.get('/api/food-orders/:id', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await ready;
      const order = (await posStore.getAll()).find((item) => item.id === req.params.id);
      if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
      return res.json({
        order: {
          id: order.id,
          orderNumber: order.orderNumber,
          pcNumber: order.pcNumber,
          status: order.status,
          createdAt: order.createdAt,
          completedAt: order.completedAt,
          cancelledAt: order.cancelledAt,
          refundedAt: order.refundedAt,
          readyItemIds: order.readyItemIds || [],
          deliveredItemIds: order.deliveredItemIds || []
        }
      });
    } catch (err) {
      console.error('Không thể tải trạng thái đơn F&B:', err.message);
      return res.status(503).json({ error: 'Không thể tải trạng thái đơn hàng.' });
    }
  });
  app.post('/api/admin/food-orders/:id/complete', requireAdmin, async (req, res) => {
    const completedAt = Date.now();
    const shift = getShiftForTimestamp(completedAt);
    try {
      await ready;
      const wasAlreadyCompleted = (await posStore.getAll())
        .some((order) => order.id === req.params.id && order.status === 'completed');
      const activeShift = await posStore.getActiveShift();
      const order = await posStore.complete(req.params.id, {
        completedAt,
        completedBy: getAdminUsername(req),
        shiftKey: shift.key,
        shiftLabel: shift.label,
        ...(activeShift ? { shiftId: activeShift.id } : {})
      });
      if (!order) return res.status(404).json({ error: 'Đơn không còn trong danh sách đang làm.' });
      const deliveryBatch = order.deliveryBatches?.[order.deliveryBatches.length - 1];
      if (!wasAlreadyCompleted && deliveryBatch?.deliveredAt === completedAt) publishFoodDelivery(order, deliveryBatch);
      await publishFoodOrderSnapshot();
      return res.json({ order });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể hoàn tất đơn F&B:');
    }
  });
  app.post('/api/admin/food-orders/:id/ready', requireAdmin, async (req, res) => {
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    try {
      await ready;
      const order = await posStore.markItemsReady(req.params.id, data.itemIds);
      if (!order) return res.status(404).json({ error: 'Đơn không còn trong danh sách đang làm.' });
      await publishFoodOrderSnapshot();
      return res.json({ order });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể cập nhật món đã làm xong:');
    }
  });
  app.post('/api/admin/food-orders/:id/deliver', requireAdmin, async (req, res) => {
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    const deliveredAt = Date.now();
    const shift = getShiftForTimestamp(deliveredAt);
    try {
      await ready;
      const activeShift = await posStore.getActiveShift();
      const result = await posStore.deliverItems(req.params.id, data.itemIds, {
        deliveredAt,
        deliveredBy: getAdminUsername(req),
        completedAt: deliveredAt,
        completedBy: getAdminUsername(req),
        shiftKey: shift.key,
        shiftLabel: shift.label,
        ...(activeShift ? { shiftId: activeShift.id } : {})
      });
      if (!result) return res.status(404).json({ error: 'Đơn không còn trong danh sách đang làm.' });
      publishFoodDelivery(result.order, result.deliveryBatch);
      await publishFoodOrderSnapshot();
      return res.json({ order: result.order, deliveryBatch: result.deliveryBatch });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể gửi món tới máy:');
    }
  });
  app.post('/api/admin/food-orders/:id/cancel', requireAdmin, async (req, res) => {
    try {
      await ready;
      const order = await posStore.cancel(req.params.id, {
        cancelledAt: Date.now(),
        cancelledBy: getAdminUsername(req)
      });
      if (!order) return res.status(409).json({ error: 'Chỉ có thể hủy đơn đang chờ xử lý.' });
      await publishFoodOrderSnapshot();
      return res.json({ order });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể hủy đơn F&B:');
    }
  });
  app.post('/api/admin/food-orders/:id/refund', requireAdmin, async (req, res) => {
    try {
      await ready;
      const activeShift = await posStore.getActiveShift();
      const order = await posStore.refund(req.params.id, {
        refundedAt: Date.now(),
        refundedBy: getAdminUsername(req),
        ...(activeShift ? { refundShiftId: activeShift.id } : {})
      });
      if (!order) return res.status(409).json({ error: 'Chỉ có thể hoàn tiền đơn đã hoàn tất.' });
      await publishFoodOrderSnapshot();
      return res.json({ order });
    } catch (err) {
      return respondWithPosError(res, err, 'Không thể hoàn tiền đơn F&B:');
    }
  });
  app.post('/admin/logout', requireAdmin, (req, res) => {
    const sessionId = getCookieValue(req.headers.cookie, ADMIN_SESSION_COOKIE);
    revokeAdminSession(sessionId);
    res.set('Cache-Control', 'no-store');
    res.setHeader('Set-Cookie', adminCookie('', req, 0));
    return res.json({ ok: true });
  });
  app.get('/api/pcs', async (_req, res) => {
    try {
      await ready;
      res.json({ pcs: (await getEffectivePcStates(pcStore, fnetMachineStore)).map(toPublicPcState) });
    } catch (err) {
      console.error('Không đọc được trạng thái máy:', err.message);
      res.status(503).json({ error: 'Không thể tải trạng thái máy.' });
    }
  });
  app.get('/chat-sessions.json', (_req, res) => res.sendStatus(404));
  app.get('/lucky-box', (_req, res) => res.sendFile(path.join(__dirname, 'lucky-box.html')));
  app.get('/admin', sendAdminPage);
  app.get('/admin.html', sendAdminPage);
  app.get('/admin.css', requireAdmin, (_req, res) => res.sendFile(path.join(__dirname, 'admin.css')));
  app.get('/admin.js', requireAdmin, (_req, res) => res.sendFile(path.join(__dirname, 'admin.js')));
  app.get('/admin-business.js', requireAdmin, (_req, res) => res.sendFile(path.join(__dirname, 'admin-business.js')));
  const cashierNotificationSoundFiles = new Set([
    '01_don_moi.wav',
    '02_don_bep.wav',
    '03_can_doi_soat.wav',
    '04_thanh_toan_thanh_cong.wav',
    '05_nap_tien_thanh_cong.wav',
    '06_khach_goi_nhan_vien.wav',
    '07_don_bi_huy.wav',
    '08_mon_het_hang.wav'
  ]);
  app.get('/sounds/notisound/:file', requireAdmin, (req, res) => {
    if (!cashierNotificationSoundFiles.has(req.params.file)) {
      return res.status(404).json({ error: 'Không tìm thấy âm báo.' });
    }
    return res.sendFile(path.join(__dirname, 'public', 'sounds', 'notisound', req.params.file));
  });
  app.get('/test', (_req, res) => res.sendFile(path.join(__dirname, 'test.html')));
  app.get('/tuyen-dung', (_req, res) => res.sendFile(path.join(__dirname, 'tuyen-dung.html')));
  app.get('/hem-gaming-landing.html', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
  app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));

  const publicFiles = [
    'index.html',
    'lucky-box.html',
    'lucky-box.css',
    'lucky-box-core.js',
    'lucky-box.js',
    'styles.css',
    'main.js',
    'pc-map-service.js',
    'widget.js',
    'public-config.js',
    'admin-login.css',
    'admin-login.js',
    'test.html',
    'tuyen-dung.html',
    'hemicon.ico',
    'logohem.jpg',
    'posternap.png',
    'postercombo.png',
    'scrollslogan.png',
    'matienhem.jpg',
    'trongmaylanh.jpg',
    'ngoaihuthuoc.jpg',
    'HemCyber-WALLPAPER.png',
    'opencase.mp3'
  ];
  publicFiles.forEach((file) => {
    app.get(`/${file}`, (_req, res) => res.sendFile(path.join(__dirname, file)));
  });

  const server = http.createServer(app);
  io = new Server(server, {
    cors: { origin: getAllowedOrigins(), methods: ['GET', 'POST'] }
  });
  io.use((socket, next) => {
    const sessionId = getCookieValue(socket.handshake.headers.cookie, ADMIN_SESSION_COOKIE);
    if (isAdminSessionValid(sessionId)) socket.data.adminSessionId = sessionId;
    next();
  });
  const emitPcStates = async () => {
    const pcs = await getEffectivePcStates(pcStore, fnetMachineStore);
    io.emit('pcs_update', pcs.map(toPublicPcState));
    io.to('pc_admins').emit('pcs_admin_update', pcs);
  };

  io.on('connection', (socket) => {
    socket.on('join_food_machine', async ({ pcNumber } = {}, acknowledge) => {
      const acknowledgeJoin = typeof acknowledge === 'function' ? acknowledge : () => {};
      const number = Number(pcNumber);
      if (!Number.isInteger(number) || number < 1 || number > 40) {
        acknowledgeJoin({ ok: false });
        return;
      }
      if (Number.isInteger(socket.data.foodMachineNumber)) {
        socket.leave(`food_machine_${socket.data.foodMachineNumber}`);
      }
      socket.data.foodMachineNumber = number;
      socket.join(`food_machine_${number}`);
      try {
        await ready;
        const cutoff = Date.now() - FOOD_DELIVERY_REPLAY_WINDOW_MS;
        const orders = await posStore.getAll();
        const recentDeliveries = orders
          .filter((order) => order.pcNumber === number)
          .flatMap((order) => (order.deliveryBatches || [])
            .filter((batch) => batch.deliveredAt >= cutoff)
            .map((batch) => toFoodDeliveryNotice(order, batch)))
          .sort((a, b) => a.deliveredAt - b.deliveredAt)
          .slice(-20);
        recentDeliveries.forEach((notice) => socket.emit('food_order_delivery', notice));
        acknowledgeJoin({ ok: true });
      } catch (err) {
        console.error('Không tải được thông báo món đã gửi tới máy:', err.message);
        acknowledgeJoin({ ok: false });
      }
    });

    socket.on('join_pc_viewers', async () => {
      socket.join('pc_viewers');
      try {
        await ready;
        socket.emit('pcs_update', (await getEffectivePcStates(pcStore, fnetMachineStore)).map(toPublicPcState));
      } catch (err) {
        console.error('Không gửi được trạng thái máy qua Socket.IO:', err.message);
        socket.emit('pc_status_error', { message: 'Không thể tải trạng thái máy.' });
      }
    });

    socket.on('set_pc_status', async (payload = {}, acknowledge) => {
      const reply = typeof acknowledge === 'function' ? acknowledge : null;
      const { number, status } = payload;
      const pcNumber = Number(number);
      if (!isAdminSessionValid(socket.data.adminSessionId) || !socket.data.pcAdminAuthenticated ||
          !Number.isInteger(pcNumber) || pcNumber < 1 || pcNumber > 40) {
        if (reply) reply({ ok: false, error: 'Đăng nhập thu ngân trước khi đổi trạng thái máy.' });
        return;
      }
      if (pendingPcBookings.has(pcNumber)) {
        const message = 'Máy đang chờ xác minh yêu cầu đặt chỗ.';
        if (reply) reply({ ok: false, error: message });
        else socket.emit('pc_status_error', { message });
        return;
      }
      try {
        await ready;
        await pcStore.setStatus(pcNumber, status);
        await emitPcStates();
        if (reply) reply({ ok: true, number: pcNumber, status });
      } catch (err) {
        console.error('Không cập nhật được trạng thái máy:', err.message);
        const message = 'Không lưu được trạng thái máy.';
        if (reply) reply({ ok: false, error: message });
        else socket.emit('pc_status_error', { message });
      }
    });

    socket.on('join_pc_admin', async () => {
      socket.data.pcAdminAuthenticated = false;
      socket.leave('pc_admins');
      if (!requireAdminSocket(socket)) return;
      socket.data.pcAdminAuthenticated = true;
      socket.join('pc_admins');
      socket.emit('pc_admin_authenticated');
      try {
        await ready;
        socket.emit('pcs_admin_update', await getEffectivePcStates(pcStore, fnetMachineStore));
        socket.emit('pc_bookings_pending', Array.from(pendingPcBookings.values())
          .filter((booking) => booking.id)
          .map(toPublicPcBooking));
      } catch (err) {
        console.error('Không tải được dữ liệu quản lý máy:', err.message);
        socket.emit('pc_status_error', { message: 'Không tải được dữ liệu máy.' });
      }
    });

    socket.on('request_pc_booking', async (payload, acknowledge = () => {}) => {
      const reply = typeof acknowledge === 'function' ? acknowledge : () => {};
      const data = payload && typeof payload === 'object' ? payload : {};
      const number = Number(data.number);
      const name = typeof data.name === 'string' ? data.name.trim() : '';
      const phoneValue = typeof data.phone === 'string' ? data.phone.trim() : '';
      const phone = phoneValue ? normalizeBookingPhone(phoneValue) : null;
      const validRooms = new Set(['Phòng máy lạnh 24/7', 'Phòng hút thuốc (không máy lạnh)']);
      const room = number >= 19 ? 'Phòng máy lạnh 24/7' : data.room;
      const arrivalAt = data.arrivalAt == null ? null : data.arrivalAt;
      const validArrivalAt = arrivalAt === null ||
        Number.isSafeInteger(arrivalAt) &&
        arrivalAt > Date.now() &&
        Number.isFinite(new Date(arrivalAt).getTime());

      if (!Number.isInteger(number) || number < 1 || number > 40 ||
          !name || name.length > 80 ||
          (data.phone != null && typeof data.phone !== 'string') ||
          (phoneValue.length > 0 && !phone) || !validRooms.has(room) || !validArrivalAt) {
        reply({ ok: false, error: 'Vui lòng kiểm tra tên, số điện thoại và thông tin đặt máy.' });
        return;
      }
      if (pendingPcBookings.has(number)) {
        reply({ ok: false, error: 'Máy này đang có yêu cầu đặt chỗ chờ xác nhận.' });
        return;
      }

      const booking = {
        id: crypto.randomUUID(),
        number,
        name,
        phoneLastFour: phone ? phone.slice(-4) : null,
        room,
        ...(arrivalAt === null ? {} : { arrivalAt }),
        createdAt: Date.now()
      };
      pendingPcBookings.set(number, booking);

      try {
        await ready;
        const pcs = await pcStore.getAll();
        if (pcs.find((pc) => pc.number === number)?.status !== 'available') {
          pendingPcBookings.delete(number);
          reply({ ok: false, error: 'Máy vừa được đặt hoặc không còn trống. Vui lòng chọn máy khác.' });
          return;
        }

        await pcStore.setStatus(number, 'reserved', {
          id: booking.id,
          name,
          phoneLastFour: booking.phoneLastFour
        });
        await bookingStore.saveAll(Array.from(pendingPcBookings.values()).filter((item) => item.id));
        await emitPcStates();
        io.to('admins').emit('pc_booking_notice', toPcBookingNotice(booking));
        io.to('pc_admins').emit('pc_booking_new', toPublicPcBooking(booking));
        reply({ ok: true });
      } catch (err) {
        pendingPcBookings.delete(number);
        try {
          const pcs = await pcStore.getAll();
          if (pcs.find((pc) => pc.number === number)?.status === 'reserved') {
            await pcStore.setStatus(number, 'available');
            await emitPcStates();
          }
        } catch (rollbackError) {
          console.error('Không thể hoàn tác trạng thái giữ chỗ:', rollbackError.message);
        }
        console.error('Không thể tiếp nhận yêu cầu đặt máy:', err.message);
        reply({ ok: false, error: 'Máy chủ không thể tiếp nhận yêu cầu lúc này.' });
      }
    });

    socket.on('verify_pc_booking', async (payload, acknowledge = () => {}) => {
      const reply = typeof acknowledge === 'function' ? acknowledge : () => {};
      const data = payload && typeof payload === 'object' ? payload : {};
      if (!isAdminSessionValid(socket.data.adminSessionId) || !socket.data.pcAdminAuthenticated) {
        reply({ ok: false, error: 'Đăng nhập thu ngân trước.' });
        return;
      }

      const booking = Array.from(pendingPcBookings.values()).find((item) => item.id === data.id);
      if (!booking) {
        reply({ ok: false, error: 'Yêu cầu đặt máy không còn chờ xác minh.' });
        return;
      }
      const validConfirmation = booking.phoneLastFour === null
        ? data.lastThreeDigits === ''
        : typeof data.lastThreeDigits === 'string' && /^\d{3}$/.test(data.lastThreeDigits) &&
          booking.phoneLastFour.slice(-3) === data.lastThreeDigits;
      if (!validConfirmation) {
        reply({ ok: false, error: '3 số cuối chưa khớp. Hãy hỏi lại khách và thử lần nữa.' });
        return;
      }

      pendingPcBookings.delete(booking.number);
      try {
        await bookingStore.saveAll(Array.from(pendingPcBookings.values()).filter((item) => item.id));
      } catch (err) {
        pendingPcBookings.set(booking.number, booking);
        console.error('Không thể hoàn tất xác minh yêu cầu đặt máy:', err.message);
        reply({ ok: false, error: 'Không thể lưu kết quả xác minh lúc này.' });
        return;
      }
      io.to('pc_admins').emit('pc_booking_resolved', { id: booking.id, status: 'verified' });
      reply({ ok: true });
    });

    socket.on('cancel_pc_booking', async (payload, acknowledge = () => {}) => {
      const reply = typeof acknowledge === 'function' ? acknowledge : () => {};
      const data = payload && typeof payload === 'object' ? payload : {};
      if (!isAdminSessionValid(socket.data.adminSessionId) || !socket.data.pcAdminAuthenticated) {
        reply({ ok: false, error: 'Đăng nhập thu ngân trước.' });
        return;
      }

      const booking = Array.from(pendingPcBookings.values()).find((item) => item.id === data.id);
      if (!booking) {
        reply({ ok: false, error: 'Yêu cầu đặt máy không còn chờ xử lý.' });
        return;
      }
      pendingPcBookings.delete(booking.number);
      try {
        await ready;
        await pcStore.setStatus(booking.number, 'available');
        await bookingStore.saveAll(Array.from(pendingPcBookings.values()).filter((item) => item.id));
        await emitPcStates();
        io.to('pc_admins').emit('pc_booking_resolved', { id: booking.id, status: 'cancelled' });
        reply({ ok: true });
      } catch (err) {
        pendingPcBookings.set(booking.number, booking);
        try {
          const pcs = await pcStore.getAll();
          if (pcs.find((pc) => pc.number === booking.number)?.status === 'available') {
            await pcStore.setStatus(booking.number, 'reserved', {
              id: booking.id,
              name: booking.name,
              phoneLastFour: booking.phoneLastFour
            });
            await emitPcStates();
          }
        } catch (rollbackError) {
          console.error('Không thể khôi phục trạng thái giữ chỗ:', rollbackError.message);
        }
        console.error('Không thể hủy yêu cầu đặt máy:', err.message);
        reply({ ok: false, error: 'Không thể hủy yêu cầu lúc này.' });
      }
    });

    socket.on('join_client', ({ clientId, name } = {}) => {
      const validId = normalizeClientId(clientId);
      if (!validId) return;
      socket.data.role = 'client';
      socket.data.clientId = validId;
      socket.join(`client:${validId}`);

      const session = ensureSession(validId, normalizeText(name).slice(0, 80));
      session.online = true;
      saveSessions();
      socket.emit('chat_history', session.messages);
      io.to('admins').emit('sessions_update', getSortedSessions());
    });

    socket.on('join_admin', () => {
      if (!requireAdminSocket(socket)) return;
      socket.data.role = 'admin';
      socket.join('admins');
      socket.emit('sessions_update', getSortedSessions());
    });

    socket.on('select_script', ({ clientId, scriptKey } = {}) => {
      const validId = normalizeClientId(clientId);
      if (!validId || !SCRIPTS[scriptKey]) return;
      const session = ensureSession(validId);
      const script = SCRIPTS[scriptKey];
      const now = Date.now();
      const userMsg = { id: `msg_${now}_u`, sender: 'client', text: script.label, timestamp: now };
      const botMsg = { id: `msg_${now}_b`, sender: 'bot', text: script.reply, timestamp: now + 1 };

      session.messages.push(userMsg, botMsg);
      session.updatedAt = now + 1;
      saveSessions();
      io.to(`client:${validId}`).emit('new_message', userMsg);
      io.to(`client:${validId}`).emit('new_message', botMsg);
      io.to('admins').emit('sessions_update', getSortedSessions());
    });

    socket.on('client_message', ({ clientId, text } = {}) => {
      const validId = normalizeClientId(clientId);
      const cleanText = normalizeText(text);
      if (!validId || !cleanText) return;

      const session = ensureSession(validId);
      const now = Date.now();
      const userMsg = { id: `msg_${now}`, sender: 'client', text: cleanText, timestamp: now };
      session.messages.push(userMsg);
      session.needStaff = true;
      session.updatedAt = now;
      saveSessions();

      io.to(`client:${validId}`).emit('new_message', userMsg);
      io.to('admins').emit('staff_alert', {
        clientId: validId,
        name: session.name,
        text: cleanText,
        timestamp: now
      });
      io.to('admins').emit('sessions_update', getSortedSessions());
    });

    socket.on('admin_reply', ({ clientId, text } = {}) => {
      if (!requireAdminSocket(socket)) return;
      const validId = normalizeClientId(clientId);
      const cleanText = normalizeText(text);
      if (!validId || !cleanText || !sessions[validId]) return;

      const session = sessions[validId];
      const now = Date.now();
      const staffMsg = { id: `msg_${now}`, sender: 'staff', text: cleanText, timestamp: now };
      session.messages.push(staffMsg);
      session.needStaff = false;
      session.updatedAt = now;
      saveSessions();

      io.to(`client:${validId}`).emit('new_message', staffMsg);
      io.to('admins').emit('sessions_update', getSortedSessions());
    });

    socket.on('mark_resolved', ({ clientId } = {}) => {
      if (!requireAdminSocket(socket)) return;
      const validId = normalizeClientId(clientId);
      if (!validId || !sessions[validId]) return;
      sessions[validId].needStaff = false;
      saveSessions();
      io.to('admins').emit('sessions_update', getSortedSessions());
    });

    socket.on('disconnect', () => {
      if (socket.data.role !== 'client') return;
      const clientId = socket.data.clientId;
      if (!clientId || !sessions[clientId]) return;
      sessions[clientId].online = false;
      saveSessions();
      io.to('admins').emit('sessions_update', getSortedSessions());
    });
  });

  server.on('close', () => {
    for (const sessionId of adminSessions.keys()) revokeAdminSession(sessionId);
    Promise.all([
      pcStore.close?.(),
      bookingStore.close?.(),
      posStore.close?.(),
      foodPaymentStore.close?.(),
      fnetMemberStore.close?.(),
      fnetMachineStore.close?.()
    ]).catch((err) => {
      console.error('Không đóng được kho dữ liệu máy:', err.message);
    });
  });

  return {
    app,
    server,
    io,
    pcStore,
    bookingStore,
    posStore,
    foodPaymentStore,
    fnetMemberStore,
    fnetMachineStore,
    ready
  };
}

if (require.main === module) {
  try {
    const instance = createServer();
    instance.ready.then(() => {
      instance.server.listen(PORT, () => {
        console.log(`Hem Gaming Chat Server: http://localhost:${PORT}`);
        console.log(`Trang thu ngân: http://localhost:${PORT}/admin`);
      });
    }).catch(async (err) => {
      console.error('Không thể khởi động server:', err.message);
      try {
        await Promise.all([
          instance.pcStore.close?.(),
          instance.bookingStore.close?.(),
          instance.posStore.close?.(),
          instance.foodPaymentStore.close?.(),
          instance.fnetMemberStore.close?.(),
          instance.fnetMachineStore.close?.()
        ]);
      } catch (closeError) {
        console.error('Không đóng được kho trạng thái máy:', closeError.message);
      }
      process.exitCode = 1;
    });
  } catch (err) {
    console.error('Không thể khởi động server:', err.message);
    process.exitCode = 1;
  }
}

module.exports = { createServer, SCRIPTS };
