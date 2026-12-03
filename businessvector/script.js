const form = document.querySelector('#demo-form');

if (form) {
  const button = form.querySelector('button');
  const status = form.querySelector('[role="status"]');
  const textFields = form.querySelectorAll('input, textarea');

  for (const field of textFields) {
    field.addEventListener('input', () => {
      field.setCustomValidity('');
      status.textContent = '';
    });
  }

  form.addEventListener('input', () => {
    status.textContent = '';
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    for (const field of textFields) {
      if (!field.value.trim()) {
        field.setCustomValidity('Введите хотя бы один символ.');
        field.reportValidity();
        return;
      }
    }

    status.textContent = 'Поля заполнены. Демонстрационная форма — данные не отправляются.';
  });

  button.disabled = false;
}
