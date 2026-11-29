// Both the editor and the issued PNG use the same coordinates and layer order.
(function () {
  const width = 600;
  const height = 1000;
  const defaultDesign = () => ({
    background: null,
    layers: [],
    qr: { x: 220, y: 800, size: 160 },
  });

  function draw(ctx, design, { background, images, photo, qr, name, nip }) {
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(background, 0, 0, width, height);
    for (const [index, layer] of design.layers.entries()) {
      if (layer.type === 'image') {
        const image = images[index];
        ctx.drawImage(
          image,
          layer.x,
          layer.y,
          layer.size,
          (layer.size * image.height) / image.width,
        );
      } else {
        ctx.font = [
          layer.italic && 'italic',
          layer.bold && 'bold',
          layer.size + 'px Arial',
        ]
          .filter(Boolean)
          .join(' ');
        ctx.fillStyle = layer.color;
        ctx.textAlign = layer.align;
        ctx.textBaseline = 'top';
        ctx.fillText(layer.text, layer.x, layer.y);
      }
    }
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 35px Arial';
    ctx.fillText(name, 300, 600, 570);
    ctx.textAlign = 'start';
    ctx.font = '25px Arial';
    ctx.fillText('NIP     : ' + nip, 60, 660);
    ctx.fillText('NSP/Reg : -', 60, 700);

    const crop = Math.min(photo.width, photo.height);
    ctx.drawImage(
      photo,
      (photo.width - crop) / 2,
      (photo.height - crop) / 2,
      crop,
      crop,
      175,
      240,
      250,
      250,
    );
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr, design.qr.x, design.qr.y, design.qr.size, design.qr.size);
    ctx.imageSmoothingEnabled = true;
  }

  const layout = { width, height, defaultDesign, draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = layout;
  else window.memberCardLayout = layout;
})();
