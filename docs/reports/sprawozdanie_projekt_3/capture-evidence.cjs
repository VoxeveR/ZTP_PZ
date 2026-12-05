// Captures the evidence for the lab 3 report from a real run: the app on a throwaway database with the worker on,
// driven through Swagger UI (identity-docs, cart-docs, products-docs, notifications-docs), MailHog and ntfy in Chrome.
// Also runs `npm run test:basket` and keeps its output. Based on docs/reports/sprawozdanie_projekt_2/capture-evidence.cjs.
// Usage, from the repo root, with `npm run db:up` done and nothing else on port 8000:
//   node docs/reports/sprawozdanie_projekt_3/capture-evidence.cjs
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createRequire } = require('node:module');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const root = path.resolve(__dirname, '..', '..', '..');
const backend = path.join(root, 'backend');
const deps = path.join(process.env.TEMP, 'ztp-report-tools', 'node_modules');
const { chromium } = require(path.join(deps, 'playwright'));
const sharp = require(path.join(deps, 'sharp'));
const backendRequire = createRequire(path.join(backend, 'package.json'));
backendRequire('reflect-metadata');
const { DataSource } = backendRequire('typeorm');
const assets = path.join(__dirname, 'assets');
const run = promisify(execFile);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// A topic per run, so the ntfy screenshot shows only this run's message.
const topic = `ztp-zamowienia-${Date.now().toString(36)}`;
const userA = { email: 'jan.kowalski@example.com', password: 'StrongPass1!', confirmPassword: 'StrongPass1!', firstName: 'Jan', lastName: 'Kowalski' };
const userB = { email: 'anna.nowak@example.com', password: 'OtherPass2#', confirmPassword: 'OtherPass2#', firstName: 'Anna', lastName: 'Nowak' };

/** Records the application's log lines for the report. */
class RecordingLogger {
  constructor() { this.lines = []; }
  write(level, message, context) { this.lines.push(`${new Date().toISOString()} ${level.padEnd(5)} [${context ?? ''}] ${message}`); }
  log(m, c) { this.write('LOG', m, c); }
  warn(m, c) { this.write('WARN', m, c); }
  error(m, c) { this.write('ERROR', m, c); }
  debug() {}
  verbose() {}
}

const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

