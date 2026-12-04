// ============================================================
// SATSET - logika aplikasi (terhubung ke Supabase)
// ============================================================
const CFG = window.SATSET_CONFIG;

// Satu sumber logo (favicon) dipakai semua <img data-logo>
const logoSrc = document.querySelector('link[rel="icon"]').href;
document.querySelectorAll('img[data-logo]').forEach(img => { img.src = logoSrc; });

// ---------- Helper ----------
const pad2 = n => String(n).padStart(2, '0');
const toISO = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseISO = str => { const [y, m, d] = str.split('-').map(Number); return new Date(y, m - 1, d); };
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const rupiah = n => 'Rp ' + Number(n).toLocaleString('id-ID');
const fmtTanggal = iso => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
const $ = id => document.getElementById(id);

// Cegah teks dari pengguna dianggap kode HTML
const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const namaBulan = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];
const URUT_HARI = { Senin: 1, Selasa: 2, Rabu: 3, Kamis: 4, Jumat: 5, Sabtu: 6, Minggu: 7 };

// ---------- State ----------
const state = {
  uid: null,
  email: '',
  profile: null,          // { email, premium_until, is_admin }
  lastPayment: null,      // pembayaran terakhir milik akun ini
  ai: null,               // { used, limit, premium } jatah AI hari ini
  jadwal: [],
  tugas: [],
  penting: [],
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth()
};

let sb = null; // klien Supabase

// Notifikasi kecil (toast)
let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}
function fillEmpty(id, msg) {
  const el = $(id);
  if (!el.children.length) el.innerHTML = `<p class="empty">${msg}</p>`;
}

// ============================================================
// LOGIN / DAFTAR (Supabase Auth)
// ============================================================
const loginView = $('login-view');
const appView = $('app-view');
const loginForm = $('login-form');
const loginMsg = $('login-msg');

function showMsg(text) {
  loginMsg.textContent = text;
  loginMsg.style.display = 'block';
}
function shakeLogin() {
  loginForm.classList.remove('shake');
  void loginForm.offsetWidth;
  loginForm.classList.add('shake');
}
function setBusy(busy) {
  $('btn-masuk').disabled = busy;
  $('btn-daftar').disabled = busy;
  $('btn-google').disabled = busy;
}
function pesanError(err) {
  const m = String(err && err.message || '').toLowerCase();
  if (m.includes('invalid login')) return 'Email atau password salah.';
  if (m.includes('already registered')) return 'Email ini sudah terdaftar. Tekan “Masuk”.';
  if (m.includes('at least')) return 'Password minimal 6 karakter.';
  if (m.includes('rate limit')) return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  if (m.includes('not confirmed')) return 'Email belum dikonfirmasi.';
  if (m.includes('invalid') && m.includes('email')) return 'Format email tidak valid.';
  if (m.includes('provider') && m.includes('not enabled')) return 'Login Google belum aktif.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Tidak bisa terhubung. Periksa koneksi internet.';
  return err.message || 'Terjadi kesalahan. Coba lagi.';
}

function showLogin() {
  $('boot').style.display = 'none';
  appView.style.display = 'none';
  loginView.style.display = 'grid';
  loginMsg.style.display = 'none';
  $('login-password').value = '';
}

function showApp() {
  $('boot').style.display = 'none';
  if (loginView.style.display !== 'none') {
    loginView.classList.add('leaving');
    setTimeout(() => {
      loginView.style.display = 'none';
      loginView.classList.remove('leaving');
      appView.style.display = 'grid';
      window.scrollTo(0, 0);
    }, 280);
  } else {
    appView.style.display = 'grid';
  }
}

function resetState() {
  state.uid = null; state.email = ''; state.profile = null; state.lastPayment = null; state.ai = null;
  state.jadwal = []; state.tugas = []; state.penting = [];

  $('ai-output').classList.remove('show');
  $('ai-quota').textContent = '';
  $('form-ai').style.display = '';
  $('ai-lock').style.display = 'none';
}

async function route(session, baru = false) {
  if (session && session.user) {
    if (state.uid === session.user.id) return; // sudah masuk, abaikan
    await enterApp(session.user, baru);
  } else {
    resetState();
    showLogin();
  }
}

async function enterApp(user, baru = false) {
  state.uid = user.id;
  state.email = user.email || '';
  const initial = (state.email[0] || 'M').toUpperCase();
  $('user-avatar').textContent = initial;
  $('user-avatar-top').textContent = initial;
  $('active-user-side').textContent = state.email;
  $('acc-main-avatar').textContent = initial;
  $('acc-main-email').textContent = state.email;
  await loadAll();
  showApp();
  if (baru) toast(`Selamat datang, ${state.email.split('@')[0]}! 👋`);
  setTimeout(() => cekPengingat(), 700); // tunggu animasi masuk selesai
}

