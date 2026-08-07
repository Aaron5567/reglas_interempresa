# Portal Interempresa

Aplicación construida con Angular 22.1 y autenticación JWT contra el backend de Reglas Interempresa. No es necesario instalar Node.js, Angular CLI ni npm en la máquina: desarrollo y compilación se ejecutan con Docker.

## Desarrollo con Docker

Desde la carpeta del frontend:

```bash
cd "/Users/aaronalba/Proyect/Reglas Interempresa"
docker compose up --build app-dev
```

Abrir [http://localhost:4200](http://localhost:4200). Los cambios realizados en `src/` se reflejan automáticamente.

## Generar el dist de producción

Ejecutar desde la carpeta del frontend:

```bash
cd "/Users/aaronalba/Proyect/Reglas Interempresa"
docker compose run --rm app-dev npm run build:production
```

El resultado se genera en:

```text
dist/portal-interempresa/browser/
```

La configuración de producción en `angular.json` ya establece:

```json
"baseHref": "/interempresa/"
```

Por esta razón no es necesario agregar `--base-href` manualmente. Los archivos JavaScript, CSS e `index.html` se generarán preparados para publicarse bajo `/interempresa/`.

## Publicar el dist dentro del backend

Copiar el contenido de:

```text
/Users/aaronalba/Proyect/Reglas Interempresa/dist/portal-interempresa/browser/
```

dentro de:

```text
/Volumes/Recibo Rs/app/interempresa/browser/
```

La estructura esperada es:

```text
app/
└── interempresa/
    └── browser/
        ├── index.html
        ├── main-XXXXXXXX.js
        ├── styles-XXXXXXXX.css
        └── chunk-XXXXXXXX.js
```

Al publicar una versión nueva, reemplazar el contenido anterior de `app/interempresa/browser` por el contenido del nuevo build. No copiar la carpeta completa `dist`; solamente el contenido de `browser`.

## Configuración de Express

En `app/index.js`, registrar la API antes del frontend y mantener la aplicación estática antes de `app.listen()`:

```javascript
app.use('/apirs/operaciones', require('../app/router/auth'));

const interempresaPath = path.join(
  __dirname,
  'interempresa',
  'browser'
);

app.use(
  '/interempresa',
  express.static(interempresaPath)
);

app.get(['/interempresa', '/interempresa/*'], (req, res) => {
  res.sendFile(path.join(interempresaPath, 'index.html'));
});
```

El `app.get` final funciona como fallback de Angular y permite abrir o recargar rutas como `/interempresa/login`, `/interempresa/perfil` y `/interempresa/configuraciones` sin obtener un error 404.

## URL en el servidor interno

Con Express ejecutándose en el puerto `3009`:

- Login: [http://192.168.77.184:3009/interempresa/login](http://192.168.77.184:3009/interempresa/login)
- Dashboard: [http://192.168.77.184:3009/interempresa/dashboard](http://192.168.77.184:3009/interempresa/dashboard)
- Configuraciones: [http://192.168.77.184:3009/interempresa/configuraciones](http://192.168.77.184:3009/interempresa/configuraciones)
- Perfil: [http://192.168.77.184:3009/interempresa/perfil](http://192.168.77.184:3009/interempresa/perfil)

Si solamente se reemplazan archivos del build, normalmente basta con hacer una recarga completa del navegador (`Ctrl + Shift + R`). Si se modifica `app/index.js`, se debe reiniciar el proceso de Node/Express.

## Probar la imagen de producción con Nginx

Para probar localmente la imagen final incluida en el proyecto:

```bash
docker compose --profile production up --build app-prod
```

Esta imagen sobrescribe el `base-href` a `/` porque Nginx sirve la aplicación desde la raíz. Abrir [http://localhost:8080](http://localhost:8080).

## Detener los contenedores

```bash
docker compose --profile production down
```
