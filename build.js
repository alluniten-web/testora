// Собирает всё приложение в один файл dist/Testora.html: его можно открыть двойным щелчком.
import fs from 'node:fs';
import { build } from 'esbuild';
const b64 = (f) => fs.readFileSync(f).toString('base64');
const js = (await build({ entryPoints: ['js/app.js'], bundle: true, minify: true, format: 'esm', target: 'safari16.4', charset: 'utf8', write: false })).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = (fs.readFileSync('fonts.css', 'utf8') + fs.readFileSync('styles.css', 'utf8')).replace(/url\((fonts\/[^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${b64(f)})`);
const html = fs.readFileSync('index.html', 'utf8')
  .replace(/<link rel="(?:manifest|apple-touch-icon|stylesheet)"[^>]*>\n/g, '')
  .replace('icons/icon-192.png', () => `data:image/png;base64,${b64('icons/icon-192.png')}`)
  .replace('</head>', () => `<style>${css}</style>\n</head>`)
  .replace('<script type="module" src="js/app.js"></script>', () => `<script type="module">${js}</script>`);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/Testora.html', html);
console.log('dist/Testora.html', Math.round(html.length / 1024), 'КБ');
