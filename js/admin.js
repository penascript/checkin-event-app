/**
 * admin.js (GitHub Pages Static Version)
 * Logika Login Admin/Petugas & Dashboard Admin lengkap.
 */

const AdminState = {
  events: [],
  pengundang: [],
  users: [],
  peserta: [],
  currentTab: 'event'
};

document.addEventListener('DOMContentLoaded', function () {
  const formLogin = document.getElementById('form-login');
  if (formLogin) formLogin.addEventListener('submit', handleLoginSubmit);
});

function toggleLoginPassword() {
  const input = document.getElementById('login-password');
  const icon = document.getElementById('login-eye-icon');
  if (!input) return;
  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';
  if (icon) icon.setAttribute('data-lucide', isPassword ? 'eye-off' : 'eye');
  refreshIcons();
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const username = (document.getElementById('login-username').value || '').trim();
  const password = document.getElementById('login-password').value || '';

  if (!username || !password) {
    showToast('Username dan password wajib diisi.', 'warning');
    return;
  }

  const btn = document.getElementById('btn-submit-login');
  setButtonLoading(btn, true, 'Memverifikasi...');

  try {
    const res = await callServer('loginUser', username, password);
    if (!res || !res.ok || !res.data) {
      showAlert('Login Gagal', (res && res.message) || 'Username atau password salah.', 'error');
      return;
    }

    saveSession(res.data.token, res.data.user);
    document.getElementById('form-login').reset();
    showToast(res.message || 'Login berhasil.', 'success');

    if (res.data.user.role === 'Admin') {
      navigateTo('admin');
    } else {
      navigateTo('scanner');
    }
  } catch (err) {
    showAlert('Gagal Login', err.message || 'Terjadi kesalahan saat login.', 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

function handleSessionError_(res) {
  if (!res) return false;
  const msg = String(res.message || '').toLowerCase();
  if (msg.indexOf('sesi') !== -1 || msg.indexOf('login kembali') !== -1) {
    clearSession();
    showToast(res.message || 'Sesi berakhir. Silakan login kembali.', 'warning');
    navigateTo('login');
    return true;
  }
  return false;
}

function onEnterAdminView() {
  const userNameEl = document.getElementById('admin-user-name');
  if (userNameEl && AppState.session && AppState.session.user) {
    userNameEl.textContent = AppState.session.user.nama_lengkap || AppState.session.user.username;
  }
  refreshAllAdminData(false);
}

async function refreshAllAdminData(showNotif) {
  await Promise.all([
    loadAdminEvents(),
    loadAdminPengundang(),
    loadAdminUsers(),
    loadAdminPeserta(false)
  ]);
  if (showNotif !== false) showToast('Data dashboard diperbarui.', 'success', 2000);
}

function switchAdminTab(tabName) {
  const tabs = ['event', 'pengundang', 'user', 'peserta'];
  const target = tabs.indexOf(tabName) !== -1 ? tabName : 'event';
  AdminState.currentTab = target;

  tabs.forEach(function (t) {
    const btn = document.getElementById('admin-tab-btn-' + t);
    const panel = document.getElementById('admin-tab-' + t);
    if (btn) btn.classList.toggle('active', t === target);
    if (panel) panel.classList.toggle('hidden', t !== target);
  });
  refreshIcons();
}

async function loadAdminEvents() {
  try {
    const res = await callServer('getDaftarEvent', getAuthToken());
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal memuat event.', 'error');
      return;
    }
    AdminState.events = Array.isArray(res.data) ? res.data : [];
    renderAdminEvents_();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderAdminEvents_() {
  const container = document.getElementById('admin-list-event');
  if (!container) return;

  if (AdminState.events.length === 0) {
    container.innerHTML = '<p class="text-sm text-textMuted text-center py-6">Belum ada event. Klik "Tambah Event" untuk membuat.</p>';
    return;
  }

  container.innerHTML = AdminState.events.map(function (ev) {
    const isAktif = ev.status === 'Aktif';
    const badgeClass = isAktif
      ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
      : 'bg-slate-100 text-slate-600 border-slate-200';
    return (
      '<div class="border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ' +
      (isAktif ? 'border-amberGold bg-amberGold/5' : 'border-slate-200 bg-white') + '">' +
        '<div class="min-w-0">' +
          '<div class="flex flex-wrap items-center gap-2">' +
            '<span class="font-mono-code text-[11px] font-bold text-textMuted">' + escapeHtml(ev.id_event) + '</span>' +
            '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold border ' + badgeClass + '">' + escapeHtml(ev.status) + '</span>' +
          '</div>' +
          '<h4 class="font-bold text-textMain mt-1">' + escapeHtml(ev.nama_event) + '</h4>' +
          '<p class="text-xs text-textMuted mt-0.5">' + escapeHtml(formatTanggalIndo(ev.tanggal)) + ' &bull; ' + escapeHtml(ev.lokasi) + '</p>' +
          (ev.deskripsi ? '<p class="text-xs text-slate-500 mt-1 line-clamp-2">' + escapeHtml(ev.deskripsi) + '</p>' : '') +
        '</div>' +
        '<div class="flex flex-wrap items-center gap-2 shrink-0">' +
          (!isAktif
            ? '<button type="button" onclick="aktifkanEventAdmin(\'' + escapeHtml(ev.id_event) + '\',\'' + escapeAttr_(ev.nama_event) + '\')" class="min-h-[40px] px-3 rounded-lg bg-amberGold text-navy text-xs font-bold hover:brightness-95 transition">Aktifkan</button>'
            : '<span class="min-h-[40px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1"><i data-lucide="check" class="w-3.5 h-3.5"></i> Aktif</span>') +
          '<button type="button" onclick="openModalEditEvent(\'' + escapeHtml(ev.id_event) + '\')" class="min-h-[40px] px-3 rounded-lg border border-slate-300 text-navy text-xs font-semibold hover:bg-slate-50 transition">Edit</button>' +
          '<button type="button" onclick="hapusEventAdmin(\'' + escapeHtml(ev.id_event) + '\',\'' + escapeAttr_(ev.nama_event) + '\')" class="min-h-[40px] px-3 rounded-lg border border-red-200 bg-red-50 text-red-600 text-xs font-semibold hover:bg-red-100 transition">Hapus</button>' +
        '</div>' +
      '</div>'
    );
  }).join('');
  refreshIcons();
}

async function openModalTambahEvent() {
  const { value: formValues } = await Swal.fire({
    title: 'Tambah Event Baru',
    html:
      '<div class="text-left space-y-3 mt-2">' +
        '<div><label class="text-xs font-semibold text-slate-600">Nama Event *</label>' +
        '<input id="swal-ev-nama" class="form-input mt-1" placeholder="Contoh: Seminar Nasional 2026"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Tanggal *</label>' +
        '<input id="swal-ev-tanggal" type="date" class="form-input mt-1"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Lokasi *</label>' +
        '<input id="swal-ev-lokasi" class="form-input mt-1" placeholder="Gedung / Venue"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Deskripsi / Pengumuman</label>' +
        '<textarea id="swal-ev-desc" rows="2" class="form-input mt-1" placeholder="Opsional"></textarea></div>' +
        '<label class="flex items-center gap-2 text-sm font-medium pt-1">' +
        '<input id="swal-ev-aktif" type="checkbox" class="w-4 h-4 accent-[#0D1B2A]"> Jadikan Event Aktif</label>' +
      '</div>',
    focusConfirm: false,
    showCancelButton: true,
    confirmButtonText: 'Simpan Event',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#0D1B2A',
    preConfirm: function () {
      const nama = document.getElementById('swal-ev-nama').value.trim();
      const tanggal = document.getElementById('swal-ev-tanggal').value.trim();
      const lokasi = document.getElementById('swal-ev-lokasi').value.trim();
      if (!nama || !tanggal || !lokasi) {
        Swal.showValidationMessage('Nama, tanggal, dan lokasi wajib diisi.');
        return false;
      }
      return {
        nama_event: nama,
        tanggal: tanggal,
        lokasi: lokasi,
        deskripsi: document.getElementById('swal-ev-desc').value.trim(),
        status: document.getElementById('swal-ev-aktif').checked ? 'Aktif' : 'Nonaktif'
      };
    }
  });

  if (!formValues) return;
  try {
    const res = await callServer('tambahEvent', getAuthToken(), formValues);
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal menambah event.', 'error');
      return;
    }
    showToast(res.message, 'success');
    await loadAdminEvents();
    if (typeof loadDataPendaftaran === 'function') loadDataPendaftaran(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function openModalEditEvent(idEvent) {
  const ev = AdminState.events.find(function (e) { return e.id_event === idEvent; });
  if (!ev) return;

  const dateOnly = String(ev.tanggal || '').split(' ')[0];
  const { value: formValues } = await Swal.fire({
    title: 'Edit Event',
    html:
      '<div class="text-left space-y-3 mt-2">' +
        '<div><label class="text-xs font-semibold text-slate-600">Nama Event *</label>' +
        '<input id="swal-ev-nama" class="form-input mt-1" value="' + escapeHtml(ev.nama_event) + '"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Tanggal *</label>' +
        '<input id="swal-ev-tanggal" type="date" class="form-input mt-1" value="' + escapeHtml(dateOnly) + '"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Lokasi *</label>' +
        '<input id="swal-ev-lokasi" class="form-input mt-1" value="' + escapeHtml(ev.lokasi) + '"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Deskripsi / Pengumuman</label>' +
        '<textarea id="swal-ev-desc" rows="2" class="form-input mt-1">' + escapeHtml(ev.deskripsi || '') + '</textarea></div>' +
        '<label class="flex items-center gap-2 text-sm font-medium pt-1">' +
        '<input id="swal-ev-aktif" type="checkbox" class="w-4 h-4 accent-[#0D1B2A]" ' + (ev.status === 'Aktif' ? 'checked' : '') + '> Status Aktif</label>' +
      '</div>',
    focusConfirm: false,
    showCancelButton: true,
    confirmButtonText: 'Simpan Perubahan',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#0D1B2A',
    preConfirm: function () {
      const nama = document.getElementById('swal-ev-nama').value.trim();
      const tanggal = document.getElementById('swal-ev-tanggal').value.trim();
      const lokasi = document.getElementById('swal-ev-lokasi').value.trim();
      if (!nama || !tanggal || !lokasi) {
        Swal.showValidationMessage('Nama, tanggal, dan lokasi wajib diisi.');
        return false;
      }
      return {
        id_event: idEvent,
        nama_event: nama,
        tanggal: tanggal,
        lokasi: lokasi,
        deskripsi: document.getElementById('swal-ev-desc').value.trim(),
        status: document.getElementById('swal-ev-aktif').checked ? 'Aktif' : 'Nonaktif'
      };
    }
  });

  if (!formValues) return;
  try {
    const res = await callServer('editEvent', getAuthToken(), formValues);
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal memperbarui event.', 'error');
      return;
    }
    showToast(res.message, 'success');
    await loadAdminEvents();
    if (typeof loadDataPendaftaran === 'function') loadDataPendaftaran(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function aktifkanEventAdmin(idEvent, namaEvent) {
  try {
    const res = await callServer('setEventAktif', getAuthToken(), idEvent);
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal mengaktifkan event.', 'error');
      return;
    }
    showToast(res.message || ('Event ' + namaEvent + ' aktif.'), 'success');
    await loadAdminEvents();
    if (typeof loadDataPendaftaran === 'function') loadDataPendaftaran(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function hapusEventAdmin(idEvent, namaEvent) {
  const ok = await showConfirm('Hapus Event?', 'Event "' + namaEvent + '" akan dihapus dari daftar.', 'Hapus');
  if (!ok) return;
  try {
    const res = await callServer('hapusEvent', getAuthToken(), idEvent);
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal menghapus event.', 'error');
      return;
    }
    showToast(res.message, 'success');
    await loadAdminEvents();
    if (typeof loadDataPendaftaran === 'function') loadDataPendaftaran(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadAdminPengundang() {
  try {
    const res = await callServer('getDaftarPengundang');
    if (!res || !res.ok) {
      showToast((res && res.message) || 'Gagal memuat daftar pengundang.', 'error');
      return;
    }
    AdminState.pengundang = Array.isArray(res.data) ? res.data : [];
    document.getElementById('stat-total-pengundang').textContent = AdminState.pengundang.length;
    renderAdminPengundang_();
    populatePengundangFilterDropdown_();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderAdminPengundang_() {
  const container = document.getElementById('admin-list-pengundang');
  if (!container) return;

  if (AdminState.pengundang.length === 0) {
    container.innerHTML = '<p class="text-sm text-textMuted text-center py-6">Belum ada pengundang terdaftar.</p>';
    return;
  }

  container.innerHTML = AdminState.pengundang.map(function (p) {
    return (
      '<div class="border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white">' +
        '<div class="min-w-0">' +
          '<div class="flex items-center gap-2">' +
            '<span class="font-bold text-textMain">' + escapeHtml(p.nama_pengundang) + '</span>' +
            '<span class="font-mono-code text-[11px] text-textMuted">' + escapeHtml(p.id_pengundang) + '</span>' +
          '</div>' +
          '<p class="text-xs text-textMuted mt-0.5">Sheet: <code class="font-mono-code text-navy bg-slate-100 px-1.5 py-0.5 rounded">' + escapeHtml(p.nama_sheet || '-') + '</code>' +
          (p.keterangan ? ' &bull; ' + escapeHtml(p.keterangan) : '') + '</p>' +
        '</div>' +
        '<div class="flex items-center gap-2 shrink-0">' +
          '<button type="button" onclick="openModalEditPengundang(\'' + escapeHtml(p.id_pengundang) + '\')" class="min-h-[38px] px-3 rounded-lg border border-slate-300 text-navy text-xs font-semibold hover:bg-slate-50 transition">Edit</button>' +
          '<button type="button" onclick="hapusPengundangAdmin(\'' + escapeHtml(p.id_pengundang) + '\',\'' + escapeAttr_(p.nama_pengundang) + '\')" class="min-h-[38px] px-3 rounded-lg border border-red-200 bg-red-50 text-red-600 text-xs font-semibold hover:bg-red-100 transition">Hapus</button>' +
        '</div>' +
      '</div>'
    );
  }).join('');
}

function populatePengundangFilterDropdown_() {
  const select = document.getElementById('filter-peserta-pengundang');
  if (!select) return;
  const prev = select.value;
  select.innerHTML = '<option value="">Semua Pengundang</option>' +
    AdminState.pengundang.map(function (p) {
      return '<option value="' + escapeHtml(p.nama_pengundang) + '">' + escapeHtml(p.nama_pengundang) + '</option>';
    }).join('');
  if (prev) select.value = prev;
}

async function openModalTambahPengundang() {
  const { value: formValues } = await Swal.fire({
    title: 'Tambah Pengundang',
    html:
      '<div class="text-left space-y-3 mt-2">' +
        '<div><label class="text-xs font-semibold text-slate-600">Nama Pengundang *</label>' +
        '<input id="swal-pnd-nama" class="form-input mt-1" placeholder="Contoh: Budi atau Komunitas IT"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Keterangan (Opsional)</label>' +
        '<input id="swal-pnd-ket" class="form-input mt-1" placeholder="Divisi / Grup"></div>' +
      '</div>',
    focusConfirm: false,
    showCancelButton: true,
    confirmButtonText: 'Simpan',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#0D1B2A',
    preConfirm: function () {
      const nama = document.getElementById('swal-pnd-nama').value.trim();
      if (!nama) {
        Swal.showValidationMessage('Nama pengundang wajib diisi.');
        return false;
      }
      return { nama_pengundang: nama, keterangan: document.getElementById('swal-pnd-ket').value.trim() };
    }
  });

  if (!formValues) return;
  try {
    const res = await callServer('tambahPengundang', getAuthToken(), formValues);
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal menambah pengundang.', 'error');
      return;
    }
    showToast(res.message, 'success');
    await loadAdminPengundang();
    if (typeof loadDataPendaftaran === 'function') loadDataPendaftaran(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function openModalEditPengundang(idPengundang) {
  const item = AdminState.pengundang.find(function (p) { return p.id_pengundang === idPengundang; });
  if (!item) return;

  const { value: formValues } = await Swal.fire({
    title: 'Edit Pengundang',
    html:
      '<div class="text-left space-y-3 mt-2">' +
        '<div><label class="text-xs font-semibold text-slate-600">Nama Pengundang *</label>' +
        '<input id="swal-pnd-nama" class="form-input mt-1" value="' + escapeHtml(item.nama_pengundang) + '"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Keterangan</label>' +
        '<input id="swal-pnd-ket" class="form-input mt-1" value="' + escapeHtml(item.keterangan || '') + '"></div>' +
      '</div>',
    focusConfirm: false,
    showCancelButton: true,
    confirmButtonText: 'Simpan Perubahan',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#0D1B2A',
    preConfirm: function () {
      const nama = document.getElementById('swal-pnd-nama').value.trim();
      if (!nama) {
        Swal.showValidationMessage('Nama pengundang wajib diisi.');
        return false;
      }
      return { id_pengundang: idPengundang, nama_pengundang: nama, keterangan: document.getElementById('swal-pnd-ket').value.trim() };
    }
  });

  if (!formValues) return;
  try {
    const res = await callServer('editPengundang', getAuthToken(), formValues);
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal memperbarui pengundang.', 'error');
      return;
    }
    showToast(res.message, 'success');
    await loadAdminPengundang();
    await loadAdminPeserta(false);
    if (typeof loadDataPendaftaran === 'function') loadDataPendaftaran(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function hapusPengundangAdmin(idPengundang, nama) {
  const ok = await showConfirm('Hapus Pengundang?', 'Pengundang "' + nama + '" akan dihapus dari dropdown. Tab arsip tetap disimpan.', 'Hapus');
  if (!ok) return;
  try {
    const res = await callServer('hapusPengundang', getAuthToken(), idPengundang);
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal menghapus pengundang.', 'error');
      return;
    }
    showToast(res.message, 'success');
    await loadAdminPengundang();
    if (typeof loadDataPendaftaran === 'function') loadDataPendaftaran(false);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function sinkronSemuaSheetAdmin() {
  try {
    showToast('Menyinkronkan sheet pengundang...', 'info', 2000);
    const res = await callServer('sinkronSemuaSheetPengundang', getAuthToken());
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal sinkron sheet.', 'error');
      return;
    }
    showToast(res.message, 'success');
    await loadAdminPengundang();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadAdminUsers() {
  try {
    const res = await callServer('getDaftarUser', getAuthToken());
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal memuat daftar user.', 'error');
      return;
    }
    AdminState.users = Array.isArray(res.data) ? res.data : [];
    renderAdminUsers_();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderAdminUsers_() {
  const container = document.getElementById('admin-list-user');
  if (!container) return;

  if (AdminState.users.length === 0) {
    container.innerHTML = '<p class="text-sm text-textMuted text-center py-6">Belum ada user.</p>';
    return;
  }

  container.innerHTML = AdminState.users.map(function (u) {
    const isAktif = u.status === 'Aktif';
    const roleClass = u.role === 'Admin' ? 'bg-navy text-amberGold' : 'bg-slate-100 text-slate-700';
    const statusClass = isAktif ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700';
    return (
      '<div class="border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white">' +
        '<div class="min-w-0">' +
          '<div class="flex flex-wrap items-center gap-2">' +
            '<span class="font-bold text-textMain">' + escapeHtml(u.nama_lengkap) + '</span>' +
            '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ' + roleClass + '">' + escapeHtml(u.role) + '</span>' +
            '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ' + statusClass + '">' + escapeHtml(u.status) + '</span>' +
          '</div>' +
          '<p class="text-xs text-textMuted mt-0.5">Username: <code class="font-mono-code font-semibold text-navy">' + escapeHtml(u.username) + '</code></p>' +
        '</div>' +
        '<div class="flex flex-wrap items-center gap-2 shrink-0">' +
          '<button type="button" onclick="toggleStatusUserAdmin(\'' + escapeHtml(u.id_user) + '\',\'' + escapeHtml(u.status) + '\',\'' + escapeAttr_(u.username) + '\')" class="min-h-[38px] px-3 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50 transition">' + (isAktif ? 'Nonaktifkan' : 'Aktifkan') + '</button>' +
          '<button type="button" onclick="openModalEditUser(\'' + escapeHtml(u.id_user) + '\')" class="min-h-[38px] px-3 rounded-lg border border-slate-300 text-navy text-xs font-semibold hover:bg-slate-50 transition">Edit</button>' +
          '<button type="button" onclick="hapusUserAdmin(\'' + escapeHtml(u.id_user) + '\',\'' + escapeAttr_(u.username) + '\')" class="min-h-[38px] px-3 rounded-lg border border-red-200 bg-red-50 text-red-600 text-xs font-semibold hover:bg-red-100 transition">Hapus</button>' +
        '</div>' +
      '</div>'
    );
  }).join('');
}

async function openModalTambahUser() {
  const { value: formValues } = await Swal.fire({
    title: 'Tambah User Baru',
    html:
      '<div class="text-left space-y-3 mt-2">' +
        '<div><label class="text-xs font-semibold text-slate-600">Nama Lengkap *</label>' +
        '<input id="swal-usr-nama" class="form-input mt-1" placeholder="Contoh: Rina Petugas"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Username (tanpa spasi) *</label>' +
        '<input id="swal-usr-username" class="form-input mt-1" placeholder="contoh: rina_scan"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Password (min 6 karakter) *</label>' +
        '<input id="swal-usr-pass" type="password" class="form-input mt-1" placeholder="Minimal 6 karakter"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Role *</label>' +
        '<select id="swal-usr-role" class="form-input mt-1 bg-white">' +
          '<option value="Petugas">Petugas Scan</option>' +
          '<option value="Admin">Admin</option>' +
        '</select></div>' +
      '</div>',
    focusConfirm: false,
    showCancelButton: true,
    confirmButtonText: 'Simpan User',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#0D1B2A',
    preConfirm: function () {
      const nama = document.getElementById('swal-usr-nama').value.trim();
      const username = document.getElementById('swal-usr-username').value.trim();
      const password = document.getElementById('swal-usr-pass').value;
      if (!nama || username.length < 3 || password.length < 6) {
        Swal.showValidationMessage('Nama wajib diisi, username min 3 karakter, password min 6 karakter.');
        return false;
      }
      return { nama_lengkap: nama, username: username, password: password, role: document.getElementById('swal-usr-role').value, status: 'Aktif' };
    }
  });

  if (!formValues) return;
  try {
    const res = await callServer('tambahUser', getAuthToken(), formValues);
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal menambah user.', 'error');
      return;
    }
    showToast(res.message, 'success');
    await loadAdminUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function openModalEditUser(idUser) {
  const u = AdminState.users.find(function (x) { return x.id_user === idUser; });
  if (!u) return;

  const { value: formValues } = await Swal.fire({
    title: 'Edit User: ' + u.username,
    html:
      '<div class="text-left space-y-3 mt-2">' +
        '<div><label class="text-xs font-semibold text-slate-600">Nama Lengkap *</label>' +
        '<input id="swal-usr-nama" class="form-input mt-1" value="' + escapeHtml(u.nama_lengkap) + '"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Password Baru (kosongkan jika tidak diubah)</label>' +
        '<input id="swal-usr-pass" type="password" class="form-input mt-1" placeholder="Minimal 6 karakter"></div>' +
        '<div><label class="text-xs font-semibold text-slate-600">Role</label>' +
        '<select id="swal-usr-role" class="form-input mt-1 bg-white">' +
          '<option value="Petugas" ' + (u.role === 'Petugas' ? 'selected' : '') + '>Petugas Scan</option>' +
          '<option value="Admin" ' + (u.role === 'Admin' ? 'selected' : '') + '>Admin</option>' +
        '</select></div>' +
      '</div>',
    focusConfirm: false,
    showCancelButton: true,
    confirmButtonText: 'Simpan Perubahan',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#0D1B2A',
    preConfirm: function () {
      const nama = document.getElementById('swal-usr-nama').value.trim();
      const password = document.getElementById('swal-usr-pass').value;
      if (!nama) {
        Swal.showValidationMessage('Nama lengkap wajib diisi.');
        return false;
      }
      if (password && password.length < 6) {
        Swal.showValidationMessage('Password baru minimal 6 karakter.');
        return false;
      }
      const payload = { id_user: idUser, nama_lengkap: nama, role: document.getElementById('swal-usr-role').value };
      if (password) payload.password = password;
      return payload;
    }
  });

  if (!formValues) return;
  try {
    const res = await callServer('editUser', getAuthToken(), formValues);
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal memperbarui user.', 'error');
      return;
    }
    showToast(res.message, 'success');
    await loadAdminUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function toggleStatusUserAdmin(idUser, currentStatus, username) {
  const statusBaru = currentStatus === 'Aktif' ? 'Nonaktif' : 'Aktif';
  try {
    const res = await callServer('ubahStatusUser', getAuthToken(), idUser, statusBaru);
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal mengubah status user.', 'error');
      return;
    }
    showToast('Status "' + username + '" diubah menjadi ' + statusBaru + '.', 'success');
    await loadAdminUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function hapusUserAdmin(idUser, username) {
  const ok = await showConfirm('Hapus User?', 'Akun "' + username + '" akan dihapus permanen.', 'Hapus');
  if (!ok) return;
  try {
    const res = await callServer('hapusUser', getAuthToken(), idUser);
    if (!res || !res.ok) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal menghapus user.', 'error');
      return;
    }
    showToast(res.message, 'success');
    await loadAdminUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadAdminPeserta(showNotif) {
  try {
    const res = await callServer('getDaftarPeserta', getAuthToken(), {});
    if (!res || !res.ok || !res.data) {
      if (!handleSessionError_(res)) showToast((res && res.message) || 'Gagal memuat data peserta.', 'error');
      return;
    }
    AdminState.peserta = Array.isArray(res.data.list) ? res.data.list : [];
    const stat = res.data.statistik || { total: 0, hadir: 0, belum: 0 };
    document.getElementById('stat-total-peserta').textContent = stat.total;
    document.getElementById('stat-hadir-peserta').textContent = stat.hadir;
    document.getElementById('stat-belum-peserta').textContent = stat.belum;
    applyFilterPesertaUI();
    if (showNotif) showToast('Data peserta diperbarui.', 'success', 2000);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function applyFilterPesertaUI() {
  const search = (document.getElementById('filter-peserta-search').value || '').trim().toLowerCase();
  const pengundang = document.getElementById('filter-peserta-pengundang').value || '';
  const status = document.getElementById('filter-peserta-status').value || '';

  const filtered = AdminState.peserta.filter(function (p) {
    if (pengundang && p.nama_pengundang !== pengundang) return false;
    if (status && p.status_hadir !== status) return false;
    if (search) {
      const hay = (p.kode_qr + ' ' + p.nama_peserta + ' ' + p.no_kontak + ' ' + p.nama_pengundang).toLowerCase();
      if (hay.indexOf(search) === -1) return false;
    }
    return true;
  });

  const tbody = document.getElementById('admin-tbody-peserta');
  const summary = document.getElementById('admin-peserta-summary');
  if (summary) summary.textContent = 'Menampilkan ' + filtered.length + ' dari ' + AdminState.peserta.length + ' peserta.';
  if (!tbody) return;

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-textMuted">Tidak ada data peserta yang sesuai filter.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(function (p) {
    const isHadir = p.status_hadir === 'Hadir';
    const badge = isHadir
      ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">Hadir</span>'
      : '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-700">Belum</span>';
    return (
      '<tr class="hover:bg-slate-50 transition">' +
        '<td class="py-2.5 px-3 font-mono-code text-xs font-bold text-navy whitespace-nowrap">' + escapeHtml(p.kode_qr) + '</td>' +
        '<td class="py-2.5 px-3 font-semibold text-textMain whitespace-nowrap">' + escapeHtml(p.nama_peserta) + '</td>' +
        '<td class="py-2.5 px-3 text-xs text-textMuted whitespace-nowrap">' + escapeHtml(p.no_kontak) + '</td>' +
        '<td class="py-2.5 px-3 text-xs font-medium text-navy whitespace-nowrap">' + escapeHtml(p.nama_pengundang) + '</td>' +
        '<td class="py-2.5 px-3 whitespace-nowrap">' + badge + '</td>' +
        '<td class="py-2.5 px-3 font-mono-code text-[11px] text-textMuted whitespace-nowrap">' + escapeHtml(p.waktu_scan || '-') + '</td>' +
      '</tr>'
    );
  }).join('');
}

function escapeAttr_(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
