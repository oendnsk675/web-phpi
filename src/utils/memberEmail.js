const { Raw } = require('typeorm');

function matchMemberEmail(email) {
  return Raw(
    (column) => `member_email_key(${column}) = member_email_key(:memberEmail)`,
    { memberEmail: email.trim() },
  );
}

function isDuplicateMemberEmail(error) {
  return (
    error.code === '23505' && error.constraint === 'users_email_unique_idx'
  );
}

const duplicateEmailMessage =
  'Email ini sudah terdaftar. Gunakan alamat email lain.';

module.exports = {
  matchMemberEmail,
  isDuplicateMemberEmail,
  duplicateEmailMessage,
};
