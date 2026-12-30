const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Launch } = require('minecraft-java-core');

app.setName('JustLauncher');

let mainWindow;
let activeLauncher = null;
let launchInProgress = false;

const getDataDirectory = () => app.getPath('userData');
const getMinecraftDirectory = () => path.join(getDataDirectory(), 'minecraft');
const getLogsDirectory = () => path.join(getDataDirectory(), 'logs');
const getLogFile = () => path.join(getLogsDirectory(), 'launcher.log');
const getSettingsPath = () => path.join(getDataDirectory(), 'settings.json');

function log(level, message, details) {
  const timestamp = new Date().toISOString();
  let line = `[${timestamp}] [${level}] ${message}`;

  if (details !== undefined) {
    if (details instanceof Error) {
      line += `\n${details.stack || details.message}`;
    } else if (typeof details === 'string') {
      line += `\n${details}`;
    } else {
      try {
        line += `\n${JSON.stringify(details, null, 2)}`;
      } catch {
        line += `\n[Не удалось сериализовать данные]`;
      }
    }
  }

  try {
    fs.mkdirSync(getLogsDirectory(), { recursive: true });
    fs.appendFileSync(getLogFile(), line + '\n', 'utf8');
  } catch (error) {
    console.error('Не удалось записать лог JustLauncher:', error);
  }

  if (level === 'ERROR') console.error(line);
  else console.log(line);
}

function isVersionInstalled(version) {
  const versionDirectory = path.join(getMinecraftDirectory(), 'versions', version);
  const versionJson = path.join(versionDirectory, `${version}.json`);
  const versionJar = path.join(versionDirectory, `${version}.jar`);
  const result = {
    versionDirectory,
    versionJson,
    versionJar,
    jsonExists: fs.existsSync(versionJson),
    jarExists: fs.existsSync(versionJar)
  };
  log('INFO', 'Проверка установленной версии', result);
  return result.jsonExists && result.jarExists;
}

function readSettings() {
  try {
    const settings = JSON.parse(fs.readFileSync(getSettingsPath(), 'utf8'));
    log('INFO', 'Настройки прочитаны', { path: getSettingsPath() });
    return {
      username: typeof settings.username === 'string' ? settings.username : '',
      version: typeof settings.version === 'string' ? settings.version : '1.21.6',
      memory: typeof settings.memory === 'string' ? settings.memory : '4G'
    };
  } catch (error) {
    log('WARN', 'Не удалось прочитать настройки; используются значения по умолчанию', error);
    return { username: '', version: '1.21.6', memory: '4G' };
  }
}

function writeSettings(settings) {
  fs.mkdirSync(getDataDirectory(), { recursive: true });
  fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), 'utf8');
  log('INFO', 'Настройки сохранены', { path: getSettingsPath(), settings });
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
  log('INFO', 'Получен запрос на запуск Minecraft', {
    rawOptions,
    userData: getDataDirectory(),
    minecraftDirectory: getMinecraftDirectory()
  });

  if (launchInProgress) {
    log('WARN', 'Повторный запуск отклонён: предыдущий запуск ещё активен');
    throw new Error('Minecraft уже запускается или работает.');
  }

  const options = validateLaunchOptions(rawOptions);
  launchInProgress = true;

  try {
    writeSettings(options);

    const uuidBytes = crypto
      .createHash('md5')
      .update(`OfflinePlayer:${options.username}`, 'utf8')
      .digest();
    uuidBytes[6] = (uuidBytes[6] & 0x0f) | 0x30;
    uuidBytes[8] = (uuidBytes[8] & 0x3f) | 0x80;
    const offlineUuid = uuidBytes.toString('hex');

    const authenticator = {
      access_token: offlineUuid,
      client_token: offlineUuid,
      uuid: offlineUuid,
      name: options.username,
      user_properties: '{}',
      meta: { online: false, type: 'Mojang' }
    };

    const launcher = new Launch();
    activeLauncher = launcher;

    launcher.on('progress', (downloaded, total, element) => {
      const percent = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;
      log('DOWNLOAD', `Прогресс загрузки: ${percent}%`, { downloaded, total, element });
      sendToRenderer('launcher-progress', {
        percent,
        element: typeof element === 'string' ? element : 'Файлы Minecraft'
      });
    });

    launcher.on('extract', (element) => {
      log('INFO', 'Распаковка файла', element);
      sendToRenderer('launcher-status', { message: 'Распаковка: ' + String(element) });
    });

    launcher.on('data', (data) => {
      const line = String(data);
      log('MINECRAFT', line);
      sendToRenderer('launcher-log', { message: line });

      if (line.includes('Launching with arguments')) {
        sendToRenderer('launcher-status', { message: 'Minecraft запускается…' });
      }
    });

    launcher.on('error', (error) => {
      log('ERROR', 'Событие ошибки minecraft-java-core', error);
      const message = error?.error || error?.message || String(error) || 'Неизвестная ошибка лаунчера.';
      sendToRenderer('launcher-status', { error: true, message: String(message) });
      launchInProgress = false;
      activeLauncher = null;
    });

    launcher.on('close', (code) => {
      log('INFO', 'Процесс Minecraft завершился', { code });
      sendToRenderer('launcher-status', {
        message: code === 0 ? 'Minecraft закрыт.' : `Minecraft завершился с кодом ${code}.`
      });
      launchInProgress = false;
      activeLauncher = null;
    });

    const versionInstalled = isVersionInstalled(options.version);
    sendToRenderer('launcher-status', {
      message: versionInstalled
        ? `Minecraft ${options.version} найден. Проверка файлов и подготовка запуска…`
        : `Minecraft ${options.version} не установлен. Скачивание файлов…`
    });

    const launchOptions = {
      path: getMinecraftDirectory(),
      version: options.version,
      authenticator,
      memory: { min: '1G', max: options.memory },
      java: { type: 'jre' },
      loader: { enable: false },
      downloadFileMultiple: 5,
      // minecraft-java-core удаляет все файлы игровой папки, не входящие в bundle,
      // если verify=true. Эти файлы и каталоги принадлежат пользователю.
      ignored: [
        'options.txt',
        'options.txt_old',
        'optionsof.txt',
        'optionsshaders.txt',
        'optionsvivecraft.txt',
        'servers.dat',
        'servers.dat_old',
        'saves',
        'resourcepacks',
        'shaderpacks',
        'screenshots',
        'server-resource-packs',
        'logs',
        'crash-reports',
        'config',
        'mods',
        'launcher_profiles.json',
        'launcher_profiles_microsoft_store.json',
        '.fabric'
      ],
      verify: true
    };

    log('INFO', 'Передача параметров в minecraft-java-core', {
      path: launchOptions.path,
      version: launchOptions.version,
      memory: launchOptions.memory,
      java: launchOptions.java,
      loader: launchOptions.loader,
      verify: launchOptions.verify,
      ignored: launchOptions.ignored,
      expectedGameDirectory: getMinecraftDirectory()
    });

    const result = launcher.Launch(launchOptions);
    log('INFO', 'Метод Launch() вызван', {
      returned: result === undefined ? 'undefined' : typeof result
    });

    return { success: true };
  } catch (error) {
    log('ERROR', 'Ошибка при подготовке запуска Minecraft', error);
    launchInProgress = false;
    activeLauncher = null;
    throw error;
  }
}

