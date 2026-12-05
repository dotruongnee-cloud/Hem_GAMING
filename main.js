// ==== main.js ====
// Extracted, cleaned-up application logic for HEM GAMING
import { PcMapService } from './pc-map-service.js';

/* ---------- 1. Conditional polyfills ---------- */
if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
}

if (!('closedBy' in HTMLDialogElement.prototype)) {
  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e, dialog); });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) dialog.close();
    });
  });
}

/* ---------- 2. Toast helper ---------- */
const toastEl = document.getElementById('toast');
let toastTimer;

export function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.remove('opacity-0');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('opacity-0'), 2600);
}

/* ---------- 3. Responsive navbar (inline <-> popover) ---------- */
function setupNavLayout() {
  const header = document.getElementById('site-header');
  const inner = header?.querySelector('.header-inner');
  const menu = document.getElementById('site-menu');
  if (!header || !inner || !menu) return;

  let updateFrame = 0;
  const update = () => {
    const wasOpen = menu.matches(':popover-open');
    header.classList.add('is-measuring', 'is-wide');
    menu.removeAttribute('popover');
    const fits = inner.scrollWidth <= inner.clientWidth;

    if (!fits) {
      header.classList.remove('is-wide');
      menu.setAttribute('popover', 'auto');
      if (wasOpen && typeof menu.showPopover === 'function') {
        try { menu.showPopover(); } catch {}
      }
    } else {
      menu.removeAttribute('popover');
      if (wasOpen && typeof menu.hidePopover === 'function') {
        try { menu.hidePopover(); } catch {}
      }
    }
    requestAnimationFrame(() => header.classList.remove('is-measuring'));
  };

  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(update);
    ro.observe(header);
  }
  cancelAnimationFrame(updateFrame);
  updateFrame = requestAnimationFrame(update);

  menu.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      if (!header.classList.contains('is-wide') && typeof menu.hidePopover === 'function') {
        try { menu.hidePopover(); } catch {}
      }
    });
  });
}
/* ---------- 4. Sơ đồ phòng máy ---------- */
function setupRoomMap() {
  const map = document.querySelector('.room-map');
  if (!map) return;

  const apiOrigin = (window.HEM_API_ORIGIN || window.location.origin).replace(/\/+$/, '');
  const service = new PcMapService(apiOrigin);
  const seatsLayer = document.getElementById('room-map-seats');
  const svg = document.getElementById('room-map-svg');
  const detail = document.getElementById('room-machine-detail');
  const selectionLabel = document.getElementById('room-selection');
  const bookButton = document.getElementById('room-book-button');
  const detailAction = document.getElementById('room-detail-action');
  const machines = new Map();
  const seatElements = new Map();
  let selectedNumber = null;
  let detailNumber = null;
  let activeFilter = 'all';

  const statusLabels = {
    available: 'Sẵn sàng',
    occupied: 'Đang dùng',
    reserved: 'Đặt trước',
    maintenance: 'Bảo trì',
    loading: 'Đang tải'
  };
  const zoneDetails = {
    regular: { label: 'Dàn Thường', apiLabel: 'Dàn Thường', price: 10000, rig: 'Dàn Thường (10.000đ/h - i5-12100F / GTX 1660 Super)' },
    vip: { label: 'Dàn VIP', apiLabel: 'Dàn VIP', price: 10000, rig: 'Dàn VIP (10.000đ/h - i5-12400F / GTX 1660 Super)' },
    competition: { label: 'Dàn Thi Đấu', apiLabel: 'Dàn Thi Đấu', price: 10000, rig: 'Dàn Thi Đấu (10.000đ/h - i5-12400F / RTX 3050)' }
  };
  const regularSeats = [14, 13, 1, 2, 3, 4, 5, 11, 12, 6, 7, 8, 9, 10];
  const vipGroupOne = [18, 17, 16, 15];
  const vipGroupTwo = [19, 20, 21, 22];
  const vipGroupThree = [26, 30, 25, 29, 24, 28, 23, 27];
  const competitionSeats = Array.from({ length: 10 }, (_value, index) => index + 31);

  function svgElement(tag, attributes = {}) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value)));
    return element;
  }

  function addSeat(number, zoneKey, x, y) {
    const numberText = String(number).padStart(2, '0');
    const group = svgElement('g', {
      class: `floor-seat floor-seat--${zoneKey} is-loading`,
      'data-pc-number': numberText,
      'data-zone': zoneKey,
      role: 'button',
      tabindex: '0',
      'aria-pressed': 'false',
      'aria-label': `Máy ${numberText}, ${zoneDetails[zoneKey].label}, đang tải trạng thái`
    });
    group.append(
      svgElement('rect', { class: 'floor-seat__chair', x: x + 20, y, width: 28, height: 10, rx: 4 }),
      svgElement('rect', { class: 'floor-seat__body', x, y: y + 8, width: 68, height: 40, rx: 4 }),
      svgElement('rect', { class: 'floor-seat__zone-mark', x: x + 2, y: y + 10, width: 3, height: 36, rx: 1.5 }),
      svgElement('circle', { class: 'floor-seat__status-dot', cx: x + 58, cy: y + 16, r: 3 }),
      svgElement('text', { class: 'floor-seat__number', x: x + 34, y: y + 33, 'text-anchor': 'middle' }),
      svgElement('path', { class: 'floor-seat__stand', d: `M${x + 25} ${y + 49}h18m-9 0v5m-8 0h16` })
    );
    group.querySelector('.floor-seat__number').textContent = `MÁY ${numberText}`;
    const title = svgElement('title');
    title.textContent = `Máy ${numberText} · ${zoneDetails[zoneKey].label} · 10.000đ/giờ · Đang tải`;
    group.prepend(title);
    group.addEventListener('click', () => showDetails(number));
    group.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        showDetails(number);
      }
    });
    seatsLayer.appendChild(group);
    seatElements.set(number, group);
  }

  regularSeats.forEach((number, index) => addSeat(number, 'regular', 70 + (index % 7) * 70, 426 + Math.floor(index / 7) * 91));
  vipGroupOne.forEach((number, index) => addSeat(number, 'vip', 80 + index * 74, 120));
  vipGroupTwo.forEach((number, index) => addSeat(number, 'vip', 624 + index * 78, 120));
  vipGroupThree.forEach((number, index) => addSeat(number, 'vip', 1008 + (index % 2) * 76, 112 + Math.floor(index / 2) * 59));
  competitionSeats.forEach((number, index) => addSeat(number, 'competition', 610 + (index % 5) * 112, 518 + Math.floor(index / 5) * 76));

  function updateCounters() {
    const counts = { available: 0, occupied: 0, reserved: 0, maintenance: 0 };
    machines.forEach((machine) => { if (Object.hasOwn(counts, machine.status)) counts[machine.status] += 1; });
    document.getElementById('pc-count-total').textContent = '40';
    document.getElementById('pc-count-available').textContent = String(counts.available);
    document.getElementById('pc-count-occupied').textContent = String(counts.occupied);
    document.getElementById('pc-count-reserved').textContent = String(counts.reserved);
    document.getElementById('pc-count-maintenance').textContent = String(counts.maintenance);
  }

  function updateFilter() {
    seatElements.forEach((seat, number) => {
      const machine = machines.get(number);
      const zoneMatches = activeFilter === 'all' ||
        (activeFilter === 'regular' && number <= 14) ||
        (activeFilter === 'vip' && number >= 15 && number <= 30) ||
        (activeFilter === 'competition' && number >= 31) ||
        (activeFilter === 'available' && machine?.status === 'available');
      seat.style.display = zoneMatches ? '' : 'none';
    });
  }

  function renderSelection() {
    const selected = machines.get(selectedNumber);
    if (!selected || selected.status !== 'available') {
      selectedNumber = null;
      if (selectionLabel) selectionLabel.textContent = machines.size ? 'Chọn một máy còn trống để gửi yêu cầu đặt chỗ.' : 'Đang tải trạng thái máy…';
      if (bookButton) bookButton.disabled = true;
    } else {
      const zone = zoneDetails[selected.zoneKey];
      if (selectionLabel) selectionLabel.textContent = `Đã chọn Máy ${String(selectedNumber).padStart(2, '0')} · ${zone.label} · ${zone.price.toLocaleString('vi-VN')}đ/giờ. Thu ngân sẽ xác nhận yêu cầu.`;
      if (bookButton) bookButton.disabled = false;
    }
    seatElements.forEach((seat, number) => {
      const isSelected = number === selectedNumber;
      seat.classList.toggle('is-selected', isSelected);
      seat.setAttribute('aria-pressed', String(isSelected));
    });
  }

  function showDetails(number) {
    const machine = machines.get(number);
    const seat = seatElements.get(number);
    if (!machine || !seat || !detail) return;
    detailNumber = number;
    const zone = zoneDetails[machine.zoneKey];
    document.getElementById('room-detail-number').textContent = `Máy ${String(number).padStart(2, '0')}`;
    document.getElementById('room-detail-zone').textContent = zone.label;
    document.getElementById('room-detail-status').textContent = statusLabels[machine.status];
    document.getElementById('room-detail-status').dataset.status = machine.status;
    document.getElementById('room-detail-price').textContent = `${zone.price.toLocaleString('vi-VN')}đ/giờ`;
    const note = document.getElementById('room-detail-note');
    const action = machine.status === 'available'
      ? (selectedNumber === number ? 'Bỏ chọn máy này' : 'Chọn máy này')
      : 'Không thể chọn máy này';
    note.textContent = machine.status === 'available'
      ? 'Máy đang sẵn sàng. Gửi yêu cầu đặt chỗ để thu ngân xác nhận.'
      : machine.status === 'reserved'
        ? 'Máy đang có yêu cầu đặt chỗ chờ thu ngân xác nhận.'
        : machine.status === 'occupied'
          ? 'Máy đang được sử dụng và chưa thể đặt.'
          : 'Máy đang bảo trì và chưa thể đặt.';
    detailAction.textContent = action;
    detailAction.disabled = machine.status !== 'available';
    detail.hidden = false;
  }

  function applyPcStatus(pc) {
    const number = Number(pc.number);
    const seat = seatElements.get(number);
    if (!seat) return;
    const status = statusLabels[pc.status] && pc.status !== 'loading' ? pc.status : 'maintenance';
    const zoneKey = number <= 14 ? 'regular' : number <= 30 ? 'vip' : 'competition';
    const machine = { number, status, zoneKey, updatedAt: Number(pc.updatedAt) || 0 };
    machines.set(number, machine);
    seat.classList.remove('is-loading', 'status-available', 'status-occupied', 'status-reserved', 'status-maintenance');
    seat.classList.add(`status-${status}`);
    const zone = zoneDetails[zoneKey];
    const label = `Máy ${String(number).padStart(2, '0')}, ${zone.label}, ${statusLabels[status]}, ${zone.price.toLocaleString('vi-VN')} đồng mỗi giờ`;
    seat.setAttribute('aria-label', label);
    seat.querySelector('title').textContent = `${label}. Nhấn để xem chi tiết.`;
    if (status !== 'available' && selectedNumber === number) renderSelection();
    if (detailNumber === number) showDetails(number);
    updateCounters();
    updateFilter();
  }

  detailAction?.addEventListener('click', () => {
    const machine = machines.get(detailNumber);
    if (!machine || machine.status !== 'available') return;
    selectedNumber = selectedNumber === detailNumber ? null : detailNumber;
    renderSelection();
    showDetails(detailNumber);
  });

  map.querySelectorAll('[data-map-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      activeFilter = button.dataset.mapFilter;
      map.querySelectorAll('[data-map-filter]').forEach((filter) => filter.setAttribute('aria-pressed', String(filter === button)));
      updateFilter();
    });
  });

  let zoom = 1;
  let centerX = 640;
  let centerY = 350;
  function updateViewBox() {
    const width = 1280 / zoom;
    const height = 700 / zoom;
    centerX = Math.max(width / 2, Math.min(1280 - width / 2, centerX));
    centerY = Math.max(height / 2, Math.min(700 - height / 2, centerY));
    svg.setAttribute('viewBox', `${centerX - width / 2} ${centerY - height / 2} ${width} ${height}`);
  }
  map.querySelectorAll('[data-map-zoom]').forEach((button) => button.addEventListener('click', () => {
    if (button.dataset.mapZoom === 'reset') {
      zoom = 1;
      centerX = 640;
      centerY = 350;
    } else {
      zoom = Math.max(0.85, Math.min(2.4, zoom + (button.dataset.mapZoom === 'in' ? 0.2 : -0.2)));
    }
    updateViewBox();
  }));

  let panStart = null;
  svg.addEventListener('pointerdown', (event) => {
    if (event.target.closest('.floor-seat')) return;
    panStart = { x: event.clientX, y: event.clientY, centerX, centerY };
    svg.setPointerCapture(event.pointerId);
  });
  svg.addEventListener('pointermove', (event) => {
    if (!panStart) return;
    const rect = svg.getBoundingClientRect();
    centerX = panStart.centerX - ((event.clientX - panStart.x) * (1280 / zoom)) / rect.width;
    centerY = panStart.centerY - ((event.clientY - panStart.y) * (700 / zoom)) / rect.height;
    updateViewBox();
  });
  const endPan = () => { panStart = null; };
  svg.addEventListener('pointerup', endPan);
  svg.addEventListener('pointercancel', endPan);

  bookButton?.addEventListener('click', () => {
    const selected = machines.get(selectedNumber);
    if (!selected || selected.status !== 'available') return;
    const zone = zoneDetails[selected.zoneKey];
    if (bookingRig) bookingRig.value = zone.rig;
    if (bookingQty) bookingQty.value = '1';
    if (bookingForm) bookingForm.dataset.pcNumber = String(selected.number);
    setPcBookingFieldsVisible(true);
    if (bookingDialog && !bookingDialog.open) bookingDialog.showModal();
  });

  service.getMachines()
    .then((pcs) => pcs.forEach(applyPcStatus))
    .then(() => service.subscribe({
      onUpdate: (pcs) => pcs.forEach(applyPcStatus),
      onError: ({ message } = {}) => {
        if (selectionLabel) selectionLabel.textContent = message || 'Không tải được trạng thái máy.';
      }
    }))
    .catch(() => {
      if (selectionLabel) selectionLabel.textContent = 'Không kết nối được máy chủ sơ đồ. Vui lòng tải lại trang.';
    });

  map.pcMapService = service;
  map.clearPcSelection = () => {
    selectedNumber = null;
    renderSelection();
  };
  updateCounters();
  renderSelection();
  updateFilter();
  updateViewBox();
}

