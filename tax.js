const rub = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 });
const money = value => rub.format(value);
const round = value => Math.round((value + Number.EPSILON) * 100) / 100;
const total = (label, value) => [label, money(round(value)), true];
const line = (label, value) => [label, money(round(value))];
const num = (id, label, sample, initial = '', max = 1e12) => ({ id, label, sample, initial, max });
const select = (id, label, options, sample) => ({ id, label, options, sample, initial: options[0][0] });

const modes = {
  usn: {
    title: 'Сравнение объектов УСН',
    note: 'Годовые суммы. В расходы включите все допустимые расходы для второго объекта, включая взносы, если они признаны. В отдельном поле укажите взносы, которыми можно уменьшить налог по объекту «Доходы».',
    fields: [
      num('income', 'Доходы за год без НДС, ₽', '3 000 000'),
      num('expenses', 'Признанные расходы за год, ₽', '2 200 000', '0'),
      num('contributions', 'Взносы для уменьшения УСН «Доходы», ₽', '84 390', '0'),
      select('cap', 'Ограничение на уменьшение налога', [['50','50% — организация или ИП с работниками'],['100','100% — ИП без работников']], '100'),
      num('incomeRate', 'Ставка «Доходы», %', '6', '6', 6),
      num('profitRate', 'Ставка «Доходы минус расходы», %', '15', '15', 15),
    ],
    calculate(v) {
      if (v.income > 490500000) throw Error('Доход выше годового лимита УСН 2026 года. Этот сценарий не рассчитывается.');
      const gross = round(v.income * v.incomeRate / 100);
      const reduction = Math.min(v.contributions, round(gross * v.cap / 100));
      const first = round(gross - reduction);
      const ordinary = round(Math.max(0, v.income - v.expenses) * v.profitRate / 100);
      const minimum = round(v.income * .01);
      const second = Math.max(ordinary, minimum);
      const comparison = first === second ? 'Суммы равны.' : `По этому расчёту меньше налог по объекту «${first < second ? 'Доходы' : 'Доходы минус расходы'}», на ${money(Math.abs(first - second))}.`;
      return { rows: [line('Налог с доходов до уменьшения',gross),line('Уменьшение на взносы',reduction),total('УСН «Доходы»',first),line('Налог с разницы по ставке',ordinary),line('Минимальный налог (1%)',minimum),total('УСН «Доходы минус расходы»',second)], note: comparison + (v.income > 20000000 ? ' Доход выше порога 20 млн ₽ за 2026 год. Проверьте момент возникновения обязанности по НДС.' : '') + ' Сравнение без НДС, авансов и прочих налогов. Право на УСН зависит также от других критериев.' };
    }
  },
  npd: {
    title: 'Налог на профессиональный доход',
    note: 'Введите доходы за расчётный месяц. Доход с начала года укажите до этого месяца.',
    fields: [
      num('people','Доход от физлиц, ₽','80 000','0'),
      num('business','Доход от ИП и организаций, ₽','40 000','0'),
      num('earlier','Доход НПД с начала года до этого месяца, ₽','500 000','0'),
      num('bonus','Остаток бонуса по данным «Мой налог», ₽','10 000','0',10000),
    ],
    calculate(v) {
      const annual = round(v.earlier + v.people + v.business);
      if (annual > 2400000) throw Error('Общий доход превышает лимит НПД 2,4 млн ₽. Налог после превышения зависит от статуса и применяемого режима.');
      const people = round(v.people * .04);
      const business = round(v.business * .06);
      const used = Math.min(v.bonus, round(v.people * .01 + v.business * .02));
      return { rows:[line('Налог с дохода от физлиц (4%)',people),line('Налог с дохода от бизнеса (6%)',business),line('Использовано бонуса',used),total('НПД за месяц',Math.max(0,people+business-used)),line('Доступный остаток бонуса',v.bonus-used),line('До годового лимита НПД',2400000-annual)], note:'При наличии бонуса налог снижается на 1 п. п. для дохода от физлиц и на 2 п. п. для дохода от бизнеса в пределах остатка. Фактическое начисление проверьте в «Мой налог».' };
    }
  },
  vat: {
    title: 'Расчёт НДС по операции',
    note: 'Выберите ставку, которая применяется к операции. Калькулятор показывает суммы по цене и не определяет право на ставку или вычет.',
    fields: [
      num('price','Сумма, ₽','122 000'),
      select('direction','Сумма введена', [['gross','С НДС — выделить налог'],['net','Без НДС — начислить налог']], 'gross'),
      select('rate','Ставка НДС, %', ['22','10','7','5','0'].map(x=>[x,x+'%']), '22')
    ],
    calculate(v) {
      const vat = round(v.direction === 'gross' ? v.price * v.rate / (100 + v.rate) : v.price * v.rate / 100);
      const net = v.direction === 'gross' ? v.price - vat : v.price;
      return { rows:[line('Сумма без НДС',net),total(`НДС (${v.rate}%)`,vat),line('Сумма с НДС',net+vat)], note: v.direction === 'gross' ? `НДС = сумма с налогом × ${v.rate} ÷ ${100+v.rate}.` : `НДС = сумма без налога × ${v.rate} ÷ 100.` };
    }
  },
  ip: {
    title:'Страховые взносы ИП',
    note:'Для ИП, который работал весь 2026 год в обычном порядке. Введите базу для дополнительного взноса по своему режиму.',
    fields:[num('base','Годовая база для взноса 1%, ₽','3 000 000')],
    calculate(v) {
      const extra = Math.min(321818, round(Math.max(0, v.base - 300000) * .01));
      return { rows:[line('Фиксированные взносы',57390),line('Часть базы сверх 300 000 ₽',Math.max(0,v.base-300000)),line('Дополнительный взнос 1%',extra),total('Взносы за себя',57390+extra)], note:'Максимум дополнительного взноса — 321 818 ₽. Расчёт за полный год без освобождений, взносов за работников и специальных правил.' };
    }
  }
};

