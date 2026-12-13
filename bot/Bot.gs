/**
 * ==================================================================
 *  BOT TELEGRAM — KEUANGAN KELUARGA  v1.0
 *  Mencatat pemasukan & pengeluaran ke Google Sheet yang sama
 *  dengan aplikasi Keuangan Keluarga, cukup lewat chat Telegram.
 * ==================================================================
 *  PENTING: pasang di PROYEK APPS SCRIPT TERPISAH (script.google.com
 *  → Proyek baru), bukan di proyek aplikasi utama. Bot harus di-deploy
 *  dengan akses "Siapa saja", jadi dipisah agar data aplikasi utama
 *  tidak ikut terbuka.
 *
 *  Contoh pesan:
 *    bensin 50rb
 *    belanja indomaret 235.500 tunai
 *    spp Anak 1 850rb
 *    + gaji 5,4jt
 *    + tukin Istri 6.200.000
 *    makan siang 45rb kemarin
 *    parkir 5rb tgl 3
 *  (beberapa transaksi sekaligus: satu baris satu transaksi)
 * ==================================================================
 */

/* ======== 1. ISI BAGIAN INI ======== */
const CONFIG = {
  TOKEN: 'ISI_TOKEN_DARI_BOTFATHER',            // contoh: 7123456789:AAH...
  SHEET_ID: 'ISI_ID_GOOGLE_SHEET',              // bagian URL sheet: /spreadsheets/d/<ID>/edit
  PIN: '123456',                                // PIN untuk mendaftarkan HP anggota keluarga ke bot
  WEBAPP_URL: 'ISI_URL_WEB_APP_BOT_/exec',      // URL deployment bot ini (langkah 4 panduan)
  JAM_PENGINGAT: 21                             // jam pengingat harian (0–23), dipakai pasangPengingat()
};
/* =================================== */

const TZ = 'Asia/Jakarta';
const AKUN_JENIS = ['Kas Tunai', 'Rekening Bank', 'Dompet Digital (E-Wallet)', 'Tabungan & Deposito', 'Kas & Rekening Bank' /* versi lama */];
function isKas_(a) { return a.jenis === 'Kas Tunai' || (a.jenis === 'Kas & Rekening Bank' && /tunai|cash|dompet/i.test(a.nama)); }
const PENYESUAIAN = '(Penyesuaian Saldo)';
const KATA_UMUM = ['rekening', 'rek', 'tabungan', 'dompet', 'bank', 'kas', 'digital', 'wallet', 'e-wallet', 'keluarga', 'bersama'];
const BERSAMA = 'Keluarga (Bersama)';
const LAINNYA = { Pengeluaran: 'Pengeluaran Lainnya', Penerimaan: 'Penerimaan Lainnya' };
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BLN_P = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/** Kata kunci → kategori (nama harus sama dengan sheet Kategori; yang tidak ada akan dilewati). */
const KATA_KUNCI = {
  Penerimaan: [
    // elemen ke-3 = true → kata kunci "kuat": cukup untuk menebak bahwa ini PEMASUKAN tanpa tanda +
    ['THR & Gaji ke-13', /\b(thr|gaji\s*(ke[-\s]?)?13)\b/, true],
    ['Tunjangan Kinerja', /\b(tukin|tunjangan kinerja|remun)/, true],
    ['Uang Makan', /\buang makan\b/, true],
    ['Gaji Pokok', /\b(gaji|gapok|payroll|gajian)\b/, true],
    ['Tunjangan Lainnya', /\b(tunjangan|tunj)\b/, true],
    ['Honorarium', /\b(honor|honorarium|narasumber|narsum|fee)\b/, true],
    ['Usaha Sampingan', /\b(jualan|usaha|dagang|olshop|penjualan|laku)\b/],
    ['Hasil Investasi', /\b(dividen|kupon|imbal hasil|bagi hasil)\b/, true],
    ['Sewa', /\b(sewa|kontrakan|kos)\b/],
    ['Hadiah / Pemberian', /\b(hadiah|kado|angpao|angpau|amplop|pemberian)\b/]
  ],
  Pengeluaran: [
    ['Cicilan Hutang', /\b(cicilan|angsuran|kpr|leasing)\b/],
    ['BBM', /\b(bensin|bbm|pertalite|pertamax|solar|isi minyak|spbu)\b/],
    ['Tol, Parkir & Transportasi Umum', /\b(tol|e-?toll|parkir|ojek|ojol|gojek|grab(?!food)|gocar|krl|mrt|lrt|busway|transjakarta|kereta|taksi|angkot)\b/],
    ['Servis & Pajak Kendaraan', /\b(servis|service|bengkel|oli|ban|stnk|pajak motor|pajak mobil|cuci mobil|cuci motor)\b/],
    ['Makan di Luar', /\b(makan siang|makan malam|resto|restoran|warteg|kopi|cafe|kafe|jajan|snack|gorengan|martabak|gofood|grabfood|shopeefood|bakso|sate|nasi padang)\b/],
    ['Belanja Dapur & Makan', /\b(belanja|sayur|beras|lauk|indomaret|alfamart|alfa|supermarket|pasar|dapur|galon|minyak goreng|telur|susu)\b/],
    ['Listrik', /\b(listrik|pln|token)\b/],
    ['Air (PDAM)', /\b(pdam|air pam|tagihan air)\b/],
    ['Gas', /\b(gas|elpiji|lpg)\b/],
    ['Internet & Pulsa', /\b(pulsa|kuota|internet|wifi|indihome|biznet|first ?media|paket data)\b/],
    ['SPP / Biaya Sekolah', /\b(spp|uang sekolah|biaya sekolah|uang gedung|daftar ulang)\b/],
    ['Les & Ekstrakurikuler', /\b(les|kursus|ekskul|ekstrakurikuler|bimbel|ngaji|tpa)\b/],
    ['Perlengkapan Sekolah', /\b(buku|seragam|alat tulis|tas sekolah|sepatu sekolah)\b/],
    ['Uang Saku Anak', /\b(uang saku|uang jajan|jajan anak)\b/],
    ['Iuran BPJS Kesehatan', /\b(bpjs)\b/],
    ['Dokter & Obat', /\b(dokter|obat|apotek|apotik|klinik|rumah sakit|rs|puskesmas|vitamin|periksa)\b/],
    ['Premi Asuransi', /\b(asuransi|premi)\b/],
    ['Asisten Rumah Tangga', /\b(art|pembantu|asisten rumah tangga|gaji mbak)\b/],
    ['Iuran Lingkungan / IPL', /\b(ipl|iuran rt|iuran rw|keamanan|satpam|sampah|iuran warga)\b/],
    ['Perawatan & Perbaikan Rumah', /\b(renovasi|tukang|perbaikan rumah|cat rumah|ac|pompa air)\b/],
    ['Zakat, Infak & Donasi', /\b(zakat|infak|infaq|sedekah|donasi|sumbangan|kolekte|perpuluhan)\b/],
    ['Kiriman Orang Tua', /\b(ortu|orang tua|(kirim|ke) (ibu|bapak|mama|papa|mamah|ayah|emak)|mertua)\b/],
    ['Pakaian', /\b(baju|pakaian|celana|sepatu|sandal|kerudung|jilbab|kaos)\b/],
    ['Rekreasi & Liburan', /\b(liburan|wisata|hotel|tiket|rekreasi|nonton|bioskop|piknik)\b/],
    ['Langganan Digital', /\b(netflix|spotify|youtube premium|disney|langganan|icloud|google one|vidio)\b/],
    ['Tabungan Pendidikan Anak', /\b(tabungan pendidikan|dana pendidikan)\b/],
    ['Setoran Tabungan', /\b(tabung|tabungan|nabung|setor tabungan)\b/],
    ['Investasi', /\b(investasi|reksadana|reksa dana|saham|emas|logam mulia|sbn|sbr|ori|deposito)\b/]
  ]
};

/* =================================================================
 *  WEBHOOK
 * ================================================================= */

function doGet() {
  return ContentService.createTextOutput('Bot Keuangan Keluarga aktif.');
}