function getPcMapService() {
  return document.querySelector('.room-map')?.pcMapService;
}

/* ---------- 5. Booking dialog ---------- */
const bookingDialog = document.getElementById('booking-dialog');
const bookingRig = document.getElementById('booking-rig');
const bookingRoom = document.getElementById('booking-room');
const bookingQty = document.getElementById('booking-qty');
const bookingForm = document.getElementById('booking-form');
const bookingCustomerFields = document.getElementById('booking-customer-fields');
const bookingCustomerName = document.getElementById('booking-customer-name');
const bookingCustomerPhone = document.getElementById('booking-customer-phone');
const bookingSubmit = document.getElementById('booking-submit');

function setPcBookingFieldsVisible(visible) {
  if (!bookingCustomerFields || !bookingCustomerName || !bookingCustomerPhone) return;
  bookingCustomerFields.hidden = !visible;
  bookingCustomerName.required = visible;
  bookingCustomerPhone.required = visible;
  if (bookingSubmit) {
    bookingSubmit.textContent = visible ? 'Gửi yêu cầu đặt máy' : 'Sao chép tin nhắn đặt máy & Mở Zalo';
  }
}

function setupBooking() {
  if (!bookingDialog || !bookingForm) return;

  document.querySelectorAll('[data-open-booking]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rig = btn.getAttribute('data-rig');
      if (rig && bookingRig) bookingRig.value = rig;
      bookingForm.dataset.pcNumber = '';
      setPcBookingFieldsVisible(false);
      if (!bookingDialog.open) bookingDialog.showModal();
    });
  });

  bookingDialog.addEventListener('close', () => { bookingDialog.returnValue = ''; });

  bookingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pcNumber = Number(bookingForm.dataset.pcNumber);
    if (Number.isInteger(pcNumber) && pcNumber >= 1 && pcNumber <= 40) {
      if (bookingSubmit) bookingSubmit.disabled = true;
      const result = await getPcMapService()?.requestBooking({
        number: pcNumber,
        name: bookingCustomerName.value.trim(),
        phone: bookingCustomerPhone.value.trim(),
        room: bookingRoom.value
      });
      if (bookingSubmit) bookingSubmit.disabled = false;
      if (!result?.ok) {
        showToast(result?.error || 'Không thể gửi yêu cầu đặt máy. Vui lòng kiểm tra kết nối.');
        return;
      }

      bookingForm.dataset.pcNumber = '';
      bookingForm.reset();
      setPcBookingFieldsVisible(false);
      document.querySelector('.room-map')?.clearPcSelection?.();
      if (bookingDialog.open) bookingDialog.close();
      showToast(`Đã gửi yêu cầu Máy ${String(pcNumber).padStart(2, '0')}. Thu ngân sẽ liên hệ xác nhận.`);
      return;
    }

    const selectedSeat = document.querySelector('.pc-seat.is-selected');
    const seatLabel = selectedSeat ? ` - Máy ${selectedSeat.dataset.pcNumber}` : '';
    const text = `Chào Hem Gaming, mình muốn đặt ${bookingQty.value} máy ${bookingRig.value}${seatLabel} (${bookingRoom.value}).`;
    window.open('https://zalo.me/0986566208', '_blank', 'noopener,noreferrer');
    try {
      await navigator.clipboard.writeText(text);
      showToast('Đã sao chép thông tin đặt máy. Nếu Zalo chưa mở, nhấn “Nhắn Zalo Ngay”.');
    } catch {
      showToast('Đang mở Zalo. Nếu chưa mở, nhấn “Nhắn Zalo Ngay”.');
    }
  });

  const copyPhone = document.getElementById('copy-phone-btn');
  if (copyPhone) {
    copyPhone.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText('0986566208');
        showToast('Đã sao chép SĐT/Zalo: 0986566208');
      } catch {
        showToast('SĐT/Zalo: 0986566208');
      }
    });
  }
}
/* ---------- 5. Menu bill calculator ---------- */
let billCount = 0;
let billTotal = 0;

