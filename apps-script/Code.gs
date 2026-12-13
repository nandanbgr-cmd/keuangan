/**
 * ==================================================================
 *  KEUANGAN KELUARGA  v1.0
 *  Aplikasi pengelolaan keuangan keluarga (suami, istri, anak-anak)
 *  Google Apps Script (Web App) + Google Sheet sebagai database
 * ==================================================================
 *  Modul:
 *   - Anggota Keluarga   - Penerimaan (gaji suami/istri & penghasilan lain)
 *   - Pengeluaran        - Aset
 *   - Hutang & Cicilan   - Pembayaran cicilan (otomatis tercatat sbg pengeluaran)
 *   - Kategori & Anggaran bulanan   - Pengaturan
 *
 *  Pemasangan singkat (lihat PANDUAN.md untuk detail):
 *   1. Buat Google Sheet baru → Ekstensi → Apps Script
 *   2. Tempel file ini ke Code.gs, buat file HTML bernama "Index"
 *   3. Jalankan fungsi setup() sekali dan izinkan akses
 *   4. Terapkan → Deployment baru → Aplikasi web
 * ==================================================================
 */

const APP = { name: 'Keuangan Keluarga', tz: 'Asia/Jakarta', version: '1.0' };
const KELUARGA = 'Keluarga (Bersama)';
const TAG_CONTOH = '[CONTOH]';

const OPT = {
  peran: ['Suami', 'Istri', 'Anak'],
  ya: ['Ya', 'Tidak'],
  jenisKategori: ['Penerimaan', 'Pengeluaran'],
  kelompokMasuk: ['Gaji & Tunjangan', 'Penghasilan Lain'],
  kelompokKeluar: ['Kebutuhan Pokok', 'Pendidikan Anak', 'Kesehatan', 'Transportasi',
    'Cicilan Hutang', 'Asuransi', 'Rumah Tangga', 'Sosial & Donasi',
    'Gaya Hidup & Hiburan', 'Tabungan & Investasi', 'Lain-lain'],
  metodeTerima: ['Transfer Bank', 'Tunai', 'E-Wallet'],
  metode: ['Transfer', 'Tunai', 'Kartu Debit', 'Kartu Kredit', 'E-Wallet', 'Potong Gaji', 'Autodebet'],
  jenisAset: ['Kas Tunai', 'Rekening Bank', 'Dompet Digital (E-Wallet)', 'Tabungan & Deposito', 'Investasi (Reksa Dana/Saham/SBN)',
    'Emas & Logam Mulia', 'Properti', 'Kendaraan', 'Piutang', 'Barang Berharga', 'Lainnya'],
  jenisHutang: ['KPR (Cicilan Rumah)', 'Kredit Kendaraan', 'Kartu Kredit', 'Pinjaman Bank/Koperasi',
    'Paylater', 'Pinjaman Keluarga', 'Lainnya'],
  statusHutang: ['Aktif', 'Lunas']
};
const ASET_LIKUID = ['Kas Tunai', 'Rekening Bank', 'Dompet Digital (E-Wallet)', 'Tabungan & Deposito', 'Kas & Rekening Bank'];
/** Jenis aset yang berfungsi sebagai "rekening": saldonya bertambah/berkurang otomatis dari transaksi. */
const AKUN_JENIS = ['Kas Tunai', 'Rekening Bank', 'Dompet Digital (E-Wallet)', 'Tabungan & Deposito', 'Kas & Rekening Bank' /* versi lama */];
const KAS_TUNAI = 'Kas Tunai';
const PENYESUAIAN = '(Penyesuaian Saldo)';

/** Definisi kolom setiap sheet. Header di sheet = label. */
const SCHEMA = {
  Anggota: { label: 'Anggota Keluarga', prefix: 'AGT', fields: [
    F('id', 'ID', 'id'),
    F('nama', 'Nama', 'text', { req: 1, list: 1 }),
    F('peran', 'Peran', 'select', { options: OPT.peran, req: 1, list: 1 }),
    F('tglLahir', 'Tanggal Lahir', 'date', { list: 1 }),
    F('pekerjaan', 'Pekerjaan / Sekolah', 'text', { list: 1 }),
    F('aktif', 'Aktif', 'select', { options: OPT.ya, def: 'Ya', list: 1 }),
    F('ket', 'Keterangan', 'text')
  ]},
  Kategori: { label: 'Kategori & Anggaran', prefix: 'KAT', fields: [
    F('id', 'ID', 'id'),
    F('jenis', 'Jenis', 'select', { options: OPT.jenisKategori, req: 1, list: 1 }),
    F('nama', 'Nama Kategori', 'text', { req: 1, list: 1 }),
    F('kelompok', 'Kelompok', 'select', { options: '@kelompok', req: 1, list: 1 }),
    F('anggaran', 'Anggaran / Target Bulanan', 'money', { list: 1, hint: 'Isi 0 bila tidak dianggarkan' }),
    F('ket', 'Keterangan', 'text')
  ]},
  Penerimaan: { label: 'Penerimaan', prefix: 'PNR', fields: [
    F('id', 'ID', 'id'),
    F('tanggal', 'Tanggal', 'date', { req: 1, list: 1 }),
    F('anggota', 'Diterima Oleh', 'select', { options: '@anggota', req: 1, list: 1 }),
    F('kategori', 'Kategori', 'select', { options: '@katMasuk', req: 1, list: 1 }),
    F('uraian', 'Uraian', 'text', { list: 1, ph: 'mis. Gaji Oktober 2026' }),
    F('jumlah', 'Jumlah (Rp)', 'money', { req: 1, list: 1 }),
    F('metode', 'Diterima Secara', 'select', { options: OPT.metodeTerima, def: 'Transfer Bank' }),
    F('rekening', 'Masuk ke Rekening', 'select', { options: '@akun', hint: 'Saldo rekening ini otomatis bertambah' }),
    F('ket', 'Keterangan', 'textarea'),
    F('dicatat', 'Dicatat', 'auto')
  ]},
  Pengeluaran: { label: 'Pengeluaran', prefix: 'PNG', fields: [
    F('id', 'ID', 'id'),
    F('tanggal', 'Tanggal', 'date', { req: 1, list: 1 }),
    F('kategori', 'Kategori', 'select', { options: '@katKeluar', req: 1, list: 1 }),
    F('untuk', 'Untuk', 'select', { options: '@anggotaKeluarga', def: KELUARGA, list: 1 }),
    F('uraian', 'Uraian', 'text', { list: 1, ph: 'mis. Belanja bulanan' }),
    F('jumlah', 'Jumlah (Rp)', 'money', { req: 1, list: 1 }),
    F('metode', 'Metode Bayar', 'select', { options: OPT.metode, def: 'Transfer' }),
    F('akun', 'Dibayar dari Rekening', 'select', { options: '@akun', hint: 'Saldo rekening ini otomatis berkurang' }),
    F('ket', 'Keterangan', 'textarea'),
    F('refHutang', 'Ref Pembayaran Hutang', 'hidden'),
    F('dicatat', 'Dicatat', 'auto')
  ]},
  Aset: { label: 'Aset', prefix: 'AST', fields: [
    F('id', 'ID', 'id'),
    F('nama', 'Nama Aset', 'text', { req: 1, list: 1, ph: 'mis. Rumah Cibubur / Tabungan BRI' }),
    F('jenis', 'Jenis Aset', 'select', { options: OPT.jenisAset, req: 1, list: 1 }),
    F('pemilik', 'Atas Nama', 'select', { options: '@anggotaKeluarga', def: KELUARGA, list: 1 }),
    F('saldoAwal', 'Saldo Awal Rekening (Rp)', 'money', { akun: 1, hint: 'Khusus kas/rekening/e-wallet/tabungan: saldo pada awal Tanggal Saldo Awal (sebelum transaksi hari itu). Setelah itu saldo dihitung otomatis dari transaksi.' }),
    F('tglSaldoAwal', 'Tanggal Saldo Awal', 'date', { akun: 1 }),
    F('tglPerolehan', 'Tanggal Perolehan', 'date'),
    F('nilaiPerolehan', 'Nilai Perolehan (Rp)', 'money', { list: 1 }),
    F('nilaiKini', 'Nilai Saat Ini (Rp)', 'money', { list: 1, nonAkun: 1, hint: 'Perbarui berkala (harga pasar emas, taksiran rumah, kendaraan, dll.). Untuk rekening diisi otomatis.' }),
    F('tglNilai', 'Tanggal Penilaian', 'date', { list: 1 }),
    F('ket', 'Keterangan', 'textarea'),
    F('dicatat', 'Dicatat', 'auto')
  ]},
  Hutang: { label: 'Hutang & Cicilan', prefix: 'HTG', fields: [
    F('id', 'ID', 'id'),
    F('nama', 'Nama Hutang', 'text', { req: 1, list: 1, ph: 'mis. KPR Rumah Cibubur' }),
    F('jenis', 'Jenis Hutang', 'select', { options: OPT.jenisHutang, req: 1, list: 1 }),
    F('kreditur', 'Kreditur / Bank', 'text', { list: 1, ph: 'mis. BTN' }),
    F('atasNama', 'Atas Nama', 'select', { options: '@anggotaKeluarga', def: KELUARGA }),
    F('pokokAwal', 'Plafon / Pokok Awal (Rp)', 'money', { req: 1, list: 1 }),
    F('saldoAwal', 'Sisa Pokok saat Mulai Dicatat (Rp)', 'money', { hint: 'Untuk hutang lama yang sudah berjalan. Kosongkan bila hutang baru.' }),
    F('bunga', 'Bunga per Tahun (%)', 'number', { hint: 'Dipakai untuk memisah porsi pokok & bunga otomatis' }),
    F('tenor', 'Tenor (bulan)', 'number', { list: 1 }),
    F('cicilanKeAwal', 'Cicilan yang Sudah Dibayar sebelum Dicatat (kali)', 'number'),
    F('cicilan', 'Cicilan per Bulan (Rp)', 'money', { req: 1, list: 1 }),
    F('tglMulai', 'Tanggal Akad / Mulai', 'date'),
    F('jatuhTempo', 'Tanggal Jatuh Tempo (1–31)', 'number'),
    F('rekeningBayar', 'Dibayar dari Rekening', 'select', { options: '@akun', hint: 'Rekening tempat cicilan didebet/dibayar; saldonya berkurang setiap pembayaran' }),
    F('autodebet', 'Autodebet Otomatis', 'select', { options: OPT.ya, def: 'Tidak', hint: 'Ya = setiap tanggal jatuh tempo, pembayaran cicilan dicatat otomatis dari rekening di atas' }),
    F('autodebetMulai', 'Autodebet Mulai', 'hidden'),
    F('status', 'Status', 'select', { options: OPT.statusHutang, def: 'Aktif', list: 1 }),
    F('ket', 'Keterangan', 'textarea'),
    F('dicatat', 'Dicatat', 'auto')
  ]},
  Pembayaran: { label: 'Pembayaran Cicilan', prefix: 'BYR', fields: [
    F('id', 'ID', 'id'),
    F('tanggal', 'Tanggal Bayar', 'date', { req: 1, list: 1 }),
    F('hutangId', 'ID Hutang', 'select', { options: '@hutang', req: 1 }),
    F('namaHutang', 'Nama Hutang', 'hidden', { list: 1 }),
    F('jumlah', 'Jumlah Dibayar (Rp)', 'money', { req: 1, list: 1 }),
    F('pokok', 'Porsi Pokok (Rp)', 'money', { list: 1, hint: 'Kosongkan pokok & bunga agar dihitung otomatis dari sisa pokok × bunga' }),
    F('bunga', 'Porsi Bunga (Rp)', 'money', { list: 1 }),
    F('metode', 'Metode Bayar', 'select', { options: OPT.metode, def: 'Autodebet' }),
    F('akun', 'Dibayar dari Rekening', 'select', { options: '@akun' }),
    F('ket', 'Keterangan', 'textarea'),
    F('refPengeluaran', 'Ref Pengeluaran', 'hidden'),
    F('dicatat', 'Dicatat', 'auto')
  ]},
  Transfer: { label: 'Transfer Antar-Rekening', prefix: 'TRF', fields: [
    F('id', 'ID', 'id'),
    F('tanggal', 'Tanggal', 'date', { req: 1, list: 1 }),
    F('dari', 'Dari Rekening', 'select', { options: '@akunPlus', req: 1, list: 1 }),
    F('ke', 'Ke Rekening', 'select', { options: '@akunPlus', req: 1, list: 1 }),
    F('jumlah', 'Jumlah (Rp)', 'money', { req: 1, list: 1 }),
    F('biaya', 'Biaya Admin (Rp)', 'money', { hint: 'Mengurangi saldo rekening asal' }),
    F('uraian', 'Uraian', 'text', { list: 1, ph: 'mis. Tarik tunai ATM / Top up GoPay' }),
    F('dicatat', 'Dicatat', 'auto')
  ]}
};

