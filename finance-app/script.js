const form = document.querySelector('#calculator');
const fields = [...form.querySelectorAll('input')];
const profitOutput = document.querySelector('#profit');
const marginOutput = document.querySelector('#margin');
const loss = document.querySelector('#loss');
const revenueTotal = document.querySelector('#revenue-total');
const costTotal = document.querySelector('#cost-total');
const revenueBar = document.querySelector('#revenue-bar');
const costBar = document.querySelector('#cost-bar');
const exampleButton = document.querySelector('#example');
const formatInteger = new Intl.NumberFormat('ru-RU');

// Разрешаем десятичную дробь и пробелы между тройками цифр.
const moneyPattern = /^(?:[0-9]+|[0-9]{1,3}(?:[ \u00a0\u202f][0-9]{3})+)(?:[,.][0-9]+)?$/u;

function errorFor(field, message) {
  const hint = document.getElementById(field.id + '-error');
  hint.textContent = message;
  hint.hidden = !message;

  if (message) {
    field.setAttribute('aria-invalid', 'true');
  } else {
    field.removeAttribute('aria-invalid');
  }
}

function readAmount(field) {
  const input = field.value.trim();
  if (!input) {
    errorFor(field, 'Введите сумму. Если её нет, укажите 0.');
    return null;
  }

  const normalized = input.replace(/[ \u00a0\u202f]/gu, '').replace(',', '.');
  if (!moneyPattern.test(input) || !Number.isFinite(Number(normalized))) {
    errorFor(field, 'Введите конечное неотрицательное число, например 12 500,50.');
    return null;
  }

  const [whole, fraction = ''] = normalized.split('.');
  const significantFraction = fraction.replace(/0+$/u, '');
  return {
    units: BigInt(whole + significantFraction),
    places: significantFraction.length,
  };
}

function roundedQuotient(numerator, denominator) {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

function absolute(value) {
  return value < 0n ? -value : value;
}

function rubles(amount, scale) {
  const cents = roundedQuotient(absolute(amount) * 100n, scale);
  const fraction = cents % 100n;
  const suffix = fraction ? ',' + fraction.toString().padStart(2, '0') : '';
  return (amount < 0n ? '−' : '') + formatInteger.format(cents / 100n) + suffix + ' ₽';
}

function marginPercent(profit, revenue) {
  if (revenue === 0n) {
    return 'Не определяется';
  }

  const tenths = roundedQuotient(absolute(profit) * 1000n, revenue);
  const sign = profit < 0n && tenths !== 0n ? '−' : '';
  return sign + formatInteger.format(tenths / 10n) + ',' + (tenths % 10n) + '%';
}

function chartWidth(value, maximum) {
  return maximum === 0n ? '0%' : Number(value * 10000n / maximum) / 100 + '%';
}

function clearResults() {
  for (const result of [profitOutput, marginOutput, revenueTotal, costTotal]) {
    result.textContent = '—';
  }
  loss.hidden = true;
  revenueBar.style.width = '0%';
  costBar.style.width = '0%';
}

form.addEventListener('submit', (event) => {
  event.preventDefault();

  for (const field of fields) {
    errorFor(field, '');
  }
  const amounts = fields.map(readAmount);
  const firstError = amounts.indexOf(null);

  if (firstError !== -1) {
    clearResults();
    fields[firstError].focus();
    return;
  }

  // Масштабируем суммы до общей дробной точности перед вычитанием.
  const places = Math.max(...amounts.map((amount) => amount.places));
  const scale = 10n ** BigInt(places);
  const [revenue, variable, fixed] = amounts.map((amount) => {
    return amount.units * 10n ** BigInt(places - amount.places);
  });
  const costs = variable + fixed;
  const profit = revenue - costs;
  const maximum = revenue > costs ? revenue : costs;

  profitOutput.textContent = rubles(profit, scale);
  marginOutput.textContent = marginPercent(profit, revenue);
  loss.hidden = profit >= 0n;
  revenueTotal.textContent = rubles(revenue, scale);
  costTotal.textContent = rubles(costs, scale);
  revenueBar.style.width = chartWidth(revenue, maximum);
  costBar.style.width = chartWidth(costs, maximum);
});

form.addEventListener('input', (event) => {
  errorFor(event.target, '');
  clearResults();
});

form.addEventListener('reset', () => {
  for (const field of fields) {
    errorFor(field, '');
  }
  clearResults();
  fields[0].focus();
});

exampleButton.addEventListener('click', () => {
  const sample = ['500 000', '300 000', '120 000'];
  fields.forEach((field, index) => {
    field.value = sample[index];
  });
  form.requestSubmit();
});

for (const button of form.querySelectorAll('button')) {
  button.disabled = false;
}
