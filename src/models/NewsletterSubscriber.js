const { EntitySchema } = require('typeorm');

module.exports = new EntitySchema({
  name: 'NewsletterSubscriber',
  tableName: 'newsletter_subscribers',
  columns: {
    email: { type: 'varchar', length: 254, primary: true },
    subscribedAt: { type: 'timestamptz', createDate: true },
  },
});
