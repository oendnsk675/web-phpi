const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/configs/ormconfig');
const { checkAuth } = require('../src/middlewares/auth');

test('suspension terminates a panel session, including an unused session after reactivation', async (t) => {
  let account = { id: 1, role: 'user', status: 'inactive', sessionVersion: 0 };
  t.mock.method(db, 'getRepository', () => ({ findOne: async () => account }));
  const next = t.mock.fn();
  const req = {
    baseUrl: '',
    flash: t.mock.fn(),
    session: { user: { id: 1, role: 'user', sessionVersion: 0 } },
  };
  req.session.regenerate = (done) => {
    delete req.session.user;
    done();
  };
  const res = {
    set: t.mock.fn(),
    redirect: t.mock.fn(),
    sendStatus: t.mock.fn(),
  };
  await checkAuth(req, res, next);
  assert.equal(next.mock.callCount(), 1);
  account = { ...account, status: 'suspended', sessionVersion: 1 };
  await checkAuth(req, res, next);
  assert.equal(req.session.user, undefined);
  assert.equal(res.redirect.mock.calls[0].arguments[0], '/login');
  account = { ...account, status: 'active' };
  req.baseUrl = '/api';
  req.session.user = { id: 1, role: 'user', sessionVersion: 0 };
  await checkAuth(req, res, next);
  assert.equal(res.sendStatus.mock.calls[0].arguments[0], 401);
  assert.equal(next.mock.callCount(), 1);
  assert.equal(req.session.user, undefined);
});