loginForm.addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('login-email').value.trim();
  const pass = $('login-password').value;
  if (pass.length < 6) { showMsg('Password minimal 6 karakter.'); shakeLogin(); return; }
  setBusy(true);
  const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
  setBusy(false);
  if (error) { showMsg(pesanError(error)); shakeLogin(); return; }
  route(data.session, true);
});

$('btn-daftar').addEventListener('click', async () => {
  const email = $('login-email').value.trim();
  const pass = $('login-password').value;
  if (!email || pass.length < 6) {
    showMsg('Isi email valid dan password minimal 6 karakter untuk mendaftar.');
    shakeLogin();
    return;
  }
  setBusy(true);
  const { data, error } = await sb.auth.signUp({ email, password: pass });
  setBusy(false);
  if (error) { showMsg(pesanError(error)); shakeLogin(); return; }
  if (data.session) route(data.session, true);
  else showMsg('Akun dibuat. Cek email untuk konfirmasi, lalu tekan “Masuk”.');
});

// Masuk dengan Google (Supabase mengurus alihan ke Google lalu kembali ke halaman ini)
$('btn-google').addEventListener('click', async () => {
  setBusy(true);
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + window.location.pathname }
  });
  // Jika berhasil, browser langsung pindah ke Google; tombol baru aktif lagi bila gagal
  if (error) { setBusy(false); showMsg(pesanError(error)); shakeLogin(); }
});

// Jika pengguna menekan Back dari halaman Google, browser bisa memulihkan halaman ini
// dari cache dengan tombol masih terkunci. Buka kuncinya supaya bisa dipakai lagi.
window.addEventListener('pageshow', e => { if (e.persisted) setBusy(false); });

// Jika login Google dibatalkan/ditolak, Google mengembalikan pesan lewat alamat halaman
function bacaErrorOAuth() {
  const gabung = window.location.hash.replace(/^#/, '') + '&' + window.location.search.replace(/^\?/, '');
  const p = new URLSearchParams(gabung);
  if (!p.get('error')) return '';
  history.replaceState(null, '', window.location.pathname);
  if (p.get('error') === 'access_denied') return 'Login dengan Google dibatalkan.';
  return 'Login dengan Google gagal. Coba lagi, atau masuk dengan email dan password.';
}

$('btn-logout').addEventListener('click', async () => {
  await sb.auth.signOut();
  route(null);
});

// ============================================================
// MEMUAT DATA DARI DATABASE
// ============================================================
async function loadAll() {
  const [, jd, tg, pt] = await Promise.all([
    muatStatusPremium(),
    sb.from('jadwal').select('*').order('created_at'),
    sb.from('tugas').select('*').order('deadline'),
    sb.from('penting').select('*').order('tanggal')
  ]);
  const err = jd.error || tg.error || pt.error;
  if (err) toast('Gagal memuat data: ' + err.message);
  state.jadwal = jd.data || [];
  state.tugas = tg.data || [];
  state.penting = pt.data || [];
  renderJadwal();
  renderTugas();
  renderKalender();
  renderPremium();
  loadAdmin();
  muatKuotaAI();
}

// ============================================================
// RINGKASAN
// ============================================================
function renderSummary() {
  const hour = new Date().getHours();
  $('greet').textContent =
    hour < 11 ? 'Selamat pagi!' : hour < 15 ? 'Selamat siang!' : hour < 18 ? 'Selamat sore!' : 'Selamat malam!';
  $('chip-today').textContent = '📆 ' +
    new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const aktif = state.tugas.filter(t => !t.done).sort((a, b) => a.deadline.localeCompare(b.deadline));
  $('hero-task-count').textContent = `${aktif.length} tugas`;
  $('chip-kelas').textContent = `📚 ${state.jadwal.length} kelas`;
  $('chip-deadline').textContent = aktif.length
    ? `⏰ Deadline terdekat: ${aktif[0].deadline}`
    : `🎉 Semua tugas beres!`;

  document.querySelectorAll('.n-tugas').forEach(label => {
    let badge = label.querySelector('.badge');
    if (!aktif.length) { if (badge) badge.remove(); return; }
    if (!badge) { badge = document.createElement('b'); badge.className = 'badge'; label.appendChild(badge); }
    if (badge.textContent !== String(aktif.length)) {
      badge.textContent = aktif.length;
      badge.style.animation = 'none'; void badge.offsetWidth; badge.style.animation = '';
    }
  });
}

// ============================================================
// JADWAL
// ============================================================
function renderJadwal() {
  const container = $('list-jadwal');
  const urut = [...state.jadwal].sort((a, b) =>
    (URUT_HARI[a.hari] || 9) - (URUT_HARI[b.hari] || 9) || (a.mulai || '').localeCompare(b.mulai || ''));
  container.innerHTML = urut.map((item, idx) => `
    <article class="item" style="--i:${idx}">
      <span class="pill">${esc(item.hari)}</span>
      <h3>${esc(item.matkul)}</h3>
      <p>${esc(item.mulai)}–${esc(item.selesai)} · ${esc(item.ruang) || '-'}</p>
      <button class="x" title="Hapus" onclick="hapusJadwal(${Number(item.id)})">✕</button>
    </article>
  `).join('');
  renderSummary();
  fillEmpty('list-jadwal', 'Belum ada kelas. Tekan “Tambah kelas” untuk mulai.');
}

window.hapusJadwal = async function (id) {
  const { error } = await sb.from('jadwal').delete().eq('id', id);
  if (error) return toast('Gagal menghapus: ' + error.message);
  state.jadwal = state.jadwal.filter(j => j.id !== id);
  renderJadwal();
};

$('form-jadwal').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  const btn = e.submitter;
  const fd = new FormData(form);
  if (btn) btn.disabled = true;
  const { data, error } = await sb.from('jadwal').insert({
    matkul: fd.get('matkul'),
    hari: fd.get('hari'),
    mulai: fd.get('jam_mulai'),
    selesai: fd.get('jam_selesai'),
    ruang: fd.get('ruang')
  }).select().single();
  if (btn) btn.disabled = false;
  if (error) return toast('Gagal menyimpan: ' + error.message);
  state.jadwal.push(data);
  form.reset();
  form.closest('details').open = false;
  toast('Kelas tersimpan ✓');
  renderJadwal();
});