/** Bila nama berubah, kolom-kolom ini ikut diperbarui. */
const REF_NAMA = {
  Aset: [['Penerimaan', 'rekening'], ['Pengeluaran', 'akun'], ['Pembayaran', 'akun'], ['Transfer', 'dari'], ['Transfer', 'ke']],
  Anggota: [['Penerimaan', 'anggota'], ['Pengeluaran', 'untuk'], ['Aset', 'pemilik'], ['Hutang', 'atasNama']],
  Kategori: [['Penerimaan', 'kategori'], ['Pengeluaran', 'kategori']]
};

const DEFAULT_SETTINGS = [
  ['namaKeluarga', 'Keluarga Kita', 'Nama yang tampil di judul aplikasi'],
  ['batasDSR', 30, 'Batas maksimal rasio cicilan terhadap penghasilan (%)'],
  ['targetDanaDarurat', 6, 'Target dana darurat (kali pengeluaran bulanan)'],
  ['targetTabungan', 20, 'Target rasio menabung dari penghasilan (%)']
];

const DEFAULT_ANGGOTA = [
  ['Suami', 'Suami', '', 'ASN'],
  ['Istri', 'Istri', '', ''],
  ['Anak 1', 'Anak', '', 'Sekolah'],
  ['Anak 2', 'Anak', '', 'Sekolah']
];

const DEFAULT_KATEGORI = [
  ['Penerimaan', 'Gaji Pokok', 'Gaji & Tunjangan'],
  ['Penerimaan', 'Tunjangan Kinerja', 'Gaji & Tunjangan'],
  ['Penerimaan', 'Tunjangan Lainnya', 'Gaji & Tunjangan'],
  ['Penerimaan', 'Uang Makan', 'Gaji & Tunjangan'],
  ['Penerimaan', 'THR & Gaji ke-13', 'Gaji & Tunjangan'],
  ['Penerimaan', 'Honorarium', 'Penghasilan Lain'],
  ['Penerimaan', 'Usaha Sampingan', 'Penghasilan Lain'],
  ['Penerimaan', 'Hasil Investasi', 'Penghasilan Lain'],
  ['Penerimaan', 'Sewa', 'Penghasilan Lain'],
  ['Penerimaan', 'Hadiah / Pemberian', 'Penghasilan Lain'],
  ['Penerimaan', 'Penerimaan Lainnya', 'Penghasilan Lain'],
  ['Pengeluaran', 'Belanja Dapur & Makan', 'Kebutuhan Pokok'],
  ['Pengeluaran', 'Listrik', 'Kebutuhan Pokok'],
  ['Pengeluaran', 'Air (PDAM)', 'Kebutuhan Pokok'],
  ['Pengeluaran', 'Gas', 'Kebutuhan Pokok'],
  ['Pengeluaran', 'Internet & Pulsa', 'Kebutuhan Pokok'],
  ['Pengeluaran', 'SPP / Biaya Sekolah', 'Pendidikan Anak'],
  ['Pengeluaran', 'Les & Ekstrakurikuler', 'Pendidikan Anak'],
  ['Pengeluaran', 'Perlengkapan Sekolah', 'Pendidikan Anak'],
  ['Pengeluaran', 'Uang Saku Anak', 'Pendidikan Anak'],
  ['Pengeluaran', 'Iuran BPJS Kesehatan', 'Kesehatan'],
  ['Pengeluaran', 'Dokter & Obat', 'Kesehatan'],
  ['Pengeluaran', 'BBM', 'Transportasi'],
  ['Pengeluaran', 'Tol, Parkir & Transportasi Umum', 'Transportasi'],
  ['Pengeluaran', 'Servis & Pajak Kendaraan', 'Transportasi'],
  ['Pengeluaran', 'Cicilan Hutang', 'Cicilan Hutang'],
  ['Pengeluaran', 'Premi Asuransi', 'Asuransi'],
  ['Pengeluaran', 'Asisten Rumah Tangga', 'Rumah Tangga'],
  ['Pengeluaran', 'Perawatan & Perbaikan Rumah', 'Rumah Tangga'],
  ['Pengeluaran', 'Iuran Lingkungan / IPL', 'Rumah Tangga'],
  ['Pengeluaran', 'Zakat, Infak & Donasi', 'Sosial & Donasi'],
  ['Pengeluaran', 'Kiriman Orang Tua', 'Sosial & Donasi'],
  ['Pengeluaran', 'Pakaian', 'Gaya Hidup & Hiburan'],
  ['Pengeluaran', 'Makan di Luar', 'Gaya Hidup & Hiburan'],
  ['Pengeluaran', 'Rekreasi & Liburan', 'Gaya Hidup & Hiburan'],
  ['Pengeluaran', 'Langganan Digital', 'Gaya Hidup & Hiburan'],
  ['Pengeluaran', 'Setoran Tabungan', 'Tabungan & Investasi'],
  ['Pengeluaran', 'Tabungan Pendidikan Anak', 'Tabungan & Investasi'],
  ['Pengeluaran', 'Investasi', 'Tabungan & Investasi'],
  ['Pengeluaran', 'Pengeluaran Lainnya', 'Lain-lain']
];

