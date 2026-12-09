import assert from 'node:assert/strict';
import worker from './src/index.js';

function createMockD1() {
  const rows = [];
  let seq = 0;

  return {
    rows,
    prepare(sql) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      return {
        bind(...args) {
          return {
            async all() {
              if (normalized.startsWith('SELECT id, work_id, work_title, author, content, reply, replied_at, created_at FROM messages')) {
                let idx = 0;
                let filtered = rows.filter((r) => r.kind === 'comment' && r.status === 'approved');
                if (normalized.includes('id < ?')) {
                  const before = args[idx++];
                  filtered = filtered.filter((r) => r.id < before);
                }
                if (normalized.includes('work_id = ?')) {
                  const work = args[idx++];
                  filtered = filtered.filter((r) => r.work_id === work);
                }
                const limit = args[idx++];
                const results = filtered
                  .slice()
                  .sort((a, b) => b.id - a.id)
                  .slice(0, limit)
                  .map(({ id, work_id, work_title, author, content, reply, replied_at, created_at }) => ({
                    id, work_id, work_title, author, content, reply, replied_at, created_at,
                  }));
                return { results };
              }
              if (normalized.startsWith('SELECT id, kind, work_id, work_title, author, contact, content')) {
                let idx = 0;
                let filtered = rows.slice();
                if (normalized.includes('status = ?')) {
                  const status = args[idx++];
                  filtered = filtered.filter((r) => r.status === status);
                }
                if (normalized.includes('kind = ?')) {
                  const kind = args[idx++];
                  filtered = filtered.filter((r) => r.kind === kind);
                }
                filtered.sort((a, b) => b.id - a.id);
                return { results: filtered };
              }
              throw new Error(`Unexpected all() SQL: ${normalized}`);
            },
            async first() {
              if (normalized.startsWith('SELECT created_at FROM messages WHERE ip_hash = ?')) {
                const hash = args[0];
                const matches = rows.filter((r) => r.ip_hash === hash).sort((a, b) => b.id - a.id);
                return matches[0] ? { created_at: matches[0].created_at } : null;
              }
              if (normalized.startsWith('SELECT id, kind, status, reply FROM messages WHERE id = ?')) {
                const id = args[0];
                const hit = rows.find((r) => r.id === id);
                return hit ? { id: hit.id, kind: hit.kind, status: hit.status, reply: hit.reply } : null;
              }
              throw new Error(`Unexpected first() SQL: ${normalized}`);
            },
            async run() {
              if (normalized.startsWith('INSERT INTO messages')) {
                const [kind, work_id, work_title, author, contact, content, context, ip_hash, country] = args;
                const row = {
                  id: ++seq,
                  kind,
                  work_id,
                  work_title,
                  author,
                  contact,
                  content,
                  context,
                  status: 'pending',
                  reply: '',
                  replied_at: '',
                  ip_hash,
                  country,
                  created_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
                };
                rows.push(row);
                return { meta: { last_row_id: row.id } };
              }
              if (normalized.startsWith('UPDATE messages SET status = ?, reply = ?, replied_at = ? WHERE id = ?')) {
                const [status, reply, replied_at, id] = args;
                const hit = rows.find((r) => r.id === id);
                if (hit) {
                  hit.status = status;
                  hit.reply = reply;
                  hit.replied_at = replied_at;
                }
                return { meta: { changes: hit ? 1 : 0 } };
              }
              if (normalized.startsWith('DELETE FROM messages WHERE id = ?')) {
                const id = args[0];
                const idx = rows.findIndex((r) => r.id === id);
                if (idx >= 0) rows.splice(idx, 1);
                return { meta: { changes: idx >= 0 ? 1 : 0 } };
              }
              throw new Error(`Unexpected run() SQL: ${normalized}`);
            },
          };
        },
      };
    },
  };
}

const DB = createMockD1();
const ENV = {
  DB,
  ALLOWED_ORIGINS: 'https://hp666.cc',
  ADMIN_TOKEN: 'test-secret-token',
  IP_SALT: 'salt-123',
  COOLDOWN_SECONDS: '60',
};

const req = (path, init = {}) => worker.fetch(new Request(`https://hp666.cc${path}`, init), ENV);

