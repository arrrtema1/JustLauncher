const grid = document.getElementById('profiles-grid');
const emptyState = document.getElementById('empty-state');
const dialog = document.getElementById('create-dialog');
const statusMessage = document.getElementById('status-message');
const versionSelect = document.getElementById('game-version');
const versionStatus = document.getElementById('version-status');
const retryVersionsButton = document.getElementById('retry-versions');
const submitCreateButton = document.getElementById('submit-create');
let profiles = [];
let selectedProfileId = null;
let versionsLoaded = false;
let versionsLoading = false;
let versionTypes = { snapshot: false, old_beta: false, old_alpha: false };

const eraForVersion = (version) => {
  const major = Number(version.split('.')[1]);
  if (major === 16) return ['nether', 'NETHER UPDATE'];
  if (major === 13) return ['aquatic', 'UPDATE AQUATIC'];
  if (major === 15) return ['bees', 'BUZZY BEES'];
  if (major === 20) return ['cherry', 'TRAILS & TALES'];
  if (major >= 17 && major <= 19) return ['caves', 'CAVES & CLIFFS'];
  if (major <= 12) return ['classic', 'CLASSIC ERA'];
  return ['classic', 'MINECRAFT'];
};

const loaderName = (loader) => ({ vanilla: 'Vanilla', forge: 'Forge', fabric: 'Fabric' })[loader] || loader;

function showStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.style.color = isError ? '#F16B73' : '';
}

function renderProfiles() {
  grid.innerHTML = '';
  document.getElementById('profile-count').textContent = profiles.length;
  emptyState.classList.toggle('hidden', profiles.length > 0);

  for (const profile of profiles) {
    const [era, label] = eraForVersion(profile.gameVersion);
    const card = document.createElement('article');
    card.className = 'profile-card' + (profile.id === selectedProfileId ? ' selected' : '');
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', 'Выбрать профиль ' + profile.name);

    const art = document.createElement('div');
    art.className = 'profile-art';
    art.dataset.era = era;
    const artLabel = document.createElement('span');
    artLabel.className = 'profile-art-label';
    artLabel.textContent = label;
    const type = document.createElement('span');
    type.className = 'profile-type';
    type.textContent = loaderName(profile.loader);
    art.append(artLabel, type);

    const info = document.createElement('div');
    info.className = 'profile-info';
    const titleRow = document.createElement('div');
    titleRow.className = 'profile-title-row';
    const title = document.createElement('h3');
    title.textContent = profile.name;
    const menu = document.createElement('button');
    menu.className = 'profile-menu';
    menu.type = 'button';
    menu.textContent = '⋯';
    menu.title = 'Меню профиля пока недоступно';
    menu.setAttribute('aria-label', 'Меню профиля пока недоступно');
    menu.disabled = true;
    titleRow.append(title, menu);
    const version = document.createElement('div');
    version.className = 'profile-version';
    version.textContent = 'Minecraft ' + profile.gameVersion;
    const state = document.createElement('div');
    state.className = 'profile-state';
    state.textContent = profile.installed ? 'Установлен' : 'Будет установлен при первом запуске';
    info.append(titleRow, version, state);
    card.append(art, info);
    card.addEventListener('click', () => selectProfile(profile.id));
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectProfile(profile.id);
      }
    });
    grid.append(card);
  }

  const selected = profiles.find(profile => profile.id === selectedProfileId);
  document.getElementById('selected-name').textContent = selected ? selected.name + ' · ' + selected.gameVersion : 'Не выбран';
  document.getElementById('launch-button').disabled = !selected;
}

async function refreshProfiles() {
  const data = await window.electronAPI.listProfiles();
  profiles = data.profiles || [];
  selectedProfileId = data.settings?.selectedProfileId || null;
  if (selectedProfileId && !profiles.some(profile => profile.id === selectedProfileId)) selectedProfileId = null;
  renderProfiles();
}

async function selectProfile(id) {
  try {
    await window.electronAPI.selectProfile(id);
    selectedProfileId = id;
    renderProfiles();
    showStatus('');
  } catch (error) {
    showStatus(error.message, true);
  }
}

