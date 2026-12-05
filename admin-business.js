(function () {
  'use strict';

  const state = {
    products: [],
    inventory: [],
    receipts: [],
    ledger: [],
    orders: [],
    posCategory: 'Tất cả',
    posSearch: '',
    cart: new Map(),
    recipeRows: 0,
    checkoutKey: null,
    isCheckingOut: false,
    isSendingFoodOrder: false,
    productImageFile: null,
    productImageUrl: '',
    productImagePreviewUrl: '',
    catalogTab: 'products',
    catalogCategory: 'Tất cả',
    catalogSearch: '',
    catalogStatus: 'all',
    catalogPrice: 'all',
    catalogView: 'grid',
    selectedServiceProductId: null,
    serviceDetailDismissed: false,
    productFormDirty: false,
    transactionDate: '',
    transactionCategory: 'all',
    transactionPc: 'all',
    transactionPayment: 'all',
    transactionSearch: '',
    transactionPage: 1,
    selectedTransactionId: null,
    transactionDetailDismissed: false
  };
  const formatCurrency = new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0
  });
  const formatDate = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short'
  });
  const transactionTimeFormat = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const transactionDayFormat = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const $ = (id) => document.getElementById(id);
  const activeInventory = () => state.inventory.filter((item) => !item.archived);
  const activeProducts = () => state.products.filter((item) => item.enabled && !item.archived);

  async function requestJson(url, options = {}) {
    const response = await fetch(url, {
      cache: 'no-store',
      credentials: 'same-origin',
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers
      }
    });
    if (response.status === 401) {
      window.location.replace('/admin');
      throw new Error('Phiên đăng nhập đã hết hạn.');
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Máy chủ chưa thể xử lý yêu cầu.');
    return result;
  }

  async function uploadProductImage(file) {
    const body = new FormData();
    body.append('image', file);
    const response = await fetch('/api/admin/product-images', {
      method: 'POST',
      credentials: 'same-origin',
      body
    });
    const result = await response.json();
    if (response.status === 401) {
      window.location.replace('/admin');
      throw new Error('Phiên đăng nhập đã hết hạn.');
    }
    if (!response.ok) throw new Error(result.error || 'Không thể tải ảnh lên.');
    if (typeof result.imageUrl !== 'string' || !result.imageUrl.startsWith('/uploads/products/')) {
      throw new Error('Máy chủ trả về đường dẫn ảnh không hợp lệ.');
    }
    return result.imageUrl;
  }

  function setFeedback(element, message, isError = false) {
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle('is-error', Boolean(message) && isError);
    element.classList.toggle('is-success', Boolean(message) && !isError);
  }

  function showCashierToast(title, message, isError = false) {
    document.dispatchEvent(new CustomEvent('hem:admin-toast', {
      detail: { title, message, isError }
    }));
  }

  function notify(message) {
    const region = $('toast-region');
    if (!region) return;
    region.textContent = message;
  }

  function appendEmpty(container, message) {
    const empty = document.createElement('p');
    empty.className = 'business-empty';
    empty.textContent = message;
    container.appendChild(empty);
  }

  function createCell(row, value, className = '') {
    const cell = document.createElement('td');
    cell.textContent = value;
    if (className) cell.className = className;
    row.appendChild(cell);
    return cell;
  }

  function createButton(label, className, action, id, ariaLabel) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.dataset[action] = id;
    if (ariaLabel) button.setAttribute('aria-label', ariaLabel);
    return button;
  }

  function findProduct(id) {
    return state.products.find((item) => item.id === id);
  }

  function renderPos() {
    const filterContainer = $('pos-category-filters');
    const productGrid = $('pos-product-grid');
    if (!filterContainer || !productGrid) return;

    const products = activeProducts();
    const categories = ['Tất cả', ...new Set(products.map((item) => item.category))];
    if (!categories.includes(state.posCategory)) state.posCategory = 'Tất cả';
    filterContainer.replaceChildren();
    categories.forEach((category) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `business-filter pos-category-button${category === state.posCategory ? ' is-active' : ''}`;
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      const normalizedCategory = category.toLocaleLowerCase('vi');
      const iconName = category === 'Tất cả'
        ? 'icon-grid'
        : /đồ ăn|món ăn|food/.test(normalizedCategory)
          ? 'icon-food'
          : /dịch vụ|máy|game/.test(normalizedCategory)
            ? 'icon-cpu'
            : 'icon-tag';
      use.setAttribute('href', `#${iconName}`);
      icon.appendChild(use);
      const label = document.createElement('span');
      label.textContent = category;
      const count = document.createElement('span');
      count.className = 'pos-category-count';
      count.textContent = String(
        category === 'Tất cả' ? products.length : products.filter((item) => item.category === category).length
      );
      button.append(icon, label, count);
      button.setAttribute('aria-pressed', String(category === state.posCategory));
      button.dataset.posCategory = category;
      filterContainer.appendChild(button);
    });

    const query = state.posSearch.trim().toLocaleLowerCase('vi');
    const visibleProducts = products.filter((item) => {
      const matchesCategory = state.posCategory === 'Tất cả' || item.category === state.posCategory;
      const matchesSearch = !query ||
        `${item.name} ${item.category} ${item.description}`.toLocaleLowerCase('vi').includes(query);
      return matchesCategory && matchesSearch;
    });
    $('pos-item-count').textContent = `${visibleProducts.length} mục`;
    productGrid.replaceChildren();
    visibleProducts.forEach((item) => {
      const card = document.createElement('article');
      const quantity = state.cart.get(item.id) || 0;
      const available = item.availability?.available !== false;
      card.className = `pos-product${quantity ? ' is-selected' : ''}${available ? '' : ' is-unavailable'}`;
      const visual = document.createElement('div');
      visual.className = 'pos-product__image';
      visual.setAttribute('aria-hidden', 'true');
      const placeholder = document.createElement('span');
      placeholder.className = 'pos-product__placeholder';
      placeholder.textContent = item.icon || '◆';
      visual.appendChild(placeholder);
      if (item.imageUrl) {
        const image = document.createElement('img');
        image.src = item.imageUrl;
        image.alt = '';
        image.loading = 'lazy';
        visual.classList.add('has-image');
        image.addEventListener('error', () => {
          image.remove();
          visual.classList.remove('has-image');
        }, { once: true });
        visual.appendChild(image);
      }
      const meta = document.createElement('div');
      meta.className = 'pos-product__meta';
      const type = document.createElement('span');
      type.className = 'pos-product__type';
      type.textContent = item.category;
      const selected = document.createElement('span');
      selected.className = 'pos-product__selected';
      selected.hidden = quantity === 0;
      selected.textContent = `Đang chọn ${quantity}`;
      meta.append(type, selected);
      const availability = document.createElement('span');
      availability.className = `pos-product__availability${available ? '' : ' is-unavailable'}`;
      availability.hidden = available && !(Array.isArray(item.recipe) && item.recipe.length > 0);
      availability.textContent = available ? 'Còn hàng' : 'Tạm hết';
      visual.appendChild(availability);
      const name = document.createElement('h3');
      name.textContent = item.name;
      const footer = document.createElement('div');
      footer.className = 'pos-product__footer';
      const price = document.createElement('strong');
      price.textContent = formatCurrency.format(item.price);
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'pos-product__add';
      action.dataset.posAdd = item.id;
      action.disabled = !available || state.isSendingFoodOrder || state.isCheckingOut;
      action.setAttribute('aria-label', available ? `Thêm ${item.name} vào hóa đơn` : `${item.name} tạm hết`);
      if (available) {
        const addIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        addIcon.setAttribute('aria-hidden', 'true');
        const addUse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        addUse.setAttribute('href', '#icon-plus');
        addIcon.appendChild(addUse);
        action.append(addIcon, document.createTextNode('Thêm'));
      } else {
        action.textContent = 'Tạm hết';
      }
      footer.append(price, action);
      card.append(visual, meta, name, footer);
      productGrid.appendChild(card);
    });
    if (visibleProducts.length === 0) appendEmpty(productGrid, products.length ? 'Không tìm thấy sản phẩm phù hợp.' : 'Chưa có sản phẩm đang bán. Thêm sản phẩm trong mục Sản phẩm & dịch vụ.');
    renderPosCart();
  }

  function getCartLines() {
    return Array.from(state.cart, ([id, quantity]) => {
      const product = findProduct(id);
      return product ? { ...product, quantity, lineTotal: product.price * quantity } : null;
    }).filter(Boolean);
  }

  function renderPosCart() {
    const container = $('pos-cart-items');
    if (!container) return;
    const lines = getCartLines();
    container.replaceChildren();
    if (lines.length === 0) {
      appendEmpty(container, 'Hóa đơn đang trống. Chọn sản phẩm để bắt đầu.');
    } else {
      lines.forEach((line) => {
        const row = document.createElement('div');
        row.className = 'pos-cart-line';
        const details = document.createElement('div');
        details.className = 'pos-cart-line__details';
        const name = document.createElement('strong');
        name.textContent = line.name;
        const total = document.createElement('small');
        total.textContent = formatCurrency.format(line.lineTotal);
        details.append(name, total);
        const quantity = document.createElement('div');
        quantity.className = 'pos-quantity';
        const decrement = document.createElement('button');
        decrement.type = 'button';
        decrement.textContent = '−';
        decrement.dataset.posChange = '-1';
        decrement.dataset.productId = line.id;
        decrement.disabled = state.isSendingFoodOrder || state.isCheckingOut;
        decrement.setAttribute('aria-label', `Giảm ${line.name}`);
        const count = document.createElement('span');
        count.textContent = String(line.quantity);
        const increment = document.createElement('button');
        increment.type = 'button';
        increment.textContent = '+';
        increment.dataset.posChange = '1';
        increment.dataset.productId = line.id;
        increment.disabled = line.quantity >= 99 || state.isSendingFoodOrder || state.isCheckingOut;
        increment.setAttribute('aria-label', `Tăng ${line.name}`);
        quantity.append(decrement, count, increment);
        row.append(details, quantity);
        container.appendChild(row);
      });
    }
    const count = lines.reduce((sum, line) => sum + line.quantity, 0);
    const total = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    $('pos-cart-count').textContent = String(count);
    $('pos-total').textContent = formatCurrency.format(total);
    const paymentMethod = $('pos-payment-method').value;
    const cashPayment = $('pos-cash-payment');
    const cashInput = $('pos-cash-received');
    const cashShortfall = $('pos-cash-shortfall');
    const cashReceived = cashInput.value === '' ? 0 : Number(cashInput.value);
    const hasCashAmount = cashInput.value !== '' || total === 0;
    const validCashAmount = Number.isSafeInteger(cashReceived) &&
      cashReceived >= 0 && cashReceived <= 1000000000 && hasCashAmount;
    const enoughCash = validCashAmount && cashReceived >= total;
    cashPayment.hidden = paymentMethod !== 'cash' || count === 0;
    cashInput.disabled = state.isCheckingOut || state.isSendingFoodOrder;
    cashInput.setAttribute('aria-invalid', String(
      paymentMethod === 'cash' && count > 0 && !enoughCash
    ));
    $('pos-cash-change').textContent = formatCurrency.format(
      enoughCash ? cashReceived - total : 0
    );
    cashShortfall.hidden = cashPayment.hidden || enoughCash;
    cashShortfall.textContent = !hasCashAmount && total > 0
      ? `Khách còn thiếu ${formatCurrency.format(total)}.`
      : !validCashAmount
        ? 'Nhập số tiền hợp lệ từ 0đ đến 1.000.000.000đ.'
        : `Khách còn thiếu ${formatCurrency.format(total - cashReceived)}.`;
    $('pos-payment-method').disabled = state.isCheckingOut || state.isSendingFoodOrder;
    $('pos-pc-select').disabled = state.isCheckingOut || state.isSendingFoodOrder;
    $('pos-checkout').disabled = count === 0 || state.isSendingFoodOrder ||
      state.isCheckingOut || paymentMethod === 'cash' && !enoughCash;
    const sendOrder = $('pos-send-food-order');
    if (sendOrder) {
      const hasUnavailableItem = lines.some((line) => line.availability?.available === false);
      sendOrder.disabled = state.isSendingFoodOrder || state.isCheckingOut ||
        count === 0 || !$('pos-pc-select').value || hasUnavailableItem;
    }
  }

  function resetCashTender() {
    const input = $('pos-cash-received');
    if (input) input.value = '';
  }

  function updateMachineOptions(preserveValue) {
    const select = $('pos-pc-select');
    if (!select) return;
    const selected = preserveValue ?? select.value;
    select.replaceChildren();
    const counterOption = document.createElement('option');
    counterOption.value = '';
    counterOption.textContent = 'Tại quầy';
    select.appendChild(counterOption);
    Array.from({ length: 40 }, (_, index) => index + 1).forEach((number) => {
      const option = document.createElement('option');
      option.value = String(number);
      option.textContent = `Máy ${String(number).padStart(2, '0')}`;
      select.appendChild(option);
    });
    select.value = selected;
  }

  async function checkout() {
    if (state.isCheckingOut) return;
    const lines = getCartLines();
    const feedback = $('pos-feedback');
    if (lines.length === 0) return;
    const paymentMethod = $('pos-payment-method').value;
    const cashInput = $('pos-cash-received');
    const cashReceived = cashInput.value === '' && lines.every((line) => line.price === 0)
      ? 0
      : Number(cashInput.value);
    if (paymentMethod === 'cash' &&
        (!Number.isSafeInteger(cashReceived) || cashReceived < 0 ||
          cashReceived > 1000000000 ||
          cashInput.value === '' && lines.some((line) => line.price > 0) ||
          cashReceived < lines.reduce((sum, line) => sum + line.lineTotal, 0))) {
      setFeedback(feedback, 'Nhập số tiền khách đưa đủ với tổng thanh toán trước khi xác nhận.', true);
      cashInput.focus();
      return;
    }
    if (!state.checkoutKey) {
      state.checkoutKey = window.crypto?.randomUUID?.() || `pos-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    const button = $('pos-checkout');
    state.isCheckingOut = true;
    button.disabled = true;
    button.querySelector('span').textContent = 'Đang ghi nhận...';
    setFeedback(feedback, '');
    renderPos();
    try {
      const result = await requestJson('/api/admin/pos-sales', {
        method: 'POST',
        body: JSON.stringify({
          pcNumber: $('pos-pc-select').value || null,
          paymentMethod,
          ...(paymentMethod === 'cash' ? { cashReceived } : {}),
          idempotencyKey: state.checkoutKey,
          items: lines.map((line) => ({ id: line.id, quantity: line.quantity }))
        })
      });
      state.cart.clear();
      resetCashTender();
      state.checkoutKey = null;
      setFeedback(feedback, `Đã ghi nhận đơn #${String(result.order.orderNumber).padStart(4, '0')} · ${formatCurrency.format(result.order.total)}.`);
      showCashierToast('Đã thanh toán tại quầy', `Đơn #${String(result.order.orderNumber).padStart(4, '0')} · ${formatCurrency.format(result.order.total)}.`);
      await loadBusinessData();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể ghi nhận thanh toán.';
      setFeedback(feedback, message, true);
      showCashierToast('Chưa ghi nhận được thanh toán', message, true);
      await loadBusinessData();
    } finally {
      state.isCheckingOut = false;
      button.querySelector('span').textContent = 'Thanh toán tại quầy';
      renderPos();
    }
  }

  async function sendFoodOrder() {
    if (state.isSendingFoodOrder || state.isCheckingOut) return;
    const lines = getCartLines();
    const pcNumber = Number($('pos-pc-select').value);
    if (!Number.isInteger(pcNumber) || pcNumber < 1 || lines.length === 0) {
      setFeedback($('pos-feedback'), 'Chọn máy nhận món và thêm ít nhất một sản phẩm.', true);
      return;
    }
    if (lines.some((line) => line.availability?.available === false)) {
      setFeedback($('pos-feedback'), 'Giỏ có sản phẩm đang hết hàng. Cập nhật số lượng rồi thử lại.', true);
      return;
    }

    const button = $('pos-send-food-order');
    state.isSendingFoodOrder = true;
    button.disabled = true;
    button.querySelector('span').textContent = 'Đang gửi order...';
    setFeedback($('pos-feedback'), '');
    try {
      const result = await requestJson('/api/admin/food-orders', {
        method: 'POST',
        body: JSON.stringify({
          pcNumber,
          items: lines.map((line) => ({ id: line.id, quantity: line.quantity }))
        })
      });
      if (!result.order) throw new Error('Máy chủ chưa xác nhận order.');
      state.cart.clear();
      resetCashTender();
      state.checkoutKey = null;
      setFeedback($('pos-feedback'), `Đã gửi order #${String(result.order.orderNumber).padStart(4, '0')} tới Máy ${String(pcNumber).padStart(2, '0')}.`);
      showCashierToast('Đã gửi order tới bếp', `Order #${String(result.order.orderNumber).padStart(4, '0')} · Máy ${String(pcNumber).padStart(2, '0')}.`);
      document.dispatchEvent(new CustomEvent('hem:food-order-created', { detail: result.order }));
      await loadBusinessData();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Không thể gửi order F&B.';
      setFeedback($('pos-feedback'), message, true);
      showCashierToast('Chưa gửi được order', message, true);
      await loadBusinessData();
    } finally {
      state.isSendingFoodOrder = false;
      button.querySelector('span').textContent = 'Gửi order tới máy';
      renderPos();
    }
  }

  function parseUnits(baseUnit, value) {
    const units = [{ name: baseUnit.trim(), factor: 1 }];
    const names = new Set([baseUnit.trim().toLocaleLowerCase('vi')]);
    for (const rawPart of value.split(',')) {
      const part = rawPart.trim();
      if (!part) continue;
      const match = part.match(/^(.+?)\s*=\s*(\d+(?:\.\d+)?)$/);
      if (!match) throw new Error('Quy cách cần theo dạng tên=quy đổi, ví dụ thùng=24.');
      const name = match[1].trim();
      const factor = Number(match[2]);
      const key = name.toLocaleLowerCase('vi');
      if (!name || !Number.isFinite(factor) || factor <= 0 || names.has(key)) {
        throw new Error('Tên đơn vị phải duy nhất và tỷ lệ quy đổi phải lớn hơn 0.');
      }
      names.add(key);
      units.push({ name, factor });
    }
    return units;
  }

  function unitSummary(item) {
    return item.units.map((unit) => unit.factor === 1
      ? unit.name
      : `${unit.name} = ${unit.factor} ${item.baseUnit}`).join(' · ');
  }

  function renderInventoryAlerts() {
    const container = $('inventory-alerts');
    if (!container) return;
    container.replaceChildren();
    const tracked = activeInventory().filter((item) => item.tracked);
    const outOfStock = tracked.filter((item) => item.onHand <= 0);
    const lowStock = tracked.filter((item) => item.onHand > 0 && item.onHand <= item.lowStockAt);
    [
      { count: outOfStock.length, label: 'Hết hàng', className: 'is-critical' },
      { count: lowStock.length, label: 'Sắp chạm mức tối thiểu', className: 'is-warning' },
      { count: activeInventory().filter((item) => !item.tracked).length, label: 'Chưa kiểm kê lần đầu', className: 'is-neutral' }
    ].forEach((item) => {
      const card = document.createElement('div');
      card.className = `inventory-alert ${item.className}`;
      const count = document.createElement('strong');
      count.textContent = String(item.count);
      const label = document.createElement('span');
      label.textContent = item.label;
      card.append(count, label);
      container.appendChild(card);
    });
  }

  const invUi = {
    search: '',
    category: '',
    status: '',
    view: 'list',
    page: 1,
    pageSize: 8,
    quickItemId: ''
  };

  function getItemStatusKey(item) {
    if (!item.tracked) return 'untracked';
    if (item.onHand <= 0) return 'out_of_stock';
    if (item.onHand <= item.lowStockAt) return 'low_stock';
    return 'in_stock';
  }

  function renderInventoryKpis() {
    const items = activeInventory();
    const tracked = items.filter((i) => i.tracked);
    const lowStock = tracked.filter((i) => i.onHand > 0 && i.onHand <= i.lowStockAt);
    const outOfStock = tracked.filter((i) => i.onHand <= 0);
    const totalStock = tracked.reduce((sum, i) => sum + Math.max(0, Number(i.onHand) || 0), 0);

    if ($('inventory-kpi-total')) $('inventory-kpi-total').textContent = String(items.length);
    if ($('inventory-kpi-total-sub')) $('inventory-kpi-total-sub').textContent = `+${tracked.length} theo dõi`;
    if ($('inventory-kpi-low')) $('inventory-kpi-low').textContent = String(lowStock.length);
    if ($('inventory-kpi-stock')) {
      $('inventory-kpi-stock').textContent = totalStock >= 1000
        ? `${(totalStock / 1000).toFixed(1)}k`
        : String(Math.round(totalStock * 100) / 100);
    }
    if ($('inventory-kpi-out')) $('inventory-kpi-out').textContent = String(outOfStock.length);

    // Populate category filter
    const catSelect = $('inventory-filter-category');
    if (catSelect) {
      const current = catSelect.value;
      const cats = Array.from(new Set(items.map((i) => (i.category || '').trim()).filter(Boolean))).sort();
      catSelect.replaceChildren();
      const allOpt = document.createElement('option');
      allOpt.value = '';
      allOpt.textContent = 'Tất cả danh mục';
      catSelect.appendChild(allOpt);
      cats.forEach((cat) => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        catSelect.appendChild(opt);
      });
      if (cats.includes(current)) catSelect.value = current;
    }
  }

  function updateQuickImportPreview() {
    const items = activeInventory();
    let item = items.find((i) => i.id === invUi.quickItemId) || items[0] || null;
    if (!item) {
      invUi.quickItemId = '';
      if ($('inventory-quick-item-id')) $('inventory-quick-item-id').value = '';
      if ($('inventory-quick-name')) $('inventory-quick-name').textContent = 'Chưa có sản phẩm';
      if ($('inventory-quick-cat')) $('inventory-quick-cat').textContent = 'Thêm mặt hàng trong mục Thêm / Kiểm kê';
      if ($('inventory-quick-unit')) $('inventory-quick-unit').replaceChildren();
      if ($('inventory-quick-current')) $('inventory-quick-current').textContent = '0';
      if ($('inventory-quick-after')) $('inventory-quick-after').textContent = '0';
      return;
    }
    invUi.quickItemId = item.id;
    if ($('inventory-quick-item-id')) $('inventory-quick-item-id').value = item.id;
    if ($('inventory-quick-name')) $('inventory-quick-name').textContent = item.name;
    if ($('inventory-quick-cat')) $('inventory-quick-cat').textContent = item.category || 'Kho hàng';

    const unitSelect = $('inventory-quick-unit');
    if (unitSelect) {
      const prevUnit = unitSelect.value;
      unitSelect.replaceChildren();
      const baseOpt = document.createElement('option');
      baseOpt.value = item.baseUnit;
      baseOpt.dataset.factor = '1';
      baseOpt.textContent = item.baseUnit;
      unitSelect.appendChild(baseOpt);
      (item.units || []).forEach((u) => {
        if (u.name === item.baseUnit) return;
        const opt = document.createElement('option');
        opt.value = u.name;
        opt.dataset.factor = String(u.factor || 1);
        opt.textContent = `${u.name} (${u.factor} ${item.baseUnit})`;
        unitSelect.appendChild(opt);
      });
      if (Array.from(unitSelect.options).some((o) => o.value === prevUnit)) {
        unitSelect.value = prevUnit;
      }
    }

    const qty = Math.max(0, Number($('inventory-quick-qty')?.value) || 0);
    const selectedOpt = unitSelect?.selectedOptions?.[0];
    const factor = Number(selectedOpt?.dataset?.factor || 1);
    const current = Number(item.onHand) || 0;
    const after = current + qty * factor;
    if ($('inventory-quick-current')) $('inventory-quick-current').textContent = `${current} ${item.baseUnit}`;
    if ($('inventory-quick-after')) $('inventory-quick-after').textContent = `${after} ${item.baseUnit}`;
  }

  function renderInventoryQuickStats() {
    const today = new Date().toISOString().slice(0, 10);
    const ledger = Array.isArray(state.inventoryLedger) ? state.inventoryLedger : [];
    let inToday = 0;
    let outToday = 0;
    ledger.forEach((entry) => {
      if (!entry.createdAt || !String(entry.createdAt).startsWith(today)) return;
      const delta = Number(entry.delta ?? entry.quantity ?? 0);
      if (delta > 0) inToday += delta;
      else if (delta < 0) outToday += Math.abs(delta);
    });
    const lowCount = activeInventory().filter((i) => i.tracked && i.onHand < 5).length;
    if ($('inventory-stat-in-today')) $('inventory-stat-in-today').textContent = `+${inToday}`;
    if ($('inventory-stat-out-today')) $('inventory-stat-out-today').textContent = `-${outToday}`;
    if ($('inventory-stat-low')) $('inventory-stat-low').textContent = `${lowCount} ⚠`;
  }

  function renderInventoryItems() {
    const container = $('inventory-items-list');
    if (!container) return;
    const allItems = activeInventory();
    const filtered = allItems.filter((item) => {
      if (invUi.search) {
        const q = invUi.search.toLowerCase();
        const hay = `${item.name} ${item.category || ''} ${item.baseUnit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (invUi.category && (item.category || '') !== invUi.category) return false;
      if (invUi.status && getItemStatusKey(item) !== invUi.status) return false;
      return true;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / invUi.pageSize));
    if (invUi.page > totalPages) invUi.page = totalPages;
    const startIdx = (invUi.page - 1) * invUi.pageSize;
    const pageItems = filtered.slice(startIdx, startIdx + invUi.pageSize);

    if ($('inventory-item-count')) {
      $('inventory-item-count').textContent = filtered.length === 0
        ? 'Hiển thị 0 / 0 sản phẩm'
        : `Hiển thị ${startIdx + 1} - ${startIdx + pageItems.length} / ${filtered.length} sản phẩm`;
    }

    const pagControls = $('inventory-pagination-controls');
    if (pagControls) {
      pagControls.replaceChildren();
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'inventory-page-btn';
      prevBtn.textContent = '‹';
      prevBtn.disabled = invUi.page <= 1;
      prevBtn.addEventListener('click', () => { invUi.page -= 1; renderInventoryItems(); });
      pagControls.appendChild(prevBtn);

      for (let p = 1; p <= totalPages; p += 1) {
        const pBtn = document.createElement('button');
        pBtn.type = 'button';
        pBtn.className = `inventory-page-btn${p === invUi.page ? ' is-active' : ''}`;
        pBtn.textContent = String(p);
        pBtn.addEventListener('click', () => { invUi.page = p; renderInventoryItems(); });
        pagControls.appendChild(pBtn);
      }

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'inventory-page-btn';
      nextBtn.textContent = '›';
      nextBtn.disabled = invUi.page >= totalPages;
      nextBtn.addEventListener('click', () => { invUi.page += 1; renderInventoryItems(); });
      pagControls.appendChild(nextBtn);
    }

    container.replaceChildren();
    if (pageItems.length === 0) {
      appendEmpty(container, allItems.length === 0
        ? 'Chưa có mặt hàng kho. Nhấn "Thêm / Kiểm kê" để tạo mặt hàng.'
        : 'Không tìm thấy sản phẩm phù hợp bộ lọc.');
      return;
    }

    if (invUi.view === 'grid') {
      const grid = document.createElement('div');
      grid.className = 'inventory-cards-grid';
      pageItems.forEach((item) => {
        const card = document.createElement('article');
        card.className = 'inventory-grid-card';
        const statusKey = getItemStatusKey(item);
        const statusLabel = statusKey === 'out_of_stock' ? 'Hết hàng' : statusKey === 'low_stock' ? 'Sắp hết' : statusKey === 'in_stock' ? 'Còn hàng' : 'Chưa kiểm kê';
        const statusClass = statusKey === 'out_of_stock' ? 'is-bad' : statusKey === 'low_stock' ? 'is-warn' : statusKey === 'in_stock' ? 'is-good' : 'is-neutral';
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong style="font-size:13px;">${item.name}</strong>
            <span class="inventory-cat-pill">${item.category || 'Kho'}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:18px;font-weight:800;">${item.tracked ? item.onHand : '—'} <small style="font-weight:600;color:#786c8e;">${item.baseUnit}</small></span>
            <span class="inventory-status-pill ${statusClass}">${statusLabel}</span>
          </div>
        `;
        const actions = document.createElement('div');
        actions.className = 'inventory-row-actions';
        const inBtn = document.createElement('button');
        inBtn.type = 'button';
        inBtn.className = 'inventory-btn-in';
        inBtn.textContent = '+ Nhập';
        inBtn.addEventListener('click', () => {
          invUi.quickItemId = item.id;
          updateQuickImportPreview();
          $('inventory-quick-qty')?.focus();
        });
        const moreBtn = createButton('Sửa', 'inventory-btn-more', 'editInventory', item.id, `Sửa ${item.name}`);
        actions.append(inBtn, moreBtn);
        card.appendChild(actions);
        grid.appendChild(card);
      });
      container.appendChild(grid);
      return;
    }

    const table = document.createElement('table');
    const head = document.createElement('thead');
    const headerRow = document.createElement('tr');
    ['Sản phẩm', 'Danh mục', 'Tồn kho', 'Đơn vị', 'Trạng thái', 'Thao tác'].forEach((label) => {
      const th = document.createElement('th');
      th.textContent = label;
      headerRow.appendChild(th);
    });
    head.appendChild(headerRow);
    const body = document.createElement('tbody');
    pageItems.forEach((item) => {
      const row = document.createElement('tr');

      const nameTd = document.createElement('td');
      const prodCell = document.createElement('div');
      prodCell.className = 'inventory-product-cell';
      const thumb = document.createElement('div');
      thumb.className = 'inventory-product-thumb';
      thumb.textContent = (item.name || '?').trim().charAt(0).toUpperCase();
      const nameSpan = document.createElement('strong');
      nameSpan.textContent = item.name;
      prodCell.append(thumb, nameSpan);
      nameTd.appendChild(prodCell);
      row.appendChild(nameTd);

      const catTd = document.createElement('td');
      const catPill = document.createElement('span');
      catPill.className = 'inventory-cat-pill';
      catPill.textContent = item.category || 'Kho';
      catTd.appendChild(catPill);
      row.appendChild(catTd);

      createCell(row, item.tracked ? String(item.onHand) : '—', 'business-number');
      createCell(row, item.baseUnit);

      const statusTd = document.createElement('td');
      const statusKey = getItemStatusKey(item);
      const statusLabel = statusKey === 'out_of_stock' ? 'Hết hàng' : statusKey === 'low_stock' ? 'Sắp hết' : statusKey === 'in_stock' ? 'Còn hàng' : 'Chưa kiểm kê';
      const statusClass = statusKey === 'out_of_stock' ? 'is-bad' : statusKey === 'low_stock' ? 'is-warn' : statusKey === 'in_stock' ? 'is-good' : 'is-neutral';
      const statusPill = document.createElement('span');
      statusPill.className = `inventory-status-pill ${statusClass}`;
      statusPill.textContent = statusLabel;
      statusTd.appendChild(statusPill);
      row.appendChild(statusTd);

      const actions = document.createElement('td');
      actions.className = 'inventory-row-actions';

      const inBtn = document.createElement('button');
      inBtn.type = 'button';
      inBtn.className = 'inventory-btn-in';
      inBtn.textContent = '+ Nhập';
      inBtn.addEventListener('click', () => {
        invUi.quickItemId = item.id;
        updateQuickImportPreview();
        $('inventory-quick-qty')?.focus();
      });

      const outBtn = document.createElement('button');
      outBtn.type = 'button';
      outBtn.className = 'inventory-btn-out';
      outBtn.textContent = '— Xuất';
      outBtn.addEventListener('click', () => {
        const drawer = $('inventory-manage-drawer');
        if (drawer) drawer.hidden = false;
        if ($('inventory-count-item')) $('inventory-count-item').value = item.id;
        if ($('inventory-count-quantity')) {
          $('inventory-count-quantity').value = String(item.onHand);
          $('inventory-count-quantity').focus();
        }
      });

      const editBtn = createButton('···', 'inventory-btn-more', 'editInventory', item.id, `Sửa ${item.name}`);
      editBtn.addEventListener('click', () => {
        const drawer = $('inventory-manage-drawer');
        if (drawer) drawer.hidden = false;
      });

      actions.append(inBtn, outBtn, editBtn);
      row.appendChild(actions);
      body.appendChild(row);
    });
    table.append(head, body);
    container.appendChild(table);
  }

  function populateInventorySelect(select, placeholder, includeArchived = false) {
    if (!select) return;
    const currentValue = select.value;
    select.replaceChildren();
    const first = document.createElement('option');
    first.value = '';
    first.textContent = placeholder;
    select.appendChild(first);
    state.inventory.filter((item) => includeArchived || !item.archived).forEach((item) => {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = `${item.name} · ${item.baseUnit}`;
      select.appendChild(option);
    });
    if (Array.from(select.options).some((option) => option.value === currentValue)) select.value = currentValue;
  }

  function appendReceiptLine() {
    const container = $('inventory-receipt-lines');
    const row = document.createElement('div');
    row.className = 'inventory-receipt-line';
    const product = document.createElement('select');
    product.className = 'receipt-product';
    product.setAttribute('aria-label', 'Mặt hàng cần nhập');
    populateInventorySelect(product, 'Chọn mặt hàng');
    const quantity = document.createElement('input');
    quantity.className = 'receipt-quantity';
    quantity.type = 'number';
    quantity.min = '0.001';
    quantity.step = 'any';
    quantity.value = '1';
    quantity.setAttribute('aria-label', 'Số lượng nhập');
    const unit = document.createElement('select');
    unit.className = 'receipt-unit';
    unit.setAttribute('aria-label', 'Đơn vị nhập');
    const cost = document.createElement('input');
    cost.className = 'receipt-cost';
    cost.type = 'number';
    cost.min = '0';
    cost.step = '1';
    cost.value = '0';
    cost.setAttribute('aria-label', 'Đơn giá theo đơn vị nhập');
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'business-row-button is-danger receipt-remove';
    remove.textContent = 'Bỏ';
    remove.setAttribute('aria-label', 'Bỏ dòng hàng');
    row.append(product, quantity, unit, cost, remove);
    container.appendChild(row);
    product.addEventListener('change', () => updateReceiptUnits(row));
    updateReceiptUnits(row);
  }

  function updateReceiptUnits(row) {
    const productSelect = row.querySelector('.receipt-product');
    const unitSelect = row.querySelector('.receipt-unit');
    const selectedProductId = productSelect.value;
    populateInventorySelect(productSelect, 'Chọn mặt hàng');
    productSelect.value = selectedProductId;
    const selected = state.inventory.find((item) => item.id === productSelect.value);
    unitSelect.replaceChildren();
    (selected?.units || []).forEach((unit) => {
      const option = document.createElement('option');
      option.value = unit.name;
      option.textContent = unit.name;
      unitSelect.appendChild(option);
    });
    unitSelect.disabled = !selected;
  }

  function renderInventoryLedger() {
    const container = $('inventory-ledger');
    container.replaceChildren();
    if (state.ledger.length === 0) {
      appendEmpty(container, 'Chưa có biến động kho. Phiếu nhập, kiểm kê và bán hàng sẽ được lưu tại đây.');
      return;
    }
    const table = document.createElement('table');
    const head = document.createElement('thead');
    const header = document.createElement('tr');
    ['Thời gian', 'Mặt hàng', 'Loại biến động', 'Thay đổi', 'Tồn sau giao dịch', 'Nhân viên / ghi chú'].forEach((label) => {
      const cell = document.createElement('th');
      cell.textContent = label;
      header.appendChild(cell);
    });
    head.appendChild(header);
    const body = document.createElement('tbody');
    const labels = { received: 'Nhập hàng', count: 'Kiểm kê', adjustment: 'Điều chỉnh', sale: 'Bán hàng', refund: 'Hoàn kho' };
    state.ledger.slice(0, 100).forEach((entry) => {
      const row = document.createElement('tr');
      createCell(row, formatDate.format(entry.createdAt));
      createCell(row, entry.itemName);
      createCell(row, labels[entry.type] || entry.type);
      const sign = entry.delta > 0 ? '+' : '';
      createCell(row, `${sign}${entry.delta}`, entry.delta < 0 ? 'business-number is-negative' : 'business-number');
      createCell(row, String(entry.balanceAfter), 'business-number');
      createCell(row, `${entry.actor}${entry.note ? ` · ${entry.note}` : ''}`);
      body.appendChild(row);
    });
    table.append(head, body);
    container.appendChild(table);
  }

  function renderReceipts() {
    const container = $('inventory-receipts');
    container.replaceChildren();
    if (state.receipts.length === 0) {
      appendEmpty(container, 'Chưa có phiếu nhập.');
      return;
    }
    const table = document.createElement('table');
    const head = document.createElement('thead');
    const header = document.createElement('tr');
    ['Phiếu', 'Thời gian', 'Mặt hàng đã nhận', 'Nhân viên', 'Ghi chú'].forEach((label) => {
      const cell = document.createElement('th');
      cell.textContent = label;
      header.appendChild(cell);
    });
    head.appendChild(header);
    const body = document.createElement('tbody');
    state.receipts.slice(0, 50).forEach((receipt) => {
      const row = document.createElement('tr');
      createCell(row, `#${String(receipt.receiptNumber).padStart(4, '0')}`);
      createCell(row, formatDate.format(receipt.createdAt));
      createCell(row, receipt.lines.map((line) => `${line.itemName} · ${line.quantity} ${line.unit} (${line.baseQuantity} ${state.inventory.find((item) => item.id === line.inventoryItemId)?.baseUnit || ''})`).join(' / '));
      createCell(row, receipt.actor);
      createCell(row, receipt.note || '—');
      body.appendChild(row);
    });
    table.append(head, body);
    container.appendChild(table);
  }

  function renderInventory() {
    renderInventoryKpis();
    renderInventoryAlerts();
    renderInventoryItems();
    updateQuickImportPreview();
    renderInventoryQuickStats();
    renderInventoryLedger();
    renderReceipts();
    populateInventorySelect($('inventory-count-item'), 'Chọn mặt hàng để kiểm kê');
    state.recipeRows = $('service-recipe-lines')?.querySelectorAll('.service-recipe-line').length || 0;
    const selected = $('inventory-count-item')?.value;
    const item = state.inventory.find((entry) => entry.id === selected);
    if (item && !$('inventory-count-quantity').value) {
      $('inventory-count-quantity').value = String(item.onHand);
    }
    document.querySelectorAll('.inventory-receipt-line').forEach(updateReceiptUnits);
  }

  function appendRecipeLine(recipe = {}) {
    const container = $('service-recipe-lines');
    const row = document.createElement('div');
    row.className = 'service-recipe-line';
    const select = document.createElement('select');
    select.className = 'recipe-inventory-item';
    select.setAttribute('aria-label', 'Nguyên liệu công thức');
    populateInventorySelect(select, 'Chọn nguyên liệu');
    if (recipe.inventoryItemId) select.value = recipe.inventoryItemId;
    const quantity = document.createElement('input');
    quantity.className = 'recipe-quantity';
    quantity.type = 'number';
    quantity.min = '0.001';
    quantity.step = 'any';
    quantity.value = recipe.quantity ? String(recipe.quantity) : '1';
    quantity.setAttribute('aria-label', 'Lượng nguyên liệu cho một sản phẩm');
    const unit = document.createElement('span');
    unit.className = 'recipe-base-unit';
    const updateUnit = () => {
      const item = state.inventory.find((entry) => entry.id === select.value);
      unit.textContent = item ? `mỗi ${item.baseUnit}` : 'mỗi sản phẩm';
    };
    select.addEventListener('change', updateUnit);
    updateUnit();
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'business-row-button is-danger';
    remove.dataset.removeRecipe = 'true';
    remove.textContent = 'Bỏ';
    remove.setAttribute('aria-label', 'Bỏ nguyên liệu khỏi công thức');
    row.append(select, quantity, unit, remove);
    container.appendChild(row);
  }

  function resetProductForm() {
    $('service-product-form').reset();
    $('service-product-id').value = '';
    $('service-form-title').textContent = 'Thêm sản phẩm / dịch vụ';
    $('service-enabled').checked = true;
    state.productFormDirty = false;
    $('service-recipe-lines').replaceChildren();
    $('service-image-input').value = '';
    state.productImageFile = null;
    state.productImageUrl = '';
    if (state.productImagePreviewUrl) URL.revokeObjectURL(state.productImagePreviewUrl);
    state.productImagePreviewUrl = '';
    renderProductImagePreview();
    setFeedback($('service-product-form-feedback'), '');
  }

  function renderProductImagePreview() {
    const preview = $('service-image-preview');
    const source = state.productImagePreviewUrl || state.productImageUrl;
    preview.replaceChildren();
    if (!source) {
      const empty = document.createElement('span');
      empty.textContent = 'Chưa chọn ảnh';
      preview.appendChild(empty);
      $('service-image-remove').hidden = true;
      return;
    }
    const image = document.createElement('img');
    image.src = source;
    image.alt = 'Ảnh xem trước sản phẩm';
    preview.appendChild(image);
    $('service-image-remove').hidden = false;
  }

  function productCategory(product) {
    return product.category || 'Khác';
  }

  function productStatus(product) {
    if (product.archived) return { label: 'Đã lưu trữ', className: 'is-archived' };
    if (!product.enabled) return { label: 'Ngừng bán', className: 'is-disabled' };
    if (product.availability?.available === false) return { label: 'Thiếu hàng', className: 'is-warning' };
    return { label: 'Đang bán', className: 'is-enabled' };
  }

  function catalogCategoryIcon(category) {
    const name = category.toLocaleLowerCase('vi');
    if (/đồ uống|thức uống|nước|drink/.test(name)) return 'icon-drink';
    if (/dịch vụ|tiện ích|game|máy/.test(name)) return 'icon-cpu';
    if (/combo/.test(name)) return 'icon-box';
    if (/mì|món ăn|đồ chiên|food/.test(name)) return 'icon-food';
    return 'icon-tag';
  }

  function openProductDialog(category = '') {
    resetProductForm();
    $('service-category').value = category && category !== 'Tất cả' ? category : '';
    $('service-type').value = state.catalogTab === 'services' ? 'service' : 'food';
    $('service-form-title').textContent = state.catalogTab === 'services' ? 'Thêm dịch vụ' : 'Thêm sản phẩm';
    $('service-product-dialog').showModal();
    $('service-name').focus();
  }

  function closeProductDialog() {
    if (state.productFormDirty && !window.confirm('Bỏ các thay đổi chưa lưu?')) return;
    resetProductForm();
    const dialog = $('service-product-dialog');
    if (dialog.open) dialog.close();
  }

  function editProduct(product) {
    state.selectedServiceProductId = product.id;
    state.serviceDetailDismissed = false;
    $('service-product-id').value = product.id;
    $('service-name').value = product.name;
    $('service-category').value = productCategory(product);
    $('service-type').value = product.type || 'food';
    $('service-price').value = String(product.price);
    $('service-icon').value = product.icon || '';
    $('service-description').value = product.description || '';
    $('service-enabled').checked = Boolean(product.enabled);
    $('service-image-input').value = '';
    state.productImageFile = null;
    if (state.productImagePreviewUrl) URL.revokeObjectURL(state.productImagePreviewUrl);
    state.productImagePreviewUrl = '';
    state.productImageUrl = product.imageUrl || '';
    renderProductImagePreview();
    $('service-form-title').textContent = `Sửa · ${product.name}`;
    $('service-product-reset').textContent = 'Hủy';
    $('service-recipe-lines').replaceChildren();
    const recipe = Array.isArray(product.recipe) ? product.recipe : [];
    recipe.forEach((line) => appendRecipeLine(line));
    if (recipe.length === 0) appendRecipeLine();
    state.productFormDirty = false;
    $('service-product-dialog').showModal();
    $('service-name').focus();
  }

  function catalogProductsForTab() {
    if (state.catalogTab === 'services') {
      return state.products.filter((product) => product.type === 'service');
    }
    if (state.catalogTab === 'products') {
      return state.products.filter((product) => product.type !== 'service');
    }
    return state.products;
  }

  function appendCatalogImage(container, product, className) {
    const visual = document.createElement('div');
    visual.className = className;
    if (product.imageUrl) {
      const image = document.createElement('img');
      image.src = product.imageUrl;
      image.alt = '';
      image.loading = 'lazy';
      image.addEventListener('error', () => {
        image.remove();
        visual.classList.remove('has-image');
      }, { once: true });
      visual.classList.add('has-image');
      visual.appendChild(image);
    }
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#${product.type === 'service' ? 'icon-cpu' : product.type === 'drink' ? 'icon-drink' : 'icon-food'}`);
    icon.appendChild(use);
    visual.appendChild(icon);
    return visual;
  }

  function renderServiceCategories(products) {
    const container = $('service-category-list');
    const availableProducts = products.filter((product) => !product.archived);
    const categories = ['Tất cả', ...new Set(availableProducts.map(productCategory))];
    if (!categories.includes(state.catalogCategory)) state.catalogCategory = 'Tất cả';
    container.replaceChildren();
    categories.forEach((category) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `services-category${state.catalogCategory === category ? ' is-active' : ''}`;
      button.dataset.catalogCategory = category;
      button.setAttribute('aria-pressed', String(state.catalogCategory === category));
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', `#${category === 'Tất cả' ? 'icon-grid' : catalogCategoryIcon(category)}`);
      icon.appendChild(use);
      const name = document.createElement('span');
      name.textContent = category;
      const count = document.createElement('span');
      count.className = 'services-category-count';
      count.textContent = String(
        category === 'Tất cả' ? availableProducts.length : availableProducts.filter((product) => productCategory(product) === category).length
      );
      button.append(icon, name, count);
      container.appendChild(button);
    });
  }

  function renderCatalogFeature() {
    const container = $('service-catalog-note');
    container.replaceChildren();
    const products = state.products.filter((product) => !product.archived && product.enabled);
    const featured = products.find((product) => /combo/i.test(`${product.name} ${productCategory(product)}`)) || products[0];
    container.classList.toggle('has-featured-product', Boolean(featured));
    if (!featured) {
      const icon = document.createElement('span');
      icon.className = 'services-catalog-note-icon';
      icon.setAttribute('aria-hidden', 'true');
      const iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const iconUse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      iconUse.setAttribute('href', '#icon-box');
      iconSvg.appendChild(iconUse);
      icon.appendChild(iconSvg);
      const title = document.createElement('strong');
      title.textContent = 'Danh mục dùng chung';
      const description = document.createElement('span');
      description.textContent = 'Sản phẩm được đồng bộ với POS và HẺM HUB.';
      const link = document.createElement('a');
      link.href = '/hub';
      link.target = '_blank';
      link.rel = 'noreferrer';
      link.textContent = 'Mở thực đơn';
      const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      arrow.setAttribute('aria-hidden', 'true');
      const arrowUse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      arrowUse.setAttribute('href', '#icon-chevron');
      arrow.appendChild(arrowUse);
      link.appendChild(arrow);
      container.append(icon, title, description, link);
      return;
    }

    const visual = appendCatalogImage(container, featured, 'services-featured-visual');
    visual.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'services-featured-label';
    label.textContent = /combo/i.test(`${featured.name} ${productCategory(featured)}`) ? 'COMBO NỔI BẬT' : 'SẢN PHẨM ĐANG BÁN';
    const title = document.createElement('strong');
    title.className = 'services-featured-name';
    title.textContent = featured.name;
    const price = document.createElement('strong');
    price.className = 'services-featured-price';
    price.textContent = Number(featured.price) >= 1000
      ? `${Math.round(Number(featured.price) / 1000)}K`
      : formatCurrency.format(featured.price);
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'services-featured-action';
    action.dataset.selectFeaturedProduct = featured.id;
    action.textContent = 'Xem sản phẩm';
    action.setAttribute('aria-label', `Xem chi tiết ${featured.name}`);
    container.append(visual, label, title, price, action);
  }

  function renderServiceProductDetail(product) {
    const container = $('service-product-detail');
    container.replaceChildren();
    const heading = document.createElement('div');
    heading.className = 'service-detail-heading';
    const title = document.createElement('h2');
    title.textContent = product ? 'Chi tiết sản phẩm' : 'Chi tiết sản phẩm';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'service-detail-close';
    close.dataset.closeProductDetail = 'true';
    close.setAttribute('aria-label', 'Đóng chi tiết sản phẩm');
    const closeIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    closeIcon.setAttribute('aria-hidden', 'true');
    const closeUse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    closeUse.setAttribute('href', '#icon-close');
    closeIcon.appendChild(closeUse);
    close.appendChild(closeIcon);
    heading.append(title, close);
    container.appendChild(heading);

    if (!product) {
      const empty = document.createElement('div');
      empty.className = 'service-detail-empty';
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', '#icon-box');
      icon.appendChild(use);
      const message = document.createElement('strong');
      message.textContent = 'Chọn sản phẩm';
      const hint = document.createElement('span');
      hint.textContent = 'Thông tin và thao tác sẽ hiển thị ở đây.';
      empty.append(icon, message, hint);
      container.appendChild(empty);
      return;
    }

    const image = appendCatalogImage(container, product, 'service-detail-image');
    if (product.imageUrl) {
      const productImage = image.querySelector('img');
      if (productImage) productImage.alt = `Ảnh ${product.name}`;
    }
    container.appendChild(image);

    const summary = document.createElement('div');
    summary.className = 'service-detail-summary';
    const name = document.createElement('h3');
    name.textContent = product.name;
    const price = document.createElement('strong');
    price.className = 'service-detail-price';
    price.textContent = formatCurrency.format(product.price);
    const status = productStatus(product);
    const badge = document.createElement('span');
    badge.className = `service-status-badge ${status.className}`;
    badge.textContent = status.label;
    summary.append(name, price, badge);
    container.appendChild(summary);

    const info = document.createElement('dl');
    info.className = 'service-detail-info';
    const rows = [
      ['Danh mục', productCategory(product)],
      ['Loại', { food: 'Món ăn', drink: 'Thức uống', retail: 'Bán lẻ', service: 'Dịch vụ' }[product.type] || 'Sản phẩm'],
      ['Kho / công thức', Array.isArray(product.recipe) && product.recipe.length ? `${product.recipe.length} nguyên liệu` : 'Không theo dõi kho']
    ];
    if (product.availability?.available === false && product.availability.reason) {
      rows.push(['Tình trạng kho', product.availability.reason]);
    }
    rows.forEach(([label, value]) => {
      const row = document.createElement('div');
      row.className = 'service-detail-info-row';
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value;
      row.append(term, detail);
      info.appendChild(row);
    });
    container.appendChild(info);

    const description = document.createElement('div');
    description.className = 'service-detail-description';
    const descriptionHeading = document.createElement('h4');
    descriptionHeading.textContent = 'Mô tả';
    const descriptionText = document.createElement('p');
    descriptionText.textContent = product.description || 'Chưa có mô tả.';
    description.append(descriptionHeading, descriptionText);
    container.appendChild(description);

    if (!product.archived) {
      const actions = document.createElement('div');
      actions.className = 'service-detail-actions';
      actions.append(
        createButton('Chỉnh sửa', 'service-detail-edit', 'editProduct', product.id, `Chỉnh sửa ${product.name}`),
        createButton(product.enabled ? 'Ngừng bán' : 'Bật bán', 'service-detail-toggle', 'toggleProduct', product.id, `${product.enabled ? 'Ngừng bán' : 'Bật bán'} ${product.name}`),
        createButton('Lưu trữ', 'service-detail-archive', 'archiveProduct', product.id, `Lưu trữ ${product.name}`)
      );
      container.appendChild(actions);
    }
  }

  function renderCategoryCards(products, container) {
    const grouped = new Map();
    products.forEach((product) => {
      const category = productCategory(product);
      if (!grouped.has(category)) grouped.set(category, []);
      grouped.get(category).push(product);
    });
    if (grouped.size === 0) {
      appendEmpty(container, 'Chưa có danh mục phù hợp. Hãy thêm sản phẩm để tạo danh mục đầu tiên.');
      return;
    }
    grouped.forEach((items, category) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'services-category-card';
      card.dataset.selectCatalogCategory = category;
      card.setAttribute('aria-label', `Xem danh mục ${category}, ${items.length} sản phẩm`);
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', `#${catalogCategoryIcon(category)}`);
      icon.appendChild(use);
      const name = document.createElement('strong');
      name.textContent = category;
      const count = document.createElement('span');
      count.textContent = `${items.length} sản phẩm`;
      card.append(icon, name, count);
      container.appendChild(card);
    });
  }

  function renderServices() {
    const allProducts = catalogProductsForTab();
    renderServiceCategories(allProducts);
    renderCatalogFeature();
    $('service-products-count').textContent = String(state.products.filter((product) => product.type !== 'service' && !product.archived).length);
    $('service-services-count').textContent = String(state.products.filter((product) => product.type === 'service' && !product.archived).length);
    document.querySelectorAll('[data-catalog-tab]').forEach((button) => {
      const active = button.dataset.catalogTab === state.catalogTab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('[data-catalog-view]').forEach((button) => {
      const active = button.dataset.catalogView === state.catalogView;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    const query = state.catalogSearch.trim().toLocaleLowerCase('vi');
    const filteredProducts = allProducts.filter((product) => {
      const matchesCategory = state.catalogCategory === 'Tất cả' || productCategory(product) === state.catalogCategory;
      const matchesQuery = !query ||
        `${product.name || ''} ${productCategory(product)} ${product.description || ''}`.toLocaleLowerCase('vi').includes(query);
      const matchesStatus = state.catalogStatus === 'archived'
        ? Boolean(product.archived)
        : state.catalogStatus === 'enabled'
          ? !product.archived && product.enabled && product.availability?.available !== false
          : state.catalogStatus === 'disabled'
            ? !product.archived && !product.enabled
            : state.catalogStatus === 'unavailable'
              ? !product.archived && product.enabled && product.availability?.available === false
              : !product.archived;
      const price = Number(product.price) || 0;
      const matchesPrice = state.catalogPrice === 'under-10000'
        ? price < 10000
        : state.catalogPrice === '10000-30000'
          ? price >= 10000 && price <= 30000
          : state.catalogPrice === '30000-100000'
            ? price > 30000 && price <= 100000
            : state.catalogPrice === 'over-100000'
              ? price > 100000
              : true;
      return matchesCategory && matchesQuery && matchesStatus && matchesPrice;
    });

    const title = state.catalogTab === 'categories'
      ? 'Danh mục'
      : state.catalogCategory !== 'Tất cả'
        ? state.catalogCategory
        : state.catalogTab === 'services' ? 'Tất cả dịch vụ' : 'Tất cả sản phẩm';
    $('service-catalog-title').textContent = title;
    $('service-catalog-hint').textContent = state.catalogTab === 'categories'
      ? 'Chọn danh mục để lọc sản phẩm.'
      : 'Chọn một sản phẩm để xem thông tin và thao tác.';
    $('service-item-count').textContent = state.catalogTab === 'categories'
      ? `${new Set(filteredProducts.map(productCategory)).size} danh mục`
      : `${filteredProducts.length} mục`;
    const container = $('service-items-list');
    container.replaceChildren();
    container.classList.toggle('is-list', state.catalogView === 'list');
    container.classList.toggle('is-category-view', state.catalogTab === 'categories');
    if (state.catalogTab === 'categories') {
      renderCategoryCards(filteredProducts, container);
      renderServiceProductDetail(null);
      return;
    }

    if (filteredProducts.length === 0) {
      appendEmpty(container, state.catalogSearch || state.catalogCategory !== 'Tất cả' || state.catalogStatus !== 'all' || state.catalogPrice !== 'all'
        ? 'Không tìm thấy mục phù hợp. Thử đổi bộ lọc hoặc xóa nội dung tìm kiếm.'
        : 'Chưa có sản phẩm. Thêm sản phẩm đầu tiên để bắt đầu quản lý catalog.');
      renderServiceProductDetail(null);
      return;
    }

    let selectedProduct = filteredProducts.find((product) => product.id === state.selectedServiceProductId);
    if (!selectedProduct && !state.serviceDetailDismissed) selectedProduct = filteredProducts[0];
    state.selectedServiceProductId = selectedProduct ? selectedProduct.id : null;
    filteredProducts.forEach((product) => {
      const status = productStatus(product);
      const recipe = Array.isArray(product.recipe) ? product.recipe : [];
      const card = document.createElement('article');
      card.className = `service-product-card${selectedProduct?.id === product.id ? ' is-selected' : ''}${product.archived ? ' is-archived' : ''}`;

      const imageButton = document.createElement('button');
      imageButton.type = 'button';
      imageButton.className = 'service-product-card-image';
      imageButton.dataset.selectProduct = product.id;
      imageButton.setAttribute('aria-label', `Xem chi tiết ${product.name}`);
      imageButton.setAttribute('aria-pressed', String(selectedProduct?.id === product.id));
      const visual = appendCatalogImage(imageButton, product, 'service-product-visual');
      const badge = document.createElement('span');
      badge.className = `service-status-badge ${status.className}`;
      badge.textContent = status.label;
      visual.appendChild(badge);
      imageButton.appendChild(visual);
      card.appendChild(imageButton);

      if (!product.archived) {
        const menu = document.createElement('details');
        menu.className = 'service-product-menu';
        const summary = document.createElement('summary');
        summary.setAttribute('aria-label', `Thao tác với ${product.name}`);
        const menuIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        menuIcon.setAttribute('aria-hidden', 'true');
        const menuUse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        menuUse.setAttribute('href', '#icon-more');
        menuIcon.appendChild(menuUse);
        summary.appendChild(menuIcon);
        const menuItems = document.createElement('div');
        menuItems.className = 'service-product-menu-items';
        menuItems.append(
          createButton('Chỉnh sửa', 'service-product-menu-item', 'editProduct', product.id),
          createButton(product.enabled ? 'Ngừng bán' : 'Bật bán', 'service-product-menu-item', 'toggleProduct', product.id),
          createButton('Lưu trữ', 'service-product-menu-item is-danger', 'archiveProduct', product.id)
        );
        menu.append(summary, menuItems);
        card.appendChild(menu);
      }

      const main = document.createElement('div');
      main.className = 'service-product-card-content';
      const name = document.createElement('button');
      name.type = 'button';
      name.className = 'service-product-card-name';
      name.dataset.selectProduct = product.id;
      name.setAttribute('aria-pressed', String(selectedProduct?.id === product.id));
      name.textContent = product.name;
      const meta = document.createElement('span');
      meta.className = 'service-product-card-meta';
      meta.textContent = recipe.length ? `${productCategory(product)} · ${recipe.length} nguyên liệu` : productCategory(product);
      const footer = document.createElement('div');
      footer.className = 'service-product-card-footer';
      const price = document.createElement('strong');
      price.textContent = formatCurrency.format(product.price);
      const detailButton = createButton('Chi tiết', 'service-product-card-action', 'selectProduct', product.id, `Xem chi tiết ${product.name}`);
      footer.append(price, detailButton);
      main.append(name, meta, footer);
      card.appendChild(main);
      container.appendChild(card);
    });
    renderServiceProductDetail(selectedProduct);
  }

  function transactionTimestamp(order) {
    if (order.status === 'cancelled') return order.cancelledAt || order.createdAt;
    if (order.status === 'refunded') return order.refundedAt || order.completedAt || order.createdAt;
    return order.completedAt || order.createdAt;
  }

  function transactionDayKey(timestamp) {
    const parts = transactionDayFormat.formatToParts(new Date(timestamp));
    const value = (type) => parts.find((part) => part.type === type)?.value || '';
    return `${value('year')}-${value('month')}-${value('day')}`;
  }

  function transactionOrderCode(order) {
    return `#HD${String(order.orderNumber || '').padStart(4, '0')}`;
  }

  function transactionProductType(item, productById) {
    const product = productById.get(item.id);
    const category = String(product?.category || '').toLocaleLowerCase('vi');
    if (category.includes('combo')) return 'combo';
    if (product?.type === 'drink' || category.includes('thức uống') || category.includes('nước uống')) return 'drink';
    if (product?.type === 'service') return 'service';
    if (product?.type === 'retail') return 'retail';
    if (product?.type === 'food') return 'food';
    return 'other';
  }

  function transactionPaymentMethod(order) {
    return ['cash', 'transfer', 'other'].includes(order.paymentMethod) ? order.paymentMethod : 'unknown';
  }

  function transactionPaymentLabel(method) {
    return {
      cash: 'Tiền mặt',
      transfer: 'Chuyển khoản',
      other: 'Khác',
      unknown: 'Chưa ghi nhận'
    }[method] || 'Chưa ghi nhận';
  }

  function transactionStatus(order) {
    return {
      completed: { label: 'Hoàn thành', className: 'is-completed' },
      refunded: { label: 'Đã hoàn tiền', className: 'is-refunded' },
      cancelled: { label: 'Đã hủy', className: 'is-cancelled' }
    }[order.status] || { label: 'Không xác định', className: 'is-unknown' };
  }

  function transactionIcon(symbol) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#${symbol}`);
    svg.appendChild(use);
    return svg;
  }

  function allTransactions() {
    return state.orders
      .filter((order) => ['completed', 'refunded', 'cancelled'].includes(order.status))
      .sort((a, b) => transactionTimestamp(b) - transactionTimestamp(a));
  }

  function renderTransactionCategoryExtras(transactions, productById) {
    const container = $('transaction-category-filters');
    if (!container) return;
    const labels = { retail: 'Bán lẻ', other: 'Khác' };
    const kinds = new Set(transactions.flatMap((order) =>
      order.items.map((item) => transactionProductType(item, productById))));
    Object.entries(labels).forEach(([kind, label]) => {
      if (!kinds.has(kind) || container.querySelector(`[data-transaction-category="${kind}"]`)) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'transaction-category';
      button.dataset.transactionCategory = kind;
      button.setAttribute('aria-pressed', 'false');
      button.textContent = label;
      container.appendChild(button);
    });
  }

  function updateTransactionPcOptions(transactions) {
    const select = $('transaction-pc-filter');
    if (!select) return;
    const numbers = [...new Set(transactions.map((order) => order.pcNumber)
      .filter((number) => Number.isInteger(number)))].sort((a, b) => a - b);
    const signature = numbers.join(',');
    if (select.dataset.options === signature) return;
    const selected = state.transactionPc;
    select.replaceChildren(new Option('Tất cả PC', 'all'), new Option('Tại quầy', 'counter'));
    numbers.forEach((number) => {
      const label = `PC ${String(number).padStart(2, '0')}`;
      select.add(new Option(label, String(number)));
    });
    select.dataset.options = signature;
    if (selected !== 'all' && selected !== 'counter' && !numbers.includes(Number(selected))) {
      state.transactionPc = 'all';
    }
    select.value = state.transactionPc;
  }

  function transactionsForCurrentFilters(transactions) {
    const productById = new Map(state.products.map((product) => [product.id, product]));
    const query = state.transactionSearch.trim().toLocaleLowerCase('vi');
    return transactions.filter((order) => {
      if (state.transactionDate && transactionDayKey(transactionTimestamp(order)) !== state.transactionDate) return false;
      if (state.transactionCategory !== 'all' &&
          !order.items.some((item) => transactionProductType(item, productById) === state.transactionCategory)) return false;
      if (state.transactionPc === 'counter' && Number.isInteger(order.pcNumber)) return false;
      if (state.transactionPc !== 'all' && state.transactionPc !== 'counter' &&
          order.pcNumber !== Number(state.transactionPc)) return false;
      if (state.transactionPayment !== 'all' &&
          transactionPaymentMethod(order) !== state.transactionPayment) return false;
      if (!query) return true;
      const searchText = [
        transactionOrderCode(order),
        order.id,
        order.pcNumber ? `pc ${String(order.pcNumber).padStart(2, '0')}` : 'tại quầy',
        order.createdBy,
        order.completedBy,
        transactionPaymentLabel(transactionPaymentMethod(order)),
        ...order.items.map((item) => item.name)
      ].join(' ').toLocaleLowerCase('vi');
      return searchText.includes(query);
    });
  }

  function renderTransactionStats(transactions, productById) {
    const daily = transactions.filter((order) =>
      !state.transactionDate || transactionDayKey(transactionTimestamp(order)) === state.transactionDate);
    const completed = daily.filter((order) => order.status === 'completed');
    let foodRevenue = 0;
    let drinkRevenue = 0;
    completed.forEach((order) => {
      order.items.forEach((item) => {
        const lineTotal = Number.isFinite(item.lineTotal) ? item.lineTotal : item.unitPrice * item.quantity;
        const type = transactionProductType(item, productById);
        if (type === 'food' || type === 'combo') foodRevenue += lineTotal;
        if (type === 'drink') drinkRevenue += lineTotal;
      });
    });
    $('transaction-stat-count').textContent = daily.length.toLocaleString('vi-VN');
    $('transaction-stat-total').textContent = formatCurrency.format(
      completed.reduce((total, order) => total + order.total, 0)
    );
    $('transaction-stat-food').textContent = formatCurrency.format(foodRevenue);
    $('transaction-stat-drinks').textContent = formatCurrency.format(drinkRevenue);
    const otherOrders = daily.length - completed.length;
    $('transaction-stat-count').nextElementSibling.textContent = otherOrders
      ? `${completed.length.toLocaleString('vi-VN')} hoàn tất · ${otherOrders.toLocaleString('vi-VN')} hủy/hoàn tiền`
      : 'Đơn hoàn tất trong ngày';
  }

  function renderTransactionPagination(transactions) {
    const pageCount = Math.ceil(transactions.length / 10);
    state.transactionPage = Math.max(1, Math.min(state.transactionPage, pageCount || 1));
    const pages = $('transaction-pagination');
    pages.replaceChildren();
    const firstPage = Math.max(1, Math.min(state.transactionPage - 2, pageCount - 4));
    const lastPage = Math.min(pageCount, firstPage + 4);
    for (let page = firstPage; page <= lastPage; page += 1) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'transaction-page-number';
      button.textContent = String(page);
      button.dataset.transactionPage = String(page);
      button.setAttribute('aria-label', `Trang ${page}`);
      button.setAttribute('aria-current', page === state.transactionPage ? 'page' : 'false');
      pages.appendChild(button);
    }
    $('transaction-page-prev').disabled = state.transactionPage <= 1;
    $('transaction-page-next').disabled = state.transactionPage >= pageCount;
    const start = transactions.length ? (state.transactionPage - 1) * 10 + 1 : 0;
    const end = Math.min(state.transactionPage * 10, transactions.length);
    $('transaction-page-label').textContent = transactions.length
      ? `Hiển thị ${start}–${end} / ${transactions.length.toLocaleString('vi-VN')} đơn`
      : 'Hiển thị 0 đơn';
    return transactions.slice((state.transactionPage - 1) * 10, state.transactionPage * 10);
  }

  function renderTransactionRows(transactions, productById) {
    const tableBody = $('transaction-table');
    tableBody.replaceChildren();
    if (transactions.length === 0) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 8;
      cell.className = 'transaction-empty-cell';
      const empty = document.createElement('div');
      empty.className = 'transaction-empty';
      empty.append(transactionIcon('icon-receipt'));
      const title = document.createElement('strong');
      title.textContent = 'Chưa có giao dịch phù hợp';
      const message = document.createElement('span');
      message.textContent = 'Thử đổi ngày hoặc bộ lọc để xem thêm đơn hàng.';
      empty.append(title, message);
      cell.appendChild(empty);
      row.appendChild(cell);
      tableBody.appendChild(row);
      return;
    }

    transactions.forEach((order) => {
      const row = document.createElement('tr');
      row.className = 'transaction-row';
      row.dataset.transactionId = order.id;
      if (order.id === state.selectedTransactionId) row.classList.add('is-selected');
      const timestamp = transactionTimestamp(order);
      const time = document.createElement('time');
      time.dateTime = new Date(timestamp).toISOString();
      time.textContent = transactionTimeFormat.format(timestamp);
      createCell(row, '').appendChild(time);
      const codeCell = createCell(row, '', 'transaction-order-code');
      codeCell.textContent = transactionOrderCode(order);
      createCell(row, Number.isInteger(order.pcNumber)
        ? `PC ${String(order.pcNumber).padStart(2, '0')}`
        : 'Tại quầy', 'transaction-pc');

      const itemsCell = document.createElement('td');
      const itemPreview = document.createElement('div');
      itemPreview.className = 'transaction-items-preview';
      order.items.slice(0, 2).forEach((item) => {
        const line = document.createElement('span');
        line.textContent = `${item.name} × ${item.quantity}`;
        itemPreview.appendChild(line);
      });
      if (order.items.length > 2) {
        const more = document.createElement('small');
        more.textContent = `+${order.items.length - 2} món khác`;
        itemPreview.appendChild(more);
      }
      itemsCell.appendChild(itemPreview);
      row.appendChild(itemsCell);
      createCell(row, formatCurrency.format(order.total), 'transaction-money');

      const paymentCell = document.createElement('td');
      const paymentBadge = document.createElement('span');
      paymentBadge.className = `transaction-payment transaction-payment--${transactionPaymentMethod(order)}`;
      paymentBadge.append(transactionIcon(
        transactionPaymentMethod(order) === 'cash' ? 'icon-wallet' : 'icon-receipt'
      ));
      paymentBadge.appendChild(document.createTextNode(transactionPaymentLabel(transactionPaymentMethod(order))));
      paymentCell.appendChild(paymentBadge);
      row.appendChild(paymentCell);

      const status = transactionStatus(order);
      const statusCell = document.createElement('td');
      const statusBadge = document.createElement('span');
      statusBadge.className = `transaction-status-badge ${status.className}`;
      statusBadge.append(transactionIcon(
        order.status === 'completed' ? 'icon-check' : 'icon-alert'
      ));
      statusBadge.appendChild(document.createTextNode(status.label));
      statusCell.appendChild(statusBadge);
      row.appendChild(statusCell);

      const actionCell = document.createElement('td');
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'transaction-row-action';
      action.setAttribute('aria-label', `Xem chi tiết ${transactionOrderCode(order)}`);
      action.appendChild(transactionIcon('icon-more'));
      actionCell.appendChild(action);
      row.appendChild(actionCell);
      tableBody.appendChild(row);
    });
  }

  function renderTransactionDetails(order, productById) {
    const panel = $('transaction-details');
    const container = $('transaction-detail-content');
    panel.hidden = state.transactionDetailDismissed;
    container.replaceChildren();
    if (!order) {
      const empty = document.createElement('div');
      empty.className = 'transaction-detail-empty';
      empty.append(transactionIcon('icon-receipt'));
      const title = document.createElement('strong');
      title.textContent = 'Chọn một giao dịch';
      const description = document.createElement('span');
      description.textContent = 'Thông tin món, thanh toán và trạng thái đơn sẽ hiển thị tại đây.';
      empty.append(title, description);
      container.appendChild(empty);
      return;
    }

    const header = document.createElement('header');
    header.className = 'transaction-detail-header';
    const titleGroup = document.createElement('div');
    const kicker = document.createElement('span');
    kicker.className = 'transaction-detail-kicker';
    kicker.textContent = 'CHI TIẾT ĐƠN HÀNG';
    const title = document.createElement('h2');
    title.textContent = transactionOrderCode(order);
    titleGroup.append(kicker, title);
    const close = document.createElement('button');
    close.type = 'button';
    close.id = 'transaction-detail-close';
    close.className = 'transaction-detail-close';
    close.setAttribute('aria-label', 'Đóng chi tiết đơn hàng');
    close.appendChild(transactionIcon('icon-close'));
    header.append(titleGroup, close);
    container.appendChild(header);

    const status = transactionStatus(order);
    const orderStatus = document.createElement('span');
    orderStatus.className = `transaction-status-badge ${status.className}`;
    orderStatus.append(transactionIcon(order.status === 'completed' ? 'icon-check' : 'icon-alert'));
    orderStatus.appendChild(document.createTextNode(status.label));
    const meta = document.createElement('div');
    meta.className = 'transaction-detail-meta';
    const dateMeta = document.createElement('span');
    dateMeta.append(transactionIcon('icon-clock'), document.createTextNode(formatDate.format(transactionTimestamp(order))));
    const machineMeta = document.createElement('span');
    machineMeta.append(transactionIcon('icon-monitor'), document.createTextNode(
      Number.isInteger(order.pcNumber) ? `PC ${String(order.pcNumber).padStart(2, '0')}` : 'Tại quầy'
    ));
    meta.append(dateMeta, machineMeta);
    const summary = document.createElement('div');
    summary.className = 'transaction-detail-summary';
    summary.append(orderStatus, meta);
    container.appendChild(summary);

    const itemsHeading = document.createElement('h3');
    itemsHeading.className = 'transaction-detail-section-title';
    itemsHeading.textContent = 'Món đã đặt';
    container.appendChild(itemsHeading);
    const itemsList = document.createElement('ul');
    itemsList.className = 'transaction-detail-items';
    let subtotal = 0;
    order.items.forEach((item) => {
      const product = productById.get(item.id);
      const type = transactionProductType(item, productById);
      const lineTotal = Number.isFinite(item.lineTotal) ? item.lineTotal : item.unitPrice * item.quantity;
      subtotal += lineTotal;
      const listItem = document.createElement('li');
      listItem.className = 'transaction-detail-item';
      const thumb = document.createElement('span');
      thumb.className = `transaction-item-thumb transaction-item-thumb--${type}`;
      if (product?.imageUrl) {
        const image = document.createElement('img');
        image.src = product.imageUrl;
        image.alt = '';
        image.loading = 'lazy';
        image.addEventListener('error', () => {
          image.remove();
          thumb.appendChild(transactionIcon(type === 'drink' ? 'icon-drink' : 'icon-food'));
        }, { once: true });
        thumb.appendChild(image);
      } else {
        thumb.appendChild(transactionIcon(type === 'drink' ? 'icon-drink' : 'icon-food'));
      }
      const description = document.createElement('span');
      description.className = 'transaction-item-description';
      const name = document.createElement('strong');
      name.textContent = item.name;
      const price = document.createElement('small');
      price.textContent = `${formatCurrency.format(item.unitPrice)} × ${item.quantity}`;
      description.append(name, price);
      const total = document.createElement('strong');
      total.className = 'transaction-item-total';
      total.textContent = formatCurrency.format(lineTotal);
      listItem.append(thumb, description, total);
      itemsList.appendChild(listItem);
    });
    container.appendChild(itemsList);

    const totals = document.createElement('div');
    totals.className = 'transaction-detail-totals';
    const subtotalRow = document.createElement('div');
    subtotalRow.append(document.createElement('span'), document.createElement('strong'));
    subtotalRow.firstElementChild.textContent = 'Tạm tính';
    subtotalRow.lastElementChild.textContent = formatCurrency.format(subtotal);
    const totalRow = document.createElement('div');
    totalRow.className = 'transaction-detail-grand-total';
    totalRow.append(document.createElement('span'), document.createElement('strong'));
    totalRow.firstElementChild.textContent = 'Tổng cộng';
    totalRow.lastElementChild.textContent = formatCurrency.format(order.total);
    totals.append(subtotalRow, totalRow);
    container.appendChild(totals);

    const payment = document.createElement('div');
    payment.className = `transaction-detail-payment transaction-payment--${transactionPaymentMethod(order)}`;
    payment.append(transactionIcon(
      transactionPaymentMethod(order) === 'cash' ? 'icon-wallet' : 'icon-receipt'
    ));
    payment.append(document.createElement('span'), document.createElement('strong'));
    payment.querySelector('span').textContent = 'Thanh toán';
    payment.querySelector('strong').textContent = transactionPaymentLabel(transactionPaymentMethod(order));
    container.appendChild(payment);

    const sourceLabels = { pos: 'Thu ngân', website: 'Website', staff: 'Nhân viên' };
    const source = document.createElement('p');
    source.className = 'transaction-detail-source';
    source.textContent = `${sourceLabels[order.source] || 'Nguồn đơn'} · ${order.createdBy || order.completedBy || 'Thu ngân'}`;
    container.appendChild(source);

    const print = document.createElement('button');
    print.type = 'button';
    print.id = 'transaction-print';
    print.className = 'transaction-print-button';
    print.append(transactionIcon('icon-receipt'), document.createTextNode('In hóa đơn'));
    container.appendChild(print);
  }

  function focusTransactionAction(orderId) {
    const row = Array.from($('transaction-table').querySelectorAll('[data-transaction-id]'))
      .find((item) => item.dataset.transactionId === orderId);
    row?.querySelector('.transaction-row-action')?.focus();
  }

  function renderTransactions() {
    const tableBody = $('transaction-table');
    if (!tableBody) return;
    const transactions = allTransactions();
    const productById = new Map(state.products.map((product) => [product.id, product]));
    renderTransactionCategoryExtras(transactions, productById);
    updateTransactionPcOptions(transactions);
    renderTransactionStats(transactions, productById);

    document.querySelectorAll('[data-transaction-category]').forEach((button) => {
      const active = button.dataset.transactionCategory === state.transactionCategory;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const filtered = transactionsForCurrentFilters(transactions);
    const pageItems = renderTransactionPagination(filtered);
    renderTransactionRows(pageItems, productById);
    const selected = filtered.find((order) => order.id === state.selectedTransactionId) || filtered[0] || null;
    state.selectedTransactionId = selected?.id || null;
    renderTransactionDetails(selected, productById);
  }

  function initializeTransactionControls() {
    const dateInput = $('transaction-date');
    if (!state.transactionDate) state.transactionDate = transactionDayKey(Date.now());
    dateInput.value = state.transactionDate;
    $('transaction-pc-filter').value = state.transactionPc;
    $('transaction-payment-filter').value = state.transactionPayment;

    $('transaction-category-filters').addEventListener('click', (event) => {
      const button = event.target.closest('[data-transaction-category]');
      if (!button) return;
      state.transactionCategory = button.dataset.transactionCategory;
      state.transactionPage = 1;
      renderTransactions();
      $('transaction-category-filters')
        .querySelector(`[data-transaction-category="${state.transactionCategory}"]`)?.focus();
    });
    $('transaction-pc-filter').addEventListener('change', (event) => {
      state.transactionPc = event.currentTarget.value;
      state.transactionPage = 1;
      renderTransactions();
    });
    $('transaction-payment-filter').addEventListener('change', (event) => {
      state.transactionPayment = event.currentTarget.value;
      state.transactionPage = 1;
      renderTransactions();
    });
    dateInput.addEventListener('change', (event) => {
      state.transactionDate = event.currentTarget.value;
      state.transactionPage = 1;
      renderTransactions();
    });
    $('transaction-search').addEventListener('input', (event) => {
      state.transactionSearch = event.currentTarget.value;
      $('machine-search').value = state.transactionSearch;
      state.transactionPage = 1;
      renderTransactions();
    });
    document.addEventListener('hem:transaction-search', (event) => {
      state.transactionSearch = typeof event.detail === 'string' ? event.detail : '';
      $('transaction-search').value = state.transactionSearch;
      state.transactionPage = 1;
      renderTransactions();
    });
    $('transaction-table').addEventListener('click', (event) => {
      const row = event.target.closest('[data-transaction-id]');
      if (!row) return;
      const actionButton = event.target.closest('.transaction-row-action');
      const orderId = row.dataset.transactionId;
      state.selectedTransactionId = orderId;
      state.transactionDetailDismissed = false;
      renderTransactions();
      if (actionButton) focusTransactionAction(orderId);
    });
    $('transaction-pagination').addEventListener('click', (event) => {
      const button = event.target.closest('[data-transaction-page]');
      if (!button) return;
      state.transactionPage = Number(button.dataset.transactionPage);
      renderTransactions();
      $('transaction-pagination')
        .querySelector(`[data-transaction-page="${state.transactionPage}"]`)?.focus();
    });
    $('transaction-page-prev').addEventListener('click', () => {
      state.transactionPage -= 1;
      renderTransactions();
    });
    $('transaction-page-next').addEventListener('click', () => {
      state.transactionPage += 1;
      renderTransactions();
    });
    $('transaction-detail-content').addEventListener('click', (event) => {
      if (event.target.closest('#transaction-detail-close')) {
        const selectedId = state.selectedTransactionId;
        state.transactionDetailDismissed = true;
        renderTransactions();
        focusTransactionAction(selectedId);
      }
      if (event.target.closest('#transaction-print')) window.print();
    });
    $('transaction-export').addEventListener('click', () => {
      const rows = transactionsForCurrentFilters(allTransactions());
      if (!rows.length) {
        showCashierToast('Chưa có dữ liệu', 'Điều chỉnh bộ lọc để xuất báo cáo giao dịch.');
        return;
      }
      const quote = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
      const csvRows = [
        ['Mã đơn', 'Thời gian', 'PC', 'Món đã đặt', 'Số lượng', 'Tổng tiền', 'Phương thức', 'Trạng thái'],
        ...rows.map((order) => [
          transactionOrderCode(order),
          formatDate.format(transactionTimestamp(order)),
          Number.isInteger(order.pcNumber) ? `PC ${String(order.pcNumber).padStart(2, '0')}` : 'Tại quầy',
          order.items.map((item) => item.name).join(', '),
          order.items.reduce((quantity, item) => quantity + item.quantity, 0),
          order.total,
          transactionPaymentLabel(transactionPaymentMethod(order)),
          transactionStatus(order).label
        ])
      ];
      const csv = `\ufeff${csvRows.map((row) => row.map(quote).join(',')).join('\r\n')}`;
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `hem-giao-dich-${state.transactionDate || 'tat-ca'}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  async function loadBusinessData() {
    try {
      const [catalogResult, inventoryResult, orderResult] = await Promise.all([
        requestJson('/api/admin/catalog'),
        requestJson('/api/admin/inventory'),
        requestJson('/api/admin/food-orders')
      ]);
      state.products = catalogResult.items;
      document.dispatchEvent(new CustomEvent('hem:business-catalog', { detail: state.products }));
      state.inventory = inventoryResult.items;
      document.dispatchEvent(new CustomEvent('hem:business-inventory', { detail: state.inventory }));
      state.receipts = inventoryResult.receipts;
      state.ledger = inventoryResult.ledger;
      state.orders = [
        ...orderResult.activeOrders,
        ...orderResult.completedOrders,
        ...(orderResult.cancelledOrders || []),
        ...(orderResult.refundedOrders || [])
      ];
      renderPos();
      renderInventory();
      renderServices();
      renderTransactions();
      document.dispatchEvent(new CustomEvent('hem:business-orders', { detail: state.orders }));
    } catch (error) {
      console.error('Không thể tải dữ liệu POS, catalog và kho:', error);
      ['pos-feedback', 'inventory-item-feedback', 'service-product-feedback'].forEach((id) => {
        const element = $(id);
        if (element && !element.hidden) setFeedback(element, error instanceof Error ? error.message : 'Không thể tải dữ liệu.', true);
      });
    }
  }

  function addPosProduct(id) {
    const product = findProduct(id);
    if (state.isSendingFoodOrder || state.isCheckingOut ||
        !product || product.availability?.available === false) return;
    const current = state.cart.get(id) || 0;
    if (current >= 99) {
      setFeedback($('pos-feedback'), `Số lượng ${product.name} tối đa là 99.`, true);
      return;
    }
    state.cart.set(id, current + 1);
    resetCashTender();
    state.checkoutKey = null;
    setFeedback($('pos-feedback'), '');
    renderPos();
  }

  $('pos-category-filters')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-pos-category]');
    if (!button) return;
    state.posCategory = button.dataset.posCategory;
    renderPos();
  });
  $('pos-search')?.addEventListener('input', (event) => {
    state.posSearch = event.target.value;
    renderPos();
  });
  $('pos-product-grid')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-pos-add]');
    if (button) addPosProduct(button.dataset.posAdd);
  });
  $('pos-cart-items')?.addEventListener('click', (event) => {
    if (state.isCheckingOut || state.isSendingFoodOrder) return;
    const button = event.target.closest('[data-pos-change]');
    if (!button) return;
    const id = button.dataset.productId;
    const next = (state.cart.get(id) || 0) + Number(button.dataset.posChange);
    if (next <= 0) state.cart.delete(id);
    else state.cart.set(id, next);
    resetCashTender();
    state.checkoutKey = null;
    renderPos();
  });
  $('pos-checkout')?.addEventListener('click', checkout);
  $('pos-send-food-order')?.addEventListener('click', sendFoodOrder);
  $('pos-pc-select')?.addEventListener('change', renderPosCart);
  $('pos-payment-method')?.addEventListener('change', () => {
    resetCashTender();
    renderPosCart();
  });
  $('pos-cash-received')?.addEventListener('input', () => {
    setFeedback($('pos-feedback'), '');
    renderPosCart();
  });

  $('inventory-item-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = $('inventory-item-id').value;
    const data = {
      name: $('inventory-name').value.trim(),
      category: $('inventory-category').value.trim(),
      baseUnit: $('inventory-base-unit').value.trim(),
      lowStockAt: Number($('inventory-low-stock').value),
      units: []
    };
    try {
      data.units = parseUnits(data.baseUnit, $('inventory-units').value);
      const result = await requestJson(id ? `/api/admin/inventory/items/${encodeURIComponent(id)}` : '/api/admin/inventory/items', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify(data)
      });
      $('inventory-item-form').reset();
      $('inventory-item-id').value = '';
      $('inventory-base-unit').readOnly = false;
      $('inventory-form-title').textContent = 'Thêm mặt hàng';
      $('inventory-item-reset').hidden = true;
      setFeedback($('inventory-item-feedback'), `Đã lưu ${result.item.name}.`);
      await loadBusinessData();
    } catch (error) {
      setFeedback($('inventory-item-feedback'), error instanceof Error ? error.message : 'Không thể lưu mặt hàng kho.', true);
    }
  });
  $('inventory-item-reset')?.addEventListener('click', () => {
    $('inventory-item-form').reset();
    $('inventory-item-id').value = '';
    $('inventory-base-unit').readOnly = false;
    $('inventory-form-title').textContent = 'Thêm mặt hàng';
    $('inventory-item-reset').hidden = true;
    setFeedback($('inventory-item-feedback'), '');
  });
  $('inventory-items-list')?.addEventListener('click', async (event) => {
    const edit = event.target.closest('[data-edit-inventory]');
    const archive = event.target.closest('[data-archive-inventory]');
    if (edit) {
      const item = state.inventory.find((entry) => entry.id === edit.dataset.editInventory);
      if (!item) return;
      $('inventory-item-id').value = item.id;
      $('inventory-name').value = item.name;
      $('inventory-category').value = item.category;
      $('inventory-base-unit').value = item.baseUnit;
      $('inventory-base-unit').readOnly = item.tracked;
      $('inventory-low-stock').value = String(item.lowStockAt);
      $('inventory-units').value = item.units.filter((unit) => unit.factor !== 1)
        .map((unit) => `${unit.name}=${unit.factor}`).join(', ');
      $('inventory-form-title').textContent = `Sửa · ${item.name}`;
      $('inventory-item-reset').hidden = false;
      $('inventory-item-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('inventory-name').focus();
    } else if (archive && window.confirm('Lưu trữ mặt hàng này? Lịch sử tồn kho vẫn được giữ lại.')) {
      try {
        await requestJson(`/api/admin/inventory/items/${encodeURIComponent(archive.dataset.archiveInventory)}`, { method: 'DELETE' });
        await loadBusinessData();
      } catch (error) {
        setFeedback($('inventory-item-feedback'), error instanceof Error ? error.message : 'Không thể lưu trữ mặt hàng.', true);
      }
    }
  });

  $('inventory-add-receipt-line')?.addEventListener('click', appendReceiptLine);
  $('inventory-receipt-lines')?.addEventListener('click', (event) => {
    const button = event.target.closest('.receipt-remove');
    if (!button) return;
    if ($('inventory-receipt-lines').children.length === 1) {
      setFeedback($('inventory-receipt-feedback'), 'Phiếu nhập cần ít nhất một dòng hàng.', true);
      return;
    }
    button.closest('.inventory-receipt-line').remove();
  });
  $('inventory-receipt-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const lines = Array.from(document.querySelectorAll('.inventory-receipt-line')).map((row) => ({
      inventoryItemId: row.querySelector('.receipt-product').value,
      quantity: Number(row.querySelector('.receipt-quantity').value),
      unit: row.querySelector('.receipt-unit').value,
      unitCost: Number(row.querySelector('.receipt-cost').value)
    }));
    try {
      const result = await requestJson('/api/admin/inventory/receipts', {
        method: 'POST',
        body: JSON.stringify({ lines, note: $('inventory-receipt-note').value.trim() })
      });
      $('inventory-receipt-form').reset();
      $('inventory-receipt-lines').replaceChildren();
      appendReceiptLine();
      setFeedback($('inventory-receipt-feedback'), `Đã ghi phiếu nhập #${String(result.receipt.receiptNumber).padStart(4, '0')}.`);
      await loadBusinessData();
    } catch (error) {
      setFeedback($('inventory-receipt-feedback'), error instanceof Error ? error.message : 'Không thể ghi phiếu nhập.', true);
    }
  });

  $('inventory-search')?.addEventListener('input', (event) => {
    invUi.search = event.target.value.trim();
    invUi.page = 1;
    renderInventoryItems();
  });
  $('inventory-filter-category')?.addEventListener('change', (event) => {
    invUi.category = event.target.value;
    invUi.page = 1;
    renderInventoryItems();
  });
  $('inventory-filter-status')?.addEventListener('change', (event) => {
    invUi.status = event.target.value;
    invUi.page = 1;
    renderInventoryItems();
  });
  document.querySelectorAll('.inventory-view-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      invUi.view = btn.dataset.invView || 'list';
      document.querySelectorAll('.inventory-view-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderInventoryItems();
    });
  });
  $('inventory-kpi-low-btn')?.addEventListener('click', () => {
    invUi.status = 'low_stock';
    invUi.page = 1;
    if ($('inventory-filter-status')) $('inventory-filter-status').value = 'low_stock';
    renderInventoryItems();
  });
  $('inventory-toggle-manage')?.addEventListener('click', () => {
    const drawer = $('inventory-manage-drawer');
    if (drawer) drawer.hidden = !drawer.hidden;
  });
  $('inventory-close-manage')?.addEventListener('click', () => {
    const drawer = $('inventory-manage-drawer');
    if (drawer) drawer.hidden = true;
  });
  $('inventory-manage-drawer')?.addEventListener('click', (event) => {
    if (event.target === $('inventory-manage-drawer')) {
      $('inventory-manage-drawer').hidden = true;
    }
  });
  $('inventory-open-import')?.addEventListener('click', () => {
    $('inventory-quick-qty')?.focus();
  });
  $('inventory-quick-qty')?.addEventListener('input', updateQuickImportPreview);
  $('inventory-quick-unit')?.addEventListener('change', updateQuickImportPreview);
  $('inventory-quick-import-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const itemId = $('inventory-quick-item-id')?.value;
    const qty = Number($('inventory-quick-qty')?.value);
    const unit = $('inventory-quick-unit')?.value;
    if (!itemId || !qty || qty <= 0 || !unit) {
      setFeedback($('inventory-quick-feedback'), 'Vui lòng chọn sản phẩm và nhập số lượng hợp lệ.', true);
      return;
    }
    try {
      const result = await requestJson('/api/admin/inventory/receipts', {
        method: 'POST',
        body: JSON.stringify({
          lines: [{ inventoryItemId: itemId, quantity: qty, unit, unitCost: 0 }],
          note: 'Nhập kho nhanh'
        })
      });
      setFeedback($('inventory-quick-feedback'), `Đã nhập kho thành công (#${String(result.receipt.receiptNumber).padStart(4, '0')}).`);
      await loadBusinessData();
    } catch (error) {
      setFeedback($('inventory-quick-feedback'), error instanceof Error ? error.message : 'Không thể nhập kho.', true);
    }
  });
  $('inventory-count-item')?.addEventListener('change', (event) => {
    const item = state.inventory.find((entry) => entry.id === event.target.value);
    $('inventory-count-quantity').value = item ? String(item.onHand) : '';
  });
  $('inventory-count-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const result = await requestJson('/api/admin/inventory/counts', {
        method: 'POST',
        body: JSON.stringify({
          inventoryItemId: $('inventory-count-item').value,
          countedQuantity: Number($('inventory-count-quantity').value),
          note: $('inventory-count-note').value.trim()
        })
      });
      setFeedback($('inventory-count-feedback'), `Đã cập nhật ${result.item.name}: ${result.item.onHand} ${result.item.baseUnit}.`);
      $('inventory-count-note').value = '';
      await loadBusinessData();
    } catch (error) {
      setFeedback($('inventory-count-feedback'), error instanceof Error ? error.message : 'Không thể lưu kiểm kê.', true);
    }
  });

  $('service-add-recipe-line')?.addEventListener('click', () => {
    state.productFormDirty = true;
    appendRecipeLine();
  });
  $('service-recipe-lines')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-recipe]');
    if (button) {
      state.productFormDirty = true;
      button.closest('.service-recipe-line').remove();
    }
  });
  $('service-product-reset')?.addEventListener('click', closeProductDialog);
  $('service-product-close')?.addEventListener('click', closeProductDialog);
  $('service-product-dialog')?.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeProductDialog();
  });
  $('service-product-form')?.addEventListener('input', () => {
    state.productFormDirty = true;
  });
  $('service-product-form')?.addEventListener('change', () => {
    state.productFormDirty = true;
  });
  $('service-add-product')?.addEventListener('click', () => openProductDialog(state.catalogCategory));
  $('service-add-in-category')?.addEventListener('click', () => openProductDialog(state.catalogCategory));
  $('service-search')?.addEventListener('input', (event) => {
    state.catalogSearch = event.target.value;
    renderServices();
  });
  $('service-status-filter')?.addEventListener('change', (event) => {
    state.catalogStatus = event.target.value;
    renderServices();
  });
  $('service-price-filter')?.addEventListener('change', (event) => {
    state.catalogPrice = event.target.value;
    renderServices();
  });
  document.querySelector('[data-view-panel="services"]')?.addEventListener('click', async (event) => {
    const tab = event.target.closest('[data-catalog-tab]');
    const category = event.target.closest('[data-catalog-category]');
    const categoryCard = event.target.closest('[data-select-catalog-category]');
    const featured = event.target.closest('[data-select-featured-product]');
    const view = event.target.closest('[data-catalog-view]');
    const selected = event.target.closest('[data-select-product]');
    const edit = event.target.closest('[data-edit-product]');
    const toggle = event.target.closest('[data-toggle-product]');
    const archive = event.target.closest('[data-archive-product]');
    if (tab) {
      state.catalogTab = tab.dataset.catalogTab;
      state.catalogCategory = 'Tất cả';
      state.serviceDetailDismissed = false;
      renderServices();
      return;
    }
    if (category) {
      state.catalogCategory = category.dataset.catalogCategory;
      renderServices();
      return;
    }
    if (categoryCard) {
      const selectedCategory = categoryCard.dataset.selectCatalogCategory;
      const categoryProducts = state.products.filter((product) =>
        !product.archived && productCategory(product) === selectedCategory);
      state.catalogCategory = selectedCategory;
      state.catalogTab = categoryProducts.length > 0 && categoryProducts.every((product) => product.type === 'service')
        ? 'services'
        : 'products';
      state.serviceDetailDismissed = false;
      renderServices();
      return;
    }
    if (featured) {
      const product = findProduct(featured.dataset.selectFeaturedProduct);
      if (!product) return;
      state.catalogTab = product.type === 'service' ? 'services' : 'products';
      state.catalogCategory = productCategory(product);
      state.catalogSearch = '';
      state.catalogStatus = 'all';
      state.catalogPrice = 'all';
      state.selectedServiceProductId = product.id;
      state.serviceDetailDismissed = false;
      $('service-search').value = '';
      $('service-status-filter').value = 'all';
      $('service-price-filter').value = 'all';
      renderServices();
      return;
    }
    if (view) {
      state.catalogView = view.dataset.catalogView;
      renderServices();
      return;
    }
    if (selected) {
      state.selectedServiceProductId = selected.dataset.selectProduct;
      state.serviceDetailDismissed = false;
      renderServices();
      return;
    }

    if (event.target.closest('[data-close-product-detail]')) {
      state.selectedServiceProductId = null;
      state.serviceDetailDismissed = true;
      renderServices();
      return;
    }

    const productId = edit?.dataset.editProduct || toggle?.dataset.toggleProduct || archive?.dataset.archiveProduct;
    const product = productId ? findProduct(productId) : null;
    if (!product) return;
    if (edit) {
      editProduct(product);
      return;
    }
    if (archive && !window.confirm(`Lưu trữ ${product.name}? Lịch sử giao dịch sẽ được giữ lại.`)) return;
    try {
      if (toggle) {
        await requestJson(`/api/admin/catalog/${encodeURIComponent(product.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ ...product, enabled: !product.enabled })
        });
      } else {
        await requestJson(`/api/admin/catalog/${encodeURIComponent(product.id)}`, { method: 'DELETE' });
      }
      state.serviceDetailDismissed = false;
      await loadBusinessData();
    } catch (error) {
      setFeedback($('service-product-feedback'), error instanceof Error ? error.message : 'Không thể cập nhật catalog.', true);
    }
  });
  $('service-image-input')?.addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      event.target.value = '';
      state.productImageFile = null;
      if (state.productImagePreviewUrl) URL.revokeObjectURL(state.productImagePreviewUrl);
      state.productImagePreviewUrl = '';
      renderProductImagePreview();
      setFeedback($('service-product-form-feedback'), 'Ảnh không được vượt quá 5 MB.', true);
      return;
    }
    if (state.productImagePreviewUrl) URL.revokeObjectURL(state.productImagePreviewUrl);
    state.productImageFile = file;
    state.productImagePreviewUrl = URL.createObjectURL(file);
    renderProductImagePreview();
    setFeedback($('service-product-form-feedback'), '');
  });
  $('service-image-remove')?.addEventListener('click', () => {
    $('service-image-input').value = '';
    state.productImageFile = null;
    state.productImageUrl = '';
    if (state.productImagePreviewUrl) URL.revokeObjectURL(state.productImagePreviewUrl);
    state.productImagePreviewUrl = '';
    renderProductImagePreview();
    state.productFormDirty = true;
  });
  $('service-product-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = $('service-product-id').value;
    const recipe = Array.from(document.querySelectorAll('.service-recipe-line')).flatMap((row) => {
      const inventoryItemId = row.querySelector('.recipe-inventory-item').value;
      const quantity = Number(row.querySelector('.recipe-quantity').value);
      return inventoryItemId ? [{ inventoryItemId, quantity }] : [];
    });
    const data = {
      name: $('service-name').value.trim(),
      category: $('service-category').value.trim(),
      type: $('service-type').value,
      price: Number($('service-price').value),
      icon: $('service-icon').value.trim(),
      description: $('service-description').value.trim(),
      imageUrl: state.productImageUrl,
      enabled: $('service-enabled').checked,
      recipe
    };
    const submitButton = $('service-product-form').querySelector('[type="submit"]');
    submitButton.disabled = true;
    try {
      if (state.productImageFile) {
        setFeedback($('service-product-form-feedback'), 'Đang tải ảnh lên...');
        data.imageUrl = await uploadProductImage(state.productImageFile);
      }
      const result = await requestJson(id ? `/api/admin/catalog/${encodeURIComponent(id)}` : '/api/admin/catalog', {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify(data)
      });
      resetProductForm();
      $('service-product-dialog').close();
      showCashierToast('Đã lưu sản phẩm', `${result.item.name} đã được cập nhật trong catalog.`);
      await loadBusinessData();
    } catch (error) {
      setFeedback($('service-product-form-feedback'), error instanceof Error ? error.message : 'Không thể lưu sản phẩm.', true);
    } finally {
      submitButton.disabled = false;
    }
  });

  document.addEventListener('hem:admin-view-change', (event) => {
    const view = event.detail;
    if (view === 'transactions') $('machine-search').value = state.transactionSearch;
    if (['pos', 'inventory', 'services', 'transactions', 'shift'].includes(view)) {
      loadBusinessData();
    }
  });
  document.addEventListener('hem:food-orders-update', () => {
    if (document.querySelector('[data-view-panel="pos"]:not([hidden]), [data-view-panel="inventory"]:not([hidden]), [data-view-panel="transactions"]:not([hidden]), [data-view-panel="shift"]:not([hidden])')) {
      loadBusinessData();
    }
  });

  initializeTransactionControls();
  renderTransactions();
  updateMachineOptions('');
  appendReceiptLine();
  loadBusinessData();
})();