if (typeof document !== 'undefined') {
  const form = document.querySelector('#tax-form');
  const mode = document.querySelector('#mode');
  const fields = document.querySelector('#scenario-fields');
  const alert = document.querySelector('#tax-error');
  const result = document.querySelector('#result');
  const empty = document.querySelector('#result-empty');
  const lines = document.querySelector('#result-lines');
  const note = document.querySelector('#result-note');
  let current = null;

  function clear() {
    current = null;
    result.hidden = true;
    empty.hidden = false;
    alert.hidden = true;
  }

  function build() {
    const scenario = modes[mode.value];
    document.querySelector('#mode-note').textContent = scenario.note;
    fields.replaceChildren();
    for (const field of scenario.fields) {
      const wrap = document.createElement('div');
      wrap.className = 'field';
      const label = document.createElement('label');
      label.htmlFor = field.id;
      label.textContent = field.label;
      const control = document.createElement(field.options ? 'select' : 'input');
      control.id = field.id;
      if (field.options) {
        for (const [value, name] of field.options) control.add(new Option(name, value));
      } else {
        control.inputMode = 'decimal';
        control.autocomplete = 'off';
        control.maxLength = 30;
        control.required = true;
        control.setAttribute('aria-describedby', 'tax-error');
      }
      control.value = field.initial;
      wrap.append(label, control);
      fields.append(wrap);
    }
    clear();
  }

  const numberPattern = /^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[,.]\d{1,2})?$/u;
  form.addEventListener('submit', event => {
    event.preventDefault();
    clear();
    const scenario = modes[mode.value];
    const values = {};
    for (const field of scenario.fields) {
      const control = document.getElementById(field.id);
      control.removeAttribute('aria-invalid');
      const raw = control.value.trim();
      const value = Number(raw.replace(/\s/gu, '').replace(',', '.'));
      if (!field.options && (!numberPattern.test(raw) || value > field.max)) {
        control.setAttribute('aria-invalid','true');
        alert.textContent = `Проверьте поле «${field.label}». Допустимо число от 0 до ${field.max.toLocaleString('ru-RU')} с двумя знаками после запятой.`;
        alert.hidden = false;
        control.focus();
        return;
      }
      values[field.id] = field.options && field.id === 'direction' ? raw : value;
    }
    try {
      current = scenario.calculate(values);
      lines.replaceChildren();
      for (const [label, value, key] of current.rows) {
        const row = document.createElement('div');
        const term = document.createElement('dt');
        const description = document.createElement('dd');
        term.textContent = label;
        description.textContent = value;
        if (key) row.className = 'key';
        row.append(term, description);
        lines.append(row);
      }
      note.textContent = current.note;
      result.hidden = false;
      empty.hidden = true;
    } catch (error) {
      alert.textContent = error.message;
      alert.hidden = false;
    }
  });
  form.addEventListener('input', event => {
    if (event.target !== mode) {
      event.target.removeAttribute('aria-invalid');
      clear();
    }
  });
  mode.addEventListener('change', build);
  document.querySelector('#reset').addEventListener('click', build);
  document.querySelector('#example').addEventListener('click', () => {
    for (const field of modes[mode.value].fields) document.getElementById(field.id).value = field.sample;
    form.requestSubmit();
  });
  document.querySelector('#export').addEventListener('click', () => {
    if (!current) return;
    const scenario = modes[mode.value];
    const safe = value => '"' + String(value).replaceAll('"','""') + '"';
    const inputRows = scenario.fields.map(field => {
      const control = document.getElementById(field.id);
      return [field.label, field.options ? control.selectedOptions[0].textContent : control.value];
    });
    const data = [['Налогофф', scenario.title + ' — 2026'], ['Исходные данные','Значение'], ...inputRows, ['Результат','Значение'], ...current.rows.map(row => row.slice(0,2)), ['Примечание',current.note]];
    const file = new Blob(['\ufeff' + data.map(row => row.map(safe).join(';')).join('\r\n')], {type:'text/csv;charset=utf-8'});
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nalogoff-${mode.value}-2026.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  build();
}
