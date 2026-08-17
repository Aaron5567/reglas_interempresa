# Portal Interempresa

Aplicación de acceso y dashboard construida con Angular 22.1 estable. No requiere instalar Node.js ni Angular CLI localmente; todo se ejecuta con Docker.

## Desarrollo

```bash
docker compose up --build app-dev
```

Abrir [http://localhost:4200](http://localhost:4200). Los cambios en `src/` se reflejan automáticamente.

## Producción

```bash
docker compose --profile production up --build app-prod
```

## Archivo destribución Dist

```bash
docker compose run --rm app-dev npm run build:production
```


Abrir [http://localhost:8080](http://localhost:8080).

## Acceso de demostración

- Correo: `admin@interempresa.com`
- Contraseña: `Admin123*`

La autenticación actual es una demostración del flujo visual y utiliza almacenamiento local. Para un sistema real, debe conectarse a un backend que valide las credenciales y emita una sesión segura.

## Detener los contenedores

```bash
docker compose --profile production down
```
