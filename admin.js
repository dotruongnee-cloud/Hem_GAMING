(function () {
  'use strict';

  const ORIGINAL_TITLE = document.title;
  const vietnameseTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const vietnameseHourFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    hourCycle: 'h23'
  });
  const serverUrl = (document.body.dataset.chatServer || window.HEM_API_ORIGIN || window.location.origin).replace(/\/+$/, '');
  const statusLabels = {
    available: 'Máy trống',
    occupied: 'Đang hoạt động',
    reserved: 'Đặt trước',
    maintenance: 'Đang bảo trì',
    offline: 'Máy tắt'
  };
  const roomLabels = {
    'Phòng máy lạnh 24/7': 'Phòng máy lạnh',
    'Phòng hút thuốc (không máy lạnh)': 'Phòng hút thuốc'
  };
  let socket = null;
  let pcStates = [];
  let selectedPcNumber = null;
  let activeZone = 'all';
  let activeBookingZone = 'all';
  let searchQuery = '';
  let machineSelectionMode = false;
  const selectedMachineNumbers = new Set();
  let isApplyingBulkStatus = false;
  let pcAdminAuthenticated = false;
  let activeBookingId = null;
  let pendingStatusChange = null;
  let pendingPcBookings = [];
  let activeClientId = null;
  let sessions = [];
  let fnetMembers = [];
  let isLoadingFnetMembers = false;
  let activeFoodOrders = [];
  let pendingFoodPayments = [];
  let completedFoodOrders = [];
  let foodHubCatalog = [];
  let isLoadingFoodHubMenu = false;
  let hasInventorySnapshot = false;
  let unavailableInventoryIds = new Set();
  let activeKitchenFilter = 'pending';
  let selectedKitchenOrderId = null;
  let kitchenProductImages = new Map();
  let hasFoodOrderSnapshot = false;
  let currentFoodShiftKey = '';
  let shiftSnapshot = null;
  let soundEnabled = true;
  let audioContext = null;
  let titleTimer = null;
  const bookingNotices = new Map();

  const elements = {
    navItems: Array.from(document.querySelectorAll('[data-view]')),
    viewPanels: Array.from(document.querySelectorAll('[data-view-panel]')),
    topbarTitle: document.getElementById('topbar-title'),
    membersRefresh: document.getElementById('members-refresh'),
    membersTotalCount: document.getElementById('members-total-count'),
    membersLastSync: document.getElementById('members-last-sync'),
    membersResultCount: document.getElementById('members-result-count'),
    membersFeedback: document.getElementById('members-feedback'),
    membersTableBody: document.getElementById('members-table-body'),
    logoutButton: document.getElementById('admin-logout'),
    staffName: document.getElementById('staff-name'),
    staffAvatar: document.getElementById('staff-avatar'),
    staffAvatarTop: document.getElementById('staff-avatar-top'),
    sidebarShift: document.getElementById('sidebar-shift'),
    shiftLabel: document.getElementById('shift-label'),
    search: document.getElementById('machine-search'),
    connectionStatus: document.getElementById('conn-status'),
    shiftClock: document.getElementById('shift-clock'),
    chatCount: document.getElementById('chat-count'),
    clientList: document.getElementById('client-list'),
    clientCount: document.getElementById('client-count'),
    messages: document.getElementById('messages'),
    chatHeader: document.getElementById('chat-header'),
    chatEmptyHeading: document.querySelector('.chat-empty-heading'),
    activeName: document.getElementById('active-client-name'),
    replyForm: document.getElementById('reply-form'),
    replyInput: document.getElementById('reply-input'),
    sendBtn: document.getElementById('send-btn'),
    resolveBtn: document.getElementById('resolve-btn'),
    machineGrid: document.getElementById('machine-grid'),
    zoneFilters: document.getElementById('zone-filters'),
    machineSelectionToggle: document.getElementById('machine-selection-toggle'),
    machineBulkToolbar: document.getElementById('machine-bulk-toolbar'),
    machineSelectionCount: document.getElementById('machine-selection-count'),
    machineSelectVisible: document.getElementById('machine-select-visible'),
    machineClearSelection: document.getElementById('machine-clear-selection'),
    machineBulkStatus: document.getElementById('machine-bulk-status'),
    machineBulkApply: document.getElementById('machine-bulk-apply'),
    machineSelectionDone: document.getElementById('machine-selection-done'),
    machineEmpty: document.getElementById('machine-empty'),
    mapResultCount: document.getElementById('map-result-count'),
    machineBookingPreview: document.getElementById('machine-booking-preview'),
    machineBookingPreviewCount: document.getElementById('machine-booking-preview-count'),
    machineBookingViewAll: document.getElementById('machine-booking-view-all'),
    machineOccupancyRate: document.getElementById('machine-occupancy-rate'),
    machineOccupancyTrack: document.querySelector('.machine-occupancy__track'),
    machineOccupancyBar: document.getElementById('machine-occupancy-bar'),
    machineOccupancyCaption: document.getElementById('machine-occupancy-caption'),
    machineQuickAvailable: document.getElementById('machine-quick-available'),
    machineQuickReserved: document.getElementById('machine-quick-reserved'),
    machineQuickMaintenance: document.getElementById('machine-quick-maintenance'),
    filterAllCount: document.getElementById('filter-all-count'),
    totalCount: document.getElementById('total-count'),
    occupiedCount: document.getElementById('occupied-count'),
    availableCount: document.getElementById('available-count'),
    reservedCount: document.getElementById('reserved-count'),
    maintenanceCount: document.getElementById('maintenance-count'),
    selectedCode: document.getElementById('selected-code'),
    selectedStatus: document.getElementById('selected-status'),
    selectedSession: document.getElementById('selected-session'),
    selectedSpecs: document.getElementById('selected-specs'),
    statusSelect: document.getElementById('status-select'),
    statusSave: document.getElementById('status-save'),
    statusFeedback: document.getElementById('status-feedback'),
    bookingPanel: document.getElementById('booking-panel'),
    bookingForm: document.getElementById('booking-form'),
    bookingName: document.getElementById('booking-name'),
    bookingPhone: document.getElementById('booking-phone'),
    bookingRoom: document.getElementById('booking-room'),
    bookingSubmit: document.getElementById('booking-submit'),
    bookingFeedback: document.getElementById('booking-feedback'),
    verifyPanel: document.getElementById('verify-panel'),
    bookingDetails: document.getElementById('selected-booking-details'),
    verifyForm: document.getElementById('verify-form'),
    verifyDigits: document.getElementById('verify-digits'),
    verifyFeedback: document.getElementById('verify-feedback'),
    bookingCancel: document.getElementById('booking-cancel'),
    topupPanel: document.getElementById('topup-panel'),
    navBookingCount: document.getElementById('nav-booking-count'),
    navKitchenCount: document.getElementById('nav-kitchen-count'),
    navFoodHubCount: document.getElementById('nav-foodhub-count'),
    bookingListView: document.getElementById('booking-list-view'),
    bookingZoneFilters: document.getElementById('booking-zone-filters'),
    bookingRequestCount: document.getElementById('booking-request-count'),
    bookingCustomerList: document.getElementById('booking-customer-list'),
    bookingCustomerCount: document.getElementById('booking-customer-count'),
    bookingZoneOverview: document.getElementById('booking-zone-overview'),
    bookingMachineTotal: document.getElementById('booking-machine-total'),
    bookingMachineOccupied: document.getElementById('booking-machine-occupied'),
    bookingMachineReserved: document.getElementById('booking-machine-reserved'),
    bookingMachineAvailable: document.getElementById('booking-machine-available'),
    bookingConnectionStatus: document.getElementById('booking-connection-status'),
    bookingConnectionLabel: document.getElementById('booking-connection-label'),
    bookingQuickBook: document.getElementById('booking-quick-book'),
    bookingDateFilter: document.getElementById('booking-date-filter'),
    bookingDateToday: document.getElementById('booking-date-today'),
    bookingDateAll: document.getElementById('booking-date-all'),
    foodOrderFeedback: document.getElementById('food-order-feedback'),
    activeFoodOrders: document.getElementById('active-food-orders'),
    activeFoodOrderCount: document.getElementById('active-food-order-count'),
    kitchenWorkspace: document.getElementById('kitchen-workspace'),
    kitchenOrderDetails: document.getElementById('kitchen-order-details'),
    kitchenRecentOrders: document.getElementById('kitchen-recent-orders'),
    kitchenRecentCount: document.getElementById('kitchen-recent-count'),
    kitchenPendingCount: document.getElementById('kitchen-pending-count'),
    kitchenPreparingCount: document.getElementById('kitchen-preparing-count'),
    kitchenCompletedCount: document.getElementById('kitchen-completed-count'),
    kitchenAverageTime: document.getElementById('kitchen-average-time'),
    kitchenFilterPending: document.getElementById('kitchen-filter-pending'),
    kitchenFilterPreparing: document.getElementById('kitchen-filter-preparing'),
    kitchenFilterCompleted: document.getElementById('kitchen-filter-completed'),
    kitchenFilterAll: document.getElementById('kitchen-filter-all'),
    foodPaymentRequests: document.getElementById('food-payment-requests'),
    foodPaymentRequestCount: document.getElementById('food-payment-request-count'),
    foodHubOrders: document.getElementById('food-hub-orders'),
    foodHubOrderCount: document.getElementById('food-hub-order-count'),
    foodHubMenu: document.getElementById('food-hub-menu'),
    foodHubMenuRefresh: document.getElementById('food-hub-menu-refresh'),
    foodHubMenuAdd: document.getElementById('food-hub-menu-add'),
    foodHubFeedback: document.getElementById('food-hub-feedback'),
    reportFoodOrders: document.getElementById('report-food-orders'),
    reportFoodShiftTotal: document.getElementById('report-food-shift-total'),
    reportFoodShiftLabel: document.getElementById('report-food-shift-label'),
    reportFoodTotal: document.getElementById('report-food-total'),
    reportFoodQuantity: document.getElementById('report-food-quantity'),
    shiftStateBadge: document.getElementById('shift-state-badge'),
    shiftCurrentStatus: document.getElementById('shift-current-status'),
    shiftReceiveForm: document.getElementById('shift-receive-form'),
    shiftOpeningCash: document.getElementById('shift-opening-cash'),
    shiftHandoverForm: document.getElementById('shift-handover-form'),
    shiftHandoverCash: document.getElementById('shift-handover-cash'),
    shiftHandoverTo: document.getElementById('shift-handover-to'),
    shiftCloseForm: document.getElementById('shift-close-form'),
    shiftCloseCash: document.getElementById('shift-close-cash'),
    shiftFeedback: document.getElementById('shift-feedback'),
    shiftHistoryList: document.getElementById('shift-history-list'),
    foodSalesBreakdown: document.getElementById('food-sales-breakdown'),
    foodSalesOrders: document.getElementById('food-sales-orders'),
    foodReportOrderCount: document.getElementById('food-report-order-count'),
    transactionTable: document.getElementById('transaction-table'),
    reportOccupied: document.getElementById('report-occupied'),
    reportAvailable: document.getElementById('report-available'),
    reportBookings: document.getElementById('report-bookings'),
    reportMaintenance: document.getElementById('report-maintenance'),
    settingsConnection: document.getElementById('settings-connection'),
    settingsStatus: document.getElementById('settings-status'),
    settingsAuth: document.getElementById('settings-auth'),
    soundToggle: document.getElementById('sound-toggle'),
    toastRegion: document.getElementById('toast-region')
  };

  function machineLabel(number) {
    return `Máy ${String(number).padStart(2, '0')}`;
  }

  function machineByNumber(number) {
    return pcStates.find((pc) => pc.number === number);
  }

  function formatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }

  function formatDateTime(timestamp) {
    return new Date(timestamp).toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    });
  }

  function formatBookingArrival(timestamp) {
    return typeof timestamp === 'number' && Number.isFinite(timestamp)
      ? `Dự kiến đến ${formatDateTime(timestamp)}`
      : 'Chưa chọn giờ đến';
  }

  function formatBookingDateKey(timestamp) {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date(timestamp));
    const dateParts = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
  }

  function formatCurrency(amount) {
    return `${Number(amount || 0).toLocaleString('vi-VN')}đ`;
  }

  function createIcon(name, className) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    if (className) svg.setAttribute('class', className);
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#icon-${name}`);
    svg.appendChild(use);
    return svg;
  }

  function setText(element, value) {
    if (element) element.textContent = value;
  }

  function setFeedback(element, message, isError) {
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle('inline-feedback--error', Boolean(isError));
  }

  const soundCache = new Map();
  const soundGainCache = new Map();
  const notificationSounds = {
    newOrder: { path: '/sounds/notisound/01_don_moi.wav', priority: 1 },
    kitchenOrder: { path: '/sounds/notisound/02_don_bep.wav', priority: 2 },
    reconcile: { path: '/sounds/notisound/03_can_doi_soat.wav', priority: 3 },
    paymentSuccess: { path: '/sounds/notisound/04_thanh_toan_thanh_cong.wav', priority: 1 },
    topupSuccess: { path: '/sounds/notisound/05_nap_tien_thanh_cong.wav', priority: 1 },
    support: { path: '/sounds/notisound/06_khach_goi_nhan_vien.wav', priority: 2 },
    cancelled: { path: '/sounds/notisound/07_don_bi_huy.wav', priority: 1 },
    outOfStock: { path: '/sounds/notisound/08_mon_het_hang.wav', priority: 1 }
  };
  let soundQueue = [];
  let activeNotificationSound = null;
  let reconciliationAlarmTimer = null;
  let reconciliationPaymentIds = new Set();
  let soundContext = null;
  let soundCompressor = null;
  const soundEffectBoost = 1.2;
  function getSoundAudio(path) {
    let audio = soundCache.get(path);
    if (!audio) {
      audio = new Audio(path);
      soundCache.set(path, audio);
    }
    return audio;
  }

  function prepareSoundAudio(audio, path, volume) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      try {
        if (!soundContext) soundContext = new AudioCtx();
        if (!soundCompressor) {
          soundCompressor = soundContext.createDynamicsCompressor();
          soundCompressor.threshold.value = -3;
          soundCompressor.knee.value = 6;
          soundCompressor.ratio.value = 12;
          soundCompressor.attack.value = 0.003;
          soundCompressor.release.value = 0.15;
          soundCompressor.connect(soundContext.destination);
        }
        let gain = soundGainCache.get(path);
        if (!gain) {
          const source = soundContext.createMediaElementSource(audio);
          gain = soundContext.createGain();
          source.connect(gain);
          gain.connect(soundCompressor);
          soundGainCache.set(path, gain);
        }
        gain.gain.value = Math.min(soundEffectBoost, volume * soundEffectBoost);
        audio.volume = 1;
        if (soundContext.state === 'suspended') {
          soundContext.resume().catch((error) => {
            console.warn('Không thể tăng âm lượng hiệu ứng:', error);
          });
        }
      } catch (error) {
        console.warn('Không thể khuếch đại hiệu ứng âm thanh:', error);
        audio.volume = Math.min(1, volume * soundEffectBoost);
      }
    } else {
      audio.volume = Math.min(1, volume * soundEffectBoost);
    }
  }

  function playSoundFile(path, volume = 0.75) {
    try {
      const audio = getSoundAudio(path);
      prepareSoundAudio(audio, path, volume);
      audio.currentTime = 0;
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Ignore audio playback errors
    }
  }

  function playNextNotificationSound() {
    if (!soundEnabled || activeNotificationSound || soundQueue.length === 0) return;
    const next = soundQueue.shift();
    try {
      const audio = getSoundAudio(next.path);
      prepareSoundAudio(audio, next.path, 1);
      activeNotificationSound = { ...next, audio };
      audio.onended = () => {
        if (activeNotificationSound?.audio !== audio) return;
        activeNotificationSound = null;
        playNextNotificationSound();
      };
      const playback = audio.play();
      if (playback && typeof playback.catch === 'function') {
        playback.catch((error) => {
          if (activeNotificationSound?.audio === audio) activeNotificationSound = null;
          console.warn('Không thể phát âm báo POS:', error);
          playNextNotificationSound();
        });
      }
    } catch (error) {
      activeNotificationSound = null;
      console.warn('Không thể phát âm báo POS:', error);
      playNextNotificationSound();
    }
  }

  function playNotificationSound(name) {
    const sound = notificationSounds[name];
    if (!sound || !soundEnabled) return;
    if (activeNotificationSound?.name === name || soundQueue.some((item) => item.name === name)) return;
    const notification = { ...sound, name };
    if (activeNotificationSound) {
      if (activeNotificationSound.priority < notification.priority) {
        activeNotificationSound.audio.pause();
        activeNotificationSound.audio.currentTime = 0;
        activeNotificationSound = null;
      } else {
        if (!soundQueue.some((item) => item.name === name)) soundQueue.push(notification);
        soundQueue.sort((a, b) => b.priority - a.priority);
        return;
      }
    }
    soundQueue.push(notification);
    soundQueue.sort((a, b) => b.priority - a.priority);
    playNextNotificationSound();
  }

  function syncReconciliationAlarm(paymentRequests) {
    const nextIds = new Set((Array.isArray(paymentRequests) ? paymentRequests : [])
      .filter((payment) => Number.isFinite(payment.customerNotifiedAt))
      .map((payment) => payment.id));
    const hasNewRequest = Array.from(nextIds).some((id) => !reconciliationPaymentIds.has(id));
    reconciliationPaymentIds = nextIds;
    if (nextIds.size === 0) {
      if (reconciliationAlarmTimer !== null) window.clearTimeout(reconciliationAlarmTimer);
      reconciliationAlarmTimer = null;
      soundQueue = soundQueue.filter((item) => item.name !== 'reconcile');
      if (activeNotificationSound?.name === 'reconcile') {
        activeNotificationSound.audio.pause();
        activeNotificationSound.audio.currentTime = 0;
        activeNotificationSound = null;
        playNextNotificationSound();
      }
      return;
    }
    if (hasNewRequest) playNotificationSound('reconcile');
    if (reconciliationAlarmTimer === null) {
      const repeat = () => {
        reconciliationAlarmTimer = null;
        if (reconciliationPaymentIds.size === 0) return;
        playNotificationSound('reconcile');
        reconciliationAlarmTimer = window.setTimeout(repeat, 6000);
      };
      reconciliationAlarmTimer = window.setTimeout(repeat, hasNewRequest ? 6000 : 0);
    }
  }

  document.addEventListener('click', (event) => {
    const target = event.target.closest('button, a, select, [role="tab"], [role="button"], .nav-item, .seat-card, .pos-product, .reconcile-tab');
    if (target) playSoundFile('/sounds/select.wav', 0.7);
  }, { passive: true });

  function getCurrentShiftLabel() {
    const h = new Date().getHours();
    if (h >= 6 && h < 14) return 'Ca sáng (06:00 - 14:00)';
    if (h >= 14 && h < 22) return 'Ca chiều (14:00 - 22:00)';
    return 'Ca đêm (22:00 - 06:00)';
  }

  function showCyberpunkWelcomeIntro(staffName) {
    if (document.getElementById('cyber-welcome-overlay')) return;
    playSoundFile('/sounds/loginsound.wav', 1);

    const overlay = document.createElement('div');
    overlay.id = 'cyber-welcome-overlay';
    overlay.className = 'cyber-welcome-overlay';

    const formatClock = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      return `${hh}h ${mm}m ${ss}s`;
    };

    const nameLabel = (staffName || 'Thu ngân').toUpperCase();
    overlay.innerHTML = `
      <div class="cyber-welcome-card">
        <div class="cyber-welcome-scanline"></div>
        <span class="cyber-welcome-kicker">HẺM GAMING · CONTROL CENTER</span>
        <h2 class="cyber-welcome-title">Chào mừng trở lại ${nameLabel}</h2>
        <div class="cyber-welcome-meta">
          <div>Ca hiện tại bây giờ là: <strong>${getCurrentShiftLabel()}</strong></div>
          <div>Hiện tại là: <strong id="cyber-welcome-clock">${formatClock()}</strong></div>
        </div>
        <p class="cyber-welcome-wish">⚡ Chúc bạn trực ca vui vẻ! ⚡</p>
        <p class="cyber-welcome-hint">Bấm bất kỳ đâu để vào ca ngay</p>
      </div>
    `;
    document.body.appendChild(overlay);

    const clockEl = document.getElementById('cyber-welcome-clock');
    const tick = window.setInterval(() => {
      if (clockEl) clockEl.textContent = formatClock();
    }, 1000);

    const close = () => {
      window.clearInterval(tick);
      overlay.classList.add('is-closing');
      window.setTimeout(() => overlay.remove(), 450);
    };

    overlay.addEventListener('click', close, { once: true });
    window.setTimeout(close, 5000);
  }

  try {
    if (sessionStorage.getItem('hem_just_logged_in') === '1') {
      const loginUser = sessionStorage.getItem('hem_login_user') || 'Thu ngân';
      sessionStorage.removeItem('hem_just_logged_in');
      window.setTimeout(() => showCyberpunkWelcomeIntro(loginUser), 180);
    }
  } catch {
    // Ignore storage errors
  }

  function playToastSound(isError) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isError ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(isError ? 320 : 880, ctx.currentTime);
      if (!isError) {
        osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.08);
      }
      gain.gain.setValueAtTime(0.096, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.22);
    } catch {
      // Ignore audio errors if blocked by autoplay policy
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
    document.addEventListener('click', () => {
      Notification.requestPermission().catch(() => {});
    }, { once: true });
  }

  function notifyWindows(title, body, tag = 'hem-admin-notify') {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    try {
      new Notification(title, {
        body,
        icon: '/hemicon.ico',
        badge: '/hemicon.ico',
        tag
      });
    } catch {
      // Ignore notification errors
    }
  }

  function showToast(title, message, isError) {
    playToastSound(isError);
    notifyWindows(`HẺM GAMING · ${title}`, message || '', isError ? 'hem-admin-error' : 'hem-admin-info');
    const toast = document.createElement('div');
    toast.className = `toast${isError ? ' toast--error' : ''}`;
    const icon = document.createElement('span');
    icon.className = 'toast__icon-wrap';
    icon.appendChild(createIcon(isError ? 'alert' : 'check'));
    toast.appendChild(icon);
    const copy = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = title;
    const detail = document.createElement('span');
    detail.textContent = message;
    copy.append(heading, detail);
    toast.appendChild(copy);
    elements.toastRegion.appendChild(toast);
    window.setTimeout(() => {
      toast.classList.add('toast--out');
      window.setTimeout(() => toast.remove(), 260);
    }, 4200);
  }

  document.addEventListener('hem:admin-toast', (event) => {
    const detail = event.detail;
    if (!detail || typeof detail.title !== 'string' || typeof detail.message !== 'string') return;
    showToast(detail.title, detail.message, detail.isError === true);
  });

  function updateClock() {
    const now = new Date();
    const hour = Number(vietnameseHourFormatter.format(now));
    const shift = hour >= 8 && hour < 16
      ? 'Ca sáng · 08:00–16:00'
      : (hour >= 16 ? 'Ca chiều · 16:00–00:00' : 'Ca khuya · 00:00–08:00');
    setText(elements.shiftClock, vietnameseTimeFormatter.format(now));
    setText(elements.shiftLabel, shift);
    setText(elements.sidebarShift, shift);
  }

  async function loadAdminIdentity() {
    try {
      const response = await fetch('/admin/session', { cache: 'no-store' });
      if (response.status === 401) {
        window.location.replace('/admin');
        return;
      }
      if (!response.ok) throw new Error('Không tải được thông tin nhân viên.');
      const { displayName } = await response.json();
      if (typeof displayName !== 'string' || !displayName) {
        throw new Error('Thông tin nhân viên từ máy chủ không hợp lệ.');
      }
      setText(elements.staffName, `NV: ${displayName}`);
      setText(elements.staffAvatar, displayName.charAt(0).toUpperCase());
      setText(elements.staffAvatarTop, displayName.charAt(0).toUpperCase());
      elements.staffAvatarTop.setAttribute('aria-label', `NV: ${displayName}`);
    } catch (error) {
      showToast('Không tải được hồ sơ', error instanceof Error ? error.message : 'Máy chủ chưa phản hồi.', true);
    }
  }

  function getBookingForMachine(number) {
    return pendingPcBookings.find((booking) => booking.number === number);
  }

  function getNoticeForMachine(number) {
    return Array.from(bookingNotices.values()).find((notice) => notice.number === number);
  }

  function getSortedBookingNotices() {
    return Array.from(bookingNotices.values()).sort((left, right) => {
      const leftTime = typeof left.createdAt === 'number' ? left.createdAt : Date.parse(left.createdAt) || 0;
      const rightTime = typeof right.createdAt === 'number' ? right.createdAt : Date.parse(right.createdAt) || 0;
      return rightTime - leftTime;
    });
  }

  function getSortedBookingNotices() {
    return Array.from(bookingNotices.values()).sort((left, right) => {
      const leftTime = typeof left.createdAt === 'number' ? left.createdAt : Date.parse(left.createdAt) || 0;
      const rightTime = typeof right.createdAt === 'number' ? right.createdAt : Date.parse(right.createdAt) || 0;
      return rightTime - leftTime;
    });
  }

  function renderZoneFilters() {
    const zones = [...new Set(pcStates.map((pc) => pc.zone).filter((zone) => typeof zone === 'string' && zone))];
    if (activeZone !== 'all' && !zones.includes(activeZone)) activeZone = 'all';
    const filters = [];
    const allButton = document.createElement('button');
    allButton.type = 'button';
    allButton.className = `zone-filter${activeZone === 'all' ? ' is-active' : ''}`;
    allButton.dataset.zone = 'all';
    allButton.setAttribute('aria-pressed', String(activeZone === 'all'));
    allButton.append(document.createTextNode('Tất cả '));
    const allCount = document.createElement('span');
    allCount.id = 'filter-all-count';
    allCount.textContent = String(pcStates.length);
    allButton.appendChild(allCount);
    filters.push(allButton);

    zones.forEach((zone) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `zone-filter${activeZone === zone ? ' is-active' : ''}`;
      button.dataset.zone = zone;
      button.setAttribute('aria-pressed', String(activeZone === zone));
      button.append(document.createTextNode(`${zone} `));
      const count = document.createElement('span');
      count.textContent = String(pcStates.filter((pc) => pc.zone === zone).length);
      button.appendChild(count);
      filters.push(button);
    });
    elements.zoneFilters.replaceChildren(...filters);
  }

  function renderMachineCard(pc) {
    const booking = getBookingForMachine(pc.number);
    const notice = getNoticeForMachine(pc.number);
    const memberName = pcAdminAuthenticated && pc.bookingId ? (booking?.name || pc.memberName) : '';
    const card = document.createElement('button');
    card.type = 'button';
    const isBulkSelected = selectedMachineNumbers.has(pc.number);
    card.className = `machine-card${pc.number === selectedPcNumber && !machineSelectionMode ? ' is-selected' : ''}${isBulkSelected ? ' is-bulk-selected' : ''}`;
    card.dataset.status = pc.status;
    card.setAttribute('aria-pressed', String(machineSelectionMode ? isBulkSelected : pc.number === selectedPcNumber));
    card.setAttribute('aria-label', machineSelectionMode
      ? `${isBulkSelected ? 'Bỏ chọn' : 'Chọn'} ${machineLabel(pc.number)}, ${statusLabels[pc.status] || 'Không rõ trạng thái'}`
      : `${machineLabel(pc.number)}, ${statusLabels[pc.status] || 'Không rõ trạng thái'}`);
    card.addEventListener('click', () => {
      if (machineSelectionMode) {
        if (selectedMachineNumbers.has(pc.number)) selectedMachineNumbers.delete(pc.number);
        else selectedMachineNumbers.add(pc.number);
        renderMachineGrid();
      } else {
        selectMachine(pc.number);
      }
    });

    const top = document.createElement('span');
    top.className = 'machine-card__top';
    const code = document.createElement('strong');
    code.className = 'machine-code';
    code.textContent = machineLabel(pc.number);
    const zoneName = document.createElement('span');
    zoneName.className = 'machine-zone';
    zoneName.textContent = pc.zone || 'Chưa rõ khu';
    top.append(code, zoneName);

    const status = document.createElement('span');
    status.className = 'machine-status';
    status.textContent = statusLabels[pc.status] || 'Không xác định';

    const member = document.createElement('span');
    member.className = 'machine-member';
    if (memberName) member.textContent = memberName;
    else if (notice) member.textContent = 'Khách chờ xác minh';
    else if (pc.status === 'available') member.textContent = 'Sẵn sàng nhận khách';
    else member.textContent = pcAdminAuthenticated ? 'Chưa nhập thông tin khách' : 'Đang tải thông tin khách';

    const meta = document.createElement('span');
    meta.className = 'machine-meta';
    const updated = document.createElement('span');
    updated.textContent = booking
      ? `Đặt lúc ${formatTime(booking.createdAt)}`
      : (notice ? `Yêu cầu lúc ${formatTime(notice.createdAt)}` : (pc.updatedAt ? `Cập nhật ${formatTime(pc.updatedAt)}` : 'Chưa cập nhật'));
    const phone = document.createElement('strong');
    phone.textContent = pcAdminAuthenticated && pc.bookingId && pc.memberPhoneLastFour
      ? `•••• ${pc.memberPhoneLastFour}`
      : (booking ? booking.phoneMasked : '');
    meta.append(updated, phone);
    card.append(top, status, member, meta);
    return card;
  }

  function matchesMachine(pc) {
    if (activeZone !== 'all' && pc.zone !== activeZone) return false;
    if (!searchQuery) return true;
    const booking = pcAdminAuthenticated ? getBookingForMachine(pc.number) : null;
    const haystack = [
      machineLabel(pc.number),
      pc.zone,
      pcAdminAuthenticated && pc.bookingId ? pc.memberName : '',
      booking?.name
    ].filter(Boolean).join(' ').toLocaleLowerCase('vi');
    return haystack.includes(searchQuery);
  }

  function updateOverview() {
    const counts = { available: 0, occupied: 0, reserved: 0, maintenance: 0, offline: 0 };
    pcStates.forEach((pc) => {
      if (Object.hasOwn(counts, pc.status)) counts[pc.status] += 1;
    });
    setText(elements.totalCount, String(pcStates.length));
    setText(elements.occupiedCount, String(counts.occupied));
    setText(elements.availableCount, String(counts.available));
    setText(elements.reservedCount, String(counts.reserved));
    setText(elements.maintenanceCount, String(counts.maintenance));
    setText(elements.filterAllCount, String(pcStates.length));
    setText(elements.reportOccupied, String(counts.occupied));
    setText(elements.reportAvailable, String(counts.available));
    setText(elements.reportBookings, String(bookingNotices.size));
    setText(elements.reportMaintenance, String(counts.maintenance));
    setText(elements.bookingMachineTotal, String(pcStates.length));
    setText(elements.bookingMachineOccupied, String(counts.occupied));
    setText(elements.bookingMachineReserved, String(counts.reserved));
    setText(elements.bookingMachineAvailable, String(counts.available));
    const occupancy = pcStates.length ? Math.round((counts.occupied / pcStates.length) * 100) : 0;
    setText(elements.machineOccupancyRate, `${occupancy}%`);
    setText(elements.machineOccupancyCaption, `${counts.occupied} / ${pcStates.length} máy đang hoạt động`);
    setText(elements.machineQuickAvailable, String(counts.available));
    setText(elements.machineQuickReserved, String(counts.reserved));
    setText(elements.machineQuickMaintenance, String(counts.maintenance));
    elements.machineOccupancyBar.style.width = `${occupancy}%`;
    elements.machineOccupancyTrack.setAttribute('aria-valuenow', String(occupancy));
  }

  function renderMachineGrid() {
    renderZoneFilters();
    const machines = pcStates.filter(matchesMachine);
    const zoneGroups = new Map();
    machines.forEach((pc) => {
      const zone = pc.zone || 'Chưa rõ khu vực';
      if (!zoneGroups.has(zone)) zoneGroups.set(zone, []);
      zoneGroups.get(zone).push(pc);
    });
    const groups = Array.from(zoneGroups, ([zone, zoneMachines]) => {
      const section = document.createElement('section');
      section.className = 'machine-zone-group';
      section.setAttribute('aria-label', `${zone}, ${zoneMachines.length} máy`);
      const heading = document.createElement('div');
      heading.className = 'machine-zone-group__heading';
      const title = document.createElement('h3');
      title.textContent = zone;
      const count = document.createElement('span');
      count.textContent = String(zoneMachines.length);
      heading.append(title, count);
      const grid = document.createElement('div');
      grid.className = 'machine-zone-group__grid';
      grid.setAttribute('role', 'group');
      grid.setAttribute('aria-label', `Máy thuộc ${zone}`);
      grid.append(...zoneMachines.map(renderMachineCard));
      section.append(heading, grid);
      return section;
    });
    elements.machineGrid.replaceChildren(...groups);
    updateBulkControls(machines);
    elements.machineEmpty.hidden = machines.length > 0;
    if (pcStates.length === 0) {
      setText(elements.mapResultCount, 'Đang chờ dữ liệu từ máy chủ...');
      elements.machineEmpty.querySelector('strong').textContent = 'Đang tải sơ đồ máy';
      elements.machineEmpty.querySelector('span').textContent = 'Trạng thái sẽ xuất hiện khi kết nối máy chủ.';
    } else {
      setText(elements.mapResultCount, `Hiển thị ${machines.length} / ${pcStates.length} máy`);
      elements.machineEmpty.querySelector('strong').textContent = 'Không tìm thấy máy phù hợp';
      elements.machineEmpty.querySelector('span').textContent = 'Thử số máy, tên khách hoặc khu vực khác.';
    }
    updateOverview();
  }

  function updateBulkControls(visibleMachines = pcStates.filter(matchesMachine)) {
    elements.machineSelectionToggle.setAttribute('aria-pressed', String(machineSelectionMode));
    elements.machineSelectionToggle.textContent = machineSelectionMode ? 'Đang chọn máy' : 'Chọn nhiều máy';
    elements.machineSelectionToggle.disabled = isApplyingBulkStatus;
    elements.machineBulkToolbar.hidden = !machineSelectionMode;
    elements.machineSelectionCount.textContent = `${selectedMachineNumbers.size} máy đã chọn`;
    elements.machineSelectVisible.disabled = !machineSelectionMode || visibleMachines.length === 0 || isApplyingBulkStatus;
    elements.machineClearSelection.disabled = selectedMachineNumbers.size === 0 || isApplyingBulkStatus;
    elements.machineBulkStatus.disabled = isApplyingBulkStatus;
    elements.machineBulkApply.disabled = !pcAdminAuthenticated || !socket?.connected ||
      selectedMachineNumbers.size === 0 || isApplyingBulkStatus;
    elements.machineSelectionDone.disabled = isApplyingBulkStatus;
  }

  function updateConnectionStatus(state, message) {
    elements.connectionStatus.textContent = message;
    elements.connectionStatus.dataset.state = state;
    setText(elements.bookingConnectionLabel, message);
    elements.bookingConnectionStatus.dataset.state = state;
    const mapConnectionStatus = elements.connectionStatus.closest('.live-status');
    if (mapConnectionStatus) mapConnectionStatus.dataset.state = state;
    elements.settingsStatus.textContent = message;
    elements.settingsStatus.dataset.state = state;
    elements.settingsConnection.textContent = state === 'connected'
      ? 'Đã kết nối Socket.IO, máy đang đồng bộ trực tiếp.'
      : (state === 'connecting' ? 'Đang kết nối máy chủ realtime.' : 'Không kết nối được máy chủ realtime.');
  }

  function renderSelectedMachine() {
    const selected = machineByNumber(selectedPcNumber);
    const isConnected = Boolean(socket?.connected);
    if (!selected) {
      setText(elements.selectedCode, 'Chưa chọn máy');
      setText(elements.selectedStatus, 'Đang tải');
      elements.selectedStatus.removeAttribute('data-status');
      elements.selectedSession.className = 'selected-session selected-session--empty';
      elements.selectedSession.textContent = pcStates.length ? 'Chọn một máy trên sơ đồ để xem chi tiết.' : 'Đang tải trạng thái máy...';
      setText(elements.selectedSpecs, '—');
      elements.statusSelect.disabled = true;
      elements.statusSave.disabled = true;
      elements.bookingPanel.hidden = true;
      elements.verifyPanel.hidden = true;
      elements.topupPanel.hidden = true;
      return;
    }

    const booking = getBookingForMachine(selected.number);
    const notice = getNoticeForMachine(selected.number);
    const memberName = pcAdminAuthenticated && selected.bookingId ? (booking?.name || selected.memberName) : '';
    setText(elements.selectedCode, machineLabel(selected.number));
    setText(elements.selectedStatus, statusLabels[selected.status] || 'Không xác định');
    elements.selectedStatus.dataset.status = selected.status;
    setText(elements.selectedSpecs, selected.zone || 'Chưa rõ khu vực');

    elements.selectedSession.className = 'selected-session';
    elements.selectedSession.replaceChildren();
    if (booking) {
      const name = document.createElement('strong');
      name.className = 'selected-session__name';
      name.textContent = booking.name;
      const line = document.createElement('div');
      line.className = 'selected-session__details';
      const room = document.createElement('span');
      room.textContent = `${roomLabels[booking.room] || booking.room} · ${formatTime(booking.createdAt)}`;
      const arrival = document.createElement('span');
      arrival.textContent = formatBookingArrival(booking.arrivalAt);
      const phone = document.createElement('strong');
      phone.textContent = booking.phoneMasked;
      line.append(room, arrival, phone);
      elements.selectedSession.append(name, line);
    } else if (memberName) {
      const name = document.createElement('strong');
      name.className = 'selected-session__name';
      name.textContent = memberName;
      const line = document.createElement('div');
      line.className = 'selected-session__details';
      const updated = document.createElement('span');
      updated.textContent = selected.updatedAt ? `Cập nhật ${formatTime(selected.updatedAt)}` : statusLabels[selected.status];
      const phone = document.createElement('strong');
      phone.textContent = selected.bookingId && selected.memberPhoneLastFour ? `•••• ${selected.memberPhoneLastFour}` : '';
      line.append(updated, phone);
      elements.selectedSession.append(name, line);
    } else if (selected.status === 'occupied' && Number.isSafeInteger(selected.fnetUserId)) {
      const name = document.createElement('strong');
      name.className = 'selected-session__name';
      name.textContent = `Hội viên FNet #${selected.fnetUserId}`;
      const line = document.createElement('div');
      line.className = 'selected-session__details';
      const entered = document.createElement('span');
      entered.textContent = [selected.fnetEnterDate, selected.fnetEnterTime].filter(Boolean).join(' ');
      const duration = document.createElement('strong');
      duration.textContent = selected.fnetTimeUsed == null ? '' : `Đã chơi ${selected.fnetTimeUsed}`;
      line.append(entered, duration);
      elements.selectedSession.append(name, line);
    } else if (notice) {
      elements.selectedSession.className = 'selected-session selected-session--empty';
      elements.selectedSession.textContent = 'Đang tải thông tin đặt chỗ để xác minh.';
    } else {
      elements.selectedSession.className = 'selected-session selected-session--empty';
      elements.selectedSession.textContent = selected.status === 'available'
        ? 'Máy đang trống và sẵn sàng nhận khách.'
        : (pcAdminAuthenticated ? 'Chưa có thông tin khách cho máy này.' : 'Đang tải thông tin khách...');
    }

    elements.statusSelect.value = selected.status;
    elements.statusSelect.disabled = !pcAdminAuthenticated || !isConnected || Boolean(booking) || machineSelectionMode;
    elements.statusSave.disabled = elements.statusSelect.disabled || elements.statusSelect.value === selected.status;
    elements.bookingPanel.hidden = selected.status !== 'available' || Boolean(booking || notice);
    elements.bookingSubmit.disabled = !pcAdminAuthenticated || !isConnected;
    elements.verifyPanel.hidden = selected.status !== 'reserved' || (!booking && !notice);
    elements.topupPanel.hidden = selected.status !== 'occupied';
    renderVerifyPanel(booking, notice, isConnected);
    if (pendingStatusChange?.number !== selected.number) setFeedback(elements.statusFeedback, '', false);
  }

  function renderVerifyPanel(booking, notice, isConnected) {
    activeBookingId = booking?.id || null;
    elements.bookingDetails.replaceChildren();
    elements.verifyForm.hidden = !booking;
    elements.bookingCancel.hidden = !booking;
    elements.verifyDigits.disabled = !booking || !pcAdminAuthenticated || !isConnected;
    const verifyDigitsLabel = elements.verifyForm.querySelector('#verify-digits-label');
    const verifyDigitsPair = elements.verifyDigits.closest('.form-pair');
    const phoneProvided = booking?.phoneProvided !== false;
    elements.verifyDigits.hidden = !booking || !phoneProvided;
    verifyDigitsLabel.hidden = !booking || !phoneProvided;
    verifyDigitsPair.hidden = !booking;
    verifyDigitsPair.classList.toggle('form-pair--manual-confirmation', Boolean(booking && !phoneProvided));
    elements.verifyDigits.required = Boolean(booking && phoneProvided);
    elements.verifyForm.querySelector('button[type="submit"]').textContent = phoneProvided ? 'Xác minh' : 'Xác nhận khách';
    elements.verifyForm.querySelector('button[type="submit"]').disabled = !booking || !pcAdminAuthenticated || !isConnected;
    elements.bookingCancel.disabled = !booking || !pcAdminAuthenticated || !isConnected;

    const summary = document.createElement('div');
    summary.className = 'verify-booking-summary';
    if (booking) {
      const name = document.createElement('strong');
      name.textContent = booking.name;
      const detail = document.createElement('span');
      detail.textContent = `${roomLabels[booking.room] || booking.room} · ${formatBookingArrival(booking.arrivalAt)} · ${booking.phoneMasked} · nhận ${formatTime(booking.createdAt)}`;
      summary.append(name, detail);
      if (!booking.phoneProvided) {
        const manualConfirmationNote = document.createElement('span');
        manualConfirmationNote.textContent = 'Khách không để lại số điện thoại. Vui lòng xác nhận trực tiếp với khách và đối chiếu giờ đến trước khi bấm “Xác nhận khách”.';
        summary.appendChild(manualConfirmationNote);
      }
    } else if (notice) {
      const title = document.createElement('strong');
      title.textContent = `Yêu cầu ${machineLabel(notice.number)}`;
      const detail = document.createElement('span');
      detail.textContent = `${roomLabels[notice.room] || notice.room} · ${formatBookingArrival(notice.arrivalAt)} · gửi lúc ${formatTime(notice.createdAt)}. Đang đồng bộ thông tin đặt chỗ.`;
      summary.append(title, detail);
    }
    elements.bookingDetails.appendChild(summary);
    if (!booking) setFeedback(elements.verifyFeedback, 'Đang tải yêu cầu xác minh...', false);
    else setFeedback(elements.verifyFeedback, '', false);
  }

  function selectMachine(number) {
    selectedPcNumber = number;
    setFeedback(elements.bookingFeedback, '', false);
    setFeedback(elements.verifyFeedback, '', false);
    renderMachineGrid();
    renderSelectedMachine();
  }

  function clearPcAdminDetails() {
    pendingPcBookings = [];
    pcStates = pcStates.map(({ memberName, memberPhoneLastFour, bookingId, ...pc }) => pc);
    bookingNotices.forEach((notice, id) => {
      bookingNotices.set(id, {
        id,
        number: notice.number,
        room: notice.room,
        arrivalAt: notice.arrivalAt,
        createdAt: notice.createdAt
      });
    });
    renderMachineGrid();
    renderSelectedMachine();
    renderBookingListView();
  }

  function updateBookingNavigation() {
    const count = bookingNotices.size;
    elements.navBookingCount.hidden = count === 0;
    elements.navBookingCount.textContent = String(count);
    elements.navBookingCount.setAttribute('aria-label', `${count} yêu cầu chờ xử lý`);
    updateOverview();
  }

  function renderBookingListView() {
    if (!elements.bookingListView) return;
    elements.bookingListView.replaceChildren();
    const notices = getSortedBookingNotices();
    const zones = [...new Set(pcStates.map((pc) => pc.zone).filter(Boolean))];
    if (activeBookingZone !== 'all' && !zones.includes(activeBookingZone)) activeBookingZone = 'all';
    const dateNotices = notices.filter((notice) =>
      !elements.bookingDateFilter.value ||
      formatBookingDateKey(notice.createdAt) === elements.bookingDateFilter.value);
    const zoneCounts = new Map(zones.map((zone) => [zone, 0]));
    dateNotices.forEach((notice) => {
      const zone = machineByNumber(notice.number)?.zone;
      if (zoneCounts.has(zone)) zoneCounts.set(zone, zoneCounts.get(zone) + 1);
    });
    const zoneFilters = [];
    const allFilter = document.createElement('button');
    allFilter.type = 'button';
    allFilter.className = `booking-zone-filter${activeBookingZone === 'all' ? ' is-active' : ''}`;
    allFilter.dataset.bookingZone = 'all';
    allFilter.setAttribute('aria-pressed', String(activeBookingZone === 'all'));
    allFilter.append(document.createTextNode('Tất cả '));
    const allCount = document.createElement('span');
    allCount.textContent = String(dateNotices.length);
    allFilter.appendChild(allCount);
    zoneFilters.push(allFilter);
    zones.forEach((zone) => {
      const filter = document.createElement('button');
      filter.type = 'button';
      filter.className = `booking-zone-filter${activeBookingZone === zone ? ' is-active' : ''}`;
      filter.dataset.bookingZone = zone;
      filter.setAttribute('aria-pressed', String(activeBookingZone === zone));
      filter.append(document.createTextNode(`${zone} `));
      const count = document.createElement('span');
      count.textContent = String(zoneCounts.get(zone) || 0);
      filter.appendChild(count);
      zoneFilters.push(filter);
    });
    elements.bookingZoneFilters.replaceChildren(...zoneFilters);
    const visibleNotices = dateNotices.filter((notice) =>
      activeBookingZone === 'all' || machineByNumber(notice.number)?.zone === activeBookingZone);
    setText(elements.bookingRequestCount, `${visibleNotices.length} yêu cầu`);

    if (visibleNotices.length > 0) {
      const tableWrap = document.createElement('div');
      tableWrap.className = 'booking-table-scroll';
      const table = document.createElement('table');
      table.className = 'booking-requests-table';
      const head = document.createElement('thead');
      const headerRow = document.createElement('tr');
      ['#', 'Khách hàng', 'Máy / Khu vực', 'Phòng phục vụ', 'Dự kiến đến', 'Giờ nhận', 'Trạng thái', 'Thao tác'].forEach((label) => {
        const cell = document.createElement('th');
        cell.scope = 'col';
        cell.textContent = label;
        headerRow.appendChild(cell);
      });
      head.appendChild(headerRow);
      const body = document.createElement('tbody');
      visibleNotices.forEach((notice, index) => {
        const details = pendingPcBookings.find((booking) => booking.id === notice.id);
        const pc = machineByNumber(notice.number);
        const row = document.createElement('tr');
        const indexCell = document.createElement('td');
        indexCell.className = 'booking-row-index';
        indexCell.textContent = String(index + 1);

        const customerCell = document.createElement('td');
        customerCell.className = 'booking-customer-cell';
        const customerName = document.createElement('strong');
        customerName.textContent = details?.name || 'Đang đồng bộ thông tin';
        const customerPhone = document.createElement('small');
        customerPhone.textContent = details?.phoneMasked || 'Chưa nhận số điện thoại';
        customerCell.append(customerName, customerPhone);

        const machineCell = document.createElement('td');
        machineCell.className = 'booking-machine-cell';
        const machineCode = document.createElement('strong');
        machineCode.textContent = machineLabel(notice.number);
        const machineZone = document.createElement('small');
        machineZone.textContent = pc?.zone || 'Chưa rõ khu vực';
        machineCell.append(machineCode, machineZone);

        const roomCell = document.createElement('td');
        const room = details?.room || notice.room;
        roomCell.textContent = room ? roomLabels[room] || room : '—';

        const arrivalCell = document.createElement('td');
        arrivalCell.className = 'booking-arrival-cell';
        arrivalCell.textContent = formatBookingArrival(details?.arrivalAt ?? notice.arrivalAt);

        const timeCell = document.createElement('td');
        timeCell.className = 'booking-time-cell';
        timeCell.textContent = formatDateTime(notice.createdAt);

        const statusCell = document.createElement('td');
        const status = document.createElement('span');
        status.className = `booking-state-pill${details ? ' is-pending' : ' is-syncing'}`;
        status.textContent = details ? 'Chờ xác minh' : 'Đang đồng bộ';
        statusCell.appendChild(status);

        const actionCell = document.createElement('td');
        const open = document.createElement('button');
        open.type = 'button';
        open.className = 'booking-row-open';
        open.textContent = 'Xem máy';
        open.setAttribute('aria-label', `Mở ${machineLabel(notice.number)} trên sơ đồ`);
        open.addEventListener('click', () => {
          setView('map');
          selectMachine(notice.number);
        });
        actionCell.appendChild(open);
        row.append(indexCell, customerCell, machineCell, roomCell, arrivalCell, timeCell, statusCell, actionCell);
        body.appendChild(row);
      });
      table.append(head, body);
      tableWrap.appendChild(table);
      elements.bookingListView.appendChild(tableWrap);
    } else {
      const empty = document.createElement('div');
      empty.className = 'booking-list-empty';
      const title = document.createElement('strong');
      title.textContent = dateNotices.length
        ? 'Không có yêu cầu trong khu vực này'
        : 'Chưa có yêu cầu đặt máy';
      const description = document.createElement('span');
      description.textContent = dateNotices.length
        ? 'Chọn khu khác để xem yêu cầu đang chờ.'
        : (elements.bookingDateFilter.value
          ? 'Không có yêu cầu nào được nhận trong ngày này.'
          : 'Yêu cầu trực tuyến mới sẽ xuất hiện tại đây.');
      empty.append(title, description);
      elements.bookingListView.appendChild(empty);
    }

    renderBookingZoneOverview();
    renderBookingCustomerList(visibleNotices);
    renderMachineBookingPreview();
    updateBookingNavigation();
  }

  function renderBookingZoneOverview() {
    elements.bookingZoneOverview.replaceChildren();
    const zoneGroups = new Map();
    pcStates.forEach((pc) => {
      const zone = pc.zone || 'Chưa rõ khu vực';
      if (!zoneGroups.has(zone)) zoneGroups.set(zone, []);
      zoneGroups.get(zone).push(pc);
    });
    if (zoneGroups.size === 0) {
      const empty = document.createElement('p');
      empty.className = 'booking-zone-empty';
      empty.textContent = 'Đang chờ dữ liệu máy từ máy chủ.';
      elements.bookingZoneOverview.appendChild(empty);
      return;
    }

    zoneGroups.forEach((machines, zone) => {
      const counts = { occupied: 0, reserved: 0, available: 0, maintenance: 0, offline: 0 };
      machines.forEach((pc) => {
        if (Object.hasOwn(counts, pc.status)) counts[pc.status] += 1;
      });
      const row = document.createElement('div');
      row.className = 'booking-zone-row';
      const heading = document.createElement('div');
      heading.className = 'booking-zone-row__heading';
      const name = document.createElement('strong');
      name.textContent = zone;
      const total = document.createElement('span');
      total.textContent = `${machines.length} máy`;
      heading.append(name, total);
      const bar = document.createElement('div');
      bar.className = 'booking-zone-row__bar';
      bar.setAttribute('role', 'img');
      bar.setAttribute(
        'aria-label',
        `${zone}: ${counts.occupied} đang dùng, ${counts.reserved} đặt trước, ${counts.available} trống, ${counts.maintenance} bảo trì, ${counts.offline} tắt`
      );
      ['occupied', 'reserved', 'available', 'maintenance', 'offline'].forEach((status) => {
        if (counts[status] === 0) return;
        const segment = document.createElement('span');
        segment.className = `booking-zone-row__segment is-${status}`;
        segment.style.width = `${(counts[status] / machines.length) * 100}%`;
        bar.appendChild(segment);
      });
      const breakdown = document.createElement('p');
      breakdown.textContent = `${counts.occupied} đang dùng · ${counts.reserved} đặt trước · ${counts.available} trống · ${counts.maintenance} bảo trì · ${counts.offline} tắt`;
      row.append(heading, bar, breakdown);
      elements.bookingZoneOverview.appendChild(row);
    });
  }

  function renderBookingCustomerList(notices) {
    elements.bookingCustomerList.replaceChildren();
    setText(
      elements.bookingCustomerCount,
      notices.length > 6 ? `${notices.length} yêu cầu · 6 mới nhất` : `${notices.length} yêu cầu`
    );
    if (notices.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'booking-customer-empty';
      empty.textContent = 'Chưa có thông tin khách đặt máy.';
      elements.bookingCustomerList.appendChild(empty);
      return;
    }

    notices.slice(0, 6).forEach((notice) => {
      const details = pendingPcBookings.find((booking) => booking.id === notice.id);
      const customer = document.createElement('article');
      customer.className = 'booking-customer-item';
      const avatar = document.createElement('span');
      avatar.className = 'booking-customer-avatar';
      avatar.textContent = details?.name?.trim().charAt(0).toUpperCase() || '?';
      const info = document.createElement('div');
      info.className = 'booking-customer-item__info';
      const name = document.createElement('strong');
      name.textContent = details?.name || 'Đang đồng bộ thông tin';
      const phone = document.createElement('small');
      phone.textContent = details?.phoneMasked || 'Chưa nhận số điện thoại';
      const meta = document.createElement('span');
      meta.textContent = `${machineLabel(notice.number)} · ${formatBookingArrival(notice.arrivalAt)} · nhận ${formatDateTime(notice.createdAt)}`;
      info.append(name, phone, meta);
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'booking-customer-open';
      open.textContent = 'Mở';
      open.setAttribute('aria-label', `Mở yêu cầu của ${details?.name || machineLabel(notice.number)}`);
      open.addEventListener('click', () => {
        setView('map');
        selectMachine(notice.number);
      });
      customer.append(avatar, info, open);
      elements.bookingCustomerList.appendChild(customer);
    });
  }

  function renderMachineBookingPreview() {
    if (!elements.machineBookingPreview) return;
    const notices = getSortedBookingNotices();
    setText(elements.machineBookingPreviewCount, String(notices.length));
    elements.machineBookingPreview.replaceChildren();
    if (notices.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'machine-booking-preview__empty';
      empty.textContent = 'Chưa có yêu cầu nào cần xử lý.';
      elements.machineBookingPreview.appendChild(empty);
      return;
    }

    notices.slice(0, 3).forEach((notice) => {
      const details = pendingPcBookings.find((booking) => booking.id === notice.id);
      const row = document.createElement('article');
      row.className = 'machine-booking-preview__item';
      const info = document.createElement('div');
      const machine = document.createElement('strong');
      machine.textContent = machineLabel(notice.number);
      const description = document.createElement('span');
      description.textContent = details
        ? `${details.name} · ${roomLabels[details.room] || details.room} · ${formatBookingArrival(details.arrivalAt)}`
        : `${roomLabels[notice.room] || notice.room} · ${formatBookingArrival(notice.arrivalAt)}`;
      const state = document.createElement('small');
      state.textContent = details ? 'Chờ xác minh' : 'Đang đồng bộ';
      info.append(machine, description, state);
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'machine-booking-preview__open';
      open.textContent = 'Xem';
      open.setAttribute('aria-label', `Mở yêu cầu đặt máy của ${machineLabel(notice.number)}`);
      open.addEventListener('click', () => selectMachine(notice.number));
      row.append(info, open);
      elements.machineBookingPreview.appendChild(row);
    });
  }

  function appendEmptyState(container, heading, detail) {
    const empty = document.createElement('div');
    empty.className = 'booking-list-empty';
    const title = document.createElement('strong');
    title.textContent = heading;
    const description = document.createElement('span');
    description.textContent = detail;
    empty.append(title, description);
    container.appendChild(empty);
  }

  function getKitchenLaneId(order) {
    const readyItemIds = new Set(order.readyItemIds || []);
    const itemCount = order.items.length;
    return itemCount > 0 && readyItemIds.size >= itemCount
      ? 'ready'
      : order.status === 'preparing' || readyItemIds.size > 0 ? 'preparing' : 'pending';
  }

  function getKitchenItemImage(item) {
    return item.imageUrl || kitchenProductImages.get(item.id) || '';
  }

  function createKitchenProductImage(item, className) {
    const visual = document.createElement('span');
    visual.className = className;
    const imageUrl = getKitchenItemImage(item);
    if (imageUrl) {
      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = '';
      image.loading = 'lazy';
      image.addEventListener('error', () => {
        image.remove();
        visual.classList.add('is-placeholder');
        visual.appendChild(createIcon('food'));
      }, { once: true });
      visual.appendChild(image);
    } else {
      visual.classList.add('is-placeholder');
      visual.appendChild(createIcon('food'));
    }
    return visual;
  }

  function createKitchenOrderRow(order, laneId) {
    const labels = {
      pending: 'Đơn mới',
      preparing: 'Đang làm',
      ready: 'Sẵn sàng',
      completed: 'Đã hoàn thành'
    };
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `kitchen-order-row kitchen-order-row--${laneId}`;
    row.dataset.selectKitchenOrder = order.id;
    row.setAttribute('aria-pressed', String(order.id === selectedKitchenOrderId));

    const machine = document.createElement('span');
    machine.className = 'kitchen-order-machine';
    const number = document.createElement('span');
    number.className = 'kitchen-order-number';
    number.textContent = `#${String(order.orderNumber).padStart(4, '0')}`;
    const machineLine = document.createElement('span');
    machineLine.className = 'kitchen-order-machine__line';
    machineLine.append(createIcon('monitor'));
    const pc = document.createElement('strong');
    pc.textContent = foodHubMachineLabel(order);
    machineLine.appendChild(pc);
    const origin = document.createElement('span');
    origin.className = 'kitchen-order-origin';
    origin.textContent = order.source === 'website' || order.createdBy === 'Khách đặt website'
      ? 'Khách gọi online'
      : 'Đơn tại quầy';
    machine.append(number, machineLine, origin);

    const products = document.createElement('span');
    products.className = 'kitchen-order-products';
    order.items.forEach((item) => {
      const product = document.createElement('span');
      product.className = 'kitchen-order-product';
      product.appendChild(createKitchenProductImage(item, 'kitchen-order-product__image'));
      const name = document.createElement('span');
      name.className = 'kitchen-order-product__name';
      name.textContent = item.name;
      const quantity = document.createElement('strong');
      quantity.textContent = `× ${item.quantity}`;
      product.append(name, quantity);
      products.appendChild(product);
    });

    const status = document.createElement('span');
    status.className = `kitchen-order-side kitchen-order-side--${laneId}`;
    if (laneId === 'completed') {
      const completedAt = document.createElement('span');
      completedAt.className = 'kitchen-order-completed-at';
      completedAt.textContent = formatDateTime(order.completedAt);
      status.appendChild(completedAt);
    } else {
      const timerLabel = document.createElement('span');
      timerLabel.className = 'kitchen-order-timer';
      timerLabel.appendChild(createIcon('clock'));
      const timer = document.createElement('span');
      timer.className = 'kitchen-order-elapsed';
      timer.dataset.createdAt = String(order.createdAt);
      timer.textContent = formatKitchenElapsed(order.createdAt);
      timerLabel.appendChild(timer);
      status.appendChild(timerLabel);
    }
    const statusLabel = document.createElement('span');
    statusLabel.className = `kitchen-order-status-label kitchen-order-status-label--${laneId}`;
    statusLabel.textContent = labels[laneId];
    status.appendChild(statusLabel);
    row.append(machine, products, status);
    return row;
  }

  function formatKitchenElapsed(createdAt) {
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - Number(createdAt)) / 1000));
    const hours = Math.floor(elapsedSeconds / 3600);
    const minutes = Math.floor((elapsedSeconds % 3600) / 60);
    const seconds = elapsedSeconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function updateKitchenElapsedTimers() {
    document.querySelectorAll('.kitchen-order-elapsed').forEach((timer) => {
      timer.textContent = formatKitchenElapsed(timer.dataset.createdAt);
    });
  }

  function renderKitchenSummary() {
    const laneCounts = { pending: 0, preparing: 0, ready: 0 };
    activeFoodOrders.forEach((order) => {
      laneCounts[getKitchenLaneId(order)] += 1;
    });

    const today = new Date().toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    const completedToday = completedFoodOrders.filter((order) =>
      new Date(order.completedAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) === today);
    const averageSeconds = completedToday.length
      ? Math.round(completedToday.reduce((sum, order) => sum + Math.max(0, order.completedAt - order.createdAt), 0) / completedToday.length / 1000)
      : null;

    elements.kitchenPendingCount.textContent = String(laneCounts.pending);
    elements.kitchenPreparingCount.textContent = String(laneCounts.preparing + laneCounts.ready);
    elements.kitchenCompletedCount.textContent = String(completedToday.length);
    elements.kitchenAverageTime.textContent = averageSeconds === null
      ? '—'
      : `${Math.floor(averageSeconds / 60)}m ${String(averageSeconds % 60).padStart(2, '0')}s`;
    elements.kitchenFilterPending.textContent = String(laneCounts.pending);
    elements.kitchenFilterPreparing.textContent = String(laneCounts.preparing + laneCounts.ready);
    elements.kitchenFilterCompleted.textContent = String(completedFoodOrders.length);
    elements.kitchenFilterAll.textContent = String(activeFoodOrders.length);
    document.querySelectorAll('[data-kitchen-filter]').forEach((button) => {
      const active = button.dataset.kitchenFilter === activeKitchenFilter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function renderKitchenRecentOrders() {
    const recent = completedFoodOrders.slice()
      .sort((a, b) => b.completedAt - a.completedAt)
      .slice(0, 5);
    elements.kitchenRecentCount.textContent = `${recent.length} đơn`;
    elements.kitchenRecentOrders.replaceChildren();
    if (recent.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'kitchen-recent__empty';
      empty.textContent = 'Đơn hoàn thành sẽ xuất hiện ở đây.';
      elements.kitchenRecentOrders.appendChild(empty);
      return;
    }

    recent.forEach((order) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'kitchen-recent-order';
      button.dataset.selectKitchenOrder = order.id;
      button.setAttribute('aria-pressed', String(order.id === selectedKitchenOrderId));
      button.appendChild(createKitchenProductImage(order.items[0], 'kitchen-recent-order__image'));
      const copy = document.createElement('span');
      copy.className = 'kitchen-recent-order__copy';
      const number = document.createElement('strong');
      number.textContent = `#${String(order.orderNumber).padStart(4, '0')}`;
      const machine = document.createElement('span');
      machine.textContent = foodHubMachineLabel(order);
      const completedAt = document.createElement('span');
      completedAt.textContent = formatTime(order.completedAt);
      copy.append(number, machine, completedAt);
      button.appendChild(copy);
      elements.kitchenRecentOrders.appendChild(button);
    });
  }

  function renderKitchenOrderDetails() {
    const order = activeFoodOrders.find((item) => item.id === selectedKitchenOrderId) ||
      completedFoodOrders.find((item) => item.id === selectedKitchenOrderId);
    elements.kitchenOrderDetails.replaceChildren();
    if (!order) {
      const empty = document.createElement('div');
      empty.className = 'kitchen-detail-empty';
      const icon = createIcon('food');
      const heading = document.createElement('strong');
      heading.textContent = 'Chọn một đơn hàng';
      const description = document.createElement('span');
      description.textContent = 'Chi tiết món và thao tác sẽ hiện ở đây.';
      empty.append(icon, heading, description);
      elements.kitchenOrderDetails.appendChild(empty);
      return;
    }

    const isCompleted = order.status === 'completed';
    const laneId = isCompleted ? 'completed' : getKitchenLaneId(order);
    const statusText = isCompleted
      ? 'Đã hoàn thành'
      : laneId === 'ready' ? 'Sẵn sàng giao' : laneId === 'preparing' ? 'Đang chế biến' : 'Đơn mới';
    const readyItemIds = new Set(order.readyItemIds || []);
    const deliveredItemIds = new Set(order.deliveredItemIds || []);
    const header = document.createElement('div');
    header.className = 'kitchen-detail-header';
    const title = document.createElement('h2');
    title.append(createIcon('chef-hat'), document.createTextNode(`Chi tiết đơn #${String(order.orderNumber).padStart(4, '0')}`));
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'kitchen-detail-close';
    close.dataset.closeKitchenDetails = '';
    close.setAttribute('aria-label', 'Đóng chi tiết đơn');
    close.textContent = '×';
    header.append(title, close);

    const machine = document.createElement('div');
    machine.className = 'kitchen-detail-machine';
    machine.append(createIcon('monitor'));
    const machineCopy = document.createElement('span');
    machineCopy.className = 'kitchen-detail-machine__copy';
    const machineName = document.createElement('strong');
    machineName.textContent = order.pcNumber
      ? `PC ${String(order.pcNumber).padStart(2, '0')}`
      : 'Đơn tại quầy';
    const machineTime = document.createElement('small');
    machineTime.textContent = `Gọi lúc ${formatDateTime(order.createdAt)}`;
    machineCopy.append(machineName, machineTime);
    const status = document.createElement('span');
    status.className = `kitchen-order-status-label kitchen-order-status-label--${isCompleted ? 'completed' : laneId}`;
    status.textContent = statusText;
    machine.append(machineCopy, status);

    const gallery = document.createElement('div');
    gallery.className = 'kitchen-detail-gallery';
    order.items.slice(0, 4).forEach((item) => {
      gallery.appendChild(createKitchenProductImage(item, 'kitchen-detail-gallery__image'));
    });

    const itemHeading = document.createElement('h3');
    itemHeading.className = 'kitchen-detail-section-title';
    itemHeading.textContent = 'Món trong đơn';
    const items = document.createElement('ul');
    items.className = 'kitchen-detail-items';
    order.items.forEach((item) => {
      const line = document.createElement('li');
      line.className = deliveredItemIds.has(item.id)
        ? 'kitchen-detail-item is-delivered'
        : readyItemIds.has(item.id) ? 'kitchen-detail-item is-ready' : 'kitchen-detail-item';
      const itemCopy = document.createElement('div');
      itemCopy.className = 'kitchen-detail-item__copy';
      const name = document.createElement('strong');
      name.textContent = item.name;
      const quantity = document.createElement('span');
      quantity.textContent = `× ${item.quantity}`;
      itemCopy.append(name, quantity);
      const price = document.createElement('strong');
      price.className = 'kitchen-detail-item__price';
      price.textContent = formatCurrency(item.lineTotal);
      line.append(itemCopy, price);
      if (!isCompleted && !readyItemIds.has(item.id) && !deliveredItemIds.has(item.id)) {
        const readyButton = document.createElement('button');
        readyButton.type = 'button';
        readyButton.className = 'food-order-item__ready';
        readyButton.dataset.readyFoodOrder = order.id;
        readyButton.dataset.foodItemId = item.id;
        readyButton.textContent = 'Đánh dấu xong';
        line.appendChild(readyButton);
      } else {
        const itemStatus = document.createElement('span');
        itemStatus.className = 'kitchen-detail-item__status';
        itemStatus.textContent = deliveredItemIds.has(item.id)
          ? 'Đã gửi tới máy'
          : readyItemIds.has(item.id) ? 'Đã làm xong' : 'Đã hoàn tất';
        line.appendChild(itemStatus);
      }
      items.appendChild(line);
    });

    const total = document.createElement('div');
    total.className = 'kitchen-detail-total';
    const totalLabel = document.createElement('span');
    totalLabel.textContent = 'Tổng đơn';
    const totalValue = document.createElement('strong');
    totalValue.textContent = formatCurrency(order.total);
    total.append(totalLabel, totalValue);

    const actions = document.createElement('div');
    actions.className = 'kitchen-detail-actions';
    if (!isCompleted) {
      const readyToDeliver = order.items.filter((item) =>
        readyItemIds.has(item.id) && !deliveredItemIds.has(item.id));
      const deliver = document.createElement('button');
      deliver.type = 'button';
      deliver.className = 'button button--primary food-complete-button';
      deliver.dataset.deliverFoodOrder = order.id;
      deliver.disabled = readyToDeliver.length === 0;
      deliver.append(
        createIcon('truck'),
        document.createTextNode(readyToDeliver.length
          ? `Gửi ${readyToDeliver.length} món tới máy`
          : 'Chưa có món sẵn sàng')
      );
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'button button--secondary food-cancel-button';
      cancel.dataset.cancelFoodOrder = order.id;
      cancel.disabled = deliveredItemIds.size > 0;
      cancel.title = cancel.disabled ? 'Đơn đã gửi món tới máy nên không thể hủy.' : '';
      cancel.textContent = cancel.disabled ? 'Đã gửi một phần' : 'Hủy đơn';
      actions.append(deliver, cancel);
    }

    elements.kitchenOrderDetails.append(header, machine, gallery, itemHeading, items, total);
    if (actions.childElementCount > 0) elements.kitchenOrderDetails.appendChild(actions);
  }

  function renderActiveFoodOrders() {
    const kitchenCount = activeFoodOrders.length + pendingFoodPayments.length;
    elements.navKitchenCount.hidden = kitchenCount === 0;
    elements.navKitchenCount.textContent = String(kitchenCount);
    elements.navKitchenCount.setAttribute('aria-label', `${activeFoodOrders.length} đơn bếp và ${pendingFoodPayments.length} thanh toán cần đối soát`);
    document.querySelector('.nav-item--kitchen')?.classList.toggle('has-pending', kitchenCount > 0);
    elements.activeFoodOrders.replaceChildren();
    elements.activeFoodOrderCount.textContent = `${activeFoodOrders.length} đơn`;

    let reconcileFilter = 'all';
    let reconcileSearch = '';
    let selectedReconcileId = null;

    function updateReconcileKpis() {
      const reportedCount = pendingFoodPayments.filter((p) => Boolean(p.customerNotifiedAt)).length;
      const transferCount = pendingFoodPayments.filter((p) => p.paymentMethod === 'transfer').length;
      const totalAmount = pendingFoodPayments.reduce((sum, p) => sum + (Number(p.total) || 0), 0);

      elements.foodPaymentRequestCount.textContent = String(pendingFoodPayments.length).padStart(2, '0');
      const navReconcileCount = document.getElementById('nav-reconcile-count');
      if (navReconcileCount) {
        navReconcileCount.textContent = String(pendingFoodPayments.length);
        navReconcileCount.hidden = pendingFoodPayments.length === 0;
      }
      const repEl = document.getElementById('reconcile-kpi-reported');
      const amtEl = document.getElementById('reconcile-kpi-amount');
      const trEl = document.getElementById('reconcile-kpi-transfer');
      if (repEl) repEl.textContent = String(reportedCount).padStart(2, '0');
      if (amtEl) amtEl.textContent = formatCurrency(totalAmount);
      if (trEl) trEl.textContent = String(transferCount).padStart(2, '0');
    }

    function renderFoodPaymentRequests() {
      updateReconcileKpis();
      elements.foodPaymentRequests.replaceChildren();

      const reportedPayments = pendingFoodPayments.filter((p) => Boolean(p.customerNotifiedAt));
      const pendingOnly = pendingFoodPayments.filter((p) => !p.customerNotifiedAt);

      const filtered = pendingFoodPayments.filter((p) => {
        if (reconcileFilter === 'reported' && !p.customerNotifiedAt) return false;
        if (reconcileFilter === 'pending' && p.customerNotifiedAt) return false;
        if (reconcileFilter === 'transfer' && p.paymentMethod !== 'transfer') return false;
        if (reconcileSearch) {
          const q = reconcileSearch.toLowerCase();
          const hay = `${p.reference} ${p.pcNumber} ${p.transferMemo || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const selected = filtered.find((p) => p.id === selectedReconcileId) || filtered[0] || null;
      selectedReconcileId = selected ? selected.id : null;

      const grid = document.createElement('div');
      grid.className = 'reconcile-grid';

      // Left table card
      const tableCard = document.createElement('div');
      tableCard.className = 'reconcile-table-card';

      const toolbar = document.createElement('div');
      toolbar.className = 'reconcile-toolbar';

      const tabs = document.createElement('div');
      tabs.className = 'reconcile-tabs';
      [
        { key: 'all', label: `Tất cả (${pendingFoodPayments.length})` },
        { key: 'reported', label: `Khách đã báo (${reportedPayments.length})` },
        { key: 'pending', label: `Chờ báo (${pendingOnly.length})` },
        { key: 'transfer', label: 'Chuyển khoản' }
      ].forEach((t) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `reconcile-tab${reconcileFilter === t.key ? ' is-active' : ''}`;
        btn.textContent = t.label;
        btn.addEventListener('click', () => {
          reconcileFilter = t.key;
          renderFoodPaymentRequests();
        });
        tabs.appendChild(btn);
      });

      const tools = document.createElement('div');
      tools.className = 'reconcile-tools';
      const refreshBtn = document.createElement('button');
      refreshBtn.type = 'button';
      refreshBtn.className = 'reconcile-refresh-btn';
      refreshBtn.textContent = '↻ Làm mới';
      refreshBtn.addEventListener('click', () => loadFoodData());

      const searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.className = 'reconcile-search';
      searchInput.placeholder = 'Tìm mã giao dịch, PC...';
      searchInput.value = reconcileSearch;
      searchInput.addEventListener('input', (e) => {
        reconcileSearch = e.target.value.trim();
        renderFoodPaymentRequests();
      });

      tools.append(refreshBtn, searchInput);
      toolbar.append(tabs, tools);
      tableCard.appendChild(toolbar);

      const tableWrap = document.createElement('div');
      tableWrap.className = 'reconcile-table-wrap';
      if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.style.padding = '36px 20px';
        empty.style.textAlign = 'center';
        empty.style.color = '#786c8e';
        empty.style.fontSize = '13px';
        empty.textContent = 'Không có giao dịch thanh toán cần đối soát.';
        tableWrap.appendChild(empty);
      } else {
        const table = document.createElement('table');
        const thead = document.createElement('thead');
        const hr = document.createElement('tr');
        ['#', 'Mã thanh toán', 'PC', 'Thời gian', 'Số tiền', 'Trạng thái', 'Thao tác'].forEach((h) => {
          const th = document.createElement('th');
          th.textContent = h;
          hr.appendChild(th);
        });
        thead.appendChild(hr);

        const tbody = document.createElement('tbody');
        filtered.forEach((payment, idx) => {
          const tr = document.createElement('tr');
          if (selected && payment.id === selected.id) tr.className = 'is-selected';
          const reported = Boolean(payment.customerNotifiedAt);

          const tdIdx = document.createElement('td');
          tdIdx.textContent = String(idx + 1);
          const tdRef = document.createElement('td');
          tdRef.className = 'mono';
          tdRef.style.fontWeight = '800';
          tdRef.textContent = payment.reference;
          const tdPc = document.createElement('td');
          tdPc.textContent = foodHubMachineLabel(payment);
          const tdTime = document.createElement('td');
          tdTime.textContent = formatDateTime(payment.createdAt);
          const tdAmt = document.createElement('td');
          tdAmt.style.fontWeight = '800';
          tdAmt.textContent = formatCurrency(payment.total);
          const tdStatus = document.createElement('td');
          const pill = document.createElement('span');
          pill.className = `reconcile-status-pill ${reported ? 'is-reported' : 'is-pending'}`;
          pill.textContent = reported ? 'Khách đã báo' : 'Chờ xác nhận';
          tdStatus.appendChild(pill);

          const tdAct = document.createElement('td');
          const viewBtn = document.createElement('button');
          viewBtn.type = 'button';
          viewBtn.className = 'reconcile-view-btn';
          viewBtn.textContent = 'Xem';
          viewBtn.addEventListener('click', () => {
            selectedReconcileId = payment.id;
            renderFoodPaymentRequests();
          });
          tdAct.appendChild(viewBtn);

          tr.append(tdIdx, tdRef, tdPc, tdTime, tdAmt, tdStatus, tdAct);
          tbody.appendChild(tr);
        });
        table.append(thead, tbody);
        tableWrap.appendChild(table);
      }
      tableCard.appendChild(tableWrap);

      const footer = document.createElement('div');
      footer.className = 'reconcile-footer';
      footer.innerHTML = `<span>Hiển thị ${filtered.length === 0 ? 0 : 1} - ${filtered.length} trong ${filtered.length} giao dịch</span>`;
      tableCard.appendChild(footer);

      // Right detail card
      const detailCard = document.createElement('aside');
      detailCard.className = 'reconcile-detail-card';
      if (!selected) {
        detailCard.innerHTML = `
          <div class="reconcile-detail-head"><h3>Chi tiết thanh toán</h3></div>
          <div style="padding:36px 12px;text-align:center;color:#786c8e;font-size:13px;">
            Chọn một giao dịch bên trái để đối chiếu và xác nhận.
          </div>
        `;
      } else {
        const reported = Boolean(selected.customerNotifiedAt);
        const canConfirm = selected.paymentMethod === 'cash' || reported;
        const head = document.createElement('div');
        head.className = 'reconcile-detail-head';
        head.innerHTML = `<h3>Chi tiết thanh toán</h3><span class="reconcile-status-pill ${reported ? 'is-reported' : 'is-pending'}">${reported ? 'Khách đã báo' : 'Chờ xác nhận'}</span>`;

        const top = document.createElement('div');
        top.className = 'reconcile-detail-top';
        top.innerHTML = `<strong class="mono" style="font-size:17px;color:#211436;">${selected.reference}</strong><span class="reconcile-detail-amount">${formatCurrency(selected.total)}</span>`;

        const body = document.createElement('div');
        body.className = 'reconcile-detail-body';

        const meta = document.createElement('dl');
        meta.className = 'reconcile-meta-list';
        meta.innerHTML = `
          <div><dt>Máy khách:</dt><dd data-payment-seat></dd></div>
          <div><dt>Thời gian tạo:</dt><dd>${formatDateTime(selected.createdAt)}</dd></div>
          <div><dt>Hết hạn:</dt><dd>${formatDateTime(selected.expiresAt)}</dd></div>
          <div><dt>Phương thức:</dt><dd>${selected.paymentMethod === 'transfer' ? 'Chuyển khoản QR' : 'Tiền mặt tại quầy'}</dd></div>
        `;
        meta.querySelector('[data-payment-seat]').textContent = foodHubMachineLabel(selected);

        const qrBox = document.createElement('div');
        qrBox.className = 'reconcile-qr-box';
        qrBox.innerHTML = `
          <strong style="font-size:12px;color:#211436;">Thông tin chuyển khoản</strong>
          <small>Nội dung chuyển khoản / đối chiếu:</small>
          <span class="reconcile-memo-code">${selected.transferMemo || selected.reference}</span>
          <small>${selected.paymentMethod === 'transfer' ? 'Nghe loa ABBank & khớp số tiền' : 'Thu tiền mặt tại quầy'}</small>
        `;
        body.append(meta, qrBox);

        const itemsBox = document.createElement('div');
        itemsBox.className = 'reconcile-items-box';
        const ul = document.createElement('ul');
        selected.items.forEach((item) => {
          const li = document.createElement('li');
          li.innerHTML = `<span>${item.name} × ${item.quantity}</span><strong>${formatCurrency(item.lineTotal)}</strong>`;
          ul.appendChild(li);
        });
        itemsBox.innerHTML = '<strong style="font-size:11px;color:#786c8e;">Món đã gọi</strong>';
        itemsBox.appendChild(ul);

        const actions = document.createElement('div');
        actions.className = 'reconcile-detail-actions';

        if (selected.paymentMethod === 'cash') {
          const cashConfirmationHint = document.createElement('p');
          cashConfirmationHint.className = 'reconcile-cash-confirmation-hint';
          cashConfirmationHint.textContent = 'Thu ngân có thể xác nhận ngay sau khi nhận tiền mặt; khách không cần bấm “Tôi đã thanh toán tại quầy”.';
          actions.appendChild(cashConfirmationHint);
        }

        const confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'reconcile-btn-confirm';
        confirmBtn.dataset.confirmFoodPayment = selected.id;
        confirmBtn.disabled = !canConfirm;
        confirmBtn.dataset.label = selected.paymentMethod === 'cash'
          ? '✓ Thu ngân xác nhận đã nhận tiền mặt'
          : canConfirm
            ? '✓ Đã nhận tiền'
            : 'Chờ khách báo CK';
        confirmBtn.textContent = confirmBtn.dataset.label;

        const rejectBtn = document.createElement('button');
        rejectBtn.type = 'button';
        rejectBtn.className = 'reconcile-btn-reject';
        rejectBtn.dataset.cancelFoodPayment = selected.id;
        rejectBtn.textContent = '✕ Từ chối';

        actions.append(confirmBtn, rejectBtn);
        detailCard.append(head, top, body, itemsBox, actions);
      }

      grid.append(tableCard, detailCard);
      elements.foodPaymentRequests.appendChild(grid);
    }

    renderFoodPaymentRequests();
    renderKitchenSummary();
    const laneDefinitions = [
      { id: 'pending', title: 'Mới nhận' },
      { id: 'preparing', title: 'Đang chuẩn bị' },
      { id: 'ready', title: 'Sẵn sàng giao' }
    ];
    const laneState = new Map();
    laneDefinitions.forEach((lane) => {
      const section = document.createElement('section');
      section.className = `kitchen-lane kitchen-lane--${lane.id}`;
      section.hidden = activeKitchenFilter !== 'all' &&
        activeKitchenFilter !== lane.id &&
        !(activeKitchenFilter === 'preparing' && lane.id === 'ready');
      section.setAttribute('aria-labelledby', `kitchen-lane-${lane.id}-title`);

      const heading = document.createElement('div');
      heading.className = 'kitchen-lane__heading';
      const title = document.createElement('h3');
      title.id = `kitchen-lane-${lane.id}-title`;
      title.textContent = lane.title;
      const count = document.createElement('span');
      count.className = 'kitchen-lane__count';
      count.textContent = '0';
      heading.append(title, count);

      const orders = document.createElement('div');
      orders.className = 'kitchen-lane__orders';
      section.append(heading, orders);
      elements.activeFoodOrders.appendChild(section);
      laneState.set(lane.id, { count: 0, countElement: count, orders });
    });

    activeFoodOrders.slice().sort((a, b) => a.createdAt - b.createdAt).forEach((order) => {
      const laneId = getKitchenLaneId(order);
      const lane = laneState.get(laneId);
      lane.count += 1;
      const card = createKitchenOrderRow(order, laneId);
      lane.orders.appendChild(card);
    });

    laneState.forEach((lane) => {
      lane.countElement.textContent = String(lane.count);
      lane.countElement.setAttribute('aria-label', `${lane.count} đơn`);
    });
    const visibleOrders = activeKitchenFilter === 'completed'
      ? completedFoodOrders.slice().sort((a, b) => b.completedAt - a.completedAt)
      : activeFoodOrders.filter((order) => {
        const laneId = getKitchenLaneId(order);
        if (activeKitchenFilter === 'pending') return laneId === 'pending';
        if (activeKitchenFilter === 'preparing') return laneId !== 'pending';
        return true;
      });
    if (!activeFoodOrders.some((order) => order.id === selectedKitchenOrderId) &&
        !completedFoodOrders.some((order) => order.id === selectedKitchenOrderId)) {
      selectedKitchenOrderId = visibleOrders[0]?.id || null;
    }
    elements.activeFoodOrders.querySelectorAll('[data-select-kitchen-order]').forEach((button) => {
      const selected = button.dataset.selectKitchenOrder === selectedKitchenOrderId;
      button.setAttribute('aria-pressed', String(selected));
      button.closest('.kitchen-order-row')?.classList.toggle('is-selected', selected);
    });
    if (activeKitchenFilter === 'completed') {
      elements.activeFoodOrders.replaceChildren();
      const completedList = document.createElement('div');
      completedList.className = 'kitchen-completed-list';
      if (visibleOrders.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'kitchen-lane__empty';
        empty.textContent = 'Chưa có đơn hoàn thành.';
        completedList.appendChild(empty);
      } else {
        visibleOrders.forEach((order) => {
          completedList.appendChild(createKitchenOrderRow(order, 'completed'));
        });
      }
      elements.activeFoodOrders.appendChild(completedList);
    } else if (visibleOrders.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'kitchen-lane__empty';
      empty.textContent = activeKitchenFilter === 'pending'
        ? 'Không có đơn mới.'
        : activeKitchenFilter === 'preparing'
          ? 'Chưa có đơn đang chế biến.'
          : 'Chưa có đơn bếp đang chờ.';
      elements.activeFoodOrders.appendChild(empty);
    }
    elements.activeFoodOrderCount.textContent = `${visibleOrders.length} đơn`;
    renderKitchenRecentOrders();
    renderKitchenOrderDetails();
    updateKitchenElapsedTimers();
  }

  function renderFoodReport() {
    const completed = completedFoodOrders.slice().sort((a, b) => b.completedAt - a.completedAt);
    const reportShift = shiftSnapshot?.activeShift || shiftSnapshot?.latestShift;
    const shiftOrders = completed.filter((order) => reportShift
      ? order.shiftId === reportShift.id
      : order.shiftKey === currentFoodShiftKey);
    const shiftRevenue = shiftOrders.reduce((sum, order) => sum + order.total, 0);
    const lifetimeRevenue = completed.reduce((sum, order) => sum + order.total, 0);
    const shiftItems = new Map();
    let shiftQuantity = 0;
    shiftOrders.forEach((order) => order.items.forEach((item) => {
      const current = shiftItems.get(item.id) || { name: item.name, quantity: 0, total: 0 };
      current.quantity += item.quantity;
      current.total += item.lineTotal;
      shiftQuantity += item.quantity;
      shiftItems.set(item.id, current);
    }));

    elements.reportFoodOrders.textContent = String(shiftOrders.length);
    elements.reportFoodShiftTotal.textContent = formatCurrency(shiftRevenue);
    elements.reportFoodTotal.textContent = formatCurrency(lifetimeRevenue);
    elements.reportFoodQuantity.textContent = String(shiftQuantity);
    const shiftOrder = shiftOrders[0];
    elements.reportFoodShiftLabel.textContent = reportShift
      ? `${reportShift.status === 'active' ? 'Đang mở' : 'Đã kết thúc'} · ${reportShift.receivedBy}`
      : shiftOrder?.shiftLabel || 'Ca hiện tại';

    elements.foodSalesBreakdown.replaceChildren();
    const soldItems = Array.from(shiftItems.values()).sort((a, b) => b.quantity - a.quantity);
    if (soldItems.length === 0) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 3;
      cell.textContent = 'Ca này chưa có món F&B hoàn tất.';
      row.appendChild(cell);
      elements.foodSalesBreakdown.appendChild(row);
    } else {
      soldItems.forEach((item) => {
        const row = document.createElement('tr');
        [item.name, `${item.quantity} phần`, formatCurrency(item.total)].forEach((value) => {
          const cell = document.createElement('td');
          cell.textContent = value;
          row.appendChild(cell);
        });
        elements.foodSalesBreakdown.appendChild(row);
      });
    }

    elements.foodSalesOrders.replaceChildren();
    elements.foodReportOrderCount.textContent = `${completed.length} đơn`;
    if (completed.length === 0) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 8;
      cell.textContent = 'Đơn hoàn tất sẽ được lưu tại đây.';
      row.appendChild(cell);
      elements.foodSalesOrders.appendChild(row);
      return;
    }
    completed.forEach((order) => {
      const row = document.createElement('tr');
      const values = [
        `#${String(order.orderNumber).padStart(4, '0')}`,
        order.pcNumber ? `Máy ${String(order.pcNumber).padStart(2, '0')}` : 'Tại quầy',
        order.paymentReference || '—',
        order.items.map((item) => `${item.name} × ${item.quantity}`).join(' · '),
        order.completedBy,
        formatDateTime(order.completedAt),
        formatCurrency(order.total)
      ];
      values.forEach((value) => {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.appendChild(cell);
      });
      const statusCell = document.createElement('td');
      const status = document.createElement('span');
      status.className = 'food-order-status food-order-status--complete';
      status.textContent = 'Đã xong';
      const refund = document.createElement('button');
      refund.type = 'button';
      refund.className = 'food-refund-button';
      refund.dataset.refundFoodOrder = order.id;
      refund.textContent = 'Hoàn tiền';
      refund.setAttribute('aria-label', `Hoàn tiền đơn ${order.orderNumber}`);
      statusCell.append(status, refund);
      row.appendChild(statusCell);
      elements.foodSalesOrders.appendChild(row);
    });
    if (typeof filterShiftOrdersTable === 'function') filterShiftOrdersTable();
  }

  function filterShiftOrdersTable() {
    const query = (document.getElementById('shift-orders-search')?.value || '').trim().toLowerCase();
    const statusFilter = document.getElementById('shift-orders-filter')?.value || '';
    const rows = elements.foodSalesOrders?.querySelectorAll('tr') || [];
    rows.forEach((tr) => {
      if (tr.querySelector('td[colspan]')) return;
      const text = tr.textContent.toLowerCase();
      const matchQuery = !query || text.includes(query);
      const matchStatus = !statusFilter
        || (statusFilter === 'completed' && text.includes('đã xong'))
        || (statusFilter === 'cancelled' && text.includes('hủy'))
        || (statusFilter === 'refunded' && text.includes('hoàn'));
      tr.hidden = !(matchQuery && matchStatus);
    });
  }
  document.getElementById('shift-orders-search')?.addEventListener('input', filterShiftOrdersTable);
  document.getElementById('shift-orders-filter')?.addEventListener('change', filterShiftOrdersTable);

  function setShiftFeedback(message, isError = false) {
    elements.shiftFeedback.textContent = message;
    elements.shiftFeedback.hidden = !message;
    elements.shiftFeedback.classList.toggle('is-error', isError);
  }

  function renderShiftManagement() {
    if (!shiftSnapshot) return;
    const activeShift = shiftSnapshot.activeShift;
    const pendingHandover = shiftSnapshot.pendingHandover;
    elements.shiftReceiveForm.hidden = Boolean(activeShift);
    elements.shiftHandoverForm.hidden = !activeShift;
    elements.shiftCloseForm.hidden = !activeShift;
    elements.shiftStateBadge.classList.toggle('is-active', Boolean(activeShift));
    elements.shiftStateBadge.textContent = activeShift ? 'Đang mở' : 'Chưa nhận ca';

    if (activeShift) {
      elements.shiftCurrentStatus.textContent =
        `Ca bắt đầu ${formatDateTime(activeShift.startedAt)} · nhận bởi ${activeShift.receivedBy} · tiền đầu ca ${formatCurrency(activeShift.openingCash)} · cần có trong két ${formatCurrency(activeShift.expectedCash)}.`;
      [elements.shiftHandoverCash, elements.shiftCloseCash].forEach((input) => {
        if (document.activeElement !== input && !input.value) input.value = String(activeShift.expectedCash);
      });
    } else if (pendingHandover) {
      elements.shiftCurrentStatus.textContent =
        `Đang chờ nhận bàn giao từ ${pendingHandover.receivedBy} · bàn giao cho ${pendingHandover.handedOverTo} · tiền đã chốt ${formatCurrency(pendingHandover.closingCash)}.`;
      if (!elements.shiftOpeningCash.value) elements.shiftOpeningCash.value = String(pendingHandover.closingCash);
    } else {
      elements.shiftCurrentStatus.textContent = 'Chưa có ca hoạt động. Nhận ca để bắt đầu ghi nhận giao dịch vào ca nhân viên.';
    }

    elements.shiftHistoryList.replaceChildren();
    const history = shiftSnapshot.history || [];
    if (history.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'shift-history-empty';
      empty.textContent = 'Chưa có lịch sử ca.';
      elements.shiftHistoryList.appendChild(empty);
      return;
    }
    history.forEach((shift) => {
      const row = document.createElement('article');
      row.className = 'shift-history-row';
      const details = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = shift.status === 'active'
        ? `Ca đang mở · ${shift.receivedBy}`
        : `${shift.status === 'handed_over' ? 'Đã bàn giao' : 'Đã kết ca'} · ${shift.receivedBy}`;
      const time = document.createElement('small');
      time.textContent = `${formatDateTime(shift.startedAt)}${shift.endedAt ? ` — ${formatDateTime(shift.endedAt)}` : ''}${shift.handedOverTo ? ` · Bàn giao cho ${shift.handedOverTo}` : ''}`;
      details.append(title, time);
      const cash = document.createElement('span');
      cash.className = 'shift-history-row__cash';
      if (shift.status === 'active') {
        cash.textContent = `Dự kiến ${formatCurrency(shift.expectedCash)}`;
      } else {
        const differenceLabel = shift.cashDifference === 0
          ? 'Khớp quỹ'
          : `${shift.cashDifference > 0 ? 'Dư' : 'Thiếu'} ${formatCurrency(Math.abs(shift.cashDifference))}`;
        cash.textContent = `${formatCurrency(shift.closingCash)} · ${differenceLabel}`;
        cash.classList.toggle('is-short', shift.cashDifference < 0);
      }
      row.append(details, cash);
      elements.shiftHistoryList.appendChild(row);
    });
  }

  function applyFoodOrderData(data, notifyNewPayments = false) {
    if (!Array.isArray(data?.activeOrders) || !Array.isArray(data?.completedOrders) ||
        !Array.isArray(data?.paymentRequests)) {
      throw new Error('Dữ liệu đơn hàng từ máy chủ không hợp lệ.');
    }
    const newPayment = notifyNewPayments && hasFoodOrderSnapshot
      ? data.paymentRequests.find((payment) => !pendingFoodPayments.some((previous) => previous.id === payment.id))
      : null;
    const newlyReportedPayment = notifyNewPayments && hasFoodOrderSnapshot
      ? data.paymentRequests.find((payment) => {
          const prev = pendingFoodPayments.find((p) => p.id === payment.id);
          return Boolean(payment.customerNotifiedAt) && prev && !prev.customerNotifiedAt;
        })
      : null;
    const newKitchenOrder = notifyNewPayments && hasFoodOrderSnapshot
      ? data.activeOrders.find((order) => !activeFoodOrders.some((previous) => previous.id === order.id))
      : null;
    activeFoodOrders = data.activeOrders;
    pendingFoodPayments = data.paymentRequests;
    completedFoodOrders = data.completedOrders;
    syncReconciliationAlarm(data.paymentRequests);
    hasFoodOrderSnapshot = true;
    currentFoodShiftKey = typeof data.currentShiftKey === 'string' ? data.currentShiftKey : '';
    shiftSnapshot = data.shiftSnapshot || null;
    renderShiftManagement();
    renderActiveFoodOrders();
    renderFoodHubOrders();
    renderFoodReport();
    document.dispatchEvent(new CustomEvent('hem:food-orders-update'));
    if (newPayment) {
      playNotificationSound('newOrder');
      startTitleFlash('[YÊU CẦU ĐỐI SOÁT MỚI] HEM Gaming');
      showToast(
        'Có yêu cầu đối soát mới',
        `${newPayment.reference} · ${foodHubMachineLabel(newPayment)} · ${formatCurrency(newPayment.total)}`
      );
      window.HemVoiceAlert?.enqueue(
        'reconcile',
        newPayment.id,
        `Có giao dịch cần đối soát tại ${foodHubMachineLabel(newPayment)}, số tiền ${newPayment.total} đồng.`
      );
    } else if (newlyReportedPayment) {
      playNotificationSound('reconcile');
      startTitleFlash('[KHÁCH ĐÃ BÁO THANH TOÁN] HEM Gaming');
      showToast(
        'Khách báo đã thanh toán',
        `${newlyReportedPayment.reference} · ${foodHubMachineLabel(newlyReportedPayment)} · ${formatCurrency(newlyReportedPayment.total)}`
      );
      window.HemVoiceAlert?.enqueue(
        'reconcile',
        `reported-${newlyReportedPayment.id}`,
        `Khách ${foodHubMachineLabel(newlyReportedPayment)} vừa báo đã chuyển khoản ${newlyReportedPayment.total} đồng.`
      );
    }
    if (newKitchenOrder) {
      playNotificationSound('kitchenOrder');
      const pcLabel = newKitchenOrder.pcNumber ? `máy ${newKitchenOrder.pcNumber}` : 'tại quầy';
      const itemsText = (newKitchenOrder.items || []).map((i) => `${i.quantity} ${i.name}`).join(', ');
      showToast(
        'Đơn bếp mới',
        `#${String(newKitchenOrder.orderNumber).padStart(4, '0')} · ${newKitchenOrder.pcNumber ? `Máy ${String(newKitchenOrder.pcNumber).padStart(2, '0')}` : 'Tại quầy'} · ${formatCurrency(newKitchenOrder.total)}`
      );
      window.HemVoiceAlert?.enqueue(
        'newOrder',
        newKitchenOrder.id,
        `Đơn mới tại ${pcLabel}, gồm ${itemsText}.`
      );
    }
  }

  async function fetchAdminJson(url, options) {
    const response = await fetch(url, { cache: 'no-store', ...options });
    if (response.status === 401) {
      window.location.replace('/admin');
      throw new Error('Phiên đăng nhập đã hết hạn.');
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Máy chủ chưa thể xử lý yêu cầu.');
    return result;
  }

  function renderFnetMembers() {
    const query = elements.search.value.trim().toLocaleLowerCase('vi');
    const visibleMembers = fnetMembers.filter((member) => [
      member.fnetUserId,
      member.username,
      member.fullName,
      member.phone,
      member.email
    ].some((value) => String(value ?? '').toLocaleLowerCase('vi').includes(query)));
    const latestSync = fnetMembers.reduce((latest, member) => Math.max(latest, member.syncedAt || 0), 0);
    const formattedSync = latestSync
      ? new Date(latestSync).toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      })
      : 'Chưa có dữ liệu';

    setText(elements.membersTotalCount, fnetMembers.length.toLocaleString('vi-VN'));
    setText(elements.membersLastSync, formattedSync);
    setText(
      elements.membersResultCount,
      query ? `${visibleMembers.length.toLocaleString('vi-VN')} / ${fnetMembers.length.toLocaleString('vi-VN')} hội viên` :
        `${fnetMembers.length.toLocaleString('vi-VN')} hội viên`
    );
    elements.membersTableBody.replaceChildren();

    if (visibleMembers.length === 0) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.className = 'members-table-empty';
      cell.colSpan = 9;
      cell.textContent = query ? 'Không tìm thấy hội viên phù hợp.' : 'Chưa có hội viên được đồng bộ từ FNet.';
      row.appendChild(cell);
      elements.membersTableBody.appendChild(row);
      return;
    }

    visibleMembers.forEach((member) => {
      const row = document.createElement('tr');
      const cells = [
        [member.fnetUserId, 'members-id'],
        [member.username],
        [member.fullName],
        [member.phone],
        [member.email],
        [formatCurrency(member.remainMoney), 'members-money'],
        [formatCurrency(member.freeMoney), 'members-money'],
        [formatCurrency(member.promotionMoney), 'members-money'],
        [member.lastLoginDate ? member.lastLoginDate.split('-').reverse().join('/') : '—']
      ];
      cells.forEach(([value, className]) => {
        const cell = document.createElement('td');
        if (className) cell.className = className;
        cell.textContent = value == null || value === '' ? '—' : String(value);
        row.appendChild(cell);
      });
      elements.membersTableBody.appendChild(row);
    });
  }

  async function loadFnetMembers() {
    if (isLoadingFnetMembers) return;
    isLoadingFnetMembers = true;
    elements.membersRefresh.disabled = true;
    setFeedback(elements.membersFeedback, 'Đang tải danh sách hội viên…', false);
    if (fnetMembers.length === 0) {
      const cell = elements.membersTableBody.querySelector('.members-table-empty');
      if (cell) cell.textContent = 'Đang tải danh sách hội viên…';
    }

    try {
      const result = await fetchAdminJson('/api/admin/fnet-members');
      if (!result || !Array.isArray(result.members)) throw new Error('Dữ liệu hội viên từ máy chủ không hợp lệ.');
      fnetMembers = result.members;
      renderFnetMembers();
      setFeedback(elements.membersFeedback, '', false);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không tải được danh sách hội viên.';
      console.error('Không tải được danh sách hội viên FNet:', error);
      setFeedback(elements.membersFeedback, message, true);
      if (fnetMembers.length === 0) renderFnetMembers();
    } finally {
      isLoadingFnetMembers = false;
      elements.membersRefresh.disabled = false;
    }
  }

  async function loadFoodData() {
    try {
      const orderResult = await fetchAdminJson('/api/admin/food-orders');
      applyFoodOrderData(orderResult);
      setFeedback(elements.foodOrderFeedback, '', false);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không tải được dữ liệu F&B.';
      console.error('Không tải được dữ liệu F&B:', error);
      setFeedback(elements.foodOrderFeedback, message, true);
    }
  }

  function foodHubMachineLabel(entry) {
    if (entry.seatName) return entry.seatName;
    if (entry.pcNumber) return `PC ${String(entry.pcNumber).padStart(2, '0')}`;
    return ['pos', 'staff'].includes(entry.source) ? 'Tại quầy' : 'Máy trạm';
  }

  function appendFoodHubItems(card, items) {
    const list = document.createElement('ul');
    list.className = 'food-hub-order-items';
    items.forEach((item) => {
      const line = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = `${item.name} × ${item.quantity}`;
      const total = document.createElement('strong');
      total.textContent = formatCurrency(item.lineTotal);
      line.append(name, total);
      list.appendChild(line);
    });
    card.appendChild(list);
  }

  function createFoodHubOrderCard(entry, kind) {
    const isPayment = kind === 'payment';
    const card = document.createElement('article');
    card.className = 'food-hub-order-card';
    card.dataset.status = isPayment ? 'pending' : entry.status;

    const head = document.createElement('div');
    head.className = 'food-hub-order-card__head';
    const titleGroup = document.createElement('div');
    const title = document.createElement('h3');
    title.className = 'food-hub-order-card__title';
    title.textContent = isPayment
      ? `Yêu cầu ${entry.reference}`
      : `Đơn #${String(entry.orderNumber).padStart(4, '0')}`;
    const machine = document.createElement('span');
    machine.className = 'food-hub-order-card__machine';
    machine.textContent = `${foodHubMachineLabel(entry)} · ${formatDateTime(entry.createdAt)}`;
    titleGroup.append(title, machine);
    const status = document.createElement('span');
    status.className = 'food-hub-status';
    status.textContent = isPayment
      ? entry.paymentMethod === 'transfer' && entry.customerNotifiedAt
        ? 'Khách đã báo chuyển khoản'
        : 'Chờ xác nhận thanh toán'
      : entry.status === 'preparing' ? 'Đang chuẩn bị' : 'Đơn mới';
    head.append(titleGroup, status);
    card.appendChild(head);
    appendFoodHubItems(card, entry.items);

    if (entry.note) {
      const note = document.createElement('p');
      note.className = 'food-hub-order-note';
      note.textContent = `Ghi chú: ${entry.note}`;
      card.appendChild(note);
    }

    const foot = document.createElement('div');
    foot.className = 'food-hub-order-card__foot';
    const total = document.createElement('strong');
    total.className = 'food-hub-order-total';
    total.textContent = formatCurrency(entry.total);
    const actions = document.createElement('div');
    actions.className = 'food-hub-order-actions';

    const makeAction = (action, label, className, disabled = false) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `food-hub-action${className ? ` ${className}` : ''}`;
      button.dataset.foodHubAction = action;
      button.dataset.foodHubId = entry.id;
      button.dataset.foodHubKind = kind;
      button.textContent = label;
      button.disabled = disabled;
      return button;
    };

    if (isPayment) {
      const transferNotReported = entry.paymentMethod === 'transfer' && !entry.customerNotifiedAt;
      actions.append(
        makeAction(
          'confirm-payment',
          transferNotReported ? 'Chờ khách báo chuyển khoản' : 'Nhận đơn',
          'food-hub-action--primary',
          transferNotReported
        ),
        makeAction('cancel-payment', 'Hủy', 'food-hub-action--danger')
      );
    } else {
      actions.append(
        entry.status === 'pending'
          ? makeAction('prepare-order', 'Nhận đơn', 'food-hub-action--primary')
          : makeAction('complete-order', 'Đã giao', 'food-hub-action--primary'),
        makeAction('cancel-order', 'Hủy', 'food-hub-action--danger')
      );
    }
    foot.append(total, actions);
    card.appendChild(foot);
    return card;
  }

  function renderFoodHubOrders() {
    if (!elements.foodHubOrders) return;
    elements.foodHubOrders.replaceChildren();
    const payments = pendingFoodPayments.slice().sort((a, b) => a.createdAt - b.createdAt);
    const orders = activeFoodOrders.slice().sort((a, b) => a.createdAt - b.createdAt);
    const count = payments.length + orders.length;
    elements.foodHubOrderCount.textContent = `${count} đơn`;
    elements.navFoodHubCount.hidden = count === 0;
    elements.navFoodHubCount.textContent = String(count);
    if (count === 0) {
      const empty = document.createElement('p');
      empty.className = 'food-hub-empty';
      empty.textContent = 'Chưa có đơn đồ ăn đang chờ xử lý.';
      elements.foodHubOrders.appendChild(empty);
      return;
    }
    payments.forEach((payment) => {
      elements.foodHubOrders.appendChild(createFoodHubOrderCard(payment, 'payment'));
    });
    orders.forEach((order) => {
      elements.foodHubOrders.appendChild(createFoodHubOrderCard(order, 'order'));
    });
  }

  function renderFoodHubMenu() {
    if (!elements.foodHubMenu) return;
    elements.foodHubMenu.replaceChildren();
    const products = foodHubCatalog.filter((product) =>
      !product.archived && ['food', 'drink'].includes(product.type));
    if (products.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'food-hub-empty';
      empty.textContent = isLoadingFoodHubMenu
        ? 'Đang tải menu...'
        : 'Chưa có món trong menu. Thêm món trong mục Sản phẩm & dịch vụ.';
      elements.foodHubMenu.appendChild(empty);
      return;
    }
    products.forEach((product) => {
      const available = product.enabled && product.availability?.available !== false;
      const card = document.createElement('article');
      card.className = 'food-hub-menu-card';
      const copy = document.createElement('div');
      copy.className = 'food-hub-menu-card__copy';
      const name = document.createElement('h3');
      name.className = 'food-hub-menu-card__name';
      name.textContent = product.name;
      const meta = document.createElement('span');
      meta.className = 'food-hub-menu-card__meta';
      meta.textContent = `${product.category} · ${formatCurrency(product.price)}`;
      copy.append(name, meta);
      const stock = document.createElement('div');
      stock.className = 'food-hub-stock';
      const label = document.createElement('span');
      label.className = `food-hub-stock__label${available ? '' : ' is-unavailable'}`;
      label.textContent = available ? 'Còn hàng' : 'Hết hàng';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'food-hub-stock__toggle';
      toggle.dataset.foodHubToggleProduct = product.id;
      toggle.textContent = product.enabled ? 'Đánh dấu hết hàng' : 'Mở bán';
      toggle.disabled = isLoadingFoodHubMenu;
      stock.append(label, toggle);
      card.append(copy, stock);
      elements.foodHubMenu.appendChild(card);
    });
  }

  async function loadFoodHubMenu() {
    isLoadingFoodHubMenu = true;
    renderFoodHubMenu();
    try {
      const result = await fetchAdminJson('/api/admin/catalog');
      if (!Array.isArray(result?.items)) throw new Error('Dữ liệu menu từ máy chủ không hợp lệ.');
      foodHubCatalog = result.items;
      renderFoodHubMenu();
      setFeedback(elements.foodHubFeedback, '', false);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể tải menu.';
      console.error('Không thể tải menu quầy:', error);
      setFeedback(elements.foodHubFeedback, message, true);
    } finally {
      isLoadingFoodHubMenu = false;
      renderFoodHubMenu();
    }
  }

  async function handleFoodHubAction(button) {
    const { foodHubAction: action, foodHubId: id } = button.dataset;
    if (!action || !id) return;
    if ((action === 'cancel-order' || action === 'cancel-payment') &&
        !window.confirm('Bạn có chắc muốn hủy đơn này?')) return;
    button.disabled = true;
    try {
      if (action === 'confirm-payment') {
        const confirmed = await fetchAdminJson(
          `/api/admin/food-payments/${encodeURIComponent(id)}/confirm`,
          { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}) }
        );
        if (!confirmed.order) throw new Error('Máy chủ chưa xác nhận thanh toán.');
        await fetchAdminJson(`/api/orders/${encodeURIComponent(confirmed.order.id)}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: 'preparing' })
        });
      } else if (action === 'cancel-payment') {
        await fetchAdminJson(`/api/admin/food-payments/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
      } else {
        const status = action === 'prepare-order'
          ? 'preparing'
          : action === 'complete-order' ? 'completed' : 'cancelled';
        await fetchAdminJson(`/api/orders/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status })
        });
      }
      setFeedback(elements.foodHubFeedback, 'Đã cập nhật đơn hàng.', false);
      await loadFoodData();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể cập nhật đơn hàng.';
      console.error('Không thể xử lý đơn đồ ăn:', error);
      setFeedback(elements.foodHubFeedback, message, true);
      showToast('Chưa cập nhật được đơn', message, true);
      button.disabled = false;
    }
  }

  async function submitShiftAction(event, endpoint, payload, title, successMessage) {
    event.preventDefault();
    const form = event.currentTarget;
    const buttons = Array.from(form.querySelectorAll('button[type="submit"]'));
    buttons.forEach((button) => { button.disabled = true; });
    setShiftFeedback('', false);
    try {
      await fetchAdminJson(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload)
      });
      form.reset();
      setShiftFeedback(successMessage, false);
      showToast(title, successMessage);
      await loadFoodData();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể cập nhật ca làm việc.';
      setShiftFeedback(message, true);
      showToast('Chưa cập nhật được ca', message, true);
      await loadFoodData();
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  elements.shiftReceiveForm.addEventListener('submit', (event) => {
    submitShiftAction(event, '/api/admin/shifts/receive', {
      openingCash: Number(elements.shiftOpeningCash.value),
      note: document.getElementById('shift-opening-note').value.trim()
    }, 'Đã nhận ca', 'Ca mới đã được mở.');
  });
  elements.shiftHandoverForm.addEventListener('submit', (event) => {
    submitShiftAction(event, '/api/admin/shifts/end', {
      closingCash: Number(elements.shiftHandoverCash.value),
      handedOverTo: elements.shiftHandoverTo.value.trim(),
      note: document.getElementById('shift-handover-note').value.trim()
    }, 'Đã bàn giao ca', 'Ca đã chốt và sẵn sàng cho nhân viên tiếp nhận.');
  });
  elements.shiftCloseForm.addEventListener('submit', (event) => {
    submitShiftAction(event, '/api/admin/shifts/end', {
      closingCash: Number(elements.shiftCloseCash.value),
      note: document.getElementById('shift-close-note').value.trim()
    }, 'Đã kết ca', 'Ca đã kết thúc và được lưu vào lịch sử.');
  });

  function applyFoodOrder(order) {
    if (order.status === 'pending' || order.status === 'preparing') {
      activeFoodOrders = [order, ...activeFoodOrders.filter((item) => item.id !== order.id)];
      completedFoodOrders = completedFoodOrders.filter((item) => item.id !== order.id);
      if (selectedKitchenOrderId === order.id && activeKitchenFilter === 'pending' &&
          getKitchenLaneId(order) !== 'pending') {
        activeKitchenFilter = 'preparing';
      }
    } else if (order.status === 'completed') {
      activeFoodOrders = activeFoodOrders.filter((item) => item.id !== order.id);
      completedFoodOrders = [order, ...completedFoodOrders.filter((item) => item.id !== order.id)];
      currentFoodShiftKey = order.shiftKey || currentFoodShiftKey;
      if (selectedKitchenOrderId === order.id) activeKitchenFilter = 'completed';
    } else if (order.status === 'cancelled' || order.status === 'refunded') {
      activeFoodOrders = activeFoodOrders.filter((item) => item.id !== order.id);
      completedFoodOrders = completedFoodOrders.filter((item) => item.id !== order.id);
    }
    renderActiveFoodOrders();
    renderFoodHubOrders();
    renderFoodReport();
    document.dispatchEvent(new CustomEvent('hem:food-orders-update'));
  }

  function renderTransactions() {
    elements.transactionTable.replaceChildren();
    const row = document.createElement('tr');
    const empty = document.createElement('td');
    empty.colSpan = 6;
    empty.textContent = 'Chưa có dữ liệu giao dịch từ backend.';
    row.appendChild(empty);
    elements.transactionTable.appendChild(row);
  }

  function renderMachineAndSummary() {
    renderMachineGrid();
    renderSelectedMachine();
    renderBookingListView();
  }

  function applyPcStates(list, privateData) {
    if (!Array.isArray(list) || (privateData && !pcAdminAuthenticated) || (!privateData && pcAdminAuthenticated)) return;
    pcStates = list.filter((pc) => Number.isInteger(pc.number) && statusLabels[pc.status]);
    if (!machineByNumber(selectedPcNumber)) selectedPcNumber = pcStates[0]?.number ?? null;
    let savedStatusChange = null;
    if (pendingStatusChange && machineByNumber(pendingStatusChange.number)?.status === pendingStatusChange.status) {
      savedStatusChange = pendingStatusChange;
      pendingStatusChange = null;
    }
    renderMachineAndSummary();
    if (savedStatusChange) {
      showToast(
        'Đã đổi trạng thái máy',
        `${machineLabel(savedStatusChange.number)} · ${statusLabels[savedStatusChange.status]}`
      );
      if (savedStatusChange.number === selectedPcNumber) {
        setFeedback(elements.statusFeedback, 'Đã cập nhật trạng thái máy.', false);
      }
    }
  }

  function setView(view) {
    const previousView = elements.viewPanels.find((panel) => !panel.hidden)?.dataset.viewPanel;
    const labels = {
      map: 'Tổng quan máy',
      members: 'Hội viên',
      bookings: 'Quản lý đặt máy',
      pos: 'POS bán hàng',
      kitchen: 'Nhà bếp',
      foodhub: 'Đơn đồ ăn & Menu',
      inventory: 'Quản lý kho',
      services: 'Sản phẩm & dịch vụ',
      chat: 'Tin nhắn khách',
      transactions: 'Lịch sử giao dịch',
      shift: 'Báo cáo ca',
      settings: 'Cài đặt'
    };
    elements.navItems.forEach((item) => {
      const active = item.dataset.view === view;
      item.classList.toggle('is-active', active);
      if (active) {
        item.setAttribute('aria-current', 'page');
        item.setAttribute('aria-pressed', 'true');
      } else {
        item.removeAttribute('aria-current');
        item.setAttribute('aria-pressed', 'false');
      }
    });
    elements.viewPanels.forEach((panel) => { panel.hidden = panel.dataset.viewPanel !== view; });
    setText(elements.topbarTitle, labels[view] || labels.map);
    if (view === 'transactions') {
      searchQuery = '';
      elements.search.value = '';
      elements.search.placeholder = 'Tìm mã đơn, tên món, PC...';
      elements.search.setAttribute('aria-label', 'Tìm giao dịch theo mã đơn, món hoặc PC');
    } else if (view === 'members') {
      elements.search.value = '';
      elements.search.placeholder = 'Tìm tên, mã, điện thoại hoặc email hội viên...';
      elements.search.setAttribute('aria-label', 'Tìm hội viên theo tên, mã, điện thoại hoặc email');
    } else {
      elements.search.placeholder = 'Tìm số máy hoặc tên khách...';
      elements.search.setAttribute('aria-label', 'Tìm theo số máy hoặc tên khách');
      if (previousView === 'transactions' || previousView === 'members') elements.search.value = '';
    }
    if (view === 'members') loadFnetMembers();
    if (view === 'bookings') renderBookingListView();
    if (view === 'kitchen') {
      renderActiveFoodOrders();
    }
    if (view === 'foodhub') {
      renderFoodHubOrders();
      loadFoodHubMenu();
    }
    if (view === 'pos') {
      renderFoodReport();
    }
    if (view === 'transactions') renderTransactions();
    if (view === 'map') {
      renderMachineGrid();
      renderSelectedMachine();
    }
    if (view === 'pos' || view === 'kitchen' || view === 'foodhub') loadFoodData();
    document.dispatchEvent(new CustomEvent('hem:admin-view-change', { detail: view }));
  }

  function playBeep() {
    if (!soundEnabled) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === 'suspended') audioContext.resume();
      const now = audioContext.currentTime;
      [740, 988].forEach((frequency, index) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency, now + index * 0.13);
        gain.gain.setValueAtTime(0.13, now + index * 0.13);
        gain.gain.exponentialRampToValueAtTime(0.001, now + index * 0.13 + 0.17);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(now + index * 0.13);
        oscillator.stop(now + index * 0.13 + 0.18);
      });
    } catch (_) {}
  }

  function startTitleFlash(message = '[TIN NHẮN MỚI] HEM Gaming') {
    if (titleTimer) return;
    let alternate = false;
    titleTimer = window.setInterval(() => {
      document.title = alternate ? message : ORIGINAL_TITLE;
      alternate = !alternate;
    }, 750);
  }

  function stopTitleFlash() {
    if (titleTimer) window.clearInterval(titleTimer);
    titleTimer = null;
    document.title = ORIGINAL_TITLE;
  }

  function renderClients() {
    elements.clientCount.textContent = String(sessions.length);
    elements.chatCount.hidden = sessions.length === 0;
    elements.chatCount.textContent = String(sessions.length);
    elements.clientList.replaceChildren();
    if (sessions.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'booking-list-empty';
      empty.textContent = 'Chưa có khách nào nhắn tin.';
      elements.clientList.appendChild(empty);
      return;
    }

    sessions.forEach((session) => {
      const lastMessage = session.messages[session.messages.length - 1];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `client-item${session.clientId === activeClientId ? ' active' : ''}`;
      const top = document.createElement('span');
      top.className = 'client-top';
      const name = document.createElement('span');
      name.className = 'client-name';
      const online = document.createElement('span');
      online.className = `dot-online${session.online ? ' on' : ''}`;
      name.append(online, document.createTextNode(session.name));
      top.appendChild(name);
      if (session.needStaff) {
        const alert = document.createElement('span');
        alert.className = 'alert-tag';
        alert.textContent = 'Cần hỗ trợ';
        top.appendChild(alert);
      }
      const preview = document.createElement('span');
      preview.className = 'client-preview';
      preview.textContent = lastMessage?.text || 'Chưa có tin nhắn';
      button.append(top, preview);
      button.addEventListener('click', () => selectClient(session.clientId));
      elements.clientList.appendChild(button);
    });
  }

  function selectClient(clientId) {
    activeClientId = clientId;
    stopTitleFlash();
    renderClients();
    renderMessages();
    elements.replyInput.disabled = false;
    elements.sendBtn.disabled = false;
    elements.replyInput.focus();
  }

  function renderMessages() {
    const active = sessions.find((session) => session.clientId === activeClientId);
    if (!active) {
      elements.chatHeader.hidden = true;
      elements.chatEmptyHeading.hidden = false;
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      const title = document.createElement('strong');
      title.textContent = 'Chọn một cuộc trò chuyện';
      const description = document.createElement('span');
      description.textContent = 'Tin nhắn mới sẽ xuất hiện trong hộp thư.';
      empty.append(title, description);
      elements.messages.replaceChildren(empty);
      elements.replyInput.disabled = true;
      elements.sendBtn.disabled = true;
      return;
    }

    elements.chatEmptyHeading.hidden = true;
    elements.chatHeader.hidden = false;
    elements.activeName.textContent = `${active.name} (${active.online ? 'Đang online' : 'Ngoại tuyến'})`;
    elements.replyInput.disabled = false;
    elements.sendBtn.disabled = false;
    elements.messages.replaceChildren();
    active.messages.forEach((message) => {
      const bubble = document.createElement('div');
      bubble.className = `msg ${message.sender}`;
      const body = document.createElement('div');
      body.textContent = message.text;
      const meta = document.createElement('div');
      meta.className = 'msg-meta';
      const label = message.sender === 'client' ? 'Khách' : (message.sender === 'bot' ? 'Trợ lý' : 'Thu ngân');
      meta.textContent = `${label} · ${formatTime(message.timestamp)}`;
      bubble.append(body, meta);
      elements.messages.appendChild(bubble);
    });
    elements.messages.scrollTop = elements.messages.scrollHeight;
  }

  function attachSocketEvents() {
    socket.on('connect', () => {
      updateConnectionStatus('connected', 'Đã kết nối');
      socket.emit('join_admin');
      socket.emit('join_pc_viewers');
      socket.emit('join_pc_admin');
      loadFoodData();
      renderSelectedMachine();
    });
    socket.on('disconnect', () => {
      updateConnectionStatus('disconnected', 'Mất kết nối');
      pcAdminAuthenticated = false;
      clearPcAdminDetails();
      setText(elements.settingsAuth, 'Mất kết nối; sẽ xác thực lại phiên đăng nhập.');
      renderMachineAndSummary();
    });
    socket.on('connect_error', () => {
      updateConnectionStatus('disconnected', 'Không kết nối');
    });
    socket.on('admin_auth_error', () => {
      window.location.replace('/admin');
    });
    socket.on('sessions_update', (list) => {
      sessions = Array.isArray(list) ? list : [];
      if (!activeClientId && sessions.length > 0) activeClientId = sessions[0].clientId;
      renderClients();
      renderMessages();
    });
    socket.on('food_orders_update', (data) => {
      try {
        applyFoodOrderData(data, true);
      } catch (error) {
        console.error('Không thể cập nhật danh sách đơn F&B realtime:', error);
        setFeedback(elements.foodOrderFeedback, 'Không thể cập nhật danh sách order trực tiếp. Tải lại trang để đồng bộ.', true);
      }
    });
    socket.on('food_payment_notice', (notice) => {
      playNotificationSound('reconcile');
      startTitleFlash('[KHÁCH BÁO THANH TOÁN] HEM Gaming');
      showToast(
        notice?.paymentMethod === 'transfer' ? 'Khách báo đã chuyển khoản' : 'Khách báo đã thanh toán',
        `${notice?.reference || 'Đơn mới'} · ${formatCurrency(notice?.total || 0)}`
      );
    });
    socket.on('staff_alert', (alert) => {
      playNotificationSound('support');
      startTitleFlash();
      if (alert?.clientId && !activeClientId) activeClientId = alert.clientId;
    });
    socket.on('pcs_update', (list) => applyPcStates(list, false));
    socket.on('pcs_admin_update', (list) => applyPcStates(list, true));
    socket.on('pc_status_error', ({ message } = {}) => {
      pendingStatusChange = null;
      setFeedback(elements.statusFeedback, message || 'Không cập nhật được trạng thái máy.', true);
      showToast('Chưa đổi được trạng thái máy', message || 'Máy chủ chưa thể cập nhật trạng thái.', true);
      renderSelectedMachine();
    });
    socket.on('pc_admin_authenticated', () => {
      pcAdminAuthenticated = true;
      setText(elements.settingsAuth, 'Đã xác thực bằng phiên đăng nhập.');
      renderMachineAndSummary();
    });
    socket.on('pc_bookings_pending', (bookings) => {
      pendingPcBookings = Array.isArray(bookings) ? bookings : [];
      pendingPcBookings.forEach((booking) => bookingNotices.set(booking.id, booking));
      renderMachineAndSummary();
    });
    socket.on('pc_booking_notice', (notice) => {
      if (!notice?.id) return;
      if (!pendingPcBookings.some((booking) => booking.id === notice.id)) bookingNotices.set(notice.id, notice);
      renderMachineAndSummary();
      playNotificationSound('newOrder');
      startTitleFlash('[ĐẶT MÁY MỚI] HEM Gaming');
      showToast('Có yêu cầu đặt máy mới', `${machineLabel(notice.number)} · ${roomLabels[notice.room] || notice.room} · ${formatBookingArrival(notice.arrivalAt)}`);
    });
    socket.on('pc_booking_new', (booking) => {
      if (!booking?.id) return;
      bookingNotices.set(booking.id, booking);
      if (!pendingPcBookings.some((item) => item.id === booking.id)) pendingPcBookings.push(booking);
      renderMachineAndSummary();
    });
    socket.on('pc_booking_resolved', ({ id, status } = {}) => {
      const resolved = pendingPcBookings.find((booking) => booking.id === id);
      pendingPcBookings = pendingPcBookings.filter((booking) => booking.id !== id);
      bookingNotices.delete(id);
      renderMachineAndSummary();
      elements.verifyDigits.value = '';
      showToast(
        status === 'verified' ? 'Đã xác minh đặt máy' : 'Đã hủy yêu cầu đặt máy',
        status === 'verified' ? 'Khách đã được xác minh. Máy vẫn ở trạng thái đặt trước.' : 'Máy đã trả về trạng thái trống.'
      );
    });
  }

  elements.navItems.forEach((item) => item.addEventListener('click', () => setView(item.dataset.view)));
  elements.membersRefresh.addEventListener('click', loadFnetMembers);
  elements.foodHubMenuRefresh.addEventListener('click', loadFoodHubMenu);
  elements.foodHubMenuAdd.addEventListener('click', () => {
    setView('services');
    document.getElementById('service-add-product')?.click();
  });
  elements.foodHubOrders.addEventListener('click', (event) => {
    const button = event.target.closest('[data-food-hub-action]');
    if (button) handleFoodHubAction(button);
  });
  elements.foodHubMenu.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-food-hub-toggle-product]');
    if (!button) return;
    const product = foodHubCatalog.find((item) => item.id === button.dataset.foodHubToggleProduct);
    if (!product) return;
    button.disabled = true;
    try {
      await fetchAdminJson(`/api/admin/catalog/${encodeURIComponent(product.id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: product.name,
          category: product.category,
          description: product.description,
          price: product.price,
          icon: product.icon,
          imageUrl: product.imageUrl || '',
          type: product.type,
          enabled: !product.enabled,
          recipe: product.recipe || []
        })
      });
      setFeedback(
        elements.foodHubFeedback,
        product.enabled ? 'Đã đánh dấu món tạm ngừng bán.' : 'Đã mở bán món.',
        false
      );
      await loadFoodHubMenu();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể cập nhật trạng thái món.';
      console.error('Không thể thay đổi trạng thái món:', error);
      setFeedback(elements.foodHubFeedback, message, true);
      showToast('Chưa cập nhật được món', message, true);
      button.disabled = false;
    }
  });
  document.addEventListener('hem:business-catalog', (event) => {
    const products = Array.isArray(event.detail) ? event.detail : [];
    kitchenProductImages = new Map(products
      .filter((product) => typeof product.id === 'string' && typeof product.imageUrl === 'string' && product.imageUrl)
      .map((product) => [product.id, product.imageUrl]));
    foodHubCatalog = products;
    renderFoodHubMenu();
    renderActiveFoodOrders();
  });
  document.addEventListener('hem:business-inventory', (event) => {
    const items = Array.isArray(event.detail) ? event.detail : [];
    const nextUnavailableIds = new Set(items
      .filter((item) => !item.archived && Number(item.onHand) <= 0)
      .map((item) => item.id)
      .filter((id) => typeof id === 'string'));
    const hasNewOutOfStockItem = Array.from(nextUnavailableIds)
      .some((id) => !unavailableInventoryIds.has(id));
    if (hasInventorySnapshot && hasNewOutOfStockItem) playNotificationSound('outOfStock');
    unavailableInventoryIds = nextUnavailableIds;
    hasInventorySnapshot = true;
  });
  window.setInterval(updateKitchenElapsedTimers, 1000);

  document.addEventListener('hem:food-order-created', (event) => {
    if (event.detail?.id) applyFoodOrder(event.detail);
  });
  elements.foodPaymentRequests.addEventListener('click', async (event) => {
    const confirmButton = event.target.closest('[data-confirm-food-payment]');
    const cancelButton = event.target.closest('[data-cancel-food-payment]');
    const button = confirmButton || cancelButton;
    if (!button) return;
    if (cancelButton && !window.confirm('Hủy yêu cầu này? Nếu đã nhận tiền, hãy hoàn lại cho khách qua ngân hàng trước khi xác nhận.')) return;
    button.disabled = true;
    button.textContent = confirmButton ? 'Đang xác nhận...' : 'Đang hủy...';
    try {
      if (confirmButton) {
        const result = await fetchAdminJson(`/api/admin/food-payments/${encodeURIComponent(confirmButton.dataset.confirmFoodPayment)}/confirm`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({})
        });
        if (!result.order || !result.payment) throw new Error('Máy chủ chưa xác nhận thanh toán và tạo đơn.');
        const message = `Đã nhận tiền ${result.payment.reference}; đơn #${String(result.order.orderNumber).padStart(4, '0')} đã gửi tới bếp.`;
        setFeedback(elements.foodOrderFeedback, message, false);
        showToast('Đã xác nhận thanh toán', message);
        playNotificationSound('paymentSuccess');
        window.HemVoiceAlert?.enqueue(
          'paymentSuccess',
          `confirm-${result.payment.id}`,
          `Thanh toán thành công, đơn số ${result.order.orderNumber} đã gửi tới bếp.`
        );
      } else {
        const cancelId = cancelButton.dataset.cancelFoodPayment;
        await fetchAdminJson(`/api/admin/food-payments/${encodeURIComponent(cancelId)}/cancel`, { method: 'POST' });
        const message = 'Đã hủy yêu cầu thanh toán. Nếu tiền đã vào tài khoản, hãy hoàn lại thủ công cho khách.';
        setFeedback(elements.foodOrderFeedback, message, false);
        showToast('Đã hủy yêu cầu thanh toán', message);
        playNotificationSound('cancelled');
        window.HemVoiceAlert?.enqueue(
          'cancelled',
          `cancel-${cancelId}`,
          'Đã hủy yêu cầu thanh toán.'
        );
      }
      await loadFoodData();
    } catch (error) {
      console.error(confirmButton ? 'Không thể đối soát thanh toán F&B:' : 'Không thể hủy yêu cầu thanh toán F&B:', error);
      const message = error instanceof Error ? error.message : 'Không thể cập nhật yêu cầu thanh toán.';
      setFeedback(elements.foodOrderFeedback, message, true);
      showToast(confirmButton ? 'Chưa xác nhận được thanh toán' : 'Chưa hủy được yêu cầu', message, true);
      button.disabled = false;
      if (confirmButton) {
        button.textContent = confirmButton.dataset.label || '✓ Đã nhận tiền';
      } else {
        button.textContent = '✕ Từ chối';
      }
    }
  });
  elements.kitchenWorkspace.addEventListener('click', async (event) => {
    const filterButton = event.target.closest('[data-kitchen-filter]');
    if (filterButton) {
      activeKitchenFilter = filterButton.dataset.kitchenFilter;
      selectedKitchenOrderId = null;
      renderActiveFoodOrders();
      return;
    }

    const closeDetailsButton = event.target.closest('[data-close-kitchen-details]');
    if (closeDetailsButton) {
      selectedKitchenOrderId = null;
      elements.kitchenWorkspace.querySelectorAll('[data-select-kitchen-order]').forEach((button) => {
        button.setAttribute('aria-pressed', 'false');
        button.closest('.kitchen-order-row')?.classList.remove('is-selected');
      });
      renderKitchenOrderDetails();
      return;
    }

    const selectButton = event.target.closest('[data-select-kitchen-order]');
    if (selectButton) {
      selectedKitchenOrderId = selectButton.dataset.selectKitchenOrder;
      elements.kitchenWorkspace.querySelectorAll('[data-select-kitchen-order]').forEach((button) => {
        const selected = button.dataset.selectKitchenOrder === selectedKitchenOrderId;
        button.setAttribute('aria-pressed', String(selected));
        button.closest('.kitchen-order-row')?.classList.toggle('is-selected', selected);
      });
      renderKitchenOrderDetails();
      return;
    }

    const readyButton = event.target.closest('[data-ready-food-order]');
    if (readyButton) {
      readyButton.disabled = true;
      readyButton.textContent = 'Đang cập nhật...';
      try {
        const orderId = readyButton.dataset.readyFoodOrder;
        const itemId = readyButton.dataset.foodItemId;
        const order = activeFoodOrders.find((item) => item.id === orderId);
        const itemName = order?.items.find((item) => item.id === itemId)?.name || 'Món ăn';
        const result = await fetchAdminJson(`/api/admin/food-orders/${encodeURIComponent(orderId)}/ready`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ itemIds: [itemId] })
        });
        if (!result.order) throw new Error('Máy chủ chưa cập nhật món.');
        applyFoodOrder(result.order);
        showToast('Món đã làm xong', `${itemName} · Chờ thu ngân gửi tới máy.`);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Không thể cập nhật món.';
        showToast('Chưa cập nhật được món', message, true);
        readyButton.disabled = false;
        readyButton.textContent = 'Đánh dấu xong';
      }
      return;
    }

    const deliverButton = event.target.closest('[data-deliver-food-order]');
    const cancelButton = event.target.closest('[data-cancel-food-order]');
    const button = deliverButton || cancelButton;
    if (!button) return;
    const orderId = deliverButton?.dataset.deliverFoodOrder || cancelButton.dataset.cancelFoodOrder;
    if (cancelButton && !window.confirm('Hủy đơn đang chờ này?')) return;
    button.disabled = true;
    const originalText = cancelButton ? 'Hủy đơn' : button.textContent;
    button.textContent = cancelButton ? 'Đang hủy...' : 'Đang gửi...';
    try {
      let result;
      if (cancelButton) {
        result = await fetchAdminJson(`/api/admin/food-orders/${encodeURIComponent(orderId)}/cancel`, { method: 'POST' });
      } else {
        const order = activeFoodOrders.find((item) => item.id === orderId);
        const deliveredItemIds = new Set(order?.deliveredItemIds || []);
        const itemIds = (order?.readyItemIds || []).filter((id) => !deliveredItemIds.has(id));
        result = await fetchAdminJson(`/api/admin/food-orders/${encodeURIComponent(orderId)}/deliver`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ itemIds })
        });
      }
      if (!result.order) throw new Error('Máy chủ chưa xác nhận thay đổi đơn.');
      applyFoodOrder(result.order);
      if (cancelButton) {
        const message = `Đã hủy order #${String(result.order.orderNumber).padStart(4, '0')}.`;
        setFeedback(elements.foodOrderFeedback, message, false);
        showToast('Đã hủy order', message);
        playNotificationSound('cancelled');
      } else {
        const deliveredNames = result.deliveryBatch.itemIds.map((id) =>
          result.order.items.find((item) => item.id === id)?.name).filter(Boolean);
        const message = `Order #${String(result.order.orderNumber).padStart(4, '0')} · ${deliveredNames.join(', ')} → Máy ${String(result.order.pcNumber).padStart(2, '0')}.`;
        setFeedback(elements.foodOrderFeedback, message, false);
        showToast(
          result.order.status === 'completed' ? 'Đã gửi đủ món tới máy' : 'Đã gửi món tới máy',
          message
        );
      }
    } catch (error) {
      console.error('Không thể cập nhật order F&B:', error);
      const message = error instanceof Error ? error.message : 'Không thể cập nhật order. Thử lại sau.';
      showToast(cancelButton ? 'Chưa hủy được order' : 'Chưa gửi được món', message, true);
      button.disabled = false;
      button.textContent = originalText;
    }
  });
  elements.foodSalesOrders.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-refund-food-order]');
    if (!button || !window.confirm('Hoàn tiền đơn này và trả nguyên liệu về kho?')) return;
    button.disabled = true;
    button.textContent = 'Đang hoàn...';
    try {
      const orderId = button.dataset.refundFoodOrder;
      const result = await fetchAdminJson(`/api/admin/food-orders/${encodeURIComponent(orderId)}/refund`, { method: 'POST' });
      applyFoodOrder(result.order);
      const message = `Đã hoàn tiền đơn #${String(result.order.orderNumber).padStart(4, '0')} và ghi nhận hoàn kho.`;
      setFeedback(elements.foodOrderFeedback, message, false);
      showToast('Đã hoàn tiền đơn', message);
      await loadFoodData();
    } catch (error) {
      console.error('Không thể hoàn tiền order F&B:', error);
      const message = error instanceof Error ? error.message : 'Không thể hoàn tiền đơn.';
      setFeedback(elements.foodOrderFeedback, message, true);
      showToast('Chưa hoàn tiền được', message, true);
      button.disabled = false;
      button.textContent = 'Hoàn tiền';
    }
  });
  elements.machineBookingViewAll.addEventListener('click', () => setView('bookings'));
  elements.bookingQuickBook.addEventListener('click', () => {
    setView('map');
    const machine = pcStates.find((pc) => pc.status === 'available') || pcStates[0];
    if (machine) selectMachine(machine.number);
  });
  elements.bookingDateFilter.addEventListener('change', () => {
    activeBookingZone = 'all';
    renderBookingListView();
  });
  elements.bookingDateToday.addEventListener('click', () => {
    elements.bookingDateFilter.value = formatBookingDateKey(Date.now());
    activeBookingZone = 'all';
    renderBookingListView();
  });
  elements.bookingDateAll.addEventListener('click', () => {
    elements.bookingDateFilter.value = '';
    activeBookingZone = 'all';
    renderBookingListView();
  });
  elements.bookingZoneFilters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-booking-zone]');
    if (!button) return;
    activeBookingZone = button.dataset.bookingZone;
    renderBookingListView();
  });
  elements.zoneFilters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-zone]');
    if (button) {
      activeZone = button.dataset.zone;
      document.querySelectorAll('[data-zone]').forEach((filter) => {
        const active = filter === button;
        filter.classList.toggle('is-active', active);
        filter.setAttribute('aria-pressed', String(active));
      });
      renderMachineGrid();
    }
  });
  elements.search.addEventListener('input', () => {
    const transactionPanel = elements.viewPanels.find((panel) => panel.dataset.viewPanel === 'transactions');
    if (transactionPanel && !transactionPanel.hidden) {
      document.dispatchEvent(new CustomEvent('hem:transaction-search', { detail: elements.search.value }));
      return;
    }
    const membersPanel = elements.viewPanels.find((panel) => panel.dataset.viewPanel === 'members');
    if (membersPanel && !membersPanel.hidden) {
      renderFnetMembers();
      return;
    }
    searchQuery = elements.search.value.trim().toLocaleLowerCase('vi');
    if (!document.querySelector('[data-view-panel="map"]').hidden) {
      renderMachineGrid();
      return;
    }
    setView('map');
    renderMachineGrid();
  });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      const transactionPanel = elements.viewPanels.find((panel) => panel.dataset.viewPanel === 'transactions');
      const membersPanel = elements.viewPanels.find((panel) => panel.dataset.viewPanel === 'members');
      if ((!transactionPanel || transactionPanel.hidden) && (!membersPanel || membersPanel.hidden)) setView('map');
      elements.search.focus();
    }
  });

  elements.statusSelect.addEventListener('change', () => {
    const selected = machineByNumber(selectedPcNumber);
    elements.statusSave.disabled = !pcAdminAuthenticated || !socket?.connected ||
      elements.statusSelect.value === selected?.status;
  });
  elements.statusSave.addEventListener('click', () => {
    const selected = machineByNumber(selectedPcNumber);
    if (!selected || !pcAdminAuthenticated || !socket?.connected) {
      const message = 'Đăng nhập thu ngân và kết nối máy chủ để đổi trạng thái.';
      setFeedback(elements.statusFeedback, message, true);
      showToast('Chưa đổi được trạng thái máy', message, true);
      return;
    }
    const status = elements.statusSelect.value;
    if (status === selected.status) return;
    pendingStatusChange = { number: selected.number, status };
    elements.statusSave.disabled = true;
    setFeedback(elements.statusFeedback, 'Đang lưu trạng thái máy...', false);
    socket.emit('set_pc_status', { number: selected.number, status });
    window.setTimeout(() => {
      if (pendingStatusChange?.number === selected.number) {
        const timedOutChange = pendingStatusChange;
        pendingStatusChange = null;
        renderSelectedMachine();
        const message = 'Máy chủ chưa xác nhận thay đổi. Thử lại sau.';
        setFeedback(elements.statusFeedback, message, true);
        showToast(
          'Chưa đổi được trạng thái máy',
          `${machineLabel(timedOutChange.number)} · ${message}`,
          true
        );
      }
    }, 4500);
  });

  elements.machineSelectionToggle.addEventListener('click', () => {
    machineSelectionMode = !machineSelectionMode;
    selectedMachineNumbers.clear();
    renderMachineGrid();
    renderSelectedMachine();
  });
  elements.machineSelectionDone.addEventListener('click', () => {
    machineSelectionMode = false;
    selectedMachineNumbers.clear();
    renderMachineGrid();
    renderSelectedMachine();
  });
  elements.machineSelectVisible.addEventListener('click', () => {
    pcStates.filter(matchesMachine).forEach((pc) => selectedMachineNumbers.add(pc.number));
    renderMachineGrid();
  });
  elements.machineClearSelection.addEventListener('click', () => {
    selectedMachineNumbers.clear();
    renderMachineGrid();
  });
  elements.machineBulkApply.addEventListener('click', async () => {
    if (!pcAdminAuthenticated || !socket?.connected || isApplyingBulkStatus) {
      showToast('Chưa thể đổi trạng thái', 'Kết nối máy chủ để tiếp tục.', true);
      return;
    }
    const status = elements.machineBulkStatus.value;
    const numbers = Array.from(selectedMachineNumbers).sort((a, b) => a - b);
    const updates = numbers
      .map((number) => machineByNumber(number))
      .filter((pc) => pc && pc.status !== status);
    if (updates.length === 0) {
      showToast('Trạng thái đã đúng rồi', 'Các máy đã chọn đang ở trạng thái này.');
      return;
    }

    isApplyingBulkStatus = true;
    updateBulkControls();
    const updated = [];
    const failed = [];
    for (const pc of updates) {
      const result = await new Promise((resolve) => {
        let settled = false;
        const timer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          resolve({ ok: false, error: 'Hết thời gian chờ máy chủ.' });
        }, 6000);
        socket.emit('set_pc_status', { number: pc.number, status }, (response) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve(response);
        });
      });
      if (result?.ok) updated.push(pc.number);
      else failed.push({ number: pc.number, error: result?.error || 'Máy chủ chưa xác nhận.' });
    }
    isApplyingBulkStatus = false;
    machineSelectionMode = false;
    selectedMachineNumbers.clear();
    renderMachineGrid();
    renderSelectedMachine();
    if (updated.length > 0) {
      showToast(
        'Đã đổi trạng thái nhiều máy',
        `${updated.length} máy → ${statusLabels[status]}${failed.length ? ` · ${failed.length} máy chưa đổi (${machineLabel(failed[0].number)}: ${failed[0].error})` : ''}`,
        failed.length > 0
      );
    } else {
      showToast(
        'Chưa đổi được trạng thái máy',
        failed[0] ? `${machineLabel(failed[0].number)} · ${failed[0].error}` : 'Máy chủ chưa xác nhận thay đổi.',
        true
      );
    }
  });

  elements.bookingForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const selected = machineByNumber(selectedPcNumber);
    if (!selected || selected.status !== 'available') {
      setFeedback(elements.bookingFeedback, 'Máy này không còn trống. Chọn máy khác.', true);
      return;
    }
    if (!pcAdminAuthenticated || !socket?.connected) {
      setFeedback(elements.bookingFeedback, 'Kết nối máy chủ để tiếp tục đặt máy.', true);
      return;
    }
    const name = elements.bookingName.value.trim();
    const phone = elements.bookingPhone.value.trim();
    if (!name) {
      setFeedback(elements.bookingFeedback, 'Nhập tên khách.', true);
      return;
    }

    elements.bookingSubmit.disabled = true;
    elements.bookingSubmit.querySelector('span').textContent = 'Đang gửi yêu cầu...';
    setFeedback(elements.bookingFeedback, '', false);
    socket.timeout(5000).emit('request_pc_booking', {
      number: selected.number,
      name,
      phone,
      room: elements.bookingRoom.value
    }, (timeoutError, result) => {
      elements.bookingSubmit.querySelector('span').textContent = 'Xác nhận đặt máy';
      elements.bookingSubmit.disabled = !pcAdminAuthenticated || !socket.connected;
      if (timeoutError || !result?.ok) {
        setFeedback(elements.bookingFeedback, result?.error || 'Máy chủ chưa phản hồi. Thông tin vẫn được giữ lại.', true);
        return;
      }
      elements.bookingName.value = '';
      elements.bookingPhone.value = '';
      setFeedback(elements.bookingFeedback, phone
        ? 'Đã gửi yêu cầu. Thu ngân cần xác minh 3 số cuối điện thoại.'
        : 'Đã gửi yêu cầu. Thu ngân có thể xác nhận trực tiếp với khách.', false);
      renderMachineAndSummary();
    });
  });

  elements.verifyForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const booking = pendingPcBookings.find((item) => item.id === activeBookingId);
    if (!booking || !pcAdminAuthenticated || !socket?.connected) {
      setFeedback(elements.verifyFeedback, 'Kết nối máy chủ để tiếp tục xác minh.', true);
      return;
    }
    const submit = elements.verifyForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    socket.timeout(5000).emit('verify_pc_booking', {
      id: booking.id,
      lastThreeDigits: elements.verifyDigits.value
    }, (timeoutError, result) => {
      submit.disabled = !pcAdminAuthenticated || !socket.connected;
      if (timeoutError || !result?.ok) {
        setFeedback(elements.verifyFeedback, result?.error || 'Máy chủ chưa phản hồi. Thử lại sau.', true);
        return;
      }
      elements.verifyDigits.value = '';
      setFeedback(
        elements.verifyFeedback,
        booking.phoneProvided ? 'Đã xác minh số điện thoại của khách.' : 'Đã xác nhận khách trực tiếp.',
        false
      );
    });
  });

  elements.bookingCancel.addEventListener('click', () => {
    const booking = pendingPcBookings.find((item) => item.id === activeBookingId);
    if (!booking || !pcAdminAuthenticated || !socket?.connected) return;
    elements.bookingCancel.disabled = true;
    socket.timeout(5000).emit('cancel_pc_booking', { id: booking.id }, (timeoutError, result) => {
      elements.bookingCancel.disabled = !pcAdminAuthenticated || !socket.connected;
      if (timeoutError || !result?.ok) setFeedback(elements.verifyFeedback, result?.error || 'Không thể hủy yêu cầu lúc này.', true);
    });
  });

  elements.logoutButton.addEventListener('click', async () => {
    elements.logoutButton.disabled = true;
    try {
      const response = await fetch('/admin/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Không thể kết thúc phiên đăng nhập. Vui lòng thử lại.');
      window.location.replace('/admin');
    } catch (error) {
      showToast('Chưa thể đăng xuất', error instanceof Error ? error.message : 'Máy chủ chưa phản hồi.', true);
      elements.logoutButton.disabled = false;
    }
  });
  elements.soundToggle.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    elements.soundToggle.setAttribute('aria-pressed', String(soundEnabled));
    if (soundEnabled) {
      playBeep();
      if (reconciliationPaymentIds.size > 0) playNotificationSound('reconcile');
    } else {
      soundQueue = [];
      activeNotificationSound?.audio.pause();
      activeNotificationSound = null;
    }
  });

  window.addEventListener('focus', stopTitleFlash);

  elements.replyForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = elements.replyInput.value.trim();
    if (!text || !activeClientId || !socket?.connected) return;
    socket.emit('admin_reply', { clientId: activeClientId, text });
    elements.replyInput.value = '';
    stopTitleFlash();
  });
  elements.resolveBtn.addEventListener('click', () => {
    if (!activeClientId || !socket?.connected) return;
    socket.emit('mark_resolved', { clientId: activeClientId });
    stopTitleFlash();
  });

  const HemVoiceAlert = (() => {
    const STORAGE_KEY = 'hem_voice_settings_v1';
    const ROLE_PERMISSIONS = {
      cashier: ['reconcile', 'paymentSuccess', 'cancelled', 'support'],
      kitchen: ['newOrder', 'cancelled'],
      manager: ['newOrder', 'reconcile', 'paymentSuccess', 'cancelled', 'support']
    };

    const defaults = {
      enabled: true,
      role: 'cashier',
      volume: 0.9,
      rate: 1.05,
      voiceURI: '',
      events: {
        newOrder: true,
        reconcile: true,
        paymentSuccess: true,
        cancelled: true,
        support: true
      }
    };

    let settings = { ...defaults, events: { ...defaults.events } };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        settings = {
          ...defaults,
          ...saved,
          events: { ...defaults.events, ...(saved.events || {}) }
        };
      }
    } catch {
      // Ignore storage errors
    }

    const queue = [];
    const spokenEventIds = new Set();
    let isSpeaking = false;
    let lastSpokenText = '';

    function saveSettings() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      } catch {
        // Ignore storage errors
      }
    }

    function updateUiStatus() {
      const badge = document.getElementById('voice-queue-badge');
      if (badge) badge.textContent = `Hàng đợi: ${queue.length + (isSpeaking ? 1 : 0)}`;
      const lastEl = document.getElementById('voice-last-spoken');
      if (lastEl && lastSpokenText) lastEl.textContent = `Vừa đọc: "${lastSpokenText}"`;
    }

    function pickVoice() {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
      const voices = window.speechSynthesis.getVoices() || [];
      if (settings.voiceURI) {
        const matched = voices.find((v) => v.voiceURI === settings.voiceURI);
        if (matched) return matched;
      }
      return voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('vi')) || voices[0] || null;
    }

    function processQueue() {
      if (isSpeaking || queue.length === 0) {
        updateUiStatus();
        return;
      }
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        queue.length = 0;
        updateUiStatus();
        return;
      }
      const nextText = queue.shift();
      isSpeaking = true;
      lastSpokenText = nextText;
      updateUiStatus();

      const utter = new SpeechSynthesisUtterance(nextText);
      const voice = pickVoice();
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang || 'vi-VN';
      utter.volume = Math.max(0, Math.min(1, Number(settings.volume) || 0.9));
      utter.rate = Math.max(0.8, Math.min(1.4, Number(settings.rate) || 1.05));

      const done = () => {
        isSpeaking = false;
        processQueue();
      };
      utter.onend = done;
      utter.onerror = done;
      try {
        window.speechSynthesis.speak(utter);
      } catch {
        done();
      }
    }

    function enqueue(eventType, eventId, text) {
      if (!settings.enabled || !text) return;
      const allowedForRole = ROLE_PERMISSIONS[settings.role] || ROLE_PERMISSIONS.cashier;
      if (!allowedForRole.includes(eventType)) return;
      if (!settings.events[eventType]) return;

      if (eventId) {
        const key = `${eventType}:${eventId}`;
        if (spokenEventIds.has(key)) return;
        spokenEventIds.add(key);
        if (spokenEventIds.size > 300) {
          const first = spokenEventIds.values().next().value;
          spokenEventIds.delete(first);
        }
      }
      queue.push(text);
      processQueue();
    }

    function speakDirect(text) {
      if (!text) return;
      queue.push(text);
      processQueue();
    }

    function populateVoices() {
      const select = document.getElementById('voice-select');
      if (!select || !('speechSynthesis' in window)) return;
      const voices = window.speechSynthesis.getVoices() || [];
      select.replaceChildren();
      if (voices.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Giọng mặc định hệ thống (vi-VN)';
        select.appendChild(opt);
        return;
      }
      const sorted = [...voices].sort((a, b) => {
        const aVi = (a.lang || '').toLowerCase().startsWith('vi') ? 0 : 1;
        const bVi = (b.lang || '').toLowerCase().startsWith('vi') ? 0 : 1;
        return aVi - bVi;
      });
      sorted.forEach((v) => {
        const opt = document.createElement('option');
        opt.value = v.voiceURI;
        opt.textContent = `${v.name} (${v.lang})`;
        select.appendChild(opt);
      });
      if (settings.voiceURI && sorted.some((v) => v.voiceURI === settings.voiceURI)) {
        select.value = settings.voiceURI;
      } else {
        const defaultVi = sorted.find((v) => (v.lang || '').toLowerCase().startsWith('vi'));
        if (defaultVi) {
          select.value = defaultVi.voiceURI;
          settings.voiceURI = defaultVi.voiceURI;
        }
      }
    }

    function initUi() {
      const enabledEl = document.getElementById('voice-enabled');
      const volumeEl = document.getElementById('voice-volume');
      const volumeLabel = document.getElementById('voice-volume-label');
      const rateEl = document.getElementById('voice-rate');
      const rateLabel = document.getElementById('voice-rate-label');
      const voiceSelect = document.getElementById('voice-select');
      const testBtn = document.getElementById('voice-test-btn');
      const repeatBtn = document.getElementById('voice-repeat-btn');

      if (enabledEl) {
        enabledEl.checked = Boolean(settings.enabled);
        enabledEl.addEventListener('change', () => {
          settings.enabled = enabledEl.checked;
          if (!settings.enabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
          saveSettings();
        });
      }

      document.querySelectorAll('input[name="voice-role"]').forEach((radio) => {
        radio.checked = radio.value === settings.role;
        radio.addEventListener('change', () => {
          if (radio.checked) {
            settings.role = radio.value;
            saveSettings();
          }
        });
      });

      if (volumeEl) {
        volumeEl.value = String(settings.volume);
        if (volumeLabel) volumeLabel.textContent = `${Math.round(settings.volume * 100)}%`;
        volumeEl.addEventListener('input', () => {
          settings.volume = Number(volumeEl.value);
          if (volumeLabel) volumeLabel.textContent = `${Math.round(settings.volume * 100)}%`;
          saveSettings();
        });
      }

      if (rateEl) {
        rateEl.value = String(settings.rate);
        if (rateLabel) rateLabel.textContent = `${settings.rate}x`;
        rateEl.addEventListener('input', () => {
          settings.rate = Number(rateEl.value);
          if (rateLabel) rateLabel.textContent = `${settings.rate}x`;
          saveSettings();
        });
      }

      if (voiceSelect) {
        populateVoices();
        if ('speechSynthesis' in window) {
          window.speechSynthesis.onvoiceschanged = populateVoices;
        }
        voiceSelect.addEventListener('change', () => {
          settings.voiceURI = voiceSelect.value;
          saveSettings();
        });
      }

      document.querySelectorAll('[data-voice-event]').forEach((cb) => {
        const key = cb.dataset.voiceEvent;
        cb.checked = Boolean(settings.events[key]);
        cb.addEventListener('change', () => {
          settings.events[key] = cb.checked;
          saveSettings();
        });
      });

      testBtn?.addEventListener('click', () => {
        speakDirect('Xin chào! Hệ thống thông báo giọng nói Hẻm P O S đang hoạt động. Máy 15 vừa gọi 1 Mì tôm trứng và 1 Pepsi.');
      });

      repeatBtn?.addEventListener('click', () => {
        if (lastSpokenText) speakDirect(lastSpokenText);
        else speakDirect('Chưa có thông báo nào được đọc trong phiên này.');
      });
    }

    initUi();
    return { enqueue, speakDirect };
  })();
  window.HemVoiceAlert = HemVoiceAlert;

  renderTransactions();
  renderMachineAndSummary();
  loadFoodData();
  loadAdminIdentity();
  updateClock();
  window.setInterval(updateClock, 1000);
  updateConnectionStatus('connecting', 'Đang kết nối');

  const socketScript = document.createElement('script');
  socketScript.src = `${serverUrl}/socket.io/socket.io.js`;
  socketScript.onload = () => {
    if (typeof window.io !== 'function') {
      updateConnectionStatus('disconnected', 'Không tải được dịch vụ realtime');
      return;
    }
    socket = window.io(serverUrl);
    attachSocketEvents();
  };
  socketScript.onerror = () => updateConnectionStatus('disconnected', 'Không tải được dịch vụ realtime');
  document.head.appendChild(socketScript);
})();
