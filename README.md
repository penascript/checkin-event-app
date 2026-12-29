# Panduan Deploy Frontend ke GitHub Pages

Folder ini berisi versi **statis** frontend (tanpa iframe Google Apps Script) sehingga **live kamera belakang HP (`getUserMedia`)** berjalan mulus di Chrome Android & Safari iPhone.

## 1. Update Backend di Google Apps Script
1. Salin ulang [Code.gs](../Code.gs) (sudah berisi `doPost(e)`) ke editor Apps Script Anda.
2. Klik **Deploy → Manage deployments → Edit (ikon pensil) → New version → Deploy**.
   - Pastikan **Execute as:** `Me` dan **Who has access:** `Anyone`.
3. Salin **URL Web App** (`https://script.google.com/macros/s/XXXX/exec`).

## 2. Isi URL API di `js/config.js`
Buka file `js/config.js` dan ganti:
```js
GAS_API_URL: 'TEMPEL_URL_WEB_APP_GAS_ANDA_DI_SINI',
```
dengan URL Web App Google Apps Script Anda.

## 3. Upload ke GitHub Pages
1. Buat repository baru di GitHub (contoh: `checkin-event-app`, **Public**).
2. Upload **isi** folder `github-pages/` (`index.html`, folder `css/`, folder `js/`) langsung ke root branch `main`.
3. Buka **Settings → Pages**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` / `/ (root)` → klik **Save**.
4. Tunggu 1–2 menit, lalu buka URL `https://<username>.github.io/checkin-event-app/` di HP Anda.

## 4. Uji Live Kamera
Login sebagai Petugas/Admin → buka tab **Scan QR** → tekan **Mulai Kamera** → pilih **Izinkan / Allow** saat browser meminta akses kamera.