// ============================================================
// TUGAS
// ============================================================
function renderTugas() {
  const container = $('list-tugas');
  const today = startOfToday();

  container.innerHTML = state.tugas.map((t, idx) => {
    const diffDays = Math.round((parseISO(t.deadline) - today) / 86400000);
    const labelWaktu = diffDays < 0 ? 'lewat' : (diffDays === 0 ? 'hari ini' : `${diffDays} hari`);
    const isHot = !t.done && diffDays <= 1;
    const id = Number(t.id);

    return `
      <article class="item ${t.done ? 'done' : ''}" style="--i:${idx}">
        <span class="pill ${isHot ? 'hot' : ''}">${esc(t.deadline)} · ${labelWaktu}</span>
        <h3>${esc(t.judul)}</h3>
        <p>${esc(t.matkul)}</p>
        <div>
          <button class="btn sm" onclick="toggleTugas(${id})">${t.done ? 'Batal' : 'Selesai ✓'}</button>
        </div>
        <button class="x" title="Hapus" onclick="hapusTugas(${id})">✕</button>
      </article>
    `;
  }).join('');
  renderSummary();
  renderKalender();
  fillEmpty('list-tugas', 'Belum ada tugas. Santai dulu, atau tambah satu.');
}

window.toggleTugas = async function (id) {
  const item = state.tugas.find(t => t.id === id);
  if (!item) return;
  const done = !item.done;
  const { error } = await sb.from('tugas').update({ done }).eq('id', id);
  if (error) return toast('Gagal memperbarui: ' + error.message);
  item.done = done;
  if (done) toast('Mantap, tugas selesai! 🎉');
  renderTugas();
};

window.hapusTugas = async function (id) {
  const { error } = await sb.from('tugas').delete().eq('id', id);
  if (error) return toast('Gagal menghapus: ' + error.message);
  state.tugas = state.tugas.filter(t => t.id !== id);
  renderTugas();
};

$('form-tugas').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  const btn = e.submitter;
  const fd = new FormData(form);
  if (btn) btn.disabled = true;
  const { data, error } = await sb.from('tugas').insert({
    judul: fd.get('judul'),
    matkul: fd.get('matkul'),
    deadline: fd.get('deadline')
  }).select().single();
  if (btn) btn.disabled = false;
  if (error) return toast('Gagal menyimpan: ' + error.message);
  state.tugas.push(data);
  form.reset();
  form.closest('details').open = false;
  toast('Tugas tersimpan ✓');
  renderTugas();
});

