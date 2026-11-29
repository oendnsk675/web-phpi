const { Like, ILike } = require('typeorm');
const AppDataSource = require('../configs/ormconfig');
const Product = require('../models/Product');
const {
  getProductBannerPaths,
  getGuidePhotoPath,
} = require('../utils/uploadImages');
const { formatRupiah, getWhatsAppNumber } = require('../utils/commons');
const User = require('../models/User');
const Review = require('../models/Review');
const ProductLocation = require('../models/ProductLocation');
require('dotenv').config();

exports.getAll = async (req, res) => {
  try {
    const start = parseInt(req.query.page) - 1 || 0;
    const length = req.query.length || 9;
    const skip = start * length;
    const page = start + 1;
    const searchValue = req.query.search?.value || '';

    const productRepository = AppDataSource.getRepository(Product);
    const productLocationRepository =
      AppDataSource.getRepository(ProductLocation);
    const userRepository = AppDataSource.getRepository(User);

    const totalRecords = await productRepository.count();

    // Destinasi Terbaik
    const bestDestinations = await productLocationRepository
      .createQueryBuilder('productLocation')
      .leftJoin('productLocation.products', 'products')
      .leftJoin('products.reviews', 'reviews')
      .addSelect('COUNT(reviews.id)', 'reviewCount')
      .groupBy('productLocation.id')
      .orderBy('"reviewCount"', 'DESC')
      .take(8)
      .getRawMany();

    // Pengalam Terbaik
    const bestExperiences = await productRepository
      .createQueryBuilder('products')
      .leftJoin('products.reviews', 'reviews')
      .leftJoin('products.banners', 'banners')
      .leftJoin('products.location', 'location')
      .addSelect('location.name', 'locationName') // Tambahkan location name
      .addSelect(
        'SUM(COUNT(reviews.id)) OVER (PARTITION BY products.id)',
        'reviewCount',
      )
      .groupBy('products.id, location.name') // Tambahkan location.name ke GROUP BY
      .orderBy('"reviewCount"', 'DESC')
      .take(9)
      .getRawMany();

    const productIds = bestExperiences.map((d) => d.products_id);
    const banners = await productRepository
      .createQueryBuilder('products')
      .leftJoinAndSelect('products.banners', 'banners')
      .where('products.id = ANY(:productIds)', { productIds })
      .getMany();

    const experienceBanners = new Map(
      await Promise.all(
        banners.map(async (product) => [
          product.id,
          await getProductBannerPaths(product.banners),
        ]),
      ),
    );

    const popularUsers = await userRepository
      .createQueryBuilder('users')
      .leftJoin('users.availableAreas', 'availableAreas')
      .leftJoin('users.products', 'products')
      .leftJoin('products.reviews', 'reviews')
      .addSelect('TRUNC(COALESCE(AVG(reviews.rating), 0), 1)', 'avgRating') // Buat rata-rata rating
      .addSelect('COUNT(DISTINCT reviews.id)', 'countReview') // COUNT untuk menghitung jumlah review
      .addSelect('ARRAY_AGG(DISTINCT availableAreas.name)', 'availableAreas') // Kumpulkan area unik
      .groupBy('users.id')
      .orderBy('"avgRating"', 'DESC')
      .take(10)
      .getRawMany();

    const products = await productRepository.find({
      where: {
        name: searchValue ? Like(`%${searchValue}%`) : undefined,
      },
      order: {
        updatedAt: 'DESC',
      },
      relations: ['banners', 'category'],
      skip,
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
          price: formatRupiah(product.price),
          category: product.category.name || '-',
        })),
      });
    } else {
      return res.render('pages/products', {
        title: 'List Products',
        products: await Promise.all(
          products.map(async (product) => ({
            id: product.id,
            name: product.name,
            description: product.description,
            price: formatRupiah(product.price),
            category: product.category.name || '-',
            banners: await getProductBannerPaths(product.banners),
          })),
        ),
        bestDestinations: bestDestinations.map((dest) => ({
          id: dest.productLocation_id,
          name: dest.productLocation_name,
          thumbnail: dest.productLocation_thumbnail,
        })),
        bestExperiences: bestExperiences.map((exp) => ({
          ...exp,
          price: formatRupiah(exp.products_price),
          banners: experienceBanners.get(exp.products_id) || [],
        })),
        popularUsers: await Promise.all(
          popularUsers.map(async (user) => ({
            ...user,
            users_photo: await getGuidePhotoPath(user.users_photo),
          })),
        ),
        page,
        limit: length,
        total: totalRecords,
        totalPage: Math.ceil(totalRecords / length),
        isFirstPage: page == 1,
      });
    }
  } catch (error) {
    console.error('Error fetching products:', error);
    return res.render('pages/errors/index');
  }
};

