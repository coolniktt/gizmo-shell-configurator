(() => {
  const params = new URLSearchParams(location.search);
  const content = document.getElementById('checkoutContent');
  const labels = { pending: 'Ожидаем оплату', checking: 'Проверяем перевод', paid: 'USDT получены. Зачисляем на депозит', credited: 'Депозит пополнен', unknown: 'Оплата получена. Проверяем зачисление', invalid: 'Оплата получена. Требуется настройка зачисления', expired: 'Время счёта истекло', cancelled: 'Счёт отменён' };
  let store;
  try { store = window.UltaPreviewStore.connect(params.get('customer')); } catch { /* Invalid fixture URL. */ }
  function render() {
    try {
      const order = window.UltaPreviewStore.view(store.get(params.get('order')));
      // All interpolated values below are validated fixture amounts/IDs or local labels.
      content.replaceChildren();
      for (const [label, value] of [['На ваш депозит', `${order.amount_rub} ₽`], ['К оплате USDT', `${(Number(order.due) / 1e6).toFixed(6)} USDT`], ['Сеть', order.network], ['Статус', labels[order.status]]]) {
        const row = document.createElement('div'); row.className = 'utp-quote-row';
        const caption = document.createElement('span'); caption.textContent = label;
        const text = document.createElement('strong'); text.textContent = value;
        row.append(caption, text); content.append(row);
      }
      document.getElementById('checkoutScenario').value = order.status;
    } catch {
      content.textContent = 'Тестовый счёт не найден. Вернитесь в конфигуратор и создайте счёт.';
      document.getElementById('applyScenario').disabled = true;
    }
  }
  document.getElementById('applyScenario').onclick = () => {
    try { store.scenario(params.get('order'), document.getElementById('checkoutScenario').value); render(); }
    catch { render(); }
  };
  window.addEventListener('storage', render);
  render();
})();
