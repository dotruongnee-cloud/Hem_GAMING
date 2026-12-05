(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.HemLuckyBox = api;
  }
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const MENU_ITEMS = Object.freeze([
    Object.freeze({ id: 'mi-nuoc-trung', name: 'Mì tôm nước trứng', price: 15000, icon: '🍜', category: 'Mì' }),
    Object.freeze({ id: 'mi-nuoc-xuc-xich', name: 'Mì tôm nước xúc xích', price: 20000, icon: '🍜', category: 'Mì' }),
    Object.freeze({ id: 'mi-tron-trung', name: 'Mì tôm trộn trứng', price: 20000, icon: '🍲', category: 'Mì' }),
    Object.freeze({ id: 'mi-tron-xuc-xich', name: 'Mì tôm trộn xúc xích', price: 25000, icon: '🍝', category: 'Mì' }),
    Object.freeze({ id: 'vien-chien', name: 'Viên chiên (phần 5 cây)', price: 30000, icon: '🍢', category: 'Đồ chiên' }),
    Object.freeze({ id: 'xuc-xich-chien', name: 'Xúc xích chiên (phần 2 cây)', price: 20000, icon: '🌭', category: 'Đồ chiên' }),
    Object.freeze({ id: 'topping', name: 'Topping mì / trứng / xúc xích', price: 5000, icon: '🥚', category: 'Đồ chiên' }),
    Object.freeze({ id: 'vien-chien-le', name: '1 viên chiên gọi thêm', price: 5000, icon: '🍡', category: 'Đồ chiên' }),
    Object.freeze({ id: 'nuoc-loc', name: 'Nước lọc ướp lạnh', price: 5000, icon: '💧', category: 'Thức uống' }),
    Object.freeze({ id: 'nuoc-ngot', name: 'Nước ngọt các loại', price: 13000, icon: '🥤', category: 'Thức uống' }),
    Object.freeze({ id: 'tra-tac', name: 'Trà tắc mát lạnh', price: 15000, icon: '🍋', category: 'Thức uống' }),
    Object.freeze({ id: 'bo-huc', name: 'Bò Húc (Redbull)', price: 17000, icon: '⚡', category: 'Thức uống' })
  ]);

  function caseOpeningProgress(progress) {
    if (!Number.isFinite(progress)) {
      throw new RangeError('Tiến độ quay phải là một số hữu hạn.');
    }

    const time = Math.max(0, Math.min(1, progress));
    const accelerationEnd = 2 / 7;
    const decelerationStart = 6 / 7;

    if (time <= accelerationEnd) {
      const acceleration = time / accelerationEnd;
      return 0.1875 * acceleration * acceleration;
    }
    if (time <= decelerationStart) {
      return 0.1875 + (0.75 * (time - accelerationEnd)) / (decelerationStart - accelerationEnd);
    }

    const deceleration = (time - decelerationStart) / (1 - decelerationStart);
    return 0.9375 + (0.0625 * (1 - Math.pow(1 - deceleration, 3)));
  }

  function randomIndex(items, random) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new RangeError('Cần có ít nhất một món để chọn.');
    }

    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) {
      throw new RangeError('Hàm ngẫu nhiên phải trả về giá trị từ 0 đến nhỏ hơn 1.');
    }

    return Math.floor(value * items.length);
  }

  function pickMenuItem(items, random) {
    const options = items || MENU_ITEMS;
    return options[randomIndex(options, random || Math.random)];
  }

  function buildReel(winner, options) {
    const config = options || {};
    const items = config.items || MENU_ITEMS;
    const random = config.random || Math.random;
    const count = config.count === undefined ? 31 : config.count;
    const winnerIndex = config.winnerIndex === undefined ? 20 : config.winnerIndex;

    if (!winner || typeof winner !== 'object') {
      throw new TypeError('Cần có món được chọn để tạo dải gợi ý.');
    }
    if (!Number.isInteger(count) || count < 3) {
      throw new RangeError('Dải gợi ý cần có ít nhất 3 vị trí.');
    }
    if (!Number.isInteger(winnerIndex) || winnerIndex < 0 || winnerIndex >= count) {
      throw new RangeError('Vị trí món được chọn nằm ngoài dải gợi ý.');
    }

    return Array.from({ length: count }, (_unused, index) => (
      index === winnerIndex ? winner : pickMenuItem(items, random)
    ));
  }

  function formatPrice(price) {
    if (!Number.isFinite(price) || price < 0) {
      throw new RangeError('Giá món không hợp lệ.');
    }
    return `${price.toLocaleString('vi-VN')}đ`;
  }

  return Object.freeze({ MENU_ITEMS, buildReel, caseOpeningProgress, formatPrice, pickMenuItem });
});
