const $ = s => document.querySelector(s), app = $('#app'), audio = $('#audio');
let products = [], cart = JSON.parse(localStorage.cart || '{}'), fav = JSON.parse(localStorage.fav || '[]'), playing = false, dispose = () => { }, preview = false;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), money = n => Number(n).toLocaleString('ru-RU') + ' ₸';
async function api(p, m = 'GET', b) { const r = await fetch('/api/' + p, { method: m, headers: { 'Content-Type': 'application/json' }, ...(b ? { body: JSON.stringify(b) } : {}) }); const d = await r.json(); if (!r.ok)
    throw Error(d.error); return d; }
function toast(s) { $('#toast').textContent = s; $('#toast').style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => $('#toast').style.display = 'none', 3500); }
function persist() { localStorage.cart = JSON.stringify(cart); localStorage.fav = JSON.stringify(fav); $('#count').textContent = Object.values(cart).reduce((a, b) => a + b, 0); }
function theme(d) { document.body.classList.toggle('dark', d); localStorage.dark = d ? '1' : '0'; }
theme(localStorage.dark === '1');
const background = new Audio('/music/background.mp3');
background.loop = true;
background.volume = 0;
let enabled = false, activeTrack = '', fadeJobs = new WeakMap();
const bar = document.createElement('div');
bar.className = 'soundbar';
bar.innerHTML = '<button id="sound-toggle">Включить музыку</button><span id="sound-title">Фоновая музыка</span><button id="sound-stop" class="outline">Завершить прослушивание</button><label>Громкость <input id="volume" type="range" min="0" max="1" step="0.05" value="0.5"></label>';
document.body.append(bar);
const volume = () => Number($('#volume').value);
function fade(track, target, done) {
    clearInterval(fadeJobs.get(track));
    const start = track.volume, time = performance.now();
    const job = setInterval(() => {
        const t = Math.min(1, (performance.now()-time)/700);
        track.volume = start + (target-start)*t;
        if(t===1){clearInterval(job);done?.();}
    }, 25);
    fadeJobs.set(track,job);
}
function sync(){playing = enabled || preview; document.body.classList.toggle('playing',playing); if($('#play')) $('#play').textContent=playing?'Ⅱ Пауза':'▶ Включить'; $('#sound-toggle').textContent=enabled?'Выключить музыку':'Включить музыку';}
async function startBackground(){enabled=true; sync(); try {await background.play();fade(background,preview?0:volume());} catch {toast('Добавьте public/music/background.mp3');}}
function stop(){preview=false;activeTrack='';fade(audio,0,()=>audio.pause());if(enabled){background.play().catch(()=>{});fade(background,volume());} $('#sound-title').textContent='Фоновая музыка';sync();}
function mute(){enabled=false;stop();fade(background,0,()=>background.pause());sync();}
$('#sound-toggle').onclick=()=>enabled?mute():startBackground();
$('#sound-stop').onclick=stop;
$('#volume').oninput=()=>{fade(background,enabled&&!preview?volume():0);fade(audio,preview?volume():0);};
$('#theme').onclick=()=>{theme(!document.body.classList.contains('dark')); if(!enabled) startBackground(); sync();};
async function play(){if(enabled)mute();else await startBackground();}
audio.onended=stop;
async function listen(p){if(!p.audio)return toast('Аудиофрагмент пока не добавлен');if(activeTrack===p.id&&preview){stop();return;}clearInterval(fadeJobs.get(audio));audio.pause();audio.src=p.audio;audio.volume=0;try{await audio.play();preview=true;activeTrack=p.id;fade(background,0);fade(audio,volume());$('#sound-title').textContent=p.artist+' — '+p.title;sync();}catch{stop();toast('Не удалось загрузить аудиофайл');}}
function card(p, i) { return `<article class="card"><div class="cover" style="--c:${['#e85002', '#605d88', '#a93d2b', '#37665d'][i % 4]}"><small>33⅓ / ${esc(p.year)}</small><span>${esc(p.title)}</span>${p.cover ? `<img src="${esc(p.cover)}" alt="${esc(p.title)}">` : ''}</div><h3><a href="/product.html?id=${encodeURIComponent(p.id)}">${esc(p.title)}</a></h3><p>${esc(p.artist)} · ${esc(p.genre)}</p><p>${esc(p.condition)} · В наличии: ${p.stock}</p><div class="price">${money(p.price)}</div><div class="actions"><button data-add="${esc(p.id)}" ${p.stock ? '' : 'disabled'}>В корзину</button><button class="outline" data-fav="${esc(p.id)}">${fav.includes(p.id) ? '♥' : '♡'}</button><button class="outline" data-preview="${esc(p.id)}">▶</button></div></article>`; }
function list(ps) { return ps.length ? ps.map(card).join('') : '<p class="muted">Здесь пока ничего нет.</p>'; }
function catalog(ps = products) { return `<section class="section"><div class="sectiontop"><h2>Каталог пластинок</h2><span>${ps.length} релизов</span></div><div class="filters"><input id="search" placeholder="Исполнитель или альбом"><select id="genre"><option value="">Все жанры</option>${[...new Set(ps.map(p => p.genre))].map(g => `<option>${esc(g)}</option>`).join('')}</select><select id="sort"><option value="">По умолчанию</option><option value="asc">Сначала дешевле</option><option value="desc">Сначала дороже</option></select></div><div class="cards" id="records">${list(ps)}</div></section>`; }
function filters(ps) { const f = () => { let a = ps.filter(p => (p.title + ' ' + p.artist).toLowerCase().includes($('#search').value.toLowerCase()) && (!$('#genre').value || p.genre === $('#genre').value)); if ($('#sort').value)
    a.sort((x, y) => ($('#sort').value === 'asc' ? 1 : -1) * (x.price - y.price)); $('#records').innerHTML = list(a); }; for (const s of ['#search', '#genre', '#sort'])
    $(s).oninput = f; }
