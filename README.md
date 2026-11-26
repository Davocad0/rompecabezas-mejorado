
# SLIDE PUZZLE

SLIDE PUZZLE es un videojuego web de rompecabezas deslizante desarrollado con Vue 3, Phaser 3, Pinia y Supabase.

El objetivo es ordenar las piezas de una imagen realizando movimientos válidos hasta completar el rompecabezas.

El proyecto incluye autenticación de usuarios, partidas casuales y competitivas, clasificación de jugadores, monedas virtuales, imágenes desbloqueables y personalización de avatares.

## Tecnologías utilizadas

- Vue 3: interfaz de usuario.
- Vite: servidor de desarrollo y compilación.
- Phaser 3: motor del rompecabezas.
- Pinia: administración del estado.
- Vue Router: navegación.
- Supabase: autenticación y base de datos.
- Vitest: pruebas automatizadas.
- Vercel: alojamiento de la aplicación.

## Funcionalidades

### Sistema de juego

- Rompecabezas de 3x3 y 4x4.
- Movimientos mediante piezas deslizantes.
- Contador de movimientos.
- Cronómetro de partida.
- Detección de rompecabezas completado.
- Visualización de imágenes en las piezas.

### Modos de juego

**Modo casual**

Permite practicar y resolver rompecabezas sin afectar la clasificación competitiva.

**Modo competitivo**

Permite registrar resultados válidos, obtener puntuaciones y participar en las clasificaciones.

### Sistema de usuarios

- Registro e inicio de sesión.
- Autenticación mediante Supabase.
- Perfil personal.
- Información del jugador.

### Monedas y recompensas

- Monedas virtuales.
- Recompensas por partidas.
- Compra de imágenes.
- Desbloqueo de contenido.

### Personalización

- Avatares.
- Marcos de avatar.
- Compra y selección de elementos cosméticos.
- Visualización de la apariencia del jugador.

### Clasificación

- Ranking competitivo.
- Clasificaciones para tableros 3x3 y 4x4.
- Puntuaciones registradas en Supabase.

## Estructura del proyecto

```text
rompecabezas-deslizante/
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   │   ├── AvatarJugador.vue
│   │   └── SaldoMonedas.vue
│   ├── data/
│   │   └── puzzles.json
│   ├── events/
│   │   └── gameEvents.js
│   ├── lib/
│   │   └── supabaseClient.js
│   ├── router/
│   │   └── index.js
│   ├── scenes/
│   │   └── PuzzleScene.js
│   ├── services/
│   │   ├── cosmeticosService.js
│   │   ├── imagenesService.js
│   │   ├── monedasService.js
│   │   ├── perfilService.js
│   │   └── rankingService.js
│   ├── stores/
│   │   ├── authStore.js
│   │   ├── counter.js
│   │   └── gameStore.js
│   ├── utils/
│   │   ├── puntuacion.js
│   │   ├── puzzle.js
│   │   └── puzzle.test.js
│   ├── views/
│   │   ├── ColeccionView.vue
│   │   ├── GameView.vue
│   │   ├── LeaderboardView.vue
│   │   ├── LoginView.vue
│   │   ├── MenuView.vue
│   │   └── PerfilView.vue
│   ├── App.vue
│   └── main.js
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── vitest.config.js
└── vercel.json
```

## Requisitos

Antes de ejecutar el proyecto, instalar:

- Node.js
- npm
- Git
- Visual Studio Code (recomendado)

También se necesita acceso a un proyecto Supabase configurado.

## Instalación

### 1. Clonar el repositorio

```bash
git clone https://github.com/Josejustiniano26/rompecabezas-deslizante.git
```

### 2. Entrar a la carpeta

```bash
cd rompecabezas-deslizante
```

### 3. Instalar dependencias

```bash
npm install
```

### 4. Configurar variables de entorno

Crear un archivo `.env.local` en la raíz del proyecto.

Agregar:

```env
VITE_SUPABASE_URL=URL_DEL_PROYECTO
VITE_SUPABASE_PUBLISHABLE_KEY=CLAVE_PUBLICA
```

Reemplazar los valores de ejemplo por los correspondientes al proyecto Supabase.

Nunca incluir claves secretas o `service_role` en el código del navegador.

### 5. Iniciar el servidor

```bash
npm run dev
```

En Windows PowerShell, si existe una restricción de ejecución de scripts, utilizar:

```powershell
npm.cmd run dev
```

Abrir en el navegador la dirección local indicada por Vite.

## Compilación

Para generar la versión de producción:

```bash
npm run build
```

Los archivos compilados se generan en la carpeta `dist`.

Para visualizar la compilación localmente:

```bash
npm run preview
```

## Pruebas

El proyecto utiliza Vitest para probar la lógica del rompecabezas.

Ejecutar:

```bash
npm run test:unit -- --run
```

Si se utiliza PowerShell:

```powershell
npm.cmd run test:unit -- --run
```

## Configuración de Supabase

Supabase se utiliza para:

- Autenticación de jugadores.
- Almacenamiento de información.
- Registro de partidas.
- Clasificaciones competitivas.
- Monedas virtuales.
- Imágenes desbloqueables.
- Avatares y elementos cosméticos.

La conexión se encuentra en:

`src/lib/supabaseClient.js`

**Importante:** el repositorio no incluye necesariamente el esquema completo de la base de datos, sus políticas RLS, funciones SQL ni los archivos almacenados en Supabase Storage.

Para utilizar una base de datos independiente, es necesario configurar esos recursos por separado.

## Publicación

El proyecto está publicado en Vercel.

**Aplicación:**

https://rompecabezas-deslizante.vercel.app/

**Repositorio:**

https://github.com/Josejustiniano26/rompecabezas-deslizante

La configuración de rutas para Vercel se encuentra en `vercel.json`.

Las variables de entorno también deben configurarse en el panel de Vercel.

## Funcionalidades futuras

Se consideran para próximas versiones:

- Multijugador online 1 contra 1.
- Emparejamiento aleatorio.
- Partidas privadas mediante códigos.
- Nuevas imágenes y recompensas.

El multijugador online todavía no está implementado.

## Consideraciones para desarrolladores

Antes de modificar el proyecto:

1. Instalar todas las dependencias.
2. Configurar correctamente Supabase.
3. Revisar las rutas y componentes existentes.
4. Conservar la lógica de puntuación competitiva.
5. Evitar modificar funciones SQL sin revisar sus dependencias.
6. Ejecutar las pruebas y la compilación antes de publicar cambios.

No compartir archivos `.env.local` con credenciales privadas.

## Estado del proyecto

SLIDE PUZZLE cuenta con una versión individual desarrollada y publicada.

El proyecto continuará evolucionando mediante nuevas funcionalidades, mejoras visuales y futuras modalidades de juego.
