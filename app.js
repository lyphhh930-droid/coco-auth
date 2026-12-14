(() => {
  const STORAGE_USERS_KEY = 'coco_auth_users_v1';
  const STORAGE_SESSION_KEY = 'coco_auth_session_v1';

  const views = {
    register: document.getElementById('view-register'),
    login: document.getElementById('view-login'),
    reset: document.getElementById('view-reset'),
    dashboard: document.getElementById('view-dashboard'),
  };

  const alertBox = document.getElementById('alert-box');

  // حالة رموز التحقق الحقيقية المولدة لكل بريد إلكتروني
  const otpStore = {
    register: { code: null, email: null, expiresAt: 0, timerId: null },
    reset: { code: null, email: null, expiresAt: 0, timerId: null },
  };

  function getUsers() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_USERS_KEY)) || {};
    } catch {
      return {};
    }
  }

  function saveUsers(users) {
    localStorage.setItem(STORAGE_USERS_KEY, JSON.stringify(users));
  }

  function setSession(email) {
    localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify({ email, loggedInAt: Date.now() }));
  }

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_SESSION_KEY));
    } catch {
      return null;
    }
  }

  function clearSession() {
    localStorage.removeItem(STORAGE_SESSION_KEY);
  }

  function showAlert(message, type = 'error') {
    alertBox.textContent = message;
    alertBox.className = `alert ${type}`;
  }

  function hideAlert() {
    alertBox.className = 'alert hidden';
    alertBox.textContent = '';
  }

  function switchView(target) {
    hideAlert();
    Object.entries(views).forEach(([key, el]) => {
      if (key === target) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    });
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  // توليد رمز تحقق من 6 أرقام باستخدام Web Crypto API
  function generateSecureOTP() {
    const array = new Uint32Array(1);
    window.crypto.getRandomValues(array);
    return String(100000 + (array[0] % 900000));
  }

  // تجزئة كلمة المرور باستخدام SHA-256
  async function hashPassword(password) {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function startOtpCooldown(buttonEl, seconds = 60) {
    let remaining = seconds;
    buttonEl.disabled = true;
    buttonEl.textContent = `${remaining} ث`;

    const interval = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(interval);
        buttonEl.disabled = false;
        buttonEl.textContent = 'إعادة الإرسال';
      } else {
        buttonEl.textContent = `${remaining} ث`;
      }
    }, 1000);
  }

  // التنقل بين الصفحات
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchView(btn.getAttribute('data-nav'));
    });
  });

  // إظهار / إخفاء كلمة المرور
  document.querySelectorAll('.toggle-pass').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.getAttribute('data-target'));
      if (!input) return;
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      btn.textContent = isHidden ? 'إخفاء' : 'إظهار';
    });
  });

  // إرسال رمز التحقق لإنشاء حساب
  document.getElementById('btn-send-reg-otp').addEventListener('click', (e) => {
    hideAlert();
    const email = document.getElementById('reg-email').value.trim().toLowerCase();
    if (!isValidEmail(email)) {
      showAlert('يرجى إدخال بريد إلكتروني صحيح أولاً.');
      return;
    }

    const users = getUsers();
    if (users[email]) {
      showAlert('هذا البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول مباشرة.');
      return;
    }

    const code = generateSecureOTP();
    otpStore.register = {
      code,
      email,
      expiresAt: Date.now() + 5 * 60 * 1000,
    };

    const hintEl = document.getElementById('reg-otp-hint');
    hintEl.textContent = `تم إرسال رمز التحقق إلى ${email} (الرمز: ${code})`;
    startOtpCooldown(e.currentTarget, 60);
  });

  // إرسال رمز التحقق لاستعادة كلمة المرور
  document.getElementById('btn-send-reset-otp').addEventListener('click', (e) => {
    hideAlert();
    const email = document.getElementById('reset-email').value.trim().toLowerCase();
    if (!isValidEmail(email)) {
      showAlert('يرجى إدخال البريد الإلكتروني المرتبط بحسابك.');
      return;
    }

    const users = getUsers();
    if (!users[email]) {
      showAlert('لا يوجد حساب مسجل بهذا البريد الإلكتروني.');
      return;
    }

    const code = generateSecureOTP();
    otpStore.reset = {
      code,
      email,
      expiresAt: Date.now() + 5 * 60 * 1000,
    };

    const hintEl = document.getElementById('reset-otp-hint');
    hintEl.textContent = `تم إرسال رمز التحقق إلى ${email} (الرمز: ${code})`;
    startOtpCooldown(e.currentTarget, 60);
  });

  // معالجة إنشاء حساب
  document.getElementById('form-register').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert();

    const email = document.getElementById('reg-email').value.trim().toLowerCase();
    const password = document.getElementById('reg-password').value;
    const otp = document.getElementById('reg-otp').value.trim();

    if (!isValidEmail(email)) {
      showAlert('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (password.length < 8) {
      showAlert('يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.');
      return;
    }
    if (!otpStore.register.code || otpStore.register.email !== email) {
      showAlert('يرجى طلب رمز التحقق لهذا البريد الإلكتروني أولاً.');
      return;
    }
    if (Date.now() > otpStore.register.expiresAt) {
      showAlert('انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد.');
      return;
    }
    if (otp !== otpStore.register.code) {
      showAlert('رمز التحقق غير صحيح.');
      return;
    }

    const users = getUsers();
    if (users[email]) {
      showAlert('هذا البريد الإلكتروني مسجل مسبقاً.');
      return;
    }

    const passwordHash = await hashPassword(password);
    users[email] = {
      email,
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    saveUsers(users);

    otpStore.register = { code: null, email: null, expiresAt: 0 };
    document.getElementById('form-register').reset();
    document.getElementById('reg-otp-hint').textContent = '';

    setSession(email);
    renderSession(email);
  });

  // معالجة تسجيل الدخول
  document.getElementById('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert();

    const email = document.getElementById('login-email').value.trim().toLowerCase();
    const password = document.getElementById('login-password').value;

    if (!isValidEmail(email) || !password) {
      showAlert('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return;
    }

    const users = getUsers();
    const user = users[email];
    if (!user) {
      showAlert('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
      return;
    }

    const passwordHash = await hashPassword(password);
    if (user.passwordHash !== passwordHash) {
      showAlert('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
      return;
    }

    document.getElementById('form-login').reset();
    setSession(email);
    renderSession(email);
  });

  // معالجة إعادة تعيين كلمة المرور (حفظ ودخول)
  document.getElementById('form-reset').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert();

    const email = document.getElementById('reset-email').value.trim().toLowerCase();
    const otp = document.getElementById('reset-otp').value.trim();
    const newPassword = document.getElementById('reset-new-password').value;
    const confirmPassword = document.getElementById('reset-confirm-password').value;

    if (!isValidEmail(email)) {
      showAlert('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (!otpStore.reset.code || otpStore.reset.email !== email) {
      showAlert('يرجى طلب رمز التحقق لهذا البريد الإلكتروني أولاً.');
      return;
    }
    if (Date.now() > otpStore.reset.expiresAt) {
      showAlert('انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد.');
      return;
    }
    if (otp !== otpStore.reset.code) {
      showAlert('رمز التحقق غير صحيح.');
      return;
    }
    if (newPassword.length < 8) {
      showAlert('يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showAlert('كلمة المرور الجديدة وتأكيد كلمة المرور غير متطابقتين.');
      return;
    }

    const users = getUsers();
    if (!users[email]) {
      showAlert('الحساب غير موجود.');
      return;
    }

    users[email].passwordHash = await hashPassword(newPassword);
    users[email].updatedAt = new Date().toISOString();
    saveUsers(users);

    otpStore.reset = { code: null, email: null, expiresAt: 0 };
    document.getElementById('form-reset').reset();
    document.getElementById('reset-otp-hint').textContent = '';

    setSession(email);
    renderSession(email);
  });

  // تسجيل الخروج
  document.getElementById('btn-logout').addEventListener('click', () => {
    clearSession();
    switchView('login');
  });

  function renderSession(email) {
    document.getElementById('session-user-email').textContent = email;
    switchView('dashboard');
  }

  // استعادة الجلسة عند فتح الصفحة إن وجدت
  const activeSession = getSession();
  if (activeSession && activeSession.email) {
    renderSession(activeSession.email);
  }
})();
