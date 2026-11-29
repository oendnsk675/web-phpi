const AppDataSource = require('../configs/ormconfig');
const Product = require('../models/Product');
const { getProductBannerPaths } = require('../utils/uploadImages');
const { formatRupiah } = require('../utils/commons');
const Post = require('../models/Post');
require('dotenv').config();

exports.getAll = async (req, res) => {
  try {
    const productRepository = AppDataSource.getRepository(Product);
    const products = await productRepository.find({
      where: { showOnHomepage: true },
      order: {
        updatedAt: 'DESC',
      },
      relations: ['banners', 'category'],
      take: 4,
    });

    const posts = await AppDataSource.getRepository(Post).find({
      where: { published: true, showOnHomepage: true },
      order: { createdAt: 'DESC' },
      take: 4,
    });

    return res.render('pages/home', {
      title: 'Home - PHPI',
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
      posts: posts.map((post) => ({
        ...post,
        thumbnail: `${process.env.APP_URL}${post.thumbnail}`,
        title:
          post.title.length > 30 ? `${post.title.slice(0, 30)}...` : post.title,
        summary:
          post.summary?.length > 100
            ? `${post.summary.slice(0, 100)}...`
            : post.summary,
        createdAt: post.createdAt.toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        }),
      })),
    });
  } catch (error) {
    console.error('Error fetching products:', error);
    return res.render('pages/errors/index');
  }
};