exports.getDetail = async (req, res) => {
  try {
    const id = req.params.id;
    const productRepository = AppDataSource.getRepository(Product);
    const product = await productRepository
      .findOne({
        where: { id },
        relations: [
          'banners',
          'category',
          'user',
          'user.languages',
          'productServices',
          'itineraries',
          'reviews',
          'reviews.user',
          'location',
        ],
      })
      .then(async (product) => {
        let ratingUser = await AppDataSource.getRepository(Product).find({
          where: { user: { id: product.user.id } },
          relations: ['reviews'],
        });
        let ratingUserCount = 0;
        ratingUser = ratingUser
          .map((product) => {
            if (product.reviews.length > 0) {
              return (
                product.reviews.reduce((total, review) => {
                  ratingUserCount++;
                  return total + review.rating;
                }, 0) / product.reviews.length
              );
            }
            return 0;
          })
          .filter((rating) => rating > 0);

        if (ratingUser.length > 0) {
          ratingUser =
            ratingUser.reduce((total, rating) => total + rating, 0) /
            ratingUser.length;
        } else {
          ratingUser = 0;
        }

        return {
          ...product,
          banners: await getProductBannerPaths(product.banners),
          user: {
            ...product.user,
            whatsAppNumber: getWhatsAppNumber(product.user.no_telp),
            createdAt: product.user.createdAt.getFullYear(),
          },
          reviews: product.reviews.map((review) => ({
            ...review,
            user: {
              ...review.user,
              photo: `${process.env.APP_URL}${review?.user?.photo}`,
            },
            createdAt: new Intl.DateTimeFormat('id-ID', {
              year: 'numeric',
              month: 'long',
              day: '2-digit',
            }).format(new Date(review.createdAt)),
          })),
          price: formatRupiah(product.price),
          ratingUser,
          ratingUserCount,
          rating:
            product.reviews.reduce(
              (total, review) => total + review.rating,
              0,
            ) / product.reviews.length,
        };
      });

    console.log({ ratingUser: product.ratingUserCount });

    return res.render('pages/detail-product', {
      title: 'Detail Product',
      product,
    });
  } catch (error) {
    console.error('Error fetching product:', error);
    return res.render('pages/errors/index');
  }
};

exports.productSearch = async (req, res) => {
  try {
    const productRepository = AppDataSource.getRepository(Product);
    const searchValue =
      typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const where = searchValue
      ? { location: { name: ILike(`%${searchValue}%`) } }
      : {};
    const count = await productRepository.count({ where });
    const requestedLength = Number(req.query.length);
    const length =
      Number.isSafeInteger(requestedLength) && requestedLength > 0
        ? requestedLength
        : 9;
    const totalPages = Math.ceil(count / length);
    const requestedPage = Number(req.query.page);
    const currentPage =
      Number.isSafeInteger(requestedPage) && requestedPage > 0
        ? Math.min(requestedPage, totalPages || 1)
        : 1;

    const products = await productRepository.find({
      relations: ['banners', 'category', 'location'],
      where,
      order: { updatedAt: 'DESC', id: 'DESC' },
      skip: (currentPage - 1) * length,
      take: length,
    });

    if (req.xhr) {
      return res.json({
        draw: req.query.draw,
        recordsTotal: searchValue ? await productRepository.count() : count,
        recordsFiltered: count,
        data: products.map((product) => ({
          id: product.id,
          name: product.name,
          description: product.description,
          price: formatRupiah(product.price),
          category: product.category.name || '-',
        })),
      });
    } else {
      return res.render('pages/searchProduct', {
        title: 'List Products',
        searchValue,
        products: await Promise.all(
          products.map(async (product) => ({
            id: product.id,
            name: product.name,
            description: product.description,
            price: formatRupiah(product.price),
            category: product.category.name || '-',
            location: product.location,
            serviceTime: product.serviceTime,
            banners: await getProductBannerPaths(product.banners),
          })),
        ),
        currentPage,
        totalPages,
        pageUrl: (page) => {
          const params = new URLSearchParams({ search: searchValue, page });
          if (length !== 9) params.set('length', length);
          return `/products/search?${params}`;
        },
      });
    }
  } catch (error) {
    console.error('Error fetching products:', error);
    return res.render('pages/errors/index');
  }
};
