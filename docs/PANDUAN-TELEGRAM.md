# Panduan Bot Telegram — Keuangan Keluarga

Dengan bot ini, pemasukan dan pengeluaran bisa dicatat cukup dengan chat Telegram. Catatan langsung masuk ke Google Sheet yang sama dan langsung tampil di aplikasi.

```
Anda : bensin 50rb
Bot  : 🔴 Pengeluaran dicatat
       💰 Rp 50.000 · 🏷 BBM · 👤 Keluarga (Bersama) · 📅 31 Okt 2026
       📊 Anggaran BBM bulan ini ▓▓▓▓▓░░░░░ 52%
       [🏷 Ganti kategori] [↩️ Batalkan]
```

> **Mengapa proyek terpisah?** Agar Telegram bisa mengirim pesan ke bot, bot harus di-deploy dengan akses **"Siapa saja"**. Karena itu bot dipasang di proyek Apps Script **tersendiri** yang hanya berisi bot. Aplikasi utama tetap terkunci dengan login Google. Bot dilindungi dengan **kode rahasia di URL** dan **PIN pendaftaran**, sehingga hanya HP yang sudah didaftarkan yang bisa mencatat.

## A. Buat bot di Telegram (2 menit)

1. Di Telegram, buka **@BotFather** → kirim `/newbot`.
2. Isi nama (mis. *Keuangan Keluarga Kita*) dan username (harus berakhiran `bot`, mis. `keuangan_kita_bot`).
3. Salin **token** yang diberikan (bentuknya `7123456789:AAH…`). **Jangan bagikan token ini.**

## B. Pasang skrip bot (5 menit)

1. Buka **script.google.com** → **Proyek baru** → beri nama *Bot Keuangan Keluarga*.
2. Hapus isi `Code.gs`, lalu tempel seluruh isi **Bot.gs**.
3. Isi bagian `CONFIG` di atas:
   - `TOKEN`: token dari BotFather.
   - `SHEET_ID`: ambil dari URL Google Sheet keuangan, yaitu bagian antara `/d/` dan `/edit`.
   - `PIN`: ganti dengan PIN Anda sendiri (6 digit).
4. **Setelan proyek (⚙)** → *Zona waktu* → **(GMT+07:00) Jakarta**.
5. **Terapkan → Deployment baru → Aplikasi web**:
   - *Jalankan sebagai*: **Saya**
   - *Yang memiliki akses*: **Siapa saja**
   - **Terapkan** → izinkan akses → salin URL yang berakhiran `/exec`.
6. Tempel URL itu ke `CONFIG.WEBAPP_URL`, lalu **Simpan**.
7. Pilih fungsi **pasangWebhook** → **Jalankan**. Di log harus muncul `"ok":true`.
8. *(Disarankan)* Jalankan **pasangPengingat**: setiap pagi ±07.00 bot memperingatkan bila saldo rekening tidak cukup untuk cicilan ≤3 hari lagi atau autodebet yang tertunda, dan setiap malam pukul 21.00 mengirim rekap hari itu.

## C. Daftarkan HP suami & istri

Buka bot Anda di Telegram (cari username-nya) → **Start**, lalu kirim:

```
/daftar 123456 Suami
```

Ganti `123456` dengan PIN Anda, dan `Suami` dengan nama persis seperti di menu **Anggota** aplikasi. Istri melakukan hal yang sama di HP-nya dengan namanya sendiri.

Setelah terdaftar, kirim `/akun` lalu pilih **rekening utama** (mis. rekening payroll atau dompet tunai).

## D. Cara mencatat

| Ketik | Hasil |
|---|---|
| `bensin 50rb` | Pengeluaran Rp 50.000, kategori BBM |
| `belanja indomaret 235.500 tunai` | Belanja Dapur & Makan, metode Tunai |
| `spp Anak 1 850rb` | SPP, untuk **Anak 1** |
| `makan siang 45rb kemarin` | Makan di Luar, tanggal kemarin |
| `parkir 5rb tgl 3` / `parkir 5rb 03/10` | Tanggal tertentu |
| `netflix 186rb kk` | Langganan Digital, Kartu Kredit |
| `+ jualan kue 150rb tunai` | Pemasukan **tunai** → masuk ke **Kas Tunai** |
| `+ gaji 5,4jt` | **Pemasukan** Gaji Pokok, diterima oleh pengirim |
| `tukin Istri 6.200.000` | Pemasukan Tunjangan Kinerja, diterima oleh **Istri** |
| `masuk jualan online 300rb` | Pemasukan Usaha Sampingan |
| `Rekreasi & Liburan 400rb` | Langsung ke kategori yang ditulis |

- **Nominal**: `50rb`, `50k`, `1,5jt`, `2 juta`, `235.500`, `Rp25.000`. Angka di bawah 1.000 tanpa satuan dibaca ribuan (`bensin 50` → Rp 50.000).
- **Pemasukan**: awali dengan `+` atau `masuk`. Kata *gaji, tukin, THR, honor* otomatis dikenali sebagai pemasukan.
- **Beberapa transaksi sekaligus**: tulis satu transaksi per baris dalam satu pesan.
- **Rekening**: sebut nama rekening (mis. `bensin 30rb gopay`, `makan 45rb Rekening Istri`) atau kata `tunai`. Bila tidak disebut, dipakai **rekening utama** Anda (atur dengan `/akun`). Balasan bot menampilkan saldo rekening terbaru.
- **Pindah saldo antar-rekening**: `tarik tunai 500rb`, `topup gopay 100rb`, `setor tunai 300rb ke Tabungan Bersama`, `transfer 2jt ke Tabungan Bersama` (rekening asal = rekening utama, atau tulis `dari X ke Y`).
- **Kategori/rekening salah?** Ketuk **🏷 Kategori** atau **💳 Rekening** di balasan bot. Bila tidak dikenali, transaksi masuk ke *Pengeluaran Lainnya* / *Penerimaan Lainnya*.

## E. Perintah

| Perintah | Fungsi |
|---|---|
| `/saldo` | Saldo semua rekening, kas & e-wallet |
| `/akun` | Pilih rekening utama Anda (dipakai bila pesan tidak menyebut rekening) |
| `/ringkasan` | Pemasukan, pengeluaran, surplus bulan ini + kategori terbesar & anggaran |
| `/hariini` | Daftar transaksi hari ini |
| `/cicilan` | Status cicilan bulan ini, saldo rekening pembayarannya, dan kekurangannya |
| `/batal` | Batalkan transaksi terakhir yang Anda kirim |
| `/kategori` | Daftar kategori |
| `/keluar ya` | Keluarkan HP ini dari bot |

**Catatan:**
- **Pembayaran cicilan** tetap dicatat lewat aplikasi (menu *Hutang → Bayar Cicilan*) agar porsi pokok dan bunga terhitung.
- Transaksi dari bot bertanda *via Telegram* di kolom Keterangan dan *Telegram: nama* di kolom Dicatat.
- Bila mengubah kode bot: **Terapkan → Kelola deployment → ✎ → Versi baru**. URL tetap sama, jadi tidak perlu `pasangWebhook` ulang.

## F. Bila bot tidak membalas

1. Jalankan **cekWebhook** dan lihat `last_error_message` di log.
2. Pastikan deployment *Jalankan sebagai: Saya* dan akses *Siapa saja*.
3. Pastikan `WEBAPP_URL` adalah URL `/exec` (bukan `/dev`), lalu jalankan **pasangWebhook** lagi.
4. Lihat **Eksekusi** di editor Apps Script untuk pesan error (mis. `SHEET_ID` salah).
