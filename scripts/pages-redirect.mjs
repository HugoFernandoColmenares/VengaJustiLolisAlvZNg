// GitHub Pages deja de ser el sitio público: redirige cada ruta vieja a Firebase Hosting.
import { mkdirSync, writeFileSync } from 'node:fs';

const dir = 'dist/pages-redirect';
const html = `<!doctype html>
<html lang="es-CO">
<head>
  <meta charset="utf-8">
  <title>VengaJustiLolis Alv Z</title>
  <link rel="canonical" href="https://vengajustilolisalvz.web.app/">
  <script>
    const prefix = '/VengaJustiLolisAlvZNg';
    const path = location.pathname.startsWith(prefix)
      ? (location.pathname.slice(prefix.length) || '/')
      : '/';
    location.replace('https://vengajustilolisalvz.web.app' + path + location.search + location.hash);
  </script>
  <meta http-equiv="refresh" content="0; url=https://vengajustilolisalvz.web.app/">
</head>
<body>
  <p>El sitio se mudó a <a href="https://vengajustilolisalvz.web.app/">vengajustilolisalvz.web.app</a>.</p>
</body>
</html>
`;

mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/index.html`, html);
writeFileSync(`${dir}/404.html`, html);
writeFileSync(`${dir}/.nojekyll`, '');
console.log('Redirección de GitHub Pages lista en dist/pages-redirect');