// ============================================================
// KALENDER & HARI PENTING
// ============================================================
function renderKalender() {
  const y = state.calYear;
  const m = state.calMonth;
  $('cal-title').textContent = `${namaBulan[m]} ${y}`;

  const firstDay = new Date(y, m, 1).getDay();
  const startOffset = firstDay === 0 ? 6 : firstDay - 1;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const prevMonthDays = new Date(y, m, 0).getDate();

  let html = '<b>Sen</b><b>Sel</b><b>Rab</b><b>Kam</b><b>Jum</b><b>Sab</b><b>Min</b>';

  for (let i = startOffset - 1; i >= 0; i--) {
    html += `<div class="day off"><span>${prevMonthDays - i}</span></div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${y}-${pad2(m + 1)}-${pad2(d)}`;
    const isToday = dateStr === toISO(new Date()) ? 'today' : '';

    const tugasHariIni = state.tugas
      .filter(t => t.deadline === dateStr)
      .map(t => `<em class="tag tugas" title="${esc(t.judul)}">${esc(t.judul)}</em>`)
      .join('');

    const pentingHariIni = state.penting
      .filter(p => p.tanggal === dateStr)
      .map(p => `<em class="tag penting" title="${esc(p.judul)}">${esc(p.judul)}</em>`)
      .join('');

    html += `<div class="day ${isToday}"><span>${d}</span>${tugasHariIni}${pentingHariIni}</div>`;
  }

  const totalCells = startOffset + daysInMonth;
  const nextCells = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);
  for (let n = 1; n <= nextCells; n++) {
    html += `<div class="day off"><span>${n}</span></div>`;
  }

  $('cal-grid').innerHTML = html;

  $('list-penting').innerHTML = state.penting.map(p => `
    <article class="item">
      <span class="pill">${esc(p.tanggal)}</span>
      <h3>${esc(p.judul)}</h3>
      <button class="x" title="Hapus" onclick="hapusPenting(${Number(p.id)})">✕</button>
    </article>
  `).join('');
  fillEmpty('list-penting', 'Belum ada hari penting yang ditandai.');
}

window.hapusPenting = async function (id) {
  const { error } = await sb.from('penting').delete().eq('id', id);
  if (error) return toast('Gagal menghapus: ' + error.message);
  state.penting = state.penting.filter(p => p.id !== id);
  renderKalender();
};

$('prev-month').addEventListener('click', () => {
  state.calMonth--;
  if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
  renderKalender();
});

$('next-month').addEventListener('click', () => {
  state.calMonth++;
  if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
  renderKalender();
});

$('form-penting').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  const btn = e.submitter;
  const fd = new FormData(form);
  if (btn) btn.disabled = true;
  const { data, error } = await sb.from('penting').insert({
    judul: fd.get('judul'),
    tanggal: fd.get('tanggal')
  }).select().single();
  if (btn) btn.disabled = false;
  if (error) return toast('Gagal menyimpan: ' + error.message);
  state.penting.push(data);
  form.reset();
  form.closest('details').open = false;
  toast('Hari penting ditandai ⭐');
  renderKalender();
});

// ============================================================
// TEMA TERANG / GELAP
// ============================================================
const btnLight = $('btn-light');
const btnDark = $('btn-dark');

function setTheme(theme, simpan = true) {
  document.documentElement.setAttribute('data-theme', theme);
  btnLight.classList.toggle('ghost', theme !== 'light');
  btnDark.classList.toggle('ghost', theme !== 'dark');
  if (simpan) {
    try { localStorage.setItem('satset-theme', theme); } catch (e) {}
  }
}

btnLight.addEventListener('click', () => setTheme('light'));
btnDark.addEventListener('click', () => setTheme('dark'));

// Pakai tema yang tersimpan (tetap sama setelah refresh)
try {
  setTheme(localStorage.getItem('satset-theme') === 'dark' ? 'dark' : 'light', false);
} catch (e) {
  setTheme('light', false);
}

// ============================================================
// PREMIUM & PEMBAYARAN QR
// ============================================================
const isPremium = () =>
  !!(state.profile && state.profile.premium_until && new Date(state.profile.premium_until) > new Date());
const menungguVerifikasi = () => !!(state.lastPayment && state.lastPayment.status === 'pending');

async function muatStatusPremium() {
  const [pf, pay] = await Promise.all([
    sb.from('profiles').select('email, premium_until, is_admin').eq('id', state.uid).maybeSingle(),
    sb.from('payments').select('*').eq('user_id', state.uid)
      .order('created_at', { ascending: false }).limit(1)
  ]);
  state.profile = pf.data || state.profile || { premium_until: null, is_admin: false };
  state.lastPayment = (pay.data && pay.data[0]) || null;
}

function renderPremium() {
  const aktif = isPremium();
  const menunggu = menungguVerifikasi();
  $('acc-main-status').textContent = aktif ? 'Premium ⭐' : (menunggu ? 'Menunggu ⏳' : 'Gratis');
  $('prem-status').textContent = menunggu
    ? '⏳ Pembayaran sedang diverifikasi admin.'
    : aktif
      ? `Premium aktif sampai ${fmtTanggal(state.profile.premium_until)}.`
      : 'Paket Gratis: 3 jatah AI per hari. Upgrade Premium untuk 30 jatah per hari.'; // samakan dengan LIMIT_FREE/LIMIT_PREMIUM di index.ts
  $('btn-premium').textContent = menunggu ? 'Lihat status' : (aktif ? 'Perpanjang Premium' : 'Upgrade Premium');
  $('card-admin').style.display = state.profile && state.profile.is_admin ? 'grid' : 'none';
}

