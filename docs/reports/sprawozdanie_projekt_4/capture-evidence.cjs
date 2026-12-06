// Captures the evidence for the lab 4 report from a real run: the API on a throwaway database and the React
// frontend (Vite dev server on http://localhost:3000), driven in Chrome like a user. Every API request the
// frontend makes is recorded (method, path, status, Idempotency-Key) for the "komunikacja frontend - backend"
// sections. Based on docs/reports/sprawozdanie_projekt_3/capture-evidence.cjs.
// Usage, from the repo root, with `npm run db:up` done, `npm start` running in frontend/ and nothing on port 8000:
//   node docs/reports/sprawozdanie_projekt_4/capture-evidence.cjs
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..', '..', '..');
const backend = path.join(root, 'backend');
const deps = path.join(process.env.TEMP, 'ztp-report-tools', 'node_modules');
const { chromium } = require(path.join(deps, 'playwright'));
const assets = path.join(__dirname, 'assets');
const front = 'http://localhost:3000';
const api = 'http://localhost:8000/api/v1';
const userA = { firstName: 'Jan', lastName: 'Kowalski', email: 'jan.kowalski@example.com', password: 'StrongPass1!' };
const products = [
  { name: 'Mouse1', price: '49.99', quantity: 5, categoryId: 1 },
  { name: 'Book1', price: '39.90', quantity: 3, categoryId: 2 },
  { name: 'Tea1', price: '12.50', quantity: 2, categoryId: 3 },
];

