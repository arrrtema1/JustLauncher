const status = document.getElementById('settings-status');
let settings = { theme: 'system', accent: '#65D69A' };

function applyTheme(theme) {
  const effective = theme === 'system'
    ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : theme;
  document.documentElement.dataset.theme = effective;
  document.querySelectorAll('[data-theme]').forEach(button => {
    button.classList.toggle('active', button.dataset.theme === theme);
  });
}
function applyAccent(accent) {
  document.documentElement.style.setProperty('--accent', accent);
  document.querySelectorAll('[data-accent]').forEach(button => {
    button.classList.toggle('active', button.dataset.accent.toLowerCase() === accent.toLowerCase());
  });
  document.getElementById('custom-accent').value = accent;
}
async function save(patch) {
  try {
    settings = await window.electronAPI.updateSettings(patch);
    applyTheme(settings.theme);
    applyAccent(settings.accent);
    status.textContent = 'Настройки сохранены.';
    status.style.color = '';
  } catch (error) {
    status.textContent = 'Не удалось сохранить настройки: ' + error.message;
    status.style.color = '#F16B73';
  }
}
document.getElementById('theme-options').addEventListener('click', event => {
  const button = event.target.closest('[data-theme]');
  if (button) save({ theme: button.dataset.theme });
});
document.querySelectorAll('[data-accent]').forEach(button => {
  button.addEventListener('click', () => save({ accent: button.dataset.accent }));
});
document.getElementById('custom-accent').addEventListener('input', event => {
  save({ accent: event.target.value });
});
(async () => {
  try {
    settings = await window.electronAPI.getSettings();
    applyTheme(settings.theme || 'system');
    applyAccent(settings.accent || '#65D69A');
  } catch (error) {
    status.textContent = 'Не удалось загрузить настройки: ' + error.message;
  }
})();
