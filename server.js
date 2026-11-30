require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const path = require('node:path');
const app = express();
const env = process.env;
if (!env.MONGO_URI || !env.ADMIN_LOGIN || !(env.ADMIN_HASH || env.ADMIN_PASSWORD) || !env.SESSION_SECRET) {
    throw new Error('Заполните .env по примеру .env.example');
}
app.use(express.json({ limit: '100kb' }));
app.use(session({ secret: env.SESSION_SECRET, resave: false, saveUninitialized: false, cookie: { httpOnly: true, sameSite: 'strict', maxAge: 7200000 } }));
app.use(express.static(path.join(__dirname, 'public')));
const Product = mongoose.model('Vinyl', new mongoose.Schema({
    id: { type: String, unique: true, required: true }, title: String, artist: String, year: Number,
    price: Number, stock: { type: Number, default: 8 }, genre: String, condition: String, audio: String, cover: String
}));
const Order = mongoose.model('Order', new mongoose.Schema({
    id: String, name: String, phone: String, address: String, items: [{ id: String, title: String, qty: Number, price: Number }], total: Number, status: String, date: Date
}));
const statuses = ['Новый', 'Подтверждён', 'Отправлен', 'Выполнен', 'Отменён'];
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const fail = message => { throw new Error(message); };
app.get('/api/products', wrap(async (req, res) => res.json(await Product.find().lean())));
app.get('/api/session', (req, res) => res.json({ admin: !!req.session.admin }));
app.post('/api/login', wrap(async (req, res) => {
    const { login, password } = req.body;
    const valid = typeof password === 'string' && (env.ADMIN_HASH ? await bcrypt.compare(password, env.ADMIN_HASH) : password === env.ADMIN_PASSWORD);
    if (login !== env.ADMIN_LOGIN || !valid)
        return res.status(401).json({ error: 'Неверный логин или пароль' });
    req.session.regenerate(err => { if (err)
        return res.status(500).json({ error: 'Ошибка сессии' }); req.session.admin = true; res.json({ ok: true }); });
}));
app.post('/api/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.post('/api/orders', wrap(async (req, res) => {
    const { name, phone, address, items } = req.body;
    if (![name, phone, address].every(x => typeof x === 'string' && x.trim()) || !Array.isArray(items) || !items.length)
        fail('Заполните данные заказа');
    const counts = new Map();
    for (const item of items) {
        if (!Number.isInteger(item.qty) || item.qty < 1)
            fail('Неверное количество');
        counts.set(String(item.id), (counts.get(String(item.id)) || 0) + item.qty);
    }
    const reserved = [];
    try {
        for (const [id, qty] of counts) {
            const p = await Product.findOneAndUpdate({ id, stock: { $gte: qty } }, { $inc: { stock: -qty } });
            if (!p)
                fail('Недостаточно товара');
            reserved.push({ id, qty, title: p.title, price: p.price });
        }
        const order = await Order.create({ id: crypto.randomUUID(), name, phone, address, items: reserved, total: reserved.reduce((s, i) => s + i.qty * i.price, 0), status: 'Новый', date: new Date() });
        res.status(201).json(order);
    }
    catch (error) {
        for (const i of reserved)
            await Product.updateOne({ id: i.id }, { $inc: { stock: i.qty } });
        throw error;
    }
}));
app.use('/api/admin', (req, res, next) => req.session.admin ? next() : res.status(401).json({ error: 'Войдите как администратор' }));
app.get('/api/admin/orders', wrap(async (req, res) => res.json(await Order.find().sort({ date: -1 }))));
app.patch('/api/admin/orders/:id', wrap(async (req, res) => {
    if (!statuses.includes(req.body.status))
        fail('Неверный статус');
    const order = await Order.findOneAndUpdate({ id: req.params.id, status: { $ne: 'Отменён' } }, { $set: { status: req.body.status } });
    if (!order)
        fail('Заказ не найден или отменён');
    if (req.body.status === 'Отменён')
        for (const i of order.items)
            await Product.updateOne({ id: i.id }, { $inc: { stock: i.qty } });
    res.json({ ok: true });
}));
function productData(b) {
    if (!b.title || !b.artist || !Number.isFinite(+b.price) || +b.price < 0 || !Number.isInteger(+b.stock) || +b.stock < 0)
        fail('Проверьте поля товара');
    return { title: String(b.title), artist: String(b.artist), year: +b.year, price: +b.price, stock: +b.stock, genre: String(b.genre), condition: String(b.condition), audio: String(b.audio || ''), cover: String(b.cover || '') };
}
app.post('/api/admin/products', wrap(async (req, res) => res.status(201).json(await Product.create({ ...productData(req.body), id: crypto.randomUUID() }))));
app.put('/api/admin/products/:id', wrap(async (req, res) => res.json(await Product.findOneAndUpdate({ id: req.params.id }, productData(req.body), { new: true }))));
app.delete('/api/admin/products/:id', wrap(async (req, res) => res.json(await Product.deleteOne({ id: req.params.id }))));
app.use((err, req, res, next) => res.status(400).json({ error: err.message }));
async function start() {
    await mongoose.connect(env.MONGO_URI);
    await Product.collection.updateMany({ id: { $type: "number" } }, [{ $set: { id: { $toString: "$id" } } }]);
    if (!await Product.countDocuments())
        await Product.insertMany(require('./data.json').filter(p => p.artist !== 'Test Artist').map(p => ({ ...p, id: String(p.id), stock: 8 })));
    await Product.updateMany({ stock: { $exists: false } }, { $set: { stock: 8 } });
    app.listen(env.PORT || 3000, () => console.log('MongoDB подключена. http://localhost:' + (env.PORT || 3000)));
}
start().catch(e => { console.error('Ошибка запуска:', e.message); process.exit(1); });