async function createWindow() {
  const iconPath = path.join(__dirname, '../public/assets/icon.ico');
  log('INFO', 'Создание окна лаунчера', { iconPath });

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

  mainWindow.webContents.on('did-fail-load', (_event, code, description, url) => {
    log('ERROR', 'Не удалось загрузить интерфейс', { code, description, url });
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    log('ERROR', 'Процесс интерфейса завершился аварийно', details);
  });

  mainWindow.removeMenu();
  await mainWindow.loadFile(path.join(__dirname, '../pages/index.html'));
  log('INFO', 'Интерфейс лаунчера загружен');

  mainWindow.on('closed', () => {
    log('INFO', 'Окно лаунчера закрыто');
    mainWindow = null;
  });
}

ipcMain.handle('get-settings', () => readSettings());

ipcMain.handle('save-settings', (event, settings) => {
  const validated = validateLaunchOptions(settings);
  writeSettings(validated);
  return { success: true };
});

ipcMain.handle('launch-game', async (_event, options) => {
  try {
    return await launchMinecraft(options);
  } catch (error) {
    log('ERROR', 'IPC launch-game вернул ошибку', error);
    return { success: false, message: error.message };
  }
});

ipcMain.handle('get-log-path', () => getLogFile());

ipcMain.handle('open-log-folder', async () => {
  fs.mkdirSync(getLogsDirectory(), { recursive: true });
  const error = await shell.openPath(getLogsDirectory());
  if (error) {
    log('ERROR', 'Не удалось открыть папку логов', error);
    return { success: false, message: error };
  }
  return { success: true };
});

ipcMain.handle('open-external-link', async (_event, url) => {
  try {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      throw new Error('Разрешены только HTTP- и HTTPS-ссылки.');
    }
    await shell.openExternal(parsed.toString());
    return { success: true };
  } catch (error) {
    log('ERROR', 'Не удалось открыть внешнюю ссылку', error);
    return { success: false, message: error.message };
  }
});

process.on('uncaughtException', (error) => {
  log('FATAL', 'Необработанное исключение главного процесса', error);
});

process.on('unhandledRejection', (reason) => {
  log('FATAL', 'Необработанное отклонение Promise', reason instanceof Error ? reason : String(reason));
});

app.whenReady().then(async () => {
  log('INFO', 'JustLauncher запущен', {
    appVersion: app.getVersion(),
    electron: process.versions.electron,
    node: process.versions.node,
    platform: process.platform,
    arch: process.arch,
    userData: getDataDirectory(),
    minecraftDirectory: getMinecraftDirectory(),
    logFile: getLogFile()
  });

  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}).catch((error) => {
  log('FATAL', 'Ошибка инициализации приложения', error);
});

app.on('window-all-closed', () => {
  log('INFO', 'Все окна закрыты');
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  log('INFO', 'JustLauncher завершает работу');
});