const articles = [['01 / ИСТОРИЯ', 'От шеллака к винилу', 'В 1948 году Columbia Records представила долгоиграющую пластинку на 33⅓ оборота. Новый формат позволил слушать более длинные музыкальные произведения без постоянной смены диска.'], ['02 / КУЛЬТУРА', 'Почему мы возвращаемся к винилу', 'Большие обложки, физическая коллекция и сам ритуал прослушивания превращают музыку в отдельное событие.'], ['03 / УХОД', 'Как сохранить коллекцию', 'Храните пластинки вертикально, вдали от солнца и нагрева. Берите их за края и очищайте специальной щёткой перед прослушиванием.']];
function journal() { return `<section class="section"><h2>Музыкальный журнал</h2><div class="journal">${articles.map(a => `<article class="article"><b>${a[0]}</b><h3>${a[1]}</h3><p>${a[2]}</p></article>`).join('')}</div></section>`; }
async function render() { dispose(); dispose = () => { }; const route = document.body.dataset.page || 'home'; document.querySelectorAll('nav a').forEach(a => a.classList.toggle('active', a.dataset.page === route)); if (route === 'home') {
    app.innerHTML = `<section class="hero"><div><span class="eyebrow">АНАЛОГОВЫЙ ЗВУК / 01</span><h1>Музыка.<br>Душа.<br><em>Винил.</em></h1><p>Музыка, которую можно почувствовать.</p><a class="btn" href="/catalog.html">В каталог ↗</a></div><div class="model" id="model" role="button" tabindex="0" aria-label="Включить проигрыватель"><div class="fallback"></div></div><div class="player"><small>СТОРОНА А / СТЕРЕО</small><h3>Время слушать.</h3><div class="wave">${Array.from({ length: 24 }, (_, i) => `<i style="height:${8 + Math.abs(Math.sin(i * 2.1)) * 35}px;animation-delay:${i * .04}s"></i>`).join('')}</div><button id="play">▶ Включить</button><p>Выберите альбом для демонстрации</p><select id="demo-album" aria-label="Альбом">${products.map(p=>`<option value="${esc(p.id)}">${esc(p.artist)} — ${esc(p.title)}</option>`).join('')}</select><button id="replay" class="outline">Повторить анимацию</button></div></section>${catalog(products.slice(0, 4))}${journal()}`;
    $('#play').onclick = play;
    $('#model').onclick = play;
    $('#model').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        play();
    } };
    filters(products.slice(0, 4)); sync();
    const el = $('#model');
    import('./model.js').then(m => { if (el.isConnected)
        { dispose = m.mount(el, () => playing || document.body.classList.contains('dark')); const choose=()=>{const p=products.find(x=>x.id===$('#demo-album').value);if(p)el.dispatchEvent(new CustomEvent('vinyl-select',{detail:p}));}; $('#demo-album').onchange=()=>{choose();const p=products.find(x=>x.id===$('#demo-album').value);if(p?.audio)listen(p);}; $('#replay').onclick=()=>el.dispatchEvent(new Event('vinyl-replay')); choose(); } }).catch(() => { });
}
else if (route === 'catalog' || route === 'new' || route === 'favorites') {
    const ps = route === 'favorites' ? products.filter(p => fav.includes(p.id)) : route === 'new' ? [...products].reverse().slice(0, 6) : products;
    app.innerHTML = catalog(ps);
    filters(ps);
}
else if (route === 'product') {
    const p = products.find(x => x.id === new URLSearchParams(location.search).get('id'));
    app.innerHTML = p ? `<section class="section detail">${card(p, 0)}<div><h2>Об издании</h2><p>Исполнитель: ${esc(p.artist)}. Год выпуска: ${esc(p.year)}. Жанр: ${esc(p.genre)}.</p><p>Состояние: ${esc(p.condition)}. Перед отправкой уточняем наличие и условия доставки.</p><a class="btn" href="/catalog.html">Вернуться в каталог</a></div></section>` : '<h2>Пластинка не найдена</h2>';
}
else if (route === 'journal')
    app.innerHTML = await fetch("/journal-content.html").then(r=>r.text());