/** Setup outside the frontend (as an administrator would do in Swagger): plain JSON requests to the API. */
async function adminRequest(method, route, body) {
  const response = await fetch(`${api}${route}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`${method} ${route}: ${response.status} ${await response.text()}`);
  return response.json();
}

(async () => {
  fs.mkdirSync(assets, { recursive: true });
  const frontCheck = await fetch(front).catch(() => null);
  if (!frontCheck?.ok) throw new Error(`The frontend is not running on ${front} (npm start in frontend/)`);
  process.chdir(backend);
  const { prepareTestDatabase } = await import(pathToFileURL(path.join(backend, 'test/support/test-database.mjs')));
  const { createApplication, cleanup } = await prepareTestDatabase();
  let app, browser;
  let completed = false;
  try {
    app = await createApplication();
    app.useLogger(['error', 'warn']);
    await app.listen(8000, '127.0.0.1');
    const created = [];
    for (const product of products) created.push(await adminRequest('POST', '/products', product));
    const id = Object.fromEntries(created.map((p) => [p.name, p.id]));

    browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    const context = await browser.newContext({ viewport: { width: 1040, height: 760 }, deviceScaleFactor: 1.5, locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });
    const page = await context.newPage();
    const evidence = { database: process.env.DB_NAME, capturedAt: new Date().toISOString(), products: created, steps: {}, screens: [] };
    const save = () => fs.writeFileSync(path.join(__dirname, 'evidence.json'), JSON.stringify(evidence, null, 2));

    // Every API call made by the frontend, grouped by the current step.
    let step = 'start';
    page.on('response', async (response) => {
      const request = response.request();
      if (!request.url().startsWith(api) || request.method() === 'OPTIONS') return;
      const headers = await request.allHeaders();
      const responseHeaders = await response.allHeaders();
      const entry = {
        method: request.method(), path: request.url().slice(api.length - '/api/v1'.length), status: response.status(),
        requestBody: request.postData() ? JSON.parse(request.postData()) : undefined,
        idempotencyKey: headers['idempotency-key'],
        cors: { origin: responseHeaders['access-control-allow-origin'], credentials: responseHeaders['access-control-allow-credentials'] },
      };
      if (/dashboard\/summary/.test(entry.path)) entry.responseBody = await response.json().catch(() => undefined);
      (evidence.steps[step] ??= []).push(entry);
    });
    const dialogs = [];
    page.on('dialog', async (dialog) => { dialogs.push(dialog.message()); await dialog.accept(); });

    const settle = async () => { await page.waitForLoadState('networkidle'); await page.waitForTimeout(350); };
    async function shot(key, caption) {
      await settle();
      // Crop to the content: the auth card alone, or the page from the navbar down to the end of the view.
      const auth = page.locator('main.auth-page .card');
      let clip;
      if (await auth.count()) {
        const box = await auth.boundingBox();
        clip = { x: Math.max(box.x - 24, 0), y: Math.max(box.y - 24, 0), width: box.width + 48, height: box.height + 48 };
      } else {
        const bottom = await page.evaluate(() => Math.max(...[...document.querySelectorAll('main > *')].map((e) => e.getBoundingClientRect().bottom)));
        clip = { x: 0, y: 0, width: page.viewportSize().width, height: Math.ceil(bottom + 24) };
      }
      await page.screenshot({ path: path.join(assets, `${key}.png`), clip, fullPage: true });
      evidence.screens.push({ key, caption, url: page.url().replace(front, '') });
      save();
    }
    const nav = async (label) => { await page.getByRole('navigation').getByRole('link', { name: label, exact: true }).click(); await settle(); };
    const product = (name) => page.locator('article.product-item', { has: page.locator('strong', { hasText: new RegExp(`^${name}$`) }) });
    async function addToCart(name, quantity) {
      await product(name).getByLabel(`Liczba sztuk: ${name}`).fill(String(quantity));
      await product(name).getByRole('button', { name: 'Dodaj do koszyka' }).click();
      await page.getByText(`Dodano do koszyka: ${name} × ${quantity}`).first().waitFor();
      await settle();
    }
    const dismissToasts = async () => { await page.evaluate(() => document.querySelectorAll('.Toastify__toast').forEach((t) => t.remove())); };

    // Protected route without a session.
    step = 'guard';
    await page.goto(`${front}/dashboard`);
    await page.waitForURL('**/login');
    await settle();

    // Registration: frontend validation first (no request), then the filled form.
    step = 'register-validation';
    await page.goto(`${front}/register`);
    await page.getByLabel('Nazwisko').fill('L');
    await page.getByLabel('Email').fill('ewa@lis');
    await page.getByLabel('Hasło', { exact: true }).fill('Abcdefg1');
    await page.getByLabel('Powtórz hasło').fill('Abcdefg2!');
    await page.getByRole('button', { name: 'Zarejestruj się' }).click();
    await shot('01-register-validation', 'Rejestracja - walidacja po stronie frontendu');
    step = 'register';
    await page.goto(`${front}/register`);
    await page.getByLabel('Imię').fill(userA.firstName);
    await page.getByLabel('Nazwisko').fill(userA.lastName);
    await page.getByLabel('Email').fill(userA.email);
    await page.getByLabel('Hasło', { exact: true }).fill(userA.password);
    await page.getByLabel('Powtórz hasło').fill(userA.password);
    await shot('02-register-filled', 'Rejestracja - uzupełniony formularz');
    await page.getByRole('button', { name: 'Zarejestruj się' }).click();
    await page.waitForURL('**/login');
    await settle();

    step = 'login-validation';
    await dismissToasts();
    await page.getByLabel('Email').fill('jan.kowalski@');
    await page.getByRole('button', { name: 'Zaloguj się' }).click();
    await shot('03-login-validation', 'Logowanie - walidacja po stronie frontendu');
    step = 'login';
    await page.getByLabel('Email').fill(userA.email);
    await page.getByLabel('Hasło').fill(userA.password);
    await shot('04-login-filled', 'Logowanie - uzupełniony formularz');
    await page.getByRole('button', { name: 'Zaloguj się' }).click();
    await page.waitForURL('**/dashboard');
    await shot('05-dashboard-empty', 'Dashboard nowego użytkownika - empty state');
    evidence.cookie = (await context.cookies('http://localhost:8000')).find((c) => c.name === 'auth_token');
    if (evidence.cookie) evidence.cookie.value = `${evidence.cookie.value.slice(0, 6)}…`;

    // Products: adding with stock control, then the category filter.
    step = 'products';
    await nav('Produkty');
    await addToCart('Mouse1', 2);
    await addToCart('Mouse1', 3);
    await dismissToasts();
    await addToCart('Book1', 1);
    await product('Book1').getByLabel('Liczba sztuk: Book1').fill('4');
    await shot('06-products', 'Lista produktów po dodaniu do koszyka');
    step = 'products-filter';
    await product('Book1').getByLabel('Liczba sztuk: Book1').fill('1');
    await dismissToasts();
    await page.getByLabel('Kategoria').selectOption({ label: 'Books' });
    await shot('07-products-filter', 'Filtrowanie po kategorii Books');
    await page.getByLabel('Kategoria').selectOption({ label: 'Wszystkie' });

    // Cart: +, −, then a stock change made by an administrator in the meantime.
    step = 'cart';
    await nav('Koszyk');
    await page.getByLabel('Zwiększ ilość: Book1').click();
    await settle();
    await shot('08-cart', 'Koszyk - po zwiększeniu liczby sztuk Book1');
    await page.getByLabel('Zmniejsz ilość: Book1').click();
    await settle();
    step = 'cart-stock-changed';
    await adminRequest('PATCH', `/products/${id.Mouse1}`, { quantity: 3 });
    await page.reload();
    await settle();
    await page.getByLabel('Zmniejsz ilość: Mouse1').click();
    await page.getByText(/Only 3 piece/).first().waitFor();
    await shot('09-cart-stock-changed', 'Koszyk - stan magazynu zmienił się po dodaniu do koszyka');
    await page.getByRole('button', { name: 'Ustaw 3 szt.' }).click();
    await settle();
    step = 'cart-remove';
    await dismissToasts();
    await page.locator('tr', { hasText: 'Book1' }).getByRole('button', { name: 'Usuń' }).click();
    await page.getByText('Usunięto z koszyka: Book1').first().waitFor();
    await settle();

    // Checkout of Mouse1 × 3 and Tea1 × 2.
    step = 'checkout';
    await nav('Produkty');
    await addToCart('Tea1', 2);
    await nav('Koszyk');
    await dismissToasts();
    await shot('10-cart-before-checkout', 'Koszyk przed złożeniem zamówienia');
    await page.getByRole('button', { name: 'Złóż zamówienie' }).click();
    await page.waitForURL('**/orders');
    await shot('11-orders-after-checkout', 'Historia zamówień po złożeniu zamówienia');

    step = 'order-details';
    await page.getByRole('link', { name: 'Szczegóły' }).first().click();
    await page.waitForURL(/\/orders\/\d+$/);
    await dismissToasts();
    await shot('12-order-pending', 'Szczegóły zamówienia PENDING');
    step = 'order-complete';
    await page.getByRole('button', { name: 'Zakończ zamówienie' }).click();
    await page.getByText('Zamówienie zostało zakończone.').waitFor();
    await shot('13-order-completed', 'Zamówienie zakończone');

    // Second order (Book1 × 2) cancelled, third (Book1 × 1) left pending.
    step = 'order-cancel';
    await nav('Produkty');
    await addToCart('Book1', 2);
    await nav('Koszyk');
    await page.getByRole('button', { name: 'Złóż zamówienie' }).click();
    await page.waitForURL('**/orders');
    await settle();
    await page.getByRole('link', { name: 'Szczegóły' }).first().click();
    await page.waitForURL(/\/orders\/\d+$/);
    await settle();
    await dismissToasts();
    await page.getByRole('button', { name: 'Anuluj zamówienie' }).click();
    await page.getByText('Zamówienie zostało anulowane. Produkty wróciły do magazynu.').waitFor();
    await shot('14-order-cancelled', 'Zamówienie anulowane');
    evidence.cancelDialog = dialogs.at(-1);
    step = 'order-cancel-stock';
    await nav('Produkty');
    evidence.book1AfterCancel = (await product('Book1').innerText()).replace(/\s+/g, ' ');
    step = 'order-third';
    await addToCart('Book1', 1);
    await nav('Koszyk');
    await page.getByRole('button', { name: 'Złóż zamówienie' }).click();
    await page.waitForURL('**/orders');
    await dismissToasts();
    step = 'history';
    await page.reload();
    await shot('15-orders-history', 'Historia zamówień');

    step = 'dashboard';
    await nav('Dashboard');
    await shot('16-dashboard', 'Dashboard z danymi zagregowanymi');

    step = 'not-found';
    await page.goto(`${front}/orders/999`);
    await shot('17-order-not-found', 'Nieistniejące zamówienie - error state');

    step = 'logout';
    await nav('Dashboard');
    await page.getByRole('button', { name: 'Wyloguj' }).click();
    await page.waitForURL('**/login');
    await settle();
    save();
    completed = true;
  } finally {
    try { if (browser) await browser.close(); } finally {
      try { if (app) await app.close(); } finally {
        await cleanup();
        fs.writeFileSync(path.join(__dirname, 'capture-complete.json'), JSON.stringify({ completed, temporaryDatabaseRemoved: true, at: new Date().toISOString() }, null, 2));
      }
    }
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
