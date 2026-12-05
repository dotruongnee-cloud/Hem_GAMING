let socketClientPromise;

function loadSocketClient(apiOrigin) {
  if (typeof window.io === 'function') return Promise.resolve();
  if (socketClientPromise) return socketClientPromise;

  socketClientPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${apiOrigin}/socket.io/socket.io.js`;
    script.onload = () => typeof window.io === 'function'
      ? resolve()
      : reject(new Error('Socket.IO client không khả dụng.'));
    script.onerror = () => reject(new Error('Không tải được Socket.IO client.'));
    document.head.appendChild(script);
  });
  return socketClientPromise;
}

export class PcMapService {
  constructor(apiOrigin) {
    this.apiOrigin = apiOrigin;
    this.socket = null;
  }

  async getMachines() {
    const response = await fetch(`${this.apiOrigin}/api/pcs`);
    if (!response.ok) throw new Error('Không tải được trạng thái máy.');
    const data = await response.json();
    return Array.isArray(data.pcs) ? data.pcs : [];
  }

  async subscribe({ onUpdate, onError } = {}) {
    await loadSocketClient(this.apiOrigin);
    this.socket = window.io(this.apiOrigin);
    window.hemPcBookingSocket = this.socket;
    this.socket.on('connect', () => this.socket.emit('join_pc_viewers'));
    this.socket.on('pcs_update', (pcs) => {
      if (Array.isArray(pcs)) onUpdate?.(pcs);
    });
    this.socket.on('pc_status_error', (error) => onError?.(error));
    return this.socket;
  }

  requestBooking(payload) {
    if (!this.socket?.connected) {
      return Promise.resolve({ ok: false, error: 'Chưa kết nối máy chủ đặt chỗ. Vui lòng thử lại.' });
    }
    return new Promise((resolve) => {
      this.socket.timeout(5000).emit('request_pc_booking', payload, (timeoutError, result) => {
        resolve(timeoutError
          ? { ok: false, error: 'Máy chủ chưa phản hồi. Vui lòng thử gửi lại.' }
          : (result || { ok: false, error: 'Không thể gửi yêu cầu đặt máy.' }));
      });
    });
  }
}