const kunciStatus = () =>
  `${isPremium()}|${state.lastPayment ? state.lastPayment.id + state.lastPayment.status : ''}`;

async function refreshProfile() {
  if (!state.uid) return;
  const was = isPremium();
  const sebelum = kunciStatus();
  await muatStatusPremium();
  renderPremium();
  if (!was && isPremium()) { toast('Premium aktif! 🎉 Jatah AI-mu bertambah.'); muatKuotaAI(); }
  if (dlg.open && kunciStatus() !== sebelum) bukaSeksiStatus();
}

// ---------- Kotak Premium ----------
const dlg = $('dlg-premium');
let pilihPlan = CFG.PLANS[0].id;
let tagihan = 0;

function tampilSeksi(nama) {
  ['prem-active', 'prem-pending', 'prem-plan', 'prem-pay', 'prem-proof']
    .forEach(id => { $(id).hidden = id !== nama; });
}

function renderPlanList() {
  $('plan-list').innerHTML = CFG.PLANS.map(p => `
    <label class="plan ${p.id === pilihPlan ? 'on' : ''}">
      <input type="radio" name="plan" value="${esc(p.id)}" ${p.id === pilihPlan ? 'checked' : ''}>
      <span class="plan-main"><b>${esc(p.nama)}</b><span>${Number(p.hari)} hari</span></span>
      <span class="plan-price">${rupiah(p.harga)}</span>
      ${p.label ? `<em class="plan-tag">${esc(p.label)}</em>` : ''}
    </label>
  `).join('');
}

function bukaPilihPaket() {
  renderPlanList();
  tampilSeksi('prem-plan');
}

// Pilih tampilan sesuai status terkini
function bukaSeksiStatus() {
  const last = state.lastPayment;
  if (menungguVerifikasi()) {
    const p = CFG.PLANS.find(x => x.id === last.plan);
    $('prem-pending-text').textContent =
      `${p ? 'Paket ' + p.nama + ' · ' : ''}${rupiah(last.amount)} · dikirim ${fmtTanggal(last.created_at)}`;
    tampilSeksi('prem-pending');
  } else if (isPremium()) {
    $('prem-active-text').textContent = `✅ Premium aktif sampai ${fmtTanggal(state.profile.premium_until)}.`;
    tampilSeksi('prem-active');
  } else {
    $('prem-reject').hidden = !(last && last.status === 'rejected');
    bukaPilihPaket();
  }
}

async function openPremium() {
  tampilSeksi(null);
  if (!dlg.open) dlg.showModal();
  await refreshProfile();
  bukaSeksiStatus();
}

$('btn-premium').addEventListener('click', openPremium);
$('btn-ai-upgrade').addEventListener('click', openPremium);
$('dlg-close').addEventListener('click', () => dlg.close());
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

$('btn-extend').addEventListener('click', () => {
  $('prem-reject').hidden = true;
  bukaPilihPaket();
});

$('plan-list').addEventListener('change', e => {
  if (e.target.name === 'plan') { pilihPlan = e.target.value; renderPlanList(); }
});

// Tampilkan QR: QRIS dinamis (nominal terisi otomatis) atau gambar QR biasa
function tampilQr() {
  const img = $('qr-img');
  const dl = $('qr-download');
  let sumber = CFG.QR_IMAGE;
  let nama = 'QR-SATSET.' + (CFG.QR_IMAGE.split('.').pop() || 'jpg');
  let dinamis = false;
  if (CFG.QRIS_DINAMIS && CFG.QRIS_STATIS && window.SatsetQRIS) {
    try {
      const teks = SatsetQRIS.qrisDinamis(CFG.QRIS_STATIS, tagihan);
      sumber = SatsetQRIS.qrKeDataUrl(teks, 'M', 640);
      nama = `QR-SATSET-${tagihan}.png`;
      dinamis = true;
    } catch (err) {
      console.error('QRIS dinamis gagal, memakai QR biasa:', err);
    }
  }
  img.src = sumber;
  dl.href = sumber;
  dl.setAttribute('download', nama);
  $('pay-hint').textContent = dinamis
    ? 'Nominal terisi otomatis saat QR dipindai. Jika di aplikasi pembayaranmu belum terisi, ketik tepat sesuai angka di atas.'
    : 'Bayar tepat sesuai nominal di atas, lalu simpan bukti pembayarannya untuk diunggah di langkah berikut.';
}

