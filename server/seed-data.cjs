const mongoose = require('mongoose');
require('dotenv').config();

// Import models
const User = require('./models/User');
const Store = require('./models/Store');
const Product = require('./models/Product');
const Inventory = require('./models/Inventory');

const seedData = async () => {
  try {
    console.log('🔄 Свързване с MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/lighting-store-db');
    console.log('✅ Успешно свързване с MongoDB');

    // Clear existing data
    console.log('🗑️ Изчистване на съществуващи данни...');
    const resetUsers = process.env.SEED_DEMO_USERS === 'true';
    if (resetUsers) {
      await User.deleteMany({});
    } else {
      console.log('ℹ️ Пропускаме изчистването на потребители – използват се съществуващите акаунти.');
    }
    await Store.deleteMany({});
    await Product.deleteMany({});
    await Inventory.deleteMany({});

    // Create stores
    console.log('🏪 Създаване на магазини...');
    const centralStore = await Store.create({
      name: 'Централен Магазин',
      address: 'бул. Витоша 123, София',
      phone: '+359 2 123 4567',
      isActive: true
    });

    const branchStore = await Store.create({
      name: 'Клон Пловдив',
      address: 'бул. Марица 45, Пловдив', 
      phone: '+359 32 987 6543',
      isActive: true
    });

    console.log('✅ Магазини създадени:', centralStore.name, branchStore.name);

    // Create admin user
    if (resetUsers) {
      console.log('👤 Създаване на демо потребители (SEED_DEMO_USERS=true)...');
      const admin = await User.create({
        username: 'admin',
        firstName: 'Админ',
        lastName: 'Администратор',
        email: 'admin@lightingstore.com',
        password: '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', // admin123
        role: 'admin',
        store: centralStore._id,
        isActive: true
      });

      const manager = await User.create({
        username: 'manager',
        firstName: 'Мениджър',
        lastName: 'Управител',
        email: 'manager@lightingstore.com',
        password: '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', // manager123
        role: 'manager',
        store: branchStore._id,
        isActive: true
      });

      const employee = await User.create({
        username: 'employee',
        firstName: 'Служител',
        lastName: 'Продавач',
        email: 'employee@lightingstore.com',
        password: '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', // employee123
        role: 'employee',
        store: centralStore._id,
        isActive: true
      });

      console.log('✅ Демонстрационни потребители създадени:', admin.email, manager.email, employee.email);
    } else {
      console.log('ℹ️ Пропускаме създаването на демо потребители – използват се реалните данни от базата.');
    }

    // Create products
    console.log('💡 Създаване на продукти...');
    const products = await Product.create([
      {
        name: 'LED Лампа 10W E27',
        category: 'LED Лампи',
        supplier: 'LED Solutions',
        brand: 'EcoLight',
        costPrice: 8.50,
        sellPrice: 15.90,
        description: 'Енергоспестяваща LED лампа 10W със стандартна E27 фасунга',
        specifications: {
          power: '10W',
          voltage: '220V',
          base: 'E27',
          luminousFlux: '900lm',
          colorTemperature: '4000K',
          lifespan: '25000h'
        },
        isActive: true
      },
      {
        name: 'LED Панел 60x60 40W',
        category: 'LED Панели',
        supplier: 'Panel Pro',
        brand: 'LightMax',
        costPrice: 45.00,
        sellPrice: 89.90,
        description: '40W LED панел за окачен таван 60x60cm',
        specifications: {
          power: '40W',
          voltage: '220V',
          dimensions: '600x600x12mm',
          luminousFlux: '3600lm',
          colorTemperature: '4000K',
          lifespan: '50000h'
        },
        isActive: true
      },
      {
        name: 'LED Лента 5050 RGB 5м',
        category: 'LED Ленти',
        supplier: 'Strip Light Co',
        brand: 'ColorFlex',
        costPrice: 25.00,
        sellPrice: 49.90,
        description: '5 метра RGB LED лента с дистанционно управление',
        specifications: {
          power: '72W/5m',
          voltage: '12V',
          length: '5m',
          leds: '300 LEDs',
          colors: 'RGB + W',
          waterproof: 'IP65'
        },
        isActive: true
      },
      {
        name: 'LED Прожектор 50W',
        category: 'LED Прожектори',
        supplier: 'Outdoor Lights',
        brand: 'FloodMax',
        costPrice: 32.00,
        sellPrice: 69.90,
        description: '50W LED прожектор за външно осветление IP65',
        specifications: {
          power: '50W',
          voltage: '220V',
          luminousFlux: '4500lm',
          colorTemperature: '6500K',
          beamAngle: '120°',
          waterproof: 'IP65'
        },
        isActive: true
      },
      {
        name: 'LED Спот GU10 7W',
        category: 'LED Спотове',
        supplier: 'Spot Solutions',
        brand: 'SpotLight',
        costPrice: 6.50,
        sellPrice: 12.90,
        description: '7W LED спот лампа с GU10 фасунга',
        specifications: {
          power: '7W',
          voltage: '220V',
          base: 'GU10',
          luminousFlux: '630lm',
          colorTemperature: '3000K',
          beamAngle: '38°'
        },
        isActive: true
      }
    ]);

    console.log('✅ Продукти създадени:', products.length);

    // Create inventory for central store
    console.log('📦 Създаване на инвентар...');
    const centralInventory = await Inventory.create([
      {
        store: centralStore._id,
        product: products[0]._id,
        quantity: 50,
        minQuantity: 10,
        maxQuantity: 100,
        location: 'Рафт A1'
      },
      {
        store: centralStore._id,
        product: products[1]._id,
        quantity: 25,
        minQuantity: 5,
        maxQuantity: 50,
        location: 'Рафт B2'
      },
      {
        store: centralStore._id,
        product: products[2]._id,
        quantity: 30,
        minQuantity: 8,
        maxQuantity: 60,
        location: 'Рафт C3'
      },
      {
        store: centralStore._id,
        product: products[3]._id,
        quantity: 15,
        minQuantity: 3,
        maxQuantity: 30,
        location: 'Склад S1'
      },
      {
        store: centralStore._id,
        product: products[4]._id,
        quantity: 40,
        minQuantity: 12,
        maxQuantity: 80,
        location: 'Рафт A2'
      }
    ]);

    // Create inventory for branch store
    const branchInventory = await Inventory.create([
      {
        store: branchStore._id,
        product: products[0]._id,
        quantity: 20,
        minQuantity: 5,
        maxQuantity: 40,
        location: 'Рафт 1A'
      },
      {
        store: branchStore._id,
        product: products[1]._id,
        quantity: 10,
        minQuantity: 2,
        maxQuantity: 20,
        location: 'Рафт 1B'
      },
      {
        store: branchStore._id,
        product: products[2]._id,
        quantity: 15,
        minQuantity: 3,
        maxQuantity: 30,
        location: 'Рафт 2A'
      },
      {
        store: branchStore._id,
        product: products[4]._id,
        quantity: 25,
        minQuantity: 8,
        maxQuantity: 50,
        location: 'Рафт 2B'
      }
    ]);

    console.log('✅ Инвентар създаден за централен магазин:', centralInventory.length);
    console.log('✅ Инвентар създаден за клон:', branchInventory.length);

    console.log('\n🎉 Всички данни успешно създадени!');
    console.log('\n📊 Обобщение:');
    console.log(`  🏪 Магазини: 2`);
    console.log(`  👥 Потребители: 3`);
    console.log(`  💡 Продукти: ${products.length}`);
    console.log(`  📦 Инвентар записи: ${centralInventory.length + branchInventory.length}`);
    
    console.log('\n🔑 Потребители за вход:');
    console.log('  👑 Админ: admin@lightingstore.com / admin123');
    console.log('  🏪 Мениджър: manager@lightingstore.com / manager123');
    console.log('  👤 Служител: employee@lightingstore.com / employee123');

    process.exit(0);

  } catch (error) {
    console.error('❌ Грешка при създаване на данни:', error);
    process.exit(1);
  }
};

// Run seed data
if (require.main === module) {
  seedData();
}

module.exports = seedData;