function F(key, label, type, o) { return Object.assign({ key: key, label: label, type: type }, o || {}); }

/* =================================================================
 *  MENU & WEB APP
 * ================================================================= */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('💰 Keuangan Keluarga')
    .addItem('1. Setup / Perbarui Struktur Sheet', 'setup')
    .addItem('2. Buka Aplikasi (Web App)', 'bukaAplikasi')
    .addItem('3. Aktifkan Autodebet Cicilan Otomatis', 'pasangAutodebetHarian')
    .addSeparator()
    .addItem('🔑 Atur PIN Akses Aplikasi', 'aturPin')
    .addItem('🚪 Keluarkan Semua Perangkat', 'keluarkanSemuaPerangkat')
    .addSeparator()
    .addItem('Isi Data Contoh (untuk mencoba)', 'isiDataContoh')
    .addItem('Hapus Data Contoh', 'hapusDataContoh')
    .addToUi();
}

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(APP.name)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .addMetaTag('mobile-web-app-capable', 'yes')
    .addMetaTag('apple-mobile-web-app-capable', 'yes')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function bukaAplikasi() {
  const url = ScriptApp.getService().getUrl();
  const ui = SpreadsheetApp.getUi();
  if (!url) {
    ui.alert('Aplikasi belum di-deploy.\n\nBuka Ekstensi → Apps Script → Terapkan → Deployment baru → Jenis: Aplikasi web.');
    return;
  }
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:Arial;padding:8px">' +
    '<p>Buka aplikasi melalui tautan berikut (bisa disimpan/dibagikan ke pasangan):</p>' +
    '<p><a href="' + url + '" target="_blank" style="font-size:16px">' + url + '</a></p>' +
    '<p style="color:#666;font-size:12px">Tips: di HP, buka tautan lalu pilih "Tambahkan ke Layar Utama".</p></div>'
  ).setWidth(460).setHeight(200);
  ui.showModalDialog(html, APP.name);
}

/* =================================================================
 *  API & LOGIN PIN
 *  Dipakai oleh tampilan di GitHub Pages (fetch → doPost) maupun tampilan
 *  di dalam Apps Script (google.script.run.api). Semua data hanya bisa
 *  diakses dengan token sesi yang didapat dari login PIN.
 * ================================================================= */

const SESI_HARI = 30;            // lama sesi login (hari)
const MAKS_GAGAL = 8;            // percobaan PIN salah sebelum dikunci 15 menit
let PENGGUNA_ = '';              // nama pengguna yang sedang login (untuk kolom "Dicatat")

/** Pintu masuk dari tampilan di dalam Apps Script. */
function api(token, aksi, args) {
  return jalankanApi_({ token: token, action: aksi, args: args });
}

/** Pintu masuk dari tampilan di GitHub Pages (atau situs lain). */
function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = { ok: true, data: jalankanApi_(req) };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function jalankanApi_(req) {
  const aksi = String(req.action || '');
  const args = Array.isArray(req.args) ? req.args : [];
  if (aksi === 'pengguna') return daftarPengguna_();
  if (aksi === 'login') return login_(args[0], args[1]);
  if (aksi === 'logout') { hapusToken_(req.token); return { ok: true }; }
  const sesi = cekToken_(req.token);
  PENGGUNA_ = sesi.nama;
  const AKSI = { getAll: getAll_, saveRecord: saveRecord_, deleteRecord: deleteRecord_, saveSettings: saveSettings_, writeLaporan: writeLaporan_ };
  if (!AKSI[aksi]) throw new Error('Aksi tidak dikenal: ' + aksi);
  return AKSI[aksi].apply(null, args);
}

function pinData_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('PIN_PENGGUNA') || '{}'); } catch (e) { return {}; }
}
function hashPin_(pin) {
  const p = PropertiesService.getScriptProperties();
  let salt = p.getProperty('PIN_SALT');
  if (!salt) { salt = Utilities.getUuid(); p.setProperty('PIN_SALT', salt); }
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + String(pin), Utilities.Charset.UTF_8);
  return b.map(function (x) { return ('0' + (x & 0xff).toString(16)).slice(-2); }).join('');
}

function daftarPengguna_() {
  const nama = Object.keys(pinData_());
  return { nama: nama, app: APP.name, keluarga: getSettings_().namaKeluarga || APP.name, perluSetup: !nama.length };
}

function login_(nama, pin) {
  const cache = CacheService.getScriptCache();
  const gagal = Number(cache.get('LOGIN_GAGAL') || 0);
  if (gagal >= MAKS_GAGAL) throw new Error('Terlalu banyak percobaan PIN salah. Coba lagi dalam 15 menit.');
  const data = pinData_();
  if (!nama || !data[nama] || data[nama] !== hashPin_(pin)) {
    cache.put('LOGIN_GAGAL', String(gagal + 1), 900);
    Utilities.sleep(800);
    throw new Error('Nama atau PIN salah.');
  }
  cache.remove('LOGIN_GAGAL');
  bersihkanToken_();
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const exp = Date.now() + SESI_HARI * 86400000;
  PropertiesService.getScriptProperties().setProperty('TOK_' + token, JSON.stringify({ nama: nama, exp: exp }));
  return { token: token, nama: nama, exp: exp };
}

function cekToken_(token) {
  if (!token || !/^[0-9a-f]{64}$/.test(String(token))) throw new Error('SESI: Silakan masuk dengan PIN.');
  const raw = PropertiesService.getScriptProperties().getProperty('TOK_' + token);
  if (!raw) throw new Error('SESI: Sesi berakhir. Silakan masuk lagi.');
  const s = JSON.parse(raw);
  if (s.exp < Date.now()) { hapusToken_(token); throw new Error('SESI: Sesi berakhir. Silakan masuk lagi.'); }
  if (!pinData_()[s.nama]) { hapusToken_(token); throw new Error('SESI: Akses pengguna ini sudah dicabut.'); }
  return s;
}

function hapusToken_(token) { if (token) PropertiesService.getScriptProperties().deleteProperty('TOK_' + token); }

function bersihkanToken_() {
  const p = PropertiesService.getScriptProperties(), all = p.getProperties(), now = Date.now();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('TOK_') !== 0) return;
    try { if (JSON.parse(all[k]).exp < now) p.deleteProperty(k); } catch (e) { p.deleteProperty(k); }
  });
}