// 1. Health & admin HTML
{
  const r = await req('/api/guestbook/health');
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.ok, true);

  const a = await req('/api/guestbook/admin');
  assert.equal(a.status, 200);
  assert.match(await a.text(), /夜场留言簿 · 馆长审核台/);
}

// 2. Origin check blocks unknown origin
{
  const r = await req('/api/guestbook/messages', {
    method: 'POST',
    headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: '非法来源测试' }),
  });
  assert.equal(r.status, 403);
}

// 3. Honeypot pretends 201 but does not insert
{
  const r = await req('/api/guestbook/messages', {
    method: 'POST',
    headers: { Origin: 'https://hp666.cc', 'CF-Connecting-IP': '1.2.3.4', 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: '垃圾机器人广告', website: 'http://spam.bot' }),
  });
  assert.equal(r.status, 201);
  assert.equal(DB.rows.length, 0);
}

// 4. Valid comment saved as pending, invisible publicly until approved
{
  const r = await req('/api/guestbook/messages', {
    method: 'POST',
    headers: { Origin: 'https://hp666.cc', 'CF-Connecting-IP': '10.0.0.1', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind: 'comment',
      author: '观星客',
      work_id: 'kerr-black-hole',
      work_title: '克尔旋转黑洞',
      content: '六堂闯关课太直观了，第一次真正看懂光子球！',
    }),
  });
  assert.equal(r.status, 201);
  const pubBefore = await (await req('/api/guestbook/messages')).json();
  assert.equal(pubBefore.items.length, 0);
}

// 5. Same IP within cooldown gets 429
{
  const r = await req('/api/guestbook/messages', {
    method: 'POST',
    headers: { Origin: 'https://hp666.cc', 'CF-Connecting-IP': '10.0.0.1', 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: '连发测试被限流' }),
  });
  assert.equal(r.status, 429);
}

// 6. Private feedback cannot be approved or leaked
{
  const r = await req('/api/guestbook/messages', {
    method: 'POST',
    headers: { Origin: 'https://hp666.cc', 'CF-Connecting-IP': '10.0.0.2', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind: 'feedback',
      author: '热心访客',
      contact: 'user@example.com',
      content: '推荐收录一个有趣的波浪模拟站点',
      context: '/item/spectra/',
    }),
  });
  assert.equal(r.status, 201);

  const unauth = await req('/api/guestbook/admin/messages');
  assert.equal(unauth.status, 401);

  const tryApproveFb = await req('/api/guestbook/admin/messages/2', {
    method: 'PATCH',
    headers: { Authorization: 'Bearer test-secret-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'approved' }),
  });
  assert.equal(tryApproveFb.status, 400);
}

// 7. Admin approves comment #1 with curator reply -> now visible publicly without contact/ip_hash
{
  const patch = await req('/api/guestbook/admin/messages/1', {
    method: 'PATCH',
    headers: { Authorization: 'Bearer test-secret-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'approved', reply: '感谢喜欢，黑洞的光帽子确实是最迷人的部分！' }),
  });
  assert.equal(patch.status, 200);

  const pub = await (await req('/api/guestbook/messages')).json();
  assert.equal(pub.items.length, 1);
  assert.equal(pub.items[0].author, '观星客');
  assert.equal(pub.items[0].work_title, '克尔旋转黑洞');
  assert.match(pub.items[0].reply, /光帽子/);
  assert.equal('ip_hash' in pub.items[0], false);
  assert.equal('contact' in pub.items[0], false);

  // Filter by work_id
  const byWork = await (await req('/api/guestbook/messages?work=kerr-black-hole')).json();
  assert.equal(byWork.items.length, 1);
  const otherWork = await (await req('/api/guestbook/messages?work=lightwatch')).json();
  assert.equal(otherWork.items.length, 0);
}

// 8. Admin delete
{
  const del = await req('/api/guestbook/admin/messages/2', {
    method: 'DELETE',
    headers: { Authorization: 'Bearer test-secret-token' },
  });
  assert.equal(del.status, 200);
  assert.equal(DB.rows.length, 1);
}

console.log('[PASS] pinwei-guestbook Worker tests: all 8 suites passed.');
