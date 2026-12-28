# Testora

Свои тесты, разделы и работа над ошибками. Одно веб-приложение для iPhone и Windows, работает без интернета.

- `npm test`: проверки разбора файлов, прогресса и сессий.
- `npm start`: запуск на http://localhost:8080.
- `npm install && npm run build`: собирает `dist/Testora.html`, один файл, который открывается двойным щелчком в Chrome или Edge.

**Публикация.** Нужен любой хостинг с HTTPS. Загружаются `index.html`, `styles.css`, `fonts.css`, `sw.js`, `manifest.webmanifest`, `js/`, `fonts/`, `icons/`. При каждом обновлении увеличь `VERSION` в `sw.js`.

**Требования:** Safari 16.4 или новее, Chrome или Edge. Шрифт Golos Text, лицензия OFL (`fonts/OFL.txt`).
