const { createCanvas, loadImage } = require('canvas');
const QRCode = require('qrcode');
const { getGuidePhotoPath } = require('./uploadImages');
const path = require('path');

function drawImageCover(ctx, img, x, y, w, h) {
  const imgRatio = img.width / img.height;
  const targetRatio = w / h;

  let drawWidth = w;
  let drawHeight = h;
  let offsetX = 0;
  let offsetY = 0;

  if (imgRatio > targetRatio) {
    // Image is wider, crop sides
    drawHeight = h;
    drawWidth = h * imgRatio;
    offsetX = (drawWidth - w) / 2;
  } else {
    // Image is taller, crop top/bottom
    drawWidth = w;
    drawHeight = w / imgRatio;
    offsetY = (drawHeight - h) / 2;
  }

  ctx.drawImage(img, x - offsetX, y - offsetY, drawWidth, drawHeight);
}

exports.createMemberCard = async ({ name, nip, qrData, photo }) => {
  const width = 600;
  const height = 1000;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const root = path.join(__dirname, '..', '..');
  const images = path.join(root, 'public', 'assets', 'images');
  const background = await loadImage(path.join(images, 'phpi-card-member.png'));
  ctx.drawImage(background, 0, 0, width, height);

  ctx.fillStyle = '#fff';
  ctx.font = 'bold 35px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(name, 300, 600);
  ctx.textAlign = 'start';
  ctx.font = '25px Arial';
  ctx.fillText(`NIP     : ${nip}`, 60, 660);
  ctx.fillText('NSP/Reg : -', 60, 700);

  const qr = await loadImage(await QRCode.toDataURL(qrData, { margin: 1 }));
  ctx.drawImage(qr, (width - 160) / 2, 800, 160, 160);

  const photoUrl = await getGuidePhotoPath(photo);
  const image = await loadImage(
    photoUrl?.startsWith('/uploads/')
      ? path.join(root, photoUrl)
      : path.join(images, 'user.png'),
  );
  drawImageCover(ctx, image, (width - 250) / 2, 240, 250, 250);
  return canvas.toBuffer('image/png');
};