function renderBill() {
  const countEl = document.getElementById('bill-count');
  const totalEl = document.getElementById('bill-total');
  const resetEl = document.getElementById('bill-reset');
  if (!countEl || !totalEl || !resetEl) return;
  countEl.textContent = billCount;
  totalEl.textContent = billTotal.toLocaleString('vi-VN') + 'đ';
  resetEl.classList.toggle('hidden', billCount === 0);
}

function setupBillCalculator() {
  document.querySelectorAll('[data-menu-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const price = Number(btn.getAttribute('data-price')) || 0;
      billCount += 1;
      billTotal += price;
      renderBill();
    });
  });

  const resetEl = document.getElementById('bill-reset');
  if (resetEl) {
    resetEl.addEventListener('click', () => {
      billCount = 0;
      billTotal = 0;
      renderBill();
    });
  }
  renderBill();
}

/* ---------- 6. Game search ---------- */
function setupGameSearch() {
  const gameSearch = document.getElementById('game-search');
  if (!gameSearch) return;

  const gameCards = document.querySelectorAll('[data-game-card]');
  const gameCountEl = document.getElementById('game-count');
  const gameEmptyEl = document.getElementById('game-empty');

  gameSearch.addEventListener('input', () => {
    const q = gameSearch.value.trim().toLowerCase();
    let visible = 0;
    gameCards.forEach((card) => {
      const name = (card.getAttribute('data-name') || '').toLowerCase();
      const show = !q || name.includes(q);
      card.classList.toggle('hidden', !show);
      if (show) visible += 1;
    });
    if (gameCountEl) gameCountEl.textContent = visible;
    if (gameEmptyEl) gameEmptyEl.classList.toggle('hidden', visible > 0);
  });
}

