/* ==========================================================
   views.js — ekranlar, yönlendirme ve açılış.
   ========================================================== */
'use strict';

const unitById = (id) => UNITS.find((u) => u.id === id);
const unitIndex = (id) => UNITS.findIndex((u) => u.id === id);
const STEP_NAMES = { learn: 'Konuyu öğren', words: 'Kelimeler', practice: 'Pratik', story: 'Oku & dinle', boss: 'Ünite testi' };

const Progress = {
  stepsDone(u) { const p = Store.s.units[u.id] || {}; return Gen.steps(u).filter((s) => p[s.id]).length; },
  unitDone(u) { return !!(Store.s.units[u.id] || {}).boss; },
  nextStep(u) { const p = Store.s.units[u.id] || {}; return Gen.steps(u).find((s) => !p[s.id]) || null; },
  startLevelIdx() { return Store.s.placement ? LEVELS.indexOf(Store.s.placement) : 0; },
  nextUnit() {
    const minL = this.startLevelIdx();
    return UNITS.find((u) => LEVELS.indexOf(u.level) >= minL && !this.unitDone(u)) || UNITS.find((u) => !this.unitDone(u)) || null;
  },
  levelPct(l) { const us = UNITS.filter((u) => u.level === l); if (!us.length) return 0; return us.reduce((a, u) => a + this.stepsDone(u) / Gen.steps(u).length, 0) / us.length; },
  currentLevel() { const u = this.nextUnit(); return u ? u.level : 'C2'; },
};

