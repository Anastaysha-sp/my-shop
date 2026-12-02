const express = require('express');
const path = require('path');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const bcrypt = require('bcrypt');
const { Op } = require('sequelize'); 
// Добавили Order и OrderItem
const { sequelize, Customer, Product, Cart, CartItem, Category, Order, OrderItem } = require('./models');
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
        conString: `postgres://${process.env.DB_USER}:${process.env.DB_PASSWORD}@${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`,
        createTableIfMissing: true
    }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 30 * 24 * 60 * 60 * 1000 }
}));

// Глобальные переменные для шаблонов (user, cartCount)
app.use(async (req, res, next) => {
    res.locals.user = req.session.user || null;
    res.locals.cartCount = 0;
    if (req.session.user) {
        try {
            const cart = await Cart.findOne({ where: { customer_id: req.session.user.customer_id } });
            if (cart) {
                res.locals.cartCount = await CartItem.sum('quantity', { where: { cart_id: cart.cart_id } }) || 0;
            }
        } catch (e) {
            console.error('Cart count error:', e);
        }
    }
    next();
});

// === ГЛАВНАЯ ===
app.get('/', (req, res) => {
    res.render('index', { title: 'Главная', activePage: 'home' });
});

// === КАТАЛОГ ===
app.get('/catalog', async (req, res) => {
    try {
        const { sort, category } = req.query;

        let whereClause = {
            is_active: true,
            stock: { [Op.gt]: 0 }
        };

        if (category) {
            whereClause.category_id = category;
        }

        let orderClause = [['product_id', 'DESC']];
        
        if (sort === 'name') orderClause = [['name', 'ASC']];
        else if (sort === 'price_asc') orderClause = [['price', 'ASC']];
        else if (sort === 'price_desc') orderClause = [['price', 'DESC']];
        else if (sort === 'year') orderClause = [['year', 'DESC']];

        const categories = await Category.findAll();

        const products = await Product.findAll({
            where: whereClause,
            order: orderClause,
            include: [{ model: Category }]
        });

        res.render('catalog', {
            title: 'Каталог',
            activePage: 'catalog',
            products,
            categories,
            currentSort: sort || 'new',
            currentCategory: category || ''
        });
    } catch (err) {
        console.error(err);
        res.status(500).send('Ошибка сервера');
    }
});

// === СТРАНИЦА ТОВАРА ===
app.get('/product/:id', async (req, res) => {
    try {
        const product = await Product.findOne({
            where: { 
                product_id: req.params.id, 
                is_active: true,
                stock: { [Op.gt]: 0 }
            },
            include: [{ model: Category }]
        });

        if (!product) {
            return res.status(404).send('Товар не найден или закончился');
        }

        res.render('product', {
            title: product.name,
            activePage: 'catalog',
            product
        });
    } catch (err) {
        console.error(err);
        res.status(500).send('Ошибка сервера');
    }
});

// === КОНТАКТЫ ===
app.get('/contacts', (req, res) => {
    res.render('contacts', { title: 'Контакты', activePage: 'contacts' });
});

// === РЕГИСТРАЦИЯ ===
app.get('/register', (req, res) => {
    res.render('register', { title: 'Регистрация', activePage: '', error: null });
});

