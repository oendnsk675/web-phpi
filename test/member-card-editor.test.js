const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const QRCode = require('qrcode');
const { defaultDesign } = require('../public/assets/js/member-card-layout');
const { readDesign, applyDesign } = require('../src/utils/memberCardDesign');
const { createMemberCard } = require('../src/utils/qrcode');

async function fileStore(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'member-card-test-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  return folder;
}

async function solid(color) {
  const data = await sharp({
    create: { width: 32, height: 32, channels: 3, background: color },
  })
    .png()
    .toBuffer();
  return 'data:image/png;base64,' + data.toString('base64');
}

function assertProfileQr(image, url, qr) {
  const modules = QRCode.create(url).modules;
  const units = modules.size + 8; // Four quiet modules on each side.
  for (let row = 0; row < modules.size; row++) {
    for (let column = 0; column < modules.size; column++) {
      const x = qr.x + Math.floor(((column + 4.5) * qr.size) / units);
      const y = qr.y + Math.floor(((row + 4.5) * qr.size) / units);
      const pixel =
        image.data[(y * image.info.width + x) * image.info.channels];
      assert.equal(
        pixel < 128,
        Boolean(modules.get(row, column)),
        'QR must represent this member’s URL',
      );
    }
  }
}

test('applied design survives reload and personalizes downloaded cards', async (t) => {
  const folder = await fileStore(t);
  const person = {
    name: 'Pemandu Uji',
    nip: '123',
    photo: null,
    qrData: 'https://example.test/profile/101',
  };
  const original = await createMemberCard(person, folder);
  const qr = { x: 100, y: 85, size: 240 };
  const design = await applyDesign(
    {
      background: await solid('#0000ff'),
      layers: [
        { type: 'image', x: 3, y: 5, size: 60, src: await solid('#ff0000') },
        {
          type: 'text',
          x: 80,
          y: 31,
          size: 20,
          text: 'HPI',
          align: 'left',
          color: '#ffffff',
        },
      ],
      qr,
    },
    folder,
  );
  assert.deepEqual(await readDesign(folder), design);
  assert.deepEqual(
    await applyDesign(design, folder),
    design,
    'existing artwork survives saving without loss',
  );
  for (const id of [101, 202]) {
    const url = 'https://example.test/profile/' + id;
    const png = await createMemberCard({ ...person, qrData: url }, folder);
    assert.notDeepEqual(png, original);
    const bitmap = await sharp(png)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pixel = (x, y) =>
      bitmap.data
        .subarray((600 * y + x) * 3, (600 * y + x) * 3 + 3)
        .toString('hex');
    assert.equal(pixel(10, 10), 'ff0000');
    assert.equal(pixel(590, 990), '0000ff');
    assertProfileQr(bitmap, url, qr);
  }
  assert.deepEqual(await applyDesign(null, folder), defaultDesign());
  assert.deepEqual(await createMemberCard(person, folder), original);
});

test('invalid image data or QR geometry leaves the applied design intact', async (t) => {
  const folder = await fileStore(t);
  const saved = await applyDesign(defaultDesign(), folder);
  for (const change of [
    { background: 'foto tanpa data gambar' },
    { background: 'data:image/png;base64,YWJj' },
    { qr: { x: 595, y: 10, size: 120 } },
    { layers: [{}] },
  ]) {
    await assert.rejects(applyDesign({ ...saved, ...change }, folder), {
      status: 400,
    });
    assert.deepEqual(await readDesign(folder), saved);
  }
});

test('admin QR preview uses the current admin public profile with a trailing-slash APP_URL', async (t) => {
  const router = require('../src/routes/admin/memberCard');
  const previousUrl = process.env.APP_URL;
  process.env.APP_URL = 'https://example.test/';
  t.after(() => {
    if (previousUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = previousUrl;
  });
  const qrRoute = router.stack.find((layer) => layer.route?.path === '/qr');
  const req = { session: { user: { id: 43 } } };
  let png;
  await qrRoute.route.stack[0].handle(
    req,
    {
      type(mime) {
        assert.equal(mime, 'png');
        return {
          send: (data) => {
            png = data;
          },
        };
      },
    },
    assert.fail,
  );
  const bitmap = await sharp(png)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assertProfileQr(bitmap, 'https://example.test/profile/43', {
    x: 0,
    y: 0,
    size: bitmap.info.width,
  });
});
