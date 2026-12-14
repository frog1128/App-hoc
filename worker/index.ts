export interface Env {
  ASSETS: Fetcher;
  TUTOR_SYNC?: KVNamespace;
  OPENAI_API_KEY?: string;
}

interface StoredUserRecord {
  user_id: string;
  pin: string;
  snapshot: Record<string, unknown>;
  backup: Record<string, unknown>;
  updated_at: string;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function sanitizeKey(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // 1. Sync Status
    if (path === '/api/sync/status' && request.method === 'GET') {
      return jsonResponse({
        ok: true,
        kv_connected: Boolean(env.TUTOR_SYNC),
        tts_connected: Boolean(env.OPENAI_API_KEY),
        message: env.TUTOR_SYNC
          ? 'Đã kết nối Cloudflare KV — Đồng bộ PC ↔ iPhone & Team hoạt động.'
          : 'Chưa gắn KV namespace TUTOR_SYNC trong wrangler.toml (đang dùng chế độ cục bộ).',
      });
    }

    // 2. Push user progress & team snapshot
    if (path === '/api/sync/push' && request.method === 'POST') {
      if (!env.TUTOR_SYNC) {
        return jsonResponse(
          { ok: false, error: 'Cloudflare KV (TUTOR_SYNC) chưa được cấu hình trong wrangler.toml.' },
          503
        );
      }

      const body = (await request.json().catch(() => null)) as {
        team_code?: string;
        user_id?: string;
        pin?: string;
        snapshot?: Record<string, unknown>;
        backup?: Record<string, unknown>;
      } | null;

      if (!body?.team_code || !body?.user_id || !body?.snapshot || !body?.backup) {
        return jsonResponse({ ok: false, error: 'Thiếu dữ liệu đồng bộ (team_code, user_id, snapshot, backup).' }, 400);
      }

      const team = sanitizeKey(body.team_code);
      const userId = body.user_id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
      const userKey = `team:${team}:user:${userId}`;
      const indexKey = `team:${team}:index`;

      // Verify PIN if record already exists with a non-empty PIN
      const existingRaw = await env.TUTOR_SYNC.get(userKey);
      if (existingRaw) {
        const existing = JSON.parse(existingRaw) as StoredUserRecord;
        if (existing.pin && existing.pin !== (body.pin || '')) {
          return jsonResponse({ ok: false, error: 'Sai mã PIN của tài khoản này trên Cloud.' }, 403);
        }
      }

      const record: StoredUserRecord = {
        user_id: userId,
        pin: body.pin || '',
        snapshot: { ...body.snapshot, team_code: team, updated_at: new Date().toISOString() },
        backup: body.backup,
        updated_at: new Date().toISOString(),
      };

      await env.TUTOR_SYNC.put(userKey, JSON.stringify(record));

      // Update lightweight team index for fast Team Leaderboard reads
      const indexRaw = await env.TUTOR_SYNC.get(indexKey);
      const indexMap: Record<string, Record<string, unknown>> = indexRaw ? JSON.parse(indexRaw) : {};
      indexMap[userId] = record.snapshot;
      await env.TUTOR_SYNC.put(indexKey, JSON.stringify(indexMap));

      return jsonResponse({ ok: true, updated_at: record.updated_at });
    }

    // 3. Pull user backup to another device (PC <-> iPhone)
    if (path === '/api/sync/pull' && request.method === 'GET') {
      if (!env.TUTOR_SYNC) {
        return jsonResponse({ ok: false, error: 'Cloudflare KV (TUTOR_SYNC) chưa được cấu hình.' }, 503);
      }
      const team = sanitizeKey(url.searchParams.get('team') || '');
      const userId = (url.searchParams.get('user') || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
      const pin = (url.searchParams.get('pin') || '').trim();

      if (!team || !userId) {
        return jsonResponse({ ok: false, error: 'Thiếu tham số team hoặc user.' }, 400);
      }

      const raw = await env.TUTOR_SYNC.get(`team:${team}:user:${userId}`);
      if (!raw) {
        return jsonResponse({ ok: false, error: 'Không tìm thấy dữ liệu của thành viên này trong nhóm.' }, 404);
      }

      const record = JSON.parse(raw) as StoredUserRecord;
      if (record.pin && record.pin !== pin) {
        return jsonResponse({ ok: false, error: 'Mã PIN không đúng.' }, 403);
      }

      return jsonResponse({ ok: true, snapshot: record.snapshot, backup: record.backup, updated_at: record.updated_at });
    }

    // 4. Fetch Team Leaderboard / Comparison
    if (path === '/api/sync/team' && request.method === 'GET') {
      if (!env.TUTOR_SYNC) {
        return jsonResponse({ ok: false, error: 'Cloudflare KV (TUTOR_SYNC) chưa được cấu hình.' }, 503);
      }
      const team = sanitizeKey(url.searchParams.get('team') || '');
      if (!team) return jsonResponse({ ok: false, error: 'Thiếu mã nhóm.' }, 400);

      const indexRaw = await env.TUTOR_SYNC.get(`team:${team}:index`);
      const indexMap: Record<string, Record<string, unknown>> = indexRaw ? JSON.parse(indexRaw) : {};
      return jsonResponse({ ok: true, team, members: Object.values(indexMap) });
    }

    // 5. Optional Expressive Cloud Neural TTS Proxy (requires Worker secret OPENAI_API_KEY)
    if (path === '/api/tts' && request.method === 'POST') {
      if (!env.OPENAI_API_KEY) {
        return jsonResponse({ ok: false, error: 'Chưa cấu hình OPENAI_API_KEY cho Cloud TTS.' }, 503);
      }
      const body = (await request.json().catch(() => null)) as {
        text?: string;
        voice?: string;
        speed?: number;
      } | null;
      if (!body?.text) return jsonResponse({ ok: false, error: 'Thiếu nội dung đọc.' }, 400);

      const ttsRes = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'tts-1',
          voice: body.voice || 'nova',
          input: body.text.slice(0, 1200),
          speed: Math.max(0.7, Math.min(1.25, body.speed ?? 0.96)),
        }),
      });
      if (!ttsRes.ok) {
        return jsonResponse({ ok: false, error: 'Không gọi được OpenAI TTS.' }, 502);
      }
      return new Response(ttsRes.body, {
        headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
      });
    }

    // 6. Optional AI Tutor Proxy
    if (path === '/api/ai-tutor' && request.method === 'POST') {
      if (!env.OPENAI_API_KEY) {
        return jsonResponse(
          { ok: false, error: 'Chưa cấu hình OPENAI_API_KEY trên Cloudflare Worker. Hãy dùng Phương thức A (ChatGPT 0đ).' },
          503
        );
      }
      const body = (await request.json().catch(() => null)) as {
        systemPrompt?: string;
        userMessage?: string;
      } | null;
      if (!body?.userMessage) return jsonResponse({ ok: false, error: 'Thiếu tin nhắn.' }, 400);

      const chatRes = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: body.systemPrompt || 'You are a warm, expressive language tutor.' },
            { role: 'user', content: body.userMessage },
          ],
          temperature: 0.7,
        }),
      });
      if (!chatRes.ok) return jsonResponse({ ok: false, error: 'Lỗi phản hồi từ OpenAI API.' }, 502);
      const result = (await chatRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return jsonResponse({ ok: true, reply: result.choices?.[0]?.message?.content ?? '' });
    }

    // Default: serve Vite SPA static assets
    return env.ASSETS.fetch(request);
  },
};
