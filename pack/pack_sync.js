// Копирует игровые файлы из корня репозитория в упаковочные проекты (pack/electron/game, pack/android/www).
// Модели: exe получает 4K-вариант (models-4k), apk — 2K-вариант (models-2k), если они есть; иначе базовые models/.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const KEYS = ['bmw', 'evo', 'subaru', 'audi', 'lancia'];

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

function copyModels(dst, variantDir) {
  const has = variantDir && KEYS.every((k) => fs.existsSync(path.join(variantDir, k + '.js')));
  if (!has) {
    copyDir(path.join(ROOT, 'models'), dst);
    console.log('  models: base ->', path.relative(ROOT, dst));
    return;
  }
  fs.rmSync(dst, { recursive: true, force: true });
  fs.mkdirSync(dst, { recursive: true });
  let total = 0;
  for (const key of KEYS) {
    const f = path.join(variantDir, key + '.js');
    fs.copyFileSync(f, path.join(dst, key + '.js'));
    total += fs.statSync(f).size;
  }
  console.log('  models:', path.basename(variantDir), '->', path.relative(ROOT, dst), (total / 1048576).toFixed(1) + ' MB');
}

function copyRuntime(dst, withIndex, variantDir) {
  fs.rmSync(dst, { recursive: true, force: true });
  fs.mkdirSync(dst, { recursive: true });
  const html = path.join(dst, 'minus-34.html');
  fs.copyFileSync(path.join(ROOT, 'minus-34.html'), html);
  if (withIndex) fs.copyFileSync(html, path.join(dst, 'index.html'));
  fs.copyFileSync(path.join(ROOT, 'server.js'), path.join(dst, 'server.js'));
  copyDir(path.join(ROOT, 'assets'), path.join(dst, 'assets'));
  copyDir(path.join(ROOT, 'mods'), path.join(dst, 'mods'));
  copyModels(path.join(dst, 'models'), variantDir);
}

copyRuntime(path.join(__dirname, 'electron', 'game'), false, path.join(ROOT, 'models-4k'));
copyRuntime(path.join(__dirname, 'android', 'www'), true, path.join(ROOT, 'models-2k'));
console.log('pack_sync OK');
