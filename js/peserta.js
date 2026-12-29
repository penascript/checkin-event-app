/**
 * peserta.js (GitHub Pages Static Version)
 * Logika halaman pendaftaran publik, generate QR Code (qrcodejs 240x240px),
 * salin ID tiket, dan download tiket PNG.
 */

const QR_SIZE_PX = 240;

function initPesertaPage() {
  const form = document.getElementById('form-pendaftaran');
  if (form) form.addEventListener('submit', handleSubmitPendaftaran);

  const inputKontak = document.getElementById('input-kontak');
  if (inputKontak) {
    inputKontak.addEventListener('input', function () {
      this.value = this.value.replace(/[^\d+]/g, '');
    });
  }

  loadDataPendaftaran(false);
}

async function loadDataPendaftaran(showNotif) {
  try {
    const [eventRes, pengundangRes] = await Promise.all([
      callServer('getEventAktif'),
      callServer('getDaftarPengundang')
    ]);

    if (eventRes && eventRes.ok) {
      AppState.eventAktif = eventRes.data || null;
      renderHeaderEvent_(AppState.eventAktif);
    } else {
      renderHeaderEvent_(null);
      showToast((eventRes && eventRes.message) || 'Gagal memuat event aktif.', 'error');
    }

    if (pengundangRes && pengundangRes.ok) {
      AppState.pengundangList = Array.isArray(pengundangRes.data) ? pengundangRes.data : [];
      renderDropdownPengundang_(AppState.pengundangList);
    } else {
      renderDropdownPengundang_([]);
      showToast((pengundangRes && pengundangRes.message) || 'Gagal memuat daftar pengundang.', 'error');
    }

    if (showNotif) showToast('Data event & pengundang diperbarui.', 'success', 2000);
  } catch (err) {
    renderHeaderEvent_(null);
    renderDropdownPengundang_([]);
    showToast(err.message || 'Gagal memuat data pendaftaran.', 'error', 4000);
  }
}

function renderHeaderEvent_(eventObj) {
  const badge = document.getElementById('badge-status-event');
  const titleEl = document.getElementById('header-nama-event');
  const tanggalEl = document.getElementById('header-tanggal-event');
  const lokasiEl = document.getElementById('header-lokasi-event');
  const descEl = document.getElementById('header-deskripsi-event');
  const bannerNoEvent = document.getElementById('banner-no-event');
  const cardForm = document.getElementById('card-form-pendaftaran');
  const btnSubmit = document.getElementById('btn-submit-daftar');

  if (!eventObj) {
    if (badge) {
      badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase bg-slate-600 text-white';
      badge.innerHTML = 'PENDAFTARAN DITUTUP';
    }
    if (titleEl) titleEl.textContent = 'Belum Ada Event Aktif';
    if (tanggalEl) tanggalEl.textContent = '-';
    if (lokasiEl) lokasiEl.textContent = '-';
    if (descEl) descEl.classList.add('hidden');
    if (bannerNoEvent) bannerNoEvent.classList.remove('hidden');
    if (cardForm) cardForm.classList.add('hidden');
    if (btnSubmit) btnSubmit.disabled = true;
    return;
  }

  if (badge) {
    badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase bg-amberGold text-navy shadow-sm';
    badge.innerHTML = '<span class="w-2 h-2 rounded-full bg-navy animate-pulse"></span> PENDAFTARAN DIBUKA';
  }
  if (titleEl) titleEl.textContent = eventObj.nama_event || 'Event Aktif';
  if (tanggalEl) tanggalEl.textContent = formatTanggalIndo(eventObj.tanggal);
  if (lokasiEl) lokasiEl.textContent = eventObj.lokasi || '-';

  if (descEl) {
    if (eventObj.deskripsi && String(eventObj.deskripsi).trim()) {
      descEl.textContent = eventObj.deskripsi;
      descEl.classList.remove('hidden');
    } else {
      descEl.classList.add('hidden');
    }
  }

  if (bannerNoEvent) bannerNoEvent.classList.add('hidden');
  if (cardForm && !AppState.lastTicket) cardForm.classList.remove('hidden');
  if (btnSubmit) btnSubmit.disabled = false;
}

function renderDropdownPengundang_(list) {
  const select = document.getElementById('input-pengundang');
  if (!select) return;

  const currentVal = select.value;
  select.innerHTML = '';

  if (!list || list.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Belum ada daftar pengundang';
    select.appendChild(opt);
    select.disabled = true;
    return;
  }

  select.disabled = false;
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = '-- Pilih Nama Pengundang --';
  select.appendChild(placeholder);

  list.forEach(function (item) {
    const nama = item.nama_pengundang || '';
    if (!nama) return;
    const opt = document.createElement('option');
    opt.value = nama;
    opt.textContent = nama;
    if (currentVal && currentVal === nama) opt.selected = true;
    select.appendChild(opt);
  });
}

