// Satu sumber logo (favicon) dipakai semua <img data-logo>
const logoSrc = document.querySelector('link[rel="icon"]').href;
document.querySelectorAll('img[data-logo]').forEach(img => { img.src = logoSrc; });

// Helper tanggal: selalu mengikuti tanggal di perangkat pengguna
const pad2 = n => String(n).padStart(2, '0');
const toISO = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseISO = str => { const [y, m, d] = str.split('-').map(Number); return new Date(y, m - 1, d); };
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const dayOffset = n => { const d = startOfToday(); d.setDate(d.getDate() + n); return toISO(d); };

const state = {
  user: 'mahasiswa@kampus.ac.id',
  jadwal: [
    { id: 1, hari: 'Senin', matkul: 'Basis Data', mulai: '08:00', selesai: '09:40', ruang: 'Lab 3' },
    { id: 2, hari: 'Selasa', matkul: 'Statistika', mulai: '10:00', selesai: '11:40', ruang: 'B.204' },
    { id: 3, hari: 'Rabu', matkul: 'Pemrograman Web', mulai: '13:00', selesai: '14:40', ruang: 'Lab 1' }
  ],
  tugas: [
    { id: 1, judul: 'Laporan Basdat', matkul: 'Basis Data', deadline: dayOffset(0), done: false },
    { id: 2, judul: 'Kuis Statistik', matkul: 'Statistika', deadline: dayOffset(2), done: false },
    { id: 3, judul: 'Makalah Etika', matkul: 'Etika Profesi', deadline: dayOffset(-5), done: true }
  ],
  penting: [
    { id: 1, tanggal: dayOffset(1), judul: 'Seminar' },
    { id: 2, tanggal: dayOffset(5), judul: 'UAS Dimulai' }
  ],
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth()
};

const namaBulan = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const loginView = document.getElementById('login-view');
const appView = document.getElementById('app-view');
const loginForm = document.getElementById('login-form');
const loginMsg = document.getElementById('login-msg');

function setLoggedIn(email) {
  state.user = email;
  const initial = (email[0] || 'M').toUpperCase();
  document.getElementById('user-avatar').textContent = initial;
  document.getElementById('user-avatar-top').textContent = initial;
  document.getElementById('active-user-side').textContent = email;
  document.getElementById('acc-main-avatar').textContent = initial;
  document.getElementById('acc-main-email').textContent = email;
  if (loginView.style.display !== 'none') {
    loginView.classList.add('leaving');
    setTimeout(() => {
      loginView.style.display = 'none';
      loginView.classList.remove('leaving');
      appView.style.display = 'grid';
      window.scrollTo(0, 0);
      toast(`Selamat datang, ${email.split('@')[0]}! 👋`);
    }, 280);
  } else {
    appView.style.display = 'grid';
    toast(`Pindah ke ${email}`);
  }
}

function shakeLogin() {
  loginForm.classList.remove('shake');
  void loginForm.offsetWidth;
  loginForm.classList.add('shake');
}

function setLoggedOut() {
  appView.style.display = 'none';
  loginView.style.display = 'grid';
  loginMsg.style.display = 'none';
  document.getElementById('login-password').value = '';
}

loginForm.addEventListener('submit', e => {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const pass = document.getElementById('login-password').value;
  if (pass.length < 6) {
    loginMsg.textContent = 'Password minimal 6 karakter.';
    loginMsg.style.display = 'block';
    shakeLogin();
    return;
  }
  setLoggedIn(email);
});

document.getElementById('btn-daftar').addEventListener('click', () => {
  const email = document.getElementById('login-email').value.trim();
  const pass = document.getElementById('login-password').value;
  if (!email || pass.length < 6) {
    loginMsg.textContent = 'Isi email valid dan password minimal 6 karakter untuk mendaftar.';
    loginMsg.style.display = 'block';
    shakeLogin();
    return;
  }
  setLoggedIn(email);
});

document.getElementById('btn-logout').addEventListener('click', setLoggedOut);
document.getElementById('btn-add-acc').addEventListener('click', setLoggedOut);

