const directories = require('../data/direktori-dpd.json');

exports.getAll = (req, res) => {
  return res.render('pages/directory', {
    title: 'Directory - PHPI',
    directories,
  });
};
