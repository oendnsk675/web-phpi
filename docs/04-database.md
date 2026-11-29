# Database Dan Migration

Project menggunakan PostgreSQL dan TypeORM `DataSource`.

## Konfigurasi

Konfigurasi database berada di `src/configs/ormconfig.js`.

File ini mengatur:

- Tipe database PostgreSQL.
- Host, port, username, password, dan database dari environment variable.
- Entity dari `src/models/`.
- Migration dari `src/migrations/`.
- `synchronize: false`.

Jangan mengubah `synchronize` menjadi `true`, terutama untuk environment yang menyimpan data production.

## Entity Utama

Entity TypeORM berada di `src/models/`.

- `User`
- `Language`
- `UserAvailableAreas`
- `SpecialInterest`
- `Review`
- `ProductServices`
- `Itinerary`
- `Product`
- `Category`
- `ProductLocation`
- `Banner`
- `Post`
- `Tag`
- `Comment`

## Migration Yang Terdaftar

Migration berada di `src/migrations/` dan diregistrasikan di `src/configs/ormconfig.js`.

- `AddNoKTPandNIPatUserTable1753880113435`
- `AddColumnsProvinceCodeAndKabKotaCodeAtUserTable1753881394840`

## Membuat Migration Baru

Package scripts migration saat ini memanggil `npm run typeorm`, tetapi script `typeorm` belum tersedia di `package.json`. Jika script migration gagal, gunakan TypeORM CLI langsung.

Membuat file migration kosong:

```bash
npx typeorm migration:create src/migrations/NamaMigration
```

Generate migration dari perubahan entity:

```bash
npx typeorm migration:generate ./src/migrations/NamaMigration -d ./src/configs/ormconfig.js
```

Menjalankan migration:

```bash
npx typeorm migration:run -d ./src/configs/ormconfig.js
```

Rollback migration terakhir:

```bash
npx typeorm migration:revert -d ./src/configs/ormconfig.js
```

Migrasi `HashUserPasswords1795900200000` mengubah kata sandi lama menjadi hash satu arah. Jalankan migrasi dan aplikasi versi baru dalam jendela pemeliharaan yang sama. Mengembalikan versi lama memerlukan cadangan database sebelum migrasi.

Migrasi `UniqueMemberEmail1795900300000` memberlakukan keunikan email di PostgreSQL setelah kapitalisasi dan spasi di tepi diabaikan. Pemeriksaan akun lama dan pembersihan data dilakukan terpisah sebelum indeks unik dibuat.

Migrasi `UniqueMemberPhone1795900500000` memberlakukan satu nomor HP/WhatsApp per akun. Penulisan `08…`, `628…` dan `+62 8…` untuk nomor Indonesia yang sama dihitung sebagai satu nomor. Nomor lama yang tidak valid dapat dikoreksi saat mengedit profil.

Sebelum memasang kedua indeks pada data lama, cadangkan database lalu jalankan `node src/maintenance/duplicateAccounts.js` untuk melihat jumlah akun dan artikel terdampak. Pembersihan menghapus seluruh pemilik email atau nomor yang sama beserta artikel mereka. Setelah jumlahnya disetujui, masukkan hasil pratinjau untuk `N` dan `HASH` pada perintah berikut. Pembersihan dibatalkan bila daftar akun atau artikel berubah atau ada produk, komentar, atau ulasan yang terkait.

```bash
node src/maintenance/duplicateAccounts.js --apply --accounts=N --posts=N --remaining-accounts=N --remaining-admins=N --fingerprint=HASH
```

Migrasi `SuspendedMemberSessions1795900400000` menambahkan status ditangguhkan. Akun baru berstatus menunggu verifikasi dan bisa masuk untuk melengkapi profil. Tindakan Tangguhkan mencabut sesi yang sudah berjalan. Anggota harus masuk kembali setelah admin mengaktifkan akunnya. Data lama hanya mencatat aktif atau nonaktif, sehingga status lama dipertahankan sampai ada keputusan admin.

## Seeder

Seeder berada di `src/seed/`.

Untuk membuat admin awal pada database baru, isi `SEED_ADMIN_PASSWORD` melalui environment lokal sebelum menjalankan seeder. Jika akun awal sudah ada, seeder mempertahankan kata sandinya.

Jalankan seed data awal dengan:

```bash
pnpm seed
```

Perintah ini menjalankan seeder berikut secara berurutan:

- `src/seed/user.seeder.js`
- `src/seed/language.seeder.js`
- `src/seed/category.seeder.js`
- `src/seed/location.seeder.js`

## Checklist Perubahan Schema

- Update entity di `src/models/`.
- Buat migration di `src/migrations/`.
- Register migration di `src/configs/ormconfig.js`.
- Jalankan migration ke database lokal.
- Jalankan flow aplikasi yang terdampak.