/** Menu: tambah/ubah/hapus PIN untuk satu nama pengguna. */
function aturPin() {
  hanyaDariSheet_();
  const ui = SpreadsheetApp.getUi();
  const data = pinData_();
  const ada = Object.keys(data);
  const r1 = ui.prompt('Atur PIN Akses Aplikasi',
    'Nama pengguna (mis. Suami / Istri / nama Anda).\n' + (ada.length ? 'Sudah terdaftar: ' + ada.join(', ') : 'Belum ada pengguna.'), ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  const nama = r1.getResponseText().trim();
  if (!nama) return ui.alert('Nama tidak boleh kosong.');
  const r2 = ui.prompt('PIN untuk ' + nama, 'Ketik PIN baru (minimal 6 angka).\nKosongkan lalu OK untuk MENGHAPUS akses ' + nama + '.', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  const pin = r2.getResponseText().trim();
  if (!pin) {
    delete data[nama];
    PropertiesService.getScriptProperties().setProperty('PIN_PENGGUNA', JSON.stringify(data));
    return ui.alert('Akses ' + nama + ' dihapus. Perangkat yang memakai nama ini akan keluar otomatis.');
  }
  if (!/^\d{6,12}$/.test(pin)) return ui.alert('PIN harus 6–12 angka.');
  data[nama] = hashPin_(pin);
  PropertiesService.getScriptProperties().setProperty('PIN_PENGGUNA', JSON.stringify(data));
  ui.alert('PIN untuk ' + nama + ' tersimpan.\n\nMasuk di aplikasi dengan memilih nama "' + nama + '" lalu ketik PIN ini.');
}

/** Menu: hapus semua sesi login (mis. HP hilang). */
function keluarkanSemuaPerangkat() {
  hanyaDariSheet_();
  const p = PropertiesService.getScriptProperties(), all = p.getProperties();
  let n = 0;
  Object.keys(all).forEach(function (k) { if (k.indexOf('TOK_') === 0) { p.deleteProperty(k); n++; } });
  toast_(n + ' sesi login dihapus. Semua perangkat harus masuk ulang dengan PIN.');
}

/** Fungsi menu hanya boleh dijalankan dari Google Sheet, bukan dari web oleh tamu anonim. */
function hanyaDariSheet_() {
  let email = '';
  try { email = Session.getActiveUser().getEmail(); } catch (e) { /* abaikan */ }
  if (!email) throw new Error('Fungsi ini hanya bisa dijalankan dari menu Google Sheet.');
}

/* =================================================================
 *  SETUP STRUKTUR
 * ================================================================= */

function setup() {
  hanyaDariSheet_();
  setupStructure_();
  toast_('Struktur sheet siap. Selanjutnya: Terapkan → Deployment baru → Aplikasi web.');
}

function setupStructure_() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SCHEMA).forEach(function (name) {
    const sc = SCHEMA[name];
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const headers = sc.fields.map(function (f) { return f.label; });
    const lastCol = sh.getLastColumn();
    const existing = lastCol > 0 ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
    if (existing.filter(String).length === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else {
      const missing = headers.filter(function (h) { return existing.indexOf(h) < 0; });
      if (missing.length) sh.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
    }
    formatSheet_(sh, sc);
  });

  // Pengaturan
  let st = ss.getSheetByName('Pengaturan');
  if (!st) {
    st = ss.insertSheet('Pengaturan');
    st.getRange(1, 1, 1, 3).setValues([['Kunci', 'Nilai', 'Keterangan']]);
  }
  const have = st.getLastRow() > 1 ? st.getRange(2, 1, st.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
  DEFAULT_SETTINGS.forEach(function (s) { if (have.indexOf(s[0]) < 0) st.appendRow(s); });
  st.getRange(1, 1, 1, 3).setFontWeight('bold').setBackground('#1f3a5f').setFontColor('#ffffff');
  st.setFrozenRows(1);

  // Data awal
  if (sheet_('Anggota').getLastRow() < 2) {
    DEFAULT_ANGGOTA.forEach(function (a) {
      writeRecord_('Anggota', { nama: a[0], peran: a[1], tglLahir: a[2], pekerjaan: a[3], aktif: 'Ya', ket: 'Ubah nama sesuai anggota keluarga' });
    });
  }
  if (sheet_('Kategori').getLastRow() < 2) {
    DEFAULT_KATEGORI.forEach(function (k) {
      writeRecord_('Kategori', { jenis: k[0], nama: k[1], kelompok: k[2], anggaran: 0, ket: '' });
    });
  }

  pastikanKasTunai_();

  // Hapus sheet kosong bawaan
  ['Sheet1', 'Lembar1', 'Lembar 1'].forEach(function (n) {
    const s = ss.getSheetByName(n);
    if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
}

function formatSheet_(sh, sc) {
  const hm = headerMap_(sh);
  const n = hm.headers.length;
  sh.getRange(1, 1, 1, n).setFontWeight('bold').setBackground('#1f3a5f').setFontColor('#ffffff').setWrap(true);
  sh.setFrozenRows(1);
  const rows = Math.max(sh.getMaxRows() - 1, 1);
  sc.fields.forEach(function (f) {
    const i = hm.map[f.label];
    if (i == null) return;
    const rg = sh.getRange(2, i + 1, rows, 1);
    if (f.type === 'money') rg.setNumberFormat('#,##0');
    if (f.type === 'date') rg.setNumberFormat('dd/mm/yyyy');
    if (f.type === 'select' && Array.isArray(f.options)) {
      rg.setDataValidation(SpreadsheetApp.newDataValidation()
        .requireValueInList(f.options, true).setAllowInvalid(true).build());
    }
    if (f.type === 'hidden' || f.key === 'id' || f.type === 'auto') sh.getRange(1, i + 1).setBackground('#6b7c93');
  });
}

/* =================================================================
 *  API UNTUK WEB APP
 * ================================================================= */

function getAll_() {
  const ss = SpreadsheetApp.getActive();
  const needSetup = !ss.getSheetByName('Pengaturan') || Object.keys(SCHEMA).some(function (n) {
    const sh = ss.getSheetByName(n);
    if (!sh) return true;
    const h = headerMap_(sh).map;
    return SCHEMA[n].fields.some(function (f) { return h[f.label] == null; });
  });
  if (needSetup) setupStructure_();
  try { prosesAutodebet_(); } catch (e) { console.error(e); }
  try { sinkronSaldo_(); } catch (e) { console.error(e); }
  let autodebet = [];
  try { autodebet = statusAutodebet_(); } catch (e) { console.error(e); }
  const data = {};
  Object.keys(SCHEMA).forEach(function (n) { data[n] = readRows_(n); });
  let email = PENGGUNA_;
  if (!email) { try { email = Session.getActiveUser().getEmail(); } catch (e) { /* abaikan */ } }
  return {
    app: APP, user: email, keluarga: KELUARGA, settings: getSettings_(),
    schema: SCHEMA, opt: OPT, likuid: ASET_LIKUID, akunJenis: AKUN_JENIS, penyesuaian: PENYESUAIAN, sheetUrl: ss.getUrl(), autodebet: autodebet, data: data
  };
}

function saveRecord_(name, rec) {
  return withLock_(function () {
    if (!SCHEMA[name]) throw new Error('Sheet tidak dikenal: ' + name);
    validate_(SCHEMA[name], rec);
    if (name === 'Pembayaran') {
      savePembayaran_(rec);
    } else {
      if (name === 'Pengeluaran' && rec.id) {
        const old = readRows_('Pengeluaran').filter(function (r) { return r.id === rec.id; })[0];
        if (old && old.refHutang) throw new Error('Pengeluaran ini berasal dari pembayaran cicilan. Ubah melalui menu Hutang.');
      }
      if (name === 'Kategori') cekKategoriGanda_(rec);
      if (name === 'Transfer') cekTransfer_(rec);
      if (name === 'Aset') cekAset_(rec);
      if (name === 'Hutang') siapkanAutodebet_(rec);
      let lama = null;
      if (rec.id && REF_NAMA[name] && 'nama' in rec) {
        lama = readRows_(name).filter(function (r) { return r.id === rec.id; })[0];
      }
      writeRecord_(name, rec);
      if (lama && lama.nama && String(rec.nama).trim() !== lama.nama) gantiNamaRef_(name, lama.nama, String(rec.nama).trim());
    }
    return getAll_();
  });
}

function deleteRecord_(name, id) {
  return withLock_(function () {
    if (!SCHEMA[name]) throw new Error('Sheet tidak dikenal: ' + name);
    if (name === 'Pengeluaran') {
      const r = readRows_('Pengeluaran').filter(function (x) { return x.id === id; })[0];
      if (r && r.refHutang) throw new Error('Pengeluaran ini berasal dari pembayaran cicilan. Hapus melalui menu Hutang → Riwayat.');
    }
    if (name === 'Aset') {
      const a = readRows_('Aset').filter(function (x) { return x.id === id; })[0];
      if (a && AKUN_JENIS.indexOf(a.jenis) >= 0 && dipakaiAkun_(a.nama)) {
        throw new Error('Rekening "' + a.nama + '" sudah dipakai di transaksi. Ubah namanya atau biarkan saja; menghapusnya akan membuat transaksi kehilangan rekening.');
      }
    }
    if (name === 'Hutang') {
      const ada = readRows_('Pembayaran').some(function (b) { return b.hutangId === id; });
      if (ada) throw new Error('Hutang ini sudah memiliki riwayat pembayaran. Ubah statusnya menjadi "Lunas", atau hapus riwayat pembayarannya terlebih dahulu.');
    }
    if (name === 'Pembayaran') {
      const b = readRows_('Pembayaran').filter(function (x) { return x.id === id; })[0];
      if (b) {
        if (b.refPengeluaran) deleteRow_('Pengeluaran', b.refPengeluaran);
        deleteRow_('Pembayaran', id);
        perbaruiStatusHutang_(b.hutangId);
        return getAll_();
      }
    }
    deleteRow_(name, id);
    return getAll_();
  });
}

function saveSettings_(obj) {
  return withLock_(function () {
    const st = SpreadsheetApp.getActive().getSheetByName('Pengaturan');
    const vals = st.getDataRange().getValues();
    Object.keys(obj).forEach(function (k) {
      let found = false;
      for (let i = 1; i < vals.length; i++) {
        if (String(vals[i][0]) === k) { st.getRange(i + 1, 2).setValue(safeText_(obj[k])); found = true; break; }
      }
      if (!found) st.appendRow([k, safeText_(obj[k]), '']);
    });
    return getAll_();
  });
}

/** Menulis laporan tahunan (dihitung di aplikasi) ke sheet "Laporan <tahun>". */
function writeLaporan_(tahun, table) {
  return withLock_(function () {
    const ss = SpreadsheetApp.getActive();
    const nm = 'Laporan ' + tahun;
    let sh = ss.getSheetByName(nm);
    if (sh) sh.clear(); else sh = ss.insertSheet(nm);
    const width = table.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    const rows = table.map(function (r) { const x = r.slice(); while (x.length < width) x.push(''); return x.map(safeText_); });
    sh.getRange(1, 1, rows.length, width).setValues(rows);
    sh.getRange(1, 1, 1, width).setFontWeight('bold').setFontSize(13);
    sh.getRange(3, 1, 1, width).setFontWeight('bold').setBackground('#1f3a5f').setFontColor('#ffffff');
    sh.getRange(4, 2, Math.max(rows.length - 3, 1), width - 1).setNumberFormat('#,##0');
    rows.forEach(function (r, i) {
      if (/^(PENERIMAAN|PENGELUARAN|TOTAL|SURPLUS)/.test(String(r[0]))) sh.getRange(i + 1, 1, 1, width).setFontWeight('bold').setBackground('#e8eef6');
    });
    sh.setFrozenRows(3);
    sh.setFrozenColumns(1);
    sh.autoResizeColumn(1);
    return { sheet: nm, url: ss.getUrl() + '#gid=' + sh.getSheetId() };
  });
}

/* =================================================================
 *  LOGIKA HUTANG & PEMBAYARAN CICILAN
 * ================================================================= */

function savePembayaran_(rec) {
  const hut = readRows_('Hutang').filter(function (h) { return h.id === rec.hutangId; })[0];
  if (!hut) throw new Error('Data hutang tidak ditemukan.');
  const lain = readRows_('Pembayaran').filter(function (b) { return b.hutangId === hut.id && b.id !== rec.id; });
  const saldo = num_(hut.saldoAwal) || num_(hut.pokokAwal);
  const sisa = Math.max(0, saldo - lain.reduce(function (s, b) { return s + num_(b.pokok); }, 0));
  const jml = num_(rec.jumlah);
  let pokok = isBlank_(rec.pokok) ? null : num_(rec.pokok);
  let bunga = isBlank_(rec.bunga) ? null : num_(rec.bunga);
  if (pokok === null && bunga === null) {
    bunga = Math.min(jml, Math.round(sisa * num_(hut.bunga) / 100 / 12));
    pokok = jml - bunga;
  } else if (pokok === null) {
    pokok = jml - bunga;
  } else if (bunga === null) {
    bunga = jml - pokok;
  }
  if (pokok > sisa) { pokok = sisa; bunga = jml - pokok; }
  if (pokok < 0 || bunga < 0) throw new Error('Porsi pokok + bunga tidak boleh melebihi jumlah dibayar.');
  rec.pokok = pokok;
  rec.bunga = bunga;
  rec.namaHutang = hut.nama;
  if (isBlank_(rec.akun) && hut.rekeningBayar) rec.akun = hut.rekeningBayar;

  const ke = num_(hut.cicilanKeAwal) + 1 + lain.filter(function (b) { return String(b.tanggal) <= String(rec.tanggal); }).length;
  ensureKategori_('Pengeluaran', 'Cicilan Hutang', 'Cicilan Hutang');
  if (!rec.id) rec.id = newId_(SCHEMA.Pembayaran.prefix);
  rec.refPengeluaran = writeRecord_('Pengeluaran', {
    id: rec.refPengeluaran || '',
    tanggal: rec.tanggal,
    kategori: 'Cicilan Hutang',
    untuk: hut.atasNama || KELUARGA,
    uraian: 'Cicilan ' + hut.nama + ' ke-' + ke,
    jumlah: jml,
    metode: rec.metode || 'Transfer',
    akun: rec.akun || '',
    ket: rec.ket || '',
    refHutang: rec.id
  });
  writeRecord_('Pembayaran', rec);
  perbaruiStatusHutang_(hut.id);
  return rec.id;
}

function perbaruiStatusHutang_(hutangId) {
  const hut = readRows_('Hutang').filter(function (h) { return h.id === hutangId; })[0];
  if (!hut) return;
  const saldo = num_(hut.saldoAwal) || num_(hut.pokokAwal);
  const paid = readRows_('Pembayaran').filter(function (b) { return b.hutangId === hutangId; })
    .reduce(function (s, b) { return s + num_(b.pokok); }, 0);
  const status = saldo - paid <= 0 ? 'Lunas' : 'Aktif';
  if (status !== hut.status) writeRecord_('Hutang', { id: hutangId, status: status });
}

function ensureKategori_(jenis, nama, kelompok) {
  const ada = readRows_('Kategori').some(function (k) { return k.jenis === jenis && k.nama === nama; });
  if (!ada) writeRecord_('Kategori', { jenis: jenis, nama: nama, kelompok: kelompok, anggaran: 0 });
}

function cekKategoriGanda_(rec) {
  const ganda = readRows_('Kategori').some(function (k) {
    return k.id !== rec.id && k.jenis === rec.jenis && k.nama.toLowerCase() === String(rec.nama).trim().toLowerCase();
  });
  if (ganda) throw new Error('Kategori "' + rec.nama + '" sudah ada.');
}

/* =================================================================
 *  REKENING & SALDO OTOMATIS
 * ================================================================= */

/**
 * Saldo rekening = Saldo Awal + pemasukan ke rekening − pengeluaran dari rekening
 *                  + transfer masuk − transfer keluar − biaya admin
 * (hanya transaksi bertanggal >= Tanggal Saldo Awal).
 */
function hitungSaldo_(aset, masuk, keluar, trf) {
  const akun = {};
  aset.forEach(function (a) {
    if (AKUN_JENIS.indexOf(a.jenis) >= 0 && !isBlank_(a.saldoAwal)) {
      akun[a.nama] = { id: a.id, saldo: num_(a.saldoAwal), mulai: a.tglSaldoAwal || '' };
    }
  });
  const ok = function (nm, tgl) { return nm && akun[nm] && (!akun[nm].mulai || String(tgl) >= akun[nm].mulai); };
  masuk.forEach(function (r) { if (ok(r.rekening, r.tanggal)) akun[r.rekening].saldo += num_(r.jumlah); });
  keluar.forEach(function (r) { if (ok(r.akun, r.tanggal)) akun[r.akun].saldo -= num_(r.jumlah); });
  trf.forEach(function (t) {
    if (ok(t.ke, t.tanggal)) akun[t.ke].saldo += num_(t.jumlah);
    if (ok(t.dari, t.tanggal)) akun[t.dari].saldo -= num_(t.jumlah) + num_(t.biaya);
  });
  return akun;
}

/** Menulis saldo terhitung ke kolom "Nilai Saat Ini" agar sheet Aset & total kekayaan selalu sesuai. */
function sinkronSaldo_() {
  const aset = readRows_('Aset');
  const today = fmt_(new Date(), 'yyyy-MM-dd');
  // migrasi jenis lama "Kas & Rekening Bank" → "Kas Tunai" / "Rekening Bank"
  aset.forEach(function (a) {
    if (a.jenis === 'Kas & Rekening Bank') {
      a.jenis = /tunai|cash|dompet|\bkas\b/i.test(a.nama) ? KAS_TUNAI : 'Rekening Bank';
      writeRecord_('Aset', { id: a.id, jenis: a.jenis });
    }
  });
  // rekening lama yang belum punya saldo awal → pakai nilai saat ini
  aset.forEach(function (a) {
    if (AKUN_JENIS.indexOf(a.jenis) >= 0 && isBlank_(a.saldoAwal) && !isBlank_(a.nilaiKini)) {
      a.saldoAwal = a.nilaiKini; a.tglSaldoAwal = a.tglNilai || today;
      writeRecord_('Aset', { id: a.id, saldoAwal: a.saldoAwal, tglSaldoAwal: a.tglSaldoAwal });
    }
  });
  const s = hitungSaldo_(aset, readRows_('Penerimaan'), readRows_('Pengeluaran'), readRows_('Transfer'));
  aset.forEach(function (a) {
    const x = s[a.nama];
    if (x && x.id === a.id && (a.nilaiKini === '' || num_(a.nilaiKini) !== x.saldo)) {
      writeRecord_('Aset', { id: a.id, nilaiKini: x.saldo, tglNilai: today });
    }
  });
}

/** Memastikan selalu ada akun "Kas Tunai" untuk penerimaan/pengeluaran tunai. */
function pastikanKasTunai_() {
  const ada = readRows_('Aset').some(function (a) { return a.jenis === KAS_TUNAI || (a.jenis === 'Kas & Rekening Bank' && /tunai|cash|dompet/i.test(a.nama)); });
  if (!ada) writeRecord_('Aset', { nama: 'Kas Tunai', jenis: KAS_TUNAI, pemilik: KELUARGA, saldoAwal: 0, tglSaldoAwal: fmt_(new Date(), 'yyyy-MM') + '-01', ket: 'Uang tunai di dompet/rumah. Sesuaikan saldo awalnya.' });
}

function siapkanAutodebet_(rec) {
  const lama = rec.id ? readRows_('Hutang').filter(function (h) { return h.id === rec.id; })[0] : null;
  const ya = rec.autodebet === 'Ya';
  if (ya) {
    if (isBlank_(rec.rekeningBayar) && !(lama && lama.rekeningBayar)) throw new Error('Pilih "Dibayar dari Rekening" untuk autodebet.');
    const jt = 'jatuhTempo' in rec ? rec.jatuhTempo : (lama && lama.jatuhTempo);
    if (isBlank_(jt) || num_(jt) < 1 || num_(jt) > 31) throw new Error('Isi Tanggal Jatuh Tempo (1–31) untuk autodebet.');
    if (!lama || lama.autodebet !== 'Ya') rec.autodebetMulai = fmt_(new Date(), 'yyyy-MM-dd');
  } else if ('autodebet' in rec) {
    rec.autodebetMulai = '';
  }
}

/**
 * Autodebet: untuk hutang aktif ber-autodebet, bila hari ini sudah lewat tanggal jatuh tempo
 * dan bulan ini belum ada pembayaran → catat pembayaran cicilan dari rekening yang ditautkan.
 * Hanya bulan berjalan (tidak mengisi bulan-bulan lalu), dan hanya sejak autodebet diaktifkan.
 */
/**
 * Status autodebet tiap hutang untuk bulan berjalan:
 *  - 'lunasBulanIni' : sudah ada pembayaran bulan ini
 *  - 'tertunda'      : sudah lewat jatuh tempo, tetapi saldo rekening kurang → belum didebet
 *  - 'kurang'        : jatuh tempo ≤ 5 hari lagi dan saldo rekening belum cukup
 *  - 'siap'          : jatuh tempo sudah tiba & saldo cukup → akan dicatat
 *  - 'menunggu'      : belum jatuh tempo, saldo cukup
 */
function statusAutodebet_(saldoMap) {
  const now = new Date(), today = fmt_(now, 'yyyy-MM-dd'), ym = today.slice(0, 7);
  const hari = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const bayar = readRows_('Pembayaran');
  const saldo = saldoMap || hitungSaldo_(readRows_('Aset'), readRows_('Penerimaan'), readRows_('Pengeluaran'), readRows_('Transfer'));
  const out = [];
  readRows_('Hutang').forEach(function (h) {
    if (h.status === 'Lunas' || h.autodebet !== 'Ya' || !h.rekeningBayar || isBlank_(h.jatuhTempo) || !num_(h.cicilan)) return;
    const tglJT = ym + '-' + ('0' + Math.min(num_(h.jatuhTempo), hari)).slice(-2);
    if (h.autodebetMulai && tglJT < h.autodebetMulai) return;
    if (h.tglMulai && tglJT < h.tglMulai) return;
    const ke = num_(h.cicilanKeAwal) + bayar.filter(function (b) { return b.hutangId === h.id; }).length;
    if (num_(h.tenor) && ke >= num_(h.tenor)) return;
    const sudah = bayar.some(function (b) { return b.hutangId === h.id && String(b.tanggal).slice(0, 7) === ym; });
    const s = saldo[h.rekeningBayar];
    const hariLagi = Math.round((new Date(tglJT + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000);
    out.push({ hutangId: h.id, nama: h.nama, rekening: h.rekeningBayar, cicilan: num_(h.cicilan),
      saldo: s ? s.saldo : null /* null = saldo tidak dihitung otomatis */, kekurangan: 0, tglJT: tglJT, hariLagi: hariLagi, sudah: sudah });
  });
  // Beberapa cicilan dari rekening yang sama: yang jatuh tempo lebih dulu "memesan" saldo lebih dulu.
  const pakai = {};
  out.sort(function (a, b) { return a.tglJT < b.tglJT ? -1 : a.tglJT > b.tglJT ? 1 : 0; }).forEach(function (x) {
    if (x.sudah) { x.status = 'lunasBulanIni'; return; }
    const tersedia = x.saldo === null ? Infinity : x.saldo - (pakai[x.rekening] || 0);
    const cukup = tersedia >= x.cicilan;
    x.kekurangan = cukup ? 0 : x.cicilan - Math.max(0, tersedia);
    pakai[x.rekening] = (pakai[x.rekening] || 0) + x.cicilan;
    if (x.hariLagi <= 0) x.status = cukup ? 'siap' : 'tertunda';
    else x.status = !cukup && x.hariLagi <= 5 ? 'kurang' : 'menunggu';
  });
  return out;
}

/**
 * Autodebet: catat pembayaran cicilan yang sudah jatuh tempo HANYA bila saldo rekening cukup.
 * Bila saldo kurang → ditunda (tidak dicatat, saldo tidak minus) dan dicoba lagi pada pemeriksaan
 * berikutnya; setelah saldo diisi, pembayaran dicatat dengan tanggal hari itu (seperti bank).
 */
function prosesAutodebet_() {
  const today = fmt_(new Date(), 'yyyy-MM-dd');
  const saldo = hitungSaldo_(readRows_('Aset'), readRows_('Penerimaan'), readRows_('Pengeluaran'), readRows_('Transfer'));
  const props = PropertiesService.getDocumentProperties();
  let n = 0;
  statusAutodebet_(saldo).forEach(function (x) {
    const kunci = 'ADT_TUNDA_' + x.hutangId + '_' + x.tglJT.slice(0, 7);
    if (x.status === 'tertunda') { props.setProperty(kunci, today); return; }
    if (x.status !== 'siap') return;
    const pernahTunda = props.getProperty(kunci);
    savePembayaran_({ tanggal: pernahTunda ? today : x.tglJT, hutangId: x.hutangId, jumlah: x.cicilan, metode: 'Autodebet', akun: x.rekening,
      ket: 'Autodebet otomatis' + (pernahTunda ? ' (tertunda karena saldo kurang, didebet ' + today + ')' : '') });
    if (pernahTunda) props.deleteProperty(kunci);
    if (saldo[x.rekening]) saldo[x.rekening].saldo -= x.cicilan;
    n++;
  });
  return n;
}

/** Dijalankan pemicu tiap jam (menu 3) agar autodebet tercatat walau aplikasi tidak dibuka. */
function prosesAutodebet() {
  withLock_(function () { prosesAutodebet_(); sinkronSaldo_(); });
}

function pasangAutodebetHarian() {
  hanyaDariSheet_();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'prosesAutodebet') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('prosesAutodebet').timeBased().everyHours(1).create();
  toast_('Autodebet otomatis aktif: diperiksa setiap jam. Bila saldo kurang, autodebet ditunda dan dicoba lagi setelah saldo diisi.');
}

function dipakaiAkun_(nama) {
  return readRows_('Penerimaan').some(function (r) { return r.rekening === nama; }) ||
    readRows_('Pengeluaran').some(function (r) { return r.akun === nama; }) ||
    readRows_('Transfer').some(function (r) { return r.dari === nama || r.ke === nama; });
}

function cekTransfer_(rec) {
  if (rec.dari === rec.ke) throw new Error('Rekening asal dan tujuan tidak boleh sama.');
  if (rec.dari === PENYESUAIAN && rec.ke === PENYESUAIAN) throw new Error('Pilih minimal satu rekening.');
}

function cekAset_(rec) {
  if (AKUN_JENIS.indexOf(rec.jenis) >= 0) {
    if (isBlank_(rec.saldoAwal) && isBlank_(rec.nilaiKini)) throw new Error('Isi Saldo Awal Rekening.');
    if (!isBlank_(rec.saldoAwal) && isBlank_(rec.tglSaldoAwal)) rec.tglSaldoAwal = fmt_(new Date(), 'yyyy-MM-dd');
  } else if ('jenis' in rec && isBlank_(rec.nilaiKini)) {
    throw new Error('Nilai Saat Ini wajib diisi.');
  }
  const ganda = readRows_('Aset').some(function (a) { return a.id !== rec.id && a.nama.toLowerCase() === String(rec.nama || '').trim().toLowerCase(); });
  if (ganda && 'nama' in rec) throw new Error('Nama aset/rekening "' + rec.nama + '" sudah dipakai. Gunakan nama lain.');
}

/** Mengganti nama lama → baru pada kolom referensi (mis. rekening diganti nama). */
function gantiNamaRef_(sumber, lama, baru) {
  (REF_NAMA[sumber] || []).forEach(function (ref) {
    const sh = sheet_(ref[0]), hm = headerMap_(sh);
    const f = SCHEMA[ref[0]].fields.filter(function (x) { return x.key === ref[1]; })[0];
    const ci = hm.map[f.label];
    if (ci == null || sh.getLastRow() < 2) return;
    const rg = sh.getRange(2, ci + 1, sh.getLastRow() - 1, 1);
    const v = rg.getValues();
    let ubah = false;
    v.forEach(function (r) { if (String(r[0]) === lama) { r[0] = baru; ubah = true; } });
    if (ubah) rg.setValues(v);
  });
}

/* =================================================================
 *  DATA CONTOH
 * ================================================================= */

function isiDataContoh() {
  hanyaDariSheet_();
  setupStructure_();
  withLock_(function () {
    const ang = readRows_('Anggota');
    const suami = (ang.filter(function (a) { return a.peran === 'Suami'; })[0] || {}).nama || 'Suami';
    const istri = (ang.filter(function (a) { return a.peran === 'Istri'; })[0] || {}).nama || 'Istri';
    const anak = ang.filter(function (a) { return a.peran === 'Anak'; }).map(function (a) { return a.nama; });
    const T = TAG_CONTOH;
    const now = new Date();
    const tgl = function (mBack, d) {
      const x = new Date(now.getFullYear(), now.getMonth() - mBack, d);
      return Utilities.formatDate(x, APP.tz, 'yyyy-MM-dd');
    };
    writeRecord_('Aset', { nama: 'Rumah Tinggal', jenis: 'Properti', pemilik: KELUARGA, tglPerolehan: tgl(48, 1), nilaiPerolehan: 650000000, nilaiKini: 820000000, tglNilai: tgl(0, 1), ket: T });
    const RS = 'Rekening Payroll Suami', RI = 'Rekening Istri', DT = 'Kas Tunai', TB = 'Tabungan Bersama';
    writeRecord_('Aset', { nama: RS, jenis: 'Rekening Bank', pemilik: suami, saldoAwal: 4500000, tglSaldoAwal: tgl(3, 1), ket: T });
    writeRecord_('Aset', { nama: RI, jenis: 'Rekening Bank', pemilik: istri, saldoAwal: 3200000, tglSaldoAwal: tgl(3, 1), ket: T });
    const kas = readRows_('Aset').filter(function (a) { return a.nama === DT; })[0];
    writeRecord_('Aset', { id: kas ? kas.id : '', nama: DT, jenis: KAS_TUNAI, pemilik: KELUARGA, saldoAwal: 600000, tglSaldoAwal: tgl(3, 1), ket: T });
    writeRecord_('Aset', { nama: 'GoPay', jenis: 'Dompet Digital (E-Wallet)', pemilik: istri, saldoAwal: 150000, tglSaldoAwal: tgl(3, 1), ket: T });
    writeRecord_('Aset', { nama: TB, jenis: 'Tabungan & Deposito', pemilik: KELUARGA, saldoAwal: 35000000, tglSaldoAwal: tgl(3, 1), ket: T });
    writeRecord_('Aset', { nama: 'Emas Antam 25 gr', jenis: 'Emas & Logam Mulia', pemilik: istri, nilaiPerolehan: 25000000, nilaiKini: 38000000, tglNilai: tgl(0, 1), ket: T });
    writeRecord_('Aset', { nama: 'Mobil Keluarga', jenis: 'Kendaraan', pemilik: suami, tglPerolehan: tgl(30, 1), nilaiPerolehan: 230000000, nilaiKini: 165000000, tglNilai: tgl(0, 1), ket: T });

    const kpr = writeRecord_('Hutang', { nama: 'KPR Rumah', jenis: 'KPR (Cicilan Rumah)', kreditur: 'Bank BTN', atasNama: suami, pokokAwal: 520000000, saldoAwal: 455000000, bunga: 7.5, tenor: 180, cicilanKeAwal: 45, cicilan: 4820000, tglMulai: tgl(48, 5), jatuhTempo: 5, rekeningBayar: RS, autodebet: 'Tidak', status: 'Aktif', ket: T });
    const kkb = writeRecord_('Hutang', { nama: 'Kredit Motor', jenis: 'Kredit Kendaraan', kreditur: 'Leasing', atasNama: istri, pokokAwal: 24000000, saldoAwal: 9000000, bunga: 0, tenor: 24, cicilanKeAwal: 15, cicilan: 1000000, tglMulai: tgl(18, 20), jatuhTempo: 20, rekeningBayar: RI, autodebet: 'Tidak', status: 'Aktif', ket: T });

    for (let m = 3; m >= 0; m--) {
      writeRecord_('Penerimaan', { tanggal: tgl(m, 1), anggota: suami, kategori: 'Gaji Pokok', uraian: 'Gaji bulanan', jumlah: 5400000, rekening: RS, ket: T });
      writeRecord_('Penerimaan', { tanggal: tgl(m, 1), anggota: suami, kategori: 'Tunjangan Kinerja', uraian: 'Tukin', jumlah: 6200000, rekening: RS, ket: T });
      writeRecord_('Penerimaan', { tanggal: tgl(m, 1), anggota: istri, kategori: 'Gaji Pokok', uraian: 'Gaji bulanan', jumlah: 6500000, rekening: RI, ket: T });
      if (m % 2 === 0) writeRecord_('Penerimaan', { tanggal: tgl(m, 15), anggota: suami, kategori: 'Honorarium', uraian: 'Honor narasumber', jumlah: 1500000, rekening: RS, ket: T });
      if (m === 1) writeRecord_('Penerimaan', { tanggal: tgl(m, 18), anggota: istri, kategori: 'Usaha Sampingan', uraian: 'Jualan online (tunai)', jumlah: 2300000, metode: 'Tunai', rekening: DT, ket: T });
      writeRecord_('Transfer', { tanggal: tgl(m, 2), dari: RS, ke: DT, jumlah: 4500000, biaya: 0, uraian: 'Tarik tunai ATM ' + T });
      writeRecord_('Transfer', { tanggal: tgl(m, 2), dari: RI, ke: 'GoPay', jumlah: 300000, biaya: 1000, uraian: 'Top up GoPay ' + T });

      const keluar = [
        ['Belanja Dapur & Makan', KELUARGA, 'Belanja bulanan', 3200000 + m * 150000],
        ['Listrik', KELUARGA, 'Token / tagihan PLN', 650000],
        ['Air (PDAM)', KELUARGA, 'Tagihan PDAM', 180000],
        ['Internet & Pulsa', KELUARGA, 'WiFi + pulsa', 450000],
        ['SPP / Biaya Sekolah', anak[0] || KELUARGA, 'SPP', 850000],
        ['SPP / Biaya Sekolah', anak[1] || KELUARGA, 'SPP', 650000],
        ['Les & Ekstrakurikuler', anak[0] || KELUARGA, 'Les bahasa Inggris', 400000],
        ['BBM', suami, 'Bensin', 800000],
        ['Iuran BPJS Kesehatan', KELUARGA, 'Iuran BPJS', 0],
        ['Zakat, Infak & Donasi', KELUARGA, 'Infak bulanan', 500000],
        ['Makan di Luar', KELUARGA, 'Makan keluarga akhir pekan', 600000 + (3 - m) * 100000],
        ['Setoran Tabungan', KELUARGA, 'Autodebet tabungan', 2000000],
        ['Tabungan Pendidikan Anak', KELUARGA, 'Tabungan pendidikan', 1000000]
      ];
      keluar.forEach(function (k, i) {
        if (!k[3]) return;
        const ak = /Belanja|Makan/.test(k[0]) ? DT : /BBM|Internet/.test(k[0]) ? RS : RI;
        writeRecord_('Pengeluaran', { tanggal: tgl(m, 2 + i), kategori: k[0], untuk: k[1], uraian: k[2], jumlah: k[3], metode: ak === DT ? 'Tunai' : 'Transfer', akun: ak, ket: T });
      });
      if (m === 2) writeRecord_('Pengeluaran', { tanggal: tgl(m, 21), kategori: 'Servis & Pajak Kendaraan', untuk: suami, uraian: 'Servis berkala', jumlah: 1250000, metode: 'Kartu Debit', ket: T });
      if (m > 0 || now.getDate() >= 5) savePembayaran_({ tanggal: tgl(m, 5), hutangId: kpr, jumlah: 4820000, metode: 'Autodebet', akun: RS, ket: T });
      if (m > 0) savePembayaran_({ tanggal: tgl(m, 20), hutangId: kkb, jumlah: 1000000, metode: 'Transfer', akun: RI, ket: T });
    }
    // contoh anggaran
    const angg = { 'Belanja Dapur & Makan': 3500000, 'Listrik': 700000, 'Makan di Luar': 600000, 'BBM': 900000, 'SPP / Biaya Sekolah': 1500000, 'Setoran Tabungan': 2000000 };
    readRows_('Kategori').forEach(function (k) {
      if (angg[k.nama] && !num_(k.anggaran)) writeRecord_('Kategori', { id: k.id, anggaran: angg[k.nama] });
    });
  });
  toast_('Data contoh ditambahkan. Semua baris contoh bertanda ' + TAG_CONTOH + ' di kolom Keterangan.');
}

function hapusDataContoh() {
  hanyaDariSheet_();
  withLock_(function () {
    ['Pembayaran', 'Pengeluaran', 'Penerimaan', 'Aset', 'Hutang', 'Transfer'].forEach(function (name) {
      const sh = sheet_(name);
      const hm = headerMap_(sh);
      const ci = hm.map['Keterangan'] != null ? hm.map['Keterangan'] : hm.map['Uraian'];
      if (ci == null || sh.getLastRow() < 2) return;
      const vals = sh.getRange(2, ci + 1, sh.getLastRow() - 1, 1).getValues();
      for (let i = vals.length - 1; i >= 0; i--) {
        if (String(vals[i][0]).indexOf(TAG_CONTOH) >= 0) sh.deleteRow(i + 2);
      }
    });
  });
  toast_('Data contoh telah dihapus.');
}

/* =================================================================
 *  UTILITAS SHEET
 * ================================================================= */

function sheet_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Sheet "' + name + '" belum ada. Jalankan menu Setup.');
  return sh;
}

function headerMap_(sh) {
  const lc = Math.max(sh.getLastColumn(), 1);
  const headers = sh.getRange(1, 1, 1, lc).getValues()[0].map(function (h) { return String(h).trim(); });
  const map = {};
  headers.forEach(function (h, i) { if (h) map[h] = i; });
  return { headers: headers, map: map };
}

function readRows_(name) {
  const sc = SCHEMA[name], sh = sheet_(name);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const hm = headerMap_(sh);
  const vals = sh.getRange(2, 1, last - 1, hm.headers.length).getValues();
  const idCol = hm.map['ID'];
  const out = [], fixIds = [];
  vals.forEach(function (row, r) {
    if (row.every(function (v) { return v === '' || v === null; })) return;
    const o = {};
    sc.fields.forEach(function (f) {
      const i = hm.map[f.label];
      o[f.key] = fromCell_(f, i == null ? '' : row[i]);
    });
    if (!o.id && idCol != null) { o.id = newId_(sc.prefix); fixIds.push([r + 2, o.id]); }
    out.push(o);
  });
  // baris yang diketik langsung di sheet tanpa ID → beri ID otomatis
  fixIds.forEach(function (x) { sh.getRange(x[0], idCol + 1).setValue(x[1]); });
  return out;
}

function writeRecord_(name, rec) {
  const sc = SCHEMA[name], sh = sheet_(name), hm = headerMap_(sh);
  const idCol = hm.map['ID'];
  let rowIdx = -1, row;
  if (rec.id && sh.getLastRow() > 1) {
    const ids = sh.getRange(2, idCol + 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); });
    const i = ids.indexOf(String(rec.id));
    if (i >= 0) rowIdx = i + 2;
  }
  if (rowIdx > 0) {
    row = sh.getRange(rowIdx, 1, 1, hm.headers.length).getValues()[0];
  } else {
    row = hm.headers.map(function () { return ''; });
    rec.id = rec.id || newId_(sc.prefix);
  }
  sc.fields.forEach(function (f) {
    const i = hm.map[f.label];
    if (i == null) return;
    if (f.key === 'id') { row[i] = rec.id; return; }
    if (f.type === 'auto') { if (rowIdx < 0) row[i] = stamp_(); return; }
    if (!(f.key in rec)) {
      if (rowIdx < 0 && f.def !== undefined) row[i] = f.def;
      return;
    }
    row[i] = toCell_(f, rec[f.key]);
  });
  if (rowIdx > 0) sh.getRange(rowIdx, 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);
  return rec.id;
}

function deleteRow_(name, id) {
  const sh = sheet_(name), hm = headerMap_(sh);
  if (sh.getLastRow() < 2) return false;
  const ids = sh.getRange(2, hm.map['ID'] + 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); });
  const i = ids.indexOf(String(id));
  if (i < 0) return false;
  sh.deleteRow(i + 2);
  return true;
}

