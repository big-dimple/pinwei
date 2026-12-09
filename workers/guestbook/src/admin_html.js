export const ADMIN_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex,nofollow" />
  <title>夜场留言簿 · 馆长审核台</title>
  <style>
    :root {
      color-scheme: dark;
      --ink-0: #0d0c0b;
      --ink-1: #161412;
      --ink-2: #1f1c19;
      --paper: #f3eee3;
      --paper-2: #b9b1a2;
      --paper-3: #857d70;
      --line: rgba(243, 238, 227, .12);
      --brass: #d8ba8c;
      --seal: #e5532d;
      --ok: #7fe0b0;
      --warn: #ffb454;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--ink-0);
      color: var(--paper);
      font: 14px/1.65 system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    .wrap { max-width: 900px; margin: 0 auto; padding: 28px 18px 64px; }
    header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 12px; border-bottom: 1px solid var(--line); padding-bottom: 16px; }
    h1 { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: .04em; }
    .sub { color: var(--paper-3); font-size: 12.5px; }
    .auth-box { margin-top: 22px; padding: 18px; background: var(--ink-1); border: 1px solid var(--line); border-radius: 12px; display: flex; gap: 10px; flex-wrap: wrap; }
    input, textarea {
      background: var(--ink-2);
      color: var(--paper);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 9px 12px;
      font: inherit;
    }
    input:focus, textarea:focus { outline: 1.5px solid var(--brass); border-color: var(--brass); }
    .auth-box input { flex: 1; min-width: 220px; }
    button {
      cursor: pointer;
      border: 1px solid var(--line);
      background: var(--ink-2);
      color: var(--paper);
      border-radius: 8px;
      padding: 8px 14px;
      font: 500 13px/1.2 inherit;
      transition: .18s ease;
    }
    button:hover { border-color: var(--brass); }
    button.primary { background: var(--seal); border-color: var(--seal); color: #fff8f2; }
    button.ok { border-color: rgba(127, 224, 176, .4); color: var(--ok); }
    button.danger { border-color: rgba(229, 83, 45, .4); color: #ff8a7a; }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin: 20px 0 14px; }
    .tab.active { background: var(--brass); color: var(--ink-0); border-color: var(--brass); }
    .status-line { min-height: 22px; font-size: 13px; color: var(--brass); margin-bottom: 12px; }
    .list { display: grid; gap: 14px; }
    .card { padding: 16px; background: var(--ink-1); border: 1px solid var(--line); border-radius: 12px; }
    .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 12.5px; color: var(--paper-3); }
    .meta strong { color: var(--paper); font-size: 14px; }
    .badge { padding: 2px 8px; border-radius: 999px; font-size: 11.5px; border: 1px solid var(--line); }
    .badge.pending { color: var(--warn); border-color: rgba(255, 180, 84, .35); }
    .badge.approved { color: var(--ok); border-color: rgba(127, 224, 176, .35); }
    .badge.feedback { color: #9db7ff; border-color: rgba(157, 183, 255, .35); }
    .content { margin: 10px 0; white-space: pre-wrap; word-break: break-word; color: var(--paper); }
    .extra { font-size: 12px; color: var(--paper-3); margin: 4px 0 10px; }
    .reply-box { margin-top: 10px; display: grid; gap: 8px; }
    .reply-box textarea { width: 100%; min-height: 68px; resize: vertical; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    [hidden] { display: none !important; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>夜场留言簿 · 馆长审核台</h1>
        <div class="sub">先审后发 · 公开留言与私密荐藏捉虫分流管理</div>
      </div>
      <button id="logout-btn" hidden>退出令牌</button>
    </header>

    <form id="auth-form" class="auth-box">
      <input id="token-input" type="password" placeholder="输入 ADMIN_TOKEN 进入审核台…" autocomplete="off" required />
      <button class="primary" type="submit">验证进入</button>
    </form>

    <div id="panel" hidden>
      <div class="tabs" id="tabs">
        <button type="button" class="tab active" data-filter="pending">待审核</button>
        <button type="button" class="tab" data-filter="approved">已公开留言</button>
        <button type="button" class="tab" data-filter="feedback">私密荐藏 / 捉虫</button>
        <button type="button" class="tab" data-filter="archived">已归档</button>
        <button type="button" class="tab" data-filter="all">全部</button>
        <button type="button" id="refresh-btn">刷新</button>
      </div>
      <div id="status-line" class="status-line" role="status"></div>
      <div id="list" class="list"></div>
    </div>
  </div>
  <script>
    const BASE = location.pathname.replace(/\\/admin\\/?$/, '');
    const KEY = 'pw_gb_admin_token';
    let token = sessionStorage.getItem(KEY) || '';
    let filter = 'pending';

    const authForm = document.getElementById('auth-form');
    const tokenInput = document.getElementById('token-input');
    const logoutBtn = document.getElementById('logout-btn');
    const panel = document.getElementById('panel');
    const statusLine = document.getElementById('status-line');
    const listEl = document.getElementById('list');

    const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

    async function api(path, opts = {}) {
      const res = await fetch(BASE + path, {
        ...opts,
        headers: {
          'Authorization': 'Bearer ' + token,
          ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
          ...(opts.headers || {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
      return data;
    }

    async function load() {
      statusLine.textContent = '加载中…';
      let qs = '?status=' + encodeURIComponent(filter);
      if (filter === 'feedback') qs = '?status=all&kind=feedback';
      if (filter === 'approved') qs = '?status=approved&kind=comment';
      try {
        const data = await api('/admin/messages' + qs);
        const items = data.items || [];
        statusLine.textContent = '共 ' + items.length + ' 条记录';
        if (!items.length) {
          listEl.innerHTML = '<div class="card" style="color:var(--paper-3)">暂无记录。</div>';
          return;
        }
        listEl.innerHTML = items.map((m) => {
          const isFb = m.kind === 'feedback';
          return '<article class="card" data-id="' + m.id + '">' +
            '<div class="meta">' +
              '<strong>' + esc(m.author || '夜场访客') + '</strong>' +
              '<span class="badge ' + esc(m.status) + '">' + esc(m.status) + '</span>' +
              (isFb ? '<span class="badge feedback">私密荐藏/捉虫</span>' : '<span class="badge">公开留言</span>') +
              (m.work_title ? '<span class="badge">观《' + esc(m.work_title) + '》</span>' : '') +
              '<span>#' + m.id + ' · ' + esc((m.created_at || '').slice(0, 16).replace('T', ' ')) + '</span>' +
            '</div>' +
            '<div class="content">' + esc(m.content) + '</div>' +
            ((m.contact || m.context) ? '<div class="extra">' +
              (m.contact ? '联系：' + esc(m.contact) + '　' : '') +
              (m.context ? '上下文：' + esc(m.context) : '') +
            '</div>' : '') +
            '<div class="reply-box">' +
              '<textarea placeholder="馆长回复（留空则仅改状态）…">' + esc(m.reply || '') + '</textarea>' +
            '</div>' +
            '<div class="actions">' +
              (!isFb && m.status !== 'approved' ? '<button type="button" class="ok" data-act="approve">通过并公开</button>' : '') +
              '<button type="button" class="primary" data-act="reply">' + (!isFb && m.status !== 'approved' ? '回复并公开' : '保存回复') + '</button>' +
              (m.status !== 'archived' ? '<button type="button" data-act="archive">归档</button>' : '') +
              '<button type="button" class="danger" data-act="delete">永久删除</button>' +
            '</div>' +
          '</article>';
        }).join('');
      } catch (err) {
        statusLine.textContent = '加载失败：' + err.message;
        if (/401|403|Unauthorized/i.test(err.message)) showAuth();
      }
    }

    function showPanel() {
      authForm.hidden = true;
      panel.hidden = false;
      logoutBtn.hidden = false;
      load();
    }
    function showAuth() {
      token = '';
      sessionStorage.removeItem(KEY);
      authForm.hidden = false;
      panel.hidden = true;
      logoutBtn.hidden = true;
    }

    authForm.addEventListener('submit', (e) => {
      e.preventDefault();
      token = tokenInput.value.trim();
      if (!token) return;
      sessionStorage.setItem(KEY, token);
      tokenInput.value = '';
      showPanel();
    });
    logoutBtn.addEventListener('click', showAuth);
    document.getElementById('refresh-btn').addEventListener('click', load);

    document.getElementById('tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab[data-filter]');
      if (!btn) return;
      filter = btn.dataset.filter;
      document.querySelectorAll('.tab[data-filter]').forEach((b) => b.classList.toggle('active', b === btn));
      load();
    });

    listEl.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const card = btn.closest('.card');
      const id = card.dataset.id;
      const act = btn.dataset.act;
      const reply = card.querySelector('textarea').value.trim();
      try {
        if (act === 'delete') {
          if (!confirm('确认永久删除 #' + id + ' ？')) return;
          await api('/admin/messages/' + id, { method: 'DELETE' });
        } else if (act === 'approve') {
          await api('/admin/messages/' + id, { method: 'PATCH', body: JSON.stringify({ status: 'approved', reply }) });
        } else if (act === 'reply') {
          const isFb = Boolean(card.querySelector('.badge.feedback'));
          const body = isFb ? { status: 'archived', reply } : { status: 'approved', reply };
          await api('/admin/messages/' + id, { method: 'PATCH', body: JSON.stringify(body) });
        } else if (act === 'archive') {
          await api('/admin/messages/' + id, { method: 'PATCH', body: JSON.stringify({ status: 'archived', reply }) });
        }
        load();
      } catch (err) {
        statusLine.textContent = '操作失败：' + err.message;
      }
    });

    if (token) showPanel();
  </script>
</body>
</html>`;
