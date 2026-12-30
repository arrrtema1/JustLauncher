const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { Launch, Mojang } = require('minecraft-java-core');

let mainWindow;
let activeLauncher = null;
let launchInProgress = false;

const getDataDirectory = () => app.getPath('userData');
const getMinecraftDirectory = () => path.join(getDataDirectory(), 'minecraft');
const getSettingsPath = () => path.join(getDataDirectory(), 'settings.json');

function readSettings() {
  try {
    const settings = JSON.parse(fs.readFileSync(getSettingsPath(), 'utf8'));
    return {
      username: typeof settings.username === 'string' ? settings.username : '',
      version: typeof settings.version === 'string' ? settings.version : '1.21.6',
      memory: typeof settings.memory === 'string' ? settings.memory : '4G'
    };
  } catch {
    return { username: '', version: '1.21.6', memory: '4G' };
  }
}

function writeSettings(settings) {
  fs.mkdirSync(getDataDirectory(), { recursive: true });
  fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), 'utf8');
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function validateLaunchOptions(options) {
  const username = String(options?.username ?? '').trim();
  const version = String(options?.version ?? '').trim();
  const memory = String(options?.memory ?? '4G').trim();

  if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) {
    throw new Error('Ник должен содержать от 3 до 16 символов: латинские буквы, цифры и _.');
  }

  if (!/^[0-9]+\.[0-9]+(?:\.[0-9]+)?$/.test(version)) {
    throw new Error('Некорректный номер версии Minecraft.');
  }

  if (!/^[1-9][0-9]?G$/.test(memory)) {
    throw new Error('Некорректный объём оперативной памяти.');
  }

  return { username, version, memory };
}

async function launchMinecraft(rawOptions) {
  if (launchInProgress) {
    throw new Error('Minecraft уже запускается или работает.');
  }

  const options = validateLaunchOptions(rawOptions);
  launchInProgress = true;

  try {
    writeSettings(options);
    const authenticator = await Mojang.login(options.username);

    if (authenticator.error) {
      throw new Error(authenticator.errorMessage || authenticator.error);
    }

    const launcher = new Launch();
    activeLauncher = launcher;

    launcher.on('progress', (downloaded, total, element) => {
      const percent = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;
      sendToRenderer('launcher-progress', {
        percent,
        element: typeof element === 'string' ? element : 'Файлы Minecraft'
      });
    });

    launcher.on('extract', (element) => {
      sendToRenderer('launcher-status', { message: 'Распаковка: ' + String(element) });
    });

    launcher.on('data', (line) => {
      sendToRenderer('launcher-log', { message: String(line) });
      if (String(line).includes('Launching with arguments')) {
        sendToRenderer('launcher-status', { message: 'Minecraft запускается…' });
      }
    });

    launcher.once('error', (error) => {
      const message = error?.error || error?.message || 'Неизвестная ошибка лаунчера.';
      sendToRenderer('launcher-status', { error: true, message: String(message) });
      launchInProgress = false;
      activeLauncher = null;
    });

    launcher.once('close', (code) => {
      sendToRenderer('launcher-status', {
        message: code === 0 ? 'Minecraft закрыт.' : `Minecraft завершился с кодом ${code}.`
      });
      launchInProgress = false;
      activeLauncher = null;
    });

    sendToRenderer('launcher-status', {
      message: `Подготовка Minecraft ${options.version}…`
    });

    launcher.Launch({
      path: getMinecraftDirectory(),
      version: options.version,
      authenticator,
      memory: { min: '1G', max: options.memory },
      java: { type: 'jre' },
      loader: { enable: false },
      downloadFileMultiple: 5,
      verify: true
    });

    return { success: true };
  } catch (error) {
    launchInProgress = false;
    activeLauncher = null;
    throw error;
  }
}

async function createWindow() {
  const iconPath = path.join(__dirname, '../public/assets/icon.ico');

  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    resizable: false,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.removeMenu();
  await mainWindow.loadFile(path.join(__dirname, '../pages/index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('get-settings', () => readSettings());

ipcMain.handle('save-settings', (event, settings) => {
  const validated = validateLaunchOptions(settings);
  writeSettings(validated);
  return { success: true };
});

ipcMain.handle('launch-game', async (event, options) => {
  try {
    return await launchMinecraft(options);
  } catch (error) {
    return { success: false, message: error.message };
  }
});

ipcMain.handle('open-external-link', async (event, url) => {
  try {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      throw new Error('Разрешены только HTTP- и HTTPS-ссылки.');
    }
    await shell.openExternal(parsed.toString());
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message };
  }
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});