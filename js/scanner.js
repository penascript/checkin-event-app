/**
 * scanner.js (GitHub Pages Static Version)
 * Kamera belakang HP (html5-qrcode) native HTTPS tanpa iframe sandbox GAS,
 * fallback foto kamera HP, audio beep, overlay konfirmasi besar,
 * dan Offline Queue di localStorage (`antrean_scan`).
 */

const OFFLINE_QUEUE_KEY = 'antrean_scan';
let html5QrScanner = null;
let isScannerRunning = false;
let isProcessingScan = false;
let isSyncingQueue = false;
let syncIntervalHandle = null;
let lastScannedCode = '';
let lastScannedAt = 0;

window.addEventListener('online', function () {
  updateNetworkStatusUI_();
  syncAntreanScan(false);
});
window.addEventListener('offline', updateNetworkStatusUI_);

function onEnterScannerView() {
  const label = document.getElementById('scanner-petugas-label');
  if (label && AppState.session && AppState.session.user) {
    label.textContent = 'Petugas: ' + (AppState.session.user.nama_lengkap || AppState.session.user.username);
  }

  updateNetworkStatusUI_();
  loadRiwayatScan();

  if (!syncIntervalHandle) {
    syncIntervalHandle = setInterval(function () {
      if (navigator.onLine && getOfflineQueue_().length > 0) {
        syncAntreanScan(false);
      }
    }, 15000);
  }
}

async function startQrScanner() {
  if (isScannerRunning) return;
  if (typeof Html5Qrcode === 'undefined') {
    showAlert('Library Tidak Tersedia', 'Library html5-qrcode gagal dimuat. Periksa koneksi internet Anda.', 'error');
    return;
  }

  const placeholder = document.getElementById('qr-reader-placeholder');
  const btnStart = document.getElementById('btn-start-scanner');
  const btnStop = document.getElementById('btn-stop-scanner');
  const badge = document.getElementById('scanner-cam-badge');

  const scanConfig = {
    fps: 10,
    qrbox: function (viewfinderWidth, viewfinderHeight) {
      const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
      const size = Math.max(Math.floor(minEdge * 0.72), 180);
      return { width: size, height: size };
    },
    aspectRatio: 1.0
  };

  try {
    if (!html5QrScanner) html5QrScanner = new Html5Qrcode('qr-reader');
    if (placeholder) placeholder.classList.add('hidden');
    if (btnStart) btnStart.disabled = true;

    let started = false;
    let lastErr = null;

    try {
      await html5QrScanner.start({ facingMode: 'environment' }, scanConfig, onQrDecoded_, function () {});
      started = true;
    } catch (e1) {
      lastErr = e1;
      if (isPermissionDeniedError_(e1)) throw e1;
    }

    if (!started) {
      try {
        const cameras = await Html5Qrcode.getCameras();
        if (cameras && cameras.length > 0) {
          const backCam = cameras.find(function (c) {
            return /back|rear|belakang|environment/i.test(c.label || '');
          }) || cameras[cameras.length - 1];
          await html5QrScanner.start(backCam.id, scanConfig, onQrDecoded_, function () {});
          started = true;
        }
      } catch (e2) {
        lastErr = e2;
      }
    }

    if (!started) throw lastErr || new Error('Kamera tidak dapat diakses.');

    isScannerRunning = true;
    if (btnStop) btnStop.disabled = false;
    if (badge) {
      badge.className = 'text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500 text-white';
      badge.textContent = 'Aktif';
    }
  } catch (err) {
    isScannerRunning = false;
    if (placeholder) placeholder.classList.remove('hidden');
    if (btnStart) btnStart.disabled = false;
    if (btnStop) btnStop.disabled = true;

    const isPermErr = isPermissionDeniedError_(err);
    if (typeof Swal !== 'undefined') {
      Swal.fire({
        icon: 'warning',
        title: isPermErr ? 'Izin Kamera Diblokir Browser' : 'Gagal Membuka Live Kamera',
        html:
          '<div class="text-left text-xs text-slate-600 space-y-2 leading-relaxed">' +
            '<ol class="list-decimal pl-4 space-y-1">' +
              '<li>Buka halaman langsung di <strong>Chrome / Safari</strong> (bukan browser bawaan WhatsApp/Telegram).</li>' +
              '<li>Ketuk ikon gembok/setelan di sebelah URL &rarr; <strong>Kamera: Izinkan</strong> &rarr; muat ulang halaman.</li>' +
              '<li>Atau langsung gunakan tombol <strong>Scan Lewat Foto Kamera HP</strong>.</li>' +
            '</ol>' +
            '<p class="text-[11px] text-slate-400 font-mono-code break-all pt-1">' + escapeHtml(err && err.message ? err.message : String(err)) + '</p>' +
          '</div>',
        showCancelButton: true,
        confirmButtonText: 'Buka Foto Kamera HP',
        cancelButtonText: 'Tutup',
        confirmButtonColor: '#0D1B2A',
        cancelButtonColor: '#64748B'
      }).then(function (result) {
        if (result.isConfirmed) triggerQrFileInput();
      });
    } else {
      showAlert('Gagal Membuka Kamera', 'Gunakan tombol "Scan Lewat Foto Kamera HP". Detail: ' + (err.message || err), 'error');
    }
  }
}