/* Tüm kelimelerden sözlük dizini */
let DICT = null;
function dict() {
  if (DICT) return DICT;
  DICT = new Map();
  UNITS.forEach((u) => (u.words || []).forEach((w) => { if (!DICT.has(w[0].toLowerCase())) DICT.set(w[0].toLowerCase(), { en: w[0], tr: w[1], ex: w[2], level: u.level, unit: u.id }); }));
  return DICT;
}
function lookup(word) {
  const d = dict(); let w = word.toLowerCase().replace(/[^a-z'-]/g, '');
  const tries = [w, w.replace(/'s$/, ''), w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ed$/, ''), w.replace(/ed$/, 'e'), w.replace(/ing$/, ''), w.replace(/ing$/, 'e'), w.replace(/ies$/, 'y'), w.replace(/ly$/, '')];
  for (const t of tries) { if (d.has(t)) return d.get(t); if (Store.s.deck[t]) return { en: t, tr: Store.s.deck[t].tr }; }
  return null;
}

/* ---------- Üst çubuk ---------- */
const UI = {
  refreshTop() {
    if (!Store.s) return;
    const xp = Store.todayXP(), goal = Store.set.goal;
    $('#xp-today').textContent = xp; $('#xp-goal').textContent = goal;
    $('#goal-ring').style.strokeDashoffset = 94.25 * (1 - Math.min(1, xp / goal));
    $('#streak-num').textContent = Store.streakAlive();
    const due = SRS.due().length, nb = $('#nav-due');
    nb.hidden = !due; nb.textContent = due > 99 ? '99+' : due;
  },
  refreshProfile() {
    const p = Profiles.current, c = $('#chip-who');
    c.hidden = !p; if (!p) return;
    c.innerHTML = `<span class="avatar sm" style="--av:${p.color}">${p.emoji}</span><span class="who-name">${esc(p.name)}</span>`;
  },
};

/* Profil değiştir: oturumu kapat, seçim ekranına dön */
function switchProfile() {
  Profiles.signOut(); location.hash = '#/who'; route();
}

/* 4 haneli PIN girişi (kardeşler birbirinin profiline girmesin diye; gerçek güvenlik değildir) */
function askPin(title, onOk, { check } = {}) {
  let val = '';
  Modal.open(`<div class="center"><h2>${title}</h2><div class="pin-dots" id="pin-dots"></div>
    <p class="small" id="pin-msg" style="color:var(--bad);min-height:1.2em"></p>
    <div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '✕', 0, '⌫'].map((k) => `<button class="btn" data-k="${k}">${k}</button>`).join('')}</div></div>`);
  const draw = () => { $('#pin-dots').innerHTML = [0, 1, 2, 3].map((i) => `<i class="${i < val.length ? 'on' : ''}"></i>`).join(''); };
  const press = (k) => {
    if (k === '✕') { Modal.close(); return; }
    if (k === '⌫') val = val.slice(0, -1); else if (val.length < 4) val += k;
    draw();
    if (val.length === 4) {
      if (check && val !== check) { Sfx.bad?.(); $('#pin-msg').textContent = 'PIN yanlış, tekrar dene'; val = ''; setTimeout(draw, 250); return; }
      Modal.close(); onOk(val);
    }
  };
  $$('.pin-pad button').forEach((b) => b.onclick = () => press(b.dataset.k));
  const kb = (e) => { if (!Modal.isOpen()) { removeEventListener('keydown', kb); return; } if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫'); };
  addEventListener('keydown', kb);
  draw();
}

/* ==========================================================
   Yönlendirici
   ========================================================== */
const Routes = {};
function route() {
  const parts = (location.hash.replace(/^#\/?/, '') || 'home').split('/');
  const name = parts[0];
  Speech.stop(); $$('.feedback, .word-pop').forEach((x) => x.remove());
  document.body.classList.remove('focus-mode', 'who-mode'); Focus.ruler(false);
  clearInterval(window._vidIv); $('#view').classList.remove('wide');
  if (Modal.isOpen()) Modal.close();
  UI.refreshProfile();
  if (!Profiles.current) { Views.who(); return; }
  if (name === 'who') { Views.who(); return; }
  if (!Store.s.onboarded && name !== 'placement') { Views.onboarding(); return; }
  $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === name || (name === 'unit' && a.dataset.nav === 'path') || (['grammar', 'dict', 'speak', 'tips', 'video'].includes(name) && a.dataset.nav === 'tools') || (name === 'read' && a.dataset.nav === 'library')));
  (Views[name] || Views.home)(...parts.slice(1).map(decodeURIComponent));
  UI.refreshTop();
  scrollTo(0, 0);
}
addEventListener('hashchange', route);

/* ==========================================================
   Ekranlar
   ========================================================== */
const Views = {
  /* ---------- Kim çalışıyor? (profil seçimi) ---------- */
  who(edit = false) {
    document.body.classList.add('who-mode');
    const list = Profiles.db.list, v = $('#view');
    if (!list.length) {
      v.innerHTML = `<div class="onb"><div class="big-emoji">◎</div><h1>Odak English'e hoş geldin</h1>
        <p class="muted">DEHB dostu İngilizce: 3–5 dakikalık minik adımlar, anında geri bildirim, sıfır baskı. A1'den C2'ye kadar her şey burada.</p>
        <p>Bu cihazı birden fazla kişi kullanabilir. Herkes kendi profilini açar ve yalnızca kendi ilerlemesini görür.</p>
        <button class="btn primary big" style="margin-top:14px" id="who-first">İlk profili oluştur →</button></div>`;
      $('#who-first').onclick = () => Views.profileForm();
      return;
    }
    v.innerHTML = `<div class="who"><h1>${edit ? 'Profilleri düzenle' : 'Kim çalışıyor?'}</h1>
      <p class="muted">${edit ? 'Düzenlemek istediğin profile dokun.' : 'Kendi resmine dokun.'}</p>
      <div class="who-grid">${list.map((p) => {
        const d = Profiles.peek(p.id), st = d.streak || {};
        const alive = st.last && [dayKey(), dayKey(addDays(new Date(), -1))].includes(st.last) ? st.count : 0;
        return `<button class="who-card ${edit ? 'editing' : ''}" data-id="${p.id}">
          <span class="avatar lg" style="--av:${p.color}">${p.emoji}${edit ? '<i class="who-edit">✏️</i>' : p.pin ? '<i class="who-lock">🔒</i>' : ''}</span>
          <b>${esc(p.name)}</b>
          <span class="small muted">${d.onboarded ? `🔥 ${alive} · ${d.xp || 0} XP${d.placement ? ' · ' + d.placement : ''}` : 'Yeni'}</span></button>`;
      }).join('')}
      ${edit ? '' : `<button class="who-card add" id="who-add"><span class="avatar lg">＋</span><b>Yeni profil</b><span class="small muted">&nbsp;</span></button>`}</div>
      <button class="btn ghost" id="who-edit">${edit ? '✓ Bitti' : '✏️ Profilleri düzenle'}</button></div>`;
    $$('.who-card[data-id]').forEach((b) => b.onclick = () => {
      const p = Profiles.get(b.dataset.id);
      if (edit) { const open = () => Views.profileForm(p.id); p.pin ? askPin(`${p.emoji} ${esc(p.name)}: PIN`, open, { check: p.pin }) : open(); return; }
      const enter = () => { Profiles.signIn(p.id); Sfx.ok(); location.hash = '#/home'; route(); };
      p.pin ? askPin(`${p.emoji} ${esc(p.name)}: PIN gir`, enter, { check: p.pin }) : enter();
    });
    if ($('#who-add')) $('#who-add').onclick = () => Views.profileForm();
    $('#who-edit').onclick = () => Views.who(!edit);
  },

  /* Profil oluştur / düzenle */
  profileForm(id) {
    const p = id ? Profiles.get(id) : null;
    const used = Profiles.db.list.map((x) => x.emoji);
    let emoji = p ? p.emoji : (AVATARS.find((a) => !used.includes(a)) || AVATARS[0]);
    let color = p ? p.color : AVATAR_COLORS[Profiles.db.list.length % AVATAR_COLORS.length];
    let pin = p ? p.pin : '';
    Modal.open(`<h2>${p ? 'Profili düzenle' : 'Yeni profil'}</h2>
      <div class="center"><span class="avatar lg" id="pf-prev"></span></div>
      <input class="input" id="pf-name" placeholder="Adın" maxlength="20" value="${p ? esc(p.name) : ''}" style="margin-top:12px">
      <div class="section-title">Resmini seç</div><div class="av-grid" id="pf-av">${AVATARS.map((a) => `<button data-a="${a}">${a}</button>`).join('')}</div>
      <div class="section-title">Rengini seç</div><div class="col-row" id="pf-col">${AVATAR_COLORS.map((c) => `<button data-c="${c}" style="background:${c}" aria-label="Renk"></button>`).join('')}</div>
      <label class="setting"><span class="lbl"><b>🔒 PIN ile kilitle</b><span>İsteğe bağlı. Kardeşin yanlışlıkla senin profiline girmesin.</span></span>
        <span class="switch"><input type="checkbox" id="pf-pin" ${pin ? 'checked' : ''}><span></span></span></label>
      <p class="small" id="pf-err" style="color:var(--bad);min-height:1.2em"></p>
      <div class="row">${p ? '<button class="btn ghost" id="pf-del" style="color:var(--bad)">Sil</button>' : ''}<span class="grow"></span>
        <button class="btn" onclick="Modal.close()">Vazgeç</button><button class="btn primary" id="pf-ok">${p ? 'Kaydet' : 'Oluştur'}</button></div>`);
    const draw = () => {
      const pv = $('#pf-prev'); pv.textContent = emoji; pv.style.setProperty('--av', color);
      $$('#pf-av button').forEach((b) => b.classList.toggle('on', b.dataset.a === emoji));
      $$('#pf-col button').forEach((b) => b.classList.toggle('on', b.dataset.c === color));
    };
    $$('#pf-av button').forEach((b) => b.onclick = () => { emoji = b.dataset.a; draw(); });
    $$('#pf-col button').forEach((b) => b.onclick = () => { color = b.dataset.c; draw(); });
    draw(); setTimeout(() => $('#pf-name')?.focus(), 50);
    const save = () => {
      const name = $('#pf-name').value.trim();
      if (!name) { $('#pf-err').textContent = 'Bir ad yaz'; return; }
      if (Profiles.db.list.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) { $('#pf-err').textContent = 'Bu adda bir profil zaten var'; return; }
      const finish = (pinVal) => {
        if (p) {
          Profiles.update(id, { name, emoji, color, pin: pinVal });
          if (Profiles.currentId === id) { Store.s.name = name; Store.save(); }
          toast('✓ Profil kaydedildi');
        } else {
          const np = Profiles.add(name, emoji, color, pinVal);
          Profiles.signIn(np.id); toast(`Merhaba ${name}! ${emoji}`); location.hash = '#/home';
        }
        Modal.close(); route();
      };
      const wantPin = $('#pf-pin').checked;
      if (!wantPin) finish('');
      else if (pin) finish(pin); // mevcut PIN korunur
      else askPin('Yeni PIN (4 rakam)', (a) => setTimeout(() => askPin('PIN\'i tekrar gir', () => finish(a), { check: a }), 50));
    };
    $('#pf-ok').onclick = save; $('#pf-name').onkeydown = (e) => { if (e.key === 'Enter') save(); };
    if (p) $('#pf-del').onclick = () => {
      Modal.open(`<h2>${p.emoji} ${esc(p.name)} silinsin mi?</h2><p class="muted">Bu profilin tüm ilerlemesi, kelimeleri ve ayarları bu cihazdan silinir. Geri alınamaz.</p>
        <div class="row"><button class="btn grow" onclick="Modal.close()">Vazgeç</button><button class="btn bad grow" id="pd-ok">Evet, sil</button></div>`);
      $('#pd-ok').onclick = () => { Profiles.remove(id); Modal.close(); toast('Profil silindi'); location.hash = '#/who'; route(); };
    };
  },

  /* ---------- İlk açılış ---------- */
  onboarding(step = 1) {
    const v = $('#view'); document.body.classList.add('focus-mode');
    if (step === 1) {
      const p = Profiles.current;
      v.innerHTML = `<div class="onb"><div class="big-emoji">${p.emoji}</div><h1>Hoş geldin, ${esc(p.name)}!</h1>
        <p class="muted">DEHB dostu İngilizce: 3–5 dakikalık minik adımlar, anında geri bildirim, sıfır baskı. A1'den C2'ye kadar her şey burada.</p>
        <p class="small muted">Burada yaptığın her şey sadece senin profilinde saklanır.</p>
        <div class="row" style="justify-content:center;margin-top:14px"><button class="btn ghost" id="onb-back">← Profiller</button>
        <button class="btn primary big" id="onb-next">Başlayalım →</button></div></div>`;
      $('#onb-next').onclick = () => Views.onboarding(2);
      $('#onb-back').onclick = switchProfile;
    } else if (step === 2) {
      v.innerHTML = `<div class="onb"><div class="big-emoji">🧭</div><h1>Nereden başlayalım?</h1>
        <div class="choice-list">
          <button class="opt" id="o-zero"><span class="k">🌱</span><span><b>Sıfırdan başla</b><br><span class="small muted">Hiç ya da çok az İngilizce biliyorum</span></span></button>
          <button class="opt" id="o-test"><span class="k">🎯</span><span><b>Seviye testi yap (5–8 dk)</b><br><span class="small muted">Bildiklerimi tekrar etmek istemiyorum</span></span></button>
          <button class="opt" id="o-pick"><span class="k">📍</span><span><b>Seviyemi biliyorum</b><br><span class="small muted">Doğrudan seviyemi seçeceğim</span></span></button>
        </div><div id="lvl-pick" class="seg" style="justify-content:center;margin-top:16px" hidden>
          ${LEVELS.map((l) => `<button data-l="${l}">${l} · ${LEVEL_INFO[l].name}</button>`).join('')}</div></div>`;
      $('#o-zero').onclick = () => { Store.s.placement = 'A1'; Views.onboarding(3); };
      $('#o-test').onclick = () => { Store.s.onboarded = true; Store.save(); location.hash = '#/placement'; };
      $('#o-pick').onclick = () => { $('#lvl-pick').hidden = false; };
      $$('#lvl-pick button').forEach((b) => b.onclick = () => { Store.s.placement = b.dataset.l; Views.onboarding(3); });
    } else {
      v.innerHTML = `<div class="onb"><div class="big-emoji">🎯</div><h1>Günlük hedefin</h1>
        <p class="muted">Küçük ve sürdürülebilir olsun. Hedefini aşmak, hiç başlamamaktan iyidir. Sonra değiştirebilirsin.</p>
        <div class="choice-list" id="goals">
          ${[[10, '🐢 Rahat', '~3 dakika'], [30, '🚶 Normal', '~10 dakika'], [50, '🏃 Ciddi', '~15 dakika'], [80, '🚀 Yoğun', '~25 dakika']].map(([g, n, t]) =>
            `<button class="opt ${g === 30 ? 'sel' : ''}" data-g="${g}"><span class="k">${g}</span><span><b>${n}</b> · <span class="muted">${t}/gün</span></span></button>`).join('')}
        </div>
        <h3 style="margin-top:24px">Seni rahatlatacak ayarlar</h3>
        <div class="card flat" style="text-align:left">
          ${Views.switchRow('bionic', 'Biyonik okuma', 'Kelimelerin ilk harfleri kalın: göz satırda kaybolmaz')}
          ${Views.switchRow('calm', 'Sakin tema', 'Daha az uyarıcı, düşük kontrastlı renkler', Store.set.theme === 'calm')}
          ${Views.switchRow('reduce', 'Hareketi azalt', 'Animasyon ve konfeti yok', Store.set.motion === 'reduce')}
        </div>
        <button class="btn primary big" style="margin-top:18px" id="onb-done">Hazırım! 🚀</button></div>`;
      let goal = 30;
      $$('#goals .opt').forEach((b) => b.onclick = () => { $$('#goals .opt').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); goal = +b.dataset.g; });
      $('#onb-done').onclick = () => {
        const s = Store.set; s.goal = goal; s.bionic = $('#sw-bionic').checked;
        if ($('#sw-calm').checked) s.theme = 'calm'; if ($('#sw-reduce').checked) s.motion = 'reduce';
        Store.s.onboarded = true; Store.save(); applySettings(); location.hash = '#/home'; route();
      };
    }
  },
  switchRow(id, title, desc, checked) {
    const on = checked ?? Store.set[id];
    return `<label class="setting"><span class="lbl"><b>${title}</b><span>${desc}</span></span>
      <span class="switch"><input type="checkbox" id="sw-${id}" ${on ? 'checked' : ''}><span></span></span></label>`;
  },

  /* ---------- Ana sayfa ---------- */
  home() {
    const s = Store.s, u = Progress.nextUnit(), step = u ? Progress.nextStep(u) : null;
    const h = new Date().getHours();
    const hi = h < 6 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar';
    const due = SRS.due().length, xp = Store.todayXP(), goal = s.settings.goal;
    const maxL = LEVELS.indexOf(Progress.currentLevel()) + 1;
    const wotd = UNITS.filter((x) => LEVELS.indexOf(x.level) <= maxL).flatMap((x) => x.words || []);
    const w = wotd[Math.floor(Date.now() / DAY) % wotd.length];
    const goalMsg = xp >= goal ? '🎯 Hedef tamam! Bundan sonrası bonus.' : xp === 0 ? 'Bugün tek bir adım yeter. Başlamak en zor kısmı.' : `Hedefe ${goal - xp} XP kaldı. Bir adım daha?`;
    $('#view').innerHTML = `
      <div class="hello"><h1>${hi}${s.name ? ', ' + esc(s.name) : ''} 👋</h1><p class="muted">${goalMsg}</p></div>
      ${u ? `<div class="hero">
        <span class="hero-step"><span class="tag lvl-${u.level}">${u.level}</span> Ünite ${unitIndex(u.id) + 1} · ${Progress.stepsDone(u)}/${Gen.steps(u).length} adım</span>
        <h2>${u.emoji} ${esc(u.title)}</h2>
        <div class="muted">${esc(u.goal || '')}</div>
        <a class="btn big" href="#/lesson/${u.id}/${step.id}">${step.icon} ${step.name} · ~${step.min} dk →</a>
      </div>` : `<div class="hero"><h2>🏆 Tüm müfredatı bitirdin!</h2><p class="muted">Tekrarlarla bilgini taze tut, okuma kütüphanesine göz at.</p><a class="btn big" href="#/review">Tekrar et →</a></div>`}
      <div class="quick-grid">
        <a class="quick" href="#/quick"><span class="qi">⚡</span><b>Sadece 2 dakikam var</b><span>Minik bir karışık tur</span></a>
        <a class="quick" href="#/review"><span class="qi">🔁</span><b>Tekrar ${due ? `(${due})` : ''}</b><span>${due ? 'Unutmadan tazele' : 'Şimdilik tekrar yok 🎉'}</span></a>
        <a class="quick" href="#/speak"><span class="qi">🎤</span><b>Konuşma</b><span>Dinle, tekrar et</span></a>
        <a class="quick" href="#/library"><span class="qi">📚</span><b>Okuma</b><span>${READINGS.length} hikâye</span></a>
      </div>
      <div class="section-title">Günün kelimesi</div>
      <div class="card wotd">${speakBtn(w[0], 'lg')}<div class="grow"><div class="w">${esc(w[0])}</div><div class="muted">${esc(w[1])}</div>${w[2] ? `<div class="small">${maybeBionic(w[2])}</div>` : ''}</div>
        <button class="btn sm ghost" id="wotd-add">${s.deck[w[0]] ? '✓ Destede' : '+ Desteme ekle'}</button></div>
      <div class="section-title">Bu hafta</div>
      <div class="card">${Views.weekBars()}</div>
      <p class="center small muted" style="margin-top:24px">İpucu: Odaklanmakta zorlanıyorsan sağ üstteki ⏱️ ile 5 dakikalık bir blok başlat ya da 🎧 ile arka plan sesi aç.</p>`;
    $('#wotd-add').onclick = (e) => { SRS.add(w, 'wotd'); Store.save(); e.target.textContent = '✓ Destede'; UI.refreshTop(); };
  },
  weekBars() {
    const goal = Store.set.goal; const days = [];
    for (let i = 6; i >= 0; i--) { const d = addDays(new Date(), -i); days.push({ k: dayKey(d), n: d.toLocaleDateString('tr-TR', { weekday: 'short' }) }); }
    const max = Math.max(goal, ...days.map((d) => Store.s.days[d.k] || 0));
    return `<div class="bars">${days.map((d) => { const x = Store.s.days[d.k] || 0; return `<div class="bar ${x >= goal ? 'goal' : ''}" title="${x} XP"><span>${x || ''}</span><i style="height:${(x / max) * 80}%"></i><span>${d.n}</span></div>`; }).join('')}</div>`;
  },

  /* ---------- Yol haritası ---------- */
  path() {
    const next = Progress.nextUnit(), cur = next ? next.level : 'C2';
    $('#view').innerHTML = `<h1>🗺️ Öğrenme yolu</h1>
      <p class="muted">Her ünite 4–5 minik adımdan oluşur. İstediğin üniteye atlayabilirsin; kilit yok, baskı yok.</p>
      ${LEVELS.map((l) => {
        const us = UNITS.filter((u) => u.level === l); const pct = Math.round(Progress.levelPct(l) * 100);
        return `<details class="level-block" ${l === cur ? 'open' : ''}><summary class="level-head" style="cursor:pointer;list-style:none">
          <span class="tag lvl-${l}">${l}</span><h2>${LEVEL_INFO[l].name}</h2><span class="muted small grow">${LEVEL_INFO[l].desc}</span><b class="small">%${pct}</b></summary>
          ${us.map((u) => {
            const n = Progress.stepsDone(u), st = Gen.steps(u), p = Store.s.units[u.id] || {};
            return `<a class="unit-row ${next && next.id === u.id ? 'next' : ''} ${p.boss ? 'done' : ''}" href="#/unit/${u.id}">
              <span class="unit-emoji">${u.emoji}</span>
              <span class="unit-info"><b>${esc(u.title)}</b><span class="small muted">${esc(u.goal || '')}</span>
                <span class="dots">${st.map((s) => `<i class="${p[s.id] ? 'on' : ''}" title="${s.name}"></i>`).join('')}</span></span>
              ${p.stars ? `<span class="stars">${'★'.repeat(p.stars)}${'☆'.repeat(3 - p.stars)}</span>` : next && next.id === u.id ? '<span class="tag lvl-' + l + '">Sıradaki</span>' : `<span class="muted small">${n}/${st.length}</span>`}
            </a>`;
          }).join('')}</details>`;
      }).join('')}`;
  },
  unit(id) {
    const u = unitById(id); if (!u) return Views.path();
    const p = Store.s.units[u.id] || {}, nx = Progress.nextStep(u);
    $('#view').innerHTML = `<a href="#/path" class="btn sm ghost">← Yol</a>
      <div class="card soft" style="margin-top:12px"><div class="row"><span class="unit-emoji" style="background:var(--surface)">${u.emoji}</span>
        <div class="grow"><span class="tag lvl-${u.level}">${u.level}</span> <span class="muted small">Ünite ${unitIndex(u.id) + 1}</span>
        <h1 style="margin:4px 0 0">${esc(u.title)}</h1></div></div>
        <p style="margin:10px 0 0">🎯 ${esc(u.goal || '')}</p></div>
      <div class="section-title">Adımlar</div>
      <div class="step-list">${Gen.steps(u).map((s) => `
        <a class="step ${p[s.id] ? 'done' : ''} ${nx && nx.id === s.id ? 'current' : ''}" href="#/lesson/${u.id}/${s.id}" style="text-decoration:none;color:inherit">
          <span class="si">${s.icon}</span><span><b>${s.name}</b><span class="small muted">~${s.min} dakika${s.id === 'boss' && p.best ? ` · en iyi %${Math.round(p.best * 100)}` : ''}</span></span>
          <span class="check">${p[s.id] ? '✅' : nx && nx.id === s.id ? '▶️' : ''}</span></a>`).join('')}</div>
      <div class="section-title">Bu ünitenin kelimeleri</div>
      <div class="card">${(u.words || []).map((w) => `<div class="list-item">${speakBtn(w[0])}<div class="grow"><b>${esc(w[0])}</b> <span class="muted">— ${esc(w[1])}</span></div></div>`).join('')}</div>
      <div class="section-title">Konu özeti</div>
      ${(u.learn || []).map((c) => `<details class="gram"><summary>💡 ${esc(c[0])}</summary><div>${c[1]}</div>
        ${(c[2] || []).length ? `<ul class="ex-list">${c[2].map(([en, tr]) => `<li>${speakBtn(en)}<div><span class="en">${esc(en)}</span><span class="tr">${esc(tr || '')}</span></div></li>`).join('')}</ul>` : ''}<p></p></details>`).join('')}`;
  },
  lesson(id, step) {
    const u = unitById(id); if (!u) return Views.path();
    const items = Gen.build(u, step);
    const steps = Gen.steps(u);
    Engine.start({
      items, unitId: id, step,
      onQuit: () => { location.hash = '#/unit/' + id; },
      onFinish: (res) => {
        const p = Store.unit(id);
        let title = `${STEP_NAMES[step]} tamam!`, sub = '', emoji = '🎉';
        if (step === 'words') (u.words || []).forEach((w) => SRS.add(w, id));
        if (step === 'boss') {
          const pct = res.acc;
          if (pct >= 0.7) {
            p.boss = true; p.best = Math.max(p.best || 0, pct);
            p.stars = Math.max(p.stars || 0, pct >= 0.95 ? 3 : pct >= 0.85 ? 2 : 1);
            steps.forEach((s) => { p[s.id] = true; }); (u.words || []).forEach((w) => SRS.add(w, id));
            title = 'Ünite bitti! ' + '★'.repeat(p.stars); emoji = '🏆'; sub = 'Bu üniteyi resmen geride bıraktın.';
            const lvlUnits = UNITS.filter((x) => x.level === u.level);
            if (lvlUnits.every((x) => Progress.unitDone(x))) { emoji = '🎓'; title = `${u.level} seviyesi tamamlandı!`; sub = 'İnanılmaz bir başarı. Kendinle gurur duy.'; }
          } else {
            p.best = Math.max(p.best || 0, pct); emoji = '💪'; title = 'Neredeyse!';
            sub = `%${Math.round(pct * 100)} yaptın, geçmek için %70 gerekiyor. Pratik adımını tekrar edip yeniden dene. Acele yok.`;
          }
        } else p[step] = true;
        Store.save(); Badges.check();
        const nx = Progress.nextStep(u); const nu = Progress.nextUnit();
        if (nx) return { title, sub, emoji, nextHref: `#/lesson/${id}/${nx.id}`, nextLabel: `${nx.icon} ${nx.name} (~${nx.min} dk) →`, backHref: '#/home', backLabel: 'Şimdilik bu kadar' };
        return { title, sub, emoji, nextHref: nu ? `#/unit/${nu.id}` : null, nextLabel: nu ? `Sıradaki ünite: ${nu.title} →` : '', backHref: '#/home' };
      },
    });
  },

  /* ---------- Tekrar ---------- */
  review() {
    const due = SRS.due(), total = SRS.total(), m = Store.s.mistakes.length;
    const deck = Object.entries(Store.s.deck).sort((a, b) => a[1].due - b[1].due);
    const boxName = (b) => b <= 1 ? 'yeni' : b <= 3 ? 'öğreniliyor' : b <= 5 ? 'iyi' : 'ustalaştı';
    $('#view').innerHTML = `<h1>🔁 Tekrar</h1>
      <p class="muted">Aralıklı tekrar: bir kelimeyi tam unutmak üzereyken tekrar edersin, kalıcı olur. Her gün birkaç dakika yeter.</p>
      <div class="card"><div class="row spread"><div><b style="font-size:1.6rem">${due.length}</b> <span class="muted">kelime tekrar bekliyor</span></div>
        <button class="btn primary" ${due.length ? '' : 'disabled'} onclick="Views.startReview()">Başla (${Math.min(12, due.length)})</button></div>
        <div class="small muted" style="margin-top:8px">Destende ${total} kelime var · ${SRS.learnedCount()} tanesi kalıcı hafızada.</div></div>
      <div class="card"><div class="row spread"><div><b style="font-size:1.6rem">${m}</b> <span class="muted">hatalı soru</span><div class="small muted">Yanlış yaptığın alıştırmalar burada birikir. Doğru yapınca listeden çıkar.</div></div>
        <button class="btn" ${m ? '' : 'disabled'} onclick="Views.startMistakes()">Hatalarımı çalış</button></div></div>
      <div class="section-title">Destem</div>
      <div class="search"><input class="input" id="deck-q" placeholder="Destede ara…"></div>
      <div class="card" id="deck-list">${deck.length ? '' : '<p class="muted center">Henüz kelime yok. Bir ünitenin "Kelimeler" adımını bitirince burası dolacak.</p>'}</div>
      <div class="row" style="margin-top:12px"><button class="btn sm ghost" onclick="Views.addWordDialog()">+ Kendi kelimemi ekle</button></div>`;
    const draw = (q = '') => {
      if (!deck.length) return;
      const f = deck.filter(([k, c]) => !q || k.toLowerCase().includes(q) || c.tr.toLowerCase().includes(q)).slice(0, 300);
      $('#deck-list').innerHTML = f.map(([k, c]) => `<div class="list-item">${speakBtn(k)}<div class="grow"><b>${esc(k)}</b> <span class="muted">— ${esc(c.tr)}</span></div>
        <span class="tag soft">${boxName(c.box)}</span></div>`).join('') || '<p class="muted">Bulunamadı.</p>';
    };
    draw(); $('#deck-q').oninput = (e) => draw(e.target.value.toLowerCase().trim());
  },
  addWordDialog(en = '', back) {
    Modal.open(`<h2>+ Kelime ekle</h2><div class="stack"><input class="input" id="aw-en" placeholder="İngilizce" value="${esc(en)}">
      <input class="input" id="aw-tr" placeholder="Türkçe anlamı"><button class="btn primary big" id="aw-ok">Ekle</button></div>`);
    if (en) setTimeout(() => $('#aw-tr').focus(), 40);
    const ok = () => { const e = $('#aw-en').value.trim(), t = $('#aw-tr').value.trim(); if (!e || !t) return toast('İki alanı da doldur'); SRS.addCustom(e, t); Modal.close(); toast('✓ Destene eklendi'); UI.refreshTop(); if (back) back(); };
    $('#aw-ok').onclick = ok; $('#aw-tr').onkeydown = (e) => { if (e.key === 'Enter') ok(); };
  },
  startReview(limit = 12, onDone) {
    const keys = pick(SRS.due(), limit);
    if (!keys.length) return toast('Tekrar edilecek kelime yok 🎉');
    const deckWords = Object.entries(Store.s.deck).map(([k, c]) => [k, c.tr, c.ex]);
    const pool = deckWords.length > 8 ? deckWords : deckWords.concat(UNITS.flatMap((u) => u.words || []));
    const graded = new Set();
    const items = keys.map((k) => { const c = Store.s.deck[k]; return Gen.word([k, c.tr, c.ex], rand(c.box >= 3 ? ['type', 'tr2en', 'listen'] : ['en2tr', 'listen', 'tr2en']), pool); });
    Engine.start({
      items, mode: 'review', finishXP: 5,
      onQuit: () => { location.hash = '#/review'; },
      onWord: (k, ok) => { if (graded.has(k)) return; graded.add(k); SRS.grade(k, ok); },
      onFinish: () => { Store.save(); Badges.check(); return onDone || { title: 'Tekrar tamam!', emoji: '🧠', sub: 'Beynin bu kelimeleri daha uzun süre hatırlayacak.', backHref: '#/review', backLabel: 'Tekrar ekranı', nextHref: '#/home', nextLabel: 'Ana sayfa' }; },
    });
  },
  startMistakes() {
    const refs = pick(Store.s.mistakes, 10);
    const items = refs.map((r) => { const u = unitById(r.u); return u && u.drills[r.i] ? Gen.parseDrill(u.drills[r.i], r.u, r.i) : null; }).filter(Boolean);
    Engine.start({
      items, onQuit: () => { location.hash = '#/review'; },
      onAnswer: (q, ok) => { if (ok && !q._retry && q.ref) Store.s.mistakes = Store.s.mistakes.filter((m) => !(m.u === q.ref.u && m.i === q.ref.i)); },
      onFinish: () => ({ title: 'Hatalar çalışıldı!', emoji: '🔧', sub: 'Hata yapmak öğrenmenin ta kendisi.', backHref: '#/review', backLabel: 'Tekrar ekranı' }),
    });
  },
  quick() {
    const due = SRS.due();
    if (due.length >= 4) return Views.startReview(6, { title: '2 dakika, tam isabet!', emoji: '⚡', sub: 'Küçük ama değerli bir adım.' });
    const u = Progress.nextUnit() || UNITS[0];
    const learned = UNITS.filter((x) => Progress.stepsDone(x) > 0);
    const src = learned.length ? learned : [u];
    const ws = pick(src.flatMap((x) => x.words || []), 4);
    const pool = Gen.pool(u);
    const items = ws.map((w, i) => Gen.word(w, ['en2tr', 'listen', 'tr2en', 'type'][i % 4], pool));
    items.push(...pick(src.flatMap((x) => Gen.drills(x)), 2));
    Engine.start({ items: shuffle(items), finishXP: 3, onQuit: () => { location.hash = '#/home'; }, onFinish: () => ({ title: '2 dakika, tam isabet!', emoji: '⚡', sub: 'Küçük ama değerli bir adım. Devam etmek istersen hazırsın.', nextHref: '#/home', nextLabel: 'Ana sayfa', backHref: '#/path', backLabel: 'Yola bak' }) });
  },

  /* ---------- Okuma kütüphanesi ---------- */
  library(filter = 'all') {
    const list = READINGS.filter((r) => filter === 'all' || r.level === filter);
    $('#view').innerHTML = `<h1>📚 Okuma & dinleme</h1>
      <p class="muted">Kısa metinler. Bilmediğin kelimeye dokun: anlamını gör, dinle, destene ekle. Metni sesli dinlerken takip edebilirsin.</p>
      <a class="card soft row" href="#/video/${VIDEOS[0].id}" style="text-decoration:none;color:inherit;margin-bottom:14px">
        <span style="font-size:2rem">🎬</span><div class="grow"><b>Video ders: ${esc(VIDEOS[0].title)}</b><div class="small muted">${esc(VIDEOS[0].speaker)} · çift dilli altyazı · erteleme üzerine (DEHB'lilerin çok iyi bildiği bir konu 😉)</div></div><span class="tag lvl-${VIDEOS[0].level}">${VIDEOS[0].level}</span></a>
      <div class="seg" style="margin-bottom:14px">${['all', 'A1', 'A2', 'B1', 'B2'].map((l) => `<button class="${l === filter ? 'on' : ''}" onclick="location.hash='#/library/${l}'">${l === 'all' ? 'Hepsi' : l}</button>`).join('')}</div>
      <div class="lib-list">${list.map((r) => `<a class="card flat lib-item" href="#/read/${r.id}">
        <span class="tag lvl-${r.level}">${r.level}</span><div class="grow"><b>${esc(r.title)}</b><div class="small muted">${r.words} kelime · ~${Math.max(1, Math.round(r.words / 120))} dk</div></div>
        ${Store.s.readDone[r.id] ? '✅' : '›'}</a>`).join('')}</div>`;
  },
  read(id) {
    const r = READINGS.find((x) => x.id === id); if (!r) return Views.library();
    let fsz = 1.12, ruler = Store.set.ruler;
    const sentences = (p) => p.match(/[^.!?]+[.!?]*["')]?\s*/g) || [p];
    let sid = 0;
    const body = r.text.split('\n\n').map((p) => `<p>${sentences(p).map((s) => `<span class="sent" data-s="${sid++}">${s.split(/(\s+)/).map((t) => /\S/.test(t) ? `<span class="wd">${Store.set.bionic ? bionicHTML(t) : esc(t)}</span>` : t).join('')}</span>`).join('')}</p>`).join('');
    $('#view').innerHTML = `<a href="#/library" class="btn sm ghost">← Kütüphane</a>
      <div class="row spread" style="margin:14px 0 6px"><h1 style="margin:0">${esc(r.title)}</h1><span class="tag lvl-${r.level}">${r.level}</span></div>
      <div class="row" style="margin-bottom:14px">
        <button class="btn sm" id="r-play">🔊 Dinle</button><button class="btn sm ghost" id="r-slow">🐢 Yavaş</button>
        <button class="btn sm ghost ${Store.set.bionic ? 'on' : ''}" id="r-bionic">𝐁 Biyonik</button>
        <button class="btn sm ghost" id="r-ruler">📏 Cetvel</button>
        <button class="btn sm ghost" id="r-minus" aria-label="Yazıyı küçült">A−</button><button class="btn sm ghost" id="r-plus" aria-label="Yazıyı büyüt">A+</button>
      </div>
      <div class="card"><div class="reader" id="reader">${body}</div></div>
      <p class="small muted center">Kelimeye dokun → anlam ve telaffuz.</p>
      <button class="btn primary big" id="r-done">${Store.s.readDone[r.id] ? '✓ Okundu — tekrar bitir' : 'Okudum, bitir (+10 XP)'}</button>`;
    const reader = $('#reader');
    const allS = $$('.sent', reader);
    let playing = false;
    const play = async (slow) => {
      if (playing) { playing = false; Speech.stop(); allS.forEach((x) => x.classList.remove('reading')); return; }
      playing = true;
      for (const s of allS) {
        if (!playing) break;
        allS.forEach((x) => x.classList.remove('reading')); s.classList.add('reading');
        s.scrollIntoView({ block: 'center', behavior: document.documentElement.dataset.motion === 'reduce' ? 'auto' : 'smooth' });
        await Speech.say(s.textContent, { slow });
      }
      playing = false; allS.forEach((x) => x.classList.remove('reading'));
    };
    $('#r-play').onclick = () => play(false); $('#r-slow').onclick = () => play(true);
    $('#r-bionic').onclick = () => { Store.set.bionic = !Store.set.bionic; Store.save(); Views.read(id); };
    $('#r-ruler').onclick = () => { ruler = !ruler; Store.set.ruler = ruler; Store.save(); Focus.ruler(ruler); };
    Focus.ruler(ruler);
    $('#r-minus').onclick = () => { fsz = Math.max(0.9, fsz - 0.08); reader.style.fontSize = fsz + 'rem'; };
    $('#r-plus').onclick = () => { fsz = Math.min(1.8, fsz + 0.08); reader.style.fontSize = fsz + 'rem'; };
    reader.onclick = (e) => {
      const w = e.target.closest('.wd'); if (!w) return;
      $$('.word-pop').forEach((x) => x.remove());
      const word = w.textContent.replace(/[^A-Za-z'’-]/g, '').replace(/’/g, "'"); if (!word) return;
      Speech.say(word);
      const hit = lookup(word);
      const pop = document.createElement('div'); pop.className = 'word-pop';
      pop.innerHTML = `<div class="row">${speakBtn(word)}<b class="grow">${esc(word)}</b><button class="icon-btn" aria-label="Kapat">✕</button></div>
        <div style="margin:6px 0">${hit ? esc(hit.tr) : '<span class="muted small">Sözlükte yok. Anlamını yazıp destene ekleyebilirsin.</span>'}</div>
        <div class="row"><button class="btn sm primary" id="wp-add">+ Desteme ekle</button>
        <a class="btn sm ghost" target="_blank" rel="noopener" href="https://translate.google.com/?sl=en&tl=tr&text=${encodeURIComponent(word)}">Çeviri ↗</a></div>`;
      document.body.appendChild(pop);
      const rc = w.getBoundingClientRect();
      pop.style.left = clamp(rc.left, 8, innerWidth - 290) + 'px';
      pop.style.top = (rc.bottom + 8 + 160 > innerHeight ? rc.top - 150 : rc.bottom + 8) + 'px';
      $('.icon-btn', pop).onclick = () => pop.remove();
      $('#wp-add').onclick = () => {
        pop.remove();
        if (hit) { SRS.add([hit.en, hit.tr, ''], 'read'); Store.save(); toast('✓ Destene eklendi'); UI.refreshTop(); }
        else Views.addWordDialog(word.toLowerCase());
      };
    };
    $('#r-done').onclick = () => {
      const first = !Store.s.readDone[r.id]; Store.s.readDone[r.id] = true;
      if (first) { Store.addXP(10); celebrate(); toast('📖 +10 XP — okuma tamam!'); }
      Store.save(); Badges.check(); location.hash = '#/library';
    };
  },
  video(id) {
    const vd = VIDEOS.find((x) => x.id === id) || VIDEOS[0];
    $('#view').innerHTML = `<a href="#/library" class="btn sm ghost">← Kütüphane</a>
      <h1 style="margin-top:12px">🎬 ${esc(vd.title)}</h1><p class="muted">${esc(vd.speaker)} · Bir satıra dokun, video oraya atlasın.</p>
      <div class="video-wrap"><div id="yt"></div></div>
      <div class="row" style="margin-bottom:10px"><label class="row small"><span class="switch"><input type="checkbox" id="v-tr" checked><span></span></span> Türkçe altyazı</label></div>
      <div class="card" id="subs">${vd.lines.map((l, i) => `<div class="sub-line" data-i="${i}"><div class="row">${speakBtn(l.en)}<div class="grow"><div>${maybeBionic(l.en)}</div><div class="tr">${esc(l.tr)}</div></div></div></div>`).join('')}</div>
      <p class="small muted">Not: Video, YouTube üzerinden yüklenir; internet gerekir. Altyazılar çevrimdışı da okunabilir.</p>`;
    $('#v-tr').onchange = (e) => $$('.sub-line .tr').forEach((x) => { x.hidden = !e.target.checked; });
    const lines = $$('.sub-line');
    const mk = () => {
      const pl = new YT.Player('yt', { videoId: vd.id, playerVars: { rel: 0, modestbranding: 1, cc_load_policy: 0 } });
      lines.forEach((el) => el.addEventListener('click', (e) => { if (e.target.closest('[data-say]')) return; try { pl.seekTo(vd.lines[+el.dataset.i].s, true); pl.playVideo(); } catch (er) { /* */ } }));
      clearInterval(window._vidIv);
      window._vidIv = setInterval(() => {
        if (!pl.getCurrentTime) return; const t = pl.getCurrentTime();
        const i = vd.lines.findIndex((l, k) => t >= l.s && t < (vd.lines[k + 1] ? vd.lines[k + 1].s : l.e + 2));
        lines.forEach((el, k) => el.classList.toggle('active', k === i));
      }, 400);
    };
    if (window.YT && YT.Player) mk();
    else {
      window.onYouTubeIframeAPIReady = mk;
      if (!$('#yt-api')) { const s = document.createElement('script'); s.id = 'yt-api'; s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s); }
    }
  },

  /* ---------- Araçlar ---------- */
  tools() {
    const t = [
      ['#/grammar', '📘', 'Gramer cebi', 'Tüm konu anlatımları, aranabilir'],
      ['#/dict', '🔎', 'Sözlük', `${dict().size} kelime, A1–C2`],
      ['#/speak', '🎤', 'Konuşma pratiği', 'Dinle, tekrar et, puan al'],
      ['#/placement', '🎯', 'Seviye testi', Store.s.placement ? `Şu anki başlangıç: ${Store.s.placement}` : 'Nereden başlamalısın?'],
      ['#/library', '📚', 'Okuma kütüphanesi', `${READINGS.length} metin + video`],
      ['#/tips', '🧠', 'DEHB ile öğrenme', 'İşe yarayan taktikler'],
      ['#/profile', '🏅', 'Profil & rozetler', 'İstatistik ve yedekleme'],
      ['#/settings', '⚙️', 'Ayarlar', 'Tema, font, ses, odak'],
    ];
    $('#view').innerHTML = `<h1>🧰 Araçlar</h1><div class="quick-grid">${t.map(([h, i, b, s]) => `<a class="quick" href="${h}"><span class="qi">${i}</span><b>${b}</b><span>${s}</span></a>`).join('')}
      <button class="quick" onclick="Focus.openTimer()"><span class="qi">⏱️</span><b>Odak zamanlayıcı</b><span>5–25 dk bloklar</span></button>
      <button class="quick" onclick="Focus.toggleNoisePanel()"><span class="qi">🎧</span><b>Odak sesi</b><span>Kahverengi gürültü, yağmur</span></button></div>`;
  },
  grammar() {
    $('#view').innerHTML = `<h1>📘 Gramer cebi</h1><p class="muted">Tüm konuların kısa özetleri. Ara ya da seviyeye göre göz at.</p>
      <div class="search"><input class="input" id="g-q" placeholder="Ara: past, if, -ing, modal…"></div><div id="g-list"></div>`;
    const draw = (q = '') => {
      $('#g-list').innerHTML = LEVELS.map((l) => {
        const us = UNITS.filter((u) => u.level === l).map((u) => {
          const cards = (u.learn || []).filter((c) => !q || (u.title + c[0] + c[1] + (c[2] || []).flat().join(' ')).toLowerCase().includes(q));
          if (!cards.length) return '';
          return `<details class="gram" ${q ? 'open' : ''}><summary>${u.emoji} ${esc(u.title)}</summary>
            ${cards.map((c) => `<h3>${esc(c[0])}</h3><div>${c[1]}</div>${(c[2] || []).length ? `<ul class="ex-list">${c[2].map(([en, tr]) => `<li>${speakBtn(en)}<div><span class="en">${esc(en)}</span><span class="tr">${esc(tr || '')}</span></div></li>`).join('')}</ul>` : ''}${c[3] ? `<div class="tip">💡 ${c[3]}</div>` : ''}`).join('<hr style="border:0;border-top:1px solid var(--border);margin:16px 0">')}
            <p><a class="btn sm" href="#/unit/${u.id}">Üniteye git →</a></p></details>`;
        }).join('');
        return us ? `<div class="section-title"><span class="tag lvl-${l}">${l}</span> ${LEVEL_INFO[l].name}</div>${us}` : '';
      }).join('') || '<p class="muted">Sonuç yok.</p>';
    };
    draw(); $('#g-q').oninput = (e) => draw(e.target.value.toLowerCase().trim());
  },
  dict() {
    const all = [...dict().values()];
    $('#view').innerHTML = `<h1>🔎 Sözlük</h1><p class="muted">Programdaki tüm kelimeler. İngilizce ya da Türkçe ara.</p>
      <div class="search"><input class="input" id="d-q" placeholder="Ara…"></div><div class="card" id="d-list"></div>`;
    const draw = (q = '') => {
      const f = all.filter((w) => !q || w.en.toLowerCase().includes(q) || w.tr.toLowerCase().includes(q)).slice(0, 150);
      $('#d-list').innerHTML = f.map((w) => `<div class="list-item">${speakBtn(w.en)}<div class="grow"><b>${esc(w.en)}</b> <span class="muted">— ${esc(w.tr)}</span>${w.ex ? `<div class="small muted">${esc(w.ex)}</div>` : ''}</div>
        <span class="tag lvl-${w.level}">${w.level}</span><button class="icon-btn" data-add="${esc(w.en)}" title="Desteme ekle">${Store.s.deck[w.en] ? '✓' : '＋'}</button></div>`).join('') || '<p class="muted">Bulunamadı.</p>';
      $$('[data-add]').forEach((b) => b.onclick = () => { const w = dict().get(b.dataset.add.toLowerCase()); SRS.add([w.en, w.tr, w.ex], w.unit); Store.save(); b.textContent = '✓'; UI.refreshTop(); });
    };
    draw(); $('#d-q').oninput = (e) => draw(e.target.value.toLowerCase().trim());
  },
  speak(level) {
    if (!level) {
      $('#view').innerHTML = `<h1>🎤 Konuşma pratiği</h1>
        <p class="muted">Cümleyi dinle, sonra yüksek sesle tekrar et. ${Speech.canListen() ? 'Mikrofon sesini tanıyıp puanlar.' : 'Bu tarayıcı ses tanımayı desteklemiyor; "gölge okuma" modunda çalışacağız: dinle, tekrar et, kendini değerlendir. (Chrome/Edge ile mikrofon puanlaması açılır.)'}</p>
        <div class="choice-list">${LEVELS.map((l) => `<a class="opt" href="#/speak/${l}" style="text-decoration:none;color:inherit"><span class="tag lvl-${l}">${l}</span><span><b>${LEVEL_INFO[l].name}</b> <span class="muted small">· 8 cümle</span></span></a>`).join('')}</div>`;
      return;
    }
    const us = UNITS.filter((u) => u.level === level);
    const sents = us.flatMap((u) => (u.drills || []).filter((d) => d[0] === 'o').map((d) => { const p = d.split('|'); return [p[1], p[2]]; }))
      .concat(us.flatMap((u) => (u.words || []).filter((w) => w[2]).map((w) => [w[2], ''])));
    const items = pick(sents, 8).map(([en, tr]) => (Speech.canListen() ? { type: 'speak', kind: 'Sesli söyle', text: en, tr } : { type: 'shadow', kind: 'Gölge okuma', text: en, tr }));
    Engine.noMic = false;
    Engine.start({ items, finishXP: 5, onQuit: () => { location.hash = '#/speak'; }, onFinish: () => ({ title: 'Konuşma turu bitti!', emoji: '🗣️', sub: 'Sesli pratik, en çok atlanan ama en çok işe yarayan şeydir.', nextHref: '#/speak/' + level, nextLabel: 'Bir tur daha', backHref: '#/speak', backLabel: 'Seviye seç' }) });
  },
  tips() {
    const t = [
      ['🐣', 'Başlama eşiğini düşür', '"Bugün sadece 1 adım" de. Çoğu zaman başladıktan sonra devam etmek kolaylaşır. Ana sayfadaki büyük düğme hep tek bir sonraki adımı gösterir; karar vermene gerek yok.'],
      ['⏱️', 'Zamanı görünür yap', 'DEHB\'de zaman algısı bulanık olabilir. 5–10 dakikalık odak zamanlayıcısı başlat. Her adımın yanında tahmini süre yazar.'],
      ['🎧', 'Arka plan sesini dene', 'Kahverengi gürültü bazı kişilerde zihinsel "uğultuyu" bastırır. Herkeste işe yaramaz; dene ve karar ver.'],
      ['🔁', 'Az ama her gün', 'Her gün 5 dakika, haftada bir 2 saatten çok daha etkilidir. Seri kaçarsa dert etme: 7 günde bir seri koruyucu kazanırsın.'],
      ['🎮', 'Ödülü hemen al', 'Her doğru cevap anında XP, 5\'li seriler bonus verir. Beynin dopamin ister; buna göre tasarlandı.'],
      ['🗣️', 'Sesli öğren', 'Cümleleri yüksek sesle tekrar etmek dikkati bedene bağlar. Yürürken de yapabilirsin.'],
      ['📏', 'Okurken cetvel ve biyonik mod', 'Satır kaybediyorsan okuma cetvelini aç. Biyonik okuma gözün kelimeye tutunmasına yardım edebilir.'],
      ['🌿', 'Mola planlı olsun', 'Mola suçluluk değil, stratejidir. Program her 20 dakikada bir mola önerir (Ayarlar\'dan değişir).'],
      ['🧩', 'Sıkıldıysan değiştir', 'Gramerden sıkıldın mı? Okumaya, konuşmaya ya da 2 dakikalık tura geç. Kilit yok; ilgin neredeyse oraya git.'],
      ['💛', 'Kendine nazik ol', 'Hata yapmak, unuttuğun bir kelime, kaçan bir gün: hepsi normal. İlerleme düz bir çizgi değildir.'],
    ];
    $('#view').innerHTML = `<h1>🧠 DEHB ile İngilizce öğrenmek</h1><p class="muted">Bu program DEHB'li beyinler düşünülerek tasarlandı. Bunlar en çok işe yarayan taktikler:</p>
      ${t.map(([i, h, p]) => `<div class="card"><div class="card-title"><span style="font-size:1.4rem">${i}</span>${h}</div><p style="margin:0">${p}</p></div>`).join('')}
      <p class="small muted" style="margin-top:16px">Not: Bu uygulama bir tedavi aracı değildir. DEHB ile ilgili tıbbi destek için bir uzmana danışabilirsin.</p>`;
  },

  /* ---------- Seviye testi ---------- */
  placement() {
    const blocks = LEVELS.map((l) => {
      const us = UNITS.filter((u) => u.level === l);
      const cands = us.flatMap((u) => Gen.drills(u).filter((d) => d.type === 'mcq'));
      return { l, items: pick(cands, 5) };
    }).filter((b) => b.items.length);
    const items = [];
    blocks.forEach((b, k) => { items.push(...b.items.map((q) => ({ ...q, lvl: b.l }))); items.push({ type: 'gate', lvl: b.l, last: k === blocks.length - 1 }); });
    const score = {}; let result = 'A1';
    Engine.r_gate = function (q) {
      const sc = score[q.lvl] || 0;
      if (sc >= 4) { result = LEVELS[Math.min(LEVELS.indexOf(q.lvl) + 1, 5)]; if (q.last) result = 'C2'; this.i++; this.render(); }
      else { result = q.lvl; this.queue.length = this.i; this.finish(); }
    };
    Engine.start({
      items, noRetry: true, finishXP: 10,
      onQuit: () => { location.hash = '#/home'; },
      onAnswer: (q, ok) => { if (ok) score[q.lvl] = (score[q.lvl] || 0) + 1; },
      onFinish: () => {
        Store.s.placement = result; Store.s.onboarded = true; Store.s.placementDone = true;
        LEVELS.slice(0, LEVELS.indexOf(result)).forEach((l) => UNITS.filter((u) => u.level === l).forEach((u) => (u.words || []).forEach((w) => { SRS.add(w, u.id); Store.s.deck[w[0]].box = Math.max(Store.s.deck[w[0]].box, 3); Store.s.deck[w[0]].due = Date.now() + 4 * DAY; })));
        Store.save(); Badges.check();
        return { emoji: '🎯', title: `Başlangıç seviyen: ${result}`, sub: `${LEVEL_INFO[result].name} — ${LEVEL_INFO[result].desc} Önceki seviyelerin kelimeleri tekrar destene eklendi. Dilediğin zaman alt seviyelere de göz atabilirsin.`, nextHref: '#/home', nextLabel: 'Öğrenmeye başla →', backHref: '#/path', backLabel: 'Yol haritasını gör' };
      },
    });
  },

  /* ---------- Profil ---------- */
  profile() {
    const s = Store.s, st = s.stats;
    const acc = st.answers ? Math.round((st.correct / st.answers) * 100) : 0;
    const unitsDone = UNITS.filter((u) => Progress.unitDone(u)).length;
    const me = Profiles.current;
    $('#view').innerHTML = `<div class="row" style="align-items:center;gap:14px;flex-wrap:wrap">
        <span class="avatar lg" style="--av:${me.color}">${me.emoji}</span><h1 class="grow" style="margin:0">${esc(me.name)}</h1>
        <button class="btn sm ghost" id="p-edit">✏️ Düzenle</button><button class="btn sm" id="p-switch">🔄 Profil değiştir</button></div>
      <div class="stat-row" style="justify-content:flex-start">
        <div class="stat"><b>🔥 ${Store.streakAlive()}</b><span>günlük seri</span></div>
        <div class="stat"><b>${s.xp}</b><span>toplam XP</span></div>
        <div class="stat"><b>${SRS.total()}</b><span>kelime destede</span></div>
        <div class="stat"><b>${unitsDone}/${UNITS.length}</b><span>ünite</span></div>
        <div class="stat"><b>%${acc}</b><span>doğruluk</span></div>
        <div class="stat"><b>🧊 ${s.streak.freezes}</b><span>seri koruyucu</span></div>
      </div>
      <div class="section-title">Son 7 gün</div><div class="card">${Views.weekBars()}</div>
      <div class="section-title">Seviyeler</div>
      <div class="card lvl-bars">${LEVELS.map((l) => { const p = Math.round(Progress.levelPct(l) * 100); return `<div class="row"><span class="tag lvl-${l}">${l}</span><div class="progress grow"><i style="width:${p}%"></i></div><b class="small" style="width:44px;text-align:right">%${p}</b></div>`; }).join('')}</div>
      <div class="section-title">Rozetler</div>
      <div class="badge-grid">${Badges.list.map((b) => `<div class="badge ${s.badges[b.id] ? '' : 'locked'}" title="${esc(b.d)}"><div class="bi">${b.i}</div><b>${b.n}</b><span>${b.d}</span></div>`).join('')}</div>
      <div class="section-title">Yedekleme</div>
      <div class="card"><p class="small muted">İlerlemen bu cihazda, yalnızca senin profilinde saklanır. Başka cihaza taşımak için dışa aktar, orada kendi profilinde içe aktar.</p>
        <div class="row"><button class="btn sm" id="p-exp">⬇️ Dışa aktar</button><label class="btn sm ghost">⬆️ İçe aktar<input type="file" accept=".json" id="p-imp" hidden></label>
        <span class="grow"></span><button class="btn sm ghost" id="p-reset" style="color:var(--bad)">Sıfırla</button></div></div>`;
    $('#p-exp').onclick = () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(Store.s)], { type: 'application/json' }));
      a.download = `odak-english-${me.name.replace(/[^\wçğıöşüÇĞİÖŞÜ-]+/g, '_')}-${dayKey()}.json`; a.click();
    };
    $('#p-imp').onchange = async (e) => {
      try { const d = JSON.parse(await e.target.files[0].text()); if (!d || !d.settings) throw 0; d.name = me.name; localStorage.setItem(Store.key, JSON.stringify(d)); Store.load(); applySettings(); toast('✓ Yedek bu profile yüklendi'); route(); }
      catch (er) { toast('Bu dosya geçerli bir yedek değil'); }
    };
    $('#p-reset').onclick = () => {
      Modal.open(`<h2>${me.emoji} ${esc(me.name)} sıfırlansın mı?</h2><p class="muted">Bu profilin tüm ilerlemesi, kelimeleri ve ayarları silinir (diğer profiller etkilenmez). Geri alınamaz. Önce dışa aktarmanı öneririm.</p>
        <div class="row"><button class="btn grow" onclick="Modal.close()">Vazgeç</button><button class="btn bad grow" id="rs-ok">Evet, sıfırla</button></div>`);
      $('#rs-ok').onclick = () => { localStorage.removeItem(Store.key); Profiles.signIn(me.id); Modal.close(); location.hash = '#/home'; route(); };
    };
    $('#p-switch').onclick = switchProfile;
    $('#p-edit').onclick = () => Views.profileForm(me.id);
  },

  /* ---------- Ayarlar ---------- */
  settings() {
    const s = Store.set;
    const seg = (key, opts) => `<div class="seg" data-key="${key}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(s[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    $('#view').innerHTML = `<h1>⚙️ Ayarlar</h1>
      <div class="section-title">Görünüm</div><div class="card">
        <div class="setting"><span class="lbl"><b>Tema</b><span>Sakin tema, uyarana hassas olanlar için</span></span>${seg('theme', [['light', '☀️ Açık'], ['calm', '🌿 Sakin'], ['dark', '🌙 Koyu']])}</div>
        <div class="setting"><span class="lbl"><b>Yazı tipi</b><span>Lexend ve Atkinson okunabilirlik için tasarlandı</span></span>${seg('font', [['lexend', 'Lexend'], ['atkinson', 'Atkinson'], ['system', 'Sistem']])}</div>
        <div class="setting"><span class="lbl"><b>Yazı boyutu</b><span>${s.fs}px</span></span><input type="range" min="14" max="24" step="1" value="${s.fs}" id="set-fs"></div>
        <div class="setting"><span class="lbl"><b>Satır aralığı</b><span>Geniş aralık göz takibini kolaylaştırır</span></span>${seg('spacing', [['normal', 'Normal'], ['wide', 'Geniş']])}</div>
        <div class="setting"><span class="lbl"><b>Hareket</b><span>Animasyon ve konfeti</span></span>${seg('motion', [['auto', 'Sistem'], ['full', 'Açık'], ['reduce', 'Azalt']])}</div>
        ${Views.switchRow('bionic', 'Biyonik okuma', 'Kelimelerin ilk yarısı kalın')}
      </div>
      <div class="section-title">Öğrenme</div><div class="card">
        <div class="setting"><span class="lbl"><b>Günlük hedef</b><span>XP</span></span>${seg('goal', [[10, '10'], [30, '30'], [50, '50'], [80, '80']])}</div>
        <div class="setting"><span class="lbl"><b>Ders uzunluğu</b><span>Kısa: her adım yaklaşık yarı süre</span></span>${seg('sessionLen', [['short', '⚡ Kısa'], ['normal', 'Normal']])}</div>
        <div class="setting"><span class="lbl"><b>Mola hatırlatıcısı</b><span>Bu kadar dakikadan sonra mola öner</span></span>${seg('breakEvery', [[10, '10 dk'], [20, '20 dk'], [30, '30 dk'], [999, 'Kapalı']])}</div>
        ${Views.switchRow('sound', 'Ses efektleri', 'Doğru/yanlış sesleri')}
      </div>
      <div class="section-title">Sesli okuma</div><div class="card">
        ${Views.switchRow('autoplay', 'Otomatik seslendir', 'Kelime ve cümleleri kendiliğinden oku')}
        <div class="setting"><span class="lbl"><b>Aksan</b></span>${seg('accent', [['en-US', '🇺🇸 Amerikan'], ['en-GB', '🇬🇧 İngiliz']])}</div>
        <div class="setting"><span class="lbl"><b>Konuşma hızı</b><span>${s.rate}×</span></span><input type="range" min="0.6" max="1.2" step="0.05" value="${s.rate}" id="set-rate"></div>
        <div class="setting"><span class="lbl"><b>Ses</b><span>Cihazındaki İngilizce sesler</span></span>
          <select class="input" id="set-voice"><option value="">Otomatik</option>${Speech.voices.map((v) => `<option ${v.name === s.voice ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div>
        <div class="setting"><span class="lbl"><b>Dene</b></span>${speakBtn('Hello! Let\'s learn English together, one small step at a time.')}</div>
      </div>
      <div class="section-title">Program</div><div class="card">
        <div class="setting"><span class="lbl"><b>Başlangıç seviyesi</b><span>"Sıradaki" ünite bu seviyeden seçilir</span></span>${seg('placement', LEVELS.map((l) => [l, l]))}</div>
        <div class="setting"><span class="lbl"><b>Uygulama olarak yükle</b><span>Telefon/bilgisayarına ekle, çevrimdışı çalışsın</span></span><button class="btn sm" id="pwa-btn">⬇️ Yükle</button></div>
      </div>`;
    $$('.seg[data-key]').forEach((g) => $$('button', g).forEach((b) => b.onclick = () => {
      const k = g.dataset.key; let v = b.dataset.v; if (/^\d+$/.test(v)) v = +v;
      if (k === 'placement') Store.s.placement = v; else s[k] = v;
      Store.save(); applySettings(); Views.settings(); UI.refreshTop();
    }));
    // seg('placement') reads s.placement which doesn't exist on settings; mark manually
    $$('.seg[data-key="placement"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === Store.s.placement));
    ['bionic', 'sound', 'autoplay'].forEach((k) => { $('#sw-' + k).onchange = (e) => { s[k] = e.target.checked; Store.save(); }; });
    $('#set-fs').oninput = (e) => { s.fs = +e.target.value; applySettings(); e.target.previousElementSibling.querySelector('span').textContent = s.fs + 'px'; };
    $('#set-fs').onchange = () => Store.save();
    $('#set-rate').oninput = (e) => { s.rate = +e.target.value; e.target.previousElementSibling.querySelector('span').textContent = s.rate + '×'; };
    $('#set-rate').onchange = () => { Store.save(); Speech.say('This is how fast I speak.'); };
    $('#set-voice').onchange = (e) => { s.voice = e.target.value; Store.save(); Speech.say('Hello, this is my voice.'); };
    $('#pwa-btn').onclick = () => { if (window._installPrompt) { window._installPrompt.prompt(); window._installPrompt = null; } else toast('Tarayıcı menüsünden "Ana ekrana ekle / Uygulamayı yükle"yi seç'); };
  },
};

/* "Gölge okuma" sorusu: mikrofon yoksa dinle-tekrarla-kendini değerlendir */
Engine.r_shadow = function (q, box) {
  box.innerHTML = `<div class="q-kind">${esc(q.kind)}</div><div class="card center">
    <div class="q-prompt" style="justify-content:center">${speakBtn(q.text, 'lg')}</div>
    <p style="font-size:1.3rem">${maybeBionic(q.text)}</p>${q.tr ? `<p class="muted">${esc(q.tr)}</p>` : ''}
    <p class="small muted">1) Dinle  2) Yüksek sesle aynı ritimle tekrar et  3) Nasıl geçti?</p></div>
    <div class="action-bar row"><button class="btn grow" id="sh-no">Zorlandım</button><button class="btn primary grow" id="sh-ok">Rahat söyledim</button></div>`;
  setTimeout(() => Speech.say(q.text), 300);
  $('#sh-ok').onclick = () => { Store.s.stats.spoken++; this.grade(true, ''); };
  $('#sh-no').onclick = () => { this.grade(true, '', 'Zorlandığın cümleleri yavaş modda (🐢) birkaç kez dinle.'); };
};

/* ---------- Rozetler ---------- */
const Badges = {
  list: [
    { id: 'first', i: '🐣', n: 'İlk adım', d: 'İlk dersini bitir', t: (s) => s.stats.lessons >= 1 },
    { id: 's3', i: '🔥', n: '3 gün', d: '3 günlük seri', t: (s) => s.streak.count >= 3 },
    { id: 's7', i: '🌟', n: '1 hafta', d: '7 günlük seri', t: (s) => s.streak.count >= 7 },
    { id: 's30', i: '👑', n: '1 ay', d: '30 günlük seri', t: (s) => s.streak.count >= 30 },
    { id: 'w50', i: '🧩', n: '50 kelime', d: 'Destende 50 kelime', t: () => SRS.total() >= 50 },
    { id: 'w250', i: '📦', n: '250 kelime', d: 'Destende 250 kelime', t: () => SRS.total() >= 250 },
    { id: 'm100', i: '🧠', n: 'Kalıcı 100', d: '100 kelime uzun süreli hafızada', t: () => SRS.learnedCount() >= 100 },
    { id: 'c10', i: '⚡', n: 'Seri ustası', d: '10 doğru üst üste', t: (s) => s.stats.bestCombo >= 10 },
    { id: 'u1', i: '🏆', n: 'İlk ünite', d: 'Bir ünite testini geç', t: () => UNITS.some((u) => Progress.unitDone(u)) },
    { id: 'r5', i: '📚', n: 'Kitap kurdu', d: '5 metin oku', t: (s) => Object.keys(s.readDone).length >= 5 },
    { id: 'sp20', i: '🗣️', n: 'Konuşkan', d: '20 cümleyi sesli söyle', t: (s) => s.stats.spoken >= 20 },
    { id: 'f60', i: '⏱️', n: 'Odak 60', d: 'Toplam 60 dk odak zamanlayıcısı', t: (s) => s.stats.focusMin >= 60 },
    ...LEVELS.map((l) => ({ id: 'lv' + l, i: '🎓', n: l + ' tamam', d: `Tüm ${l} ünitelerini bitir`, t: () => UNITS.filter((u) => u.level === l).every((u) => Progress.unitDone(u)) })),
  ],
  check() {
    const s = Store.s;
    this.list.forEach((b) => { if (!s.badges[b.id] && b.t(s)) { s.badges[b.id] = Date.now(); setTimeout(() => toast(`${b.i} Yeni rozet: ${b.n}!`, 3500), 900); } });
    Store.save();
  },
};

/* ==========================================================
   Açılış
   ========================================================== */
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window._installPrompt = e; });
(function boot() {
  Profiles.load(); Store.load(); applySettings(); Speech.init();
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', applySettings);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', route); else route();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  document.addEventListener('click', (e) => { if (!e.target.closest('.word-pop, .wd')) $$('.word-pop').forEach((x) => x.remove()); if (!e.target.closest('#noise-panel, #chip-noise, .quick')) $('#noise-panel').hidden = true; });
  setInterval(() => UI.refreshTop(), 60000);
})();
