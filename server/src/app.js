const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const config = require('./config');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

app.use(helmet());
app.use(cors({ origin: config.corsOrigin }));
// Keep the raw bytes too: webhook signatures are computed over the exact request body.
app.use(express.json({ limit: '100kb', verify: (req, _res, buf) => { req.rawBody = buf; } }));

app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
