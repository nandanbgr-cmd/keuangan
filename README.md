# Keuangan Keluarga

Aplikasi pengelolaan keuangan keluarga: pemasukan (gaji suami & istri, penghasilan lain), pengeluaran, saldo kas/rekening/e-wallet otomatis, aset, hutang & cicilan (dengan autodebet), anggaran, dan laporan tahunan.

- **Tampilan**: `index.html`, di-host di **GitHub Pages**. Cepat dibuka dan bisa dipasang di layar utama HP.
- **Server & database**: Google Apps Script + Google Sheet milik keluarga (`apps-script/Code.gs`).
- **Bot Telegram** (opsional): `bot/Bot.gs`, dipasang di proyek Apps Script terpisah.

Repo ini **tidak berisi data keuangan apa pun**. Semua data tersimpan di Google Sheet, dan hanya bisa dibuka setelah masuk dengan **nama + PIN**.

```
index.html             ← tampilan (dipakai di GitHub Pages DAN sebagai file "Index" di Apps Script)
manifest.webmanifest   ← agar bisa "Tambahkan ke Layar Utama" seperti aplikasi
favicon.png, icon-*.png
apps-script/Code.gs    ← server: tempel ke proyek Apps Script yang terikat ke Google Sheet
bot/Bot.gs             ← bot Telegram (proyek Apps Script terpisah)
docs/                  ← panduan lengkap
```

## Pemasangan

### 1. Apps Script (server)
1. Buka Google Sheet keuangan → **Ekstensi → Apps Script**.
2. Ganti isi `Code.gs` dengan `apps-script/Code.gs`, dan isi file HTML **Index** dengan `index.html`. Simpan.
3. **Terapkan → Kelola deployment → ✎** (atau *Deployment baru* bila belum ada) → **Aplikasi web**:
   - *Jalankan sebagai*: **Saya**
   - *Yang memiliki akses*: **Siapa saja**
   - *Versi*: **Versi baru** → **Terapkan**. Salin URL yang berakhiran `/exec`.
4. Buka kembali Google Sheet → menu **💰 Keuangan Keluarga → 🔑 Atur PIN Akses Aplikasi**. Buat nama + PIN untuk suami, lalu ulangi untuk istri.

### 2. GitHub Pages (tampilan)
1. URL `/exec` sudah terpasang di `index.html`. Bila suatu saat URL berubah (deployment baru), ganti baris berikut:
   ```js
   window.KK_API = 'TEMPEL_URL_EXEC_DI_SINI';
   ```
   Bisa langsung diedit di GitHub: buka `index.html` → ikon ✏️ → ubah → **Commit changes**.
2. **Settings → Pages** → *Source*: **Deploy from a branch** → *Branch*: **main**, folder **/ (root)** → **Save**.
3. Tunggu 1–2 menit. Aplikasi bisa dibuka di **https://nandanbgr-cmd.github.io/keuangan/**.
4. Di HP: buka alamat itu → menu browser → **Tambahkan ke Layar Utama**.

> GitHub Pages gratis untuk repo **publik**. Itu aman di sini: repo hanya berisi kode tampilan, tanpa data keuangan maupun PIN. URL `/exec` memang terlihat, tetapi data hanya bisa diambil setelah login nama + PIN.

## Kenapa lebih cepat?
- Tampilan dimuat dari server GitHub, tanpa halaman perantara Apps Script.
- **Data terakhir disimpan di perangkat**, jadi saat dibuka angka langsung tampil. Data terbaru diambil dari Google Sheet di latar belakang (muncul tanda *"Memperbarui…"*).

## Keamanan
- Setiap permintaan data wajib membawa **token sesi** yang didapat dari login nama + PIN. Token berlaku 30 hari per perangkat.
- PIN disimpan sebagai hash (SHA-256 + salt) di *Script Properties*, tidak di Sheet maupun di repo.
- PIN salah 8 kali → login dikunci 15 menit.
- **HP hilang**: menu Sheet **🚪 Keluarkan Semua Perangkat**. **Cabut akses satu orang**: *Atur PIN* → isi namanya → kosongkan PIN.
- Tombol **Keluar** (di Pengaturan, atau ikon di header versi web) menghapus token & data tersimpan dari perangkat itu.

## Memperbarui
- **Tampilan**: ubah `index.html` di repo. GitHub Pages ikut terbarui dalam ±1 menit. Bila ingin versi di dalam Apps Script juga sama, tempel file yang sama ke file **Index** di Apps Script.
- **Server**: ubah `Code.gs` di Apps Script → **Kelola deployment → ✎ → Versi baru**. URL `/exec` tetap sama.

Panduan lengkap: [docs/PANDUAN.md](docs/PANDUAN.md) · Bot Telegram: [docs/PANDUAN-TELEGRAM.md](docs/PANDUAN-TELEGRAM.md)
