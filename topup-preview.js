/* Configurator-only prototype. No payment API calls or real deposit operations. */
(() => {
  if (new URLSearchParams(location.search).get('topupPreview') === '1') {
    document.documentElement.classList.add('ulta-topup-focus');
    const previewCss = document.createElement('link');
    previewCss.rel = 'stylesheet';
    previewCss.href = './topup-preview.css';
    document.head.appendChild(previewCss);
  }
  const sessions = new WeakMap();
  const assets = new URL('./preview-assets/', location.href).href;
  const money = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 });
  const icon = (name, extra = '') => `<img class="utp-icon ${extra}" src="${assets}${name}.svg" alt="" aria-hidden="true">`;
  const states = {
    pending: ['Ожидает оплаты', 'Счёт сохранён за вашим аккаунтом. К нему можно вернуться после повторного входа.'],
    checking: ['Проверяем перевод', 'Перевод обнаружен. Дождитесь подтверждения сети. Повторно отправлять USDT не нужно.'],
    paid: ['Зачисляем на депозит', 'USDT получены. Магазин зачисляет выбранную сумму на ваш депозит. Можно закрыть окно.'],
    unknown: ['Проверяем зачисление', 'Оплата получена. Проверяем результат зачисления в Gizmo. Повторно оплачивать не нужно.'],
    invalid: ['Требуется помощь', 'Оплата получена и сохранена. Обратитесь к администратору для завершения зачисления. Повторно оплачивать не нужно.'],
    credited: ['Баланс пополнен', 'Платёж подтверждён, сумма зачислена на ваш баланс.'],
    expired: ['Время счёта истекло', 'По старым реквизитам больше не оплачивайте. Если уже отправили перевод, проверьте его статус.'],
    cancelled: ['Счёт отменён', 'Если вы уже отправили перевод, проверьте его статус или обратитесь к администратору.'],
  };

  window.installUltaTopupPreview = (frame) => {
    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!doc?.body || sessions.has(doc)) return;
    const css = doc.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('./topup-preview.css', location.href).href;
    doc.head.appendChild(css);
    const host = doc.createElement('div');
    host.className = 'utp';
    doc.body.appendChild(host);
    const customer = new URLSearchParams(location.search).get('demoCustomer') === 'client-b' ? 'client-b' : 'client-a';
    const store = window.UltaPreviewStore.connect(customer);
    const view = window.UltaPreviewStore.view;
    let order = view(store.latest());
    let createRequest = null;
    let checkoutWindow = null;
    let stage = 'amount';
    let amount = 150;
    let opened = false;
    let busy = false;
    let networkError = false;
    let error = '';
    let trigger = null;
    let taskVersion = 0;
    let lastFocus = null;
    let notice = '';
    let method = 'usdt';
    let selectedNetwork = 'TON';
    const active = () => order && ['pending', 'checking', 'paid', 'unknown', 'invalid'].includes(order.status);
    const expire = () => {
      if (order?.status === 'pending' && order.expires <= Date.now()) { order = view(store.scenario(order.order_id, 'expired')); return true; }
      return false;
    };
    const remaining = () => {
      const seconds = Math.max(0, Math.ceil(((order?.expires || 0) - Date.now()) / 1000));
      return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
    };
    const logo = (provider) => `<span class="utp-logo utp-logo--${provider}"><img src="${assets}${provider === 'usdt' ? 'usdt.png' : 'sbp.svg'}" alt="${provider === 'usdt' ? 'Tether USDT' : 'СБП'}"></span>`;
    const close = () => { opened = false; busy = false; taskVersion++; host.replaceChildren(); lastFocus?.focus(); };
    const open = () => {
      if (!trigger?.isConnected) return;
      lastFocus = doc.activeElement;
      opened = true;
      order = view(store.latest());
      stage = 'amount';
      notice = '';
      error = '';
      expire();
      render();
      host.querySelector('.utp-close')?.focus();
    };
    const resumeSummary = () => {
      if (!order) return `<button type="button" class="utp-history" data-action="history">${icon('refresh-cw')}<span>Проверить платёж USDT</span>${icon('chevron-right')}</button>`;
      return `<button type="button" class="utp-resume" data-action="history">${logo('usdt')}<span><strong>${money.format(order.amount)} <span class="utp-tag">USDT</span></strong><small>${states[order.status][0]}${order.status === 'pending' ? ' · <span data-countdown>' + remaining() + '</span>' : ''}</small></span>${icon('chevron-right')}</button>`;
    };
    const amountView = () => `
      ${resumeSummary()}
      <div class="utp-section-label">Сумма пополнения</div>
      <div class="utp-presets" role="group" aria-label="Сумма пополнения">
        ${[150, 300, 500, 1000].map(value => `<button type="button" data-amount="${value}" class="${value === amount ? 'selected' : ''}" aria-pressed="${value === amount}">${money.format(value)}</button>`).join('')}
      </div>
      <label class="utp-input-label" for="utp-amount">Или другая сумма</label>
      <div class="utp-input-wrap"><input id="utp-amount" inputmode="decimal" type="number" min="100" max="100000" step="0.01" value="${amount}" aria-describedby="utp-amount-hint"><span>₽</span></div>
      <p class="utp-muted" id="utp-amount-hint">От 100 до 100 000 ₽</p>
      <div class="utp-total"><span>На баланс клуба</span><strong data-total>${money.format(amount)}</strong></div>
      <button type="button" class="utp-primary" data-action="next">Выбрать способ оплаты ${icon('chevron-right')}</button>`;
    const methodsView = () => `
      <div class="utp-pay-amount"><span>Пополнение баланса</span><strong>${money.format(amount)}</strong></div>
      <div class="utp-section-label">Как вам удобнее оплатить?</div>
      <div class="utp-methods">
        <button type="button" class="utp-method" data-action="sbp">${logo('sbp')}<span><strong>СБП</strong><small>Через приложение вашего банка</small></span>${icon('chevron-right')}</button>
        <button type="button" class="utp-method" data-action="usdt">${logo('usdt')}<span><strong>USDT</strong><small>С криптокошелька · TON или TRON</small></span>${icon('chevron-right')}</button>
      </div>
      <div class="utp-footnote">${icon('shield-check')}<span>На баланс поступит выбранная сумма в рублях.</span></div>`;
    const networksView = () => `<div class="utp-checkout-brand">${logo('usdt')}<span>USDT</span></div><div class="utp-pay-amount"><span>Пополнение баланса</span><strong>${money.format(amount)}</strong></div><div class="utp-section-label">В какой сети будете переводить?</div><div class="utp-networks" role="group" aria-label="Сеть USDT"><button type="button" data-network="TON" class="${selectedNetwork === 'TON' ? 'selected' : ''}" aria-pressed="${selectedNetwork === 'TON'}">TON<small>С комментарием</small></button><button type="button" data-network="TRON" class="${selectedNetwork === 'TRON' ? 'selected' : ''}" aria-pressed="${selectedNetwork === 'TRON'}">TRON<small>Точная сумма</small></button></div><p class="utp-status-description">Выберите сеть, которую поддерживает ваш кошелёк. Сеть перевода должна совпадать с сетью в счёте.</p><button type="button" class="utp-primary" data-action="create">Получить счёт USDT ${icon('chevron-right')}</button><div class="utp-demo-notice">Список доступных сетей будет приходить от платёжного сервиса.</div>`;
    const statusView = () => {
      if (!order) return `<div class="utp-empty">${icon('wallet')}<h3>Счетов USDT пока нет</h3><p>Здесь появится ваше последнее пополнение и его статус.</p></div><button type="button" class="utp-primary" data-action="amount">Перейти к пополнению</button>`;
      const [title, description] = states[order.status];
      const pending = order.status === 'pending';
      const credited = order.status === 'credited';
      const ended = order.status === 'expired' || order.status === 'cancelled';
      return `<div class="utp-status-head">${logo('usdt')}<span>Пополнение USDT<small>Счёт № ${order.number}</small></span><span class="utp-status-tag ${order.status}">${title}</span></div>
        <div class="utp-pay-amount"><span>${credited ? 'Зачислено на баланс' : 'На баланс клуба'}</span><strong>${money.format(order.amount)}</strong></div>
        ${pending ? `<div class="utp-expiry">${icon('clock-3')}<span>Счёт действует ещё</span><strong data-countdown>${remaining()}</strong></div>` : ''}
        <p class="utp-status-description">${description}</p>
        ${pending ? '<button type="button" class="utp-primary" data-action="checkout">Продолжить оплату ' + icon('arrow-up-right') + '</button>' : ''}
        ${credited ? '<div class="utp-credit-result">' + icon('check') + '<span>Деньги зачислены на ваш депозит.</span></div>' : '<button type="button" class="utp-secondary" data-action="check">' + icon('refresh-cw', busy ? 'spinning' : '') + (busy ? 'Проверяем…' : 'Проверить платёж') + '</button>'}
        ${ended ? '<button type="button" class="utp-primary" data-action="new">Создать новый счёт</button><p class="utp-muted">Новая попытка получит актуальный курс и новые реквизиты.</p>' : ''}
        ${order.status === 'checking' ? '<div class="utp-footnote">' + icon('shield-check') + '<span>Можно закрыть окно. Результат сохранится в вашем аккаунте.</span></div>' : ''}
        ${pending ? '<p class="utp-muted utp-after">Выход из Gizmo не отменяет счёт. Срок оплаты продолжает идти.</p>' : ''}`;
    };
    const checkoutView = () => {
      if (method === 'sbp') return `<div class="utp-checkout-brand">${logo('sbp')}<span>Оплата через СБП</span></div><div class="utp-pay-amount"><span>К оплате</span><strong>${money.format(amount)}</strong></div><p class="utp-status-description">На странице оплаты выберите ваш банк и подтвердите перевод в банковском приложении.</p><button type="button" class="utp-primary" data-action="bank">Открыть страницу оплаты ${icon('arrow-up-right')}</button><div class="utp-demo-notice">В макете переход в банк отключён.</div>`;
      return `<div class="utp-checkout-brand">${logo('usdt')}<span>Оплата USDT</span><span class="utp-tag">ДЕМО</span></div><div class="utp-pay-amount"><span>На ваш депозит</span><strong>${money.format(order.amount)}</strong></div><div class="utp-quote-row"><span>К оплате в сети ${order.network}</span><strong>${(Number(order.due) / 1e6).toFixed(6)} USDT</strong></div><p class="utp-muted">Учебный курс: 100 ₽ за USDT</p><p class="utp-status-description">Счёт сохранён за вашим аккаунтом. После подтверждения перевода на депозит поступит ${money.format(order.amount)}.</p><button type="button" class="utp-primary" data-action="external">Открыть тестовый счёт ${icon('arrow-up-right')}</button><button type="button" class="utp-secondary" data-action="history">${icon('refresh-cw')} Проверить платёж</button><div class="utp-demo-notice">Тестовый счёт открывается локально. Не отправляйте деньги: платёжные реквизиты не выдаются.</div>`;
    };
    function render() {
      if (!opened) return;
      expire();
      if (stage === 'checkout' && method === 'usdt' && order?.status !== 'pending') stage = 'status';
      const titles = { amount: 'Пополнить баланс', methods: 'Способ оплаты', networks: 'Выбор сети USDT', status: 'Мой платёж USDT', checkout: 'Перейти к оплате' };
      const content = stage === 'amount' ? amountView() : stage === 'methods' ? methodsView() : stage === 'networks' ? networksView() : stage === 'status' ? statusView() : checkoutView();
      host.innerHTML = `<div class="utp-backdrop"><section class="utp-dialog" role="dialog" aria-modal="true" aria-labelledby="utp-title" tabindex="-1"><header class="utp-dialog-header">${stage !== 'amount' ? '<button type="button" class="utp-icon-button" data-action="back" title="Назад" aria-label="Назад">' + icon('arrow-left') + '</button>' : '<span class="utp-header-wallet">' + icon('wallet') + '</span>'}<h2 id="utp-title">${titles[stage]}</h2><button type="button" class="utp-icon-button utp-close" data-action="close" title="Закрыть" aria-label="Закрыть">${icon('x')}</button></header><div class="utp-progress"><span class="${stage === 'amount' ? 'active' : 'complete'}">1 <b>Сумма</b></span><i></i><span class="${stage === 'methods' ? 'active' : stage !== 'amount' ? 'complete' : ''}">2 <b>Способ</b></span><i></i><span class="${stage === 'checkout' || stage === 'status' ? 'active' : ''}">3 <b>Оплата</b></span></div><div class="utp-content">${content}<p class="utp-error" role="alert" ${error ? '' : 'hidden'}></p><p class="utp-notice" role="status" ${notice ? '' : 'hidden'}></p></div><footer class="utp-demo-footer"><span class="utp-demo-dot"></span>Предпросмотр · без реальных платежей</footer></section></div>`;
      host.querySelector('.utp-error').textContent = error;
      host.querySelector('.utp-notice').textContent = notice;
      host.querySelectorAll('[data-action="check"], [data-action="create"]').forEach(button => { button.disabled = busy; });
      if (busy) { const create = host.querySelector('[data-action="create"]'); if (create) create.textContent = 'Создаём счёт…'; }
      updateTrace();
      const input = host.querySelector('#utp-amount');
      input?.addEventListener('input', () => {
        amount = Number(input.value);
        host.querySelector('[data-total]').textContent = money.format(Number.isFinite(amount) ? amount : 0);
        host.querySelectorAll('[data-amount]').forEach(button => { const selected = Number(button.dataset.amount) === amount; button.classList.toggle('selected', selected); button.setAttribute('aria-pressed', String(selected)); });
      });
    }
    host.addEventListener('click', async (event) => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      error = ''; notice = '';
      if (button.dataset.amount) { amount = Number(button.dataset.amount); render(); return; }
      if (button.dataset.network) { selectedNetwork = button.dataset.network; render(); return; }
      const action = button.dataset.action;
      if (action === 'close') { close(); return; }
      if (action === 'back') stage = stage === 'methods' ? 'amount' : stage === 'networks' ? 'methods' : stage === 'checkout' ? (method === 'sbp' ? 'methods' : 'status') : 'amount';
      if (action === 'amount') stage = 'amount';
      if (action === 'next') {
        if (!Number.isFinite(amount) || !/^\d+(\.\d{1,2})?$/.test(String(amount)) || amount < 100 || amount > 100000) error = 'Введите сумму от 100 до 100 000 ₽, не более двух знаков после запятой.';
        else stage = 'methods';
      }
      if (action === 'sbp') { method = 'sbp'; stage = 'checkout'; }
      if (action === 'history') stage = 'status';
      if (action === 'checkout') { method = 'usdt'; stage = 'checkout'; }
      if (action === 'usdt' || action === 'new') {
        if (active()) { stage = 'status'; notice = 'У вас уже есть незавершённое пополнение. Продолжите его оплату или проверьте статус.'; }
        else { if (action === 'new' && order) amount = order.amount; stage = 'networks'; }
      }
      if (action === 'create') {
        if (networkError) error = 'Не удалось связаться с сервисом. Попробуйте ещё раз. Новый счёт не создан.';
        else if (active()) stage = 'status';
        else {
          const payload = { amount_rub: amount.toFixed(2), payment_method_id: selectedNetwork === 'TON' ? 'usdt-ton-preview' : 'usdt-tron-preview', locale: 'ru-RU' };
          const fingerprint = JSON.stringify(payload);
          if (!createRequest || createRequest.fingerprint !== fingerprint) createRequest = { fingerprint, id: crypto.randomUUID() };
          busy = true; render();
          const version = ++taskVersion;
          try {
            const result = await store.create({ ...payload, client_request_id: createRequest.id }, createRequest.id);
            await new Promise(resolve => setTimeout(resolve, 350));
            if (!opened || version !== taskVersion) return;
            order = view(result); stage = 'checkout'; method = 'usdt'; createRequest = null;
          } catch { error = 'Не удалось создать счёт. Повторите запрос: номер попытки сохранён.'; }
          busy = false;
        }
      }
      if (action === 'bank') notice = 'В предпросмотре СБП переход в банк отключён.';
      if (action === 'external') {
        if (networkError) error = 'Связь с магазином недоступна. Счёт сохранён.';
        else {
          const url = new URL(store.checkout(order.order_id));
          if (url.origin !== location.origin || !url.pathname.endsWith('/topup-preview-checkout.html')) throw new Error('Unexpected preview checkout');
          checkoutWindow = window.open(url.href, 'ulta-preview-checkout');
          notice = checkoutWindow ? 'Тестовый счёт открыт в отдельном окне.' : 'Браузер заблокировал окно. Разрешите открытие тестового счёта.';
        }
      }
      if (action === 'check') {
        busy = true; render();
        const version = ++taskVersion;
        await new Promise(resolve => setTimeout(resolve, 650));
        if (!opened || version !== taskVersion) return;
        busy = false;
        if (networkError) error = 'Связь с сервисом временно недоступна. Ваш счёт сохранён. Не отправляйте платёж повторно.';
        else { order = view(await store.refresh(order.order_id)); expire(); notice = order.status === 'pending' ? 'Платёж пока не найден. Если вы уже отправили USDT, дождитесь подтверждения сети.' : 'Статус счёта обновлён.'; }
      }
      render();
      if (stage !== 'amount') host.querySelector('.utp-dialog')?.focus();
    });
    host.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      if (event.key === 'Tab') {
        const focusable = [...host.querySelectorAll('button:not(:disabled), input')];
        const first = focusable[0], last = focusable.at(-1);
        if (event.shiftKey && (doc.activeElement === first || !focusable.includes(doc.activeElement))) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && (doc.activeElement === last || !focusable.includes(doc.activeElement))) { event.preventDefault(); first?.focus(); }
      }
      if (event.key === 'Enter' && event.target.id === 'utp-amount') host.querySelector('[data-action="next"]')?.click();
    });
    const syncTrigger = () => {
      const wifi = doc.querySelector('.ulta-wifi-button');
      if (wifi && !wifi.querySelector('.ulta-wifi-preview-label')) {
        wifi.classList.add('ulta-wifi-preview');
        wifi.setAttribute('aria-label', 'Открыть Wi-Fi');
        wifi.setAttribute('title', 'Открыть Wi-Fi');
        const label = doc.createElement('span');
        label.className = 'ulta-wifi-preview-label';
        label.setAttribute('aria-hidden', 'true');
        label.innerHTML = '<span>W</span><span>I</span><span>F</span><span>I</span>';
        wifi.prepend(label);
      }
      const original = doc.querySelector('.ulta-mir-button');
      if (!original) { if (opened) close(); return; }
      if (original.parentElement.querySelector('.ulta-topup-trigger')) return;
      original.classList.add('ulta-topup-original-hidden');
      trigger = doc.createElement('button');
      trigger.type = 'button';
      trigger.className = 'ulta-topup-trigger';
      trigger.setAttribute('aria-label', 'Пополнить баланс');
      trigger.setAttribute('title', 'Пополнить баланс');
      trigger.innerHTML = '<span>ПОПОЛНИТЬ</span><span class="ulta-topup-dollar" aria-hidden="true">$</span>';
      trigger.addEventListener('click', event => { event.preventDefault(); event.stopImmediatePropagation(); open(); });
      original.after(trigger);
    };
    const observer = new win.MutationObserver(syncTrigger);
    observer.observe(doc.body, { childList: true, subtree: true });
    const ticker = win.setInterval(() => {
      if (!networkError) {
        const latest = view(store.latest());
        if (JSON.stringify(latest) !== JSON.stringify(order)) { order = latest; if (opened) render(); }
      }
      if (opened && expire()) render();
      host.querySelectorAll('[data-countdown]').forEach(node => { node.textContent = remaining(); });
    }, 1000);
    win.addEventListener('pagehide', () => { observer.disconnect(); win.clearInterval(ticker); taskVersion++; }, { once: true });
    const controlsId = 'ultaTopupPreviewControls';
    let controls = document.getElementById(controlsId);
    if (!controls) {
      controls = document.createElement('div');
      controls.id = controlsId;
      controls.style.cssText = 'display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 16px;background:#12232b;border-bottom:1px solid #286171;color:#e9f7fb;font:14px Segoe UI,sans-serif';
      controls.innerHTML = '<strong>Тест кнопок</strong><label>Клиент: <select aria-label="Тестовый клиент" data-customer><option value="client-a">Клиент А</option><option value="client-b">Клиент Б</option></select></label><label>Счёт USDT: <select aria-label="Состояние счёта USDT" data-scenario><option value="current">Текущее состояние</option><option value="none">Нет счёта</option><option value="pending">Ожидает оплаты</option><option value="checking">Перевод проверяется</option><option value="paid">USDT получены, зачисляем</option><option value="unknown">Зачисление неизвестно</option><option value="invalid">Метод test не настроен</option><option value="credited">Зачислен</option><option value="expired">Истёк</option><option value="cancelled">Отменён</option><option value="offline">Ошибка связи</option></select></label><button type="button" data-open>Открыть пополнение</button><button type="button" data-relogin>Повторный вход</button><details><summary>Запрос кнопки</summary><pre data-trace></pre></details><span style="margin-left:auto;color:#b3cbd4">Локальный стенд · без платежей</span>';
      frame.closest('.real-preview-shell').before(controls);
      const settings = document.createElement('button');
      settings.type = 'button';
      settings.textContent = 'Настройки темы';
      settings.onclick = () => { document.documentElement.classList.toggle('ulta-topup-focus'); window.dispatchEvent(new Event('resize')); };
      controls.appendChild(settings);
    }
    function updateTrace() {
      const target = document.querySelector('#ultaTopupPreviewControls [data-trace]');
      if (target) target.textContent = JSON.stringify(store.trace().at(-1) || { mode: 'local-preview', request: null }, null, 2);
    }
    controls.querySelector('[data-open]').onclick = open;
    controls.querySelector('[data-relogin]').onclick = () => { close(); checkoutWindow?.close(); frame.contentWindow.location.replace(frame.src); };
    controls.querySelector('[data-customer]').value = customer;
    controls.querySelector('[data-customer]').onchange = event => {
      close(); checkoutWindow?.close();
      const url = new URL(location.href); url.searchParams.set('demoCustomer', event.target.value); location.assign(url.href);
    };
    controls.querySelector('[data-scenario]').onchange = async event => {
      const value = event.target.value;
      taskVersion++; busy = false; error = ''; notice = ''; networkError = value === 'offline';
      if (value === 'none') { store.reset(); order = null; createRequest = null; }
      else if (value !== 'current') {
        if (!order) order = view(await store.create({ amount_rub: '150.00', payment_method_id: 'usdt-ton-preview', client_request_id: crypto.randomUUID(), locale: 'ru-RU' }, crypto.randomUUID()));
        order = view(store.scenario(order.order_id, value === 'offline' ? 'pending' : value));
      }
      updateTrace();
      if (opened) { stage = order ? 'status' : 'amount'; render(); }
    };
    sessions.set(doc, { open, close });
    syncTrigger();
  };
})();
