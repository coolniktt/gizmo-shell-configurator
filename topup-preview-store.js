/* Local test double only. Never authenticates a user or contacts payment services. */
(() => {
  const prefix = 'ulta-merchant-preview-v2:';
  const scenarios = {
    pending: ['PENDING', 'NOT_READY'], checking: ['PARTIALLY_PAID', 'NOT_READY'],
    paid: ['PAID', 'READY'], unknown: ['PAID', 'UNKNOWN'],
    invalid: ['PAID', 'BLOCKED'], credited: ['PAID', 'CREDITED'],
    expired: ['EXPIRED', 'NOT_READY'], cancelled: ['CANCELLED', 'NOT_READY'],
  };
  const read = customer => {
    try { const value = JSON.parse(localStorage.getItem(prefix + customer)); return value?.version === 2 ? value : { version: 2, orders: [], trace: [] }; }
    catch { return { version: 2, orders: [], trace: [] }; }
  };
  const write = (customer, value) => localStorage.setItem(prefix + customer, JSON.stringify(value));
  const copy = value => value == null ? null : JSON.parse(JSON.stringify(value));
  const amountMinor = value => {
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(value)) throw new Error('Некорректная сумма.');
    const [whole, fraction = ''] = value.split('.');
    const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (minor < 10000 || minor > 10000000) throw new Error('Сумма от 100 до 100 000 ₽.');
    return minor;
  };
  const updateExpiry = order => {
    if (order?.payment_status === 'PENDING' && order.expires_at <= Date.now()) order.payment_status = 'EXPIRED';
    return order;
  };
  window.UltaPreviewStore = {
    connect(customer) {
      if (!['client-a', 'client-b'].includes(customer)) throw new Error('Неизвестный тестовый клиент.');
      function trace(method, route, body, key) {
        const db = read(customer);
        db.trace.push({ method, route, ...(body ? { body } : {}), ...(key ? { idempotency_key: key } : {}) });
        db.trace = db.trace.slice(-20); write(customer, db);
      }
      function lookup(id) {
        const order = read(customer).orders.find(item => item.order_id === id);
        if (!order) throw new Error('Счёт не найден.');
        return copy(updateExpiry(order));
      }
      return {
        customer,
        latest() { return copy(updateExpiry(read(customer).orders.at(-1))); },
        get(id) { return lookup(id); },
        trace() { return copy(read(customer).trace); },
        async create(body, key) {
          const minor = amountMinor(body.amount_rub);
          if (!['usdt-ton-preview', 'usdt-tron-preview'].includes(body.payment_method_id)) throw new Error('Метод недоступен.');
          trace('POST', '/v1/gizmo/topups', body, key);
          const db = read(customer);
          const previous = db.orders.find(item => item.client_request_id === body.client_request_id);
          if (previous) {
            if (previous.amount_rub !== (minor / 100).toFixed(2) || previous.payment_method_id !== body.payment_method_id) throw new Error('IDEMPOTENCY_CONFLICT');
            return copy(previous);
          }
          const active = db.orders.find(item => ['PENDING', 'PARTIALLY_PAID'].includes(updateExpiry(item).payment_status) || (item.payment_status === 'PAID' && item.credit_status !== 'CREDITED'));
          if (active) return copy(active);
          const network = body.payment_method_id.includes('tron') ? 'TRON' : 'TON';
          const order = {
            order_id: 'demo-' + crypto.randomUUID(), client_request_id: body.client_request_id,
            amount_rub: (minor / 100).toFixed(2), payment_method_id: body.payment_method_id,
            payment_status: 'PENDING', credit_status: 'NOT_READY', attempt_no: 1,
            expires_at: Date.now() + 30 * 60 * 1000, network,
            // Fixture quote: 100 RUB/USDT, never a current market or UCPS quote.
            due: ((minor * 100) + (network === 'TRON' ? 10 : 0)).toString(),
            rate_rub: '100.00', preview: true,
          };
          db.orders.push(order); write(customer, db);
          return copy(order);
        },
        async refresh(id) { trace('POST', `/v1/gizmo/topups/${id}/refresh`); return lookup(id); },
        checkout(id) {
          lookup(id);
          trace('POST', `/v1/gizmo/topups/${id}/checkout`, { locale: 'ru-RU' });
          const url = new URL('./topup-preview-checkout.html', location.href);
          url.searchParams.set('customer', customer); url.searchParams.set('order', id);
          return url.href;
        },
        scenario(id, scenario) {
          if (!scenarios[scenario]) throw new Error('Неизвестный сценарий.');
          const db = read(customer), order = db.orders.find(item => item.order_id === id);
          if (!order) throw new Error('Счёт не найден.');
          [order.payment_status, order.credit_status] = scenarios[scenario];
          order.error_code = scenario === 'invalid' ? 'PAYMENT_METHOD_INVALID' : scenario === 'unknown' ? 'CREDIT_OUTCOME_UNKNOWN' : null;
          if (scenario === 'expired') order.expires_at = Date.now() - 1;
          if (scenario === 'pending') order.expires_at = Date.now() + 30 * 60 * 1000;
          write(customer, db); return copy(order);
        },
        reset() { localStorage.removeItem(prefix + customer); },
      };
    },
    view(order) {
      if (!order) return null;
      let status = { PENDING: 'pending', PARTIALLY_PAID: 'checking', EXPIRED: 'expired', CANCELLED: 'cancelled' }[order.payment_status];
      if (order.payment_status === 'PAID') status = { CREDITED: 'credited', UNKNOWN: 'unknown', BLOCKED: 'invalid' }[order.credit_status] || 'paid';
      return { ...order, number: order.order_id.slice(5, 13).toUpperCase(), amount: Number(order.amount_rub), expires: order.expires_at, status };
    },
  };
})();