(async () => {
  fs.mkdirSync(assets, { recursive: true });
  process.chdir(backend);
  process.env.NOTIFICATION_WORKER_ENABLED = 'true';
  process.env.NOTIFICATION_WORKER_INTERVAL_MS = '5000';
  process.env.ORDER_PUSH_TOPIC = topic;
  const { prepareTestDatabase } = await import(pathToFileURL(path.join(backend, 'test/support/test-database.mjs')));
  const { createApplication, cleanup } = await prepareTestDatabase();
  const logger = new RecordingLogger();
  let app, browser;
  let completed = false;
  try {
    app = await createApplication();
    app.useLogger(logger);
    await app.listen(8000, '127.0.0.1');
    const base = 'http://127.0.0.1:8000';
    const database = app.get(DataSource);
    const tables = ['users', 'user_sessions', 'carts', 'cart_items', 'orders', 'order_items', 'processed_commands'];
    const schema = await database.query(`
      SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY($1) ORDER BY table_name, ordinal_position`, [tables]);
    const constraints = await database.query(`
      SELECT conrelid::regclass::text AS table_name, conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint
      WHERE conrelid::regclass::text = ANY($1) ORDER BY 1, 2`, [tables]);
    fs.writeFileSync(path.join(__dirname, 'database-schema.json'), JSON.stringify({ schema, constraints }, null, 2));

    browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    const context = await browser.newContext({ viewport: { width: 1060, height: 900 }, deviceScaleFactor: 1.5 });
    const page = await context.newPage();
    const evidence = { base, database: process.env.DB_NAME, topic, capturedAt: new Date().toISOString(), cases: [], screens: [], db: {} };
    const save = () => fs.writeFileSync(path.join(__dirname, 'evidence.json'), JSON.stringify(evidence, null, 2));
    const css = (showHeaders) => `
      .swagger-ui .curl-command, .swagger-ui .response-controls,
      .swagger-ui .responses-table:not(.live-responses-table),
      .swagger-ui .response-col_links, .swagger-ui .download-contents {display:none!important}
      .swagger-ui .responses-inner {padding:12px!important}
      .swagger-ui .responses-inner > h4 {display:none!important}
      ${showHeaders ? '' : '.swagger-ui .response-col_description > .headers-wrapper {display:none!important}'}
      .swagger-ui .live-responses-table .response-col_description > div:has(> pre.microlight) {display:none!important}
      .swagger-ui .responses-wrapper > .opblock-section-header {display:none!important}
      .swagger-ui .response-col_description > h5 {display:none!important}
      .swagger-ui .opblock-summary-path {font-size:19px!important}
      .swagger-ui .highlight-code pre, .swagger-ui .microlight {font-size:17px!important; line-height:1.4!important}
      .swagger-ui .highlight-code pre {max-height:none!important}
      .swagger-ui .highlight-code {max-height:470px;overflow:hidden}
      .swagger-ui .response-col_status {font-size:19px!important}
      .swagger-ui .opblock {box-shadow:none!important}`;

    // One Swagger UI operation, like a user: expand, Try it out, fill in, Execute; screenshot header (+ request) + response.
    async function swagger(key, docs, method, route, { body, params = {}, expectedStatus, showHeaders = false, showParams = false, shot = true }) {
      await page.goto(`${base}/${docs}`, { waitUntil: 'networkidle' });
      await page.addStyleTag({ content: css(showHeaders) });
      const op = page.locator('.opblock')
        .filter({ has: page.locator('.opblock-summary-method', { hasText: new RegExp(`^${method}$`) }) })
        .filter({ has: page.locator(`.opblock-summary-path[data-path="${route}"]`) });
      if (await op.count() !== 1) throw new Error(`Operation locator ${key}: ${await op.count()}`);
      await op.locator('button.opblock-summary-control').click();
      await op.getByRole('button', { name: 'Try it out', exact: true }).click();
      for (const [name, value] of Object.entries(params)) await op.locator(`tr[data-param-name="${name}"] input`).fill(String(value));
      if (body !== undefined) await op.locator('textarea.body-param__text').fill(JSON.stringify(body, null, 2));
      let target = `${base}${route}`;
      for (const [name, value] of Object.entries(params)) target = target.replace(`{${name}}`, String(value));
      const received = page.waitForResponse((r) => r.url() === target && r.request().method() === method);
      await op.getByRole('button', { name: 'Execute', exact: true }).click();
      const response = await received;
      const text = await response.text();
      let responseBody;
      try { responseBody = text ? JSON.parse(text) : ''; } catch { responseBody = text; }
      if (response.status() !== expectedStatus) throw new Error(`${key}: expected ${expectedStatus}, got ${response.status()}: ${text}`);
      await op.locator('.live-responses-table').waitFor();
      if (shot) {
        const parts = [await op.locator('.opblock-summary').screenshot()];
        if (showParams) parts.push(await op.locator('.parameters-container').screenshot());
        parts.push(await op.locator('.responses-wrapper').screenshot());
        const metas = await Promise.all(parts.map((b) => sharp(b).metadata()));
        let top = 0;
        const composite = parts.map((input, i) => { const item = { input, top, left: 0 }; top += metas[i].height + 12; return item; });
        await sharp({ create: { width: Math.max(...metas.map((m) => m.width)), height: top - 12, channels: 3, background: '#ffffff' } })
          .composite(composite).png().toFile(path.join(assets, `${key}.png`));
      }
      evidence.cases.push({ key, method, route, requestBody: body, params, status: response.status(),
        responseHeaders: response.headers(), responseBody, image: shot ? `assets/${key}.png` : undefined });
      save();
      console.log(`${key}: HTTP ${response.status()}`);
      return responseBody;
    }
    async function screen(key, url, { wait = 1500, clip, fullPage = false, action } = {}) {
      await page.goto(url, { waitUntil: 'networkidle' });
      if (action) await action();
      await page.waitForTimeout(wait);
      await page.screenshot({ path: path.join(assets, `${key}.png`), fullPage, clip });
      evidence.screens.push({ key, url, image: `assets/${key}.png` });
      save();
      console.log(`${key}: ${url}`);
    }
    /** Renders an HTML table (cookies, query results) as an image; the data comes from this run. */
    async function htmlShot(key, title, headers, rows) {
      const html = `<html><head><meta charset="utf-8"><style>
        body{margin:0;padding:18px;font-family:Segoe UI,Arial,sans-serif;background:#fff;color:#243B50}
        h1{font-size:18px;margin:0 0 10px;color:#17324D} table{border-collapse:collapse;font-size:15px}
        th{background:#17324D;color:#fff;text-align:left;padding:7px 10px} td{border:1px solid #D5DFE5;padding:6px 10px;font-family:Consolas,monospace}
        tr:nth-child(even) td{background:#F4F7F9}</style></head><body><h1>${escapeHtml(title)}</h1><table>
        <tr>${headers.map((x) => `<th>${escapeHtml(x)}</th>`).join('')}</tr>
        ${rows.map((r) => `<tr>${r.map((x) => `<td>${escapeHtml(x)}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
      const shotPage = await context.newPage();
      await shotPage.setContent(html);
      await shotPage.locator('body > *').first().waitFor();
      const box = await shotPage.evaluate(() => ({ w: document.body.scrollWidth, h: document.body.scrollHeight }));
      await shotPage.setViewportSize({ width: Math.min(Math.max(box.w, 400), 1300), height: box.h });
      // Trim the white margin below the table, then keep a small even border.
      const raw = await shotPage.screenshot({ fullPage: true });
      await sharp(raw).trim({ background: '#ffffff' }).extend({ top: 12, bottom: 12, left: 12, right: 12, background: '#ffffff' })
        .png().toFile(path.join(assets, `${key}.png`));
      await shotPage.close();
      console.log(`${key}: table`);
    }
    const authCookie = async () => (await context.cookies(base)).find((c) => c.name === 'auth_token');
    const sessionRows = async () => database.query('SELECT id, user_id, left(session_token, 10) AS token, created_at, last_used_at FROM user_sessions ORDER BY id');

    // Swagger documentation pages.
    await page.setViewportSize({ width: 1060, height: 1250 });
    await screen('docs-identity', `${base}/identity-docs`, { clip: { x: 0, y: 0, width: 1060, height: 560 } });
    await screen('docs-cart', `${base}/cart-docs`, { clip: { x: 0, y: 0, width: 1060, height: 860 } });
    await page.setViewportSize({ width: 1060, height: 900 });

    // 2. Identity: registration, validation, login with the cookie, /auth/me, session override, logout.
    await swagger('01-register-201', 'identity-docs', 'POST', '/api/v1/auth/register', { body: userA, expectedStatus: 201 });
    await swagger('02-register-weak-422', 'identity-docs', 'POST', '/api/v1/auth/register', { body: { ...userB, password: 'strongpass1!', confirmPassword: 'strongpass1!' }, expectedStatus: 422 });
    await swagger('03-register-duplicate-409', 'identity-docs', 'POST', '/api/v1/auth/register', { body: { ...userA, email: 'Jan.Kowalski@Example.com' }, expectedStatus: 409 });
    await swagger('register-b', 'identity-docs', 'POST', '/api/v1/auth/register', { body: userB, expectedStatus: 201, shot: false });
    evidence.db.users = await database.query('SELECT id, email, password_hash, is_active FROM users ORDER BY id');
    await swagger('04-login-200', 'identity-docs', 'POST', '/api/v1/auth/login', { body: { email: userA.email, password: userA.password }, expectedStatus: 200 });
    const cookieA = await authCookie();
    evidence.cookieA = cookieA;
    evidence.db.sessionsAfterLoginA = await sessionRows();
    await htmlShot('05-cookie', 'Ciasteczko auth_token w przeglądarce po POST /auth/login (magazyn cookies przeglądarki)',
      ['name', 'value', 'domain', 'path', 'expires (UTC)', 'httpOnly', 'secure', 'sameSite'],
      [[cookieA.name, `${cookieA.value.slice(0, 12)}…`, cookieA.domain, cookieA.path, new Date(cookieA.expires * 1000).toISOString().replace('T', ' ').slice(0, 19), String(cookieA.httpOnly), String(cookieA.secure), cookieA.sameSite]]);
    await sleep(2000);
    await swagger('06-me-200', 'identity-docs', 'GET', '/api/v1/auth/me', { expectedStatus: 200 });
    evidence.db.sessionsAfterMe = await sessionRows();
    await swagger('07-login-b-override', 'identity-docs', 'POST', '/api/v1/auth/login', { body: { email: userB.email, password: userB.password }, expectedStatus: 200 });
    evidence.db.sessionsAfterLoginB = await sessionRows();
    await htmlShot('08-sessions', 'Tabela user_sessions: przed i po zalogowaniu użytkownika B w tej samej przeglądarce',
      ['moment', 'id', 'user_id', 'session_token', 'created_at', 'last_used_at'],
      [...evidence.db.sessionsAfterMe.map((s) => ['po GET /auth/me (A)', s.id, s.user_id, `${s.token}…`, s.created_at.toISOString().slice(11, 23), s.last_used_at.toISOString().slice(11, 23)]),
        ...evidence.db.sessionsAfterLoginB.map((s) => ['po POST /auth/login (B)', s.id, s.user_id, `${s.token}…`, s.created_at.toISOString().slice(11, 23), s.last_used_at.toISOString().slice(11, 23)])]);
    await swagger('09-logout-204', 'identity-docs', 'POST', '/api/v1/auth/logout', { expectedStatus: 204 });
    evidence.cookieAfterLogout = (await authCookie()) ?? null;
    await swagger('10-me-401', 'identity-docs', 'GET', '/api/v1/auth/me', { expectedStatus: 401 });
    await swagger('login-a', 'identity-docs', 'POST', '/api/v1/auth/login', { body: { email: userA.email, password: userA.password }, expectedStatus: 200, shot: false });

    // 3. Products for the cart.
    const mouse = await swagger('product-mouse', 'products-docs', 'POST', '/api/v1/products', { body: { name: 'Mouse1', price: '49.99', quantity: 5, categoryId: 1 }, expectedStatus: 201, shot: false });
    const pad = await swagger('product-pad', 'products-docs', 'POST', '/api/v1/products', { body: { name: 'Pad1', price: '19.99', quantity: 3, categoryId: 1 }, expectedStatus: 201, shot: false });
    evidence.products = { mouse, pad };

    // 4. Cart and checkout.
    await swagger('11-cart-add-201', 'cart-docs', 'POST', '/api/v1/cart/items', { body: { productId: mouse.id, quantity: 2 }, expectedStatus: 201, shot: false });
    await swagger('11-cart-add-again-201', 'cart-docs', 'POST', '/api/v1/cart/items', { body: { productId: mouse.id, quantity: 2 }, expectedStatus: 201 });
    await swagger('12-cart-over-422', 'cart-docs', 'POST', '/api/v1/cart/items', { body: { productId: mouse.id, quantity: 2 }, expectedStatus: 422 });
    await swagger('13-cart-float-400', 'cart-docs', 'POST', '/api/v1/cart/items', { body: { productId: mouse.id, quantity: 1.5 }, expectedStatus: 400 });
    const withPad = await swagger('cart-add-pad', 'cart-docs', 'POST', '/api/v1/cart/items', { body: { productId: pad.id, quantity: 1 }, expectedStatus: 201, shot: false });
    const padItem = withPad.items.find((i) => i.productId === pad.id);
    await swagger('14-cart-patch-200', 'cart-docs', 'PATCH', '/api/v1/cart/items/{itemId}', { params: { itemId: padItem.id }, body: { quantity: 3 }, expectedStatus: 200 });
    const order1 = await swagger('15-checkout-201', 'cart-docs', 'POST', '/api/v1/cart/checkout', { expectedStatus: 201 });
    await swagger('16-cart-empty', 'cart-docs', 'GET', '/api/v1/cart', { expectedStatus: 200 });
    await swagger('17-product-after', 'products-docs', 'GET', '/api/v1/products/{id}', { params: { id: mouse.id }, expectedStatus: 200 });
    await swagger('18-checkout-empty-422', 'cart-docs', 'POST', '/api/v1/cart/checkout', { expectedStatus: 422 });
    await swagger('19-orders-list', 'cart-docs', 'GET', '/api/v1/orders', { expectedStatus: 200 });
    await swagger('20-order-details', 'cart-docs', 'GET', '/api/v1/orders/{id}', { params: { id: order1.id }, expectedStatus: 200 });

    // 5. Completing the order: command, idempotency, state machine, notifications.
    await swagger('21-complete-200', 'cart-docs', 'POST', '/api/v1/orders/{id}/complete', { params: { id: order1.id, 'Idempotency-Key': 'complete-test-001' }, expectedStatus: 200, showParams: true });
    evidence.db.processedCommands = await database.query('SELECT id, command_name, idempotency_key, user_id, order_id, created_at FROM processed_commands ORDER BY id');
    await swagger('22-complete-replay-200', 'cart-docs', 'POST', '/api/v1/orders/{id}/complete', { params: { id: order1.id, 'Idempotency-Key': 'complete-test-001' }, expectedStatus: 200, showHeaders: true });
    await swagger('23-complete-other-key-422', 'cart-docs', 'POST', '/api/v1/orders/{id}/complete', { params: { id: order1.id, 'Idempotency-Key': 'complete-test-002' }, expectedStatus: 422, showParams: true });
    evidence.db.processedCommandsAfterReplay = await database.query('SELECT count(*)::int AS count FROM processed_commands');
    await htmlShot('24-processed-commands', 'Tabela processed_commands po trzech wywołaniach complete (dwa z kluczem complete-test-001, jedno z complete-test-002)',
      ['id', 'command_name', 'idempotency_key', 'user_id', 'order_id', 'created_at (UTC)'],
      evidence.db.processedCommands.map((r) => [r.id, r.command_name, r.idempotency_key, r.user_id, r.order_id, r.created_at.toISOString().replace('T', ' ').slice(0, 23)]));
    // Notifications are due 1 s after completion; the worker runs every 5 s.
    const until = async (check, timeoutMs, label) => {
      const end = Date.now() + timeoutMs;
      while (Date.now() < end) { if (await check()) return; await sleep(1000); }
      throw new Error(`Timed out waiting for ${label}`);
    };
    await until(async () => {
      const list = await (await fetch(`${base}/api/v1/notifications`)).json();
      return list.length >= 2 && list.every((n) => n.status === 'SENT');
    }, 30_000, 'worker delivery');
    await page.setViewportSize({ width: 1060, height: 1400 });
    await swagger('25-notifications-sent', 'notifications-docs', 'GET', '/api/v1/notifications', { expectedStatus: 200 });
    await page.setViewportSize({ width: 1060, height: 900 });
    await screen('mailhog-message', 'http://localhost:8025', { wait: 1500, clip: { x: 0, y: 0, width: 1060, height: 300 }, action: async () => {
      await page.waitForTimeout(1500);
      await page.locator('.msglist-message').first().click();
    } });
    await screen('ntfy-topic', `http://localhost:8088/${topic}`, { wait: 3500 });
    evidence.notifications = await (await fetch(`${base}/api/v1/notifications`)).json();
    save();

    // 6. Integration tests (the lab's test_basket.py): run them and keep the output for the report.
    const test = await run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'test:basket'], { cwd: backend, shell: true, maxBuffer: 20 * 1024 * 1024 })
      .catch((error) => error);
    const output = `${test.stdout ?? ''}${test.stderr ?? ''}`.replace(/\x1b\[[0-9;]*m/g, '');
    evidence.basketTests = output.split('\n').filter((l) => /^(✔|✖|ℹ (tests|pass|fail|duration_ms))/.test(l.trim()));
    fs.writeFileSync(path.join(__dirname, 'test-basket-output.txt'), output);
    await htmlShot('26-test-basket', 'npm run test:basket (backend/test/basket.e2e.test.mjs)', ['wynik'], evidence.basketTests.map((l) => [l.trim()]));
    save();
    completed = true;
  } finally {
    try { if (browser) await browser.close(); } finally {
      try { if (app) await app.close(); } finally {
        await cleanup();
        fs.writeFileSync(path.join(__dirname, 'server-log.txt'), logger.lines.join('\n') + '\n');
        fs.writeFileSync(path.join(__dirname, 'capture-complete.json'), JSON.stringify({ completed, temporaryDatabaseRemoved: true, at: new Date().toISOString() }, null, 2));
      }
    }
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
