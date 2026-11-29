const { hashPassword } = require('../utils/password');

module.exports = class HashUserPasswords1795900200000 {
  async up(queryRunner) {
    // The rename holds a write lock until TypeORM commits the migration.
    // Older app versions can no longer write plaintext to the converted column.
    await queryRunner.query(
      'ALTER TABLE users RENAME COLUMN password TO password_hash',
    );
    let lastId = null;
    while (true) {
      const rows = await queryRunner.query(
        'SELECT id, password_hash FROM users WHERE ($1::integer IS NULL OR id > $1) ORDER BY id LIMIT 32',
        [lastId],
      );
      if (!rows.length) break;
      for (const row of rows) {
        const hash = await hashPassword(row.password_hash);
        await queryRunner.query(
          'UPDATE users SET password_hash = $1 WHERE id = $2',
          [hash, row.id],
        );
      }
      lastId = rows[rows.length - 1].id;
    }
  }

  async down() {
    throw new Error('Hash kata sandi tidak dapat dikembalikan ke teks asli.');
  }
};
