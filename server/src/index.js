import mongoose from 'mongoose';
import { config } from './config.js';
import { createApp } from './app.js';
import { User } from './models/index.js';
import { bootstrapPlan } from './lib/bootstrapAdmin.js';
import { hashPassword } from './lib/passwords.js';

mongoose.set('strictQuery', true);
await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
console.log('Connected to MongoDB.');

// Make sure the unique/lookup indexes exist before taking requests.
await mongoose.syncIndexes();

// First administrator from environment settings (see lib/bootstrapAdmin.js). Never stops the server.
try {
  const plan = bootstrapPlan(process.env);
  if (plan.error) console.error(`Admin setup skipped: ${plan.error}`);
  else if (!plan.skip) {
    if (await User.exists({ role: 'admin' })) {
      console.log('An administrator already exists. You can delete ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD from the settings.');
    } else if (await User.exists({ email: plan.email })) {
      console.error('Admin setup skipped: that email already belongs to another account.');
    } else {
      await User.create({ name: plan.name, email: plan.email, role: 'admin', passwordHash: await hashPassword(plan.password), mustChangePassword: true });
      console.log(`Administrator account created for ${plan.email}. Sign in, choose a new password, then delete ADMIN_PASSWORD from the settings.`);
    }
  }
} catch (err) {
  console.error('Admin setup failed:', err.message);
}

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`School portal API listening on port ${config.port} (${config.env}).`);
});

const shutdown = async () => {
  server.close();
  await mongoose.disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