/* ---------- 7. Combo time indicator ---------- */
function setupComboClock() {
  const clock = document.getElementById('combo-clock');
  const stateEl = document.getElementById('combo-clock-state');
  const titleEl = document.getElementById('combo-clock-title');
  const detailEl = document.getElementById('combo-clock-detail');
  const labelEl = document.getElementById('combo-clock-label');
  const timeEl = document.getElementById('combo-clock-time');
  if (!clock || !stateEl || !titleEl || !detailEl || !labelEl || !timeEl) return;

  const vietnamTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const offers = {
    morning: {
      title: 'Combo Sáng · 30.000đ',
      detail: '08:00–12:00 · Tặng 1 nước ngọt trị giá 13.000đ'
    },
    night: {
      title: 'Combo Đêm · 50.000đ',
      detail: '23:00–07:00 · Tặng 1 nước ngọt trị giá 13.000đ'
    }
  };
  const formatCountdown = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    return [hours, minutes, remainingSeconds].map((part) => String(part).padStart(2, '0')).join(':');
  };

  const updateClock = () => {
    const timeParts = Object.fromEntries(vietnamTime.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    const currentSeconds =
      Number(timeParts.hour) * 3600 +
      Number(timeParts.minute) * 60 +
      Number(timeParts.second);
    let activeOffer;
    let state;
    let countdownLabel;
    let secondsRemaining;

    if (currentSeconds >= 23 * 3600 || currentSeconds < 7 * 3600) {
      activeOffer = offers.night;
      state = 'Combo Đêm đang diễn ra';
      countdownLabel = 'Kết thúc sau';
      secondsRemaining = currentSeconds >= 23 * 3600
        ? 31 * 3600 - currentSeconds
        : 7 * 3600 - currentSeconds;
      clock.dataset.state = 'active';
    } else if (currentSeconds >= 8 * 3600 && currentSeconds < 12 * 3600) {
      activeOffer = offers.morning;
      state = 'Combo Sáng đang diễn ra';
      countdownLabel = 'Kết thúc sau';
      secondsRemaining = 12 * 3600 - currentSeconds;
      clock.dataset.state = 'active';
    } else if (currentSeconds < 8 * 3600) {
      activeOffer = offers.morning;
      state = 'Chưa đến khung combo';
      countdownLabel = 'Bắt đầu sau';
      secondsRemaining = 8 * 3600 - currentSeconds;
      clock.dataset.state = 'upcoming';
    } else {
      activeOffer = offers.night;
      state = 'Chưa đến khung combo';
      countdownLabel = 'Bắt đầu sau';
      secondsRemaining = 23 * 3600 - currentSeconds;
      clock.dataset.state = 'upcoming';
    }

    stateEl.textContent = state;
    titleEl.textContent = activeOffer.title;
    detailEl.textContent = activeOffer.detail;
    labelEl.textContent = countdownLabel;
    timeEl.textContent = formatCountdown(secondsRemaining);
    timeEl.setAttribute('aria-label', `${countdownLabel} ${formatCountdown(secondsRemaining)}`);
  };

  updateClock();
  window.setInterval(updateClock, 1000);
}