function doPost(e) {
  try {
    if (!e || !e.parameter || e.parameter.secret !== getSecret_()) return ok_();
    const upd = JSON.parse(e.postData.contents);
    // Telegram bisa mengirim ulang update yang sama → abaikan duplikat
    const cache = CacheService.getScriptCache();
    const key = 'u' + upd.update_id;
    if (cache.get(key)) return ok_();
    cache.put(key, '1', 21600);

    if (upd.message) handleMessage_(upd.message);
    else if (upd.callback_query) handleCallback_(upd.callback_query);
  } catch (err) {
    console.error(err && err.stack || err);
  }
  return ok_();
}

/**
 * Balasan untuk Telegram. HtmlService dipakai (bukan ContentService) karena
 * ContentService di-redirect (HTTP 302) oleh Google dan Telegram menganggapnya gagal.
 */
function ok_() { return HtmlService.createHtmlOutput('ok'); }

/* =================================================================
 *  PESAN MASUK
 * ================================================================= */

function handleMessage_(msg) {
  const chatId = String(msg.chat.id);
  const text = String(msg.text || '').trim();
  if (!text) return send_(chatId, 'Kirim pesan teks, contoh: <code>bensin 50rb</code>');
  const user = getUser_(chatId);
  const cmd = text.split(/\s+/)[0].toLowerCase().replace(/@\w+$/, '');

  if (cmd === '/daftar') return daftar_(chatId, text, msg);
  if (!user) {
    return send_(chatId, '🔒 HP ini belum terdaftar.\n\nKetik:\n<code>/daftar PIN NamaAnda</code>\n\nNama harus sama dengan nama di menu Anggota aplikasi, mis. <code>/daftar 123456 Istri</code>\n\nChat ID: <code>' + chatId + '</code>');
  }
  switch (cmd) {
    case '/start': case '/bantuan': case '/help': return send_(chatId, bantuan_(user));
    case '/ringkasan': case '/bulan': return send_(chatId, ringkasan_());
    case '/saldo': case '/rekening': return send_(chatId, saldo_());
    case '/akun': return pilihAkunDefault_(chatId, user);
    case '/hariini': case '/hari': return send_(chatId, hariIni_());
    case '/batal': case '/undo': return batalTerakhir_(chatId);
    case '/kategori': return send_(chatId, daftarKategori_());
    case '/cicilan': return send_(chatId, cicilan_());
    case '/keluar':
      if (/^\/keluar\s+ya$/i.test(text)) { hapusUser_(chatId); return send_(chatId, '👋 HP ini sudah dikeluarkan dari bot.'); }
      return send_(chatId, 'Keluarkan HP ini dari bot? Ketik <code>/keluar ya</code>');
  }
  if (cmd.charAt(0) === '/') return send_(chatId, 'Perintah tidak dikenal. Ketik /bantuan');

  const lines = text.split(/\n+/).map(function (l) { return l.trim(); }).filter(String);
  const master = master_();
  if (lines.length === 1) {
    const tr = parseTransfer_(lines[0], master, user);
    if (tr) {
      if (tr.error) return send_(chatId, tr.error);
      tr.id = simpanTransfer_(tr, user);
      simpanRiwayat_(chatId, { jenis: 'Transfer', id: tr.id });
      const sd = saldoSemua_();
      return send_(chatId, '⇄ <b>Transfer dicatat</b>\n💰 <b>' + rp_(tr.jumlah) + '</b>\n' + esc_(tr.dari) + ' → ' + esc_(tr.ke) +
        '\n\n💳 Saldo ' + esc_(tr.dari) + ': ' + rp_(sd[tr.dari] || 0) + '\n💳 Saldo ' + esc_(tr.ke) + ': ' + rp_(sd[tr.ke] || 0),
        { inline_keyboard: [[{ text: '↩️ Batalkan', callback_data: 'X|-|' + tr.id }]] });
    }
  }
  const hasil = [], gagal = [];
  lines.forEach(function (line) {
    const t = parseTransaksi_(line, master, user);
    if (!t.jumlah) { gagal.push(line); return; }
    t.id = simpanTransaksi_(t, user);
    simpanRiwayat_(chatId, t);
    hasil.push(t);
  });

  if (!hasil.length) {
    return send_(chatId, '🤔 Nominal tidak terbaca.\nContoh: <code>bensin 50rb</code>, <code>belanja 235.500</code>, <code>+ gaji 5,4jt</code>');
  }
  if (hasil.length === 1) {
    const t = hasil[0];
    return send_(chatId, kartu_(t) + infoAnggaran_(t, master), tombol_(t));
  }
  let out = '✅ <b>' + hasil.length + ' transaksi dicatat</b>\n';
  hasil.forEach(function (t) {
    out += '\n' + (t.jenis === 'Penerimaan' ? '🟢 +' : '🔴 −') + rp_(t.jumlah).replace('Rp ', '') + ' · ' + esc_(t.kategori) + (t.uraian ? ' · ' + esc_(t.uraian) : '') + (t.akun ? ' · 💳 ' + esc_(t.akun) : '');
  });
  if (gagal.length) out += '\n\n⚠️ Tidak terbaca: ' + gagal.map(esc_).join('; ');
  out += '\n\nKetik /batal untuk membatalkan yang terakhir.';
  send_(chatId, out);
}

function handleCallback_(cq) {
  const chatId = String(cq.message.chat.id);
  const msgId = cq.message.message_id;
  if (!getUser_(chatId)) return answer_(cq.id, 'HP belum terdaftar');
  const p = String(cq.data).split('|');
  if (p[0] === 'A') {
    const ak = master_().akun[+p[1]];
    const users = getUsers_();
    if (ak && users[chatId]) { users[chatId].akun = ak.nama; PropertiesService.getScriptProperties().setProperty('USERS', JSON.stringify(users)); }
    answer_(cq.id, ak ? 'Rekening utama: ' + ak.nama : '');
    return edit_(chatId, msgId, '✅ Rekening utama Anda: <b>' + esc_(ak ? ak.nama : '-') + '</b>\nTransaksi tanpa menyebut rekening akan memakai rekening ini.');
  }
  const sheetName = findSheetOfId_(p[2]);
  if (!sheetName) { answer_(cq.id, 'Transaksi tidak ditemukan'); return edit_(chatId, msgId, '⚠️ Transaksi sudah tidak ada (mungkin sudah dihapus).'); }
  const kats = kategoriList_(sheetName);

  if (p[0] === 'R') {
    const aks = master_().akun;
    const rows = [];
    for (let i = 0; i < aks.length; i += 2) rows.push(aks.slice(i, i + 2).map(function (a, j) { return { text: a.nama, callback_data: 'Q|' + (i + j) + '|' + p[2] }; }));
    rows.push([{ text: 'Tanpa rekening', callback_data: 'Q|-1|' + p[2] }, { text: '« Kembali', callback_data: 'B|-|' + p[2] }]);
    answer_(cq.id, '');
    return editMarkup_(chatId, msgId, { inline_keyboard: rows });
  }
  if (p[0] === 'Q') {
    const m = master_(), ak = +p[1] >= 0 ? m.akun[+p[1]].nama : '';
    const t = updateKolom_(sheetName, p[2], sheetName === 'Penerimaan' ? 'Masuk ke Rekening' : 'Dibayar dari Rekening', ak);
    answer_(cq.id, ak ? 'Rekening: ' + ak : 'Tanpa rekening');
    return edit_(chatId, msgId, kartu_(t) + infoAnggaran_(t, m), tombol_(t));
  }
  if (p[0] === 'K') {
    const rows = [];
    for (let i = 0; i < kats.length; i += 2) {
      rows.push(kats.slice(i, i + 2).map(function (k, j) { return { text: k, callback_data: 'S|' + (i + j) + '|' + p[2] }; }));
    }
    rows.push([{ text: '« Kembali', callback_data: 'B|-|' + p[2] }]);
    answer_(cq.id, '');
    return editMarkup_(chatId, msgId, { inline_keyboard: rows });
  }
  if (p[0] === 'S') {
    const kat = kats[+p[1]];
    const t = updateKategori_(sheetName, p[2], kat);
    answer_(cq.id, 'Kategori: ' + kat);
    return edit_(chatId, msgId, kartu_(t) + infoAnggaran_(t, master_()), tombol_(t));
  }
  if (p[0] === 'B') {
    const t = getTransaksi_(sheetName, p[2]);
    answer_(cq.id, '');
    return editMarkup_(chatId, msgId, tombol_(t));
  }
  if (p[0] === 'X') {
    if (sheetName === 'Transfer') { hapusBaris_('Transfer', p[2]); answer_(cq.id, 'Dibatalkan'); return edit_(chatId, msgId, '↩️ Transfer dibatalkan & dihapus.'); }
    const t = getTransaksi_(sheetName, p[2]);
    hapusBaris_(sheetName, p[2]);
    answer_(cq.id, 'Dibatalkan');
    return edit_(chatId, msgId, '↩️ <s>' + esc_(t.kategori + ' · ' + rp_(t.jumlah)) + '</s>\nTransaksi dibatalkan & dihapus dari sheet.');
  }
  answer_(cq.id, '');
}

