exports.formatRupiah = (number) => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(number);
};

exports.formatPhoneNumber = (phone) => {
  if (!phone) return '';
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('62')) return cleaned;
  if (cleaned.startsWith('8')) {
    cleaned = '62' + cleaned;
  }
  return cleaned;
};

exports.getWhatsAppNumber = (phone) => {
  if (typeof phone !== 'string') return '';
  const compact = phone.trim().replace(/[\s().-]/g, '');
  if (!/^\+?\d+$/.test(compact)) return '';

  let number;
  if (compact.startsWith('+') || compact.startsWith('00')) {
    number = compact.replace(/^(?:\+|00)/, '');
  } else {
    number = exports.formatPhoneNumber(compact.replace(/^0/, '62'));
  }
  return /^[1-9]\d{7,14}$/.test(number) ? number : '';
};

/**
 * Format NSK(Nomor Sertifikat Kompetensi) number to comply with the PAR-XXXXX standard
 * @param {string} nsk - NSK number
 * @returns {string} Formatted NSK number
 */
exports.formatNSK = (nsk) => {
  return `PAR-${nsk}`;
};

exports.generateNIP = (kabkota_code, mm, yy, counter) => {
  if (!kabkota_code || kabkota_code.length < 4) {
    throw new Error('Invalid kabkota_code');
  }
  const serial = String(counter).padStart(4, '0');

  return `${kabkota_code}.${mm}${yy}.${serial}`;
};
