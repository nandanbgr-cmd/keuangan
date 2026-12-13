# Panduan Pemasangan — Aplikasi Keuangan Keluarga

Aplikasi web berbasis Google Apps Script dengan Google Sheet sebagai database.
Isi: `Code.gs` (server) dan `index.html` (tampilan). File tampilan yang sama dipakai di Apps Script (sebagai file **Index**) dan di GitHub Pages.

## A. Pemasangan (±10 menit)

1. Buka **sheets.new** → beri nama, mis. *Keuangan Keluarga*.
2. Menu **Ekstensi → Apps Script**.
3. Di editor:
   - Hapus isi `Code.gs`, lalu tempel seluruh isi file **Code.gs**.
   - Klik **＋ → HTML**, beri nama **Index** (tanpa .html), lalu tempel isi file **index.html**.
   - Simpan (Ctrl+S).
4. Pilih fungsi **setup** di dropdown → **Jalankan** → izinkan akses (*Advanced → Go to … (unsafe)* bila muncul; skrip ini milik Anda sendiri).
   Sheet `Anggota`, `Kategori`, `Penerimaan`, `Pengeluaran`, `Aset`, `Hutang`, `Pembayaran`, `Pengaturan` akan dibuat otomatis.
5. **Terapkan → Deployment baru → ⚙ Aplikasi web**
   - *Jalankan sebagai*: **Saya (email Anda)**
   - *Yang memiliki akses*: **Siapa saja**
   - Klik **Terapkan**, salin URL `/exec`.
6. **Buat PIN**: buka Google Sheet → menu **💰 Keuangan Keluarga → 🔑 Atur PIN Akses Aplikasi** → isi nama (mis. *Suami*) dan PIN 6–12 angka. Ulangi untuk istri dengan namanya sendiri.
   Data hanya bisa dibuka setelah masuk dengan nama + PIN. Sesi login berlaku 30 hari per perangkat. PIN salah 8 kali → login dikunci 15 menit.
7. **Versi cepat (GitHub Pages)**: lihat `README.md` di repo GitHub. Tampilan dimuat dari GitHub, dan data terakhir langsung tampil dari perangkat sambil diperbarui di latar belakang.
8. Di HP: buka alamat GitHub Pages (atau URL `/exec`) → menu browser (⋮ di Chrome / ikon Bagikan di Safari) → **Tambahkan ke Layar Utama**.
9. *(Opsional)* **Bagikan Google Sheet** ke istri sebagai *Editor* bila ia juga ingin membuka sheet atau menu Sheet. Untuk memakai aplikasi cukup nama + PIN.
   - **HP hilang?** Menu **🚪 Keluarkan Semua Perangkat** → semua perangkat harus masuk ulang. Untuk mencabut satu orang, *Atur PIN* → isi namanya → kosongkan PIN.

### Tampilan HP
- **Navigasi bawah**: Ringkasan · Pemasukan · **＋** · Pengeluaran · Lainnya (Aset, Hutang & Cicilan, Anggaran, Laporan, Keluarga & Pengaturan).
- Tombol **＋** di tengah untuk mencatat penerimaan, pengeluaran, bayar cicilan, aset, atau hutang baru.
- Form muncul dari bawah layar; tombol **Simpan & Tambah Lagi** untuk mencatat beberapa transaksi berturut-turut.
- Daftar transaksi dikelompokkan per tanggal; ketuk satu transaksi untuk mengubah atau menghapusnya.

> Ingin mencoba dulu? Di Google Sheet, menu **💰 Keuangan Keluarga → Isi Data Contoh**. Hapus lagi lewat **Hapus Data Contoh** (hanya baris bertanda `[CONTOH]` yang dihapus).

**Setelah mengubah kode**: Terapkan → Kelola deployment → ✎ → Versi: *Versi baru* → Terapkan (URL tetap sama).

## B. Langkah Awal Pengisian

1. **Pengaturan** → ganti nama keluarga, nama suami/istri/anak (anak ke-3 dst. tinggal ditambah).
2. **Rekening** → tambahkan setiap rekening bank, dompet tunai, e-wallet, dan tabungan beserta **saldo awal** dan tanggalnya.
   **Aset** → catat rumah, kendaraan, emas, investasi beserta *nilai saat ini*.
3. **Hutang & Cicilan** → catat KPR, kredit kendaraan, kartu kredit, dll.
   Untuk hutang yang sudah berjalan, isi *Sisa Pokok saat Mulai Dicatat* dan *jumlah cicilan yang sudah dibayar*.
4. **Anggaran** → isi target penerimaan dan anggaran bulanan per kategori.
5. Sehari-hari: tombol **＋** untuk mencatat penerimaan (gaji suami, gaji istri, honor, usaha) dan pengeluaran.

## C. Saldo Rekening Otomatis

