exports.checkAuthorization = (req, res, next) => {
  if (req.session.user?.role !== 'admin') {
    if (req.baseUrl === '/api') return res.sendStatus(403);
    return res.status(403).render('pages/errors/unauthorized', {
      title: 'Unauthorized',
    });
  }
  return next();
};

exports.checkMemberAccess = (req, res, next) => {
  const actor = req.session.user;
  if (
    actor?.role === 'admin' ||
    (actor && String(actor.id) === req.params.id)
  ) {
    return next();
  }
  return res.sendStatus(403);
};
