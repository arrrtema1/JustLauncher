  async function startGame() {
  const command = 'calc';

  const status = document.querySelector('.status');
  status.textContent = 'Starting Minecraft...';

  try {
    const result = await window.electronAPI.startGame(command);
    if (result.success) {
      status.textContent = 'Minecraft started!';
    } else {
      status.textContent = 'Error: ' + result.message;
    }
  } catch (error) {
    status.textContent = 'Error: ' + error.message;
  }
}

// Функция для открытия ссылок в браузере
async function openInBrowser(url) {
  try {
    const result = await window.electronAPI.openExternalLink(url);
    if (!result.success) {
      console.error('Не удалось открыть ссылку:', result.message);
    }
  } catch (error) {
    console.error('Ошибка:', error);
  }
}

// Автоматическое открытие всех внешних ссылок
document.addEventListener('DOMContentLoaded', function() {
  // Обработчик для всех ссылок с атрибутом data-external
  document.addEventListener('click', function(e) {
    if (e.target.tagName === 'A' && e.target.hasAttribute('data-external')) {
      e.preventDefault();
      openInBrowser(e.target.href);
    }
  });

  // Или для всех ссылок, ведущих на http/https
  document.addEventListener('click', function(e) {
    if (e.target.tagName === 'A' && e.target.href.startsWith('http')) {
      e.preventDefault();
      openInBrowser(e.target.href);
    }
  });
});

function navigate (page) {
  window.location.href = page;
}

async function downloadMinecraft(versionId) {
  const status = document.querySelector('.status');

  if (status) {
    status.textContent = `Скачиваем Minecraft ${versionId}...`;
    status.classList.remove('hidden');
  }

  try {
    const result = await window.electronAPI.downloadVersion(versionId);

    if (status) {
      if (result.success) {
        status.textContent = `✅ ${result.message}`;
        status.style.color = '#4CAF50';
      } else {
        status.textContent = `❌ Ошибка: ${result.message}`;
        status.style.color = '#f44336';
      }

      // Автоскрытие через 5 секунд
      setTimeout(() => {
        if (status) status.classList.add('hidden');
      }, 5000);
    }

  } catch (error) {
    if (status) {
      status.textContent = `❌ Ошибка: ${error.message}`;
      status.style.color = '#f44336';
    }
  }
}