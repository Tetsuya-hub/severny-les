// Копирует игровые файлы из корня репозитория в упаковочные проекты (pack/electron/game, pack/android/www).
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

function copyRuntime(dst, withIndex) {
  fs.rmSync(dst, { recursive: true, force: true });
  fs.mkdirSync(dst, { recursive: true });
  const html = path.join(dst, 'minus-34.html');
  fs.copyFileSync(path.join(ROOT, 'minus-34.html'), html);
  if (withIndex) fs.copyFileSync(html, path.join(dst, 'index.html'));
  fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(dst, 'server.js'));
  copyDir(path.join(ROOT, 'models'), path.join(dst, 'models'));
  copyDir(path.join(ROOT, 'mods'), path.join(dst, 'mods'));
}

copyRuntime(path.join(__dirname, 'electron', 'game'), false);
copyRuntime(path.join(__dirname, 'android', 'www'), true);
console.log('pack_sync OK');