document.getElementById('btn-switch-acc').addEventListener('click', () => {
  const nextEmail = state.user === 'mahasiswa@kampus.ac.id'
    ? 'teman@kampus.ac.id'
    : 'mahasiswa@kampus.ac.id';
  setLoggedIn(nextEmail);
});

// Notifikasi kecil (toast) & tampilan kosong
let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
function fillEmpty(id, msg) {
  const el = document.getElementById(id);
  if (!el.children.length) el.innerHTML = `<p class="empty">${msg}</p>`;
}

function renderSummary() {
  const hour = new Date().getHours();
  document.getElementById('greet').textContent =
    hour < 11 ? 'Selamat pagi!' : hour < 15 ? 'Selamat siang!' : hour < 18 ? 'Selamat sore!' : 'Selamat malam!';
  document.getElementById('chip-today').textContent = '📆 ' +
    new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const aktif = state.tugas.filter(t => !t.done).sort((a, b) => a.deadline.localeCompare(b.deadline));
  document.getElementById('hero-task-count').textContent = `${aktif.length} tugas`;
  document.getElementById('chip-kelas').textContent = `📚 ${state.jadwal.length} kelas`;
  document.getElementById('chip-deadline').textContent = aktif.length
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

function renderJadwal() {
  const container = document.getElementById('list-jadwal');
  container.innerHTML = state.jadwal.map((item, idx) => `
    <article class="item" style="--i:${idx}">
      <span class="pill">${item.hari}</span>
      <h3>${item.matkul}</h3>
      <p>${item.mulai}–${item.selesai} · ${item.ruang || '-'}</p>
      <button class="x" title="Hapus" onclick="hapusJadwal(${item.id})">✕</button>
    </article>
  `).join('');
  renderSummary();
  fillEmpty('list-jadwal', 'Belum ada kelas. Tekan “Tambah kelas” untuk mulai.');
}

window.hapusJadwal = function(id) {
  state.jadwal = state.jadwal.filter(j => j.id !== id);
  renderJadwal();
};

document.getElementById('form-jadwal').addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  state.jadwal.push({
    id: Date.now(),
    matkul: fd.get('matkul'),
    hari: fd.get('hari'),
    mulai: fd.get('jam_mulai'),
    selesai: fd.get('jam_selesai'),
    ruang: fd.get('ruang')
  });
  e.target.reset();
  e.target.closest('details').open = false;
  toast('Kelas tersimpan ✓');
  renderJadwal();
});

function renderTugas() {
  const container = document.getElementById('list-tugas');
  const today = startOfToday();

  container.innerHTML = state.tugas.map((t, idx) => {
    const diffDays = Math.round((parseISO(t.deadline) - today) / 86400000);
    const labelWaktu = diffDays < 0 ? 'lewat' : (diffDays === 0 ? 'hari ini' : `${diffDays} hari`);
    const isHot = !t.done && diffDays <= 1;

    return `
      <article class="item ${t.done ? 'done' : ''}" style="--i:${idx}">
        <span class="pill ${isHot ? 'hot' : ''}">${t.deadline} · ${labelWaktu}</span>
        <h3>${t.judul}</h3>
        <p>${t.matkul}</p>
        <div>
          <button class="btn sm" onclick="toggleTugas(${t.id})">${t.done ? 'Batal' : 'Selesai ✓'}</button>
        </div>
        <button class="x" title="Hapus" onclick="hapusTugas(${t.id})">✕</button>
      </article>
    `;
  }).join('');
  renderSummary();
  renderKalender();
  fillEmpty('list-tugas', 'Belum ada tugas. Santai dulu, atau tambah satu.');
}

window.toggleTugas = function(id) {
  const item = state.tugas.find(t => t.id === id);
  if (item) item.done = !item.done;
  if (item && item.done) toast('Mantap, tugas selesai! 🎉');
  renderTugas();
};

window.hapusTugas = function(id) {
  state.tugas = state.tugas.filter(t => t.id !== id);
  renderTugas();
};

document.getElementById('form-tugas').addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  state.tugas.push({
    id: Date.now(),
    judul: fd.get('judul'),
    matkul: fd.get('matkul'),
    deadline: fd.get('deadline'),
    done: false
  });
  e.target.reset();
  e.target.closest('details').open = false;
  toast('Tugas tersimpan ✓');
  renderTugas();
});

