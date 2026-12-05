import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { prepareTestDatabase } from './support/test-database.mjs';

// Integration tests for stage 3.3 (the lab's test_basket.py): the full user flow from registration to a
// completed order. The notification worker runs with a short interval, so the EMAIL and PUSH notifications
// are really delivered through the MailHog and ntfy containers (npm run db:up).
const run = randomUUID().slice(0, 8);
process.env.NOTIFICATION_WORKER_ENABLED = 'true';
process.env.NOTIFICATION_WORKER_INTERVAL_MS = '200';
process.env.ORDER_PUSH_TOPIC = `ztp-basket-${run}`;
const mailhogApi = (process.env.MAILHOG_API_URL ?? 'http://localhost:8025').replace(/\/+$/, '');
const ntfyUrl = (process.env.NTFY_URL ?? 'http://localhost:8088').replace(/\/+$/, '');

const { createApplication, cleanup } = await prepareTestDatabase();
let app;
let api;

before(async () => {
  app = await createApplication();
  await app.listen(0, '127.0.0.1');
  api = `${await app.getUrl()}/api/v1`;
});

after(async () => {
  try {
    if (app) await app.close();
  } finally {
    await cleanup();
  }
});

/** A minimal browser: keeps the auth_token cookie between requests. */
function client() {
  let cookie;
  return async function request(method, path, body, headers = {}) {
    const response = await fetch(`${api}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    const text = await response.text();
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : undefined };
  };
}

async function registerAndLogin() {
  const request = client();
  const email = `buyer-${run}-${randomUUID().slice(0, 6)}@example.com`;
  const password = 'StrongPass1!';
  const registered = await request('POST', '/auth/register', {
    email,
    password,
    confirmPassword: password,
    firstName: 'Jan',
    lastName: 'Kowalski',
  });
  assert.equal(registered.status, 201);
  const login = await request('POST', '/auth/login', { email, password });
  assert.equal(login.status, 200);
  return { request, email };
}

async function createProduct(request, quantity, price = '25.50') {
  const name = `P${randomUUID().replaceAll('-', '').slice(0, 10)}`;
  const response = await request('POST', '/products', { name, price, quantity, categoryId: 1 });
  assert.equal(response.status, 201);
  return response.body;
}

/** Registers a user, fills the cart with two products and checks out. Returns the PENDING order. */
async function placeOrder() {
  const user = await registerAndLogin();
  const first = await createProduct(user.request, 10, '25.50');
  const second = await createProduct(user.request, 4, '19.99');
  assert.equal((await user.request('POST', '/cart/items', { productId: first.id, quantity: 2 })).status, 201);
  assert.equal((await user.request('POST', '/cart/items', { productId: second.id, quantity: 3 })).status, 201);
  const checkout = await user.request('POST', '/cart/checkout');
  assert.equal(checkout.status, 201);
  return { ...user, order: checkout.body, products: [first, second] };
}

function complete(request, orderId, key) {
  return request('POST', `/orders/${orderId}/complete`, undefined, key ? { 'Idempotency-Key': key } : {});
}

async function orderNotifications(request, order) {
  const all = (await request('GET', '/notifications')).body;
  return all.filter((notification) => notification.content.includes(order.orderNumber));
}

async function waitUntil(check, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) assert.fail('condition not met within the time limit');
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

test('registration and login set a session cookie that identifies the user', async () => {
  const { request, email } = await registerAndLogin();
  const me = await request('GET', '/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.email, email);
  assert.equal((await fetch(`${api}/cart`)).status, 401, 'the cart requires a session');
});

test('the cart adds products with quantities, merges repeated adds and enforces stock', async () => {
  const { request } = await registerAndLogin();
  const product = await createProduct(request, 5, '10.00');

  const added = await request('POST', '/cart/items', { productId: product.id, quantity: 2 });
  assert.equal(added.status, 201);
  const again = await request('POST', '/cart/items', { productId: product.id, quantity: 3 });
  assert.equal(again.body.items.length, 1);
  assert.equal(again.body.items[0].quantity, 5);
  assert.equal(again.body.totalAmount, '50.00');

  assert.equal((await request('POST', '/cart/items', { productId: product.id, quantity: 1 })).status, 422);
  assert.equal((await request('POST', '/cart/items', { productId: product.id, quantity: 1.5 })).status, 400);
  assert.equal((await request('PATCH', `/cart/items/${again.body.items[0].id}`, { quantity: -1 })).status, 422);
});

test('checkout creates a PENDING order with a number and snapshot, lowers the stock and empties the cart', async () => {
  const { request, order, products } = await placeOrder();

  assert.match(order.orderNumber, /^ZAM-\d{8}-\d{6}$/);
  assert.ok(order.orderNumber.endsWith(String(order.id).padStart(6, '0')));
  assert.equal(order.status, 'PENDING');
  assert.equal(order.itemsCount, 5);
  assert.equal(order.totalAmount, '110.97'); // 2 × 25.50 + 3 × 19.99
  assert.deepEqual(
    order.items.map(({ productName, unitPrice, quantity, lineTotal }) => ({
      productName,
      unitPrice,
      quantity,
      lineTotal,
    })),
    [
      { productName: products[0].name, unitPrice: '25.50', quantity: 2, lineTotal: '51.00' },
      { productName: products[1].name, unitPrice: '19.99', quantity: 3, lineTotal: '59.97' },
    ],
  );

  assert.equal((await request('GET', `/products/${products[0].id}`)).body.quantity, 8);
  assert.equal((await request('GET', `/products/${products[1].id}`)).body.quantity, 1);
  const cart = (await request('GET', '/cart')).body;
  assert.equal(cart.items.length, 0);
  assert.equal(cart.totalAmount, '0.00');

  const history = (await request('GET', '/orders')).body;
  assert.deepEqual(
    history.map((entry) => entry.id),
    [order.id],
  );
  assert.equal((await request('GET', `/orders/${order.id}`)).body.items.length, 2);
  assert.equal((await request('POST', '/cart/checkout')).status, 422, 'an empty cart cannot be checked out');
});

test('completing an order changes its status to COMPLETED', async () => {
  const { request, order } = await placeOrder();
  const completed = await complete(request, order.id, `complete-${run}-${order.id}`);
  assert.equal(completed.status, 200);
  assert.equal(completed.body.status, 'COMPLETED');
  assert.equal(completed.headers.get('idempotent-replayed'), null);
  assert.equal((await request('GET', `/orders/${order.id}`)).body.status, 'COMPLETED');
});

test('the same Idempotency-Key returns the order again without executing the command twice', async () => {
  const { request, order } = await placeOrder();
  const key = `complete-${run}-${order.id}`;
  assert.equal((await complete(request, order.id, key)).status, 200);
  const notificationsAfterFirst = (await orderNotifications(request, order)).length;

  const replay = await complete(request, order.id, key);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.status, 'COMPLETED');
  assert.equal(replay.headers.get('idempotent-replayed'), 'true');
  assert.equal((await orderNotifications(request, order)).length, notificationsAfterFirst, 'no new notifications');
});

test('a completed order cannot be completed again with a different Idempotency-Key', async () => {
  const { request, order } = await placeOrder();
  assert.equal((await complete(request, order.id, `first-${run}-${order.id}`)).status, 200);

  const blocked = await complete(request, order.id, `second-${run}-${order.id}`);
  assert.equal(blocked.status, 422);
  assert.match(blocked.body.message, /COMPLETED to COMPLETED/);
  assert.equal((await orderNotifications(request, order)).length, 2, 'still one EMAIL and one PUSH');
});

test('the Idempotency-Key is required and cannot be reused for another order', async () => {
  const first = await placeOrder();
  assert.equal((await complete(first.request, first.order.id)).status, 400);

  const key = `shared-${run}`;
  assert.equal((await complete(first.request, first.order.id, key)).status, 200);
  const second = await placeOrder();
  assert.equal((await complete(second.request, second.order.id, key)).status, 409);
  assert.equal((await second.request('GET', `/orders/${second.order.id}`)).body.status, 'PENDING');
  assert.equal((await complete(second.request, first.order.id, `other-${run}`)).status, 404, "another user's order");
});

test('completing an order creates EMAIL and PUSH notifications that the worker delivers', async () => {
  const { request, order, email } = await placeOrder();
  assert.equal((await complete(request, order.id, `notify-${run}-${order.id}`)).status, 200);

  const created = await orderNotifications(request, order);
  assert.deepEqual(created.map((notification) => notification.channel).sort(), ['EMAIL', 'PUSH']);
  assert.equal(created.find((notification) => notification.channel === 'EMAIL').recipient, email);
  assert.equal(created.find((notification) => notification.channel === 'PUSH').recipient, `ztp-basket-${run}`);

  // The background worker (interval 200 ms) sends them once they are due, 1 s after completion.
  const sent = await waitUntil(async () => {
    const current = await orderNotifications(request, order);
    return current.every((notification) => notification.status === 'SENT') && current;
  });
  assert.equal(sent.length, 2);

  const mail = await (await fetch(`${mailhogApi}/api/v2/search?kind=to&query=${encodeURIComponent(email)}`)).json();
  assert.ok(
    mail.items.some((item) => item.Content.Body.includes(order.orderNumber)),
    'the e-mail should be in MailHog',
  );
  const topic = await (await fetch(`${ntfyUrl}/ztp-basket-${run}/json?poll=1`)).text();
  assert.ok(topic.includes(order.orderNumber), 'the push message should be on the ntfy topic');
});
