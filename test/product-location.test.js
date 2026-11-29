const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
const db = require('../src/configs/ormconfig');
const products = require('../src/controller/admin/products.controller');
const Product = require('../src/models/Product');
const Category = require('../src/models/Category');
const ProductLocation = require('../src/models/ProductLocation');
const ProductService = require('../src/models/ProductServices');

const template = path.join(
  __dirname,
  '../src/views/pages/panel/products/create.ejs',
);
const categories = [
  { id: 10, name: 'Budaya' },
  { id: 11, name: 'Alam' },
];
const locations = [
  { id: 20, name: 'Lokasi A' },
  { id: 21, name: 'Lokasi B' },
];

function selectedIds(html) {
  return Array.from(
    html.matchAll(/<option\s+value="(\d+)"\s+selected\b/g),
    (match) => Number(match[1]),
  );
}

test('creating and editing a product restores the selected category and destination', async (t) => {
  const stored = { id: 9, productServices: [], banners: [], itineraries: [] };
  const repo = {
    save: async (values) => Object.assign(stored, values),
    findOne: async ({ relations }) => {
      if (!relations) return { id: stored.id };
      assert.ok(
        relations.includes('category') && relations.includes('location'),
      );
      return { ...stored };
    },
  };
  const repos = new Map([
    [Product, repo],
    [Category, { find: async () => categories }],
    [ProductLocation, { find: async () => locations }],
    [ProductService, { save: async () => {}, delete: async () => {} }],
  ]);
  const getRepository = (model) => repos.get(model);
  t.mock.method(db, 'getRepository', getRepository);
  t.mock.method(db, 'transaction', async (save) => save({ getRepository }));
  const req = {
    params: {},
    session: { user: { id: 5 } },
    flash: t.mock.fn(),
    body: { name: 'Tur uji', price: '20000', category: '10', location: '21' },
  };
  const res = {
    redirect: (url) => url,
    render: (_, locals) => ejs.renderFile(template, locals),
  };
  assert.equal(await products.save(req, res), '/panel/products');
  req.params.id = '9';
  assert.deepEqual(selectedIds(await products.edit(req, res)), [10, 21]);
  req.body = { category: '11', location: '20' };
  assert.equal(await products.update(req, res), '/panel/products');
  assert.deepEqual(selectedIds(await products.edit(req, res)), [11, 20]);
});

test('an old product with missing relations still opens for correction', async () => {
  const html = await ejs.renderFile(template, {
    type: 'edit',
    product: { id: 9, category: null, location: null },
    productServices: [],
    categories,
    locations,
  });
  assert.deepEqual(selectedIds(html), []);
  assert.match(html, /Pilih Kategori/);
  assert.match(html, /Pilih Location/);
});

test('a new product needs both selections before anything is stored', async (t) => {
  const transaction = t.mock.method(db, 'transaction');
  for (const body of [{ category: '10' }, { location: '21' }]) {
    const flash = t.mock.fn();
    assert.equal(
      await products.save(
        { params: {}, body, flash },
        { redirect: (url) => url },
      ),
      '/panel/products/create',
    );
    assert.deepEqual(flash.mock.calls[0].arguments, [
      'errorMessage',
      'Pilih kategori dan lokasi produk.',
    ]);
  }
  assert.equal(transaction.mock.callCount(), 0);
});