function isPermissionDeniedError_(err) {
  const msg = String((err && (err.name || err.message)) || err || '').toLowerCase();
  return msg.indexOf('notallowederror') !== -1 || msg.indexOf('permission denied') !== -1 || msg.indexOf('permission dismissed') !== -1;
}

function triggerQrFileInput() {
  const input = document.getElementById('input-qr-file');
  if (input) {
    input.value = '';
    input.click();
  }
}

async function handleQrFileSelect(event) {
  const files = event && event.target && event.target.files;
  if (!files || files.length === 0) return;

  const file = files[0];
  const btnFile = document.getElementById('btn-scan-file');
  setButtonLoading(btnFile, true, 'Membaca QR dari foto...');

  try {
    if (typeof Html5Qrcode === 'undefined') throw new Error('Library html5-qrcode belum termuat.');
    if (html5QrScanner && isScannerRunning) await stopQrScanner(true);
    if (!html5QrScanner) html5QrScanner = new Html5Qrcode('qr-reader');

    const decodedText = await html5QrScanner.scanFile(file, false);
    const kode = String(decodedText || '').trim().toUpperCase();
    if (!kode) throw new Error('Tidak ada QR Code yang terbaca pada foto.');

    await processScanKode_(kode);
  } catch (err) {
    playBeep_('error');
    showToast('QR tidak terbaca dari foto. Pastikan gambar jelas & fokus.', 'error', 4000);
  } finally {
    setButtonLoading(btnFile, false);
    if (event && event.target) event.target.value = '';
  }
}

async function stopQrScanner(silent) {
  const placeholder = document.getElementById('qr-reader-placeholder');
  const btnStart = document.getElementById('btn-start-scanner');
  const btnStop = document.getElementById('btn-stop-scanner');
  const badge = document.getElementById('scanner-cam-badge');

  if (html5QrScanner && isScannerRunning) {
    try { await html5QrScanner.stop(); } catch (e) {}
  }
  isScannerRunning = false;
  if (placeholder) placeholder.classList.remove('hidden');
  if (btnStart) btnStart.disabled = false;
  if (btnStop) btnStop.disabled = true;
  if (badge) {
    badge.className = 'text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-700 text-slate-200';
    badge.textContent = 'Kamera Off';
  }
  if (!silent) showToast('Kamera dihentikan.', 'info', 1800);
}

function onQrDecoded_(decodedText) {
  const kode = String(decodedText || '').trim().toUpperCase();
  if (!kode || isProcessingScan) return;

  const now = Date.now();
  if (kode === lastScannedCode && (now - lastScannedAt) < 2500) return;
  lastScannedCode = kode;
  lastScannedAt = now;

  if (html5QrScanner && isScannerRunning) {
    try { html5QrScanner.pause(true); } catch (e) {}
  }
  processScanKode_(kode);
}

function handleManualScan(e) {
  e.preventDefault();
  const input = document.getElementById('input-manual-kode');
  const kode = (input.value || '').trim().toUpperCase();
  if (!kode) {
    showToast('Masukkan kode QR terlebih dahulu.', 'warning');
    return;
  }
  input.value = '';
  processScanKode_(kode);
}