else if (route === 'about')
    app.innerHTML = await fetch("/about-content.html").then(r=>r.text());
else if (route === 'cart') {
    const ps = products.filter(p => cart[p.id]);
    app.innerHTML = `<section class="section"><h2>Корзина</h2>${ps.map(p => `<div class="line"><strong>${esc(p.artist)} — ${esc(p.title)}</strong><button class="outline" data-minus="${p.id}">−</button>${cart[p.id]}<button class="outline" data-add="${p.id}">+</button>${money(p.price * cart[p.id])}<button class="outline" data-remove="${p.id}">Удалить</button></div>`).join('')}<h3>Итого: ${money(ps.reduce((s, p) => s + p.price * cart[p.id], 0))}</h3>${ps.length ? '<form id="checkout"><h3>Оформление заказа</h3><input name="name" placeholder="Имя" required><input name="phone" placeholder="Телефон" required><textarea name="address" placeholder="Адрес доставки" required></textarea><button>Оформить заказ</button></form>' : '<a class="btn" href="/catalog.html">В каталог</a>'}</section>`;
    if ($('#checkout'))
        $('#checkout').onsubmit = async (e) => { e.preventDefault(); try {
            const o = await api('orders', 'POST', { ...Object.fromEntries(new FormData(e.target)), items: ps.map(p => ({ id: p.id, qty: cart[p.id] })) });
            cart = {};
            persist();
            products = await api('products');
            app.innerHTML = `<section class="section"><h2>Заказ принят!</h2><p>Номер: ${esc(o.id)}. Сумма: ${money(o.total)}.</p><a class="btn" href="/catalog.html">Продолжить покупки</a></section>`;
        }
        catch (e) {
            toast(e.message);
        } };
}
else if (route === 'admin')
    await admin(); persist(); }
