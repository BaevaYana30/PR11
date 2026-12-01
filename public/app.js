const $ = selector => document.querySelector(selector);
const app = $('#app');
const audio = $('#audio') || new Audio();
const background = new Audio('/music/background.mp3');

audio.preload = 'none';
background.preload = 'none';
background.loop = true;

let products = [];
let disposeModel = () => {};
let cart = readStorage('cart', {});
let favorites = readStorage('fav', []);
let activeTrack = null;
let backgroundEnabled = false;
let playbackRequest = 0;
let backgroundRequest = 0;
let toastTimer;

const trackPaths = new Map();

function readStorage(key, fallback) {
    try {
        return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
        return fallback;
    }
}

function escapeHtml(value) {
    const entities = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    };

    return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
}

function money(value) {
    return `${Number(value).toLocaleString('ru-RU')} ₸`;
}

async function api(path, method = 'GET', body) {
    const response = await fetch(`/api/${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.error || `Ошибка ${response.status}`);
    }

    return result;
}

function toast(message) {
    const element = $('#toast');
    element.textContent = message;
    element.style.display = 'block';

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        element.style.display = 'none';
    }, 4500);
}

function persist() {
    localStorage.setItem('cart', JSON.stringify(cart));
    localStorage.setItem('fav', JSON.stringify(favorites));

    $('#count').textContent = Object.values(cart)
        .reduce((total, quantity) => total + quantity, 0);
}

function productById(id) {
    return products.find(product => String(product.id) === String(id));
}

async function loadProducts() {
    products = await api('products');

    products.forEach((product, index) => {
        const id = String(product.id);

        if (!trackPaths.has(id)) {
            const number = String(index + 1).padStart(2, '0');
            trackPaths.set(id, `/music/track-${number}.mp3`);
        }
    });
}

function albumTrack(product) {
    return trackPaths.get(String(product.id));
}

function setTheme(dark) {
    document.body.classList.toggle('dark', dark);
    localStorage.setItem('dark', dark ? '1' : '0');
}

setTheme(localStorage.getItem('dark') === '1');

const soundbar = document.createElement('div');
soundbar.className = 'soundbar';
soundbar.innerHTML = `
    <button id="sound-toggle" type="button">Включить музыку</button>
    <span id="sound-title">Фоновая музыка</span>
    <button id="sound-stop" type="button" class="outline">
        Завершить прослушивание
    </button>
    <label>
        Громкость
        <input id="volume" type="range" min="0" max="1" step="0.05" value="0.5">
    </label>
`;
document.body.append(soundbar);

function selectedAlbum() {
    return productById($('#demo-album')?.value);
}

function syncPlayer() {
    const album = selectedAlbum();
    const selectedIsPlaying = album
        && activeTrack === String(album.id)
        && !audio.paused;

    const button = $('#play');
    if (button) {
        button.textContent = selectedIsPlaying ? 'Ⅱ Пауза' : '▶ Включить';
    }

    $('#sound-toggle').textContent = backgroundEnabled
        ? 'Выключить музыку'
        : 'Включить музыку';

    document.body.classList.toggle('playing', !audio.paused || !background.paused);
}

function updateVolume() {
    const volume = Number($('#volume').value);
    audio.volume = volume;
    background.volume = activeTrack === null ? volume : 0;
}

function stopAlbum() {
    playbackRequest++;
    audio.pause();
    activeTrack = null;
    $('#sound-title').textContent = 'Фоновая музыка';
    updateVolume();
    syncPlayer();
}

async function listen(product, { toggle = true } = {}) {
    const id = String(product.id);
    const numberedPath = albumTrack(product);
    const paths = [...new Set([numberedPath, product.audio].filter(Boolean))];

    if (activeTrack === id && !audio.paused) {
        if (toggle) stopAlbum();
        return;
    }

    if (!paths.length) {
        toast('Для этого альбома пока нет аудиофайла');
        return;
    }

    const request = ++playbackRequest;
    audio.pause();
    activeTrack = id;
    updateVolume();

    for (const path of paths) {
        try {
            audio.src = path;
            await audio.play();

            if (request !== playbackRequest) return;

            $('#sound-title').textContent = `${product.artist} — ${product.title}`;
            syncPlayer();
            return;
        } catch {
            if (request !== playbackRequest) return;
        }
    }

    stopAlbum();
    toast(`Не удалось открыть ${paths[0]}`);
}

async function toggleBackground() {
    const request = ++backgroundRequest;

    if (backgroundEnabled) {
        backgroundEnabled = false;
        background.pause();
        syncPlayer();
        return;
    }

    backgroundEnabled = true;
    updateVolume();
    syncPlayer();

    try {
        await background.play();
        if (request === backgroundRequest) syncPlayer();
    } catch {
        if (request !== backgroundRequest) return;

        backgroundEnabled = false;
        syncPlayer();
        toast('Для фоновой музыки добавь public/music/background.mp3');
    }
}

$('#sound-toggle').onclick = toggleBackground;
$('#sound-stop').onclick = stopAlbum;
$('#volume').oninput = updateVolume;

const themeButton = $('#theme');
if (themeButton) {
    themeButton.onclick = () => setTheme(!document.body.classList.contains('dark'));
}

audio.addEventListener('ended', stopAlbum);
updateVolume();

function card(product, index) {
    const id = escapeHtml(product.id);
    const title = escapeHtml(product.title);
    const colors = ['#e85002', '#605d88', '#a93d2b', '#37665d'];

    return `
        <article class="card">
            <div class="cover" style="--c:${colors[index % colors.length]}">
                <small>33⅓ / ${escapeHtml(product.year)}</small>
                <span>${title}</span>
                ${product.cover
                    ? `<img src="${escapeHtml(product.cover)}" alt="${title}">`
                    : ''}
            </div>
            <h3>
                <a href="/product.html?id=${encodeURIComponent(product.id)}">${title}</a>
            </h3>
            <p>${escapeHtml(product.artist)} · ${escapeHtml(product.genre)}</p>
            <p>${escapeHtml(product.condition)} · В наличии: ${escapeHtml(product.stock)}</p>
            <div class="price">${money(product.price)}</div>
            <div class="actions">
                <button data-add="${id}" ${Number(product.stock) > 0 ? '' : 'disabled'}>
                    В корзину
                </button>
                <button class="outline" data-fav="${id}" aria-label="Избранное">
                    ${favorites.includes(String(product.id)) ? '♥' : '♡'}
                </button>
                <button class="outline" data-preview="${id}" aria-label="Прослушать">
                    ▶
                </button>
            </div>
        </article>
    `;
}

function recordList(items) {
    return items.length
        ? items.map(card).join('')
        : '<p class="muted">Здесь пока ничего нет.</p>';
}

function catalog(items) {
    return `
        <section class="section">
            <div class="sectiontop">
                <h2>Каталог пластинок</h2>
                <span>${items.length} релизов</span>
            </div>
            <div class="filters">
                <input id="search" placeholder="Исполнитель или альбом">
                <select id="genre" aria-label="Жанр">
                    <option value="">Все жанры</option>
                </select>
                <select id="sort" aria-label="Сортировка">
                    <option value="">По умолчанию</option>
                    <option value="asc">Сначала дешевле</option>
                    <option value="desc">Сначала дороже</option>
                </select>
            </div>
            <div class="cards" id="records">${recordList(items)}</div>
        </section>
    `;
}

function bindFilters(items) {
    const search = $('#search');
    const genre = $('#genre');
    const sort = $('#sort');
    const genres = [...new Set(items.map(product => product.genre).filter(Boolean))];

    for (const name of genres) {
        genre.add(new Option(name, name));
    }

    function applyFilters() {
        const query = search.value.trim().toLowerCase();

        const filtered = items.filter(product => {
            const name = `${product.artist} ${product.title}`.toLowerCase();
            return name.includes(query) && (!genre.value || product.genre === genre.value);
        });

        if (sort.value) {
            const direction = sort.value === 'asc' ? 1 : -1;
            filtered.sort((first, second) => direction * (first.price - second.price));
        }

        $('#records').innerHTML = recordList(filtered);
    }

    search.oninput = applyFilters;
    genre.onchange = applyFilters;
    sort.onchange = applyFilters;
}

function journalPreview() {
    return `
        <section class="section">
            <h2>Музыкальный журнал</h2>
            <div class="cards">
                <article class="article">
                    <b>01 / ИСТОРИЯ</b>
                    <h3>От шеллака к винилу</h3>
                    <p>Как долгоиграющие пластинки изменили прослушивание музыки.</p>
                </article>
                <article class="article">
                    <b>02 / КУЛЬТУРА</b>
                    <h3>Почему мы возвращаемся к винилу</h3>
                    <p>Обложки, коллекции и ритуал прослушивания.</p>
                </article>
                <article class="article">
                    <b>03 / УХОД</b>
                    <h3>Как сохранить коллекцию</h3>
                    <p>Как хранить пластинки и ухаживать за ними.</p>
                </article>
            </div>
            <a class="btn" href="/journal.html">Открыть журнал</a>
        </section>
    `;
}

function renderHome() {
    const featured = products.slice(0, 4);
    const inStock = products.filter(product => Number(product.stock) > 0);
    const wave = Array.from({ length: 24 }, (_, index) => {
        const height = 8 + Math.abs(Math.sin(index * 2.1)) * 35;
        return `<i style="height:${height}px;animation-delay:${index * 0.04}s"></i>`;
    }).join('');

    app.innerHTML = `
        <section class="hero">
            <div>
                <span class="eyebrow">АНАЛОГОВЫЙ ЗВУК / 01</span>
                <h1>Музыка.<br>Душа.<br><em>Винил.</em></h1>
                <p>Музыка, которую можно почувствовать.</p>
                <a class="btn" href="/catalog.html">В каталог ↗</a>
            </div>
            <div class="model" id="model" role="button" tabindex="0"
                 aria-label="Включить проигрыватель">
                <div class="fallback"></div>
            </div>
            <div class="player">
                <small>СТОРОНА А / СТЕРЕО</small>
                <h3>Время слушать.</h3>
                <div class="wave">${wave}</div>
                <button id="play" type="button">▶ Включить</button>
                <p>Выберите альбом для демонстрации</p>
                <select id="demo-album" aria-label="Альбом"></select>
                <button id="replay" type="button" class="outline">
                    Повторить анимацию
                </button>
            </div>
        </section>
        ${catalog(featured)}
        ${journalPreview()}
    `;

    const model = $('#model');
    const picker = $('#demo-album');

    for (const product of inStock) {
        picker.add(new Option(`${product.artist} — ${product.title}`, product.id));
    }

    if (!inStock.length) {
        picker.add(new Option('Нет пластинок в наличии', ''));
        picker.disabled = true;
    }

    function showAlbum() {
        const product = selectedAlbum();
        if (product) {
            model.dispatchEvent(new CustomEvent('vinyl-select', { detail: product }));
        }
        return product;
    }

    function playSelection() {
        const product = selectedAlbum();
        if (product) {
            void listen(product);
        } else {
            toast('Выберите альбом');
        }
    }

    $('#play').onclick = playSelection;
    model.onclick = playSelection;

    model.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            playSelection();
        }
    };

    picker.onchange = () => {
        const product = showAlbum();
        if (product && activeTrack !== null) {
            void listen(product, { toggle: false });
        }
        syncPlayer();
    };

    $('#replay').onclick = () => model.dispatchEvent(new Event('vinyl-replay'));

    bindFilters(featured);
    syncPlayer();

    import('./model.js')
        .then(({ mount }) => {
            if (!model.isConnected) return;

            disposeModel = mount(model, () =>
                !audio.paused || document.body.classList.contains('dark')
            );

            showAlbum();
        })
        .catch(error => console.error('Ошибка загрузки 3D-сцены', error));
}

function renderProduct() {
    const product = productById(new URLSearchParams(location.search).get('id'));

    if (!product) {
        app.innerHTML = '<h2>Пластинка не найдена</h2>';
        return;
    }

    app.innerHTML = `
        <section class="section detail">
            ${card(product, 0)}
            <div>
                <h2>Об издании</h2>
                <p>${escapeHtml(product.artist)} · ${escapeHtml(product.year)}
                    · ${escapeHtml(product.genre)}</p>
                <p>Состояние: ${escapeHtml(product.condition)}.</p>
                <a class="btn" href="/catalog.html">Вернуться в каталог</a>
            </div>
        </section>
    `;
}

function renderCart() {
    const items = products.filter(product => cart[product.id]);
    const total = items.reduce((sum, product) => sum + product.price * cart[product.id], 0);

    app.innerHTML = `
        <section class="section">
            <h2>Корзина</h2>
            ${items.map(product => {
                const id = escapeHtml(product.id);
                const quantity = cart[product.id];

                return `
                    <div class="line">
                        <strong>${escapeHtml(product.artist)} — ${escapeHtml(product.title)}</strong>
                        <button class="outline" data-minus="${id}">−</button>
                        ${quantity}
                        <button class="outline" data-add="${id}">+</button>
                        ${money(product.price * quantity)}
                        <button class="outline" data-remove="${id}">Удалить</button>
                    </div>
                `;
            }).join('')}
            <h3>Итого: ${money(total)}</h3>
            ${items.length ? `
                <form id="checkout">
                    <h3>Оформление заказа</h3>
                    <input name="name" placeholder="Имя" required>
                    <input name="phone" placeholder="Телефон" required>
                    <textarea name="address" placeholder="Адрес доставки" required></textarea>
                    <button>Оформить заказ</button>
                </form>
            ` : '<a class="btn" href="/catalog.html">В каталог</a>'}
        </section>
    `;

    const checkout = $('#checkout');
    if (!checkout) return;

    checkout.onsubmit = async event => {
        event.preventDefault();

        try {
            const fields = Object.fromEntries(new FormData(checkout));
            const order = await api('orders', 'POST', {
                ...fields,
                items: items.map(product => ({ id: product.id, qty: cart[product.id] }))
            });

            cart = {};
            persist();

            app.innerHTML = `
                <section class="section">
                    <h2>Заказ принят!</h2>
                    <p>Номер: ${escapeHtml(order.id)}. Сумма: ${money(order.total)}.</p>
                    <a class="btn" href="/catalog.html">Продолжить покупки</a>
                </section>
            `;

            await loadProducts();
        } catch (error) {
            toast(error.message);
        }
    };
}

const orderStatuses = ['Новый', 'Подтверждён', 'Отправлен', 'Выполнен', 'Отменён'];

const productFields = [
    ['title', 'Альбом'],
    ['artist', 'Исполнитель'],
    ['year', 'Год'],
    ['price', 'Цена'],
    ['stock', 'Остаток'],
    ['genre', 'Жанр'],
    ['condition', 'Состояние'],
    ['audio', 'Дополнительный путь к MP3'],
    ['cover', 'Путь к обложке']
];

async function renderAdmin() {
    const session = await api('session');

    if (!session.admin) {
        app.innerHTML = `
            <section class="section">
                <h2>Вход администратора</h2>
                <form id="login">
                    <label>Логин <input name="login" autocomplete="username" required></label>
                    <label>Пароль <input name="password" type="password"
                        autocomplete="current-password" required></label>
                    <button>Войти</button>
                </form>
            </section>
        `;

        $('#login').onsubmit = async event => {
            event.preventDefault();

            try {
                await api('login', 'POST', Object.fromEntries(new FormData(event.currentTarget)));
                await renderAdmin();
            } catch (error) {
                toast(error.message);
            }
        };

        return;
    }

    const orders = await api('admin/orders');
    const activeTotal = orders
        .filter(order => order.status !== 'Отменён')
        .reduce((total, order) => total + Number(order.total), 0);

    app.innerHTML = `
        <section class="section">
            <div class="sectiontop">
                <h2>Управление магазином</h2>
                <button id="logout">Выйти</button>
            </div>
            <div class="stats">
                <div>Заказы<h2>${orders.length}</h2></div>
                <div>Товары<h2>${products.length}</h2></div>
                <div>Сумма активных заказов<h3>${money(activeTotal)}</h3></div>
            </div>
            <h2>Заказы</h2>
            ${orders.map(order => `
                <article class="card">
                    <h3>№ ${escapeHtml(order.id)} · ${money(order.total)}</h3>
                    <p>${escapeHtml(order.name)} / ${escapeHtml(order.phone)}
                        / ${escapeHtml(order.address)}</p>
                    <p>${order.items.map(item =>
                        `${escapeHtml(item.title)} × ${escapeHtml(item.qty)}`
                    ).join(', ')}</p>
                    <select data-status="${escapeHtml(order.id)}" aria-label="Статус заказа">
                        ${orderStatuses.map(status =>
                            `<option ${status === order.status ? 'selected' : ''}>${status}</option>`
                        ).join('')}
                    </select>
                </article>
            `).join('') || '<p>Заказов пока нет.</p>'}
            <h2>Пластинки</h2>
            <form id="product">
                <input type="hidden" name="id">
                ${productFields.map(([name, label]) => {
                    const numeric = ['year', 'price', 'stock'].includes(name);
                    const optional = ['audio', 'cover'].includes(name);
                    return `
                        <label>${label}
                            <input name="${name}" ${numeric ? 'type="number" min="0"' : ''}
                                ${optional ? '' : 'required'}>
                        </label>
                    `;
                }).join('')}
                <button>Сохранить товар</button>
                <button type="reset" class="outline">Очистить</button>
            </form>
            ${products.map(product => `
                <div class="line">
                    <strong>${escapeHtml(product.title)} · ${money(product.price)}
                        · ${escapeHtml(product.stock)} шт.</strong>
                    <button data-edit="${escapeHtml(product.id)}">Изменить</button>
                    <button class="outline" data-delete="${escapeHtml(product.id)}">Удалить</button>
                </div>
            `).join('')}
        </section>
    `;

    $('#logout').onclick = async () => {
        try {
            await api('logout', 'POST');
            await renderAdmin();
        } catch (error) {
            toast(error.message);
        }
    };

    $('#product').onsubmit = async event => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));

        try {
            const path = fields.id ? `admin/products/${encodeURIComponent(fields.id)}` : 'admin/products';
            await api(path, fields.id ? 'PUT' : 'POST', fields);
            await loadProducts();
            await renderAdmin();
            toast('Сохранено');
        } catch (error) {
            toast(error.message);
        }
    };

    app.querySelectorAll('[data-status]').forEach(select => {
        select.onchange = async () => {
            try {
                await api(`admin/orders/${encodeURIComponent(select.dataset.status)}`, 'PATCH', {
                    status: select.value
                });
                await loadProducts();
                await renderAdmin();
            } catch (error) {
                toast(error.message);
            }
        };
    });
}

async function render() {
    disposeModel();
    disposeModel = () => {};

    const route = document.body.dataset.page || 'home';

    document.querySelectorAll('nav a').forEach(link => {
        link.classList.toggle('active', link.dataset.page === route);
    });

    switch (route) {
        case 'home':
            renderHome();
            break;

        case 'catalog':
        case 'new':
        case 'favorites': {
            let items = products;

            if (route === 'new') items = [...products].reverse().slice(0, 6);
            if (route === 'favorites') {
                items = products.filter(product => favorites.includes(String(product.id)));
            }

            app.innerHTML = catalog(items);
            bindFilters(items);
            break;
        }

        case 'product':
            renderProduct();
            break;

        case 'journal':
        case 'about': {
            const response = await fetch(`/${route}-content.html`);
            if (!response.ok) throw new Error('Не удалось загрузить страницу');
            app.innerHTML = await response.text();
            break;
        }

        case 'cart':
            renderCart();
            break;

        case 'admin':
            await renderAdmin();
            break;
    }

    persist();
}

app.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;

    const { add, minus, remove, fav, preview, edit, delete: deleteId } = button.dataset;

    try {
        if (preview) {
            const product = productById(preview);
            if (!product) return;

            const picker = $('#demo-album');
            if (picker && Array.from(picker.options).some(option => option.value === preview)) {
                picker.value = preview;
            }

            $('#model')?.dispatchEvent(new CustomEvent('vinyl-select', { detail: product }));
            await listen(product);
            return;
        }

        if (add) {
            const product = productById(add);
            if (!product) return;

            const quantity = cart[add] || 0;

            if (quantity >= Number(product.stock)) {
                toast('Нет больше в наличии');
                return;
            }

            cart[add] = quantity + 1;
            toast('Добавлено в корзину');
        } else if (minus) {
            const quantity = (cart[minus] || 0) - 1;
            if (quantity > 0) cart[minus] = quantity;
            else delete cart[minus];
        } else if (remove) {
            delete cart[remove];
        } else if (fav) {
            favorites = favorites.includes(fav)
                ? favorites.filter(id => id !== fav)
                : [...favorites, fav];

            button.textContent = favorites.includes(fav) ? '♥' : '♡';

            if (document.body.dataset.page === 'favorites') await render();
        } else if (edit) {
            const product = productById(edit);
            const form = $('#product');

            if (product && form) {
                for (const [name, value] of Object.entries(product)) {
                    const field = form.elements.namedItem(name);
                    if (field) field.value = value ?? '';
                }

                form.scrollIntoView({ behavior: 'smooth' });
            }
        } else if (deleteId && confirm('Удалить пластинку?')) {
            await api(`admin/products/${encodeURIComponent(deleteId)}`, 'DELETE');
            await loadProducts();
            await renderAdmin();
        }

        persist();

        if (document.body.dataset.page === 'cart' && (add || minus || remove)) {
            renderCart();
        }
    } catch (error) {
        toast(error.message);
    }
});

window.addEventListener('hashchange', () => {
    render().catch(error => toast(error.message));
});

loadProducts()
    .then(render)
    .catch(error => toast(error.message));