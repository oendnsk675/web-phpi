const { createCanvas, loadImage } = require('canvas');
const path = require('node:path');
const sharp = require('sharp');
const QRCode = require('qrcode');
const { getGuidePhotoPath } = require('./uploadImages');
const { readDesign } = require('./memberCardDesign');
const layout = require('../../public/assets/js/member-card-layout');

const root = path.join(__dirname, '..', '..');
const images = path.join(root, 'public/assets/images');
const profileQr = (url) => QRCode.toBuffer(url, { width: 400, margin: 4 });

async function loadArtwork(src) {
  // Persisted images are normalized WebP. Decode via sharp for Cairo builds without WebP support.
  const bytes = Buffer.from(
    src.slice('data:image/webp;base64,'.length),
    'base64',
  );
  return loadImage(await sharp(bytes).png().toBuffer());
}

async function createMemberCard({ name, nip, qrData, photo }, folder) {
  const design = await readDesign(folder);
  const canvas = createCanvas(layout.width, layout.height);
  const photoUrl = await getGuidePhotoPath(photo);
  const [background, memberPhoto, qr, artwork] = await Promise.all([
    design.background
      ? loadArtwork(design.background)
      : loadImage(path.join(images, 'phpi-card-member.png')),
    photoUrl?.startsWith('/uploads/')
      ? sharp(path.join(root, photoUrl))
          .rotate()
          .resize(250, 250)
          .png()
          .toBuffer()
          .then(loadImage)
      : loadImage(path.join(images, 'user.png')),
    profileQr(qrData).then(loadImage),
    Promise.all(
      design.layers.map((layer) =>
        layer.type === 'image' ? loadArtwork(layer.src) : null,
      ),
    ),
  ]);
  layout.draw(canvas.getContext('2d'), design, {
    name,
    nip,
    background,
    photo: memberPhoto,
    qr,
    images: artwork,
  });
  return canvas.toBuffer('image/png');
}

module.exports = { profileQr, createMemberCard };
