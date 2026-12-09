(() => {
  if (window.PW_FUN) return;

  let wrapEl = null;
  let cardEl = null;
  let toggleEl = null;
  let badgeEl = null;
  let insightEl = null;
  let listEl = null;
  let currentCfg = null;
  const completed = new Set();

  function ensureCss() {
    if (document.querySelector('link[href*="lab-fun.css"]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '../_shared/lab-fun.css';
    document.head.appendChild(link);
  }

  function updateBadge() {
    if (!badgeEl || !currentCfg) return;
    const total = currentCfg.missions.length;
    const all = total > 0 && completed.size >= total;
    wrapEl?.classList.toggle('is-complete', all);
    badgeEl.textContent = all ? `✓ ${total}/${total}` : `${completed.size}/${total}`;
  }

  function showInsight(text, isSuccess = false) {
    if (!insightEl) return;
    insightEl.hidden = !text;
    insightEl.textContent = text || '';
    insightEl.dataset.state = isSuccess ? 'ok' : 'hint';
  }

  function markDone(id, customMsg) {
    if (!currentCfg) return;
    completed.add(id);
    const btn = listEl?.querySelector(`[data-mission="${id}"]`);
    if (btn) {
      btn.classList.add('is-done');
      const st = btn.querySelector('.pw-fun-status');
      if (st) st.textContent = '✓ 已体验';
    }
    const m = currentCfg.missions.find((x) => x.id === id);
    showInsight(customMsg || m?.insight || '', true);
    updateBadge();
    if (completed.size >= currentCfg.missions.length) wrapEl?.classList.add('is-complete');
    window.PW_AUDIO?.missionClear();
  }

  function openCard(open) {
    if (!cardEl || !toggleEl) return;
    cardEl.hidden = !open;
    toggleEl.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function init(cfg) {
    ensureCss();
    currentCfg = cfg;
    if (wrapEl) wrapEl.remove();

    wrapEl = document.createElement('div');
    wrapEl.className = 'pw-fun-wrap';
    wrapEl.dataset.theme = cfg.theme === 'light' ? 'light' : 'dark';
    if (cfg.pos) wrapEl.dataset.pos = cfg.pos;

    toggleEl = document.createElement('button');
    toggleEl.type = 'button';
    toggleEl.className = 'pw-fun-toggle';
    toggleEl.setAttribute('aria-expanded', 'false');
    toggleEl.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 3.5h5M10.5 3.5v6L5 19a1.6 1.6 0 0 0 1.4 2.4h11.2A1.6 1.6 0 0 0 19 19l-5.5-9.5v-6M7.6 15.5h8.8"/></svg><span>趣味玩法</span><span class="pw-fun-badge">0/0</span>';
    badgeEl = toggleEl.querySelector('.pw-fun-badge');

    cardEl = document.createElement('div');
    cardEl.className = 'pw-fun-card';
    cardEl.hidden = true;

    const head = document.createElement('div');
    head.className = 'pw-fun-head';
    head.innerHTML = `<span class="pw-fun-title">${cfg.title || '互动探索任务'}</span>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pw-fun-close';
    closeBtn.setAttribute('aria-label', '收起趣味玩法');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => openCard(false));
    head.appendChild(closeBtn);

    listEl = document.createElement('div');
    listEl.className = 'pw-fun-missions';

    cfg.missions.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pw-fun-btn';
      btn.dataset.mission = m.id;
      btn.innerHTML = `<span>${m.emoji || '▶'} ${m.label}</span><span class="pw-fun-status">${m.deferComplete ? '待挑战' : '点我试试'}</span>`;
      btn.addEventListener('click', () => {
        window.PW_AUDIO?.unlock();
        try { m.action?.({ markDone }); } catch (err) { console.error(err); }
        if (m.deferComplete) {
          showInsight(m.hint || m.insight, false);
          window.PW_AUDIO?.uiPop();
        } else {
          markDone(m.id);
        }
      });
      listEl.appendChild(btn);
    });

    insightEl = document.createElement('div');
    insightEl.className = 'pw-fun-insight';
    insightEl.hidden = true;

    cardEl.append(head, listEl, insightEl);
    wrapEl.append(toggleEl, cardEl);

    toggleEl.addEventListener('click', () => {
      window.PW_AUDIO?.unlock();
      window.PW_AUDIO?.uiPop();
      openCard(cardEl.hidden);
    });

    document.body.appendChild(wrapEl);
    updateBadge();
  }

  window.PW_FUN = { init, markDone, showInsight, openCard };
})();