function tombol_(t) {
  return { inline_keyboard: [[
    { text: '🏷 Kategori', callback_data: 'K|-|' + t.id },
    { text: '💳 Rekening', callback_data: 'R|-|' + t.id },
    { text: '↩️ Batalkan', callback_data: 'X|-|' + t.id }
  ]] };
}

/* =================================================================
 *  PARSER PESAN
 * ================================================================= */

/**
 * Mengubah satu baris teks menjadi transaksi.
 * @return {{jenis, tanggal, kategori, uraian, jumlah, untuk, anggota, metode, catatan}}
 */
function parseTransaksi_(line, master, user) {
  let s = ' ' + line.replace(/\s+/g, ' ').trim() + ' ';
  let jenis = null;

  // 1. Penanda jenis di awal
  const m0 = s.match(/^\s*([+\-−]|masuk|pemasukan|terima|diterima|dapat|in|keluar|pengeluaran|out)\b\s*/i) || s.match(/^\s*([+\-−])\s*/);
  if (m0) {
    jenis = /^(\+|masuk|pemasukan|terima|diterima|dapat|in)$/i.test(m0[1]) ? 'Penerimaan' : 'Pengeluaran';
    s = ' ' + s.slice(m0[0].length) + ' ';
  }

  // 2. Tanggal
  const now = new Date();
  let tgl = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let md;
  if (/\bkemarin\s*lusa\b/i.test(s)) { tgl.setDate(tgl.getDate() - 2); s = s.replace(/\bkemarin\s*lusa\b/i, ' '); }
  else if (/\bkemarin\b/i.test(s)) { tgl.setDate(tgl.getDate() - 1); s = s.replace(/\bkemarin\b/i, ' '); }
  else if ((md = s.match(/\s(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?(?=\s)/))) {
    let y = md[3] ? +md[3] : now.getFullYear(); if (y < 100) y += 2000;
    const d = new Date(y, +md[2] - 1, +md[1]);
    if (!isNaN(d) && +md[2] >= 1 && +md[2] <= 12) { tgl = d; if (!md[3] && tgl > now) tgl.setFullYear(y - 1); s = s.replace(md[0], ' '); }
  } else if ((md = s.match(/\s(?:tgl|tanggal)\.?\s*(\d{1,2})(?=\s)/i))) {
    const d = new Date(now.getFullYear(), now.getMonth(), +md[1]);
    if (d > now) d.setMonth(d.getMonth() - 1);
    tgl = d; s = s.replace(md[0], ' ');
  }

  // 3a. Rekening yang disebut (dicek sebelum nama anggota, mis. "Rekening Istri")
  let akun = cariAkun_(s, master, user);
  if (akun) s = s.replace(akun.re, ' ');

  // 3. Anggota keluarga yang disebut (nama terpanjang dulu)
  let disebut = null;
  master.anggota.slice().sort(function (a, b) { return b.length - a.length; }).some(function (nm) {
    const re = new RegExp('(^|\\s)' + escRe_(nm) + '(?=\\s|$)', 'i');
    if (re.test(s)) { disebut = nm; s = s.replace(re, ' '); return true; }
    return false;
  });

  // 4. Metode bayar
  let metode = '';
  const mm = [['Tunai', /\b(tunai|cash|kes)\b/i], ['Kartu Kredit', /\b(kartu kredit|kk|cc|credit card)\b/i], ['Kartu Debit', /\b(debit|debet)\b/i],
    ['E-Wallet', /\b(qris|gopay|ovo|dana|shopeepay|linkaja|e-?wallet)\b/i], ['Transfer', /\b(transfer|tf|trf|m-?banking)\b/i]];
  mm.some(function (x) { if (x[1].test(s)) { metode = x[0]; s = s.replace(x[1], ' '); return true; } return false; });

  if (!akun) {
    if (metode === 'Tunai') akun = { a: master.akun.filter(isKas_)[0] };
    if (metode === 'E-Wallet') akun = { a: master.akun.filter(function (a) { return a.jenis === 'Dompet Digital (E-Wallet)'; })[0] };
    if (!akun || !akun.a) akun = { a: master.akun.filter(function (a) { return a.nama === user.akun; })[0] };
  }
  const akunNama = akun && akun.a ? akun.a.nama : '';
  if (!metode && akun && akun.a) metode = akun.a.jenis === 'Dompet Digital (E-Wallet)' ? 'E-Wallet' : isKas_(akun.a) ? 'Tunai' : '';

  // 5. Nominal
  const amt = parseNominal_(s);
  if (amt) s = s.replace(amt.raw, ' ');

  // 6. Kategori
  const uraian = s.replace(/\s+/g, ' ').trim();
  const low = ' ' + uraian.toLowerCase() + ' ';
  const cari = function (j, kuatSaja) {
    // a) nama kategori ditulis persis
    const exact = master.kategori[j].slice().sort(function (a, b) { return b.length - a.length; })
      .filter(function (k) { return low.indexOf(' ' + k.toLowerCase() + ' ') >= 0; })[0];
    if (exact && !kuatSaja) return exact;
    // b) kata kunci
    const hit = KATA_KUNCI[j].filter(function (x) { return (!kuatSaja || x[2]) && master.kategori[j].indexOf(x[0]) >= 0 && x[1].test(low); })[0];
    return hit ? hit[0] : null;
  };
  let kategori = null;
  if (jenis) kategori = cari(jenis);
  else {
    const kIn = cari('Penerimaan', true), kOut = cari('Pengeluaran');
    if (kIn && !kOut) { jenis = 'Penerimaan'; kategori = kIn; }
    else { jenis = 'Pengeluaran'; kategori = kOut; }
  }
  if (!kategori) kategori = master.kategori[jenis].indexOf(LAINNYA[jenis]) >= 0 ? LAINNYA[jenis] : (master.kategori[jenis][0] || LAINNYA[jenis]);

  return {
    jenis: jenis,
    tanggal: tgl,
    kategori: kategori,
    uraian: kapital_(uraian),
    jumlah: amt ? amt.value : 0,
    catatan: amt && amt.tebak ? 'dibaca sebagai ribuan' : '',
    untuk: jenis === 'Pengeluaran' ? (disebut || BERSAMA) : '',
    anggota: jenis === 'Penerimaan' ? (disebut || user.nama) : '',
    metode: metode,
    akun: akunNama
  };
}

/** Mencari rekening yang disebut di teks: nama lengkap dulu, lalu kata khas (mis. "BCA", "GoPay"). */
function cariAkun_(s, master, user) {
  const low = ' ' + s.toLowerCase() + ' ';
  const list = master.akun.slice().sort(function (a, b) { return b.nama.length - a.nama.length; });
  for (let i = 0; i < list.length; i++) {
    const re = new RegExp('(^|\\s)' + escRe_(list[i].nama) + '(?=\\s|$)', 'i');
    if (re.test(s)) return { a: list[i], re: re };
  }
  const kand = [];
  list.forEach(function (a) {
    a.nama.toLowerCase().split(/\s+/).forEach(function (tok) {
      if (tok.length < 3 || KATA_UMUM.indexOf(tok) >= 0 || master.anggota.some(function (n) { return n.toLowerCase() === tok; })) return;
      if (low.indexOf(' ' + tok + ' ') >= 0) kand.push({ a: a, re: new RegExp('(^|\\s)' + escRe_(tok) + '(?=\\s|$)', 'i') });
    });
  });
  if (!kand.length) return null;
  const milik = kand.filter(function (k) { return k.a.pemilik === user.nama || k.a.nama.toLowerCase().indexOf(String(user.nama).toLowerCase()) >= 0; });
  return (milik[0] || kand[0]);
}

/** "tarik tunai 500rb", "topup gopay 100rb", "transfer 2jt BCA ke Tabungan Bersama" → transfer antar-rekening. */
function parseTransfer_(line, master, user) {
  const m = line.match(/^\s*(tarik(?:\s+tunai)?|ambil\s+tunai|top\s*-?\s*up|isi\s+saldo|transfer|tf|pindah(?:kan)?|setor(?:\s+tunai)?)\b/i);
  if (!m || !master.akun.length) return null;
  const kata = m[1].toLowerCase();
  let s = ' ' + line.slice(m[0].length) + ' ';
  const amt = parseNominal_(s);
  let dari = null, ke = null;
  const mk = s.match(/\ske\s+(.+)$/i), md = s.match(/\sdari\s+(.+?)(?=\ske\s|$)/i);
  if (mk) { const x = cariAkun_(mk[1], master, user); if (x) ke = x.a; }
  if (md) { const x = cariAkun_(md[1], master, user); if (x) dari = x.a; }
  const sisa = s.replace(mk ? mk[0] : '', ' ').replace(md ? md[0] : '', ' ');
  const lain = cariAkun_(sisa, master, user);
  const tunai = master.akun.filter(isKas_)[0];
  let utama = master.akun.filter(function (a) { return a.nama === user.akun; })[0];
  // bila rekening utama adalah kas tunai, sumber transfer default = rekening bank pertama
  if (!utama || isKas_(utama)) utama = master.akun.filter(function (a) { return !isKas_(a) && /Rekening Bank|Kas & Rekening Bank/.test(a.jenis) && (a.pemilik === user.nama || a.nama.toLowerCase().indexOf(String(user.nama).toLowerCase()) >= 0); })[0] ||
    master.akun.filter(function (a) { return !isKas_(a) && /Rekening Bank|Kas & Rekening Bank/.test(a.jenis); })[0] || utama;
  if (/^(tarik|ambil)/.test(kata)) { ke = ke || tunai; dari = dari || (lain && lain.a !== ke ? lain.a : null) || utama; }
  else if (/^(top|isi)/.test(kata)) { ke = ke || (lain ? lain.a : null); dari = dari || utama; }
  else if (/^setor/.test(kata)) { dari = dari || tunai; ke = ke || (lain && lain.a !== dari ? lain.a : null) || utama; }
  else { // transfer/tf/pindah: hanya bila tujuan adalah rekening sendiri
    if (!ke) return null;
    dari = dari || (lain && lain.a !== ke ? lain.a : null) || utama;
  }
  if (!amt || !amt.value) return { error: '🤔 Nominal transfer tidak terbaca. Contoh: <code>tarik tunai 500rb</code> atau <code>transfer 2jt BCA ke Tabungan Bersama</code>' };
  if (!dari || !ke) return { error: '🤔 Rekening asal/tujuan belum jelas. Contoh: <code>transfer 2jt dari BCA ke Tabungan Bersama</code>' + (utama ? '' : '\nAtau tetapkan rekening utama dengan /akun') };
  if (dari.nama === ke.nama) return { error: 'Rekening asal dan tujuan sama.' };
  const now = new Date();
  return { dari: dari.nama, ke: ke.nama, jumlah: amt.value, tanggal: new Date(now.getFullYear(), now.getMonth(), now.getDate()), uraian: kapital_(m[1].toLowerCase()) };
}

/** Membaca nominal: 50rb, 50k, 1,5jt, 2 juta, 235.500, Rp 25.000, 150000. */
function parseNominal_(s) {
  const re = /(?:^|\s)((?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{1,2})?)\s*(rb|ribu|rbu|k|jt|juta|jeti)?)(?=[\s.,!?]|$)/gi;
  const cands = [];
  let m;
  while ((m = re.exec(s)) !== null) {
    const unit = (m[3] || '').toLowerCase();
    let numStr = m[2];
    let n;
    if (unit && /^\d+[.,]\d{1,2}$/.test(numStr)) n = parseFloat(numStr.replace(',', '.'));
    else n = parseFloat(numStr.replace(/[.,]/g, ''));
    const mult = /^(rb|ribu|rbu|k)$/.test(unit) ? 1e3 : /^(jt|juta|jeti)$/.test(unit) ? 1e6 : 1;
    let v = Math.round(n * mult), tebak = false;
    if (!unit && v > 0 && v < 1000) { v = v * 1000; tebak = true; } // "bensin 50" → 50.000
    cands.push({ raw: m[1], value: v, unit: !!unit || /rp/i.test(m[1]) || /[.,]\d{3}/.test(numStr), tebak: tebak });
  }
  if (!cands.length) return null;
  const pakaiUnit = cands.filter(function (c) { return c.unit; });
  const pool = pakaiUnit.length ? pakaiUnit : cands;
  return pool.sort(function (a, b) { return b.value - a.value; })[0];
}