- **Jenis rekening**: *Kas Tunai* (uang di dompet/rumah; dibuat otomatis), *Rekening Bank*, *Dompet Digital (E-Wallet)*, *Tabungan & Deposito*.
- **Penerimaan tunai**: pilih *Diterima Secara: Tunai*, maka rekening otomatis menjadi **Kas Tunai**. *Transfer Bank* memilih rekening bank, *E-Wallet* memilih dompet digital. Hal yang sama berlaku untuk *Metode Bayar* di pengeluaran. Aplikasi mengingat rekening terakhir untuk tiap metode.
- Saat mencatat **pemasukan**, pilih *Masuk ke Rekening*. Saat mencatat **pengeluaran** (termasuk bayar cicilan), pilih *Dibayar dari Rekening*. Saldo rekening itu otomatis bertambah atau berkurang.
- **Rumus**: saldo awal + pemasukan − pengeluaran ± transfer (hanya transaksi sejak *Tanggal Saldo Awal*).
- **Transfer Antar-Rekening** (tarik tunai, isi e-wallet, pindah ke tabungan) memindahkan saldo **tanpa** dihitung sebagai pemasukan/pengeluaran. Biaya admin mengurangi rekening asal.
- **Sesuaikan**: bila saldo di aplikasi berbeda dengan saldo asli (biaya admin bank, bunga, transaksi terlupa), masukkan saldo sebenarnya. Selisihnya dicatat sebagai *penyesuaian saldo*.
- **Mutasi**: di menu Rekening, setiap rekening punya daftar mutasi bulanan dengan saldo berjalan.
- Rekening yang sudah dipakai di transaksi tidak bisa dihapus. Bila namanya diganti, semua transaksi lama ikut diperbarui.
- Rekening lama yang sudah ada sebelum pembaruan otomatis memakai *nilai saat ini* sebagai saldo awal.
- Kolom *Nilai Saat Ini* di sheet Aset untuk rekening diisi otomatis oleh aplikasi, jadi tidak perlu diubah manual.

### Hutang yang ditautkan ke rekening
- Di form **Hutang**, isi *Dibayar dari Rekening*. Setiap pembayaran cicilan otomatis memakai rekening itu, sehingga saldonya berkurang.
- **Autodebet Otomatis = Ya**: setiap tanggal jatuh tempo, aplikasi mencatat sendiri pembayaran cicilan sebesar *Cicilan per Bulan* dari rekening tersebut. Porsi pokok dan bunga dihitung, sisa hutang berkurang, dan saldo rekening berkurang.
  - Berjalan saat aplikasi dibuka. Agar tetap jalan walau aplikasi tidak dibuka, pilih menu Sheet **💰 Keuangan Keluarga → 3. Aktifkan Autodebet Cicilan Harian** (diperiksa setiap jam).
  - Hanya mencatat bulan berjalan dan hanya sejak autodebet diaktifkan. Bulan-bulan sebelumnya tidak diisi otomatis.
  - **Saldo kurang?** Autodebet **tidak dicatat** (saldo tidak dibuat minus) dan statusnya menjadi *Tertunda*. Peringatan merah muncul di Ringkasan, kartu hutang, dan kartu rekening, lengkap dengan kekurangannya. Peringatan kuning muncul **5 hari sebelum** jatuh tempo bila saldo belum cukup. Bila beberapa cicilan memakai rekening yang sama, cicilan yang jatuh tempo lebih dulu dihitung lebih dulu.
  - Setelah saldo diisi (catat *Transfer* ke rekening itu, atau pemasukan gaji), pemeriksaan berikutnya (setiap jam bila menu 3 aktif, atau saat aplikasi dibuka) mencatat cicilannya dengan **tanggal hari itu**, seperti bank yang mendebet setelah saldo masuk.
  - Bila ternyata cicilan sudah dibayar dengan cara lain (tunai ke kantor, dari rekening lain), catat lewat **Bayar Cicilan** dan pilih rekening yang benar. Autodebet bulan itu otomatis batal.
  - Bila nominal yang didebet bank berbeda (mis. bunga floating), buka *Hutang → Riwayat → ✎* dan ubah jumlahnya.
  - Berhenti otomatis saat hutang lunas atau tenor habis.

## D. Cara Kerja Penting

| Fitur | Keterangan |
|---|---|
| Bayar cicilan | Tercatat di sheet *Pembayaran* **dan** otomatis masuk *Pengeluaran* (kategori "Cicilan Hutang"). Edit/hapus dari menu Hutang → Riwayat. |
| Pokok vs bunga | Jika dikosongkan: bunga = sisa pokok × bunga%/12, sisanya pokok. Bisa diisi manual sesuai rincian bank. |
| Status lunas | Otomatis "Lunas" saat sisa pokok = 0. |
| Rasio menabung | (surplus + pengeluaran kelompok *Tabungan & Investasi*) ÷ penerimaan. |
| DSR | Total cicilan aktif ÷ rata-rata penerimaan 3 bulan. Batas default 30%. |
| Dana darurat | Aset likuid (kas, rekening, tabungan, deposito) ÷ rata-rata pengeluaran rutin 3 bulan. |
| Input langsung di Sheet | Boleh; baris tanpa ID otomatis diberi ID saat aplikasi dibuka. Jangan ubah judul kolom. |
| Laporan | Menu *Laporan*: rekap 12 bulan per kategori → *Cetak/PDF* atau *Ekspor ke Sheet* ("Laporan 2026"). |

## E. Mengelola via Antigravity / VS Code (opsional)

Kode yang sama bisa dikelola dari Antigravity memakai **clasp**:

```bash
npm i -g @google/clasp
clasp login
clasp clone <SCRIPT_ID>      # Script ID: Apps Script → Setelan proyek
# edit Code.gs / Index.html di Antigravity, lalu:
clasp push
```
