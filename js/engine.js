/* ==========================================================
   engine.js — alıştırma üretimi ve ders oynatıcısı.
   Drill biçimi (veri dosyalarında):
     f|Cümle ___ boşluklu.|doğru;alternatif|yanlış1;yanlış2|açıklama   (boşluk doldurma)
     c|Yönerge (TR)|Doğru cümle|Yanlış1;Yanlış2|açıklama                 (doğru olanı seç)
     o|English sentence.|Türkçe anlamı                                  (kelimeleri diz)
     t|Türkçe cümle|English answer;alternative                          (çevir ve yaz)
   ========================================================== */
'use strict';

const Gen = {
  parseDrill(str, unitId, idx) {
    const p = str.split('|');
    const ref = { u: unitId, i: idx };
    const alts = (s) => (s || '').split(';').map((x) => x.trim()).filter(Boolean);
    switch (p[0]) {
      case 'f': {
        const ans = alts(p[2]), wrong = alts(p[3]);
        const say = p[1].replace(/_{2,}/, ans[0]);
        if (wrong.length) return { type: 'mcq', kind: 'Boşluğu doldur', q: p[1], options: shuffle([ans[0], ...wrong]), answer: ans[0], say, explain: p[4], ref, blank: true };
        return { type: 'type', kind: 'Boşluğu yaz', q: p[1], answers: ans, say, explain: p[4], ref, blank: true };
      }
      case 'c': return { type: 'mcq', kind: 'Doğru olanı seç', q: p[1], options: shuffle([p[2], ...alts(p[3])]), answer: p[2], say: p[2], explain: p[4], ref, long: true };
      case 'o': return { type: 'order', kind: 'Kelimeleri sırala', tr: p[2], answer: p[1], say: p[1], ref };
      case 't': return { type: 'type', kind: 'İngilizceye çevir', q: p[1], answers: alts(p[2]), say: alts(p[2])[0], ref, translate: true };
      default: return null;
    }
  },
  drills(unit) { return (unit.drills || []).map((d, i) => this.parseDrill(d, unit.id, i)).filter(Boolean); },
  pool(unit) {
    const lvl = UNITS.filter((u) => u.level === unit.level).flatMap((u) => u.words || []);
    return lvl.length > 8 ? lvl : UNITS.flatMap((u) => u.words || []);
  },
  word(w, mode, pool) {
    const others = pool.filter((x) => x[0] !== w[0] && x[1] !== w[1]);
    const d = pick(others, 3);
    const key = w[0];
    switch (mode) {
      case 'en2tr': return { type: 'mcq', kind: 'Anlamı ne?', q: w[0], say: w[0], speakFirst: true, options: shuffle([w[1], ...d.map((x) => x[1])]), answer: w[1], word: key };
      case 'tr2en': return { type: 'mcq', kind: 'İngilizcesi hangisi?', q: w[1], options: shuffle([w[0], ...d.map((x) => x[0])]), answer: w[0], say: w[0], word: key };
      case 'listen': return { type: 'mcq', kind: 'Dinle ve seç', listen: true, say: w[0], options: shuffle([w[0], ...d.map((x) => x[0])]), answer: w[0], word: key };
      case 'type': return { type: 'type', kind: 'İngilizcesini yaz', q: w[1], answers: [w[0]], say: w[0], word: key, hint: w[0][0] + '…' };
      case 'flash': return { type: 'flash', w };
      default: return null;
    }
  },
  match(words) { return { type: 'match', kind: 'Eşleştir', pairs: pick(words, Math.min(5, words.length)) }; },
  readQs(unit) {
    const r = unit.read; if (!r || !r.q) return [];
    return r.q.map((s) => { const p = s.split('|'); return { type: 'mcq', kind: 'Metne göre', q: p[0], options: shuffle([p[1], ...p[2].split(';')]), answer: p[1], long: true }; });
  },
  speak(text, tr) { return Speech.canListen() && !Engine.noMic ? { type: 'speak', kind: 'Sesli söyle', text, tr } : null; },

  /* Ünite adımları */
  steps(unit) {
    const s = [
      { id: 'learn', icon: '💡', name: 'Konuyu öğren', min: 3 },
      { id: 'words', icon: '🧩', name: 'Kelimeler', min: 4 },
      { id: 'practice', icon: '🏋️', name: 'Pratik', min: 4 },
    ];
    if (unit.read) s.push({ id: 'story', icon: '📖', name: 'Oku & dinle', min: 3 });
    s.push({ id: 'boss', icon: '🏆', name: 'Ünite testi', min: 5 });
    return s;
  },
  build(unit, step) {
    const short = Store.set.sessionLen === 'short';
    const drills = shuffle(this.drills(unit));
    const words = unit.words || [];
    const pool = this.pool(unit);
    const out = [];
    if (step === 'learn') {
      (unit.learn || []).forEach((card, i) => {
        out.push({ type: 'learn', card, n: i + 1, of: unit.learn.length });
        if (drills[i]) out.push(drills[i]);
      });
    } else if (step === 'words') {
      const ws = short ? words.slice(0, 6) : words;
      for (let i = 0; i < ws.length; i += 3) {
        const g = ws.slice(i, i + 3);
        g.forEach((w) => out.push(this.word(w, 'flash', pool)));
        g.forEach((w, k) => out.push(this.word(w, ['en2tr', 'listen', 'tr2en'][k % 3], pool)));
      }
      if (ws.length >= 4) out.push(this.match(ws));
      pick(ws, short ? 2 : 3).forEach((w) => out.push(this.word(w, 'type', pool)));
    } else if (step === 'practice') {
      out.push(...drills.slice(0, short ? 5 : 10));
      pick(words, 2).forEach((w) => out.push(this.word(w, rand(['tr2en', 'type', 'listen']), pool)));
      const o = drills.find((d) => d.type === 'order');
      const sp = o ? this.speak(o.answer, o.tr) : null; if (sp) out.splice(Math.min(4, out.length), 0, sp);
    } else if (step === 'story') {
      out.push({ type: 'read', r: unit.read });
      out.push(...this.readQs(unit));
      const first = (unit.read.x.match(/[^.!?]+[.!?]/) || [])[0];
      const sp = first ? this.speak(first.trim(), '') : null; if (sp) out.push(sp);
    } else if (step === 'boss') {
      out.push(...drills.slice(0, short ? 6 : 8));
      pick(words, short ? 3 : 4).forEach((w, i) => out.push(this.word(w, i % 2 ? 'type' : 'tr2en', pool)));
      out.push(...pick(this.readQs(unit), 1));
      return shuffle(out);
    }
    return out;
  },
};

