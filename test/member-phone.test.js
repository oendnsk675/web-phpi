const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/configs/ormconfig');
const { doRegister } = require('../src/controller/auth/auth.controller');
const members = require('../src/controller/admin/users.controller');
const { getWhatsAppNumber } = require('../src/utils/commons');

const validPhone = '+1 (202) 555-0193';
const duplicate = { code: '23505', constraint: 'users_phone_unique_idx' };

test('local and international spellings use the same WhatsApp number', () => {
  for (const source of [
    '0812 3456-7890',
    '81234567890',
    '+6281234567890',
    '006281234567890',
  ]) {
    assert.equal(getWhatsAppNumber(source), '6281234567890');
  }
  assert.equal(getWhatsAppNumber(validPhone), '12025550193');
});

test('public registration and admin creation reject invalid new phone numbers', async (t) => {
  const repository = t.mock.method(db, 'getRepository', () =>
    assert.fail('unexpected write'),
  );
  for (const [handler, returnTo] of [
    [doRegister, '/register'],
    [members.save, '/panel/members/create'],
  ]) {
    const req = {
      session: { user: { role: 'admin' } },
      body: {
        nama: 'QA',
        email: 'qa@example.invalid',
        no_telp: 'nomor invalid',
        password: 'Untuk data uji',
      },
      flash: t.mock.fn(),
    };
    const redirect = t.mock.fn();
    await handler(req, { redirect });
    assert.match(req.flash.mock.calls[0].arguments[1], /WhatsApp yang valid/);
    assert.equal(redirect.mock.calls[0].arguments[0], returnTo);
  }
  assert.equal(repository.mock.callCount(), 0);
});

test('both account creation routes report a WhatsApp collision from PostgreSQL', async (t) => {
  t.mock.method(db, 'getRepository', () => ({
    existsBy: async () => false,
    findOneBy: async () => null,
    save: async () => {
      throw duplicate;
    },
  }));
  t.mock.method(members, 'createNIP', async () => 'NIP-QA');
  for (const [handler, returnTo] of [
    [doRegister, '/register'],
    [members.save, '/panel/members/create'],
  ]) {
    const req = {
      session: { user: { role: 'admin' } },
      body: {
        nama: 'QA',
        email: 'qa@example.invalid',
        no_telp: validPhone,
        no_ktp: 'KTP-QA',
        password: 'Untuk data uji',
      },
      flash: t.mock.fn(),
    };
    const redirect = t.mock.fn();
    await handler(req, { redirect });
    assert.match(
      req.flash.mock.calls[0].arguments[1],
      /WhatsApp ini sudah terdaftar/,
    );
    assert.equal(redirect.mock.calls[0].arguments[0], returnTo);
  }
});

test('profile edits preserve an unchanged legacy number and validate any replacement', async (t) => {
  const legacy = 'belum diketahui';
  const saved = [];
  const repo = {
    findOne: async () => ({ id: 72, no_telp: legacy }),
    save: async (user) => {
      if (user.no_telp === '+1 (202) 555-0111') throw duplicate;
      saved.push({ ...user });
    },
  };
  const runner = {
    manager: { getRepository: () => repo },
    startTransaction: async () => {},
    release: async () => {},
    commitTransaction: t.mock.fn(),
    rollbackTransaction: t.mock.fn(),
  };
  t.mock.method(db, 'createQueryRunner', () => runner);
  for (const [phone, expected] of [
    [legacy, 'successMessage'],
    ['nomor baru invalid', 'errorMessage'],
    [validPhone, 'successMessage'],
    ['+1 (202) 555-0111', 'errorMessage'],
  ]) {
    const req = {
      session: { user: { id: 72, role: 'user' } },
      params: { id: '72' },
      query: { type: 'user' },
      body: { nama: 'Nama Uji', no_telp: phone },
      flash: t.mock.fn(),
    };
    const redirect = t.mock.fn();
    await members.update(req, { redirect });
    assert.equal(req.flash.mock.calls[0].arguments[0], expected);
    assert.equal(redirect.mock.calls[0].arguments[0], '/panel/profile');
  }
  assert.deepEqual(
    saved.map(({ no_telp }) => no_telp),
    [legacy, validPhone],
  );
  assert.equal(runner.rollbackTransaction.mock.callCount(), 2);
  assert.equal(runner.commitTransaction.mock.callCount(), 2);
});