async function admin() { if (!(await api('session')).admin) {
    app.innerHTML = '<section class="section"><h2>Вход администратора</h2><form id="login"><label>Логин<input name="login" autocomplete="username" required></label><label>Пароль<input autocomplete="current-password" type="password" name="password" placeholder="Пароль" required></label><button>Войти</button></form></section>';
    $('#login').onsubmit = async (e) => { e.preventDefault(); try {
        await api('login', 'POST', Object.fromEntries(new FormData(e.target)));
        await admin();
    }
    catch (e) {
        toast(e.message);
    } };
    return;
} const orders = await api('admin/orders'); app.innerHTML = `<section class="section"><div class="sectiontop"><h2>Управление магазином</h2><button id="logout">Выйти</button></div><div class="stats"><div>Заказы<h2>${orders.length}</h2></div><div>Товары<h2>${products.length}</h2></div><div>Сумма активных заказов<h3>${money(orders.filter(o => o.status !== 'Отменён').reduce((s, o) => s + o.total, 0))}</h3></div></div><h2>Заказы</h2>${orders.map(o => `<article class="card"><h3>№ ${esc(o.id)} · ${money(o.total)}</h3><p>${esc(o.name)} / ${esc(o.phone)} / ${esc(o.address)}</p><p>${o.items.map(i => esc(i.title) + ' × ' + i.qty).join(', ')}</p><select data-status="${o.id}">${['Новый', 'Подтверждён', 'Отправлен', 'Выполнен', 'Отменён'].map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></article>`).join('') || '<p>Заказов пока нет.</p>'}<h2>Пластинки</h2><form id="product"><input type="hidden" name="id">${[['title', 'Альбом'], ['artist', 'Исполнитель'], ['year', 'Год'], ['price', 'Цена'], ['stock', 'Остаток'], ['genre', 'Жанр'], ['condition', 'Состояние'], ['audio', 'Путь к MP3 (необязательно)'], ['cover', 'Путь к обложке (необязательно)']].map(([n, l]) => `<label>${l}<input name="${n}" ${['year', 'price', 'stock'].includes(n) ? 'type="number" min="0"' : ''} ${['audio', 'cover'].includes(n) ? '' : 'required'}></label>`).join('')}<button>Сохранить товар</button><button type="reset" class="outline">Очистить</button></form>${products.map(p => `<div class="line"><strong>${esc(p.title)} · ${money(p.price)} · ${p.stock} шт.</strong><button data-edit="${p.id}">Изменить</button><button class="outline" data-delete="${p.id}">Удалить</button></div>`).join('')}</section>`; $('#logout').onclick = async () => { await api('logout', 'POST'); admin(); }; $('#product').onsubmit = async (e) => { e.preventDefault(); const b = Object.fromEntries(new FormData(e.target)); try {
    await api('admin/products' + (b.id ? '/' + b.id : ''), b.id ? 'PUT' : 'POST', b);
    products = await api('products');
    admin();
    toast('Сохранено');
}
catch (e) {
    toast(e.message);
} }; app.querySelectorAll('[data-status]').forEach(el => el.onchange = async () => { try {
    await api('admin/orders/' + el.dataset.status, 'PATCH', { status: el.value });
    products = await api('products');
    admin();
}
catch (e) {
    toast(e.message);
    admin();
} }); }
app.onclick = async (e) => { const b = e.target.closest('button'); if (!b)
    return; const d = b.dataset; try {
    if (d.add) {
        const p = products.find(x => x.id === d.add);
        if ((cart[p.id] || 0) >= p.stock)
            return toast('Нет больше в наличии');
        cart[p.id] = (cart[p.id] || 0) + 1;
        toast('Добавлено в корзину');
    }
    else if (d.minus) {
        if (--cart[d.minus] <= 0)
            delete cart[d.minus];
    }
    else if (d.remove)
        delete cart[d.remove];
    else if (d.fav) {
        fav = fav.includes(d.fav) ? fav.filter(x => x !== d.fav) : [...fav, d.fav];
        b.textContent = fav.includes(d.fav) ? '♥' : '♡';
        if (document.body.dataset.page === 'favorites')
            render();
    }
    else if (d.preview) {
        const selected=products.find(x => x.id === d.preview); if(selected){$('#model')?.dispatchEvent(new CustomEvent('vinyl-select',{detail:selected})); await listen(selected);}
    }
    else if (d.edit) {
        const p = products.find(x => x.id === d.edit);
        for (const [k, v] of Object.entries(p))
            if ($('#product').elements[k])
                $('#product').elements[k].value = v;
        $('#product').scrollIntoView();
    }
    else if (d.delete && confirm('Удалить пластинку?')) {
        await api('admin/products/' + d.delete, 'DELETE');
        products = await api('products');
        admin();
    }
    persist();
    if (document.body.dataset.page === 'cart' && (d.add || d.minus || d.remove))
        render();
}
catch (e) {
    toast(e.message);
} };
window.addEventListener('hashchange', () => render().catch(e => toast(e.message)));
api('products').then(p => { products = p; render(); }).catch(e => toast(e.message));
