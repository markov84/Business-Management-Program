import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_URI = 'mongodb+srv://Markov84:Markov84@cluster0.kbpabsk.mongodb.net/programa?retryWrites=true&w=majority&appName=Cluster0';
const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI || DEFAULT_URI;
const DATA_DIR = process.env.SEED_DATA_DIR || path.join(__dirname, 'data');
const STORES_FILE = process.env.STORES_FILE || path.join(DATA_DIR, 'stores.json');
const PRODUCTS_FILE = process.env.PRODUCTS_FILE || path.join(DATA_DIR, 'products.json');
const INVENTORY_FILE = process.env.INVENTORY_FILE || path.join(DATA_DIR, 'inventory.json');
const RESET_DATA = process.env.RESET_EXISTING_DATA === 'true';

if (!MONGO_URI) {
  console.error('❌ Missing MongoDB connection string. Set MONGO_URI or MONGODB_URI.');
  process.exit(1);
}

const ProductSchema = new mongoose.Schema({
  name: { type: String, required: true },
  sku: { type: String, unique: true },
  description: String,
  sellPrice: { type: Number, required: true },
  costPrice: { type: Number, default: 0 },
  category: String,
  supplier: String,
  brand: String,
  model: String,
  barcode: String,
  imageUrl: String,
  specifications: {
    wattage: String,
    voltage: String,
    color: String,
    material: String,
    dimensions: String
  },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

const Product = mongoose.models.Product || mongoose.model('Product', ProductSchema);

const StoreSchema = new mongoose.Schema({
  name: { type: String, required: true },
  address: String,
  city: String,
  phone: String,
  email: String,
  manager: String,
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

const Store = mongoose.models.Store || mongoose.model('Store', StoreSchema);

const InventorySchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  store: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true },
  quantity: { type: Number, default: 0 },
  minStock: { type: Number, default: 5 },
  lastUpdated: { type: Date, default: Date.now }
}, { timestamps: true });

const Inventory = mongoose.models.Inventory || mongoose.model('Inventory', InventorySchema);

const resolveFilePath = (targetPath) => {
  if (!targetPath) return null;
  return path.isAbsolute(targetPath) ? targetPath : path.join(__dirname, targetPath);
};

async function dropCollectionIfExists(name) {
  try {
    await mongoose.connection.db.dropCollection(name);
    console.log(`✅ Dropped ${name} collection`);
  } catch (error) {
    if (error.codeName === 'NamespaceNotFound') {
      console.log(`ℹ️ ${name} collection did not exist`);
      return;
    }
    throw error;
  }
}

async function loadSeedData(label, filePath) {
  const resolvedPath = resolveFilePath(filePath);
  if (!resolvedPath) {
    console.log(`ℹ️ No ${label} data file specified.`);
    return [];
  }

  try {
    const raw = await fs.readFile(resolvedPath, 'utf-8');
    const data = JSON.parse(raw);

    if (!Array.isArray(data)) {
      console.warn(`⚠️ ${label} data in ${resolvedPath} is not an array. Skipping.`);
      return [];
    }

    console.log(`📄 Loaded ${data.length} ${label} record(s) from ${resolvedPath}`);
    return data;
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.warn(`⚠️ ${label} data file not found at ${resolvedPath}.`);
      return [];
    }

    console.error(`❌ Failed to load ${label} data from ${resolvedPath}:`, error.message);
    throw error;
  }
}

async function insertDocuments(label, Model, docs) {
  if (!docs.length) {
    console.log(`ℹ️ No ${label} data to insert.`);
    return [];
  }

  if (!RESET_DATA) {
    console.warn(`⚠️ RESET_EXISTING_DATA is false. ${label} insert may fail if duplicates exist.`);
  }

  console.log(`📝 Preparing to insert ${docs.length} ${label} document(s)...`);

  try {
    const inserted = await Model.insertMany(docs, { ordered: false });
    console.log(`✅ Inserted ${inserted.length} ${label} document(s).`);
    return inserted;
  } catch (error) {
    if (error.code === 11000) {
      console.error(`❌ Duplicate key error while inserting ${label}. Consider enabling RESET_EXISTING_DATA.`);
    }
    throw error;
  }
}

async function createDataFromFiles() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await mongoose.connect(MONGO_URI);
    console.log('✅ Successfully connected to MongoDB');

    if (RESET_DATA) {
      console.log('🗑️ RESET_EXISTING_DATA=true → clearing collections.');
      await dropCollectionIfExists('products');
      await dropCollectionIfExists('stores');
      await dropCollectionIfExists('inventories');
    } else {
      console.log('ℹ️ Existing data will be preserved. Set RESET_EXISTING_DATA=true to wipe collections.');
    }

    const [storesData, productsData, inventoryData] = await Promise.all([
      loadSeedData('store', STORES_FILE),
      loadSeedData('product', PRODUCTS_FILE),
      loadSeedData('inventory', INVENTORY_FILE)
    ]);

    if (!storesData.length && !productsData.length && !inventoryData.length) {
      console.log('ℹ️ No seed data files were provided. Nothing to insert.');
      return;
    }

    const stores = await insertDocuments('store', Store, storesData);
    const products = await insertDocuments('product', Product, productsData);

    if (!inventoryData.length) {
      console.log('ℹ️ No inventory data to insert.');
    } else {
      const normalizedInventory = inventoryData
        .map((record) => ({
          ...record,
          product: record.product || record.productId,
          store: record.store || record.storeId
        }))
        .filter((record) => record.product && record.store);

      if (!normalizedInventory.length) {
        console.warn('⚠️ Inventory data missing product/store references. Skipping inventory insert.');
      } else {
        console.log(`📝 Preparing to insert ${normalizedInventory.length} inventory record(s)...`);
        try {
          await Inventory.insertMany(normalizedInventory, { ordered: false });
          console.log(`✅ Inserted ${normalizedInventory.length} inventory record(s).`);
        } catch (error) {
          if (error.code === 11000) {
            console.error('❌ Duplicate key error while inserting inventory. Consider enabling RESET_EXISTING_DATA.');
          }
          throw error;
        }
      }
    }

    console.log('\n📋 Импорт на данни:');
    console.log(`  🏪 Магазини добавени: ${stores.length}`);
    console.log(`  💡 Продукти добавени: ${products.length}`);
    console.log(`  📦 Инвентар записи добавени: ${inventoryData.length}`);

  } catch (error) {
    console.error('❌ Error while processing data:', error);
  } finally {
    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
  }
}

createDataFromFiles();