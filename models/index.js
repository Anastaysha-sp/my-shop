const { Sequelize, DataTypes } = require('sequelize');
require('dotenv').config();

const sequelize = new Sequelize(
    process.env.DB_NAME,
    process.env.DB_USER,
    process.env.DB_PASSWORD,
    {
        host: process.env.DB_HOST,
        port: process.env.DB_PORT,
        dialect: 'postgres',
        logging: false,
    }
);

// --- Модели (по вашей ER-диаграмме) ---

const Customer = sequelize.define('Customer', {
    customer_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(100), allowNull: false },
    surname: { type: DataTypes.STRING(100), allowNull: false },
    patronymic: { type: DataTypes.STRING(100) },
    login: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: false },
    phone: { type: DataTypes.STRING(30) },
    is_admin: { type: DataTypes.BOOLEAN, defaultValue: false },
}, { tableName: 'customer', timestamps: false });

const Brand = sequelize.define('Brand', {
    brand_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(150), allowNull: false },
    country: { type: DataTypes.STRING(100) },
}, { tableName: 'brand', timestamps: false });

const Category = sequelize.define('Category', {
    category_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(150), allowNull: false },
    slug: { type: DataTypes.STRING(150) },
}, { tableName: 'category', timestamps: false });

const Product = sequelize.define('Product', {
    product_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(255), allowNull: false },
    description: { type: DataTypes.TEXT },
    price: { type: DataTypes.DECIMAL(10, 2) },
    volume_ml: { type: DataTypes.INTEGER }, // можно оставить, не мешает
    skin_type: { type: DataTypes.STRING(20) }, // можно оставить
    image_url: { type: DataTypes.TEXT },
    stock: { type: DataTypes.INTEGER },
    is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
    // Новые поля
    year: { type: DataTypes.INTEGER },
    country: { type: DataTypes.STRING(100) },
    model: { type: DataTypes.STRING(100) },
}, { tableName: 'product', timestamps: false });

const Cart = sequelize.define('Cart', {
    cart_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
}, { tableName: 'cart', timestamps: false });

const CartItem = sequelize.define('CartItem', {
    cart_item_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    quantity: { type: DataTypes.INTEGER, defaultValue: 1 },
}, { tableName: 'cart_item', timestamps: false });

const Order = sequelize.define('Order', {
    order_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    status: { type: DataTypes.STRING(20) },
    total_amount: { type: DataTypes.DECIMAL(10, 2) },
    cancel_reason: { type: DataTypes.TEXT },
}, { tableName: 'order', timestamps: false });

const OrderItem = sequelize.define('OrderItem', {
    order_item_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    quantity: { type: DataTypes.INTEGER },
    price: { type: DataTypes.DECIMAL(10, 2) },
}, { tableName: 'order_item', timestamps: false });

// --- Связи ---

Product.belongsTo(Brand, { foreignKey: 'brand_id' });
Product.belongsTo(Category, { foreignKey: 'category_id' });
Brand.hasMany(Product, { foreignKey: 'brand_id' });
Category.hasMany(Product, { foreignKey: 'category_id' });

Cart.belongsTo(Customer, { foreignKey: 'customer_id' });
Customer.hasOne(Cart, { foreignKey: 'customer_id' });

CartItem.belongsTo(Cart, { foreignKey: 'cart_id' });
CartItem.belongsTo(Product, { foreignKey: 'product_id' });
Cart.hasMany(CartItem, { foreignKey: 'cart_id' });
Product.hasMany(CartItem, { foreignKey: 'product_id' });

Order.belongsTo(Customer, { foreignKey: 'customer_id' });
Customer.hasMany(Order, { foreignKey: 'customer_id' });

OrderItem.belongsTo(Order, { foreignKey: 'order_id' });
OrderItem.belongsTo(Product, { foreignKey: 'product_id' });
Order.hasMany(OrderItem, { foreignKey: 'order_id' });

module.exports = {
    sequelize,
    Customer, Brand, Category, Product,
    Cart, CartItem, Order, OrderItem
};