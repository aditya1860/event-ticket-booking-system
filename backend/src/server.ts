import dotenv from 'dotenv';
import { validateEnv } from './config/env';
import { createApp } from './app';

dotenv.config();
const env = validateEnv(process.env);
const app = createApp();

app.listen(env.PORT, () => {
  console.log(`Event Booking API listening on http://localhost:${env.PORT}`);
});
