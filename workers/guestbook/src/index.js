import { ADMIN_HTML } from './admin_html.js';

const MAX_BODY_BYTES = 4096;
const MAX_AUTHOR_LEN = 32;
const MAX_CONTACT_LEN = 80;
const MAX_CONTENT_LEN = 800;
const MAX_WORK_ID_LEN = 48;
const MAX_WORK_TITLE_LEN = 64;
const MAX_CONTEXT_LEN = 200;
const DEFAULT_AUTHOR = '夜场访客';

function parseAllowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || 'https://hp666.cc')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function getRequestOrigin(request) {
  const origin = request.headers.get('Origin');
  if (origin) return origin;
  const referer = request.headers.get('Referer');
  if (!referer) return '';
  try {
    return new URL(referer).origin;
  } catch {
    return '';
  }
}

function corsHeaders(origin, allowed) {
  const headers = {
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  };
  if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function normalizePath(pathname) {
  const stripped = pathname.replace(/^\/api\/guestbook(?=\/|$)/, '');
  return stripped || '/';
}

function cleanText(val, maxLen) {
  return String(val ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function timingSafeEqual(a, b) {
  const enc = new TextEncoder();
  const ba = enc.encode(String(a || ''));
  const bb = enc.encode(String(b || ''));
  if (ba.length === 0 || ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

function isAdminAuthorized(request, env) {
  const secret = String(env.ADMIN_TOKEN || '').trim();
  if (!secret) return false;
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  const supplied = auth.slice(7).trim();
  return timingSafeEqual(supplied, secret);
}

async function hashIp(ip, salt) {
  const data = new TextEncoder().encode(`${salt || 'pinwei-default-salt'}:${ip || 'unknown'}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

async function notifyWebhook(env, item) {
  const url = String(env.NOTIFY_WEBHOOK_URL || '').trim();
  if (!url) return;
  const tag = item.kind === 'feedback' ? '私密荐藏/捉虫' : '公开观展留言';
  const workPart = item.work_title ? `（观《${item.work_title}》）` : '';
  const text = `[品味小宇宙 · ${tag}]${workPart}\n访客：${item.author}${item.contact ? ` | 联系：${item.contact}` : ''}\n内容：${item.content}`;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ msg_type: 'text', content: { text } }),
    });
  } catch {
    // Notification failure must never block user submission
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const route = normalizePath(url.pathname);
    const allowed = parseAllowedOrigins(env);
    const reqOrigin = getRequestOrigin(request);
    const cors = corsHeaders(reqOrigin, allowed);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method === 'GET' && (route === '/health' || route === '/')) {
      return json({ ok: true, service: 'pinwei-guestbook' }, 200, cors);
    }

    if (request.method === 'GET' && (route === '/admin' || route === '/admin/')) {
      return new Response(ADMIN_HTML, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
    }

    // Public read: only approved comments
    if (request.method === 'GET' && route === '/messages') {
      const limitRaw = Number(url.searchParams.get('limit') || 30);
      const limit = Math.max(1, Math.min(50, Number.isFinite(limitRaw) ? Math.floor(limitRaw) : 30));
      const beforeRaw = Number(url.searchParams.get('before') || 0);
      const before = Number.isFinite(beforeRaw) && beforeRaw > 0 ? Math.floor(beforeRaw) : 0;
      const workFilter = cleanText(url.searchParams.get('work') || '', MAX_WORK_ID_LEN);

      const where = ["kind = 'comment'", "status = 'approved'"];
      const binds = [];
      if (before > 0) {
        where.push('id < ?');
        binds.push(before);
      }
      if (workFilter) {
        where.push('work_id = ?');
        binds.push(workFilter);
      }
      binds.push(limit + 1);

      const sql = `SELECT id, work_id, work_title, author, content, reply, replied_at, created_at
        FROM messages
        WHERE ${where.join(' AND ')}
        ORDER BY id DESC
        LIMIT ?`;
      const { results } = await env.DB.prepare(sql).bind(...binds).all();
      const hasMore = results.length > limit;
      const items = hasMore ? results.slice(0, limit) : results;
      return json({
        items,
        has_more: hasMore,
        next_before: hasMore && items.length ? items[items.length - 1].id : null,
      }, 200, cors);
    }

    // Public submit: always saved as pending
    if (request.method === 'POST' && route === '/messages') {
      if (!reqOrigin || !allowed.includes(reqOrigin)) {
        return json({ error: 'Forbidden origin' }, 403, cors);
      }

      const rawText = await request.text();
      if (new TextEncoder().encode(rawText).length > MAX_BODY_BYTES) {
        return json({ error: 'Payload too large' }, 413, cors);
      }

      let payload;
      try {
        payload = JSON.parse(rawText || '{}');
      } catch {
        return json({ error: 'Invalid JSON' }, 400, cors);
      }

      // Honeypot field: silently pretend success to deter bots without storing
      if (cleanText(payload.website || '', 64)) {
        return json({ ok: true, status: 'pending' }, 201, cors);
      }

      const kind = payload.kind === 'feedback' ? 'feedback' : 'comment';
      const author = cleanText(payload.author, MAX_AUTHOR_LEN) || DEFAULT_AUTHOR;
      const contact = kind === 'feedback' ? cleanText(payload.contact, MAX_CONTACT_LEN) : '';
      const content = cleanText(payload.content, MAX_CONTENT_LEN);
      const workId = cleanText(payload.work_id || 'home', MAX_WORK_ID_LEN) || 'home';
      const workTitle = cleanText(payload.work_title || '', MAX_WORK_TITLE_LEN);
      const context = cleanText(payload.context || '', MAX_CONTEXT_LEN);

      if (content.length < 2) {
        return json({ error: '留言内容至少需要 2 个字' }, 400, cors);
      }

      const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || 'unknown';
      const country = cleanText(request.headers.get('CF-IPCountry') || 'XX', 8) || 'XX';
      const ipHash = await hashIp(ip, env.IP_SALT);

      const cooldown = Math.max(0, Number(env.COOLDOWN_SECONDS ?? 60));
      if (cooldown > 0) {
        const recent = await env.DB
          .prepare('SELECT created_at FROM messages WHERE ip_hash = ? ORDER BY id DESC LIMIT 1')
          .bind(ipHash)
          .first();
        if (recent?.created_at) {
          const elapsedSec = (Date.now() - Date.parse(recent.created_at)) / 1000;
          if (Number.isFinite(elapsedSec) && elapsedSec >= 0 && elapsedSec < cooldown) {
            const wait = Math.ceil(cooldown - elapsedSec);
            return json({ error: `发得太快啦，请 ${wait} 秒后再试` }, 429, cors);
          }
        }
      }

      const res = await env.DB
        .prepare(
          `INSERT INTO messages (kind, work_id, work_title, author, contact, content, context, status, ip_hash, country)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
        )
        .bind(kind, workId, workTitle, author, contact, content, context, ipHash, country)
        .run();

      const notifyPromise = notifyWebhook(env, { kind, work_title: workTitle, author, contact, content });
      if (ctx?.waitUntil) ctx.waitUntil(notifyPromise);
      else await notifyPromise;

      return json({
        ok: true,
        id: res?.meta?.last_row_id ?? null,
        kind,
        status: 'pending',
      }, 201, cors);
    }

    // Admin endpoints
    if (route.startsWith('/admin/messages')) {
      if (!isAdminAuthorized(request, env)) {
        return json({ error: 'Unauthorized' }, 401, cors);
      }

      if (request.method === 'GET' && route === '/admin/messages') {
        const status = cleanText(url.searchParams.get('status') || 'pending', 16);
        const kind = cleanText(url.searchParams.get('kind') || 'all', 16);
        const where = [];
        const binds = [];
        if (status && status !== 'all') {
          where.push('status = ?');
          binds.push(status);
        }
        if (kind && kind !== 'all') {
          where.push('kind = ?');
          binds.push(kind);
        }
        const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const { results } = await env.DB
          .prepare(
            `SELECT id, kind, work_id, work_title, author, contact, content, context, status, reply, replied_at, country, created_at
             FROM messages ${whereSql} ORDER BY id DESC LIMIT 100`,
          )
          .bind(...binds)
          .all();
        return json({ items: results }, 200, cors);
      }

      const idMatch = route.match(/^\/admin\/messages\/(\d+)$/);
      if (idMatch) {
        const id = Number(idMatch[1]);
        if (request.method === 'DELETE') {
          await env.DB.prepare('DELETE FROM messages WHERE id = ?').bind(id).run();
          return json({ ok: true, deleted: id }, 200, cors);
        }
        if (request.method === 'PATCH') {
          const existing = await env.DB.prepare('SELECT id, kind, status, reply FROM messages WHERE id = ?').bind(id).first();
          if (!existing) return json({ error: 'Not found' }, 404, cors);

          let body;
          try {
            body = await request.json();
          } catch {
            return json({ error: 'Invalid JSON' }, 400, cors);
          }

          const nextStatus = body.status ? cleanText(body.status, 16) : existing.status;
          if (!['pending', 'approved', 'archived'].includes(nextStatus)) {
            return json({ error: 'Invalid status' }, 400, cors);
          }
          if (existing.kind === 'feedback' && nextStatus === 'approved') {
            return json({ error: '私密荐藏/捉虫禁止设为公开状态' }, 400, cors);
          }

          const hasReplyField = Object.prototype.hasOwnProperty.call(body, 'reply');
          const nextReply = hasReplyField ? cleanText(body.reply, MAX_CONTENT_LEN) : existing.reply;
          const repliedAt = nextReply ? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') : '';

          await env.DB
            .prepare('UPDATE messages SET status = ?, reply = ?, replied_at = ? WHERE id = ?')
            .bind(nextStatus, nextReply, repliedAt, id)
            .run();
          return json({ ok: true, id, status: nextStatus, reply: nextReply, replied_at: repliedAt }, 200, cors);
        }
      }
    }

    return json({ error: 'Not found' }, 404, cors);
  },
};
