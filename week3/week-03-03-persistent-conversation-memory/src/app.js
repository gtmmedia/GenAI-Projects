import express from 'express';
import { createTutorRouter } from './routes/tutor.js';
import { HttpError } from './utils/errors.js';

export function createApp(memory, invoke) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api', createTutorRouter(memory, invoke));
  app.use((_req, res) => res.status(404).json({ error: 'Route not found.' }));
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large' || err instanceof URIError) {
      return res.status(400).json({ error: 'Invalid or oversized request.' });
    }
    return res.status(500).json({ error: 'Unexpected server error.' });
  });
  return app;
}
