# Testora

Свои тесты, разделы и работа над ошибками. Одно веб-приложение для iPhone и Windows, работает без интернета.

- `npm test`: проверки разбора файлов, прогресса и сессий.
- `npm start`: запуск на http://localhost:8080.
- `npm install && npm run build`: собирает `dist/Testora.html`, один файл, который открывается двойным щелчком в Chrome или Edge.

**Публикация.** Нужен любой хостинг с HTTPS. Загружаются `index.html`, `styles.css`, `fonts.css`, `sw.js`, `manifest.webmanifest`, `js/`, `fonts/`, `icons/`, `vendor/`. При каждом обновлении увеличь `VERSION` в `sw.js`.

**Требования:** Safari 16.4 или новее, Chrome или Edge. Шрифт Manrope, лицензия OFL (`fonts/OFL.txt`).

**Импорт:** Word, PDF, Excel, CSV, TXT, фото. Чтение PDF (pdf.js, Apache 2.0) и распознавание текста (Tesseract, Apache 2.0) лежат в `vendor/` и загружаются при первом использовании. Значки: Lucide (ISC).

Несколько файлов сразу: каждый становится тестом, раздел подбирается по имени файла и вопросам (`js/sort.js`), всё проверяется в одном списке (`js/batch.js`).
