/* 品味小宇宙 — 实验室「闯关课」统一框架
 *
 * 一关 = 一个问题 → 一个动作 → 一个看得见的结果 → 一张知识卡 + 一道小测。
 * 本文件只负责壳：顶部关卡条、底部教练卡、即时反馈、手势引导、结算卡、知识卡册与星级存档；
 * 每关怎么玩由各实验室自己写。
 *
 *   const quest = window.PW_QUEST.create({
 *     slug, courseTitle, accent, levels: [{ id, icon, name }], onEnter(index), onFree(),
 *   });
 *   quest.go(0);
 *   quest.coach({ icon, text, sub, meter, buttons });
 *   quest.complete({ perfStars, perfText, card, quiz });
 */
(() => {
  if (window.PW_QUEST) return;

  const h = (tag, cls, html) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (html != null) el.innerHTML = html;
    return el;
  };
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const starText = (n) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));

  function loadSave(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || '{}');
      return { stars: raw && typeof raw.stars === 'object' && raw.stars ? raw.stars : {} };
    } catch {
      return { stars: {} };
    }
  }

  function create(cfg) {
    const levels = cfg.levels || [];
    const storageKey = cfg.storageKey || `pw_quest_${cfg.slug || 'lab'}_v1`;
    const save = loadSave(storageKey);
    const persist = () => {
      try { localStorage.setItem(storageKey, JSON.stringify(save)); } catch {}
    };
    let index = -1;
    let judgeTimer = 0;
    let resultOpen = false;

    const root = h('div', 'pwq');
    root.hidden = true;
    if (cfg.accent) root.style.setProperty('--pwq-accent', cfg.accent);
    if (cfg.accentInk) root.style.setProperty('--pwq-accent-ink', cfg.accentInk);

    // ---------- 关卡条 ----------
    const strip = h('div', 'pwq-strip');
    const pipsEl = h('div', 'pwq-pips');
    pipsEl.setAttribute('role', 'tablist');
    pipsEl.setAttribute('aria-label', cfg.courseTitle || '关卡');
    const pips = levels.map((lv, i) => {
      const b = h('button', 'pwq-pip', `<span class="pwq-pip-ico" aria-hidden="true">${lv.icon || i + 1}</span>`);
      b.type = 'button';
      b.title = `第 ${i + 1} 课 · ${lv.name}`;
      b.setAttribute('aria-label', b.title);
      b.addEventListener('click', () => { if (i !== index || resultOpen) go(i); });
      pipsEl.appendChild(b);
      return b;
    });
    const titleEl = h('div', 'pwq-strip-title');
    const kickerEl = h('span', 'pwq-strip-kicker');
    const nameEl = h('span', 'pwq-strip-name');
    titleEl.append(kickerEl, nameEl);
    const tools = h('div', 'pwq-strip-tools');
    let bgmBtn = null;
    if (cfg.onBgm) {
      bgmBtn = h('button', 'pwq-tool pwq-tool-bgm', '♫<span class="pwq-tool-txt"> 配乐</span>');
      bgmBtn.type = 'button';
      bgmBtn.title = '开关背景钢琴配乐';
      bgmBtn.setAttribute('aria-pressed', 'true');
      bgmBtn.addEventListener('click', () => {
        const next = cfg.onBgm();
        if (typeof next === 'boolean') syncBgm(next);
      });
      tools.appendChild(bgmBtn);
    }
    const syncBgm = (on) => {
      if (!bgmBtn) return;
      bgmBtn.classList.toggle('is-off', !on);
      bgmBtn.setAttribute('aria-pressed', String(Boolean(on)));
    };
    const bookBtn = h('button', 'pwq-tool', '📖<span class="pwq-tool-txt"> 知识卡</span>');
    bookBtn.type = 'button';
    bookBtn.title = '翻看已经收集的知识卡';
    bookBtn.addEventListener('click', () => openBook());
    tools.appendChild(bookBtn);
    if (cfg.onFree) {
      const freeBtn = h('button', 'pwq-tool', cfg.freeLabel || '🔭<span class="pwq-tool-txt"> 自由探索</span>');
      freeBtn.type = 'button';
      freeBtn.title = cfg.freeTitle || '离开课程，自由摆弄';
      freeBtn.addEventListener('click', () => cfg.onFree());
      tools.appendChild(freeBtn);
    }
    strip.append(pipsEl, titleEl, tools);

    // ---------- 教练卡 ----------
    const coachEl = h('div', 'pwq-coach');
    coachEl.hidden = true;
    const coachHead = h('div', 'pwq-coach-head');
    const coachIco = h('div', 'pwq-coach-ico');
    coachIco.setAttribute('aria-hidden', 'true');
    const coachCopy = h('div', 'pwq-coach-copy');
    const coachText = h('div', 'pwq-coach-text');
    coachText.setAttribute('aria-live', 'polite');
    const coachSub = h('div', 'pwq-coach-sub');
    coachCopy.append(coachText, coachSub);
    coachHead.append(coachIco, coachCopy);
    const meterEl = h('div', 'pwq-meter');
    meterEl.hidden = true;
    const meterLabel = h('span', 'pwq-meter-label');
    const meterTrack = h('div', 'pwq-meter-track');
    const meterZone = h('div', 'pwq-meter-zone');
    meterZone.hidden = true;
    const meterFill = h('div', 'pwq-meter-fill');
    meterTrack.append(meterZone, meterFill);
    const meterVal = h('span', 'pwq-meter-val');
    meterEl.append(meterLabel, meterTrack, meterVal);
    const slot = h('div', 'pwq-slot');
    const btnsEl = h('div', 'pwq-btns');
    coachEl.append(coachHead, meterEl, slot, btnsEl);

    const judgeEl = h('div', 'pwq-judge');
    judgeEl.setAttribute('aria-live', 'polite');
    const fingerEl = h('div', 'pwq-finger', '<span class="pwq-finger-hand" aria-hidden="true">👆</span><span class="pwq-finger-label"></span>');
    const fingerLabel = fingerEl.querySelector('.pwq-finger-label');
    const veil = h('div', 'pwq-veil');
    veil.hidden = true;
    veil.setAttribute('role', 'dialog');
    veil.setAttribute('aria-modal', 'true');

    root.append(strip, coachEl, judgeEl, fingerEl, veil);
    (cfg.mount || document.body).appendChild(root);

    function syncPips() {
      let total = 0;
      pips.forEach((b, i) => {
        const s = save.stars[levels[i].id] || 0;
        total += s;
        b.classList.toggle('is-active', i === index);
        b.classList.toggle('is-done', s > 0);
        b.dataset.stars = s > 0 ? starText(s) : '';
        b.setAttribute('aria-selected', i === index ? 'true' : 'false');
      });
      const lv = levels[index];
      kickerEl.textContent = lv ? `第 ${index + 1} / ${levels.length} 课` : (cfg.courseTitle || '');
      // 关卡名「主题 · 副题」：窄屏只留主题
      const [main, ...rest] = lv ? lv.name.split(' · ') : [''];
      nameEl.innerHTML = `<span>${main}</span>${rest.length ? `<span class="pwq-name-rest"> · ${rest.join(' · ')}</span>` : ''}`;
      return total;
    }

    function makeBtn(def) {
      const b = h('button', 'pwq-btn', def.label + (def.key ? `<kbd>${def.key}</kbd>` : ''));
      b.type = 'button';
      if (def.tone) b.dataset.tone = def.tone;
      if (def.pulse) b.dataset.pulse = '1';
      if (def.id) b.dataset.id = def.id;
      if (def.disabled) b.disabled = true;
      // 按下即触发（节奏类操作不能等到抬手），同时兼容键盘回车
      if (def.onDown) {
        b.addEventListener('pointerdown', (e) => {
          if (b.disabled) return;
          e.preventDefault();
          b.classList.add('is-down');
          def.onDown(e);
        });
        const up = (e) => { b.classList.remove('is-down'); def.onUp?.(e); };
        b.addEventListener('pointerup', up);
        b.addEventListener('pointercancel', up);
        b.addEventListener('pointerleave', up);
        b.addEventListener('keydown', (e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); e.stopPropagation(); def.onDown(e); }
        });
        b.addEventListener('keyup', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); def.onUp?.(e); }
        });
        b.addEventListener('contextmenu', (e) => e.preventDefault());
      } else if (def.onClick) {
        b.addEventListener('click', (e) => { if (!b.disabled) def.onClick(e); });
      }
      return b;
    }

    function setMeter(m) {
      if (!m) { meterEl.hidden = true; return; }
      meterEl.hidden = false;
      if (m.label != null) meterLabel.textContent = m.label;
      if (m.mode) meterEl.dataset.mode = m.mode; else if (m.mode === '') delete meterEl.dataset.mode;
      if (m.zone !== undefined) {
        if (m.zone) {
          meterZone.hidden = false;
          meterZone.style.left = `${clamp01(m.zone[0]) * 100}%`;
          meterZone.style.width = `${clamp01(m.zone[1] - m.zone[0]) * 100}%`;
        } else {
          meterZone.hidden = true;
        }
      }
      if (m.value != null) {
        const pct = `${clamp01(m.value) * 100}%`;
        if (meterEl.dataset.mode === 'needle') meterFill.style.left = pct; else meterFill.style.width = pct;
      }
      if (m.text != null) meterVal.textContent = m.text;
      if (m.tone !== undefined) { if (m.tone) meterEl.dataset.tone = m.tone; else delete meterEl.dataset.tone; }
    }

    /** 更新教练卡。只传需要变化的字段；buttons 传数组则整组替换，传 null 清空。 */
    function coach(c = {}) {
      coachEl.hidden = false;
      if (c.icon != null) coachIco.textContent = c.icon;
      if (c.text != null && coachText.innerHTML !== c.text) {
        coachText.innerHTML = c.text;
        coachEl.classList.remove('is-bump');
        void coachEl.offsetWidth;
        coachEl.classList.add('is-bump');
      }
      if (c.sub !== undefined) coachSub.innerHTML = c.sub || '';
      if (c.meter !== undefined) {
        if (c.meter) { delete meterEl.dataset.mode; delete meterEl.dataset.tone; meterZone.hidden = true; meterFill.style.left = ''; meterFill.style.width = ''; }
        setMeter(c.meter);
      }
      if (c.buttons !== undefined) {
        btnsEl.replaceChildren(...(c.buttons || []).map(makeBtn));
      }
    }

    function judge(text, tone = '') {
      judgeEl.textContent = text;
      judgeEl.dataset.tone = tone;
      judgeEl.classList.remove('is-show');
      void judgeEl.offsetWidth;
      judgeEl.classList.add('is-show');
      clearTimeout(judgeTimer);
      judgeTimer = setTimeout(() => judgeEl.classList.remove('is-show'), 1500);
    }

    /** 幽灵手指：point(x, y, label) 指向一点（视口坐标）；point(null) 收起。 */
    function point(x, y, label = '', mode = 'tap') {
      if (x == null) { fingerEl.classList.remove('is-on'); return; }
      fingerEl.dataset.mode = mode;
      fingerEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      fingerLabel.textContent = label;
      fingerEl.classList.add('is-on');
    }

    function closeVeil() {
      resultOpen = false;
      veil.classList.remove('is-in');
      veil.hidden = true;
      veil.replaceChildren();
      root.classList.remove('is-quiet');
    }

    function openVeil(card) {
      veil.replaceChildren(card);
      veil.hidden = false;
      root.classList.add('is-quiet');
      point(null);
      requestAnimationFrame(() => veil.classList.add('is-in'));
    }

    function go(i, opts = {}) {
      if (i < 0 || i >= levels.length) return;
      closeVeil();
      index = i;
      slot.replaceChildren();
      btnsEl.replaceChildren();
      meterEl.hidden = true;
      coachSub.innerHTML = '';
      point(null);
      syncPips();
      root.hidden = false;
      cfg.onEnter?.(i, opts);
    }

    /**
     * 结算：表现星（1–2）+ 小测答对再 +1。
     * r = { perfStars, perfText, card: { title, body, fact }, quiz: { q, options, answer, why } }
     */
    function complete(r = {}) {
      const lv = levels[index];
      if (!lv || resultOpen) return;
      resultOpen = true;
      const isLast = index === levels.length - 1;
      let stars = Math.max(1, Math.min(2, r.perfStars || 1));
      const commit = () => {
        const prev = save.stars[lv.id] || 0;
        if (stars > prev) { save.stars[lv.id] = stars; persist(); }
        syncPips();
        cfg.onStars?.(lv.id, save.stars[lv.id], index);
      };
      commit();

      const card = h('div', 'pwq-card');
      const top = h('div', 'pwq-card-top');
      top.appendChild(h('span', 'pwq-card-kicker', `✓ 第 ${index + 1} 课完成`));
      const starsEl = h('div', 'pwq-stars');
      starsEl.setAttribute('aria-label', `${stars} 星`);
      const starEls = [0, 1, 2].map(() => { const s = h('span', 'pwq-star', '★'); starsEl.appendChild(s); return s; });
      const paintStars = () => starEls.forEach((s, k) => setTimeout(() => s.classList.toggle('is-on', k < stars), 160 + k * 170));
      top.appendChild(starsEl);
      card.appendChild(top);
      card.appendChild(h('h2', 'pwq-card-title', r.card?.title || lv.name));
      card.appendChild(h('div', 'pwq-card-perf', r.perfText || ''));
      const know = h('div', 'pwq-know');
      know.appendChild(h('div', 'pwq-know-tag', '💡 知识卡'));
      know.appendChild(h('p', 'pwq-know-body', r.card?.body || ''));
      know.appendChild(h('p', 'pwq-know-fact', r.card?.fact || ''));
      card.appendChild(know);

      const btns = h('div', 'pwq-card-btns');
      const retry = makeBtn({ label: '↺ 再玩一次', tone: 'ghost', onClick: () => go(index, { replay: true }) });
      const next = makeBtn({
        label: isLast ? (cfg.finishLabel || '🎓 看成绩单') : '下一课 →',
        onClick: () => { if (isLast) openSummary(); else go(index + 1); },
      });

      if (r.quiz) {
        const quiz = h('div', 'pwq-quiz');
        quiz.appendChild(h('div', 'pwq-quiz-q', `<small>考考你 · 答对再得 ★</small>${r.quiz.q}`));
        const opts = h('div', 'pwq-quiz-opts');
        const why = h('div', 'pwq-quiz-why');
        const optBtns = r.quiz.options.map((label, k) => {
          const ob = h('button', 'pwq-opt', label);
          ob.type = 'button';
          ob.addEventListener('click', () => {
            const ok = k === r.quiz.answer;
            optBtns.forEach((x, j) => { x.disabled = true; if (j === r.quiz.answer) x.classList.add('is-right'); });
            if (!ok) ob.classList.add('is-wrong');
            why.innerHTML = `${ok ? '<b>答对了！</b>' : '<b>差一点。</b>'}${r.quiz.why || ''}`;
            if (ok) { stars = Math.min(3, stars + 1); commit(); paintStars(); cfg.sfx?.('quizRight'); } else { cfg.sfx?.('quizWrong'); }
            next.dataset.pulse = '1';
          });
          opts.appendChild(ob);
          return ob;
        });
        quiz.append(opts, why);
        card.appendChild(quiz);
      } else {
        next.dataset.pulse = '1';
      }
      btns.append(retry, next);
      card.appendChild(btns);
      openVeil(card);
      paintStars();
      cfg.sfx?.('clear');
    }

    function bookList() {
      const list = h('div', 'pwq-book-list');
      levels.forEach((lv, i) => {
        const s = save.stars[lv.id] || 0;
        const item = h('div', `pwq-book-item${s ? '' : ' is-locked'}`);
        item.appendChild(h('div', 'pwq-book-head', `<span>${lv.icon || ''}</span><span>第 ${i + 1} 课 · ${lv.name}</span><span>${s ? starText(s) : '未解锁'}</span>`));
        item.appendChild(h('p', 'pwq-book-body', s ? (lv.card || '') : '完成这一课，就能收下这张知识卡。'));
        list.appendChild(item);
      });
      return list;
    }

    function openBook() {
      const total = syncPips();
      const card = h('div', 'pwq-card pwq-book');
      const top = h('div', 'pwq-card-top');
      top.appendChild(h('span', 'pwq-card-kicker', `📖 知识卡册 · ${total} / ${levels.length * 3} ★`));
      card.appendChild(top);
      card.appendChild(h('h2', 'pwq-card-title', cfg.courseTitle || '知识卡'));
      card.appendChild(bookList());
      const btns = h('div', 'pwq-card-btns');
      btns.appendChild(makeBtn({ label: '继续', onClick: () => { closeVeil(); cfg.onResume?.(); } }));
      card.appendChild(btns);
      resultOpen = true;
      openVeil(card);
      cfg.onPause?.();
    }

    function openSummary() {
      const total = syncPips();
      const max = levels.length * 3;
      const card = h('div', 'pwq-card pwq-book');
      const top = h('div', 'pwq-card-top');
      top.appendChild(h('span', 'pwq-card-kicker', `🎓 结业 · ${total} / ${max} ★`));
      card.appendChild(top);
      card.appendChild(h('h2', 'pwq-card-title', total >= max ? (cfg.perfectTitle || '全部满星，毕业！') : (cfg.finishTitle || '课程完成！')));
      card.appendChild(h('div', 'pwq-card-perf', total >= max ? (cfg.perfectText || '每一关都拿到了三颗星。') : '没拿满星的关卡可以点顶部图标重玩。'));
      card.appendChild(bookList());
      const btns = h('div', 'pwq-card-btns');
      if (cfg.onFree) btns.appendChild(makeBtn({ label: cfg.freeCta || '🔭 去自由探索', onClick: () => { closeVeil(); cfg.onFree(); } }));
      btns.appendChild(makeBtn({ label: '↺ 从第 1 课重玩', tone: 'ghost', onClick: () => go(0, { replay: true }) }));
      card.appendChild(btns);
      resultOpen = true;
      openVeil(card);
      cfg.sfx?.('finish');
    }

    syncPips();

    return {
      root,
      slot,
      levels,
      get index() { return index; },
      get busy() { return resultOpen; },
      stars: (id) => save.stars[id] || 0,
      totalStars: () => levels.reduce((a, lv) => a + (save.stars[lv.id] || 0), 0),
      /** 第一关未通关的索引（全通则回到 0） */
      firstOpen: () => { const k = levels.findIndex((lv) => !(save.stars[lv.id] > 0)); return k < 0 ? 0 : k; },
      go,
      coach,
      meter: setMeter,
      judge,
      point,
      complete,
      openBook,
      openSummary,
      show() { root.hidden = false; },
      hide() { closeVeil(); point(null); root.hidden = true; },
      setBgm: syncBgm,
      button: (id) => btnsEl.querySelector(`[data-id="${id}"]`),
    };
  }

  window.PW_QUEST = { create };
})();