// Langkah 1 -> 2: tampilkan nominal dan QR
$('btn-lanjut').addEventListener('click', () => {
  const p = CFG.PLANS.find(x => x.id === pilihPlan) || CFG.PLANS[0];
  // kode unik (opsional) supaya admin mudah mencocokkan di riwayat DANA
  tagihan = p.harga + (CFG.KODE_UNIK ? 11 + Math.floor(Math.random() * 89) : 0);
  $('pay-plan').textContent = `Paket ${p.nama} · ${p.hari} hari`;
  $('pay-amount').textContent = rupiah(tagihan);
  tampilQr();
  tampilSeksi('prem-pay');
});

$('btn-back-plan').addEventListener('click', bukaPilihPaket);

$('btn-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(String(tagihan));
    toast('Nominal tersalin ✓');
  } catch (e) {
    toast(`Nominal: ${tagihan}`);
  }
});

// Langkah 2 -> 3: unggah bukti
$('btn-sudah').addEventListener('click', () => {
  $('pay-proof').value = '';
  $('proof-name').textContent = '';
  $('btn-paid').disabled = true;
  tampilSeksi('prem-proof');
});

$('btn-back-pay').addEventListener('click', () => tampilSeksi('prem-pay'));

$('pay-proof').addEventListener('change', () => {
  const f = $('pay-proof').files[0];
  $('proof-name').textContent = f ? `📎 ${f.name}` : '';
  $('btn-paid').disabled = !f;
});

$('btn-paid').addEventListener('click', async () => {
  const file = $('pay-proof').files[0];
  const tipe = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  if (!file) return toast('Pilih foto bukti bayar dulu.');
  if (!tipe[file.type]) return toast('Format foto harus PNG, JPG, atau WEBP.');
  if (file.size > 2 * 1024 * 1024) return toast('Ukuran foto maksimal 2 MB.');

  const btn = $('btn-paid');
  btn.disabled = true;
  const path = `${state.uid}/${Date.now()}.${tipe[file.type]}`;
  const up = await sb.storage.from('bukti').upload(path, file, { contentType: file.type });
  if (up.error) { btn.disabled = false; return toast('Gagal mengunggah: ' + up.error.message); }

  const ins = await sb.from('payments').insert({ amount: tagihan, plan: pilihPlan, proof_path: path });
  if (ins.error) { btn.disabled = false; return toast('Gagal mengirim: ' + ins.error.message); }

  toast('Terkirim! Menunggu verifikasi admin ✓');
  await refreshProfile();
  bukaSeksiStatus();
});

// ---------- Panel admin ----------
async function loadAdmin() {
  if (!state.profile || !state.profile.is_admin) return;
  const box = $('list-admin');
  const { data: pays, error } = await sb.from('payments').select('*')
    .eq('status', 'pending').order('created_at');
  if (error) { box.innerHTML = `<p class="note">Gagal memuat: ${esc(error.message)}</p>`; return; }
  if (!pays.length) { box.innerHTML = '<p class="note">Tidak ada pembayaran yang menunggu.</p>'; return; }

  const ids = [...new Set(pays.map(p => p.user_id))];
  const { data: profs } = await sb.from('profiles').select('id, email').in('id', ids);
  const email = {};
  (profs || []).forEach(p => { email[p.id] = p.email; });

  box.innerHTML = pays.map(p => `
    <div class="adm">
      <b>${esc(email[p.user_id] || p.user_id)}</b>
      <span>${rupiah(p.amount)} · Paket ${esc(p.plan)} · ${esc(new Date(p.created_at).toLocaleString('id-ID'))}</span>
      <div class="seg">
        <button type="button" class="btn ghost sm" data-act="bukti" data-path="${esc(p.proof_path)}">Lihat bukti</button>
        <button type="button" class="btn sm" data-act="setuju" data-id="${Number(p.id)}">Setujui</button>
        <button type="button" class="btn ghost sm" data-act="tolak" data-id="${Number(p.id)}">Tolak</button>
      </div>
    </div>
  `).join('');
}

$('list-admin').addEventListener('click', async e => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;

  if (act === 'bukti') {
    const w = window.open('about:blank', '_blank');
    const { data, error } = await sb.storage.from('bukti').createSignedUrl(btn.dataset.path, 120);
    if (error) { if (w) w.close(); return toast('Gagal membuka bukti: ' + error.message); }
    if (w) w.location.href = data.signedUrl;
    return;
  }

  const id = Number(btn.dataset.id);
  btn.disabled = true;
  const { error } = await sb.rpc(act === 'setuju' ? 'approve_payment' : 'reject_payment', { p_id: id });
  if (error) { btn.disabled = false; return toast('Gagal: ' + error.message); }
  toast(act === 'setuju' ? 'Pembayaran disetujui ✓' : 'Pembayaran ditolak');
  loadAdmin();
});

