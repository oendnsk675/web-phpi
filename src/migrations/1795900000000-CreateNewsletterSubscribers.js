module.exports = class CreateNewsletterSubscribers1795900000000 {
  async up(queryRunner) {
    await queryRunner.query(`
      CREATE TABLE "newsletter_subscribers" (
        "email" VARCHAR(254) PRIMARY KEY,
        "subscribedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
  }

  async down(queryRunner) {
    await queryRunner.query('DROP TABLE "newsletter_subscribers"');
  }
};
