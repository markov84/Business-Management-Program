import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';

dotenv.config();

// Use MongoDB Atlas connection
const DEFAULT_URI = 'mongodb+srv://Markov84:Markov84@cluster0.kbpabsk.mongodb.net/programa?retryWrites=true&w=majority&appName=Cluster0';
const MONGO_URI = process.env.MONGODB_URI || DEFAULT_URI;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'Admin';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@lightingstore.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Markov8406162224+';
const ADMIN_GUEST_USERNAME = process.env.ADMIN_GUEST_USERNAME || 'Admin guest';
const ADMIN_GUEST_EMAIL = process.env.ADMIN_GUEST_EMAIL || 'adminguest@lightingstore.com';
const ADMIN_GUEST_PASSWORD = process.env.ADMIN_GUEST_PASSWORD || 'guestAdmin123';
const OBSERVER_USERNAME = process.env.OBSERVER_USERNAME || 'guest';
const OBSERVER_EMAIL = process.env.OBSERVER_EMAIL || 'observer@lightingstore.com';
const OBSERVER_PASSWORD = process.env.OBSERVER_PASSWORD || 'guest123';

// Define User schema
const UserSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['admin', 'manager', 'employee', 'guest'], required: true },
  firstName: String,
  lastName: String,
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

const User = mongoose.model('User', UserSchema);

async function ensureSeedAccount({ label, username, email, password, role, firstName, lastName }) {
  const hashedPassword = await bcrypt.hash(password, 12);
  const doc = await User.findOneAndUpdate(
    { username },
    {
      username,
      email,
      password: hashedPassword,
      role,
      firstName,
      lastName,
      isActive: true
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  console.log(`✅ ${label} профил готов (${doc.username})`);
  return doc;
}

async function createUsers() {
  try {
    if (!MONGO_URI) {
      console.error('❌ Missing MongoDB connection string');
      process.exit(1);
    }

    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(MONGO_URI);
    console.log('✅ Successfully connected to MongoDB');

    const seedUsernames = Array.from(new Set([
      ADMIN_USERNAME,
      ADMIN_GUEST_USERNAME,
      OBSERVER_USERNAME
    ]));

    // Delete accounts outside the managed seed list
    console.log('🗑️ Removing all users извън seed списъка...');
    const deleteResult = await User.deleteMany({ username: { $nin: seedUsernames } });
    console.log(`✅ Изтрити са ${deleteResult.deletedCount} други профила`);

    await ensureSeedAccount({
      label: 'Главен админ',
      username: ADMIN_USERNAME,
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      role: 'admin',
      firstName: 'Админ',
      lastName: 'Потребител'
    });

    await ensureSeedAccount({
      label: 'Admin guest',
      username: ADMIN_GUEST_USERNAME,
      email: ADMIN_GUEST_EMAIL,
      password: ADMIN_GUEST_PASSWORD,
      role: 'admin',
      firstName: 'Admin',
      lastName: 'Guest'
    });

    await ensureSeedAccount({
      label: 'Наблюдател',
      username: OBSERVER_USERNAME,
      email: OBSERVER_EMAIL,
      password: OBSERVER_PASSWORD,
      role: 'guest',
      firstName: 'Guest',
      lastName: 'Observer'
    });
    
    // List all users
    const users = await User.find({}, 'username email role firstName lastName');
    console.log('\n📋 Всички потребители в базата:');
    users.forEach(user => {
      console.log(`  👤 ${user.username} (${user.email}) - ${user.role} - ${user.firstName} ${user.lastName}`);
    });
    
    console.log('\n🎉 Готово! Активните тестови профили са:');
    console.log(`  👑 ${ADMIN_USERNAME} / ${ADMIN_PASSWORD}`);
    console.log(`  🛡️ ${ADMIN_GUEST_USERNAME} / ${ADMIN_GUEST_PASSWORD}`);
    console.log(`  👁️  ${OBSERVER_USERNAME} / ${OBSERVER_PASSWORD}`);
    
  } catch (error) {
    console.error('❌ Error creating users:', error);
  } finally {
    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
  }
}

createUsers();