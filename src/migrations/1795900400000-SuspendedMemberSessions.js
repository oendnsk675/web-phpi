module.exports = class SuspendedMemberSessions1795900400000 {
  async up(queryRunner) {
    await queryRunner.query(
      "ALTER TYPE users_status_enum ADD VALUE 'suspended'",
    );
    await queryRunner.query(
      'ALTER TABLE users ADD COLUMN session_version integer NOT NULL DEFAULT 0',
    );
  }

  async down(queryRunner) {
    await queryRunner.query('LOCK TABLE users IN ACCESS EXCLUSIVE MODE');
    const [result] = await queryRunner.query(
      "SELECT EXISTS (SELECT 1 FROM users WHERE status::text = 'suspended') AS suspended",
    );
    if (result.suspended) {
      throw new Error(
        'Selesaikan peninjauan akun yang ditangguhkan sebelum mengembalikan skema lama.',
      );
    }
    await queryRunner.query(
      'ALTER TABLE users ALTER COLUMN status DROP DEFAULT',
    );
    await queryRunner.query(
      'ALTER TYPE users_status_enum RENAME TO users_status_enum_previous',
    );
    await queryRunner.query(
      "CREATE TYPE users_status_enum AS ENUM ('active', 'inactive')",
    );
    await queryRunner.query(
      'ALTER TABLE users ALTER COLUMN status TYPE users_status_enum USING status::text::users_status_enum',
    );
    await queryRunner.query(
      "ALTER TABLE users ALTER COLUMN status SET DEFAULT 'inactive'",
    );
    await queryRunner.query('DROP TYPE users_status_enum_previous');
    await queryRunner.query('ALTER TABLE users DROP COLUMN session_version');
  }
};
