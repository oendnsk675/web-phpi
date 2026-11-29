const { createHash } = require('node:crypto');
const { parseArgs } = require('node:util');
const {
  emailKeyBody,
} = require('../migrations/1795900300000-UniqueMemberEmail');
const {
  phoneKeyBody,
} = require('../migrations/1795900500000-UniqueMemberPhone');

const expectedFields = [
  'accounts',
  'posts',
  'remainingAccounts',
  'remainingAdmins',
];

async function inspectDuplicates(runner) {
  if (!runner.isTransactionActive)
    throw new Error(
      'Gunakan transaksi yang aktif untuk audit dan pembersihan.',
    );
  await runner.query(
    'LOCK TABLE users, posts, products, comments, reviews IN SHARE ROW EXCLUSIVE MODE',
  );

  // Use the same canonical keys as the two unique indexes, before or after migration.
  // A transitive group contains precisely the union of rows sharing at least one key.
  const matches = await runner.query(`
    WITH keys AS (
      SELECT u.id, nullif(mail.key, '') AS email_key, phone.key AS phone_key
      FROM users u
      CROSS JOIN LATERAL (SELECT u.email::text AS value) email_input
      CROSS JOIN LATERAL (${emailKeyBody}) mail(key)
      CROSS JOIN LATERAL (
        SELECT (${phoneKeyBody}) AS key FROM (SELECT u.no_telp::text AS value) phone_input
      ) phone
    ), counted AS (
      SELECT *, count(*) OVER (PARTITION BY email_key) AS emails,
                count(*) OVER (PARTITION BY phone_key) AS phones
        FROM keys
    )
    SELECT id FROM counted
     WHERE (email_key IS NOT NULL AND emails > 1) OR (phone_key IS NOT NULL AND phones > 1)
     ORDER BY id
  `);
  const ids = matches.map((row) => row.id);
  const articles = await runner.query(
    'SELECT id FROM posts WHERE "authorId" = ANY($1::int[]) ORDER BY id',
    [ids],
  );
  const postIds = articles.map((row) => row.id);
  const [counts] = await runner.query(
    `
    SELECT (SELECT count(*) FROM users WHERE NOT (id = ANY($1::int[])))::int AS "remainingAccounts",
           (SELECT count(*) FROM users WHERE role = 'admin' AND NOT (id = ANY($1::int[])))::int AS "remainingAdmins",
           (SELECT count(*) FROM products WHERE "userId" = ANY($1::int[]))::int AS products,
           (SELECT count(*) FROM comments WHERE "userId" = ANY($1::int[]) OR "postId" = ANY($2::int[]))::int AS comments,
           (SELECT count(*) FROM reviews WHERE "userId" = ANY($1::int[]))::int AS reviews
  `,
    [ids, postIds],
  );
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([ids, postIds]))
    .digest('hex');
  return {
    ids,
    postIds,
    summary: {
      accounts: ids.length,
      posts: postIds.length,
      ...counts,
      fingerprint,
    },
  };
}

async function auditDuplicateAccounts(runner) {
  return (await inspectDuplicates(runner)).summary;
}

async function removeDuplicateAccounts(runner, expected) {
  const { ids, postIds, summary } = await inspectDuplicates(runner);
  for (const field of expectedFields) {
    if (
      !Number.isSafeInteger(expected?.[field]) ||
      expected[field] !== summary[field]
    ) {
      throw new Error(
        'Jumlah ' +
          field +
          ' berbeda dari konfirmasi. Jalankan pratinjau kembali.',
      );
    }
  }
  if (
    expected.fingerprint !== undefined &&
    expected.fingerprint !== summary.fingerprint
  ) {
    throw new Error('Daftar akun atau artikel telah berubah sejak pratinjau.');
  }
  if (summary.products || summary.comments || summary.reviews) {
    throw new Error(
      'Produk, komentar atau ulasan terkait terdeteksi. Pembersihan dibatalkan.',
    );
  }
  const [posts] = await runner.query(
    'WITH removed AS (DELETE FROM posts WHERE id = ANY($1::int[]) RETURNING id) SELECT count(*)::int AS n FROM removed',
    [postIds],
  );
  const [users] = await runner.query(
    'WITH removed AS (DELETE FROM users WHERE id = ANY($1::int[]) RETURNING id) SELECT count(*)::int AS n FROM removed',
    [ids],
  );
  if (posts.n !== summary.posts || users.n !== summary.accounts)
    throw new Error('Jumlah yang terhapus berbeda dari audit.');
  const [after] = await runner.query(
    "SELECT count(*)::int AS accounts, count(*) FILTER (WHERE role = 'admin')::int AS admins FROM users",
  );
  if (
    after.accounts !== summary.remainingAccounts ||
    after.admins !== summary.remainingAdmins
  )
    throw new Error('Jumlah akun akhir berbeda dari audit.');
  return summary;
}

module.exports = { auditDuplicateAccounts, removeDuplicateAccounts };

async function run() {
  const { values } = parseArgs({
    options: {
      apply: { type: 'boolean', default: false },
      accounts: { type: 'string' },
      posts: { type: 'string' },
      'remaining-accounts': { type: 'string' },
      'remaining-admins': { type: 'string' },
      fingerprint: { type: 'string' },
    },
  });
  let expected;
  if (values.apply) {
    expected = {
      accounts: values.accounts,
      posts: values.posts,
      remainingAccounts: values['remaining-accounts'],
      remainingAdmins: values['remaining-admins'],
    };
    for (const field of expectedFields) {
      if (!/^\d+$/.test(expected[field] ?? ''))
        throw new Error('Mode --apply memerlukan empat hitungan pratinjau.');
      expected[field] = Number(expected[field]);
    }
    if (!/^[0-9a-f]{64}$/.test(values.fingerprint ?? ''))
      throw new Error('Gunakan --fingerprint dari pratinjau.');
    expected.fingerprint = values.fingerprint;
  }

  const db = require('../configs/ormconfig');
  await db.initialize();
  try {
    const summary = await db.transaction((manager) =>
      values.apply
        ? removeDuplicateAccounts(manager.queryRunner, expected)
        : auditDuplicateAccounts(manager.queryRunner),
    );
    console.log(
      values.apply ? 'Pembersihan selesai.' : 'Pratinjau.',
      JSON.stringify(summary),
    );
  } finally {
    await db.destroy();
  }
}

if (require.main === module) {
  run().catch((error) => {
    console.error(
      'Pembersihan akun:',
      error.driverError ? error.code : error.message,
    );
    process.exitCode = 1;
  });
}