app.post('/register', async (req, res) => {
    try {
        const { name, surname, patronymic, login, email, password, password_repeat } = req.body;

        const errors = {};

        const cyrillic = /^[А-Яа-яЁё\s\-]+$/;
        if (!name) errors.name = 'Имя обязательно';
        else if (!cyrillic.test(name)) errors.name = 'Только кириллица, пробел и тире';

        if (!surname) errors.surname = 'Фамилия обязательна';
        else if (!cyrillic.test(surname)) errors.surname = 'Только кириллица, пробел и тире';

        if (patronymic && !cyrillic.test(patronymic)) {
            errors.patronymic = 'Только кириллица, пробел и тире';
        }

        const loginRegex = /^[A-Za-z0-9\-]+$/;
        if (!login) errors.login = 'Логин обязателен';
        else if (!loginRegex.test(login)) errors.login = 'Только латиница, цифры и тире';

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!email) errors.email = 'Email обязателен';
        else if (!emailRegex.test(email)) errors.email = 'Некорректный email';

        if (!password) errors.password = 'Пароль обязателен';
        else if (password.length < 6) errors.password = 'Не менее 6 символов';

        if (password !== password_repeat) {
            errors.password_repeat = 'Пароли не совпадают';
        }

        if (Object.keys(errors).length > 0) {
            return res.status(400).json({ success: false, errors });
        }

        const existingLogin = await Customer.findOne({ where: { login } });
        if (existingLogin) {
            return res.status(400).json({ success: false, errors: { login: 'Логин уже занят' } });
        }
        const existingEmail = await Customer.findOne({ where: { email } });
        if (existingEmail) {
            return res.status(400).json({ success: false, errors: { email: 'Email уже зарегистрирован' } });
        }

        const password_hash = await bcrypt.hash(password, 10);
        const user = await Customer.create({
            name, surname,
            patronymic: patronymic || null,
            login, email, password_hash
        });

        await Cart.findOrCreate({
            where: { customer_id: user.customer_id },
            defaults: { customer_id: user.customer_id }
        });

        req.session.user = {
            customer_id: user.customer_id,
            login: user.login,
            name: user.name
        };

        res.json({ success: true, redirect: '/' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, errors: { general: 'Ошибка сервера' } });
    }
});

// === АВТОРИЗАЦИЯ ===
app.get('/login', (req, res) => {
    res.render('login', { title: 'Вход', activePage: '', error: null });
});

app.post('/login', async (req, res) => {
    try {
        const { login, password } = req.body;

        if (!login || !password) {
            return res.status(400).json({ success: false, errors: { general: 'Введите логин и пароль' } });
        }

        const user = await Customer.findOne({ where: { login } });
        if (!user) {
            return res.status(400).json({ success: false, errors: { general: 'Неверный логин или пароль' } });
        }

        const match = await bcrypt.compare(password, user.password_hash);
        if (!match) {
            return res.status(400).json({ success: false, errors: { general: 'Неверный логин или пароль' } });
        }

        await Cart.findOrCreate({
            where: { customer_id: user.customer_id },
            defaults: { customer_id: user.customer_id }
        });

        req.session.user = {
            customer_id: user.customer_id,
            login: user.login,
            name: user.name
        };

        res.json({ success: true, redirect: '/' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, errors: { general: 'Ошибка сервера' } });
    }
});

// === ВЫХОД ===
app.get('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/'));
});

// === КОРЗИНА (Просмотр) ===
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

// === ДОБАВЛЕНИЕ В КОРЗИНУ ===
app.post('/cart/add/:productId', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const productId = parseInt(req.params.productId);

    const product = await Product.findByPk(productId);
    if (!product || product.stock <= 0) {
        return res.redirect('/catalog'); // Если нет в наличии, просто возвращаем
    }

    let cart = await Cart.findOne({ where: { customer_id: req.session.user.customer_id } });
    if (!cart) {
        cart = await Cart.create({ customer_id: req.session.user.customer_id });
    }

    const existing = await CartItem.findOne({
        where: { cart_id: cart.cart_id, product_id: productId }
    });

    if (existing) {
        if (existing.quantity < product.stock) {
            existing.quantity += 1;
            await existing.save();
        }
    } else {
        await CartItem.create({
            cart_id: cart.cart_id,
            product_id: productId,
            quantity: 1
        });
    }

    res.redirect('/cart');
});

// === ИЗМЕНЕНИЕ КОЛИЧЕСТВА (5 ЭТАП) ===
app.post('/cart/increase/:id', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const cartItem = await CartItem.findByPk(req.params.id, { include: [Product] });
    if (cartItem) {
        // Проверка, чтобы не превысить наличие
        if (cartItem.quantity < cartItem.Product.stock) {
            cartItem.quantity += 1;
            await cartItem.save();
        }
    }
    res.redirect('/cart');
});

