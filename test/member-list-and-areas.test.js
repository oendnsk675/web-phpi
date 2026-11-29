const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
const { Like } = require('typeorm');
const db = require('../src/configs/ormconfig');
const User = require('../src/models/User');
const users = require('../src/controller/admin/users.controller');

test('the member table returns the whole filtered count for each page', async (t) => {
  const findAndCount = t.mock.fn(async () => [[{ id: 3 }], 2]);
  t.mock.method(db, 'getRepository', () => ({
    findAndCount,
    count: async () => 5,
  }));
  const result = await users.getAll(
    {
      xhr: true,
      query: { draw: '2', start: '1', length: '1', search: { value: 'Rina' } },
    },
    { json: (value) => value },
  );
  const [options] = findAndCount.mock.calls[0].arguments;
  assert.deepEqual(options.where, { nama: Like('%Rina%') });
  assert.equal(Number(options.skip), 1);
  assert.equal(Number(options.take), 1);
  assert.equal(result.recordsTotal, 5);
  assert.equal(result.recordsFiltered, 2);
  assert.deepEqual(
    result.data.map((user) => user.id),
    [3],
  );
});

test('clearing all areas in the form updates only that relation; partial edits preserve it', async (t) => {
  const user = { id: 7, availableAreas: [{ id: 1, name: 'Bali' }] };
  const html = await ejs.renderFile(
    path.join(__dirname, '../src/views/pages/panel/members/profile/index.ejs'),
    {
      session: { user },
      user,
      type: 'edit',
      languages: [],
      specialInterest: [],
      availableAreas: user.availableAreas,
    },
  );
  assert.match(html, /type="hidden" name="availableAreas" value=""/);
  assert.match(html, /<option value="Bali"\s+selected>/);
  const memberRepository = {
    findOne: async () => ({ id: user.id }),
    save: t.mock.fn(),
    update: t.mock.fn(),
  };
  const runner = {
    manager: {
      getRepository: (model) => (model === User ? memberRepository : {}),
    },
    startTransaction() {},
    commitTransaction: t.mock.fn(),
    release() {},
  };
  t.mock.method(db, 'createQueryRunner', () => runner);
  const req = {
    session: { user: { id: user.id, role: 'user' } },
    params: { id: String(user.id) },
    query: { type: 'user' },
    flash() {},
  };
  const res = { redirect: (url) => url };
  for (const body of [{ availableAreas: '' }, { description: 'Deskripsi' }]) {
    assert.equal(
      await users.updatePersonalProfile({ ...req, body }, res),
      '/panel/profile',
    );
  }
  assert.deepEqual(
    memberRepository.save.mock.calls.map((call) => call.arguments),
    [[{ id: user.id, availableAreas: [] }]],
  );
  assert.deepEqual(
    memberRepository.update.mock.calls.map((call) => call.arguments),
    [[String(user.id), { description: 'Deskripsi' }]],
  );
  assert.equal(runner.commitTransaction.mock.callCount(), 2);
});