function validateFormPendaftaran_() {
  let valid = true;
  const namaInput = document.getElementById('input-nama');
  const kontakInput = document.getElementById('input-kontak');
  const alamatInput = document.getElementById('input-alamat');
  const pengundangInput = document.getElementById('input-pengundang');

  const nama = (namaInput.value || '').trim();
  const kontak = (kontakInput.value || '').replace(/[^\d]/g, '');
  const alamat = (alamatInput.value || '').trim();
  const pengundang = (pengundangInput.value || '').trim();

  setFieldError_(namaInput, 'err-nama', '');
  setFieldError_(kontakInput, 'err-kontak', '');
  setFieldError_(alamatInput, 'err-alamat', '');
  setFieldError_(pengundangInput, 'err-pengundang', '');

  if (nama.length < 2) {
    setFieldError_(namaInput, 'err-nama', 'Nama lengkap minimal 2 karakter.');
    valid = false;
  }
  if (kontak.length < 8 || kontak.length > 15) {
    setFieldError_(kontakInput, 'err-kontak', 'Nomor kontak harus berupa angka (8–15 digit).');
    valid = false;
  }
  if (alamat.length < 4) {
    setFieldError_(alamatInput, 'err-alamat', 'Alamat domisili wajib diisi.');
    valid = false;
  }
  if (!pengundang) {
    setFieldError_(pengundangInput, 'err-pengundang', 'Silakan pilih nama pengundang.');
    valid = false;
  }

  return {
    valid: valid,
    payload: {
      id_event: AppState.eventAktif ? AppState.eventAktif.id_event : '',
      nama_peserta: nama,
      no_kontak: (kontakInput.value || '').trim(),
      alamat: alamat,
      nama_pengundang: pengundang
    }
  };
}