app.post('/cart/decrease/:id', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const cartItem = await CartItem.findByPk(req.params.id);
    if (cartItem) {
        if (cartItem.quantity > 1) {
            cartItem.quantity -= 1;
            await cartItem.save();
        } else {
            await cartItem.destroy(); // Если 1, то удаляем
        }
    }
    res.redirect('/cart');
});

// === УДАЛЕНИЕ ИЗ КОРЗИНЫ ===
app.post('/cart/remove/:id', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    await CartItem.destroy({ where: { cart_item_id: req.params.id } });
    res.redirect('/cart');
});

// === ОФОРМЛЕНИЕ ЗАКАЗА (5 ЭТАП) ===
app.get('/checkout', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    
    const cart = await Cart.findOne({ where: { customer_id: req.session.user.customer_id } });
    const items = cart ? await CartItem.findAll({ where: { cart_id: cart.cart_id }, include: [Product] }) : [];
    
    if (items.length === 0) return res.redirect('/cart');
    
    const total = items.reduce((sum, item) => sum + parseFloat(item.Product.price) * item.quantity, 0);
    
    res.render('checkout', { title: 'Оформление заказа', activePage: '', total });
});

app.post('/checkout', async (req, res) => {
    if (!req.session.user) return res.status(401).json({ success: false, error: 'Не авторизован' });
    
    try {
        const { password } = req.body;
        
        const user = await Customer.findByPk(req.session.user.customer_id);
        const match = await bcrypt.compare(password, user.password_hash);
        
        if (!match) {
            return res.status(400).json({ success: false, error: 'Неверный пароль' });
        }
        
        const cart = await Cart.findOne({ where: { customer_id: user.customer_id } });
        const items = await CartItem.findAll({ where: { cart_id: cart.cart_id }, include: [Product] });
        
        if (items.length === 0) {
            return res.status(400).json({ success: false, error: 'Корзина пуста' });
        }
        
        const total = items.reduce((sum, item) => sum + parseFloat(item.Product.price) * item.quantity, 0);
        
        const order = await Order.create({
            customer_id: user.customer_id,
            status: 'new',
            total_amount: total
        });
        
        for (const item of items) {
            await OrderItem.create({
                order_id: order.order_id,
                product_id: item.product_id,
                quantity: item.quantity,
                price: item.Product.price
            });
            
            item.Product.stock -= item.quantity;
            await item.Product.save();
        }
        
        await CartItem.destroy({ where: { cart_id: cart.cart_id } });
        
        res.json({ success: true, redirect: '/' });
        
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, error: 'Ошибка сервера' });
    }
});

// === ЛИЧНЫЙ КАБИНЕТ (6 ЭТАП) ===
app.get('/profile', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');

    try {
        // Получаем заказы пользователя с привязкой к товарам
        const orders = await Order.findAll({
            where: { customer_id: req.session.user.customer_id },
            include: [{
                model: OrderItem,
                include: [{ model: Product }]
            }],
            order: [['order_id', 'DESC']] // Новые сверху
        });

        res.render('profile', {
            title: 'Личный кабинет',
            activePage: 'profile',
            orders
        });
    } catch (err) {
        console.error(err);
        res.status(500).send('Ошибка сервера');
    }
});

// === УДАЛЕНИЕ НОВОГО ЗАКАЗА ===
app.post('/profile/delete-order/:id', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');

    try {
        const orderId = req.params.id;

        // Ищем заказ, принадлежащий текущему пользователю, и чтобы статус был 'new'
        const order = await Order.findOne({
            where: {
                order_id: orderId,
                customer_id: req.session.user.customer_id,
                status: 'new'
            }
        });

        if (order) {
            // Удаляем сначала позиции заказа, потом сам заказ
            await OrderItem.destroy({ where: { order_id: order.order_id } });
            await order.destroy();
        }

        res.redirect('/profile');
    } catch (err) {
        console.error(err);
        res.redirect('/profile');
    }
});

// === Запуск ===
sequelize.authenticate()
    .then(() => {
        console.log('✅ Подключение к БД установлено');
        app.listen(PORT, () => {
            console.log(`✅ Сервер запущен: http://localhost:${PORT}`);
        });
    })
    .catch(err => {
        console.error('❌ Ошибка подключения к БД:', err);
    });