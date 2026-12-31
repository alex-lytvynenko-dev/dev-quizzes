// The only code that runs on the server: POST /api/feedback sends a visitor's message by email.
// Everything else is a static file (run_worker_first in wrangler.jsonc).
// The mailbox is the secret FEEDBACK_TO, so that it is not in this repository.
const FROM = 'feedback@keeplearning.dev';
const MAX = 4000;

const answer = (status, headers) => new Response(null, { status, headers });
const text = (value) => (typeof value === 'string' ? value.trim() : '');

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/feedback') return env.ASSETS.fetch(request);
    if (request.method !== 'POST') return answer(405, { Allow: 'POST' });
    // Only the site's own pages. A JSON body also needs a preflight from anywhere else.
    if (request.headers.get('Origin') !== url.origin) return answer(403);
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) return answer(415);
    if (!(await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? '' })).success) return answer(429);

    // Room for the longest message in any script, and nothing much larger.
    const body = await request.text();
    if (body.length > MAX * 8) return answer(413);
    let data;
    try { data = JSON.parse(body); } catch { return answer(400); }
    // A field that people do not see. Whatever fills it in is told that all went well.
    if (text(data?.website)) return answer(204);
    const message = text(data?.message);
    const email = text(data?.email);
    if (!message || message.length > MAX) return answer(400);
    if (email && (email.length > 254 || !/^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/.test(email))) return answer(400);
    const page = text(data.page).replace(/[^\w/.-]/g, '').slice(0, 200) || '/';

    if (!env.FEEDBACK_TO) return answer(503);
    try {
      await env.EMAIL.send({
        from: { email: FROM, name: 'keeplearning.dev feedback' },
        to: env.FEEDBACK_TO,
        ...(email && { replyTo: email }),
        subject: `Feedback from ${page}`,
        text: `${message}\n\n--\nPage: ${url.origin}${page}\nReply to: ${email || 'no address given'}\n`,
      });
    } catch (error) {
      console.error('feedback', error.code, error.message);
      return answer(502);
    }
    return answer(204);
  },
};