async function processScanKode_(kodeQr) {
  isProcessingScan = true;
  const username = (AppState.session && AppState.session.user && AppState.session.user.username) || 'petugas';
  const token = getAuthToken();

  if (!navigator.onLine) {
    enqueueOfflineScan_(kodeQr, username);
    playBeep_('warning');
    showScanOverlay_('OFFLINE', {
      kode_qr: kodeQr,
      nama_peserta: 'Menunggu Sinkronisasi',
      nama_pengundang: '-',
      waktu_scan: formatNowLocal_(),
      message: 'Koneksi terputus. Scan disimpan ke antrean offline dan akan dikirim otomatis saat online.'
    });
    isProcessingScan = false;
    return;
  }

  try {
    const res = await callServerWithTimeout(12000, 'scanQrCode', kodeQr, username, token);
    const data = (res && res.data) || { kode_qr: kodeQr };
    const status = data.status || (res && res.ok ? 'BERHASIL' : 'ERROR');

    if (status === 'BERHASIL') {
      playBeep_('success');
      showScanOverlay_('BERHASIL', Object.assign({}, data, { message: res.message }));
      loadRiwayatScan();
    } else if (status === 'SUDAH_HADIR') {
      playBeep_('warning');
      showScanOverlay_('SUDAH_HADIR', Object.assign({}, data, { message: res.message }));
    } else {
      playBeep_('error');
      showScanOverlay_('TIDAK_DITEMUKAN', Object.assign({}, data, { message: (res && res.message) || 'QR tidak dikenali.' }));
    }
  } catch (err) {
    enqueueOfflineScan_(kodeQr, username);
    playBeep_('warning');
    showScanOverlay_('OFFLINE', {
      kode_qr: kodeQr,
      nama_peserta: 'Menunggu Sinkronisasi',
      nama_pengundang: '-',
      waktu_scan: formatNowLocal_(),
      message: 'Jaringan tidak stabil. Scan diamankan di antrean lokal (' + (err.message || 'timeout') + ').'
    });
  } finally {
    isProcessingScan = false;
  }
}

function showScanOverlay_(statusType, info) {
  const overlay = document.getElementById('scan-result-overlay');
  const card = document.getElementById('scan-result-card');
  const iconBox = document.getElementById('scan-result-icon');
  const titleEl = document.getElementById('scan-result-title');
  const subEl = document.getElementById('scan-result-subtitle');

  if (statusType === 'BERHASIL') {
    card.style.backgroundColor = '#10B981';
    iconBox.innerHTML = '<i data-lucide="check-circle-2" class="w-12 h-12"></i>';
    titleEl.textContent = 'BERHASIL';
    subEl.textContent = info.message || 'Peserta berhasil check-in.';
  } else if (statusType === 'SUDAH_HADIR') {
    card.style.backgroundColor = '#F59E0B';
    iconBox.innerHTML = '<i data-lucide="alert-triangle" class="w-12 h-12"></i>';
    titleEl.textContent = 'SUDAH CHECK-IN';
    subEl.textContent = info.message || 'QR Code ini sudah pernah discan sebelumnya.';
  } else if (statusType === 'OFFLINE') {
    card.style.backgroundColor = '#1B263B';
    iconBox.innerHTML = '<i data-lucide="cloud-off" class="w-12 h-12"></i>';
    titleEl.textContent = 'ANTREAN OFFLINE';
    subEl.textContent = info.message || 'Tersimpan sementara di perangkat.';
  } else {
    card.style.backgroundColor = '#EF4444';
    iconBox.innerHTML = '<i data-lucide="x-circle" class="w-12 h-12"></i>';
    titleEl.textContent = 'GAGAL / TIDAK VALID';
    subEl.textContent = info.message || 'QR Code tidak ditemukan di database.';
  }

  document.getElementById('scan-result-kode').textContent = info.kode_qr || '-';
  document.getElementById('scan-result-nama').textContent = info.nama_peserta || '-';
  document.getElementById('scan-result-pengundang').textContent = info.nama_pengundang || '-';
  document.getElementById('scan-result-waktu').textContent = info.waktu_scan || formatNowLocal_();

  overlay.classList.remove('hidden');
  refreshIcons();
}

function closeScanOverlayAndResume() {
  document.getElementById('scan-result-overlay').classList.add('hidden');
  if (html5QrScanner && isScannerRunning) {
    try { html5QrScanner.resume(); } catch (e) {}
  }
}