/* =================================================================
 *  SHEET
 * ================================================================= */

let SS_ = null;
function ss_() { return SS_ || (SS_ = SpreadsheetApp.openById(CONFIG.SHEET_ID)); }

function sheetData_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('Sheet "' + name + '" tidak ditemukan. Pastikan SHEET_ID benar & aplikasi utama sudah di-setup.');
  const v = sh.getDataRange().getValues();
  const head = v[0].map(function (h) { return String(h).trim(); });
  const col = {}; head.forEach(function (h, i) { col[h] = i; });
  return { sh: sh, head: head, col: col, rows: v.slice(1) };
}

function master_() {
  const kat = sheetData_('Kategori'), ang = sheetData_('Anggota');
  const k = { Penerimaan: [], Pengeluaran: [] }, kel = {}, angg = {};
  kat.rows.forEach(function (r) {
    const j = String(r[kat.col['Jenis']]), n = String(r[kat.col['Nama Kategori']]);
    if (k[j] && n) { k[j].push(n); kel[j + '|' + n] = r[kat.col['Kelompok']]; angg[j + '|' + n] = Number(r[kat.col['Anggaran / Target Bulanan']]) || 0; }
  });
  const a = ang.rows.filter(function (r) { return r[ang.col['Nama']] && String(r[ang.col['Aktif']]) !== 'Tidak'; })
    .map(function (r) { return String(r[ang.col['Nama']]); });
  const as = sheetData_('Aset');
  const akun = as.rows.filter(function (r) { return r[as.col['Nama Aset']] && AKUN_JENIS.indexOf(String(r[as.col['Jenis Aset']])) >= 0; })
    .map(function (r) { return { nama: String(r[as.col['Nama Aset']]), jenis: String(r[as.col['Jenis Aset']]), pemilik: String(r[as.col['Atas Nama']] || '') }; });
  return { kategori: k, kelompok: kel, anggaran: angg, anggota: a, akun: akun };
}

function kategoriList_(sheetName) { return master_().kategori[sheetName] || []; }

function simpanTransaksi_(t, user) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = sheetData_(t.jenis);
    const row = d.head.map(function () { return ''; });
    const id = (t.jenis === 'Penerimaan' ? 'PNR-' : 'PNG-') + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
    const set = function (label, v) { if (d.col[label] != null) row[d.col[label]] = v; };
    set('ID', id);
    set('Tanggal', t.tanggal);
    set('Kategori', t.kategori);
    set('Uraian', safe_(t.uraian));
    set('Jumlah (Rp)', t.jumlah);
    set('Keterangan', 'via Telegram');
    set('Dicatat', Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm') + ' · Telegram: ' + user.nama);
    if (t.jenis === 'Penerimaan') {
      set('Diterima Oleh', t.anggota); set('Masuk ke Rekening', t.akun || '');
      set('Diterima Secara', t.metode === 'Tunai' ? 'Tunai' : t.metode === 'E-Wallet' ? 'E-Wallet' : 'Transfer Bank');
    }
    else { set('Untuk', t.untuk); set('Metode Bayar', t.metode || ''); set('Dibayar dari Rekening', t.akun || ''); }
    d.sh.appendRow(row);
    return id;
  } finally { lock.releaseLock(); }
}