/* ==========================================================
   Engine — tek soru ekranı, anında geri bildirim, yanlışlar sona eklenir.
   ========================================================== */
const Engine = {
  noMic: false,
  start(opts) {
    this.o = opts;
    this.queue = opts.items.filter(Boolean);
    this.total = this.queue.filter((q) => !['learn', 'flash', 'read'].includes(q.type)).length;
    this.i = 0; this.done = 0; this.correct = 0; this.firstTry = 0; this.combo = 0; this.bestCombo = 0; this.xp = 0;
    this.retried = new Set(); this.wrongs = []; this.t0 = Date.now();
    document.body.classList.add('focus-mode');
    this.render();
  },
  get cur() { return this.queue[this.i]; },
  quit() {
    const really = () => { Speech.stop(); document.body.classList.remove('focus-mode'); this.o.onQuit ? this.o.onQuit() : history.back(); };
    if (this.done < 2) return really();
    Modal.open(`<h2>Ara vermek mi istiyorsun?</h2><p class="muted">Sorun değil! Bu adımın ilerlemesi kaydedilmez ama kazandığın XP'ler sende kalır.</p>
      <div class="row"><button class="btn grow" id="q-yes">Çık</button><button class="btn primary grow" onclick="Modal.close()">Devam et</button></div>`);
    $('#q-yes').onclick = () => { Modal.close(); really(); };
  },
  render() {
    const v = $('#view'); const q = this.cur;
    if (!q) return this.finish();
    const pct = this.queue.length ? Math.round((this.i / this.queue.length) * 100) : 0;
    v.innerHTML = `
      <div class="lesson-top">
        <button class="icon-btn" onclick="Engine.quit()" aria-label="Dersten çık" title="Çık (Esc)">✕</button>
        <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
        <span class="combo" id="combo">${this.combo >= 3 ? '⚡' + this.combo : ''}</span>
      </div>
      <div id="qbox"></div>`;
    const box = $('#qbox');
    this.answered = false;
    const fn = this['r_' + q.type]; fn.call(this, q, box);
    v.focus({ preventScroll: true }); scrollTo(0, 0);
  },
  promptHTML(q) {
    if (q.listen) return `<div class="q-prompt">${speakBtn(q.say, 'lg')} <button class="btn sm ghost" data-say="${esc(q.say)}" data-slow="1">🐢 yavaş</button></div>`;
    let t = esc(q.q);
    if (q.blank) t = t.replace(/_{2,}/, '<span class="blank">?</span>');
    return `<div class="q-prompt"><span>${t}</span>${q.speakFirst ? speakBtn(q.say) : ''}</div>`;
  },

  /* ----- Soru tipleri ----- */
  r_learn(q, box) {
    const [h, p, ex = [], tip] = q.card;
    box.innerHTML = `<div class="card learn-card">
      <div class="q-kind">Kart ${q.n}/${q.of}</div>
      <h2>${esc(h)}</h2>
      <div class="explain">${p}</div>
      ${ex.length ? `<ul class="ex-list">${ex.map(([en, tr]) => `<li>${speakBtn(en)}<div><span class="en">${maybeBionic(en)}</span>${tr ? `<span class="tr">${esc(tr)}</span>` : ''}</div></li>`).join('')}</ul>` : ''}
      ${tip ? `<div class="tip">💡 ${tip}</div>` : ''}
    </div>
    <div class="action-bar"><button class="btn primary big" id="next">Anladım →</button></div>`;
    $('#next').onclick = () => this.next();
    if (Store.set.autoplay && ex[0]) setTimeout(() => Speech.say(ex[0][0]), 350);
  },
  r_flash(q, box) {
    const [en, tr, ex] = q.w;
    box.innerHTML = `<div class="q-kind">Yeni kelime</div>
      <div class="card flash">${speakBtn(en, 'lg')}
        <div class="w">${esc(en)}</div><div class="t">${esc(tr)}</div>
        ${ex ? `<div class="ex">${speakBtn(ex)} <span>${maybeBionic(ex)}</span></div>` : ''}
      </div>
      <div class="action-bar"><button class="btn primary big" id="next">Tamam, devam →</button></div>`;
    $('#next').onclick = () => this.next();
    if (Store.set.autoplay) setTimeout(() => Speech.say(en), 250);
  },
  r_read(q, box) {
    const r = q.r;
    box.innerHTML = `<div class="q-kind">Oku & dinle</div>
      <div class="card"><div class="row spread"><h2 style="margin:0">${esc(r.t)}</h2>
        <button class="btn sm" id="read-all">🔊 Hepsini dinle</button></div>
        <div class="reader" style="margin-top:12px">${r.x.split('\n').map((p) => `<p>${maybeBionic(p)}</p>`).join('')}</div>
        ${r.tr ? `<details><summary class="muted small">Türkçesini göster</summary><p class="muted">${esc(r.tr)}</p></details>` : ''}
      </div>
      <div class="action-bar"><button class="btn primary big" id="next">Okudum, sorulara geç →</button></div>`;
    $('#read-all').onclick = (e) => Speech.say(r.x, { btn: e.currentTarget });
    $('#next').onclick = () => { Speech.stop(); this.next(); };
  },
  r_mcq(q, box) {
    box.innerHTML = `<div class="q-kind">${esc(q.kind)}</div>${this.promptHTML(q)}
      <div class="options ${!q.long && q.options.every((o) => o.length < 18) ? 'two' : ''}">
        ${q.options.map((o, k) => `<button class="opt" data-v="${esc(o)}"><span class="k">${k + 1}</span><span>${esc(o)}</span></button>`).join('')}
      </div>`;
    $$('.opt', box).forEach((b) => b.onclick = () => {
      if (this.answered) return;
      const ok = b.dataset.v === q.answer;
      $$('.opt', box).forEach((x) => { x.disabled = true; if (x.dataset.v === q.answer) x.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      this.grade(ok, q.answer);
    });
    if (q.listen || q.speakFirst) setTimeout(() => Speech.say(q.say), 300);
  },
  r_type(q, box) {
    box.innerHTML = `<div class="q-kind">${esc(q.kind)}</div>${this.promptHTML(q)}
      ${q.hint ? `<p class="q-sub">İpucu: <b>${esc(q.hint)}</b></p>` : ''}
      <input class="input" id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${q.translate ? 'İngilizce yaz…' : 'Cevabını yaz…'}" aria-label="Cevap">
      <div class="action-bar row"><button class="btn ghost" id="idk">Bilmiyorum</button><button class="btn primary grow" id="check" disabled>Kontrol et</button></div>`;
    const inp = $('#ans'), btn = $('#check');
    inp.focus();
    inp.oninput = () => { btn.disabled = !inp.value.trim(); };
    const go = () => {
      if (this.answered || !inp.value.trim()) return;
      const r = checkTyped(inp.value, q.answers); inp.disabled = true;
      this.grade(!!r, q.answers[0], r === 'typo' ? 'Küçük bir yazım hatası var ama kabul!' : '');
    };
    btn.onclick = go;
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(); } };
    $('#idk').onclick = () => { if (!this.answered) { inp.disabled = true; this.grade(false, q.answers[0]); } };
  },
  r_order(q, box) {
    const tokens = q.answer.replace(/[.!?]+$/, '').split(/\s+/);
    const bank = shuffle(tokens.map((t, k) => ({ t, k })));
    const chosen = [];
    box.innerHTML = `<div class="q-kind">${esc(q.kind)}</div>
      <div class="q-prompt"><span>${esc(q.tr)}</span></div>
      <div class="bank answer-line" id="line" aria-label="Senin cümlen"></div>
      <div class="bank" id="bank">${bank.map((b) => `<button class="tile" data-k="${b.k}">${esc(b.t)}</button>`).join('')}</div>
      <div class="action-bar row"><button class="btn ghost" id="clear">Temizle</button><button class="btn primary grow" id="check" disabled>Kontrol et</button></div>`;
    const line = $('#line'), btn = $('#check');
    const redraw = () => {
      line.innerHTML = chosen.map((c, i) => `<button class="tile" data-i="${i}">${esc(c.t)}</button>`).join('');
      $$('#bank .tile').forEach((t) => t.classList.toggle('used', chosen.some((c) => String(c.k) === t.dataset.k)));
      btn.disabled = chosen.length !== tokens.length;
      $$('.tile', line).forEach((t) => t.onclick = () => { if (this.answered) return; chosen.splice(+t.dataset.i, 1); redraw(); });
    };
    $$('#bank .tile').forEach((t) => t.onclick = () => {
      if (this.answered || t.classList.contains('used')) return;
      chosen.push(bank.find((b) => String(b.k) === t.dataset.k)); redraw();
      if (Store.set.sound) Sfx.tone([520], 0.04, 'sine', 0.05);
    });
    $('#clear').onclick = () => { if (!this.answered) { chosen.length = 0; redraw(); } };
    btn.onclick = () => {
      if (this.answered) return;
      const ok = norm(chosen.map((c) => c.t).join(' ')) === norm(q.answer);
      this.grade(ok, q.answer);
    };
  },
  r_match(q, box) {
    const left = shuffle(q.pairs), right = shuffle(q.pairs);
    let sel = null, matched = 0, mistakes = 0;
    box.innerHTML = `<div class="q-kind">${esc(q.kind)}</div><div class="q-prompt">Çiftleri eşleştir</div>
      <div class="match-grid">${left.map((p, i) => `<button class="opt" data-side="l" data-id="${esc(p[0])}">${esc(p[0])}</button><button class="opt" data-side="r" data-id="${esc(right[i][0])}">${esc(right[i][1])}</button>`).join('')}</div>`;
    $$('.opt', box).forEach((b) => b.onclick = () => {
      if (b.classList.contains('gone')) return;
      if (b.dataset.side === 'l') Speech.say(b.dataset.id);
      if (!sel || sel.dataset.side === b.dataset.side) { if (sel) sel.classList.remove('sel'); sel = b; b.classList.add('sel'); return; }
      if (sel.dataset.id === b.dataset.id) {
        [sel, b].forEach((x) => { x.classList.remove('sel'); x.classList.add('gone'); x.disabled = true; });
        Sfx.tone([700], 0.06); matched++;
        if (matched === q.pairs.length) setTimeout(() => this.grade(mistakes < 2, '', mistakes ? `${mistakes} hata ile tamamladın.` : 'Kusursuz eşleştirme!'), 250);
      } else {
        mistakes++; Sfx.bad(); const a = sel; b.classList.add('wrong'); a.classList.add('wrong');
        setTimeout(() => { a.classList.remove('wrong', 'sel'); b.classList.remove('wrong'); }, 450);
      }
      sel = null;
    });
  },
  r_speak(q, box) {
    box.innerHTML = `<div class="q-kind">${esc(q.kind)}</div>
      <div class="card center">
        <div class="q-prompt" style="justify-content:center">${speakBtn(q.text)} <span>${esc(q.text)}</span></div>
        ${q.tr ? `<p class="muted">${esc(q.tr)}</p>` : ''}
        <button class="speak-btn lg" id="mic" style="background:var(--primary);color:#fff" aria-label="Konuşmaya başla">🎤</button>
        <div class="mic-state" id="mic-state">Mikrofona bas ve cümleyi söyle</div>
        <div id="heard"></div>
      </div>
      <div class="action-bar row"><button class="btn ghost grow" id="skip">Şu an konuşamam</button></div>`;
    $('#skip').onclick = () => { Engine.noMic = true; toast('Tamam, bu oturumda konuşma sorularını atlıyorum.'); this.queue.splice(this.i, 1); this.total--; this.render(); };
    $('#mic').onclick = async () => {
      if (this.answered) return;
      Speech.stop(); $('#mic-state').textContent = '🎙️ Dinliyorum…'; $('#mic').classList.add('playing');
      try {
        const alts = await Speech.listen();
        const best = alts.map((a) => ({ a, ...wordSimilarity(a, q.text) })).sort((x, y) => y.score - x.score)[0];
        const words = q.text.replace(/[.!?,]/g, '').split(/\s+/);
        $('#heard').innerHTML = `<div class="heard"><div class="small muted">Duyduğum: “${esc(best.a)}”</div>
          ${words.map((w, i) => `<span class="${best.marks[i] ? 'hit' : 'miss'}">${esc(w)}</span>`).join(' ')}</div>`;
        Store.s.stats.spoken++;
        this.grade(best.score >= 0.7, q.text, `Telaffuz skoru: %${Math.round(best.score * 100)}`);
      } catch (e) {
        $('#mic-state').textContent = e && e === 'not-allowed' ? 'Mikrofon izni verilmedi. "Şu an konuşamam" ile geçebilirsin.' : 'Sesini duyamadım, bir daha dene.';
      } finally { $('#mic').classList.remove('playing'); }
    };
  },

  /* ----- Değerlendirme ----- */
  grade(ok, correctText, note = '') {
    this.answered = true; const q = this.cur; this.done++;
    const first = !q._retry;
    Store.s.stats.answers++;
    if (ok) {
      this.correct++; Store.s.stats.correct++; this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      Store.s.stats.bestCombo = Math.max(Store.s.stats.bestCombo, this.combo);
      if (first) this.firstTry++;
      let gain = first ? 2 : 1;
      if (this.combo > 0 && this.combo % 5 === 0) { gain += 3; toast(`⚡ ${this.combo} doğru üst üste! +3 bonus`); }
      this.xp += gain; Store.addXP(gain); Sfx.ok();
      const c = $('#combo'); if (c && this.combo >= 3) { c.textContent = '⚡' + this.combo; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
    } else {
      this.combo = 0; Sfx.bad();
      if (first && !this.o.noRetry) { this.retried.add(q); this.queue.push(this.cloneForRetry(q)); this.total++; }
      this.wrongs.push(q);
      if (q.ref) this.addMistake(q.ref);
    }
    if (q.word && this.o.onWord) this.o.onWord(q.word, ok && first);
    if (q.word && this.o.mode !== 'review' && !ok) SRS.grade(q.word, false);
    if (this.o.onAnswer) this.o.onAnswer(q, ok);
    const praise = ['Harika!', 'Süper!', 'Doğru!', 'Çok iyi!', 'Mükemmel!', 'Aynen böyle!'];
    const soft = ['Sorun değil, öğreniyoruz.', 'Yakındın!', 'Bir dahakine olacak.', 'Hata = öğrenme.'];
    const fb = document.createElement('div');
    fb.className = 'feedback ' + (ok ? 'good' : 'badf'); fb.setAttribute('role', 'status');
    fb.innerHTML = `<div class="feedback-inner">
      <div class="fb-text"><div class="fb-title">${ok ? '✓ ' + rand(praise) : '✗ ' + rand(soft)}</div>
        ${!ok && correctText ? `<div>Doğrusu: <b>${esc(correctText)}</b></div>` : ''}
        ${note ? `<div class="small">${esc(note)}</div>` : ''}
        ${q.explain ? `<div class="small muted">💡 ${esc(q.explain)}</div>` : ''}
        ${!ok && first && !this.o.noRetry ? '<div class="small muted">Bu soruyu birazdan tekrar göreceksin.</div>' : ''}
      </div>
      ${q.say ? speakBtn(q.say) : ''}
      <button class="btn ${ok ? 'ok' : 'bad'}" id="cont">Devam ↵</button></div>`;
    document.body.appendChild(fb);
    $('#cont').onclick = () => this.next();
    setTimeout(() => $('#cont') && $('#cont').focus(), 50);
    if (Store.set.autoplay && q.say && (ok ? !q.listen : true)) setTimeout(() => Speech.say(q.say), ok ? 150 : 400);
    Store.save();
  },
  cloneForRetry(q) {
    const c = { ...q, _retry: true }; if (c.options) c.options = shuffle(c.options); return c;
  },
  addMistake(ref) {
    const m = Store.s.mistakes;
    if (!m.some((x) => x.u === ref.u && x.i === ref.i)) m.push(ref);
    if (m.length > 200) m.shift();
  },
  next() {
    const fb = $('.feedback'); if (fb) fb.remove();
    Speech.stop();
    if (!['learn', 'flash', 'read'].includes(this.cur?.type) && !this.answered) return;
    this.i++; this.render();
  },
  finish() {
    document.body.classList.remove('focus-mode');
    const ms = Date.now() - this.t0;
    const acc = this.total ? this.firstTry / Math.max(1, this.total - this.retried.size) : 1;
    const res = { correct: this.correct, total: this.total, firstTry: this.firstTry, acc: Math.min(1, acc), xp: this.xp, ms, bestCombo: this.bestCombo, wrongs: this.wrongs };
    const bonus = this.o.finishXP ?? 5;
    if (bonus) { Store.addXP(bonus); res.xp += bonus; }
    Store.s.stats.lessons++; Store.save();
    const extra = this.o.onFinish ? this.o.onFinish(res) || {} : {};
    const mins = Math.max(1, Math.round(ms / 60000));
    const needBreak = mins >= Store.set.breakEvery;
    celebrate();
    $('#view').innerHTML = `<div class="lesson-end">
      <div class="big-emoji">${extra.emoji || '🎉'}</div>
      <h1>${extra.title || 'Adım tamamlandı!'}</h1>
      <p class="muted">${extra.sub || 'Küçük adımlar büyük ilerleme demek.'}</p>
      <div class="stat-row">
        <div class="stat"><b>+${res.xp}</b><span>XP</span></div>
        <div class="stat"><b>%${Math.round(res.acc * 100)}</b><span>ilk denemede doğru</span></div>
        <div class="stat"><b>${mins} dk</b><span>süre</span></div>
        ${res.bestCombo >= 3 ? `<div class="stat"><b>⚡${res.bestCombo}</b><span>en iyi seri</span></div>` : ''}
      </div>
      ${needBreak ? `<div class="break-tip">🌿 ${mins} dakikadır çalışıyorsun. Mola zamanı: ${rand(BREAK_TIPS)}</div>` : ''}
      <div class="stack" style="max-width:420px;margin:0 auto">
        ${extra.nextHref ? `<a class="btn primary big" href="${extra.nextHref}">${extra.nextLabel || 'Sıradaki adım →'}</a>` : ''}
        <a class="btn big ${extra.nextHref ? 'ghost' : 'primary'}" href="${extra.backHref || '#/home'}">${extra.backLabel || 'Ana sayfaya dön'}</a>
      </div></div>`;
    UI.refreshTop();
  },
};

/* Klavye kısayolları: 1-4 seçenek, Enter devam */
document.addEventListener('keydown', (e) => {
  if (!document.body.classList.contains('focus-mode') || Modal.isOpen()) return;
  if (e.target.tagName === 'INPUT' && e.key !== 'Enter') return;
  if (e.key === 'Enter') {
    const c = $('#cont') || $('#next');
    if (c && e.target.tagName !== 'BUTTON') { e.preventDefault(); c.click(); }
    else if (!c && $('#check') && !$('#check').disabled && e.target.tagName !== 'INPUT') { e.preventDefault(); $('#check').click(); }
  } else if (/^[1-6]$/.test(e.key)) {
    const o = $$('.options .opt')[+e.key - 1]; if (o && !o.disabled) o.click();
  } else if (e.key === 'Escape') Engine.quit();
});