$('btn-admin-refresh').addEventListener('click', loadAdmin);
$('t-set').addEventListener('change', loadAdmin);

// Segarkan status premium berkala & saat tab dibuka lagi
setInterval(refreshProfile, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshProfile(); });

// ============================================================
// AI AGENT (Gemini lewat Supabase Edge Function "ai-summarize")
// ============================================================
const AI_MAX_BYTES = 3 * 1024 * 1024;
const AI_TIPE = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/plain'];

async function panggilAI(body) {
  const { data, error } = await sb.functions.invoke('ai-summarize', { body });
  if (error) {
    let info = {};
    try { info = await error.context.json(); } catch (e) { /* bukan JSON */ }
    return { error: info.error || 'Layanan AI tidak dapat dihubungi.', code: info.code || '' };
  }
  return { data };
}

async function muatKuotaAI() {
  const r = await panggilAI({ action: 'status' });
  state.ai = r.error ? null : r.data;
  renderAI(!!r.error);
}

function renderAI(gagal) {
  const a = state.ai;
  const info = $('ai-quota');
  if (!a) {
    info.textContent = gagal ? 'Jatah AI belum bisa dimuat.' : '';
    return;
  }
  const sisa = Math.max(a.limit - a.used, 0);
  info.textContent = `${a.premium ? '⭐ Premium' : 'Paket gratis'} · sisa jatah AI hari ini: ${sisa} dari ${a.limit}`;
  const habis = sisa === 0;
  $('ai-lock').style.display = habis ? 'grid' : 'none';
  $('form-ai').style.display = habis ? 'none' : '';
  $('ai-lock-text').textContent = a.premium
    ? 'Jatah terisi lagi besok.'
    : 'Upgrade Premium untuk jatah lebih besar, atau coba lagi besok.';
  $('btn-ai-upgrade').style.display = a.premium ? 'none' : '';
}

// Ubah teks dari AI menjadi HTML yang aman (teks di-escape dulu)
function renderMd(text) {
  // huruf miring (*teks*) hanya jika diawali spasi/awal baris dan tidak menempel pada huruf/angka
  const miring = x => x.replace(/(^|[\s(])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?![*\w])/g, '$1<em>$2</em>');
  const tebal = t => t.split(/(\*\*.+?\*\*(?!\*))/g)
    .map(seg => /^\*\*.+\*\*$/.test(seg) ? `<strong>${miring(seg.slice(2, -2))}</strong>` : miring(seg))
    .join('');
  let html = '';
  let dalamList = false;
  esc(text).split('\n').forEach(baris => {
    const b = baris.trim();
    const item = b.match(/^[*\-•]\s+(.*)$/);
    if (item) {
      if (!dalamList) { html += '<ul>'; dalamList = true; }
      html += `<li>${tebal(item[1])}</li>`;
      return;
    }
    if (dalamList) { html += '</ul>'; dalamList = false; }
    if (!b) return;
    const judul = b.match(/^#{1,4}\s+(.*)$/);
    html += judul ? `<h4>${tebal(judul[1])}</h4>` : `<p>${tebal(b)}</p>`;
  });
  if (dalamList) html += '</ul>';
  return html;
}

const fileKeBase64 = file => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(new Error('File tidak bisa dibaca.'));
  r.readAsDataURL(file);
});