function rowIndexOf_(name, id) {
  const d = sheetData_(name);
  for (let i = 0; i < d.rows.length; i++) if (String(d.rows[i][d.col['ID']]) === String(id)) return { d: d, i: i };
  return null;
}

function findSheetOfId_(id) {
  if (/^TRF-/.test(id)) return 'Transfer';
  if (/^PNR-/.test(id)) return 'Penerimaan';
  if (/^PNG-/.test(id)) return 'Pengeluaran';
  return null;
}

function getTransaksi_(name, id) {
  const x = rowIndexOf_(name, id);
  if (!x) return null;
  const r = x.d.rows[x.i], c = x.d.col;
  return {
    id: id, jenis: name, tanggal: r[c['Tanggal']], kategori: r[c['Kategori']], uraian: r[c['Uraian']], jumlah: Number(r[c['Jumlah (Rp)']]) || 0,
    anggota: name === 'Penerimaan' ? r[c['Diterima Oleh']] : '', untuk: name === 'Pengeluaran' ? r[c['Untuk']] : '',
    metode: name === 'Pengeluaran' ? r[c['Metode Bayar']] : '',
    akun: String((name === 'Penerimaan' ? r[c['Masuk ke Rekening']] : r[c['Dibayar dari Rekening']]) || '')
  };
}

function updateKolom_(name, id, label, val) {
  const x = rowIndexOf_(name, id);
  if (!x) throw new Error('Transaksi tidak ditemukan');
  if (x.d.col[label] != null) x.d.sh.getRange(x.i + 2, x.d.col[label] + 1).setValue(val);
  return getTransaksi_(name, id);
}

function simpanTransfer_(t, user) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = sheetData_('Transfer');
    const row = d.head.map(function () { return ''; });
    const id = 'TRF-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
    const set = function (label, v) { if (d.col[label] != null) row[d.col[label]] = v; };
    set('ID', id); set('Tanggal', t.tanggal); set('Dari Rekening', t.dari); set('Ke Rekening', t.ke);
    set('Jumlah (Rp)', t.jumlah); set('Uraian', safe_(t.uraian + ' (via Telegram)'));
    set('Dicatat', Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm') + ' · Telegram: ' + user.nama);
    d.sh.appendRow(row);
    return id;
  } finally { lock.releaseLock(); }
}

/** Saldo semua rekening (rumus sama dengan aplikasi). */
function saldoSemua_() {
  const as = sheetData_('Aset'), pm = sheetData_('Penerimaan'), pk = sheetData_('Pengeluaran');
  let tf = null; try { tf = sheetData_('Transfer'); } catch (e) { tf = null; }
  const akun = {};
  as.rows.forEach(function (r) {
    const nm = String(r[as.col['Nama Aset']] || ''), aw = r[as.col['Saldo Awal Rekening (Rp)']];
    if (!nm || AKUN_JENIS.indexOf(String(r[as.col['Jenis Aset']])) < 0) return;
    if (aw === '' || aw == null) { akun[nm] = { saldo: Number(r[as.col['Nilai Saat Ini (Rp)']]) || 0, manual: true }; return; }
    akun[nm] = { saldo: Number(aw) || 0, mulai: ymd_(r[as.col['Tanggal Saldo Awal']]) };
  });
  const ok = function (nm, tgl) { const a = akun[nm]; return a && !a.manual && (!a.mulai || ymd_(tgl) >= a.mulai); };
  pm.rows.forEach(function (r) { const nm = String(r[pm.col['Masuk ke Rekening']] || ''); if (ok(nm, r[pm.col['Tanggal']])) akun[nm].saldo += Number(r[pm.col['Jumlah (Rp)']]) || 0; });
  pk.rows.forEach(function (r) { const nm = String(r[pk.col['Dibayar dari Rekening']] || ''); if (ok(nm, r[pk.col['Tanggal']])) akun[nm].saldo -= Number(r[pk.col['Jumlah (Rp)']]) || 0; });
  if (tf) tf.rows.forEach(function (r) {
    const j = Number(r[tf.col['Jumlah (Rp)']]) || 0, b = Number(r[tf.col['Biaya Admin (Rp)']]) || 0, tg = r[tf.col['Tanggal']];
    const k = String(r[tf.col['Ke Rekening']] || ''), dr = String(r[tf.col['Dari Rekening']] || '');
    if (ok(k, tg)) akun[k].saldo += j;
    if (ok(dr, tg)) akun[dr].saldo -= j + b;
  });
  const out = {}; Object.keys(akun).forEach(function (k) { out[k] = akun[k].saldo; });
  return out;
}

function saldo_() {
  const sd = saldoSemua_(), ks = Object.keys(sd);
  if (!ks.length) return '💳 Belum ada rekening. Tambahkan di aplikasi: menu Rekening → + Rekening.';
  const tot = ks.reduce(function (s, k) { return s + sd[k]; }, 0);
  return '💳 <b>Saldo Kas & Rekening</b>\n\n' + ks.map(function (k) { return '• ' + esc_(k) + ': <b>' + rp_(sd[k]) + '</b>'; }).join('\n') +
    '\n\n<b>Total: ' + rp_(tot) + '</b>';
}

function pilihAkunDefault_(chatId, user) {
  const aks = master_().akun;
  if (!aks.length) return send_(chatId, 'Belum ada rekening. Tambahkan di aplikasi: menu Rekening → + Rekening.');
  const rows = [];
  for (let i = 0; i < aks.length; i += 2) rows.push(aks.slice(i, i + 2).map(function (a, j) { return { text: (a.nama === user.akun ? '✅ ' : '') + a.nama, callback_data: 'A|' + (i + j) }; }));
  send_(chatId, '💳 Pilih <b>rekening utama</b> Anda.\nTransaksi yang tidak menyebut rekening akan memakai rekening ini.\n\nRekening utama sekarang: <b>' + esc_(user.akun || 'belum ada') + '</b>', { inline_keyboard: rows });
}

function updateKategori_(name, id, kat) {
  const x = rowIndexOf_(name, id);
  if (!x) throw new Error('Transaksi tidak ditemukan');
  x.d.sh.getRange(x.i + 2, x.d.col['Kategori'] + 1).setValue(kat);
  return getTransaksi_(name, id);
}

function hapusBaris_(name, id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const x = rowIndexOf_(name, id);
    if (!x) return false;
    if (name === 'Pengeluaran' && x.d.col['Ref Pembayaran Hutang'] != null && x.d.rows[x.i][x.d.col['Ref Pembayaran Hutang']]) {
      throw new Error('Transaksi cicilan hanya bisa dihapus dari aplikasi (menu Hutang).');
    }
    x.d.sh.deleteRow(x.i + 2);
    return true;
  } finally { lock.releaseLock(); }
}

/* =================================================================
 *  PERINTAH
 * ================================================================= */

function daftar_(chatId, text, msg) {
  const p = text.split(/\s+/);
  const pin = p[1], nama = p.slice(2).join(' ').trim();
  if (pin !== String(CONFIG.PIN)) return send_(chatId, '❌ PIN salah.');
  const ang = master_().anggota;
  const cocok = ang.filter(function (a) { return a.toLowerCase() === nama.toLowerCase(); })[0];
  if (!cocok) return send_(chatId, 'Nama belum cocok. Pilih salah satu nama anggota:\n' + ang.map(function (a) { return '• <code>/daftar ' + esc_(pin) + ' ' + esc_(a) + '</code>'; }).join('\n'));
  const users = getUsers_();
  users[chatId] = { nama: cocok, tg: (msg.from && (msg.from.first_name || msg.from.username)) || '' };
  PropertiesService.getScriptProperties().setProperty('USERS', JSON.stringify(users));
  send_(chatId, '✅ Terdaftar sebagai <b>' + esc_(cocok) + '</b>.\n\n' + bantuan_(users[chatId]));
}

function hapusUser_(chatId) {
  const users = getUsers_();
  delete users[chatId];
  PropertiesService.getScriptProperties().setProperty('USERS', JSON.stringify(users));
  return true;
}

