const { app, BrowserWindow, ipcMain, shell } = require('electron/main');
const path = require('node:path');
const { exec } = require('child_process');

async function createWindow () {
  let iconPath;

  switch (process.platform) {
    case 'win32':
      iconPath = path.join(__dirname, 'public', 'assets', 'icon.ico'); // Windows
      break;
    case 'darwin':
      iconPath = path.join(__dirname, 'public', 'assets', 'icon.icns'); // macOS
      break;
    default:
      iconPath = path.join(__dirname, 'public', 'assets', 'icon.png'); // Linux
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
  if (Number(process.env.DEBUG) === 1) win.webContents.openDevTools()

  await win.loadFile(path.join(__dirname, 'index.html')); // ок в asar

  // Убрал меню
  win.removeMenu()
  win.setTitle("JustLauncher · by Artem153");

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
