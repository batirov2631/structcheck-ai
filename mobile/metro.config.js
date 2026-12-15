// Настройка сборщика Metro: стандартная от Expo + одна правка для веб-версии.
// pdf-lib внутри использует tslib 1.x; в браузере Metro берёт его файл modules/index.js
// («import tslib from '../tslib.js'»), и веб-версия падает с ошибкой
// «Cannot destructure property '__extends' of 'tslib.default'». Для веба подключаем
// ES-версию tslib (tslib.es6.js) — тот же код. На телефоне (Expo Go) ничего не меняется.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'tslib') {
    // Обычное разрешение даёт <tslib>/modules/index.js; рядом с папкой modules лежит tslib.es6.js.
    const entry = context.resolveRequest(context, moduleName, platform);
    const root = path.basename(path.dirname(entry.filePath)) === 'modules' ? path.dirname(path.dirname(entry.filePath)) : path.dirname(entry.filePath);
    return { type: 'sourceFile', filePath: path.join(root, 'tslib.es6.js') };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