function bantuan_(user) {
  return '👋 Halo <b>' + esc_(user.nama) + '</b>! Cukup ketik transaksi seperti biasa:\n\n' +
    '🔴 <b>Pengeluaran</b>\n<code>bensin 50rb</code>\n<code>belanja indomaret 235.500 tunai</code>\n<code>spp Anak 1 850rb</code>\n<code>makan siang 45rb kemarin</code>\n\n' +
    '🟢 <b>Pemasukan</b> (awali dengan + atau "masuk")\n<code>+ gaji 5,4jt</code>\n<code>+ honor narasumber 1,5jt</code>\n<code>masuk jualan online 300rb</code>\n\n' +
    '💡 Satu pesan boleh berisi beberapa baris = beberapa transaksi.\n' +
    '⇄ <b>Pindah saldo</b>\n<code>tarik tunai 500rb</code>\n<code>topup gopay 100rb</code>\n<code>transfer 2jt BCA ke Tabungan Bersama</code>\n\n' +
    '💳 Sebut nama rekening untuk memilihnya (mis. <code>bensin 50rb gopay</code>). Bila tidak disebut, dipakai rekening utama (/akun).\n' +
    'Tanggal: <code>kemarin</code>, <code>tgl 5</code>, atau <code>05/10</code>. Metode: tunai, qris, debit, kk, transfer.\n\n' +
    '<b>Perintah</b>\n/saldo – saldo semua rekening\n/akun – pilih rekening utama Anda\n/ringkasan – ringkasan bulan ini\n/hariini – transaksi hari ini\n/cicilan – status cicilan bulan ini\n/kategori – daftar kategori\n/batal – batalkan transaksi terakhir Anda';
}

function ringkasan_() {
  const now = new Date(), ym = Utilities.formatDate(now, TZ, 'yyyy-MM');
  const m = master_();
  const ambil = function (name) {
    const d = sheetData_(name);
    return d.rows.filter(function (r) { return isDate_(r[d.col['Tanggal']]) && Utilities.formatDate(r[d.col['Tanggal']], TZ, 'yyyy-MM') === ym; })
      .map(function (r) { return { kat: String(r[d.col['Kategori']]), jml: Number(r[d.col['Jumlah (Rp)']]) || 0 }; });
  };
  const masuk = ambil('Penerimaan'), keluar = ambil('Pengeluaran');
  const tm = jumlah_(masuk), tk = jumlah_(keluar);
  const perKat = {};
  keluar.forEach(function (x) { perKat[x.kat] = (perKat[x.kat] || 0) + x.jml; });
  const top = Object.keys(perKat).sort(function (a, b) { return perKat[b] - perKat[a]; }).slice(0, 6);
  const lewat = Object.keys(perKat).filter(function (k) { const a = m.anggaran['Pengeluaran|' + k]; return a && perKat[k] > a; });
  let out = '📊 <b>Ringkasan ' + BLN_P[now.getMonth()] + ' ' + now.getFullYear() + '</b>\n\n' +
    '🟢 Pemasukan: <b>' + rp_(tm) + '</b>\n🔴 Pengeluaran: <b>' + rp_(tk) + '</b>\n' +
    (tm - tk >= 0 ? '✅ Surplus: <b>' : '⛔ Defisit: <b>') + rp_(Math.abs(tm - tk)) + '</b>\n';
  if (top.length) {
    out += '\n<b>Pengeluaran terbesar</b>\n' + top.map(function (k) {
      const a = m.anggaran['Pengeluaran|' + k];
      return '• ' + esc_(k) + ': ' + rp_(perKat[k]) + (a ? ' <i>(' + Math.round(perKat[k] / a * 100) + '% anggaran)</i>' : '');
    }).join('\n');
  }
  if (lewat.length) out += '\n\n⚠️ Melebihi anggaran: ' + lewat.map(esc_).join(', ');
  return out;
}

function hariIni_() {
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  let out = '📅 <b>Transaksi hari ini</b>\n';
  let tot = { Penerimaan: 0, Pengeluaran: 0 }, ada = false;
  ['Penerimaan', 'Pengeluaran'].forEach(function (name) {
    const d = sheetData_(name);
    d.rows.filter(function (r) { return isDate_(r[d.col['Tanggal']]) && Utilities.formatDate(r[d.col['Tanggal']], TZ, 'yyyy-MM-dd') === today; })
      .forEach(function (r) {
        ada = true;
        const j = Number(r[d.col['Jumlah (Rp)']]) || 0; tot[name] += j;
        out += '\n' + (name === 'Penerimaan' ? '🟢 +' : '🔴 −') + rp_(j).replace('Rp ', '') + ' · ' + esc_(r[d.col['Kategori']]) + (r[d.col['Uraian']] ? ' · ' + esc_(r[d.col['Uraian']]) : '');
      });
  });
  if (!ada) return '📅 Belum ada transaksi hari ini.';
  return out + '\n\nTotal masuk ' + rp_(tot.Penerimaan) + ' · keluar ' + rp_(tot.Pengeluaran);
}

