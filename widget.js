(function () {
  var currentScript = document.currentScript || (function () {
    var scripts = document.getElementsByTagName('script');
    for (var i = scripts.length - 1; i >= 0; i--) {
      if (scripts[i].src && scripts[i].src.indexOf('widget.js') !== -1) {
        return scripts[i];
      }
    }
    return null;
  })();

  var SERVER_URL = (currentScript && currentScript.getAttribute('data-server')) ||
    window.HEM_API_ORIGIN ||
    (currentScript && currentScript.src ? new URL(currentScript.src, window.location.href).origin : window.location.origin);
  SERVER_URL = SERVER_URL.replace(/\/+$/, '');

  var STORAGE_KEY = 'hem_gaming_chat_client_id';
  var clientId = localStorage.getItem(STORAGE_KEY);
  if (!clientId) {
    clientId = 'khach_' + Math.random().toString(36).slice(2, 8) + '_' + Date.now().toString(36);
    localStorage.setItem(STORAGE_KEY, clientId);
  }

  // Inject Widget CSS
  var style = document.createElement('style');
  style.textContent = [
    '#hem-chat-root { position: fixed; bottom: max(20px, env(safe-area-inset-bottom)); right: 20px; z-index: 99999; display: flex; flex-direction: column; align-items: flex-end; font-family: "Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }',
    '.hem-chat-launcher { display: flex; align-items: center; gap: 9px; }',
    '.hem-chat-launch-label { padding: 10px 12px; border: 1px solid rgba(255,255,255,.8); border-radius: 10px; background: #00e5ff; color: #07131b; box-shadow: 0 6px 22px rgba(0,229,255,.24); font-size: 12px; font-weight: 800; line-height: 1; white-space: nowrap; pointer-events: none; }',
    '#hem-chat-root.is-open .hem-chat-launch-label { display: none; }',
    '#hem-chat-toggle { width: 58px; height: 58px; border-radius: 18px; border: 1px solid rgba(0, 229, 255, 0.8); background: linear-gradient(145deg, rgba(19, 27, 40, 0.96), rgba(15, 14, 28, 0.96)); color: #00e5ff; cursor: pointer; box-shadow: 0 8px 28px rgba(0, 229, 255, 0.2); display: flex; align-items: center; justify-content: center; transition: transform 0.2s, box-shadow 0.2s; }',
    '#hem-chat-toggle:hover { transform: translateY(-2px); box-shadow: 0 10px 32px rgba(0, 229, 255, 0.35); }',
    '#hem-chat-toggle:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }',
    '#hem-chat-box { display: none; width: 360px; max-width: calc(100vw - 24px); height: 500px; max-height: calc(100dvh - 96px); background: rgba(15, 19, 29, 0.96); border: 1px solid rgba(0, 229, 255, 0.3); border-radius: 18px; box-shadow: 0 20px 60px rgba(0,0,0,0.72), 0 0 34px rgba(155, 92, 255, 0.1); flex-direction: column; overflow: hidden; margin-bottom: 12px; color: #e2e8f0; backdrop-filter: blur(18px); }',
    '#hem-chat-box.open { display: flex; }',
    '.hem-chat-head { background: rgba(9, 10, 15, 0.92); padding: 14px 16px; border-bottom: 1px solid rgba(160, 176, 202, 0.15); display: flex; align-items: center; justify-content: space-between; }',
    '.hem-chat-title { font-weight: 800; font-size: 14px; color: #fff; }',
    '.hem-chat-title span { color: #00e5ff; }',
    '.hem-chat-sub { font-size: 11px; color: #34d399; margin-top: 2px; }',
    '.hem-chat-close { background: transparent; border: 0; color: #94a3b8; font-size: 18px; cursor: pointer; padding: 4px 8px; }',
    '.hem-chat-msgs { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; background: #090a0f; }',
    '.hem-msg { max-width: 82%; padding: 9px 12px; border-radius: 12px; font-size: 13px; line-height: 1.45; white-space: pre-line; word-break: break-word; }',
    '.hem-msg.bot { align-self: flex-start; background: #1e293b; border: 1px solid #334155; color: #e2e8f0; }',
    '.hem-msg.staff { align-self: flex-start; background: rgba(155, 92, 255, 0.14); border: 1px solid rgba(155, 92, 255, 0.34); color: #eee2ff; }',
    '.hem-msg.client { align-self: flex-end; background: #00e5ff; color: #090a0f; font-weight: 600; }',
    '.hem-scripts { padding: 8px 10px; border-top: 1px solid rgba(160, 176, 202, 0.15); background: rgba(17, 20, 29, 0.92); display: flex; flex-wrap: wrap; gap: 6px; }',
    '.hem-script-btn { min-height: 34px; background: rgba(0, 229, 255, 0.08); border: 1px solid rgba(0, 229, 255, 0.25); color: #7defff; border-radius: 8px; padding: 5px 10px; font-size: 11.5px; font-weight: 700; cursor: pointer; }',
    '.hem-script-btn:hover { background: #00e5ff; color: #090a0f; }',
    '.hem-chat-form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid rgba(160, 176, 202, 0.15); background: rgba(17, 20, 29, 0.92); }',
    '.hem-chat-input { flex: 1; min-width: 0; background: #090a0f; border: 1px solid #334155; color: #fff; border-radius: 10px; padding: 10px 11px; font-size: 13px; outline: none; }',
    '.hem-chat-input:focus { border-color: #00e5ff; box-shadow: 0 0 0 3px rgba(0, 229, 255, 0.1); }',
    '.hem-chat-send { min-width: 58px; min-height: 42px; background: #ff3d5a; color: #fff; border: 0; border-radius: 10px; padding: 0 14px; font-weight: 800; font-size: 13px; cursor: pointer; }',
    '@media (max-width: 480px) { #hem-chat-root { right: 12px; bottom: max(12px, env(safe-area-inset-bottom)); } #hem-chat-box { width: calc(100vw - 24px); height: min(500px, calc(100dvh - 92px)); } }',
    '@media (prefers-reduced-motion: reduce) { #hem-chat-toggle { transition: none; } }'
  ].join('\n');
  document.head.appendChild(style);

  // Build Widget DOM
  var root = document.createElement('div');
  root.id = 'hem-chat-root';
  root.innerHTML = [
    '<div id="hem-chat-box" aria-label="Hỗ trợ trực tuyến Hem Gaming">',
    '  <div class="hem-chat-head">',
    '    <div>',
    '      <div class="hem-chat-title">HEM <span>GAMING</span> HỖ TRỢ</div>',
    '      <div class="hem-chat-sub">● Trực tuyến 24/7 • Thu ngân sẵn sàng</div>',
    '    </div>',
    '    <button type="button" class="hem-chat-close" aria-label="Đóng chat">&times;</button>',
    '  </div>',
    '  <div id="hem-chat-msgs" class="hem-chat-msgs"></div>',
    '  <div class="hem-scripts">',
    '    <button type="button" class="hem-script-btn" data-script="gia_gio">💰 Bảng giá</button>',
    '    <button type="button" class="hem-script-btn" data-script="cau_hinh">🖥️ Cấu hình</button>',
    '    <button type="button" class="hem-script-btn" data-script="khuyen_mai">🎁 Khuyến mãi</button>',
    '    <button type="button" class="hem-script-btn" data-script="dia_chi">📍 Địa chỉ / Đặt máy</button>',
    '  </div>',
    '  <form id="hem-chat-form" class="hem-chat-form">',
    '    <input id="hem-chat-input" class="hem-chat-input" type="text" placeholder="Nhắn trực tiếp cho thu ngân..." autocomplete="off" />',
    '    <button type="submit" class="hem-chat-send">Gửi</button>',
    '  </form>',
    '</div>',
    '<div class="hem-chat-launcher">',
    '  <span class="hem-chat-launch-label" aria-hidden="true">Nhắn tin hỗ trợ</span>',
    '  <button id="hem-chat-toggle" type="button" aria-label="Mở chat hỗ trợ trực tuyến" aria-controls="hem-chat-box" aria-expanded="false">',
    '  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">',
    '    <path stroke-linecap="round" stroke-linejoin="round" d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
    '  </svg>',
    '  </button>',
    '</div>'
  ].join('');
  document.body.appendChild(root);

  var chatBox = document.getElementById('hem-chat-box');
  var toggleBtn = document.getElementById('hem-chat-toggle');
  var closeBtn = root.querySelector('.hem-chat-close');
  var msgsEl = document.getElementById('hem-chat-msgs');
  var formEl = document.getElementById('hem-chat-form');
  var inputEl = document.getElementById('hem-chat-input');
  var socket = null;

  function appendMsg(msg) {
    var div = document.createElement('div');
    div.className = 'hem-msg ' + (msg.sender || 'bot');
    div.textContent = msg.text;
    msgsEl.appendChild(div);
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  toggleBtn.addEventListener('click', function () {
    chatBox.classList.toggle('open');
    var isOpen = chatBox.classList.contains('open');
    root.classList.toggle('is-open', isOpen);
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      inputEl.focus();
    }
  });
  closeBtn.addEventListener('click', function () {
    chatBox.classList.remove('open');
    root.classList.remove('is-open');
    toggleBtn.setAttribute('aria-expanded', 'false');
  });

  function initSocket() {
    if (typeof window.io !== 'function') return;
    socket = window.io(SERVER_URL);

    socket.on('connect', function () {
      socket.emit('join_client', { clientId: clientId });
    });

    socket.on('chat_history', function (history) {
      msgsEl.innerHTML = '';
      (history || []).forEach(appendMsg);
    });

    socket.on('new_message', function (msg) {
      appendMsg(msg);
    });
  }

  root.querySelectorAll('.hem-script-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!socket) return;
      var key = btn.getAttribute('data-script');
      socket.emit('select_script', { clientId: clientId, scriptKey: key });
    });
  });

  formEl.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = inputEl.value.trim();
    if (!text || !socket) return;
    socket.emit('client_message', { clientId: clientId, text: text });
    inputEl.value = '';
  });

  // Load Socket.io client from server
  if (typeof window.io === 'function') {
    initSocket();
  } else {
    var ioScript = document.createElement('script');
    ioScript.src = SERVER_URL + '/socket.io/socket.io.js';
    ioScript.onload = initSocket;
    document.head.appendChild(ioScript);
  }
})();
