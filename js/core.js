/* ==========================================================
   core.js — durum (localStorage), aralıklı tekrar, ses (TTS/STT),
   odak araçları, küçük yardımcılar. Veri dosyalarından önce yüklenir.
   ========================================================== */
'use strict';

/* ---------- Müfredat kayıt fonksiyonu (veri dosyaları kullanır) ---------- */
window.UNITS = [];
window.U = function (u) { UNITS.push(u); };
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const LEVEL_INFO = {
  A1: { name: 'Başlangıç', desc: 'Kendini tanıt, günlük basit ifadeler.' },
  A2: { name: 'Temel', desc: 'Geçmiş, gelecek, alışveriş, yol tarifi.' },
  B1: { name: 'Orta', desc: 'Deneyim anlat, fikir belirt, koşul cümleleri.' },
  B2: { name: 'Orta-üstü', desc: 'Akıcı konuşma, tartışma, karmaşık yapılar.' },
  C1: { name: 'İleri', desc: 'Akademik ve profesyonel İngilizce.' },
  C2: { name: 'Ustalık', desc: 'İnce anlam farkları, üslup, retorik.' },
};

/* ---------- Küçük yardımcılar ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
const rand = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const DAY = 86400000;

/* Metin karşılaştırma: küçük harf, noktalama yok, kısaltmalar açılır */
const CONTRACTIONS = {
  "i'm": 'i am', "you're": 'you are', "we're": 'we are', "they're": 'they are', "he's": 'he is', "she's": 'she is', "it's": 'it is',
  "that's": 'that is', "there's": 'there is', "what's": 'what is', "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not',
  "weren't": 'were not', "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'cannot', "couldn't": 'could not',
  "won't": 'will not', "wouldn't": 'would not', "shouldn't": 'should not', "haven't": 'have not', "hasn't": 'has not',
  "hadn't": 'had not', "mustn't": 'must not', "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have',
  "i'll": 'i will', "you'll": 'you will', "he'll": 'he will', "she'll": 'she will', "we'll": 'we will', "they'll": 'they will',
  "i'd": 'i would', "you'd": 'you would', "he'd": 'he would', "she'd": 'she would', "we'd": 'we would', "they'd": 'they would',
  "let's": 'let us', "can not": 'cannot',
};
function norm(s) {
  let t = String(s).toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"');
  t = t.replace(/[^a-z0-9'çğıöşü\s-]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.split(' ').map((w) => CONTRACTIONS[w] || w).join(' ');
  return t.replace(/\bcan not\b/g, 'cannot').replace(/'/g, '');
}
function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
/* Yazılan cevabı kontrol et: 'exact' | 'typo' | false */
function checkTyped(input, answers) {
  const u = norm(input); if (!u) return false;
  let best = false;
  for (const a of [].concat(answers)) {
    const c = norm(a);
    if (u === c) return 'exact';
    const tol = c.length > 14 ? 2 : c.length > 4 ? 1 : 0;
    if (tol && lev(u, c) <= tol) best = 'typo';
  }
  return best;
}
/* Konuşma benzerliği (kelime bazında) */
function wordSimilarity(said, target) {
  const a = norm(said).split(' '), b = norm(target).split(' ');
  const used = new Array(a.length).fill(false);
  let hit = 0;
  const marks = b.map((w) => {
    const i = a.findIndex((x, k) => !used[k] && (x === w || (w.length > 3 && lev(x, w) <= 1)));
    if (i >= 0) { used[i] = true; hit++; return true; }
    return false;
  });
  return { score: hit / b.length, marks };
}

/* ---------- Kalıcı durum ---------- */
const STORE_KEY = 'odak-english-v1';
const DEFAULT_SETTINGS = {
  goal: 30, theme: 'light', font: 'lexend', fs: 17, spacing: 'normal', motion: 'auto', bionic: false,
  sound: true, autoplay: true, rate: 0.9, accent: 'en-US', voice: '', showTr: true, ruler: false, breakEvery: 20,
  sessionLen: 'normal',
};
/* ---------- Profiller: aynı cihazda birden çok öğrenci ----------
   Liste localStorage'da, her profilin ilerlemesi kendi anahtarında.
   Hangi profilin açık olduğu sessionStorage'da tutulur: uygulama her
   yeni açılışta "Kim çalışıyor?" ekranıyla başlar. */
const PROFILES_KEY = 'odak-english-profiles';
const SESSION_KEY = 'odak-english-session';
const AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐵', '🐰', '🐨', '🦄', '🐙', '🐢', '🦖', '🐬', '🦉', '🐝', '🚀', '⚽', '🎸'];
const AVATAR_COLORS = ['#5b5bd6', '#e5484d', '#12a594', '#f76b15', '#d6409f', '#0090ff', '#8e4ec6', '#46a758'];
const Profiles = {
  db: null,
  load() {
    try { this.db = JSON.parse(localStorage.getItem(PROFILES_KEY)); } catch (e) { this.db = null; }
    if (!this.db || !Array.isArray(this.db.list)) {
      this.db = { list: [] };
      // Eski tek kişilik kayıt varsa ilk profile taşı
      const old = localStorage.getItem(STORE_KEY);
      if (old) {
        let s = {}; try { s = JSON.parse(old) || {}; } catch (e) { /* yok say */ }
        const p = this.make(s.name || 'Profil 1', AVATARS[0], AVATAR_COLORS[0]);
        localStorage.setItem(this.key(p.id), old);
        this.db.list.push(p); this.saveDb(); localStorage.removeItem(STORE_KEY);
      }
    }
    return this.db;
  },
  saveDb() { try { localStorage.setItem(PROFILES_KEY, JSON.stringify(this.db)); } catch (e) { toast('Kayıt yapılamadı'); } },
  make(name, emoji, color, pin = '') { return { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, emoji, color, pin, created: Date.now() }; },
  key(id) { return 'odak-english-p-' + id; },
  get(id) { return this.db.list.find((p) => p.id === id) || null; },
  get currentId() { const id = sessionStorage.getItem(SESSION_KEY); return id && this.get(id) ? id : null; },
  get current() { return this.currentId ? this.get(this.currentId) : null; },
  add(name, emoji, color, pin) { const p = this.make(name, emoji, color, pin); this.db.list.push(p); this.saveDb(); return p; },
  update(id, patch) { Object.assign(this.get(id), patch); this.saveDb(); },
  remove(id) {
    this.db.list = this.db.list.filter((p) => p.id !== id); this.saveDb();
    localStorage.removeItem(this.key(id));
    if (sessionStorage.getItem(SESSION_KEY) === id) this.signOut();
  },
  /* Bir profilin kayıtlı özetini okur (seçim ekranındaki kartlar için) */
  peek(id) { try { return JSON.parse(localStorage.getItem(this.key(id))) || {}; } catch (e) { return {}; } },
  signIn(id) {
    sessionStorage.setItem(SESSION_KEY, id);
    Store.load(); const p = this.get(id); Store.s.name = p.name; Store.save();
    applySettings();
  },
  signOut() {
    Speech.stop(); Focus.stop(); Focus.setNoise('off');
    sessionStorage.removeItem(SESSION_KEY); Store.load(); applySettings();
  },
};

const Store = {
  s: null,
  load() {
    let s = null;
    const pid = Profiles.currentId;
    // Profil seçilmemişse: kaydedilmeyen geçici durum (ekranlar çökmesin diye)
    this.key = pid ? Profiles.key(pid) : null;
    if (this.key) { try { s = JSON.parse(localStorage.getItem(this.key)); } catch (e) { /* bozuk kayıt */ } }
    this.s = Object.assign({
      v: 1, name: '', created: Date.now(), onboarded: false, placement: null,
      xp: 0, days: {}, streak: { count: 0, last: null, freezes: 0 },
      units: {}, deck: {}, mistakes: [], readDone: {}, badges: {},
      stats: { answers: 0, correct: 0, lessons: 0, spoken: 0, focusMin: 0, bestCombo: 0 },
    }, s || {});
    this.s.settings = Object.assign({}, DEFAULT_SETTINGS, this.s.settings || {});
    return this.s;
  },
  save() { if (!this.key) return; try { localStorage.setItem(this.key, JSON.stringify(this.s)); } catch (e) { toast('Kayıt yapılamadı (depolama dolu olabilir)'); } },
  get set() { return this.s.settings; },
  todayXP() { return this.s.days[dayKey()] || 0; },
  addXP(n) {
    const s = this.s, k = dayKey();
    const before = s.days[k] || 0;
    s.xp += n; s.days[k] = before + n;
    this.touchStreak();
    if (before < s.settings.goal && s.days[k] >= s.settings.goal) {
      setTimeout(() => { celebrate(); toast('🎯 Günlük hedef tamam! Harikasın.'); }, 300);
    }
    this.save(); UI.refreshTop();
  },
  touchStreak() {
    const st = this.s.streak, today = dayKey();
    if (st.last === today) return;
    const y = dayKey(addDays(new Date(), -1)), y2 = dayKey(addDays(new Date(), -2));
    if (st.last === y) st.count++;
    else if (st.last === y2 && st.freezes > 0) { st.freezes--; st.count++; toast('🧊 Seri koruyucu kullanıldı, serin devam ediyor!'); }
    else st.count = 1;
    st.last = today;
    if (st.count % 7 === 0 && st.freezes < 2) { st.freezes++; toast('🧊 7 günlük seri: 1 seri koruyucu kazandın!'); }
  },
  streakAlive() {
    const st = this.s.streak; if (!st.last) return 0;
    const ok = [dayKey(), dayKey(addDays(new Date(), -1))];
    if (ok.includes(st.last)) return st.count;
    if (st.last === dayKey(addDays(new Date(), -2)) && st.freezes > 0) return st.count;
    return 0;
  },
  unit(id) { return this.s.units[id] || (this.s.units[id] = {}); },
};

/* ---------- Aralıklı tekrar (Leitner kutuları) ---------- */
const SRS_DAYS = [0, 1, 2, 4, 8, 16, 32, 64, 120];
const SRS = {
  add(w, unitId) {
    const d = Store.s.deck; const key = w[0];
    if (!d[key]) d[key] = { tr: w[1], ex: w[2] || '', box: 1, due: Date.now() + DAY * 0.5, unit: unitId, r: 0, w: 0, added: Date.now() };
  },
  addCustom(en, tr) { Store.s.deck[en] = { tr, ex: '', box: 1, due: Date.now(), unit: 'custom', r: 0, w: 0, added: Date.now() }; Store.save(); },
  grade(key, ok) {
    const c = Store.s.deck[key]; if (!c) return;
    if (ok) { c.r++; c.box = Math.min(c.box + 1, SRS_DAYS.length - 1); } else { c.w++; c.box = 1; }
    c.due = Date.now() + SRS_DAYS[c.box] * DAY - 3600000; // bir saat esneklik
  },
  due() { const now = Date.now(); return Object.entries(Store.s.deck).filter(([, c]) => c.due <= now).map(([k]) => k); },
  learnedCount() { return Object.values(Store.s.deck).filter((c) => c.box >= 3).length; },
  total() { return Object.keys(Store.s.deck).length; },
};

/* ---------- Ses: konuşma sentezi + tanıma ---------- */
const Speech = {
  voices: [],
  init() {
    if (!('speechSynthesis' in window)) return;
    const load = () => { this.voices = speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang)); };
    load(); speechSynthesis.onvoiceschanged = load;
  },
  voice() {
    const set = Store.set;
    return this.voices.find((v) => v.name === set.voice) ||
      this.voices.find((v) => v.lang.replace('_', '-') === set.accent && /natural|google|online/i.test(v.name)) ||
      this.voices.find((v) => v.lang.replace('_', '-') === set.accent) || this.voices[0];
  },
  say(text, opts = {}) {
    if (!('speechSynthesis' in window)) { toast('Bu tarayıcı sesli okumayı desteklemiyor'); return Promise.resolve(); }
    speechSynthesis.cancel();
    return new Promise((res) => {
      const u = new SpeechSynthesisUtterance(String(text).replace(/___+/g, 'blank'));
      const v = this.voice(); if (v) u.voice = v;
      u.lang = v ? v.lang : Store.set.accent;
      u.rate = (opts.slow ? 0.65 : 1) * Store.set.rate;
      u.onend = u.onerror = () => res();
      if (opts.onboundary) u.onboundary = opts.onboundary;
      if (opts.btn) { opts.btn.classList.add('playing'); const done = () => opts.btn.classList.remove('playing'); u.addEventListener('end', done); u.addEventListener('error', done); }
      speechSynthesis.speak(u);
    });
  },
  stop() { if ('speechSynthesis' in window) speechSynthesis.cancel(); },
  canListen() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); },
  listen() {
    return new Promise((res, rej) => {
      const R = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!R) return rej(new Error('unsupported'));
      const r = new R(); r.lang = Store.set.accent; r.interimResults = false; r.maxAlternatives = 3;
      let done = false;
      r.onresult = (e) => { done = true; res([...e.results[0]].map((x) => x.transcript)); };
      r.onerror = (e) => { if (!done) rej(e.error || e); };
      r.onend = () => { if (!done) rej(new Error('no-speech')); };
      r.start();
      Speech._rec = r;
    });
  },
};
/* Her yerde kullanılabilen konuş butonu */
function speakBtn(text, cls = '') {
  return `<button class="speak-btn ${cls}" type="button" data-say="${esc(text)}" aria-label="Dinle: ${esc(text)}" title="Dinle">🔊</button>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-say]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  Speech.say(b.dataset.say, { btn: b, slow: e.shiftKey || b.dataset.slow === '1' });
});

/* ---------- Ses efektleri (dosyasız, WebAudio) ---------- */
const Sfx = {
  ctx: null,
  ac() { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; },
  tone(freqs, dur = 0.12, type = 'sine', vol = 0.12) {
    if (!Store.set.sound) return;
    try {
      const ac = this.ac(); let t = ac.currentTime;
      freqs.forEach((f) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur); t += dur * 0.8;
      });
    } catch (e) { /* ses yok */ }
  },
  ok() { this.tone([660, 880], 0.11); },
  bad() { this.tone([300, 220], 0.14, 'triangle', 0.08); },
  done() { this.tone([523, 659, 784, 1046], 0.13); },
  chime() { this.tone([784, 988, 1318], 0.35, 'sine', 0.1); },
};

/* ---------- Arayüz yardımcıları ---------- */
function toast(msg, ms = 2600) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg;
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), ms);
}
const Modal = {
  open(html, { onClose, dismissable = true } = {}) {
    const m = $('#modal'); $('#modal-card').innerHTML = html; m.hidden = false; this._onClose = onClose;
    m.onclick = (e) => { if (e.target === m && dismissable) this.close(); };
    setTimeout(() => { const f = $('#modal-card button, #modal-card input'); if (f) f.focus(); }, 30);
  },
  close() { $('#modal').hidden = true; if (this._onClose) { const f = this._onClose; this._onClose = null; f(); } },
  isOpen() { return !$('#modal').hidden; },
};
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && Modal.isOpen()) Modal.close(); });

/* Konfeti: hareket azaltma açıksa yok */
function celebrate() {
  Sfx.done();
  if (document.documentElement.dataset.motion === 'reduce') return;
  const cv = $('#confetti'), ctx = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight;
  const colors = ['#5b5bd6', '#1f9d6b', '#e0912f', '#d65b9b', '#3b9bd9', '#c9a227'];
  const parts = Array.from({ length: 110 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 200, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 12,
    vy: -Math.random() * 12 - 4, r: Math.random() * 6 + 4, c: rand(colors), a: Math.random() * 6, life: 0,
  }));
  let f = 0;
  (function tick() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    parts.forEach((p) => { p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.a += 0.15; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore(); });
    if (++f < 110) requestAnimationFrame(tick); else ctx.clearRect(0, 0, cv.width, cv.height);
  })();
}

/* Biyonik okuma: kelimelerin ilk yarısını kalın yapar (göz kelimeye "tutunur") */
function bionicHTML(text) {
  return esc(text).replace(/[A-Za-zÀ-ÿ'’]+/g, (w) => {
    if (w.length < 2) return w;
    const k = Math.ceil(w.length * 0.45);
    return `<b>${w.slice(0, k)}</b>${w.slice(k)}`;
  });
}
const maybeBionic = (t) => (Store.set.bionic ? `<span class="bionic">${bionicHTML(t)}</span>` : esc(t));

/* ---------- Odak araçları: zamanlayıcı, gürültü, okuma cetveli ---------- */
const BREAK_TIPS = [
  '🧍 Ayağa kalk ve 30 saniye esne.', '💧 Bir bardak su iç.', '👀 20 saniye boyunca uzaktaki bir noktaya bak.',
  '🌬️ 4 saniye nefes al, 4 tut, 6 saniyede ver. 3 kez.', '🚶 Odada kısa bir tur at.', '🤲 Ellerini ve omuzlarını silkele.',
  '🪟 Pencereden dışarı bak, 3 şey say.', '🎵 Sevdiğin bir şarkının nakaratını dinle.',
];
const Focus = {
  end: 0, total: 0, iv: null, noise: null, noiseType: 'off',
  openTimer() {
    const running = this.end > Date.now();
    Modal.open(`
      <h2>⏱️ Odak zamanlayıcısı</h2>
      <p class="muted">DEHB için kısa odak blokları daha iyi çalışır. Küçük başla, bitince mola ver.</p>
      ${running ? `<div class="timer-big" id="tm-big">${this.fmt(this.end - Date.now())}</div>
        <div class="row"><button class="btn grow" onclick="Focus.stop();Modal.close()">Durdur</button><button class="btn primary grow" onclick="Modal.close()">Devam</button></div>` :
        `<div class="seg" style="justify-content:center;margin:16px 0">
          ${[5, 10, 15, 25].map((m) => `<button onclick="Focus.start(${m})">${m} dk</button>`).join('')}
        </div>
        <p class="small muted center">İpucu: "Sadece 5 dakika" demek başlamayı kolaylaştırır.</p>`}
    `);
  },
  fmt(ms) { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; },
  start(min) {
    this.total = min; this.end = Date.now() + min * 60000; Modal.close();
    $('#chip-timer').classList.add('on'); toast(`⏱️ ${min} dakikalık odak başladı. Sen başla, ben sayarım.`);
    clearInterval(this.iv); this.iv = setInterval(() => this.tick(), 1000); this.tick();
  },
  stop() { clearInterval(this.iv); this.end = 0; $('#chip-timer').classList.remove('on'); $('#timer-label').textContent = 'Odak'; },
  tick() {
    const left = this.end - Date.now();
    $('#timer-label').textContent = this.fmt(left);
    const big = $('#tm-big'); if (big) big.textContent = this.fmt(left);
    if (left <= 0) {
      const mins = this.total; this.stop(); Sfx.chime();
      Store.s.stats.focusMin += mins; Store.save();
      Modal.open(`<div class="center"><div style="font-size:3rem">🌿</div><h2>${mins} dakika odaklandın!</h2>
        <p>Beynine kısa bir mola ver:</p><div class="break-tip">${rand(BREAK_TIPS)}</div>
        <div class="row"><button class="btn grow" onclick="Modal.close()">Mola bitti</button>
        <button class="btn primary grow" onclick="Focus.start(${mins})">Bir tur daha</button></div></div>`);
    }
  },
  /* Gürültü üreteçleri */
  toggleNoisePanel() {
    const p = $('#noise-panel'); p.hidden = !p.hidden;
    $$('#noise-seg button').forEach((b) => b.classList.toggle('on', b.dataset.noise === this.noiseType));
  },
  setNoise(type) {
    this.noiseType = type;
    $$('#noise-seg button').forEach((b) => b.classList.toggle('on', b.dataset.noise === type));
    $('#chip-noise').classList.toggle('on', type !== 'off');
    if (this.noise) { try { this.noise.src.stop(); } catch (e) { /* */ } this.noise = null; }
    if (type === 'off') return;
    const ac = Sfx.ac(), len = ac.sampleRate * 4, buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let last = 0, b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
        else if (type === 'pink') { b0 = 0.997 * b0 + w * 0.029591; b1 = 0.985 * b1 + w * 0.032534; b2 = 0.95 * b2 + w * 0.048056; d[i] = (b0 + b1 + b2 + w * 0.05) * 0.9; }
        else if (type === 'rain') { last = (last + 0.06 * w) / 1.06; d[i] = last * 2.2 + (Math.random() < 0.0008 ? w * 0.6 : 0) + w * 0.04; }
        else d[i] = w * 0.35;
      }
    }
    const src = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    src.buffer = buf; src.loop = true; f.type = 'lowpass'; f.frequency.value = type === 'white' ? 9000 : type === 'rain' ? 2500 : 1200;
    g.gain.value = +$('#noise-vol').value; src.connect(f).connect(g).connect(ac.destination); src.start();
    this.noise = { src, g };
  },
  /* Okuma cetveli: imleç/parmak hizasında renkli şerit */
  ruler(on) {
    const r = $('#ruler'); r.hidden = !on;
    if (on && !this._rulerBound) {
      this._rulerBound = true;
      const move = (y) => { r.style.top = (y - r.offsetHeight / 2) + 'px'; };
      addEventListener('mousemove', (e) => move(e.clientY), { passive: true });
      addEventListener('touchmove', (e) => move(e.touches[0].clientY), { passive: true });
    }
  },
};
document.addEventListener('DOMContentLoaded', () => {
  $$('#noise-seg button').forEach((b) => b.addEventListener('click', () => Focus.setNoise(b.dataset.noise)));
  $('#noise-vol').addEventListener('input', (e) => { if (Focus.noise) Focus.noise.g.gain.value = +e.target.value; });
});

/* ---------- Görünüm ayarlarını uygula ---------- */
function applySettings() {
  const s = Store.set, h = document.documentElement;
  h.dataset.theme = s.theme; h.dataset.font = s.font; h.dataset.spacing = s.spacing;
  const reduce = s.motion === 'reduce' || (s.motion === 'auto' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  h.dataset.motion = reduce ? 'reduce' : 'full';
  h.style.setProperty('--fs', s.fs + 'px');
  const tc = getComputedStyle(h).getPropertyValue('--primary').trim();
  const meta = $('meta[name="theme-color"]'); if (meta && tc) meta.content = tc;
}