function renderKalender() {
  const y = state.calYear;
  const m = state.calMonth;
  document.getElementById('cal-title').textContent = `${namaBulan[m]} ${y}`;

  const firstDay = new Date(y, m, 1).getDay();
  const startOffset = firstDay === 0 ? 6 : firstDay - 1;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const prevMonthDays = new Date(y, m, 0).getDate();

  let html = '<b>Sen</b><b>Sel</b><b>Rab</b><b>Kam</b><b>Jum</b><b>Sab</b><b>Min</b>';

  for (let i = startOffset - 1; i >= 0; i--) {
    html += `<div class="day off"><span>${prevMonthDays - i}</span></div>`;
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isToday = dateStr === toISO(new Date()) ? 'today' : '';

    const tugasHariIni = state.tugas
      .filter(t => t.deadline === dateStr)
      .map(t => `<em class="tag tugas" title="${t.judul}">${t.judul}</em>`)
      .join('');

    const pentingHariIni = state.penting
      .filter(p => p.tanggal === dateStr)
      .map(p => `<em class="tag penting" title="${p.judul}">${p.judul}</em>`)
      .join('');

    html += `<div class="day ${isToday}"><span>${d}</span>${tugasHariIni}${pentingHariIni}</div>`;
  }

  const totalCells = startOffset + daysInMonth;
  const nextCells = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);
  for (let n = 1; n <= nextCells; n++) {
    html += `<div class="day off"><span>${n}</span></div>`;
  }

  document.getElementById('cal-grid').innerHTML = html;

  document.getElementById('list-penting').innerHTML = state.penting.map(p => `
    <article class="item">
      <span class="pill">${p.tanggal}</span>
      <h3>${p.judul}</h3>
      <button class="x" title="Hapus" onclick="hapusPenting(${p.id})">✕</button>
    </article>
  `).join('');
  fillEmpty('list-penting', 'Belum ada hari penting yang ditandai.');
}

window.hapusPenting = function(id) {
  state.penting = state.penting.filter(p => p.id !== id);
  renderKalender();
};

document.getElementById('prev-month').addEventListener('click', () => {
  state.calMonth--;
  if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
  renderKalender();
});

document.getElementById('next-month').addEventListener('click', () => {
  state.calMonth++;
  if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
  renderKalender();
});

document.getElementById('form-penting').addEventListener('submit', e => {
  e.preventDefault();
  const fd = new FormData(e.target);
  state.penting.push({
    id: Date.now(),
    judul: fd.get('judul'),
    tanggal: fd.get('tanggal')
  });
  e.target.reset();
  e.target.closest('details').open = false;
  toast('Hari penting ditandai ⭐');
  renderKalender();
});

const btnLight = document.getElementById('btn-light');
const btnDark = document.getElementById('btn-dark');

btnLight.addEventListener('click', () => {
  document.documentElement.setAttribute('data-theme', 'light');
  btnLight.classList.remove('ghost');
  btnDark.classList.add('ghost');
});

btnDark.addEventListener('click', () => {
  document.documentElement.setAttribute('data-theme', 'dark');
  btnDark.classList.remove('ghost');
  btnLight.classList.add('ghost');
});

document.getElementById('form-ai').addEventListener('submit', e => {
  e.preventDefault();
  const fileInput = document.getElementById('ai-file');
  const promptText = document.getElementById('ai-prompt').value.trim();
  const output = document.getElementById('ai-output');

  const fileName = fileInput.files.length ? fileInput.files[0].name : 'catatan teks';
  output.classList.add('show');
  output.textContent = `✨ Ringkasan dari ${fileName}:\n` +
    `• Poin utama berhasil diekstrak sesuai instruksi${promptText ? ` ("${promptText}")` : ''}.\n` +
    `• Fokus pada konsep inti & tenggat waktu terdekat.\n` +
    `• Siap dijadikan bahan belajar atau daftar tugas baru!`;
});

document.querySelectorAll('input[name="tab"]').forEach(r =>
  r.addEventListener('change', () => window.scrollTo({ top: 0, behavior: 'smooth' })));

renderJadwal();
renderTugas();
renderKalender();