/** Status cicilan bulan ini + kecukupan saldo rekening pembayaran (rumus sama dengan aplikasi). */
function statusCicilan_() {
  const h = sheetData_('Hutang'), b = sheetData_('Pembayaran');
  const now = new Date(), today = Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), ym = today.slice(0, 7);
  const hari = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const sd = saldoSemua_();
  const list = h.rows.filter(function (r) { return r[h.col['ID']] && String(r[h.col['Status']]) !== 'Lunas'; }).map(function (r) {
    const id = String(r[h.col['ID']]);
    const bayar = b.rows.filter(function (x) { return String(x[b.col['ID Hutang']]) === id; });
    const sudah = bayar.some(function (x) { return ymd_(x[b.col['Tanggal Bayar']]).slice(0, 7) === ym; });
    const pokok = Number(r[h.col['Sisa Pokok saat Mulai Dicatat (Rp)']]) || Number(r[h.col['Plafon / Pokok Awal (Rp)']]) || 0;
    const sisa = Math.max(0, pokok - bayar.reduce(function (s, x) { return s + (Number(x[b.col['Porsi Pokok (Rp)']]) || 0); }, 0));
    const jt = Number(r[h.col['Tanggal Jatuh Tempo (1–31)']]) || 0;
    const tglJT = jt ? ym + '-' + ('0' + Math.min(jt, hari)).slice(-2) : '';
    const hariLagi = tglJT ? Math.round((new Date(tglJT + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000) : null;
    const rek = String(r[h.col['Dibayar dari Rekening']] || ''), cic = Number(r[h.col['Cicilan per Bulan (Rp)']]) || 0;
    const sal = rek && sd[rek] !== undefined ? sd[rek] : null;
    return { nama: String(r[h.col['Nama Hutang']]), cicilan: cic, jt: jt, tglJT: tglJT || '9999', hariLagi: hariLagi, sudah: sudah, sisa: sisa,
      rekening: rek, saldo: sal, kurang: 0, autodebet: String(r[h.col['Autodebet Otomatis']] || '') === 'Ya' };
  });
  // cicilan dari rekening yang sama: yang jatuh tempo lebih dulu memakai saldo lebih dulu
  const pakai = {};
  list.sort(function (a, b) { return a.tglJT < b.tglJT ? -1 : a.tglJT > b.tglJT ? 1 : 0; }).forEach(function (x) {
    if (x.sudah || x.saldo === null) return;
    const tersedia = x.saldo - (pakai[x.rekening] || 0);
    x.kurang = Math.max(0, x.cicilan - Math.max(0, tersedia));
    pakai[x.rekening] = (pakai[x.rekening] || 0) + x.cicilan;
  });
  return list;
}

function cicilan_() {
  const list = statusCicilan_();
  if (!list.length) return '🎉 Tidak ada hutang aktif.';
  let out = '💳 <b>Cicilan bulan ini</b>\n';
  list.forEach(function (x) {
    const ikon = x.sudah ? '✅' : x.kurang && x.hariLagi !== null && x.hariLagi <= 0 ? '⛔' : x.kurang ? '⚠️' : '⏳';
    out += '\n' + ikon + ' <b>' + esc_(x.nama) + '</b> ' + rp_(x.cicilan) + (x.jt ? ' · tgl ' + x.jt : '') + (x.autodebet ? ' · autodebet' : '') +
      '\n     sisa pokok ' + rp_(x.sisa) +
      (x.rekening ? '\n     💳 ' + esc_(x.rekening) + (x.saldo !== null ? ' saldo ' + rp_(x.saldo) : '') : '') +
      (x.sudah ? '' : x.kurang ? '\n     <b>kurang ' + rp_(x.kurang) + '</b>' + (x.hariLagi !== null && x.hariLagi <= 0 ? ' — autodebet tertunda' : '') : '\n     <i>belum dibayar</i>');
  });
  return out + '\n\nIsi saldo: <code>transfer 1jt ke NamaRekening</code>. Autodebet dicatat otomatis setelah saldo cukup.';
}

/** Pemicu pagi: kirim peringatan bila saldo rekening tidak cukup untuk cicilan ≤3 hari lagi atau yang tertunda. */
function peringatanCicilan() {
  const masalah = statusCicilan_().filter(function (x) { return !x.sudah && x.kurang > 0 && x.hariLagi !== null && x.hariLagi <= 3; });
  if (!masalah.length) return;
  const isi = '⚠️ <b>Saldo cicilan belum cukup</b>\n' + masalah.map(function (x) {
    return '\n• <b>' + esc_(x.nama) + '</b> ' + rp_(x.cicilan) + ' — ' + (x.hariLagi < 0 ? 'lewat ' + (-x.hariLagi) + ' hari, autodebet tertunda' : x.hariLagi === 0 ? 'jatuh tempo HARI INI' : x.hariLagi + ' hari lagi') +
      '\n   💳 ' + esc_(x.rekening) + ' saldo ' + rp_(x.saldo) + ', kurang <b>' + rp_(x.kurang) + '</b>';
  }).join('') + '\n\nContoh isi saldo: <code>transfer ' + Math.ceil(masalah[0].kurang / 100000) * 100 + 'rb ke ' + esc_(masalah[0].rekening) + '</code>';
  const users = getUsers_();
  Object.keys(users).forEach(function (chatId) { send_(chatId, isi); });
}

function daftarKategori_() {
  const m = master_();
  return '🏷 <b>Kategori Pengeluaran</b>\n' + m.kategori.Pengeluaran.map(esc_).join(', ') +
    '\n\n🏷 <b>Kategori Pemasukan</b>\n' + m.kategori.Penerimaan.map(esc_).join(', ') +
    '\n\nTulis nama kategori persis di pesan bila ingin memilih langsung, mis. <code>Rekreasi & Liburan 400rb</code>';
}

function batalTerakhir_(chatId) {
  const hist = getRiwayat_(chatId);
  while (hist.length) {
    const h = hist.pop();
    if (h.s === 'Transfer') {
      if (!rowIndexOf_('Transfer', h.id)) continue;
      hapusBaris_('Transfer', h.id); setRiwayat_(chatId, hist);
      return send_(chatId, '↩️ Transfer terakhir dibatalkan.');
    }
    const t = getTransaksi_(h.s, h.id);
    if (!t) continue;
    hapusBaris_(h.s, h.id);
    setRiwayat_(chatId, hist);
    return send_(chatId, '↩️ Dibatalkan: ' + esc_(t.kategori) + ' · ' + rp_(t.jumlah) + (t.uraian ? ' · ' + esc_(t.uraian) : ''));
  }
  setRiwayat_(chatId, []);
  send_(chatId, 'Tidak ada transaksi Anda yang bisa dibatalkan.');
}

/* =================================================================
 *  TAMPILAN BALASAN
 * ================================================================= */

function kartu_(t) {
  const masuk = t.jenis === 'Penerimaan';
  const tgl = isDate_(t.tanggal) ? t.tanggal : new Date(t.tanggal);
  return (masuk ? '🟢 <b>Pemasukan dicatat</b>' : '🔴 <b>Pengeluaran dicatat</b>') + '\n' +
    '💰 <b>' + rp_(t.jumlah) + '</b>' + (t.catatan ? ' <i>(' + t.catatan + ')</i>' : '') + '\n' +
    '🏷 ' + esc_(t.kategori) + '\n' +
    (t.uraian ? '📝 ' + esc_(t.uraian) + '\n' : '') +
    '👤 ' + esc_(masuk ? t.anggota : t.untuk) + (!masuk && t.metode ? ' · ' + esc_(t.metode) : '') + '\n' +
    (t.akun ? '💳 ' + esc_(t.akun) + ' · saldo <b>' + rp_(saldoSemua_()[t.akun] || 0) + '</b>\n' : '💳 <i>tanpa rekening</i> (saldo tidak berubah)\n') +
    '📅 ' + tgl.getDate() + ' ' + BLN[tgl.getMonth()] + ' ' + tgl.getFullYear();
}

function infoAnggaran_(t, m) {
  if (t.jenis !== 'Pengeluaran') return '';
  const ang = m.anggaran['Pengeluaran|' + t.kategori];
  if (!ang) return '';
  const d = sheetData_('Pengeluaran');
  const tgl = isDate_(t.tanggal) ? t.tanggal : new Date(t.tanggal);
  const ym = Utilities.formatDate(tgl, TZ, 'yyyy-MM');
  const real = d.rows.filter(function (r) {
    return String(r[d.col['Kategori']]) === t.kategori && isDate_(r[d.col['Tanggal']]) && Utilities.formatDate(r[d.col['Tanggal']], TZ, 'yyyy-MM') === ym;
  }).reduce(function (s, r) { return s + (Number(r[d.col['Jumlah (Rp)']]) || 0); }, 0);
  const pct = Math.round(real / ang * 100);
  const bar = '▓'.repeat(Math.min(10, Math.round(pct / 10))) + '░'.repeat(Math.max(0, 10 - Math.round(pct / 10)));
  return '\n\n' + (pct > 100 ? '⚠️' : '📊') + ' Anggaran ' + esc_(t.kategori) + ' bulan ini\n<code>' + bar + '</code> ' + pct + '%\n' + rp_(real) + ' dari ' + rp_(ang) +
    (pct > 100 ? ' — <b>lewat ' + rp_(real - ang) + '</b>' : ' — sisa ' + rp_(ang - real));
}

/* =================================================================
 *  PENGINGAT HARIAN (opsional)
 * ================================================================= */

function pasangPengingat() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['kirimPengingat', 'peringatanCicilan'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('kirimPengingat').timeBased().everyDays(1).atHour(CONFIG.JAM_PENGINGAT).inTimezone(TZ).create();
  ScriptApp.newTrigger('peringatanCicilan').timeBased().everyDays(1).atHour(7).inTimezone(TZ).create();
  Logger.log('Pengingat malam ±' + CONFIG.JAM_PENGINGAT + '.00 WIB & peringatan saldo cicilan ±07.00 WIB dipasang.');
}

function kirimPengingat() {
  const users = getUsers_();
  const isi = hariIni_();
  Object.keys(users).forEach(function (chatId) {
    send_(chatId, '🌙 <b>Pengingat malam</b>\nSudah dicatat semua pengeluaran hari ini?\n\n' + isi);
  });
}

/* =================================================================
 *  SETUP WEBHOOK
 * ================================================================= */

/** Jalankan sekali setelah deploy (dan setiap kali URL web app berubah). */
function pasangWebhook() {
  if (!/\/exec$/.test(CONFIG.WEBAPP_URL)) throw new Error('Isi CONFIG.WEBAPP_URL dengan URL deployment yang berakhiran /exec');
  const r = tg_('setWebhook', {
    url: CONFIG.WEBAPP_URL + '?secret=' + getSecret_(),
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: true
  });
  tg_('setMyCommands', { commands: [
    { command: 'saldo', description: 'Saldo semua rekening' },
    { command: 'akun', description: 'Pilih rekening utama' },
    { command: 'ringkasan', description: 'Ringkasan keuangan bulan ini' },
    { command: 'hariini', description: 'Transaksi hari ini' },
    { command: 'cicilan', description: 'Status cicilan bulan ini' },
    { command: 'batal', description: 'Batalkan transaksi terakhir' },
    { command: 'kategori', description: 'Daftar kategori' },
    { command: 'bantuan', description: 'Cara pakai' }
  ] });
  Logger.log(JSON.stringify(r));
  Logger.log(JSON.stringify(tg_('getWebhookInfo', {})));
}

/* =================================================================
 *  MODE CADANGAN: POLLING (tanpa webhook)
 *  Pakai hanya bila webhook tetap error. Bot memeriksa pesan baru
 *  setiap 1 menit lewat pemicu waktu, jadi balasan bisa tertunda hingga ±1 menit.
 * ================================================================= */

function aktifkanModePolling() {
  tg_('deleteWebhook', { drop_pending_updates: false });
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'ambilPesan') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('ambilPesan').timeBased().everyMinutes(1).create();
  ambilPesan();
  Logger.log('Mode polling aktif: pesan diperiksa setiap 1 menit.');
}