function playBeep_(type) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.14);
    } else if (type === 'warning') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      gain.gain.setValueAtTime(0.28, ctx.currentTime);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.25);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, ctx.currentTime);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.32);
    }
  } catch (e) {}
}

function getOfflineQueue_() {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function saveOfflineQueue_(queue) {
  try { localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue)); } catch (e) {}
  updateNetworkStatusUI_();
}

function enqueueOfflineScan_(kodeQr, username) {
  const queue = getOfflineQueue_();
  if (!queue.some(function (q) { return q.kode_qr === kodeQr; })) {
    queue.push({ kode_qr: kodeQr, waktu_scan: formatNowLocal_(), petugas_scan: username });
    saveOfflineQueue_(queue);
  }
}

function updateNetworkStatusUI_() {
  const dot = document.getElementById('scanner-net-dot');
  const netLabel = document.getElementById('scanner-net-label');
  const queueLabel = document.getElementById('scanner-queue-label');
  const btnSync = document.getElementById('btn-sync-queue');

  const online = navigator.onLine !== false;
  const queueLen = getOfflineQueue_().length;

  if (dot) dot.className = 'w-2.5 h-2.5 rounded-full shrink-0 ' + (online ? 'bg-emerald-500' : 'bg-red-500 animate-pulse');
  if (netLabel) {
    netLabel.textContent = online ? 'Online' : 'Offline';
    netLabel.className = 'text-xs font-bold leading-tight ' + (online ? 'text-emerald-700' : 'text-red-600');
  }
  if (queueLabel) queueLabel.textContent = 'Antrean offline: ' + queueLen;
  if (btnSync) btnSync.disabled = !online || queueLen === 0 || isSyncingQueue;
}

async function syncAntreanScan(manual) {
  const queue = getOfflineQueue_();
  if (queue.length === 0) {
    if (manual) showToast('Tidak ada antrean scan untuk dikirim.', 'info');
    return;
  }
  if (!navigator.onLine) {
    if (manual) showToast('Masih offline. Periksa koneksi internet Anda.', 'warning');
    return;
  }
  if (isSyncingQueue) return;

  isSyncingQueue = true;
  updateNetworkStatusUI_();

  try {
    const res = await callServer('syncOfflineQueue', queue, getAuthToken());
    if (res && res.ok) {
      saveOfflineQueue_([]);
      showToast(res.message || 'Antrean scan berhasil disinkronkan.', 'success', 3500);
      loadRiwayatScan();
    } else if (manual) {
      showToast((res && res.message) || 'Sinkronisasi antrean gagal.', 'error');
    }
  } catch (err) {
    if (manual) showToast('Gagal mengirim antrean: ' + err.message, 'error');
  } finally {
    isSyncingQueue = false;
    updateNetworkStatusUI_();
  }
}

async function loadRiwayatScan() {
  const container = document.getElementById('scanner-riwayat-list');
  if (!container || !getAuthToken()) return;

  try {
    const res = await callServer('getRiwayatScanPetugas', getAuthToken(), 15);
    if (!res || !res.ok) return;
    const list = Array.isArray(res.data) ? res.data : [];
    if (list.length === 0) {
      container.innerHTML = '<p class="text-xs text-textMuted text-center py-3">Belum ada riwayat scan.</p>';
      return;
    }

    container.innerHTML = list.map(function (item) {
      return (
        '<div class="flex items-center justify-between gap-2 py-2 border-b border-slate-100 last:border-0">' +
          '<div class="min-w-0">' +
            '<p class="font-semibold text-textMain text-xs truncate">' + escapeHtml(item.nama_peserta) + '</p>' +
            '<p class="font-mono-code text-[11px] text-textMuted">' + escapeHtml(item.kode_qr) + ' &bull; ' + escapeHtml(item.nama_pengundang) + '</p>' +
          '</div>' +
          '<span class="font-mono-code text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0">' +
            escapeHtml(String(item.waktu_scan || '').split(' ')[1] || item.waktu_scan || 'Hadir') +
          '</span>' +
        '</div>'
      );
    }).join('');
  } catch (e) {}
}

function formatNowLocal_() {
  const d = new Date();
  const pad = function (n) { return String(n).padStart(2, '0'); };
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
    pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
}
