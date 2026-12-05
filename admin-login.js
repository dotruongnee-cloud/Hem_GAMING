(function () {
  'use strict';

  const form = document.getElementById('admin-login-form');
  const username = document.getElementById('username');
  const password = document.getElementById('password');
  const togglePassword = document.getElementById('toggle-password');
  const submitButton = document.getElementById('login-submit');
  const submitLabel = submitButton.querySelector('.button-label');
  const errorMessage = document.getElementById('login-error');

  function showError(message) {
    errorMessage.textContent = message;
    errorMessage.hidden = false;
  }

  function setLoading(isLoading) {
    submitButton.disabled = isLoading;
    submitButton.classList.toggle('is-loading', isLoading);
    submitButton.setAttribute('aria-busy', String(isLoading));
    submitLabel.textContent = isLoading ? 'Đang xác thực...' : 'Đăng nhập hệ thống';
  }

  togglePassword.addEventListener('click', () => {
    const showPassword = password.type === 'password';
    password.type = showPassword ? 'text' : 'password';
    togglePassword.setAttribute('aria-pressed', String(showPassword));
    togglePassword.setAttribute('aria-label', showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorMessage.hidden = true;
    setLoading(true);

    try {
      const response = await fetch('/admin/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: username.value, password: password.value })
      });
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Máy chủ chưa phản hồi đúng định dạng. Vui lòng liên hệ quản trị viên.');
      }
      const result = await response.json();
      if (!response.ok) {
        const retryAfter = response.headers.get('retry-after');
        const message = result.error || 'Không thể đăng nhập. Vui lòng thử lại.';
        throw new Error(retryAfter ? `${message} Thử lại sau ${retryAfter} giây.` : message);
      }
      try {
        sessionStorage.setItem('hem_just_logged_in', '1');
        sessionStorage.setItem('hem_login_user', username.value.trim());
      } catch {
        // Ignore storage errors
      }
      window.location.replace('/admin');
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Không thể kết nối máy chủ. Vui lòng thử lại.');
      setLoading(false);
    }
  });
})();
