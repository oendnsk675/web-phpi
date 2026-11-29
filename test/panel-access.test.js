const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const registerRoutes = require('../src/routes');
const db = require('../src/configs/ormconfig');
const products = require('../src/controller/admin/products.controller');
const Product = require('../src/models/Product');
const ProductService = require('../src/models/ProductServices');
const { checkAuth } = require('../src/middlewares/auth');
const {
  checkAuthorization,
  checkMemberAccess,
} = require('../src/middlewares/authorization');

function routeHandlers(router, path, method) {
  return router.stack
    .find((layer) => layer.route?.path === path && layer.route.methods[method])
    .route.stack.map((layer) => layer.handle);
}

test('protected panel and photo routes authorize before handlers or uploads', () => {
  const app = express();
  registerRoutes(app);
  for (const [path, method, guard] of [
    ['/panel/dashboard', 'get', checkAuthorization],
    ['/panel/members/save', 'post', checkAuthorization],
    ['/panel/members/verify/:id', 'post', checkAuthorization],
    ['/panel/members/suspend/:id', 'post', checkAuthorization],
    ['/panel/category/save', 'post', checkAuthorization],
    ['/panel/category/update/:id', 'post', checkAuthorization],
    ['/panel/manage/card-member', 'get', checkAuthorization],
    ['/panel/members/update/:id', 'post', checkMemberAccess],
    ['/panel/members/update-personal-profile/:id', 'post', checkMemberAccess],
    ['/panel/products/update/:id', 'post', products.checkProductOwner],
  ]) {
    assert.deepEqual(
      routeHandlers(app._router, path, method).slice(0, 2),
      [checkAuth, guard],
      path,
    );
  }
  for (const router of [
    require('../src/routes/admin/location'),
    require('../src/routes/admin/post'),
  ]) {
    assert.deepEqual(
      router.stack.slice(0, 2).map((layer) => layer.handle),
      [checkAuth, checkAuthorization],
    );
  }
  const api = require('../src/routes/api');
  assert.deepEqual(routeHandlers(api, '/cdn/photo/:id', 'post').slice(0, 2), [
    checkAuth,
    checkMemberAccess,
  ]);
  assert.deepEqual(routeHandlers(api, '/user/by-ktp', 'post').slice(0, 2), [
    checkAuth,
    checkAuthorization,
  ]);
});

test('the profile policy admits the owner and administrators', () => {
  for (const [actor, expected] of [
    [{ id: 5, role: 'user' }, 'passed'],
    [{ id: 1, role: 'admin' }, 'passed'],
    [{ id: 6, role: 'user' }, 403],
  ]) {
    const result = checkMemberAccess(
      { session: { user: actor }, params: { id: '5' } },
      { sendStatus: (code) => code },
      () => 'passed',
    );
    assert.equal(result, expected);
  }
});

test('product ownership is applied to upload, edit, update and delete queries', async (t) => {
  const where = { id: 4, userId: 7 };
  const req = {
    params: { id: '4' },
    session: { user: { id: 7 } },
    flash: t.mock.fn(),
    body: { name: 'Tur contoh' },
  };
  const res = { sendStatus: (code) => code };
  const repo = {
    existsBy: t.mock.fn(async () => false),
    findOne: t.mock.fn(async () => null),
    delete: t.mock.fn(async () => ({ affected: 0 })),
  };
  t.mock.method(db, 'getRepository', () => repo);
  t.mock.method(db, 'transaction', (fn) => fn({ getRepository: () => repo }));
  assert.equal(await products.checkProductOwner(req, res, assert.fail), 404);
  assert.deepEqual(repo.existsBy.mock.calls[0].arguments[0], where);
  assert.equal(await products.edit(req, res), 404);
  assert.equal(await products.update(req, res), 404);
  assert.deepEqual(
    repo.findOne.mock.calls.map((call) => call.arguments[0].where),
    [where, where],
  );
  assert.equal(await products.delete(req, res), 404);
  assert.deepEqual(repo.delete.mock.calls[0].arguments[0], where);
});

test('product creation attaches the session owner and keeps product relations scoped', async (t) => {
  const parentSave = t.mock.fn(async () => ({ id: 8 }));
  const servicesSave = t.mock.fn(async () => []);
  t.mock.method(db, 'transaction', (fn) =>
    fn({
      getRepository(model) {
        if (model === Product) return { save: parentSave };
        assert.equal(model, ProductService);
        return { save: servicesSave };
      },
    }),
  );
  const req = {
    params: {},
    session: { user: { id: 7 } },
    flash: t.mock.fn(),
    body: {
      name: 'Tur contoh',
      price: '25',
      category: '1',
      location: '3',
      inclusions: 'Tiket',
    },
  };
  assert.equal(
    await products.save(req, { redirect: (path) => path }),
    '/panel/products',
  );
  assert.deepEqual(parentSave.mock.calls[0].arguments[0], {
    userId: 7,
    name: 'Tur contoh',
    price: '25',
    category: { id: 1 },
    location: { id: 3 },
  });
  assert.deepEqual(servicesSave.mock.calls[0].arguments[0], [
    { productId: 8, name: 'Tiket', type: 'inclusive' },
  ]);
});

test('saving an avatar writes only the photo column', async (t) => {
  const update = t.mock.fn(async () => ({ affected: 1 }));
  t.mock.method(db, 'getRepository', () => ({ update }));
  const req = {
    params: { id: '5' },
    session: { user: { id: 5 } },
    file: { filename: 'sintetis.png' },
  };
  const { uploadFoto } = require('../src/controller/admin/users.controller');
  const body = await uploadFoto(req, { json: (value) => value });
  assert.equal(body.filename, 'sintetis.png');
  assert.deepEqual(update.mock.calls[0].arguments, [
    { id: '5' },
    { photo: 'sintetis.png' },
  ]);
  assert.equal(req.session.user.photo, '/uploads/photos/sintetis.png');
});

test('administrative handlers require an authenticated administrator', () => {
  for (const [role, expected] of [
    ['admin', 'passed'],
    ['user', 403],
  ]) {
    const req = { baseUrl: '/api', session: { user: { id: 1, role } } };
    assert.equal(
      checkAuthorization(req, { sendStatus: (code) => code }, () => 'passed'),
      expected,
    );
  }
});
