import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDb } from './db.js';
import apiRouter from './routes/api.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Main REST API routing
app.use('/api', apiRouter);

// Serve static assets in production
const distPath = path.resolve(__dirname, '../dist');
app.use(express.static(distPath));

// Fallback routing for SPA history mode in production
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(distPath, 'index.html'));
  } else {
    res.status(404).json({ error: 'API Endpoint Not Found' });
  }
});

// Seed & Start Express server
const startServer = async () => {
  try {
    await initDb();
    app.listen(PORT, () => {
      console.log(`===============================================`);
      console.log(` Enomai AIO Backend Running on http://localhost:${PORT}`);
      console.log(`===============================================`);
    });
  } catch (err) {
    console.error('Failed to initialize database and start server:', err.message);
    process.exit(1);
  }
};

startServer();
