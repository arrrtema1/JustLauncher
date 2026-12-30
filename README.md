# JustLauncher

A small Windows launcher for Minecraft Java Edition.

## Current scope

- Windows x64
- Vanilla Minecraft only
- Offline username login (single-player and offline-mode servers)
- Automatic Java runtime download selected for the Minecraft version
- Minecraft files and launcher settings stored under the Windows user data directory

Microsoft account authentication is not implemented yet. Offline mode cannot authenticate to online-mode servers or Minecraft Realms.

## Development

Requirements: Node.js 18 or newer and npm.

```bash
npm install
npm start
```

Create a Windows installer:

```bash
npm run build
```

The installer is written to `dist/`.

If dependencies have changed, run `npm install` to refresh `package-lock.json` before using `npm ci`.

## Data locations

The launcher uses Electron's `userData` directory, named `JustLauncher`:

- `minecraft/` — downloaded game versions, assets, libraries and Java runtimes
- `settings.json` — nickname, selected version and memory setting

## Third-party software

Minecraft installation and launching are handled by [minecraft-java-core](https://github.com/Luuxis/minecraft-java-core) by Luuxis. Its custom license is included with the npm package and must be retained. The license permits non-commercial use subject to its conditions; commercial use requires the author's written permission.

This project is not affiliated with or endorsed by Mojang or Microsoft.
