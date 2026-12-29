/**
 * core.js (GitHub Pages Static Version)
 * State management, wrapper fetch() ke API doPost(e) Google Apps Script,
 * sistem Toast/SweetAlert2, navigasi tab SPA, dan helper utilitas UI.
 */

const SESSION_STORAGE_KEY = 'checkin_event_session_v1';
const DEFAULT_RPC_TIMEOUT_MS = 20000;

const AppState = {
  currentView: 'peserta',
  eventAktif: null,
  pengundangList: [],
  lastTicket: null,
  session: loadSavedSession_()
};

function loadSavedSession_() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY) || sessionStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function saveSession(token, user) {
  AppState.session = { token: token, user: user };
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(AppState.session));
  } catch (e) {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(AppState.session));
  }
  updateAuthUI();
}

function clearSession() {
  AppState.session = null;
  try { localStorage.removeItem(SESSION_STORAGE_KEY); } catch (e) {}
  try { sessionStorage.removeItem(SESSION_STORAGE_KEY); } catch (e) {}
  updateAuthUI();
}

function getAuthToken() {
  return AppState.session && AppState.session.token ? AppState.session.token : '';
}

/**
 * Wrapper fetch() ke Web App Google Apps Script (doPost).
 */
function callServer(functionName, ...args) {
  return callServerWithTimeout(DEFAULT_RPC_TIMEOUT_MS, functionName, ...args);
}

async function callServerWithTimeout(timeoutMs, functionName, ...args) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Koneksi internet terputus. Periksa jaringan Anda lalu coba lagi.');
  }

  const apiUrl = (window.APP_CONFIG && window.APP_CONFIG.GAS_API_URL) ? String(window.APP_CONFIG.GAS_API_URL).trim() : '';
  if (!apiUrl || apiUrl.indexOf('TEMPEL_URL') !== -1 || apiUrl.indexOf('https://') !== 0) {
    throw new Error('URL API Google Apps Script belum diatur di file js/config.js.');
  }

  const limitMs = timeoutMs || (window.APP_CONFIG && window.APP_CONFIG.REQUEST_TIMEOUT_MS) || 20000;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(function () { controller.abort(); }, limitMs) : null;

  try {
    // Gunakan text/plain agar browser tidak memicu CORS preflight OPTIONS di GAS
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: functionName, args: args }),
      signal: controller ? controller.signal : undefined,
      redirect: 'follow'
    });

    if (!response.ok) {
      throw new Error('Server mengembalikan status HTTP ' + response.status + '.');
    }

    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch (parseErr) {
      throw new Error('Respons server bukan JSON valid. Pastikan Web App GAS sudah di-deploy ulang dengan doPost(e) dan akses "Anyone".');
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error('Permintaan ke server melebihi batas waktu (' + Math.round(limitMs / 1000) + ' detik). Silakan coba lagi.');
    }
    throw new Error((err && err.message) || 'Gagal terhubung ke server.');
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function showToast(message, type, durationMs) {
  const level = type || 'info';
  const duration = durationMs || 3000;
  const container = document.getElementById('toast-container');

  if (!container) {
    if (typeof Swal !== 'undefined') {
      Swal.fire({
        toast: true,
        position: 'top',
        icon: level === 'error' ? 'error' : level,
        title: message,
        showConfirmButton: false,
        timer: duration
      });
    }
    return;
  }

  const toast = document.createElement('div');
  toast.className = 'toast-item toast-' + level;

  const iconName =
    level === 'success' ? 'check-circle-2' :
    level === 'warning' ? 'alert-triangle' :
    level === 'error'   ? 'x-circle' : 'info';

  toast.innerHTML =
    '<i data-lucide="' + iconName + '" class="w-4 h-4 shrink-0"></i>' +
    '<span class="flex-1 leading-snug">' + escapeHtml(message) + '</span>';

  container.appendChild(toast);
  refreshIcons();

  setTimeout(function () {
    toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-8px)';
    setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 220);
  }, duration);
}

function showAlert(title, text, icon) {
  if (typeof Swal !== 'undefined') {
    return Swal.fire({
      title: title,
      text: text,
      icon: icon || 'info',
      confirmButtonColor: '#0D1B2A',
      confirmButtonText: 'OK'
    });
  }
  alert(title + '\n' + (text || ''));
  return Promise.resolve();
}

