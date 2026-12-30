const statusElement = () => document.querySelector('.status');

function setStatus(message, isError = false) {
  const status = statusElement();
  if (!status) return;
  status.textContent = message;
  status.style.color = isError ? '#f44336' : '#4CAF50';
  status.classList.remove('hidden');
}

function getLaunchOptions() {
  return {
    version: document.querySelector('#version')?.value,
    username: document.querySelector('#username')?.value,
    memory: '4G'
  };
}

async function launchGame() {
  const options = getLaunchOptions();
  setStatus('Проверка настроек…');

  try {
    const result = await window.electronAPI.launchGame(options);
    if (!result.success) {
      setStatus(result.message || 'Не удалось запустить Minecraft.', true);
    }
  } catch (error) {
    setStatus(error.message || 'Ошибка запуска Minecraft.', true);
  }
}

async function openInBrowser(url) {
  const result = await window.electronAPI.openExternalLink(url);
  if (!result.success) setStatus(result.message, true);
}

function navigate(page) {
  window.location.href = page;
}

document.addEventListener('DOMContentLoaded', async () => {
  const settings = await window.electronAPI.getSettings();
  const username = document.querySelector('#username');
  const version = document.querySelector('#version');

  if (username) username.value = settings.username || '';
  if (version && [...version.options].some(option => option.value === settings.version)) {
    version.value = settings.version;
  }

  document.querySelector('#play')?.addEventListener('click', launchGame);
  document.querySelector('#install')?.addEventListener('click', launchGame);
  document.querySelector('#mods')?.addEventListener('click', () => navigate('mods.html'));
  document.querySelector('#settings')?.addEventListener('click', () => navigate('settings.html'));

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-external]');
    if (link) {
      event.preventDefault();
      openInBrowser(link.href);
    }
  });
});

window.electronAPI.onProgress(({ percent, element }) => {
  setStatus(`Загрузка Minecraft: ${percent}% · ${element}`);
});

window.electronAPI.onStatus(({ message, error }) => {
  setStatus(message, Boolean(error));
});

window.electronAPI.onLog(({ message }) => {
  console.log('[Minecraft]', message);
});