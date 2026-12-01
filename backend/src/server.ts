import { app } from './app.js';
import { config } from './config.js';

app.listen(config.PORT, () => {
  console.log(`SIDE B API listening on port ${config.PORT}`);
});
