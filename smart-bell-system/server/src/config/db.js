import mongoose from 'mongoose';
import { env } from './env.js';

export let dbMode = 'memory';

export async function connectDb() {
  if (!env.mongoUri) {
    if (env.isProd) {
      dbMode = 'unavailable';
      console.error('[db] MONGODB_URI is required in production for persistent sessions');
      return dbMode;
    }
    dbMode = 'memory';
    return dbMode;
  }
  try {
    await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 3000 });
    dbMode = 'mongo';
    return dbMode;
  } catch (err) {
    if (env.isProd) {
      dbMode = 'unavailable';
      console.error('[db] MongoDB connection failed in production:', String(err?.message || err).slice(0, 200));
      return dbMode;
    }
    console.error('[db] MongoDB unavailable, falling back to memory:', String(err?.message || err).slice(0, 200));
    dbMode = 'memory';
    return dbMode;
  }
}
