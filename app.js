const express = require('express');
const path = require('path');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const bcrypt = require('bcrypt');
const { sequelize, Customer, Product, Cart, CartItem } = require('./models');
require('dotenv').config();

const app = express();
const PORT = 3000;

// === Настройки ===
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Сессии
app.use(session({
    store: new PgSession({
        conString: `postgres://${process.env.DB_USER}:${process.env.DB_PASSWORD}@${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`
    }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 30 * 24 * 60 * 60 * 1000 }
}));

// Передаём user и cartCount во все шаблоны
app.use(async (req, res, next) => {
    res.locals.user = req.session.user || null;
    res.locals.cartCount = 0;
    if (req.session.user) {
        const cart = await Cart.findOne({ where: { customer_id: req.session.user.customer_id } });
        if (cart) {
            res.locals.cartCount = await CartItem.sum('quantity', { where: { cart_id: cart.cart_id } }) || 0;
        }
    }
    next();
});

// === Страницы ===

app.get('/', (req, res) => {
    res.render('index', { title: 'Главная', activePage: 'home' });
});

app.get('/catalog', async (req, res) => {
    const products = await Product.findAll({ where: { is_active: true } });
    res.render('catalog', { title: 'Каталог', activePage: 'catalog', products });
});

app.get('/contacts', (req, res) => {
    res.render('contacts', { title: 'Контакты', activePage: 'contacts' });
});

// === Регистрация ===

app.get('/register', (req, res) => {
    res.render('register', { title: 'Регистрация', activePage: '', error: null });
});

app.post('/register', async (req, res) => {
    try {
        const { email, password, first_name, last_name, phone } = req.body;

        const existing = await Customer.findOne({ where: { email } });
        if (existing) {
            return res.render('register', { title: 'Регистрация', activePage: '', error: 'Пользователь уже существует' });
        }

        const password_hash = await bcrypt.hash(password, 10);
        const user = await Customer.create({ email, password_hash, first_name, last_name, phone });
        await Cart.create({ customer_id: user.customer_id });

        req.session.user = {
            customer_id: user.customer_id,
            email: user.email,
            first_name: user.first_name
        };
        res.redirect('/');
    } catch (err) {
        console.error(err);
        res.render('register', { title: 'Регистрация', activePage: '', error: 'Ошибка регистрации' });
    }
});

// === Авторизация ===

app.get('/login', (req, res) => {
    res.render('login', { title: 'Вход', activePage: '', error: null });
});

app.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await Customer.findOne({ where: { email } });

        if (!user) {
            return res.render('login', { title: 'Вход', activePage: '', error: 'Неверный email или пароль' });
        }

        const match = await bcrypt.compare(password, user.password_hash);
        if (!match) {
            return res.render('login', { title: 'Вход', activePage: '', error: 'Неверный email или пароль' });
        }

        let cart = await Cart.findOne({ where: { customer_id: user.customer_id } });
        if (!cart) await Cart.create({ customer_id: user.customer_id });

        req.session.user = {
            customer_id: user.customer_id,
            email: user.email,
            first_name: user.first_name
        };
        res.redirect('/');
    } catch (err) {
        console.error(err);
        res.render('login', { title: 'Вход', activePage: '', error: 'Ошибка входа' });
    }
});

app.get('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/'));
});

// === Корзина ===

app.get('/cart', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');

    const cart = await Cart.findOne({ where: { customer_id: req.session.user.customer_id } });
    const items = cart
        ? await CartItem.findAll({
              where: { cart_id: cart.cart_id },
              include: [{ model: Product }]
          })
        : [];

    const total = items.reduce(
        (sum, item) => sum + parseFloat(item.Product.price) * item.quantity,
        0
    );

    res.render('cart', { title: 'Корзина', activePage: '', items, total });
});

app.post('/cart/add/:productId', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const productId = parseInt(req.params.productId);

    let cart = await Cart.findOne({ where: { customer_id: req.session.user.customer_id } });
    if (!cart) cart = await Cart.create({ customer_id: req.session.user.customer_id });

    const existing = await CartItem.findOne({
        where: { cart_id: cart.cart_id, product_id: productId }
    });

    if (existing) {
        existing.quantity += 1;
        await existing.save();
    } else {
        await CartItem.create({ cart_id: cart.cart_id, product_id: productId, quantity: 1 });
    }

    res.redirect('/cart');
});

app.post('/cart/remove/:id', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    await CartItem.destroy({ where: { cart_item_id: req.params.id } });
    res.redirect('/cart');
});

// === Запуск ===

sequelize.sync()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`✅ Сервер запущен: http://localhost:${PORT}`);
        });
    })
    .catch(err => console.error('❌ Ошибка БД:', err));