function showConfirm(title, text, confirmText) {
  if (typeof Swal !== 'undefined') {
    return Swal.fire({
      title: title,
      text: text,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#EF4444',
      cancelButtonColor: '#64748B',
      confirmButtonText: confirmText || 'Ya, Lanjutkan',
      cancelButtonText: 'Batal'
    }).then(function (r) { return r.isConfirmed; });
  }
  return Promise.resolve(confirm(title + '\n' + (text || '')));
}

function setButtonLoading(btn, isLoading, loadingText) {
  if (!btn) return;
  if (isLoading) {
    if (!btn.dataset.originalHtml) {
      btn.dataset.originalHtml = btn.innerHTML;
    }
    btn.disabled = true;
    btn.innerHTML =
      '<span class="spinner"></span>' +
      '<span>' + escapeHtml(loadingText || 'Memproses...') + '</span>';
  } else {
    btn.disabled = false;
    if (btn.dataset.originalHtml) {
      btn.innerHTML = btn.dataset.originalHtml;
      delete btn.dataset.originalHtml;
    }
    refreshIcons();
  }
}

function navigateTo(viewName) {
  const validViews = ['peserta', 'login', 'admin', 'scanner'];
  const target = validViews.indexOf(viewName) !== -1 ? viewName : 'peserta';

  if (target === 'admin') {
    if (!AppState.session || AppState.session.user.role !== 'Admin') {
      showToast('Silakan login sebagai Admin terlebih dahulu.', 'warning');
      return navigateTo('login');
    }
  }
  if (target === 'scanner') {
    if (!AppState.session) {
      showToast('Silakan login terlebih dahulu untuk membuka Scan QR.', 'warning');
      return navigateTo('login');
    }
  }

  AppState.currentView = target;

  if (target !== 'scanner' && typeof stopQrScanner === 'function') {
    stopQrScanner(true);
  }

  document.querySelectorAll('.view-section').forEach(function (el) {
    el.classList.remove('active');
  });
  const targetSection = document.getElementById('view-' + target);
  if (targetSection) targetSection.classList.add('active');

  document.querySelectorAll('.nav-pill').forEach(function (btn) {
    btn.classList.remove('active');
  });
  const activePill = document.getElementById('nav-btn-' + target);
  if (activePill) activePill.classList.add('active');

  window.scrollTo({ top: 0, behavior: 'smooth' });
  refreshIcons();

  if (target === 'admin' && typeof onEnterAdminView === 'function') {
    onEnterAdminView();
  } else if (target === 'scanner' && typeof onEnterScannerView === 'function') {
    onEnterScannerView();
  }
}

function updateAuthUI() {
  const btnLogin = document.getElementById('nav-btn-login');
  const btnLogout = document.getElementById('nav-btn-logout');
  const btnScanner = document.getElementById('nav-btn-scanner');
  const btnAdmin = document.getElementById('nav-btn-admin');

  const isLoggedIn = Boolean(AppState.session && AppState.session.user);
  const role = isLoggedIn ? AppState.session.user.role : '';

  if (btnLogin) btnLogin.classList.toggle('hidden', isLoggedIn);
  if (btnLogout) btnLogout.classList.toggle('hidden', !isLoggedIn);
  if (btnScanner) btnScanner.classList.toggle('hidden', !isLoggedIn);
  if (btnAdmin) btnAdmin.classList.toggle('hidden', role !== 'Admin');
}

async function handleLogout() {
  const token = getAuthToken();
  try {
    if (token) await callServer('logoutUser', token);
  } catch (e) {}
  clearSession();
  showToast('Anda telah keluar.', 'info');
  navigateTo('peserta');
}

function escapeHtml(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTanggalIndo(dateStr) {
  if (!dateStr) return '-';
  const raw = String(dateStr).trim();
  const parts = raw.split(' ')[0].split('-');
  if (parts.length !== 3) return raw;
  const bulan = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  if (!y || !m || !d || m < 1 || m > 12) return raw;
  return d + ' ' + bulan[m - 1] + ' ' + y;
}

function refreshIcons() {
  if (typeof lucide !== 'undefined' && lucide.createIcons) {
    lucide.createIcons();
  }
}

document.addEventListener('DOMContentLoaded', function () {
  updateAuthUI();
  refreshIcons();

  if (typeof initPesertaPage === 'function') {
    initPesertaPage();
  }

  const startPage = window.INITIAL_PAGE || 'peserta';
  if (startPage !== 'peserta') {
    navigateTo(startPage);
  }
});
