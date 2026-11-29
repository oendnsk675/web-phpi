const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');
const {
  defaultDesign,
  width,
  height,
} = require('../../public/assets/js/member-card-layout');

const directory = path.resolve(__dirname, '../../uploads/.card-template');
const designFile = 'design.json';
const maxBytes = 900 * 1024;
const invalid = () =>
  Object.assign(new Error('Desain kartu tidak valid.'), { status: 400 });

const tooLarge = () =>
  Object.assign(
    new Error(
      'Ukuran desain terlalu besar. Kurangi jumlah atau ukuran gambar.',
    ),
    { status: 413 },
  );

function number(value, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) throw invalid();
  return value;
}

async function raster(source, previousImages) {
  if (typeof source !== 'string') throw invalid();
  if (previousImages.has(source)) return source;
  const match =
    /^data:image\/(?:png|jpeg|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(
      source,
    );
  if (!match) throw invalid();
  const buffer = Buffer.from(match[1], 'base64');
  try {
    const image = sharp(buffer, { limitInputPixels: 12000000 });
    const { format, pages } = await image.metadata();
    if (!['png', 'jpeg', 'webp'].includes(format) || pages > 1) throw invalid();
    const result = await image
      .rotate()
      .resize({
        width: 1000,
        height: 1000,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 90, lossless: buffer.length <= 8192 })
      .toBuffer();
    return 'data:image/webp;base64,' + result.toString('base64');
  } catch {
    throw invalid();
  }
}

async function validateDesign(input, previousImages) {
  if (
    !input ||
    !Array.isArray(input.layers) ||
    input.layers.length > 16 ||
    !input.qr
  )
    throw invalid();
  const size = number(input.qr.size, 96, 400);
  const design = {
    qr: {
      size,
      x: number(input.qr.x, 0, width - size),
      y: number(input.qr.y, 0, height - size),
    },
    background:
      input.background === null
        ? null
        : await raster(input.background, previousImages),
    layers: [],
  };
  for (const layer of input.layers) {
    if (!layer || !['text', 'image'].includes(layer.type)) throw invalid();
    const item = {
      type: layer.type,
      x: number(layer.x, 0, width - 1),
      y: number(layer.y, 0, height - 1),
    };
    if (layer.type === 'image') {
      item.size = number(layer.size, 1, width);
      item.src = await raster(layer.src, previousImages);
    } else {
      if (
        typeof layer.text !== 'string' ||
        layer.text.length > 120 ||
        typeof layer.color !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(layer.color) ||
        !['left', 'center', 'right'].includes(layer.align)
      )
        throw invalid();
      Object.assign(item, {
        text: layer.text,
        size: number(layer.size, 8, 120),
        color: layer.color,
        align: layer.align,
        bold: layer.bold === true,
        italic: layer.italic === true,
      });
    }
    design.layers.push(item);
  }
  return design;
}

async function readDesign(folder = directory) {
  try {
    return JSON.parse(await fs.readFile(path.join(folder, designFile), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return defaultDesign();
    throw error;
  }
}

async function applyDesign(input, folder = directory) {
  const target = path.join(folder, designFile);
  if (input === null) {
    await fs.rm(target, { force: true });
    return defaultDesign();
  }
  if (!input || typeof input !== 'object') throw invalid();
  if (Buffer.byteLength(JSON.stringify(input)) > maxBytes) throw tooLarge();
  const previous = await readDesign(folder);
  const previousImages = new Set([
    previous.background,
    ...previous.layers.map((layer) => layer.src),
  ]);
  const design = await validateDesign(input, previousImages);
  const data = JSON.stringify(design);
  if (Buffer.byteLength(data) > maxBytes) throw tooLarge();
  await fs.mkdir(folder, { recursive: true, mode: 0o700 });
  const tmp = path.join(folder, randomUUID() + '.tmp');
  try {
    await fs.writeFile(tmp, data, { flag: 'wx', mode: 0o600 });
    await fs.rename(tmp, target);
  } finally {
    await fs.rm(tmp, { force: true });
  }
  return design;
}

module.exports = { readDesign, applyDesign, maxBytes };
