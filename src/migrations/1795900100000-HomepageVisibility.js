module.exports = class HomepageVisibility1795900100000 {
  async up(queryRunner) {
    await queryRunner.query(
      'ALTER TABLE products ADD COLUMN "showOnHomepage" boolean NOT NULL DEFAULT true',
    );
    await queryRunner.query(
      'ALTER TABLE posts ADD COLUMN "showOnHomepage" boolean NOT NULL DEFAULT true',
    );
    await queryRunner.query(
      'UPDATE products SET "showOnHomepage" = false WHERE id = $1 AND name = $2',
      [3, 'ASDASD'],
    );
    await queryRunner.query(
      'UPDATE posts SET "showOnHomepage" = false WHERE id = $1 AND title = $2',
      [2, 'test blog'],
    );
  }

  async down(queryRunner) {
    await queryRunner.query('ALTER TABLE posts DROP COLUMN "showOnHomepage"');
    await queryRunner.query(
      'ALTER TABLE products DROP COLUMN "showOnHomepage"',
    );
  }
};
