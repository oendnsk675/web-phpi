const {
  isDuplicateMemberEmail,
  duplicateEmailMessage,
} = require('./memberEmail');

const invalidPhoneMessage = 'Masukkan nomor WhatsApp yang valid.';
const duplicatePhoneMessage =
  'Nomor WhatsApp ini sudah terdaftar. Gunakan nomor lain.';

function memberContactError(error) {
  if (isDuplicateMemberEmail(error)) return duplicateEmailMessage;
  if (error.code === '23505' && error.constraint === 'users_phone_unique_idx')
    return duplicatePhoneMessage;
  if (error.code === '23514' && error.constraint === 'users_phone_valid')
    return invalidPhoneMessage;
  return null;
}

module.exports = { invalidPhoneMessage, memberContactError };
