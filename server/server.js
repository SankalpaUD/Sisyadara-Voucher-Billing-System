const express = require('express');
const path = require('path');
const fs = require('fs');
const cfg = require('./config/shopConfig');
require('./db/database'); // init schema + seed

const app = express();
app.use(express.json({ limit: '1mb' }));

app.use('/api/bills', require('./routes/bills'));
app.use('/api/drafts', require('./routes/drafts'));
app.use('/api/vouchers', require('./routes/vouchers'));
app.use('/api/items', require('./routes/items'));
app.use('/api/system', require('./routes/system'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
} else {
  app.get('/', (req, res) => res.send('Client not built. Run "npm run build" (or use "npm run dev").'));
}

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.status !== 400 && !err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error.' });
});

const port = process.env.PORT || cfg.port;
app.listen(port, '127.0.0.1', () => console.log(`Thushara POS running at http://localhost:${port}`));
