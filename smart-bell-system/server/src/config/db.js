import mongoose from 'mongoose';
import { env } from './env.js';

export let dbMode = 'memory';

export async function connectDb() {
  if (!env.mongoUri) {
    dbMode = 'memory';
    return dbMode;
  }
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 3000 });
  dbMode = 'mongo';
  return dbMode;
}