function matikanModePolling() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'ambilPesan') ScriptApp.deleteTrigger(t); });
  Logger.log('Mode polling dimatikan. Jalankan pasangWebhook untuk kembali ke mode webhook.');
}

function ambilPesan() {
  // Cek sekali lalu selesai (tanpa menunggu), agar total waktu pemicu harian tetap di bawah kuota Apps Script.
  const cache = CacheService.getScriptCache();
  if (cache.get('POLLING')) return;
  cache.put('POLLING', '1', 55);
  try {
    const props = PropertiesService.getScriptProperties();
    const offset = Number(props.getProperty('OFFSET') || 0);
    const r = tg_('getUpdates', { offset: offset, timeout: 0, limit: 50, allowed_updates: ['message', 'callback_query'] });
    if (!r.ok || !r.result) return;
    r.result.forEach(function (upd) {
      props.setProperty('OFFSET', String(upd.update_id + 1));
      try {
        if (upd.message) handleMessage_(upd.message);
        else if (upd.callback_query) handleCallback_(upd.callback_query);
      } catch (err) { console.error(err && err.stack || err); }
    });
  } finally { cache.remove('POLLING'); }
}

/**
 * DIAGNOSA — jalankan fungsi ini bila bot tidak membalas, lalu lihat Log Eksekusi.
 * Memeriksa: token, URL webhook, akses deployment, akses ke Google Sheet, pengguna terdaftar.
 */
function diagnosa() {
  const L = function (ok, msg) { Logger.log((ok ? '✅ ' : '❌ ') + msg); };
  // 1. Token
  const me = tg_('getMe', {});
  L(me.ok, me.ok ? 'Token benar. Bot: @' + me.result.username : 'Token SALAH / tidak valid: ' + JSON.stringify(me));
  if (!me.ok) return;
  // 2. URL deployment di CONFIG
  const urlOk = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(CONFIG.WEBAPP_URL);
  L(urlOk, 'CONFIG.WEBAPP_URL ' + (urlOk ? 'berformat benar (/exec)' : 'TIDAK benar: ' + CONFIG.WEBAPP_URL + ' — harus URL deployment berakhiran /exec'));
  // 3. Webhook di Telegram
  const wi = tg_('getWebhookInfo', {}).result || {};
  const harap = CONFIG.WEBAPP_URL + '?secret=' + getSecret_();
  L(wi.url === harap, wi.url === harap ? 'Webhook Telegram menunjuk ke deployment ini' : 'Webhook menunjuk ke URL lain / kosong → jalankan pasangWebhook. Sekarang: ' + (wi.url || '(kosong)'));
  L(!wi.last_error_message, 'Error terakhir Telegram: ' + (wi.last_error_message || '-') + ' · pesan tertunda: ' + (wi.pending_update_count || 0));
  // 4. Uji panggil deployment seperti Telegram (tanpa login)
  try {
    const r = UrlFetchApp.fetch(harap, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ update_id: 1 }), followRedirects: false, muteHttpExceptions: true });
    const code = r.getResponseCode(), loc = String((r.getHeaders() || {}).Location || (r.getHeaders() || {}).location || '');
    if (code === 200) L(true, 'Deployment bisa diakses Telegram (HTTP 200).');
    else if (code === 302 && /accounts\.google\.com|ServiceLogin/i.test(loc)) L(false, 'Deployment MEMINTA LOGIN → Telegram tidak bisa masuk. Ubah akses deployment menjadi "Siapa saja" (Anyone), BUKAN "Siapa saja yang memiliki Akun Google".');
    else if (code === 302) L(true, 'Deployment terjangkau (HTTP 302 ke googleusercontent). doPost tetap berjalan; bila Telegram tetap error, pakai aktifkanModePolling.');
    else L(false, 'Deployment membalas HTTP ' + code + '. Pastikan sudah Terapkan → Kelola deployment → Versi baru, dan "Jalankan sebagai: Saya".');
  } catch (e) { L(false, 'Gagal memanggil deployment: ' + e); }
  // 5. Google Sheet
  try {
    const nm = ss_().getSheets().map(function (x) { return x.getName(); });
    const kurang = ['Anggota', 'Kategori', 'Penerimaan', 'Pengeluaran', 'Aset'].filter(function (x) { return nm.indexOf(x) < 0; });
    L(!kurang.length, kurang.length ? 'Sheet belum lengkap: ' + kurang.join(', ') + ' → buka aplikasi utama sekali / jalankan setup' : 'Google Sheet terbaca: ' + ss_().getName());
  } catch (e) { L(false, 'SHEET_ID salah atau tidak punya akses: ' + e.message); }
  // 6. Pengguna
  const u = getUsers_();
  L(Object.keys(u).length > 0, Object.keys(u).length + ' HP terdaftar: ' + Object.keys(u).map(function (k) { return u[k].nama; }).join(', ') + (Object.keys(u).length ? '' : ' → kirim /daftar PIN Nama ke bot'));
  // 7. Mode polling aktif?
  const poll = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'ambilPesan'; });
  if (poll) L(!wi.url, 'Mode polling AKTIF' + (wi.url ? ' bersamaan dengan webhook → bentrok. Jalankan matikanModePolling atau hapusWebhook.' : ''));
}

function cekWebhook() { Logger.log(JSON.stringify(tg_('getWebhookInfo', {}), null, 2)); }
function hapusWebhook() { Logger.log(JSON.stringify(tg_('deleteWebhook', {}))); }
function lihatPenggunaTerdaftar() { Logger.log(JSON.stringify(getUsers_(), null, 2)); }

/* =================================================================
 *  UTILITAS
 * ================================================================= */

function getSecret_() {
  const p = PropertiesService.getScriptProperties();
  let s = p.getProperty('SECRET');
  if (!s) { s = Utilities.getUuid().replace(/-/g, ''); p.setProperty('SECRET', s); }
  return s;
}
function getUsers_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('USERS') || '{}'); } catch (e) { return {}; } }
function getUser_(chatId) { return getUsers_()[chatId] || null; }
function getRiwayat_(chatId) { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('H_' + chatId) || '[]'); } catch (e) { return []; } }
function setRiwayat_(chatId, h) { PropertiesService.getScriptProperties().setProperty('H_' + chatId, JSON.stringify(h.slice(-20))); }
function simpanRiwayat_(chatId, t) { const h = getRiwayat_(chatId); h.push({ s: t.jenis, id: t.id }); setRiwayat_(chatId, h); }

function tg_(method, payload) {
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + CONFIG.TOKEN + '/' + method, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true
  });
  try { return JSON.parse(res.getContentText()); } catch (e) { return { ok: false, raw: res.getContentText() }; }
}
function send_(chatId, text, markup) {
  const p = { chat_id: chatId, text: text, parse_mode: 'HTML', disable_web_page_preview: true };
  if (markup) p.reply_markup = markup;
  return tg_('sendMessage', p);
}
function edit_(chatId, msgId, text, markup) {
  const p = { chat_id: chatId, message_id: msgId, text: text, parse_mode: 'HTML' };
  if (markup) p.reply_markup = markup;
  return tg_('editMessageText', p);
}
function editMarkup_(chatId, msgId, markup) { return tg_('editMessageReplyMarkup', { chat_id: chatId, message_id: msgId, reply_markup: markup }); }
function answer_(id, text) { return tg_('answerCallbackQuery', { callback_query_id: id, text: text || '' }); }

function isDate_(v) { return v && typeof v.getFullYear === 'function'; }
function ymd_(v) { return isDate_(v) ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : String(v || '').slice(0, 10); }
function rp_(n) { n = Number(n) || 0; return 'Rp ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function jumlah_(a) { return a.reduce(function (s, x) { return s + x.jml; }, 0); }
function esc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function escRe_(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function safe_(s) { s = String(s || ''); return /^[=+@\-]/.test(s) ? "'" + s : s; }
function kapital_(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
