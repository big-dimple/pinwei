#!/usr/bin/env node
/**
 * 终端快捷审核脚本：
 *   set GUESTBOOK_BASE=https://hp666.cc/api/guestbook
 *   set GUESTBOOK_ADMIN_TOKEN=你的密钥
 *   node admin.mjs pending
 *   node admin.mjs approve 1
 *   node admin.mjs reply 1 "感谢来逛夜场！"
 *   node admin.mjs archive 2
 *   node admin.mjs delete 3
 */
const base = (process.env.GUESTBOOK_BASE || 'https://hp666.cc/api/guestbook').replace(/\/$/, '');
const token = (process.env.GUESTBOOK_ADMIN_TOKEN || '').trim();
const [cmd, idArg, ...rest] = process.argv.slice(2);

if (!token) {
  console.error('请先设置环境变量 GUESTBOOK_ADMIN_TOKEN');
  process.exit(1);
}

async function call(path, opts = {}) {
  const res = await fetch(`${base}${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`HTTP ${res.status}:`, data);
    process.exit(1);
  }
  return data;
}

if (!cmd || cmd === 'pending' || cmd === 'approved' || cmd === 'archived' || cmd === 'all') {
  const status = cmd || 'pending';
  const data = await call(`/admin/messages?status=${encodeURIComponent(status)}`);
  for (const m of data.items || []) {
    console.log(`#${m.id} [${m.kind}/${m.status}] ${m.author} (${m.work_title || m.work_id}) @ ${m.created_at}`);
    console.log(`  ${m.content}`);
    if (m.contact) console.log(`  联系: ${m.contact}`);
    if (m.reply) console.log(`  馆长回复: ${m.reply}`);
  }
  console.log(`共 ${(data.items || []).length} 条`);
} else if (cmd === 'approve' && idArg) {
  console.log(await call(`/admin/messages/${idArg}`, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) }));
} else if (cmd === 'reply' && idArg) {
  const reply = rest.join(' ').trim();
  console.log(await call(`/admin/messages/${idArg}`, { method: 'PATCH', body: JSON.stringify({ status: 'approved', reply }) }));
} else if (cmd === 'archive' && idArg) {
  console.log(await call(`/admin/messages/${idArg}`, { method: 'PATCH', body: JSON.stringify({ status: 'archived' }) }));
} else if (cmd === 'delete' && idArg) {
  console.log(await call(`/admin/messages/${idArg}`, { method: 'DELETE' }));
} else {
  console.log('用法: node admin.mjs <pending|approved|archived|all|approve ID|reply ID TEXT|archive ID|delete ID>');
}
