// HTTP endpoints for the Connections page, Google sign-in and approvals.
// Everything except the Google OAuth callback needs the JARVIS_TOKEN.
import * as vault from '../vault.js';
import * as accounts from './accounts.js';
import * as google from './google.js';
import * as ops from './ops.js';
import { listPending, resolveApproval } from '../approvals.js';
import { actions } from '../actions.js';

const baseUrl = req => (process.env.PUBLIC_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN : `${req.protocol}://${req.get('host')}`)).replace(/\/$/, '');
const wrap = fn => async (req, res) => { try { res.json(await fn(req)) } catch (e) { res.status(400).json({ error: String(e.message || e) }) } };

async function test(a) {
  if (a.type === 'google') return { ok: true, sample: (await google.gmailSearch(a, { query: 'in:inbox', limit: 1 })).length };
  if (a.type === 'railway') { const r = await ops.railway(a, 'query { me { email } }'); return { ok: !r.errors, me: r.data?.me?.email } }
  if (a.type === 'vercel') { const r = await ops.vercel(a, { path: '/v2/user' }); return { ok: true, user: r.user?.username } }
  if (a.type === 'shopify') { const r = await ops.shopify(a, '{ shop { name } }'); return { ok: !r.errors, shop: r.data?.shop?.name } }
  if (a.type === 'db') { const r = await ops.dbQuery(a, 'select current_database() as db, now() as at'); return { ok: true, ...r.rows[0] } }
  if (a.type === 'http') { const r = await ops.http(a, { path: '/' }); return { ok: r.status < 500, status: r.status } }
}

export function mountIntegrations(app, auth) {
  app.get('/api/integrations', auth, wrap(req => ({
    vault: vault.status(),
    google: { configured: google.configured(), redirect_uri: baseUrl(req) + '/oauth/google/callback' },
    accounts: accounts.all().map(accounts.publicView),
    work: vault.get('profile:work') || '',
  })));
  app.post('/api/integrations', auth, wrap(req => {
    if (req.body?.type === 'google') throw new Error('Add Google accounts with "Sign in with Google".');
    return accounts.save(req.body || {});
  }));
  app.delete('/api/integrations/:id', auth, wrap(req => ({ removed: accounts.remove(req.params.id) })));
  app.post('/api/integrations/:id/test', auth, wrap(async req => {
    const a = accounts.all().find(x => x.id === req.params.id);
    if (!a) throw new Error('not found');
    return test(a);
  }));
  app.post('/api/integrations/work', auth, wrap(req => { vault.set('profile:work', String(req.body?.work || '').slice(0, 2000)); return { saved: true } }));
  app.post('/api/integrations/google/client', auth, wrap(req => {
    const { client_id, client_secret } = req.body || {};
    if (!/\.apps\.googleusercontent\.com$/.test(client_id || '') || !client_secret) throw new Error('Paste the OAuth client ID (ends in .apps.googleusercontent.com) and its secret.');
    vault.set('google:client', { client_id, client_secret });
    return { saved: true };
  }));
  app.post('/api/integrations/google/start', auth, wrap(req => ({ url: google.authUrl(baseUrl(req), req.body?.label) })));
  app.get('/oauth/google/callback', async (req, res) => {
    try { const a = await google.handleCallback(baseUrl(req), req.query); res.redirect('/connections.html?connected=' + encodeURIComponent(a.address)) }
    catch (e) { res.redirect('/connections.html?error=' + encodeURIComponent(e.message)) }
  });

  app.get('/api/approvals', auth, (req, res) => res.json(listPending()));
  app.post('/api/approvals/:id', auth, wrap(req => resolveApproval(req.params.id, req.body?.approve === true)));
  app.get('/api/actions', auth, (req, res) => res.json(actions(Number(req.query.n) || 100)));
}
