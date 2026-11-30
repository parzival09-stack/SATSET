# SATSET

Dashboard mahasiswa: jadwal kuliah, tugas, kalender, dan AI Agent (Premium).

## Struktur
```
index.html      -> kerangka halaman
css/style.css   -> tampilan
js/config.js    -> konfigurasi (URL & kunci publik Supabase, harga Premium)
js/app.js       -> logika aplikasi
assets/         -> logo dan QR pembayaran (qris.jpg)
supabase/       -> kode fungsi server AI dan SQL jatah AI (tanpa rahasia)
```

## Menjalankan di komputer
Buka folder ini di VS Code, pasang ekstensi **Live Server**, lalu klik kanan `index.html` > *Open with Live Server*.

## Keamanan
- `js/config.js` hanya berisi **publishable key** (aman publik).
- JANGAN simpan secret key / service_role key / API key AI di repository ini.

## Status
- [x] Tampilan dashboard
- [x] Login sungguhan (Supabase Auth)
- [x] Data tersimpan per akun (Supabase + RLS)
- [x] Halaman Premium + QR + verifikasi admin
- [x] AI Agent (Gemini lewat Supabase Edge Function `ai-summarize`, jatah harian)
