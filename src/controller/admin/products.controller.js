const { Like } = require('typeorm');
const { unlink } = require('node:fs/promises');
const AppDataSource = require('../../configs/ormconfig');
const Banner = require('../../models/Banner');
const { getProductBannerPaths } = require('../../utils/uploadImages');
const Category = require('../../models/Category');
const Product = require('../../models/Product');
const ProductService = require('../../models/ProductServices');
const Itinerary = require('../../models/Itinerary');
const ProductLocation = require('../../models/ProductLocation');
require('dotenv').config();

exports.getAll = async (req, res) => {
  try {
    const start = req.query.start || 0;
    const length = req.query.length || 10;
    const searchValue = req.query.search?.value || '';

    const productRepository = AppDataSource.getRepository(Product);

    const totalRecords = await productRepository.count({
      where: { userId: req.session.user.id },
    });

    const products = await productRepository.find({
      where: {
        userId: req.session.user.id,
        name: searchValue ? Like(`%${searchValue}%`) : undefined,
      },
      order: {
        updatedAt: 'DESC',
      },
      relations: ['banners', 'category', 'location'],
      skip: start,
      take: length,
    });

    if (req.xhr) {
      return res.json({
        draw: req.query.draw,
        recordsTotal: totalRecords,
        recordsFiltered: totalRecords,
        data: products.map((product) => ({
          id: product.id,
          name: product.name,
          description: product.description,
          price: product.price,
          category: product?.category?.name || '-',
        })),
      });
    } else {
      return res.render('pages/panel/products/index', {
        layout: 'layouts/dashboard',
        title: 'Products',
        products,
        page: start,
        limit: length,
        total: totalRecords,
      });
    }
  } catch (error) {
    console.error('Error fetching products:', error);
    return res.render('pages/errors/index');
  }
};

exports.create = async (req, res) => {
  try {
    const categoryRepository = AppDataSource.getRepository(Category);
    const productServiceRepository =
      AppDataSource.getRepository(ProductService);
    const locationsRepository = AppDataSource.getRepository(ProductLocation);
    const categories = await categoryRepository.find();
    const productServices = await productServiceRepository.find({
      where: { product: { userId: req.session.user.id } },
    });
    const locations = await locationsRepository.find();

    return res.render('pages/panel/products/create', {
      layout: 'layouts/dashboard',
      title: 'Products',
      product: null,
      type: 'create',
      categories,
      productServices,
      locations,
    });
  } catch (error) {
    console.log({ error });
    return res.render('pages/errors/index');
  }
};

function productId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

function ownedProduct(req) {
  return { id: productId(req.params.id), userId: req.session.user.id };
}

exports.checkProductOwner = async (req, res, next) => {
  try {
    const where = ownedProduct(req);
    if (
      !where.id ||
      !(await AppDataSource.getRepository(Product).existsBy(where))
    ) {
      return res.sendStatus(404);
    }
    return next();
  } catch (error) {
    return next(error);
  }
};

exports.edit = async (req, res) => {
  try {
    const where = ownedProduct(req);
    if (!where.id) return res.sendStatus(404);
    const product = await AppDataSource.getRepository(Product).findOne({
      where,
      relations: [
        'banners',
        'category',
        'productServices',
        'itineraries',
        'location',
      ],
    });
    if (!product) return res.sendStatus(404);
    const categories = await AppDataSource.getRepository(Category).find();
    const locations = await AppDataSource.getRepository(ProductLocation).find();

    return res.render('pages/panel/products/create', {
      layout: 'layouts/dashboard',
      title: 'Products',
      product: {
        ...product,
        banners: await getProductBannerPaths(product.banners),
      },
      type: 'edit',
      categories,
      productServices: product.productServices,
      locations,
    });
  } catch (error) {
    return res.status(500).send('Error fetching products');
  }
};

function formProduct(body, editing) {
  const fields = {};
  for (const key of [
    'name',
    'price',
    'description',
    'serviceTime',
    'capacity',
    'importantInformation',
  ]) {
    if (typeof body[key] === 'string' || typeof body[key] === 'number')
      fields[key] = body[key];
  }
  for (const key of ['category', 'location']) {
    if (editing && body[key] === undefined) continue;
    const id = productId(body[key]);
    if (!id) return null;
    fields[key] = { id };
  }
  return fields;
}

function serviceNames(value) {
  const names = Array.isArray(value) ? value : [value];
  return names.filter((name) => typeof name === 'string' && name.trim());
}

async function discardBanners(files = []) {
  for (const file of files) {
    try {
      await unlink(file.path);
    } catch (error) {
      if (error.code !== 'ENOENT')
        console.error('Gagal membersihkan banner', error.code);
    }
  }
}

async function saveProduct(req, res) {
  const editing = req.params.id !== undefined;
  const formPath = editing
    ? '/panel/products/edit/' + req.params.id
    : '/panel/products/create';
  const fields = formProduct(req.body || {}, editing);
  if (!fields) {
    await discardBanners(req.files);
    req.flash('errorMessage', 'Pilih kategori dan lokasi produk.');
    return res.redirect(formPath);
  }
  let saved;
  try {
    saved = await AppDataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Product);
      let product = { userId: req.session.user.id };
      if (editing) {
        const where = ownedProduct(req);
        if (!where.id) return false;
        product = await repository.findOne({
          where,
          select: { id: true },
          lock: { mode: 'pessimistic_write' },
        });
        if (!product) return false;
      }
      Object.assign(product, fields);
      const { id } = await repository.save(product);

      const services = manager.getRepository(ProductService);
      if (editing) await services.delete({ productId: id });
      await services.save([
        ...serviceNames(req.body.inclusions).map((name) => ({
          name,
          type: 'inclusive',
          productId: id,
        })),
        ...serviceNames(req.body.exclusions).map((name) => ({
          name,
          type: 'exclusive',
          productId: id,
        })),
      ]);

      if (req.files?.length) {
        const banners = manager.getRepository(Banner);
        if (editing) await banners.delete({ productId: id });
        await banners.save(
          req.files.map((file) => ({
            path: '/uploads/photos/' + file.filename,
            productId: id,
          })),
        );
      }

      if (Array.isArray(req.body.itineraries)) {
        const itineraries = manager.getRepository(Itinerary);
        if (editing) await itineraries.delete({ productId: id });
        await itineraries.save(
          req.body.itineraries.map(({ title, description, time }) => ({
            title,
            description,
            time,
            productId: id,
          })),
        );
      }
      return true;
    });
  } catch (error) {
    await discardBanners(req.files);
    console.error('Gagal menyimpan produk', error.code || error.name);
    req.flash('errorMessage', 'Terjadi kesalahan');
    return res.redirect(formPath);
  }
  if (!saved) {
    await discardBanners(req.files);
    return res.sendStatus(404);
  }
  req.flash(
    'successMessage',
    editing ? 'Data berhasil di edit' : 'Data berhasil disimpan',
  );
  return res.redirect('/panel/products');
}

exports.save = saveProduct;
exports.update = saveProduct;

exports.delete = async (req, res) => {
  try {
    const where = ownedProduct(req);
    if (!where.id) return res.sendStatus(404);
    const result = await AppDataSource.getRepository(Product).delete(where);
    if (!result.affected) return res.sendStatus(404);
    req.flash('successMessage', 'Data berhasil dihapus');
  } catch (error) {
    console.error('Gagal menghapus produk', error.code || error.name);
    req.flash('errorMessage', 'Terjadi kesalahan');
  }
  return res.redirect('/panel/products');
};
