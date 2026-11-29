// Match getWhatsAppNumber, including ECMAScript whitespace and international prefixes.
const phoneKeyBody = String.raw`
  WITH input AS (
    SELECT regexp_replace(value COLLATE "C", U&'[ ().\0009-\000D\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF-]', '', 'g') AS compact
  ), normalized AS (
    SELECT CASE
      WHEN compact !~ '^[+]?[0-9]+$' THEN NULL
      WHEN compact LIKE '+%' THEN substr(compact, 2)
      WHEN compact LIKE '00%' THEN substr(compact, 3)
      WHEN compact LIKE '0%' THEN '62' || substr(compact, 2)
      WHEN compact LIKE '8%' THEN '62' || compact
      ELSE compact
    END AS digits FROM input
  )
  SELECT CASE WHEN digits ~ '^[1-9][0-9]{7,14}$' THEN digits END FROM normalized
`;

module.exports = class UniqueMemberPhone1795900500000 {
  static phoneKeyBody = phoneKeyBody;

  async up(queryRunner) {
    await queryRunner.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
    await queryRunner.query(`
      CREATE FUNCTION member_phone_key(value text) RETURNS text
      LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$ ${phoneKeyBody} $$
    `);
    const [existing] = await queryRunner.query(`
      SELECT EXISTS (
        SELECT 1 FROM users WHERE member_phone_key(no_telp) IS NOT NULL
        GROUP BY member_phone_key(no_telp) HAVING count(*) > 1
      ) AS duplicates
    `);
    if (existing.duplicates) {
      throw new Error(
        'Selesaikan duplikat nomor WhatsApp anggota sebelum menjalankan migrasi.',
      );
    }
    await queryRunner.query(`
      CREATE UNIQUE INDEX users_phone_unique_idx ON users (member_phone_key(no_telp))
      WHERE member_phone_key(no_telp) IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE FUNCTION validate_member_phone() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP = 'UPDATE' AND NEW.no_telp IS NOT DISTINCT FROM OLD.no_telp THEN
          RETURN NEW;
        END IF;
        IF member_phone_key(NEW.no_telp) IS NULL THEN
          RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'users_phone_valid',
            MESSAGE = 'Nomor WhatsApp tidak valid.';
        END IF;
        RETURN NEW;
      END;
      $$
    `);
    await queryRunner.query(`
      CREATE TRIGGER users_phone_valid BEFORE INSERT OR UPDATE OF no_telp ON users
      FOR EACH ROW EXECUTE FUNCTION validate_member_phone()
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TRIGGER users_phone_valid ON users');
    await queryRunner.query('DROP FUNCTION validate_member_phone()');
    await queryRunner.query('DROP INDEX users_phone_unique_idx');
    await queryRunner.query('DROP FUNCTION member_phone_key(text)');
  }
};
