const { constants } = require('node:fs');
const { access, stat } = require('node:fs/promises');
const path = require('node:path');

const uploadsRoot = path.resolve(__dirname, '../../uploads');

async function isReadableImage(url) {
  const file = path.join(uploadsRoot, url.slice('/uploads/'.length));
  try {
    if (!(await stat(file)).isFile()) return false;
    await access(file, constants.R_OK);
    return true;
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(error.code))
      return false;
    throw error;
  }
}

async function resolveUploadImage(url) {
  if (!/^\/uploads\/(?:photos\/)?[^/\\?#]+\.(?:jpe?g|png|webp)$/i.test(url))
    return null;
  if (await isReadableImage(url)) return url;
  if (path.posix.dirname(url) === '/uploads') {
    // Older product records omitted the photos directory used by Multer.
    const uploadUrl = '/uploads/photos/' + path.posix.basename(url);
    if (await isReadableImage(uploadUrl)) return uploadUrl;
  }
  return null;
}

exports.getProductBannerPaths = async (banners) => {
  const paths = [...new Set(banners.map((banner) => banner.path))];
  const available = await Promise.all(paths.map(resolveUploadImage));
  return [...new Set(available.filter(Boolean))];
};

exports.getGuidePhotoPath = async (photo) => {
  if (!photo) return null;
  if (/^https?:\/\//i.test(photo)) return photo;
  if (photo.startsWith('/')) return resolveUploadImage(photo);
  if (/[/\\]/.test(photo)) return null;
  return (
    (await resolveUploadImage('/uploads/photos/' + photo)) ||
    resolveUploadImage('/uploads/' + photo)
  );
};
