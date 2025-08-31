const { app, BrowserWindow } = require('electron/main')
const path = require('node:path')

function createWindow () {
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
      preload: path.join(__dirname, 'preload.js')
    }
  })

  win.loadFile('index.html')

  // Убрал меню File, Edit, View, Window, Help
  win.setMenu(null);
  win.setTitle("JustLauncher · by Artem153");
}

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
