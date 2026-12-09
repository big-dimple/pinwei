(() => {
  const scriptEl = document.currentScript;
  const slug = scriptEl?.dataset.slug || location.pathname.replace(/^\/lab\/([^/]+).*$/, '$1');
  const theme = scriptEl?.dataset.theme === 'light' ? 'light' : 'dark';
  const backPos = scriptEl?.dataset.backPos || 'top-left';
  const backOffsetTop = scriptEl?.dataset.backOffsetTop || '';
  const backOffsetBottom = scriptEl?.dataset.backOffsetBottom || '';
  const panelAttr = scriptEl?.dataset.panel || '';
  const labelAttr = scriptEl?.dataset.panelLabels || '';

  const isShot = new URLSearchParams(location.search).get('shot') === '1';
  if (isShot) {
    document.body.classList.add('pw-shot-mode');
  }

  const TOGGLE_LABEL = '控制 / 参数';
  const TOGGLE_LABEL_OPEN = '收起面板';
  const SLIDERS_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>';

  function markSeen() {
    if (isShot) return;
    try {
      const arr = JSON.parse(localStorage.getItem('pw_seen') || '[]');
      const seen = Array.isArray(arr) ? arr : [];
      if (!seen.includes(slug)) {
        seen.push(slug);
        localStorage.setItem('pw_seen', JSON.stringify(seen));
      }
    } catch {}
  }

  function init() {
    markSeen();
    if (!document.querySelector('.pw-back-pill')) {
      const pill = document.createElement('a');
      pill.className = 'pw-back-pill';
      pill.href = `/item/${encodeURIComponent(slug)}/`;
      pill.dataset.theme = theme;
      pill.dataset.pos = backPos;
      pill.textContent = '← 品味小宇宙';
      if (backOffsetTop) pill.style.top = backOffsetTop;
      if (backOffsetBottom) pill.style.bottom = backOffsetBottom;
      document.body.appendChild(pill);
    }

    const selectors = panelAttr
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    const panels = selectors
      .map((sel) => document.querySelector(sel))
      .filter(Boolean);

    if (!panels.length) return;

    const labels = labelAttr.split('|').map((s) => s.trim());
    const anchors = new Map();
    panels.forEach((p, idx) => {
      p.classList.add('pw-drawer-panel');
      if (idx === 0) p.classList.add('pw-drawer-active');
      const anchor = document.createComment('pw-panel-anchor');
      p.parentNode.insertBefore(anchor, p);
      anchors.set(p, anchor);
    });

    const backdrop = document.createElement('div');
    backdrop.className = 'pw-drawer-backdrop';
    document.body.appendChild(backdrop);

    const tabsWrap = document.createElement('div');
    tabsWrap.className = 'pw-drawer-tabs';
    if (panels.length > 1) {
      tabsWrap.classList.add('has-tabs');
      panels.forEach((panel, idx) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'pw-drawer-tab';
        tab.dataset.theme = theme;
        tab.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
        tab.textContent = labels[idx] || (idx === 0 ? '控制参数' : `面板 ${idx + 1}`);
        tab.addEventListener('click', () => {
          panels.forEach((p, j) => p.classList.toggle('pw-drawer-active', j === idx));
          [...tabsWrap.children].forEach((b, j) => b.setAttribute('aria-selected', j === idx ? 'true' : 'false'));
        });
        tabsWrap.appendChild(tab);
      });
    }
    document.body.appendChild(tabsWrap);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'pw-drawer-toggle';
    toggle.dataset.theme = theme;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', TOGGLE_LABEL);
    toggle.innerHTML = `${SLIDERS_ICON}<span class="pw-drawer-toggle-label">${TOGGLE_LABEL}</span>`;
    const toggleLabel = toggle.querySelector('.pw-drawer-toggle-label');

    const mq = window.matchMedia('(max-width: 768px)');
    function syncMount(open) {
      if (open && mq.matches) {
        panels.forEach((p) => {
          if (p.parentNode !== document.body) document.body.insertBefore(p, tabsWrap);
        });
      } else {
        panels.forEach((p) => {
          const anchor = anchors.get(p);
          if (anchor?.parentNode && p.parentNode !== anchor.parentNode) {
            anchor.parentNode.insertBefore(p, anchor);
          }
        });
      }
    }

    function setOpen(open) {
      const next = open && mq.matches;
      syncMount(next);
      document.body.classList.toggle('pw-drawer-open', next);
      toggle.setAttribute('aria-expanded', next ? 'true' : 'false');
      const label = next ? TOGGLE_LABEL_OPEN : TOGGLE_LABEL;
      toggleLabel.textContent = label;
      toggle.setAttribute('aria-label', label);
    }

    mq.addEventListener?.('change', () => {
      if (!mq.matches && document.body.classList.contains('pw-drawer-open')) setOpen(false);
    });

    toggle.addEventListener('click', () => {
      setOpen(!document.body.classList.contains('pw-drawer-open'));
    });

    backdrop.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('pw-drawer-open')) {
        setOpen(false);
      }
    });

    document.body.appendChild(toggle);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
