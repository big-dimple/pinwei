(() => {
  const MAX_LEN = 800;
  const GITHUB_REPO = document.documentElement.dataset.github || 'https://github.com/big-dimple/pinwei';
  const API_BASE = (document.documentElement.dataset.guestbookApi || '/api/guestbook').replace(/\/$/, '');

  let overlay = null;
  let activeTab = 'comment';
  let loaded = false;
  let loading = false;
  let nextBefore = null;
  let lastTrigger = null;

  const esc = (s = '') => String(s).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));

  function pageContext() {
    const workId = document.body.dataset.id || 'home';
    const workTitle = document.body.dataset.workTitle || '';
    return {
      workId,
      workTitle,
      label: workTitle ? `当前作品：${workTitle}` : '品味小宇宙 · 首页',
      context: workTitle ? `${workTitle} (${location.pathname})` : location.pathname,
    };
  }

  function ensureModal() {
    if (overlay) return overlay;
    const ctx = pageContext();
    overlay = document.createElement('div');
    overlay.className = 'gb-overlay';
    overlay.id = 'guestbook-overlay';
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'gb-dialog-title');

    overlay.innerHTML = `
      <div class="gb-backdrop" data-gb-close></div>
      <div class="gb-dialog">
        <div class="gb-head">
          <span class="eyebrow"><span>GUESTBOOK</span><i>·</i><span class="cjk">留言板</span></span>
          <h2 class="gb-title" id="gb-dialog-title">留言板</h2>
          <p class="gb-sub">公开留言经审核后显示 · 意见反馈仅作者可见</p>
          <button class="gb-close" type="button" data-gb-close aria-label="关闭留言板">×</button>
        </div>
        <div class="gb-tabs" role="tablist" aria-label="留言类型">
          <button class="gb-tab" type="button" role="tab" data-gb-tab="comment" aria-selected="true">访客留言</button>
          <button class="gb-tab" type="button" role="tab" data-gb-tab="feedback" aria-selected="false">意见反馈</button>
        </div>
        <div class="gb-body">
          <form class="gb-form" id="gb-form" novalidate>
            <div class="gb-ctx-bar">
              <span class="gb-ctx-pill">${esc(ctx.label)}</span>
              <span id="gb-privacy-note">审核通过后公开显示</span>
            </div>
            <div class="gb-row" id="gb-meta-row">
              <input class="gb-input" id="gb-author" name="author" type="text" maxlength="32" placeholder="昵称（选填，默认匿名访客）" autocomplete="nickname" />
              <input class="gb-input" id="gb-contact" name="contact" type="text" maxlength="80" placeholder="联系方式（选填，仅作者可见）" hidden />
            </div>
            <input class="gb-hp" id="gb-website" name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" />
            <textarea class="gb-textarea" id="gb-content" name="content" maxlength="${MAX_LEN}" placeholder="写下体验感受、建议或想看的作品…"></textarea>
            <div class="gb-form-foot">
              <span class="gb-hint"><span id="gb-count">0</span> / ${MAX_LEN}</span>
              <button class="gb-submit" id="gb-submit" type="submit">提交留言</button>
            </div>
            <p class="gb-feedback-msg" id="gb-status" role="status"></p>
          </form>

          <section id="gb-public-section" aria-label="已公开留言">
            <div class="gb-section-head">
              <span>已公开留言</span>
              <span id="gb-total-label"></span>
            </div>
            <div class="gb-list" id="gb-list"></div>
            <button class="gb-more-btn" id="gb-more" type="button" hidden>加载更早留言</button>
          </section>
        </div>
        <div class="gb-foot">
          <span>免登录 · 审核防刷</span>
          <div class="gb-foot-links">
            <a href="${esc(GITHUB_REPO)}/issues" target="_blank" rel="noopener noreferrer">GitHub Issues ↗</a>
            <a href="${esc(GITHUB_REPO)}" target="_blank" rel="noopener noreferrer">★ Star ↗</a>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    bindModalEvents();
    return overlay;
  }

  function renderWelcomeCard() {
    return `
      <article class="gb-item gb-item--welcome">
        <div class="gb-item-head">
          <div><span class="gb-author">欢迎留言</span></div>
          <span class="gb-date">OPEN 24H</span>
        </div>
        <p class="gb-content">欢迎留下你的体验感受、建议，或推荐你喜欢的有趣网页作品。</p>
      </article>
    `;
  }

  function renderItem(m) {
    const dateStr = String(m.created_at || '').slice(0, 10);
    const replyDate = String(m.replied_at || '').slice(0, 10);
    const workTag = m.work_title ? `<span class="gb-work-tag">${esc(m.work_title)}</span>` : '';
    const replyHtml = m.reply
      ? `<div class="gb-reply">
          <div class="gb-reply-head"><span>作者回复</span>${replyDate ? `<span class="gb-date">${esc(replyDate)}</span>` : ''}</div>
          <p class="gb-reply-body">${esc(m.reply)}</p>
        </div>`
      : '';
    return `
      <article class="gb-item">
        <div class="gb-item-head">
          <div><span class="gb-author">${esc(m.author || '匿名访客')}</span>${workTag}</div>
          <span class="gb-date">${esc(dateStr)}</span>
        </div>
        <p class="gb-content">${esc(m.content)}</p>
        ${replyHtml}
      </article>
    `;
  }

  async function loadMessages(append = false) {
    if (loading) return;
    loading = true;
    const listEl = overlay.querySelector('#gb-list');
    const moreBtn = overlay.querySelector('#gb-more');
    const totalEl = overlay.querySelector('#gb-total-label');
    if (!append) listEl.innerHTML = '<div class="gb-empty">加载留言中…</div>';

    try {
      const qs = new URLSearchParams({ limit: '25' });
      if (append && nextBefore) qs.set('before', String(nextBefore));
      const res = await fetch(`${API_BASE}/messages?${qs.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) throw new Error('service_offline');
      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];
      nextBefore = data.has_more ? data.next_before : null;
      moreBtn.hidden = !nextBefore;

      if (!append) {
        if (items.length === 0) {
          listEl.innerHTML = renderWelcomeCard();
          totalEl.textContent = '虚位以待第一条留言';
        } else {
          listEl.innerHTML = items.map(renderItem).join('');
          totalEl.textContent = `${items.length}${nextBefore ? '+' : ''} 条`;
        }
      } else if (items.length > 0) {
        listEl.insertAdjacentHTML('beforeend', items.map(renderItem).join(''));
      }
      loaded = true;
    } catch {
      if (!append) {
        listEl.innerHTML = `${renderWelcomeCard()}<div class="gb-empty">留言服务连接中，稍后再试或前往右下角 GitHub Issues 交流。</div>`;
        totalEl.textContent = '';
      }
      moreBtn.hidden = true;
    } finally {
      loading = false;
    }
  }

  function switchTab(tab) {
    activeTab = tab === 'feedback' ? 'feedback' : 'comment';
    const isFb = activeTab === 'feedback';
    overlay.querySelectorAll('[data-gb-tab]').forEach((b) => {
      b.setAttribute('aria-selected', b.dataset.gbTab === activeTab ? 'true' : 'false');
    });
    const metaRow = overlay.querySelector('#gb-meta-row');
    const contactEl = overlay.querySelector('#gb-contact');
    const privacyEl = overlay.querySelector('#gb-privacy-note');
    const contentEl = overlay.querySelector('#gb-content');
    const submitEl = overlay.querySelector('#gb-submit');
    const publicSec = overlay.querySelector('#gb-public-section');
    const statusEl = overlay.querySelector('#gb-status');

    metaRow.classList.toggle('gb-row--two', isFb);
    contactEl.hidden = !isFb;
    privacyEl.textContent = isFb ? '仅作者可见，绝不公开' : '审核通过后公开显示';
    contentEl.placeholder = isFb
      ? '发现了页面 Bug、手机适配问题，或有建议想单独发给作者…'
      : '写下体验感受、建议或想看的作品…';
    submitEl.textContent = isFb ? '发送反馈' : '提交留言';
    publicSec.hidden = isFb;
    statusEl.textContent = '';
    statusEl.classList.remove('is-error');
  }

  function bindModalEvents() {
    overlay.querySelectorAll('[data-gb-close]').forEach((el) => el.addEventListener('click', closeGuestbook));
    overlay.querySelectorAll('[data-gb-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.gbTab));
    });

    const contentEl = overlay.querySelector('#gb-content');
    const countEl = overlay.querySelector('#gb-count');
    contentEl.addEventListener('input', () => {
      countEl.textContent = String(contentEl.value.length);
    });

    overlay.querySelector('#gb-more').addEventListener('click', () => loadMessages(true));

    const form = overlay.querySelector('#gb-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = overlay.querySelector('#gb-status');
      const submitEl = overlay.querySelector('#gb-submit');
      const content = contentEl.value.trim();
      statusEl.classList.remove('is-error');

      if (content.length < 2) {
        statusEl.textContent = '请至少写下 2 个字再投递。';
        statusEl.classList.add('is-error');
        contentEl.focus();
        return;
      }

      const ctx = pageContext();
      submitEl.disabled = true;
      statusEl.textContent = '正在投递…';

      try {
        const res = await fetch(`${API_BASE}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            kind: activeTab,
            author: overlay.querySelector('#gb-author').value.trim(),
            contact: activeTab === 'feedback' ? overlay.querySelector('#gb-contact').value.trim() : '',
            content,
            work_id: ctx.workId,
            work_title: ctx.workTitle,
            context: ctx.context,
            website: overlay.querySelector('#gb-website').value.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `提交失败 (${res.status})`);
        contentEl.value = '';
        countEl.textContent = '0';
        statusEl.textContent = activeTab === 'feedback'
          ? '已发送给作者，感谢反馈！'
          : '提交成功！审核通过后就会显示在留言板中。';
      } catch (err) {
        statusEl.textContent = err?.message || '网络开小差了，请稍后再试。';
        statusEl.classList.add('is-error');
      } finally {
        submitEl.disabled = false;
      }
    });
  }

  function openGuestbook(tab = 'comment', trigger = null) {
    lastTrigger = trigger || document.activeElement;
    ensureModal();
    switchTab(tab);
    overlay.hidden = false;
    document.documentElement.classList.add('is-locked');
    requestAnimationFrame(() => overlay.classList.add('is-open'));
    if (!loaded) loadMessages(false);
  }

  function closeGuestbook() {
    if (!overlay || overlay.hidden) return;
    overlay.classList.remove('is-open');
    document.documentElement.classList.remove('is-locked');
    setTimeout(() => {
      if (overlay && !overlay.classList.contains('is-open')) overlay.hidden = true;
    }, 220);
    if (lastTrigger && typeof lastTrigger.focus === 'function') lastTrigger.focus();
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-open-guestbook]');
    if (!trigger) return;
    e.preventDefault();
    openGuestbook(trigger.dataset.guestbookTab || 'comment', trigger);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlay && !overlay.hidden) {
      closeGuestbook();
    }
  });
})();
