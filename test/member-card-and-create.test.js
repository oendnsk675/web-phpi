const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
const db = require('../src/configs/ormconfig');
const users = require('../src/controller/admin/users.controller');

function completeMember() {
  return {
    id: 71,
    role: 'user',
    status: 'active',
    nama: 'Pemandu Uji',
    nip: 'NIP-QA',
    no_ktp: 'KTP-QA',
    photo: null,
    email: 'qa@example.invalid',
    province_code: '31',
    kabkota_code: '31.71',
    address: 'Alamat uji',
    birthday: '1990-01-01',
    gender: 'male',
    no_telp: '+1 (202) 555-0142',
    lastEducation: 'S1',
    trainingCertificationNumber: 'LAT-QA',
    competencyCertificationNumber: 'KOM-QA',
    qualification: 'Pemandu',
    validUntil: '2035-01-01',
    languages: [{ language: 'Indonesia' }],
  };
}

function cardResponse(t) {
  return {
    set: t.mock.fn(),
    type: t.mock.fn(function () {
      return this;
    }),
    send: t.mock.fn(),
    sendStatus: t.mock.fn(),
  };
}

test('only a verified member with the required profile can receive a card', async (t) => {
  const member = completeMember();
  const findOne = t.mock.fn(async () => member);
  t.mock.method(db, 'getRepository', () => ({ findOne }));
  const req = { session: { user: { id: member.id } } };
  for (const incomplete of [
    { status: 'inactive' },
    { status: 'suspended' },
    { role: 'admin' },
    { nip: null },
    { no_ktp: ' ' },
    { languages: [] },
    { qualification: '' },
  ]) {
    Object.assign(member, completeMember(), incomplete);
    const res = cardResponse(t);
    await users.getMemberCard(req, res);
    assert.equal(res.sendStatus.mock.calls[0].arguments[0], 403);
    assert.equal(res.send.mock.callCount(), 0);
    assert.deepEqual(findOne.mock.calls.at(-1).arguments[0].where, {
      id: member.id,
    });
  }
});

test('card is a private PNG and its content does not depend on an identity number', async (t) => {
  const member = completeMember();
  t.mock.method(db, 'getRepository', () => ({ findOne: async () => member }));
  const url = process.env.APP_URL;
  process.env.APP_URL = 'http://localhost:3000';
  t.after(() => {
    if (url === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = url;
  });
  const req = { session: { user: { id: member.id } } };
  const render = async () => {
    const res = cardResponse(t);
    await users.getMemberCard(req, res);
    assert.deepEqual(res.set.mock.calls[0].arguments, [
      'Cache-Control',
      'private, no-store',
    ]);
    assert.equal(res.type.mock.calls[0].arguments[0], 'png');
    const png = res.send.mock.calls[0].arguments[0];
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    return png;
  };
  const first = await render();
  member.no_ktp = 'KTP-QA-LAIN';
  assert.deepEqual(await render(), first);
});

test('the create form keeps a new record separate from an explicitly opened edit', async () => {
  const file = path.join(
    __dirname,
    '../src/views/pages/panel/members/create.ejs',
  );
  const data = { user: completeMember(), languages: [], session: { user: {} } };
  const create = await ejs.renderFile(file, { ...data, type: 'create' });
  assert.match(create, /action="\/panel\/members\/save"/);
  assert.doesNotMatch(create, /name="editingMemberId"/);
  assert.doesNotMatch(create, /action="\/panel\/members\/update\//);
  const edit = await ejs.renderFile(file, { ...data, type: 'edit' });
  assert.match(edit, /action="\/panel\/members\/update\/71"/);
  assert.match(edit, /name="editingMemberId" value="71"/);
  assert.doesNotMatch(edit, /data-member-lookup/);
});

test('creating a member with an existing identity stops before writing a record', async (t) => {
  const existsBy = t.mock.fn(async () => true);
  const save = t.mock.fn();
  t.mock.method(db, 'getRepository', () => ({ existsBy, save }));
  const flash = t.mock.fn();
  const redirect = t.mock.fn();
  const member = completeMember();
  await users.save(
    {
      session: { user: { role: 'admin' } },
      body: {
        no_ktp: member.no_ktp,
        email: member.email,
        no_telp: member.no_telp,
      },
      flash,
    },
    { redirect },
  );
  assert.deepEqual(existsBy.mock.calls[0].arguments, [
    { no_ktp: member.no_ktp },
  ]);
  assert.match(flash.mock.calls[0].arguments[1], /Nomor KTP sudah terdaftar/);
  assert.equal(redirect.mock.calls[0].arguments[0], '/panel/members/create');
  assert.equal(save.mock.callCount(), 0);
});

test('an admin save must match the member from the explicitly opened edit form', async (t) => {
  const flash = t.mock.fn();
  const redirect = t.mock.fn();
  const begin = t.mock.method(db, 'createQueryRunner', () =>
    assert.fail('unexpected write'),
  );
  await users.update(
    {
      session: { user: { id: 20, role: 'admin' } },
      params: { id: '71' },
      query: {},
      body: {},
      flash,
    },
    { redirect },
  );
  assert.equal(begin.mock.callCount(), 0);
  assert.equal(redirect.mock.calls[0].arguments[0], '/panel/members');
});
