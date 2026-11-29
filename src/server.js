require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const morgan = require('morgan');
const path = require('path');
const expressEjsLayouts = require('express-ejs-layouts');

const routes = require('./routes');
const database = require('./configs/ormconfig');
const session = require('express-session');
const flash = require('connect-flash');

const app = express();
app.locals.defaultProductImage = '/assets/images/story-banner-generated.png';
const PORT = process.env.PORT || 3000;
const sessionSecret = process.env.SESSION_SECRET?.trim() || '';
if (Buffer.byteLength(sessionSecret, 'utf8') < 32) {
  throw new Error('Isi SESSION_SECRET dengan rahasia acak minimal 32 byte.');
}

app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: true,
  }),
);

app.use(flash());

app.use((req, res, next) => {
  const currentPage = req.originalUrl.split('/')[2]; //
  res.locals.messages = req.flash();
  res.locals.session = req.session;
  res.locals.currentPage = currentPage;
  next();
});

app.use(
  morgan('dev', {
    skip: (req, res) => req.url.startsWith('/assets/'),
  }),
);
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, '..', 'public')));
const uploadsRoot = path.join(__dirname, '..', 'uploads');
for (const folder of ['photos', 'blog', 'blogs']) {
  app.use('/uploads/' + folder, express.static(path.join(uploadsRoot, folder)));
}
// Older media links point to individual files at the root of uploads.
app.get('/uploads/:filename', (req, res, next) => {
  const { filename } = req.params;
  if (!/^[^/\\]+\.(?:jpe?g|png|webp|gif)$/i.test(filename)) return next();
  res.sendFile(filename, { root: uploadsRoot });
});

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(expressEjsLayouts);

app.set('layout', path.join(__dirname, 'views', 'layouts', 'main.ejs'));

database
  .initialize()
  .then(() => {
    console.log('[database]: Connected to the database');
  })
  .catch((error) => {
    console.error('[database]: Error connecting', error);
  });

routes(app);

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