$('form-ai').addEventListener('submit', async e => {
  e.preventDefault();
  const out = $('ai-output');
  const file = $('ai-file').files[0];
  if (!file) return toast('Pilih file dulu (PDF, foto, atau .txt).');
  let mime = file.type;
  if (!mime && /\.txt$/i.test(file.name)) mime = 'text/plain';
  if (!AI_TIPE.includes(mime)) return toast('Format harus PDF, foto (PNG/JPG/WEBP), atau .txt.');
  if (file.size > AI_MAX_BYTES) return toast('Ukuran file maksimal 3 MB.');

  const btn = $('form-ai').querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = 'Memproses…';
  out.classList.remove('md');
  out.classList.add('show');
  out.textContent = '⏳ AI sedang membaca dokumenmu…';

  try {
    const data = await fileKeBase64(file);
    const r = await panggilAI({ action: 'summarize', mime, data, prompt: $('ai-prompt').value.trim() });
    if (r.error) {
      if (r.code === 'quota') { out.classList.remove('show'); await muatKuotaAI(); return; }
      out.textContent = '⚠️ ' + r.error;
      return;
    }
    state.ai = { used: r.data.used, limit: r.data.limit, premium: r.data.premium };
    renderAI();
    out.classList.add('md');
    out.innerHTML = renderMd(r.data.text);
  } catch (err) {
    out.textContent = '⚠️ ' + (err.message || 'Terjadi kesalahan.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Rangkum ⚡';
  }
});

// Ingat halaman (tab) yang sedang dibuka, supaya refresh tidak kembali ke Jadwal
const TAB_IDS = ['t-jadwal', 't-tugas', 't-kalender', 't-ai', 't-set'];
document.querySelectorAll('input[name="tab"]').forEach(r =>
  r.addEventListener('change', () => {
    try { sessionStorage.setItem('satset-tab', r.id); } catch (e) {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }));
try {
  const tabId = sessionStorage.getItem('satset-tab');
  if (TAB_IDS.includes(tabId)) $(tabId).checked = true;
} catch (e) {}

// ============================================================
// PENGINGAT DEADLINE (pop-up saat SATSET terbuka)
// ============================================================
const INGAT_JEDA_MS = 3 * 60 * 60 * 1000; // setelah ditutup, jangan muncul lagi selama 3 jam
const ingatKey = () => `satset-ingat-${state.uid}`;

// Tugas belum selesai yang deadline-nya hari ini, besok, atau sudah lewat
function tugasMendesak() {
  const today = startOfToday();
  return state.tugas
    .filter(t => !t.done && t.deadline)
    .map(t => ({ t, diff: Math.round((parseISO(t.deadline) - today) / 86400000) }))
    .filter(x => x.diff <= 1)
    .sort((a, b) => a.diff - b.diff);
}
const labelIngat = d => d < 0 ? `Lewat ${-d} hari` : (d === 0 ? 'Hari ini' : 'Besok');

// paksa = true: abaikan jeda 3 jam (dipakai tombol "Lihat pengingat sekarang")
function cekPengingat(paksa = false) {
  const dlg = $('dlg-ingat');
  if (!state.uid || dlg.open || document.querySelector('dialog[open]')) return false;
  const daftar = tugasMendesak();
  if (!daftar.length) return false;
  if (!paksa) {
    let terakhir = 0;
    try { terakhir = Number(localStorage.getItem(ingatKey())) || 0; } catch (e) {}
    if (Date.now() - terakhir < INGAT_JEDA_MS) return false;
  }
  $('ingat-ket').textContent = `Ada ${daftar.length} tugas yang belum selesai dan hampir deadline:`;
  $('ingat-list').innerHTML = daftar.map(({ t, diff }) => `
    <li>
      <em class="ingat-tag ${diff <= 0 ? 'hot' : ''}">${labelIngat(diff)}</em>
      <b>${esc(t.judul)}</b>
      <span>${esc(t.matkul)} · ${esc(t.deadline)}</span>
    </li>`).join('');
  dlg.showModal();
  return true;
}

$('dlg-ingat').addEventListener('close', () => {
  try { localStorage.setItem(ingatKey(), String(Date.now())); } catch (e) {}
});
$('ingat-x').addEventListener('click', () => $('dlg-ingat').close());
$('ingat-nanti').addEventListener('click', () => $('dlg-ingat').close());
$('ingat-lihat').addEventListener('click', () => { $('dlg-ingat').close(); $('t-tugas').click(); });
$('btn-ingat').addEventListener('click', () => {
  if (!cekPengingat(true)) toast('Tidak ada tugas yang mendesak 🎉');
});
// Selama SATSET terbuka: cek lagi tiap 5 menit dan saat tab kembali dilihat
setInterval(() => cekPengingat(), 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) cekPengingat(); });

// ============================================================
// MULAI
// ============================================================
async function ensureSupabase() {
  if (!window.supabase) {
    // cadangan jika CDN versi terkunci gagal dimuat
    await new Promise(resolve => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      s.onload = resolve;
      s.onerror = resolve;
      document.head.appendChild(s);
    });
  }
  if (!window.supabase) return false;
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
  return true;
}

(async function init() {
  const ok = await ensureSupabase();
  if (!ok) {
    $('boot').textContent = 'Gagal memuat. Periksa koneksi internet lalu muat ulang halaman.';
    return;
  }
  // Jika sesi berakhir/keluar dari tab lain
  sb.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') setTimeout(() => route(null), 0);
  });
  const dariGoogle = /[?&#](code|access_token)=/.test(window.location.search + window.location.hash);
  const errOAuth = bacaErrorOAuth();
  try {
    const { data } = await sb.auth.getSession();
    await route(data.session, dariGoogle);
    if (errOAuth && !data.session) showMsg(errOAuth);
  } catch (err) {
    showLogin();
    showMsg(pesanError(err));
  }
})();
