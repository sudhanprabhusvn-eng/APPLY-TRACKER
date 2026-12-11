import 'dotenv/config';
import app from './app.js';

const PORT = Number(process.env.PORT) || 5000;

const server = app.listen(PORT, () => {
  console.log(`ApplyTrack API server listening on port ${PORT}`);
});

server.on('error', (error) => {
  console.error('Failed to start ApplyTrack API server:', error.message);
  process.exit(1);
});
