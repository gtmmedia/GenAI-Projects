import 'dotenv/config';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
try {
  await connectDB();
  const port = Number(process.env.PORT || 4000);
  createApp().listen(port, '127.0.0.1', () => console.info(`API at http://127.0.0.1:${port}`));
} catch (error) { console.error('Startup failed:', error.name); process.exitCode = 1; }
