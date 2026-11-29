const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/configs/ormconfig');
const {
  doRegister,
  doLogin,
} = require('../src/controller/auth/auth.controller');
const { isDuplicateMemberEmail } = require('../src/utils/memberEmail');

test('a duplicate registration returns the email-specific validation message', async (t) => {
  const error = { code: '23505', constraint: 'users_email_unique_idx' };
  t.mock.method(db, 'getRepository', () => ({
    save: async () => {
      throw error;
    },
  }));
  const flash = t.mock.fn();
  const redirect = t.mock.fn();
  await doRegister(
    {
      body: {
        nama: 'QA',
        email: 'MEMBER@example.invalid',
        no_telp: '+1 (202) 555-0142',
        password: 'Kata sandi pengujian',
      },
      flash,
    },
    { redirect },
  );
  assert.equal(redirect.mock.calls[0].arguments[0], '/register');
  assert.match(flash.mock.calls[0].arguments[1], /Email ini sudah terdaftar/);
  assert.equal(
    isDuplicateMemberEmail({ ...error, constraint: 'users_pkey' }),
    false,
  );
});

test('login uses the indexed email key and requires a single matching account', async (t) => {
  const find = t.mock.fn(async () => [{ id: 1 }, { id: 2 }]);
  t.mock.method(db, 'getRepository', () => ({ find }));
  const flash = t.mock.fn();
  const redirect = t.mock.fn();
  const session = {};
  await doLogin(
    {
      body: { email: ' Demo@Example.Invalid ', password: 'QA' },
      flash,
      session,
    },
    { redirect },
  );
  const [query] = find.mock.calls[0].arguments;
  assert.equal(query.take, 2);
  assert.deepEqual(query.where.email.objectLiteralParameters, {
    memberEmail: 'Demo@Example.Invalid',
  });
  assert.match(
    query.where.email.getSql('u.email'),
    /member_email_key\(u\.email\) = member_email_key\(:memberEmail\)/,
  );
  assert.equal(redirect.mock.calls[0].arguments[0], '/login');
  assert.deepEqual(session, {});
});
