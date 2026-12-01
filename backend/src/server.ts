import os from 'node:os';
import { app } from './app.js';
import { config } from './config.js';

function getLanUrls(port: number): string[] {
  const urls: string[] = [];
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${port}`);
      }
    }
  }
  return urls;
}

app.listen(config.PORT, '0.0.0.0', () => {
  console.log(`SIDE B API listening on http://localhost:${config.PORT}`);
  const lanUrls = getLanUrls(config.PORT);
  if (lanUrls.length > 0) {
    console.log(`LAN URL(s) for mobile Settings: ${lanUrls.join(', ')}`);
  }
  if (!config.DATABASE_URL) {
    console.log('DATABASE_URL not set — running in stateless provider/health mode.');
  }
});