/* ---------- 8. Hero promo slides ---------- */
function setupHeroPromos() {
  const image = document.getElementById('hero-promo-image');
  const caption = document.getElementById('hero-promo-caption');
  if (!image || !caption) return;

  const slides = [
    { src: './posternap.png', alt: 'Poster ưu đãi nạp thẻ HEM Gaming: nạp 50.000đ tặng nước ngọt, nạp 30.000đ tặng nước lọc', caption: 'Ưu đãi nạp thẻ' },
    { src: './postercombo.png', alt: 'Poster Combo Đêm 50.000đ từ 23h đến 7h và Combo Sáng 30.000đ từ 8h đến 12h, tặng nước ngọt', caption: 'Combo Sáng & Combo Đêm' }
  ];
  const preloadedSlides = slides.map((slide, index) => {
    if (index === 0) return Promise.resolve(true);
    const preloadedImage = new Image();
    preloadedImage.fetchPriority = 'low';
    preloadedImage.src = slide.src;
    return preloadedImage.decode().then(() => true).catch((error) => {
      console.error(`Không thể tải ảnh ưu đãi ${slide.src}:`, error);
      return false;
    });
  });
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let activeIndex = 0;
  let advancing = false;

  window.setInterval(async () => {
    if (document.hidden || advancing) return;
    advancing = true;
    try {
      const nextIndex = (activeIndex + 1) % slides.length;
      if (!await preloadedSlides[nextIndex]) return;
      activeIndex = nextIndex;
      image.src = slides[activeIndex].src;
      image.alt = slides[activeIndex].alt;
      caption.textContent = slides[activeIndex].caption;
    } finally {
      advancing = false;
    }
  }, motionPreference.matches ? 12000 : 6500);
}

/* ---------- 9. Live deal ticker ---------- */
function setupTicker() {
  const ticker = document.getElementById('deal-ticker');
  if (!ticker) return;

  const closeBtn = document.getElementById('ticker-close');
  closeBtn?.addEventListener('click', () => ticker.remove());

  const toggleBtn = document.getElementById('ticker-toggle');
  const pauseIcon = toggleBtn?.querySelector('[data-pause-icon]');
  const playIcon = toggleBtn?.querySelector('[data-play-icon]');
  toggleBtn?.addEventListener('click', () => {
    const paused = ticker.classList.toggle('is-paused');
    toggleBtn.setAttribute('aria-pressed', String(paused));
    toggleBtn.setAttribute('aria-label', paused ? 'Tiếp tục chạy thông báo' : 'Tạm dừng chạy thông báo');
    pauseIcon?.classList.toggle('hidden', paused);
    playIcon?.classList.toggle('hidden', !paused);
  });
}

/* ---------- 10. Init ---------- */
document.addEventListener('DOMContentLoaded', () => {
  setupNavLayout();
  setupBooking();
  setupRoomMap();
  setupBillCalculator();
  setupGameSearch();
  setupComboClock();
  setupHeroPromos();
  setupTicker();

  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();
});