async function loadMinecraftVersions(forceRefresh = false) {
  if (versionsLoading || (versionsLoaded && !forceRefresh)) return;
  versionsLoading = true;
  versionSelect.disabled = true;
  submitCreateButton.disabled = true;
  retryVersionsButton.classList.add('hidden');
  versionStatus.textContent = 'Загружаем версии с официального сервера Minecraft…';

  try {
    const versions = await window.electronAPI.getMinecraftVersions(forceRefresh);
    const showExtras = versionTypes.snapshot || versionTypes.old_beta || versionTypes.old_alpha;
    const groups = [
      ['release', 'Release', true],
      ['snapshot', 'Snapshot', versionTypes.snapshot],
      ['old_beta', 'Old Beta', versionTypes.old_beta],
      ['old_alpha', 'Old Alpha', versionTypes.old_alpha]
    ];
    versionSelect.innerHTML = '';

    for (const [type, label, enabled] of groups) {
      if (!enabled) continue;
      const entries = versions.filter(version => version.type === type);
      if (!entries.length) continue;
      if (type === 'release' && !showExtras) {
        for (const version of entries) {
          const option = document.createElement('option');
          option.value = version.id;
          option.textContent = version.id;
          versionSelect.append(option);
        }
        continue;
      }
      const group = document.createElement('optgroup');
      group.label = label;
      for (const version of entries) {
        const option = document.createElement('option');
        option.value = version.id;
        option.textContent = version.id;
        group.append(option);
      }
      versionSelect.append(group);
    }

    if (!versionSelect.options.length) throw new Error('Официальный список версий оказался пустым.');
    versionsLoaded = true;
    versionSelect.disabled = false;
    submitCreateButton.disabled = false;
    versionStatus.textContent = 'Доступны все версии из официального манифеста Minecraft.';
  } catch (error) {
    versionSelect.innerHTML = '<option value="">Не удалось загрузить версии</option>';
    versionStatus.textContent = error.message || 'Не удалось получить список версий Minecraft.';
    retryVersionsButton.classList.remove('hidden');
  } finally {
    versionsLoading = false;
  }
}

function openDialog() {
  dialog.showModal();
  document.getElementById('profile-name').focus();
  loadMinecraftVersions();
}
function closeDialog() { dialog.close(); }

document.getElementById('open-create').addEventListener('click', openDialog);
document.getElementById('empty-create').addEventListener('click', openDialog);
document.getElementById('close-create').addEventListener('click', closeDialog);
document.getElementById('cancel-create').addEventListener('click', closeDialog);
retryVersionsButton.addEventListener('click', () => loadMinecraftVersions(true));

document.getElementById('create-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = document.getElementById('profile-name').value.trim();
  const gameVersion = versionSelect.value;
  const loader = document.querySelector('input[name="loader"]:checked').value;
  if (!gameVersion) {
    versionStatus.textContent = 'Сначала выбери версию Minecraft.';
    return;
  }
  try {
    const profile = await window.electronAPI.createProfile({ name, gameVersion, loader });
    selectedProfileId = profile.id;
    closeDialog();
    document.getElementById('profile-name').value = '';
    await refreshProfiles();
    showStatus('Профиль создан. Игровые файлы будут установлены при первом запуске.');
  } catch (error) {
    showStatus(error.message, true);
  }
});

document.getElementById('launch-button').addEventListener('click', async () => {
  if (!selectedProfileId) return;
  const result = await window.electronAPI.launchProfile(selectedProfileId);
  showStatus(result.message || 'Не удалось запустить профиль.', true);
});

(async () => {
  try {
    const settings = await window.electronAPI.getSettings();
    versionTypes = settings.versionTypes || versionTypes;
    document.documentElement.dataset.theme = settings.theme === 'system'
      ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : settings.theme;
    document.documentElement.style.setProperty('--accent', settings.accent || '#65D69A');
    await refreshProfiles();
  } catch (error) {
    showStatus('Не удалось загрузить профили: ' + error.message, true);
  }
})();
