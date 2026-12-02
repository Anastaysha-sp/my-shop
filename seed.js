const { sequelize, Brand, Category, Product } = require('./models');

async function seed() {
    await sequelize.sync({ force: true });
    console.log('Таблицы пересозданы');

    const brand = await Brand.create({ name: 'Test Brand', country: 'Россия' });
    const category = await Category.create({ name: 'Уход за кожей', slug: 'skincare' });

    await Product.bulkCreate([
        { name: 'Крем для лица', description: 'Увлажняющий крем', price: 1200.00, volume_ml: 50, skin_type: 'Сухая', stock: 10, brand_id: brand.brand_id, category_id: category.category_id },
        { name: 'Лосьон', description: 'Тонизирующий лосьон', price: 900.00, volume_ml: 100, skin_type: 'Нормальная', stock: 15, brand_id: brand.brand_id, category_id: category.category_id },
        { name: 'Сыворотка', description: 'Витаминная сыворотка', price: 1500.00, volume_ml: 30, skin_type: 'Все типы', stock: 5, brand_id: brand.brand_id, category_id: category.category_id },
        { name: 'Маска для лица', description: 'Очищающая маска', price: 700.00, volume_ml: 75, skin_type: 'Жирная', stock: 8, brand_id: brand.brand_id, category_id: category.category_id },
    ]);

    console.log('✅ Тестовые данные добавлены');
    process.exit();
}

seed().catch(err => { console.error(err); process.exit(1); });