function setFieldError_(inputEl, errorId, message) {
  const errEl = document.getElementById(errorId);
  if (message) {
    inputEl.classList.add('is-invalid');
    if (errEl) {
      errEl.textContent = message;
      errEl.classList.remove('hidden');
    }
  } else {
    inputEl.classList.remove('is-invalid');
    if (errEl) {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
  }
}

async function handleSubmitPendaftaran(e) {
  e.preventDefault();
  if (!AppState.eventAktif) {
    showToast('Tidak ada event aktif saat ini.', 'warning');
    return;
  }

  const check = validateFormPendaftaran_();
  if (!check.valid) {
    showToast('Periksa kembali isian formulir Anda.', 'warning');
    return;
  }

  const btn = document.getElementById('btn-submit-daftar');
  setButtonLoading(btn, true, 'Menyimpan pendaftaran...');

  try {
    const res = await callServer('daftarPeserta', check.payload);
    if (!res || !res.ok) {
      showAlert('Pendaftaran Gagal', (res && res.message) || 'Data gagal disimpan.', 'error');
      return;
    }

    const ticket = res.data || {};
    AppState.lastTicket = ticket;
    renderTiketQr_(ticket);
    showToast(res.message || 'Pendaftaran berhasil! Tiket QR siap diunduh.', 'success', 3500);
  } catch (err) {
    showAlert('Gagal Terhubung', err.message || 'Terjadi kesalahan saat mendaftar.', 'error');
  } finally {
    setButtonLoading(btn, false);
  }
}

function renderTiketQr_(ticket) {
  const cardForm = document.getElementById('card-form-pendaftaran');
  const cardTiket = document.getElementById('card-tiket-qr');
  const qrContainer = document.getElementById('qr-canvas-container');

  const eventInfo = AppState.eventAktif || {};
  document.getElementById('tiket-nama-event').textContent = ticket.nama_event || eventInfo.nama_event || '-';
  document.getElementById('tiket-meta-event').textContent =
    formatTanggalIndo(ticket.tanggal || eventInfo.tanggal) + ' • ' + (ticket.lokasi || eventInfo.lokasi || '-');
  document.getElementById('tiket-kode-qr').textContent = ticket.kode_qr || '-';
  document.getElementById('tiket-nama-peserta').textContent = ticket.nama_peserta || '-';
  document.getElementById('tiket-kontak-peserta').textContent = String(ticket.no_kontak || '-').replace(/^'+/, '');
  document.getElementById('tiket-pengundang-peserta').textContent = ticket.nama_pengundang || '-';

  if (qrContainer) {
    qrContainer.innerHTML = '';
    if (typeof QRCode !== 'undefined') {
      new QRCode(qrContainer, {
        text: String(ticket.kode_qr || ''),
        width: QR_SIZE_PX,
        height: QR_SIZE_PX,
        colorDark: '#0D1B2A',
        colorLight: '#FFFFFF',
        correctLevel: QRCode.CorrectLevel.H
      });
    } else {
      qrContainer.innerHTML = '<p class="text-xs text-red-500">Library QR Code gagal dimuat.</p>';
    }
  }

  if (cardForm) cardForm.classList.add('hidden');
  if (cardTiket) cardTiket.classList.remove('hidden');
  refreshIcons();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function salinKodeQr() {
  const kode = (AppState.lastTicket && AppState.lastTicket.kode_qr) ||
    (document.getElementById('tiket-kode-qr') ? document.getElementById('tiket-kode-qr').textContent.trim() : '');

  if (!kode || kode === '-') {
    showToast('ID tiket belum tersedia.', 'warning');
    return;
  }

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(kode);
    } else {
      const temp = document.createElement('textarea');
      temp.value = kode;
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
    }
    showToast('ID tiket disalin: ' + kode, 'success', 2500);
  } catch (err) {
    showToast('Gagal menyalin ID tiket.', 'error');
  }
}

function downloadTiketPng() {
  const ticket = AppState.lastTicket;
  if (!ticket || !ticket.kode_qr) {
    showToast('Data tiket belum tersedia.', 'warning');
    return;
  }

  const qrContainer = document.getElementById('qr-canvas-container');
  const qrCanvas = qrContainer ? qrContainer.querySelector('canvas') : null;
  const qrImg = qrContainer ? qrContainer.querySelector('img') : null;

  if (!qrCanvas && !qrImg) {
    showToast('Gambar QR Code belum siap diunduh.', 'warning');
    return;
  }

  const width = 640;
  const height = 860;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#0D1B2A';
  ctx.fillRect(0, 0, width, 165);
  ctx.fillStyle = '#E0A96D';
  ctx.fillRect(0, 165, width, 8);

  ctx.fillStyle = '#E0A96D';
  ctx.font = 'bold 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('E-TIKET PENDAFTARAN PESERTA', width / 2, 54);

  const eventInfo = AppState.eventAktif || {};
  const namaEvent = String(ticket.nama_event || eventInfo.nama_event || 'Event').substring(0, 38);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 30px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(namaEvent, width / 2, 102);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 18px "Plus Jakarta Sans", Arial, sans-serif';
  const metaText = formatTanggalIndo(ticket.tanggal || eventInfo.tanggal) + '  |  ' + (ticket.lokasi || eventInfo.lokasi || '-');
  ctx.fillText(metaText.substring(0, 52), width / 2, 138);

  const qrDrawSize = 360;
  const qrX = (width - qrDrawSize) / 2;
  const qrY = 215;

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3;
  ctx.strokeRect(qrX - 18, qrY - 18, qrDrawSize + 36, qrDrawSize + 36);
  ctx.drawImage(qrCanvas || qrImg, qrX, qrY, qrDrawSize, qrDrawSize);

  ctx.fillStyle = '#64748B';
  ctx.font = '600 15px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('ID TIKET PESERTA', width / 2, 636);

  ctx.fillStyle = '#0D1B2A';
  ctx.font = 'bold 32px "Fira Code", monospace';
  ctx.fillText(String(ticket.kode_qr), width / 2, 678);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 708);
  ctx.lineTo(width - 64, 708);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('NAMA PESERTA', 64, 745);
  ctx.fillText('PENGUNDANG', 64, 795);

  ctx.textAlign = 'right';
  ctx.font = 'bold 20px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.fillText(String(ticket.nama_peserta || '-').substring(0, 30), width - 64, 745);
  ctx.fillStyle = '#0D1B2A';
  ctx.fillText(String(ticket.nama_pengundang || '-').substring(0, 30), width - 64, 795);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 13px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Tunjukkan tiket ini kepada petugas di meja registrasi ulang.', width / 2, 838);

  const link = document.createElement('a');
  link.download = 'tiket-' + String(ticket.kode_qr).replace(/[^a-zA-Z0-9_-]/g, '') + '.png';
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  showToast('Tiket QR (PNG) berhasil diunduh.', 'success', 2500);
}

function resetFormPendaftaran() {
  AppState.lastTicket = null;
  const form = document.getElementById('form-pendaftaran');
  if (form) form.reset();

  ['input-nama', 'input-kontak', 'input-alamat', 'input-pengundang'].forEach(function (id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('is-invalid');
  });
  ['err-nama', 'err-kontak', 'err-alamat', 'err-pengundang'].forEach(function (id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  });

  const cardTiket = document.getElementById('card-tiket-qr');
  const cardForm = document.getElementById('card-form-pendaftaran');
  if (cardTiket) cardTiket.classList.add('hidden');
  if (cardForm && AppState.eventAktif) cardForm.classList.remove('hidden');

  window.scrollTo({ top: 0, behavior: 'smooth' });
}
