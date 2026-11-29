const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const db = require('../src/configs/ormconfig');
const {
  doRegister,
  doLogin,
} = require('../src/controller/auth/auth.controller');
const { hashPassword, verifyPassword } = require('../src/utils/password');

test('registration stores only signup fields with member defaults and a salted hash', async (t) => {
  const save = t.mock.fn();
  t.mock.method(db, 'getRepository', () => ({ save }));
  const body = {
    nama: 'Pemandu QA',
    email: 'pemandu@example.invalid',
    no_telp: '+1 (202) 555-0142',
    password: randomUUID(),
    description: 'Field profil di luar pendaftaran',
  };
  const redirect = t.mock.fn();
  await doRegister({ body, flash: t.mock.fn() }, { redirect });

  assert.equal(redirect.mock.calls[0].arguments[0], '/login');
  const [account] = save.mock.calls[0].arguments;
  assert.deepEqual(account, {
    nama: body.nama,
    email: body.email,
    no_telp: body.no_telp,
    role: 'user',
    status: 'inactive',
    password: account.password,
  });
  assert.notEqual(account.password, body.password);
  assert.notEqual(account.password, await hashPassword(body.password));
  assert.equal(await verifyPassword(body.password, account.password), true);
});

test('login checks the password before storing only panel fields in the session', async (t) => {
  const password = randomUUID();
  const account = {
    id: 1,
    nama: 'Pemandu QA',
    nip: null,
    photo: null,
    role: 'user',
    status: 'inactive',
    sessionVersion: 0,
    password: await hashPassword(password),
  };
  t.mock.method(db, 'getRepository', () => ({ find: async () => [account] }));
  const req = {
    body: { email: 'pemandu@example.invalid', password: randomUUID() },
    session: {},
    flash: t.mock.fn(),
  };
  const redirect = t.mock.fn();
  await doLogin(req, { redirect });
  assert.equal(redirect.mock.calls[0].arguments[0], '/login');
  assert.deepEqual(req.session, {});

  req.body.password = password;
  await doLogin(req, { redirect });
  assert.equal(redirect.mock.calls[1].arguments[0], '/panel/profile');
  assert.deepEqual(req.session.user, {
    id: account.id,
    nama: account.nama,
    nip: null,
    photo: null,
    role: 'user',
    sessionVersion: 0,
  });
});
