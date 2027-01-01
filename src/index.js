const { app, BrowserWindow, ipcMain, shell } = require('electron/main');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');

const DATA_DIR = () => path.join(app.getPath('userData'), 'justlauncher');
const PROFILES_DIR = () => path.join(DATA_DIR(), 'profiles');
const SETTINGS_FILE = () => path.join(DATA_DIR(), 'settings.json');
const VERSION_MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const VERSION_CACHE_TTL = 30 * 60 * 1000;

let minecraftVersionsCache = null;
let minecraftVersionsFetchedAt = 0;

const DEFAULT_SETTINGS = {
  theme: 'system',
  accent: '#65D69A',
  selectedProfileId: null,
  versionTypes: { snapshot: false, old_beta: false, old_alpha: false }
};

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

async function writeJson(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

async function getSettings() {
  return { ...DEFAULT_SETTINGS, ...await readJson(SETTINGS_FILE(), {}) };
}

async function getMinecraftVersions(forceRefresh = false) {
  const cacheIsFresh = minecraftVersionsCache && Date.now() - minecraftVersionsFetchedAt < VERSION_CACHE_TTL;
  if (cacheIsFresh && !forceRefresh) return minecraftVersionsCache;

  const response = await fetch(VERSION_MANIFEST_URL, {
    headers: { 'User-Agent': 'JustLauncher/1.0.0 (Minecraft version selector)' },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    throw new Error('Сервер Minecraft вернул HTTP ' + response.status);
  }

  const manifest = await response.json();
  if (!Array.isArray(manifest.versions)) {
    throw new Error('Получен некорректный манифест версий Minecraft.');
  }

  const supportedTypes = new Set(['release', 'snapshot', 'old_beta', 'old_alpha']);
  const versions = manifest.versions
    .filter(version => version && typeof version.id === 'string' && supportedTypes.has(version.type))
    .map(version => ({ id: version.id, type: version.type, releaseTime: version.releaseTime }))
    .sort((a, b) => new Date(b.releaseTime).getTime() - new Date(a.releaseTime).getTime());

  if (!versions.length) throw new Error('В манифесте не найдено ни одной версии Minecraft.');

  minecraftVersionsCache = versions;
  minecraftVersionsFetchedAt = Date.now();
  return versions;
}

async function getProfiles() {
  await fs.mkdir(PROFILES_DIR(), { recursive: true });
  const entries = await fs.readdir(PROFILES_DIR(), { withFileTypes: true });
  const profiles = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    try {
      profiles.push(await readJson(path.join(PROFILES_DIR(), entry.name), null));
    } catch (error) {
      console.error('Cannot read profile:', entry.name, error);
    }
  }
  return profiles.filter(Boolean).sort((a, b) => b.createdAt - a.createdAt);
}

function safeId(value) {
  return typeof value === 'string' && /^[a-f0-9-]{36}$/i.test(value);
}

async function createWindow() {
  let iconPath;
  switch (process.platform) {
    case 'win32':
      iconPath = path.join(__dirname, '../public/assets/icon.ico');
      break;
    case 'darwin':
      iconPath = path.join(__dirname, '../public/assets/icon.icns');
      break;
    default:
      iconPath = path.join(__dirname, '../public/assets/icon.png');
  }

  const win = new BrowserWindow({
    width: 1080,
    height: 760,
    minWidth: 820,
    minHeight: 620,
    backgroundColor: '#111311',
    autoHideMenuBar: true,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  await win.loadFile(path.join(__dirname, '../pages/index.html'));
}

ipcMain.handle('settings:get', async () => getSettings());

ipcMain.handle('settings:update', async (_event, patch) => {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new Error('Invalid settings payload');
  }

  const current = await getSettings();
  const next = { ...current };

  if (['light', 'dark', 'system'].includes(patch.theme)) next.theme = patch.theme;
  if (typeof patch.accent === 'string' && /^#[0-9a-f]{6}$/i.test(patch.accent)) {
    next.accent = patch.accent;
  }
  if (patch.versionTypes && typeof patch.versionTypes === 'object' && !Array.isArray(patch.versionTypes)) {
    next.versionTypes = {
      snapshot: typeof patch.versionTypes.snapshot === 'boolean' ? patch.versionTypes.snapshot : Boolean(current.versionTypes?.snapshot),
      old_beta: typeof patch.versionTypes.old_beta === 'boolean' ? patch.versionTypes.old_beta : Boolean(current.versionTypes?.old_beta),
      old_alpha: typeof patch.versionTypes.old_alpha === 'boolean' ? patch.versionTypes.old_alpha : Boolean(current.versionTypes?.old_alpha)
    };
  }

  await writeJson(SETTINGS_FILE(), next);
  return next;
});

ipcMain.handle('minecraft:versions', async (_event, forceRefresh = false) => {
  return getMinecraftVersions(Boolean(forceRefresh));
});

ipcMain.handle('profiles:list', async () => ({
  profiles: await getProfiles(),
  settings: await getSettings()
}));

ipcMain.handle('profiles:create', async (_event, input) => {
  const name = typeof input?.name === 'string' ? input.name.trim().slice(0, 40) : '';
  const gameVersion = typeof input?.gameVersion === 'string' ? input.gameVersion.trim() : '';
  const loader = input?.loader;

  if (!name) throw new Error('Введите название профиля');
  if (!/^\d+\.\d+(?:\.\d+)?$/.test(gameVersion) && !/^[\w.-]+$/.test(gameVersion)) {
    throw new Error('Некорректная версия Minecraft');
  }
  if (!['vanilla', 'forge', 'fabric'].includes(loader)) throw new Error('Некорректный тип установки');

  const id = crypto.randomUUID();
  const profile = {
    id,
    name,
    gameVersion,
    loader,
    loaderVersion: null,
    gameDir: path.join(PROFILES_DIR(), id, 'game'),
    installed: false,
    installState: 'not-installed',
    createdAt: Date.now()
  };

  await writeJson(path.join(PROFILES_DIR(), id + '.json'), profile);
  const settings = await getSettings();
  await writeJson(SETTINGS_FILE(), { ...settings, selectedProfileId: id });

  return profile;
});

ipcMain.handle('profiles:select', async (_event, id) => {
  if (!safeId(id)) throw new Error('Некорректный профиль');
  const profiles = await getProfiles();
  if (!profiles.some(profile => profile.id === id)) throw new Error('Профиль не найден');
  const settings = await getSettings();
  await writeJson(SETTINGS_FILE(), { ...settings, selectedProfileId: id });
  return { success: true };
});

ipcMain.handle('profiles:delete', async (_event, id) => {
  if (!safeId(id)) throw new Error('Некорректный профиль');
  const filePath = path.join(PROFILES_DIR(), id + '.json');
  await fs.rm(filePath, { force: true });
  const settings = await getSettings();
  if (settings.selectedProfileId === id) {
    await writeJson(SETTINGS_FILE(), { ...settings, selectedProfileId: null });
  }
  return { success: true };
});

ipcMain.handle('profiles:launch', async (_event, id) => {
  if (!safeId(id)) throw new Error('Некорректный профиль');
  const profile = (await getProfiles()).find(item => item.id === id);
  if (!profile) throw new Error('Профиль не найден');

  if (!profile.installed) {
    return {
      success: false,
      code: 'INSTALL_REQUIRED',
      message: 'При первом запуске нужно будет скачать Minecraft и необходимые файлы загрузчика. Установщик ещё не подключён.'
    };
  }

  return {
    success: false,
    code: 'LAUNCHER_NOT_IMPLEMENTED',
    message: 'Модуль запуска Minecraft ещё не подключён.'
  };
});

ipcMain.handle('open-external-link', async (_event, url) => {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
    return { success: false, message: 'Недопустимый URL' };
  }
  try {
    await shell.openExternal(url);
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
