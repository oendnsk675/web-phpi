const emailKeyBody = `SELECT lower(regexp_replace(value, '^[[:space:]]+|[[:space:]]+$', '', 'g'))`;

module.exports = class UniqueMemberEmail1795900300000 {
  static emailKeyBody = emailKeyBody;

  async up(queryRunner) {
    await queryRunner.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
    await queryRunner.query(`
      CREATE FUNCTION member_email_key(value text) RETURNS text
      LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$ ${emailKeyBody} $$
    `);
    const [existing] = await queryRunner.query(`
      SELECT EXISTS (
        SELECT 1 FROM users GROUP BY member_email_key(email) HAVING count(*) > 1
      ) AS duplicates
    `);
    if (existing.duplicates) {
      throw new Error(
        'Selesaikan duplikat email anggota sebelum menjalankan migrasi.',
      );
    }
    await queryRunner.query(
      'CREATE UNIQUE INDEX users_email_unique_idx ON users (member_email_key(email))',
    );
  }

  async down(queryRunner) {
    await queryRunner.query('DROP INDEX users_email_unique_idx');
    await queryRunner.query('DROP FUNCTION member_email_key(text)');
  }
};
