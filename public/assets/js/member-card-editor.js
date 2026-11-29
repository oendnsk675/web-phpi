(async function () {
  const layout = window.memberCardLayout;
  const base = '/panel/manage/card-member';
  const byId = (id) => document.getElementById(id);
  const canvas = byId('card-preview');
  const ctx = canvas.getContext('2d');
  const message = byId('card-message');
  const tools = byId('card-tools');
  const controls = byId('card-controls');
  const selector = byId('card-item');
  const images = new Map();
  let design;
  let selected = 'qr';

  function image(src) {
    if (!images.has(src)) {
      const img = new Image();
      images.set(src, img);
      img.src = src;
    }
    return images.get(src);
  }

  const defaultBackground = '/assets/images/phpi-card-member.png';
  const photo = image('/assets/images/user.png');
  const qr = image(base + '/qr');
  function preload() {
    return Promise.all(
      [
        photo,
        qr,
        image(design.background || defaultBackground),
        ...design.layers
          .filter((layer) => layer.type === 'image')
          .map((layer) => image(layer.src)),
      ].map((img) => img.decode()),
    );
  }

  function draw() {
    layout.draw(ctx, design, {
      background: image(design.background || defaultBackground),
      qr,
      photo,
      name: 'Nama Anggota',
      nip: '000001',
      images: design.layers.map((layer) =>
        layer.type === 'image' ? image(layer.src) : null,
      ),
    });
  }

  function current() {
    return selected === 'qr' ? design.qr : design.layers[Number(selected)];
  }

  function bounds() {
    const size = current().size;
    if (selected === 'qr')
      return {
        x: layout.width - size,
        y: layout.height - size,
        min: 96,
        max: 400,
      };
    return {
      x: layout.width - 1,
      y: layout.height - 1,
      min: current().type === 'text' ? 8 : 1,
      max: current().type === 'text' ? 120 : layout.width,
    };
  }

  function refresh() {
    const item = current();
    const hasText = item.type === 'text';
    const limit = bounds();
    selector.replaceChildren(new Option('QR profil anggota', 'qr'));
    design.layers.forEach((layer, index) =>
      selector.add(
        new Option(
          layer.type === 'text'
            ? 'Teks · ' + layer.text
            : 'Gambar ' + (index + 1),
          String(index),
        ),
      ),
    );
    selector.value = selected;
    byId('text-props').hidden = !hasText;
    byId('qr-props').hidden = selected !== 'qr';
    byId('card-remove').hidden = selected === 'qr';
    for (const axis of ['x', 'y']) {
      byId('card-' + axis).max = limit[axis];
      byId('card-' + axis).value = item[axis];
    }
    const size = byId('card-size');
    size.min = limit.min;
    size.max = limit.max;
    size.value = item.size;
    if (hasText) {
      for (const key of ['text', 'color', 'align'])
        byId('card-' + key).value = item[key];
      for (const key of ['bold', 'italic'])
        byId('card-' + key).checked = item[key];
    }
    draw();
  }

  function changed() {
    message.textContent = 'Perubahan belum diterapkan.';
    refresh();
  }

  function busy(value) {
    tools.disabled = controls.disabled = value;
  }

  async function json(url, options) {
    const response = await fetch(url, options);
    if (
      response.redirected ||
      !response.headers.get('content-type')?.includes('application/json')
    ) {
      throw new Error('Tidak bisa mengakses editor. Periksa sesi login Anda.');
    }
    const data = await response.json();
    if (!response.ok)
      throw new Error(data.message || 'Gagal memuat atau menyimpan desain.');
    return data;
  }

  try {
    const state = await json(base + '/design');
    design = state.design;
    byId('card-qr-url').value = state.previewUrl;
    await preload();
    refresh();
    message.textContent = '';
    busy(false);
  } catch (error) {
    message.textContent = error.message;
    return;
  }

  selector.addEventListener('change', () => {
    selected = selector.value;
    refresh();
  });
  byId('add-qr-btn').onclick = () => {
    selected = 'qr';
    refresh();
    byId('card-x').focus();
  };

  function add(layer) {
    if (design.layers.length >= 16) {
      message.textContent = 'Maksimal 16 elemen tambahan per kartu.';
      return;
    }
    design.layers.push(layer);
    selected = String(design.layers.length - 1);
    changed();
  }
  byId('add-text-btn').onclick = () => {
    add({
      type: 'text',
      x: 60,
      y: 110,
      size: 32,
      text: 'Teks baru',
      color: '#ffffff',
      align: 'left',
      bold: false,
      italic: false,
    });
  };

  async function importImage(file) {
    if (
      !['image/png', 'image/webp', 'image/jpeg'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    )
      throw new Error('Pilih PNG, JPEG, atau WebP maksimal 5 MB.');
    const url = URL.createObjectURL(file);
    try {
      const bitmap = new Image();
      bitmap.src = url;
      await bitmap.decode();
      const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
      const buffer = document.createElement('canvas');
      buffer.width = Math.max(1, Math.round(bitmap.width * scale));
      buffer.height = Math.max(1, Math.round(bitmap.height * scale));
      buffer
        .getContext('2d')
        .drawImage(bitmap, 0, 0, buffer.width, buffer.height);
      const src = buffer.toDataURL('image/webp', 0.85);
      await image(src).decode();
      return src;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  for (const id of ['bg-image-canvas', 'card-image-file']) {
    const input = byId(id);
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      busy(true);
      try {
        const src = await importImage(file);
        if (id === 'bg-image-canvas') {
          design.background = src;
          changed();
        } else add({ type: 'image', x: 60, y: 110, size: 140, src });
      } catch (error) {
        message.textContent = error.message;
      } finally {
        input.value = '';
        busy(false);
      }
    };
  }

  byId('card-remove').onclick = () => {
    if (selected === 'qr') return;
    design.layers.splice(Number(selected), 1);
    selected = 'qr';
    changed();
  };

  function place(x, y) {
    const limit = bounds();
    current().x = Math.max(0, Math.min(limit.x, Math.round(x)));
    current().y = Math.max(0, Math.min(limit.y, Math.round(y)));
  }

  for (const key of ['x', 'y', 'size']) {
    byId('card-' + key).onchange = (event) => {
      const value = event.target.valueAsNumber;
      if (Number.isInteger(value)) {
        if (key === 'size')
          current().size = Math.max(
            bounds().min,
            Math.min(bounds().max, value),
          );
        place(
          key === 'x' ? value : current().x,
          key === 'y' ? value : current().y,
        );
      }
      changed();
    };
  }
  for (const key of ['text', 'color', 'align', 'bold', 'italic']) {
    byId('card-' + key).oninput = (event) => {
      current()[key] = ['bold', 'italic'].includes(key)
        ? event.target.checked
        : event.target.value;
      changed();
    };
  }

  // The selector identifies the element; the canvas can place it by touch or mouse.
  function placeAtPointer(event) {
    if (controls.disabled) return;
    const rect = canvas.getBoundingClientRect();
    place(
      ((event.clientX - rect.left) * layout.width) / rect.width,
      ((event.clientY - rect.top) * layout.height) / rect.height,
    );
    changed();
  }
  canvas.onpointerdown = (event) => {
    canvas.setPointerCapture(event.pointerId);
    placeAtPointer(event);
  };
  canvas.onpointermove = (event) => {
    if (canvas.hasPointerCapture(event.pointerId)) placeAtPointer(event);
  };

  async function apply(reset) {
    busy(true);
    try {
      const data = await json(base + '/design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/vnd.hpi.member-card+json' },
        body: JSON.stringify({ design: reset ? null : design }),
      });
      design = data.design;
      selected = 'qr';
      await preload();
      refresh();
      message.textContent = reset
        ? 'Desain bawaan dipulihkan.'
        : 'Desain kartu diterapkan.';
    } catch (error) {
      message.textContent = error.message;
    } finally {
      busy(false);
    }
  }
  byId('card-apply').onclick = () => apply(false);
  byId('card-default').onclick = () => {
    if (window.confirm('Pulihkan desain kartu bawaan untuk seluruh anggota?'))
      apply(true);
  };
})();
