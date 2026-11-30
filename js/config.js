// ============================================================
// KONFIGURASI SATSET
// Kunci di bawah ini ("publishable key") MEMANG publik dan aman
// ada di GitHub, karena data dilindungi aturan RLS di Supabase.
//
// JANGAN PERNAH menaruh "secret key" / "service_role key" /
// API key AI di file ini atau di mana pun di repository.
// ============================================================
window.SATSET_CONFIG = {
  SUPABASE_URL: 'https://qmpkkbywpkrsklloilzr.supabase.co',
  SUPABASE_KEY: 'sb_publishable_bTPKPsp0sC1rK01WWSiRrg_LXGW2hg6',

  // Paket Premium (ubah harga/label di sini).
  // Catatan: lama aktif (hari) dihitung di database oleh fungsi approve_payment,
  // jadi "hari" di bawah harus sama dengan di SQL (mingguan = 7, bulanan = 30).
  PLANS: [
    { id: 'mingguan', nama: 'Mingguan', hari: 7,  harga: 5000,  label: '' },
    { id: 'bulanan',  nama: 'Bulanan',  hari: 30, harga: 15000, label: 'Paling hemat' }
  ],

  // QR pembayaran
  QR_IMAGE: 'assets/qris.jpg',   // gambar QR DANA kelompokmu (dipakai jika QRIS dinamis dimatikan)

  // QRIS dinamis: nominal otomatis terisi saat QR dipindai.
  // QRIS_STATIS = teks isi QRIS statis kelompokmu. Kalau QR di assets/qris.jpg diganti, teks ini ikut diganti.
  // Jika aplikasi pembayaran tidak mendukung, ubah QRIS_DINAMIS menjadi false (kembali ke gambar QR biasa).
  QRIS_DINAMIS: true,
  QRIS_STATIS: '00020101021126570011ID.DANA.WWW011893600915303726713902090372671390303UMI51440014ID.CO.QRIS.WWW0215ID10266460159600303UMI5204899953033605802ID5925VITARA | JASA EDIT VIDEO,6005Depok61051641763043329',

  // true = nominal ditambah dua angka unik (11-99) agar admin mudah mencocokkan pembayaran
  KODE_UNIK: false
};
