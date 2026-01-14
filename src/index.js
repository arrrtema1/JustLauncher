const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron/main');
const path = require('path')
const fs = require('fs')
const fetch = require('node-fetch')
const { exec } = require('child_process');

async function createWindow () {
  let iconPath;

  switch (process.platform) {
    case 'win32':
      iconPath = path.join(__dirname, '../', 'public', 'assets', 'icon.ico'); // Windows
      console.log("PC platform is Windows.")
      break;
    case 'darwin':
      iconPath = path.join(__dirname, '../', 'public', 'assets', 'icon.icns'); // macOS
      console.log("PC platform is MacOS.")
      break;
    default:
      iconPath = path.join(__dirname, '../', 'public', 'assets', 'icon.png'); // Linux
      console.log("PC platform is Linux.")
  }

  const win = new BrowserWindow({
    width: 800,
    height: 600,
    resizable: false,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  })

  win.removeMenu();

  await win.loadFile(path.join(__dirname, '../', 'pages', 'index.html')); // ок в asar
}

downloadVersion = async (url, filename) => {
  const appFolder = path.join(__dirname, 'downloads');

  if (!fs.existsSync(appFolder)) {
    fs.mkdirSync(appFolder, { recursive: true });
  }

  const filePath = path.join(appFolder, filename);

  try {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const buffer = await response.buffer();
    fs.writeFileSync(filePath, buffer);

    console.log('✅ Сохранено в:', filePath);
    return filePath;

  } catch (error) {
    console.error('❌ Ошибка скачивания:', error);
    throw error;
  }
}

ipcMain.handle('startGame', async (event, command) => {
  return new Promise((resolve) => {
    exec(command, (error, stdout, stderr) => {
      if (error) {
        resolve({ success: false, message: error.message });
      } else {
        resolve({ success: true, message: stdout || 'Команда выполнена' });
      }
    });
  });
});

// Обработчик для открытия ссылок в браузере
ipcMain.handle('open-external-link', async (event, url) => {
  try {
    await shell.openExternal(url);
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message };
  }
});

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