function getSettings_() {
  const st = SpreadsheetApp.getActive().getSheetByName('Pengaturan');
  const out = {};
  DEFAULT_SETTINGS.forEach(function (s) { out[s[0]] = s[1]; });
  if (!st || st.getLastRow() < 2) return out;
  st.getRange(2, 1, st.getLastRow() - 1, 2).getValues().forEach(function (r) {
    if (r[0] !== '') out[String(r[0])] = r[1] instanceof Date ? fmt_(r[1], 'yyyy-MM-dd') : r[1];
  });
  return out;
}

function validate_(sc, rec) {
  sc.fields.forEach(function (f) {
    if (!f.req || !(f.key in rec) && rec.id) return;
    const v = rec[f.key];
    if (isBlank_(v)) throw new Error(f.label + ' wajib diisi.');
    if (f.type === 'money' && f.key === 'jumlah' && num_(v) <= 0) throw new Error(f.label + ' harus lebih dari 0.');
  });
}

function toCell_(f, v) {
  if (v === null || v === undefined) return '';
  if (f.type === 'date') {
    if (!v) return '';
    const p = String(v).slice(0, 10).split('-');
    if (p.length < 3) return String(v);
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  if (f.type === 'money' || f.type === 'number') {
    if (v === '') return '';
    const n = Number(String(v).replace(',', '.'));
    return isNaN(n) ? '' : n;
  }
  return safeText_(v);
}

function fromCell_(f, v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return fmt_(v, f.type === 'date' ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm');
  if (f.type === 'money' || f.type === 'number') {
    if (v === '') return '';
    const n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'));
    return isNaN(n) ? '' : n;
  }
  if (f.type === 'date' && typeof v === 'number') { // serial date
    return fmt_(new Date(Math.round((v - 25569) * 86400000)), 'yyyy-MM-dd');
  }
  return String(v);
}

function safeText_(v) {
  if (typeof v !== 'string') return v;
  v = v.trim();
  return /^[=+@]/.test(v) ? "'" + v : v;
}

function stamp_() {
  let email = PENGGUNA_;
  if (!email) { try { email = Session.getActiveUser().getEmail(); } catch (e) { /* abaikan */ } }
  return fmt_(new Date(), 'yyyy-MM-dd HH:mm') + (email ? ' · ' + email : '');
}

function newId_(prefix) { return prefix + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase(); }
function fmt_(d, p) { return Utilities.formatDate(d, APP.tz, p); }
function num_(v) { const n = Number(v); return isNaN(n) ? 0 : n; }
function isBlank_(v) { return v === null || v === undefined || String(v).trim() === ''; }

function withLock_(fn) {
  const lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function toast_(msg) {
  try { SpreadsheetApp.getActive().toast(msg, APP.name, 8); } catch (e) { Logger.log(msg); }
}
