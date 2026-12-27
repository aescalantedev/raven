<div align="center">
  <img src="src/assets/raven-logo.png" alt="Raven Logo" width="160" />
  <h1>Raven</h1>
  <p><strong>Suite de Control, Gestión e Inspección de Dispositivos Android</strong></p>

  <p>
    <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Tauri-v2-24C8D8.svg?logo=tauri&logoColor=white" alt="Tauri v2" /></a>
    <a href="https://www.rust-lang.org/"><img src="https://img.shields.io/badge/Rust-2024-DEA584.svg?logo=rust&logoColor=black" alt="Rust" /></a>
    <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-61DAFB.svg?logo=react&logoColor=black" alt="React 19" /></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.x-3178C6.svg?logo=typescript&logoColor=white" alt="TypeScript" /></a>
    <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4.svg?logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" /></a>
    <a href="https://github.com/Genymobile/scrcpy"><img src="https://img.shields.io/badge/scrcpy--server-v5.0.1-brightgreen.svg" alt="scrcpy-server" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License MIT" /></a>
  </p>
</div>

---

## Descripcion

**Raven** es una estacion de trabajo de escritorio moderna, ligera y de alto rendimiento disenada para controlar y administrar dispositivos Android desde el ordenador. Integrando de forma autonoma el motor de **ADB** y **scrcpy-server**, Raven permite transmision de pantalla de ultra baja latencia, emparejamiento inalambrico sin fricciones, gestion de aplicaciones, telemetria en tiempo real y captura multimedia.

---

## Caracteristicas Principales

### 1. Control de Pantalla en Tiempo Real (scrcpy nativo)
- Transmision de video fluida con baja latencia impulsada por `scrcpy-server` integrado.
- Modo **Picture-in-Picture (PiP)** con soporte completo de interaccion tactil y de teclado en ventana flotante.
- Reconexion inteligente: desconexion automatica al cambiar de modulo para ahorrar recursos y reconexion instantanea al volver.
- Barra de control de hardware: volumen (+/-), boton de encendido, inicio, atras, multitarea y atajos de sistema.
- Selector dinamico de resolucion, tasa de bits y calidades personalizables.

### 2. Vinculacion Inalambrica Automatizada (Wi-Fi ADB)
- **Emparejamiento por Codigo QR**: compatible con Android 11+ mediante escaneo rapido desde los Ajustes de Desarrollador.
- **Deteccion mDNS (ZeroConf)**: auto-descubrimiento y conexion automatica del puerto de conexion (`_adb-tls-connect._tcp`) sin requerir intervencion manual del usuario.
- **Vinculacion con Codigo PIN (6 digitos)** y conexion directa por `IP:Puerto`.

### 3. Dashboard y Telemetria en Vivo
- Informacion completa del hardware, modelo, fabricante, version de Android y nivel de API.
- Monitorizacion en tiempo real de bateria, temperatura, uso de memoria RAM y almacenamiento interno.
- Accesos rapidos a herramientas comunes de mantenimiento y diagnostico.

### 4. Administrador de Aplicaciones
- Categorizacion automatica entre aplicaciones de usuario, sistema y deshabilitadas.
- Busqueda y filtrado instantaneo por nombre de paquete o aplicacion.
- Instalacion rapida de paquetes `.apk` desde la PC mediante seleccion o arrastrar y soltar.
- Inspeccion detallada: version, codigo de compilacion, ruta de APK base, directorio de datos y actividad principal (Launcher).
- Desinstalacion, habilitacion y apertura directa en el dispositivo.

### 5. Galeria de Capturas y Grabaciones
- Captura de pantalla inmediata y grabacion de video local en alta definicion.
- Galeria centralizada con reproductor integrado, tamano de archivo, fecha y apertura en el explorador de archivos.

### 6. Explorador de Archivos y Terminal ADB
- Navegacion por el sistema de ficheros interno y almacenamiento compartido de Android.
- Consola de comandos ADB con validacion estricta y ejecucion segura de diagnósticos.

---

## Capturas de Pantalla

<table align="center" width="100%">
  <tr>
    <td align="center" width="50%">
      <strong>Dashboard Principal</strong>
      <br /><br />
      <img src="docs/screenshots/dashboard.png" alt="Raven Dashboard" />
    </td>
    <td align="center" width="50%">
      <strong>Control de Pantalla (scrcpy)</strong>
      <br /><br />
      <img src="docs/screenshots/screen-control.png" alt="Raven Screen Control" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Administrador de Aplicaciones</strong>
      <br /><br />
      <img src="docs/screenshots/applications.png" alt="Raven Applications" />
    </td>
    <td align="center" width="50%">
      <strong>Galeria e Historial de Capturas</strong>
      <br /><br />
      <img src="docs/screenshots/captures.png" alt="Raven Captures" />
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <strong>Cámara Remota en Vivo</strong>
      <br /><br />
      <img src="docs/screenshots/camera.png" alt="Raven Camera" width="75%" />
    </td>
  </tr>
</table>

---

## Arquitectura y Tecnologias

Raven esta disenado bajo una arquitectura desacoplada donde el backend en Rust se encarga de la comunicacion con los procesos del sistema operativo y los sockets TCP, mientras que el frontend en React ofrece una interfaz grafica de usuario reactiva, fluida y moderna con tema oscuro.

### Frontend
- **Framework**: React 19 con TypeScript
- **Bundler**: Vite
- **Estilos**: Tailwind CSS v4
- **Iconos**: Lucide React
- **Fuentes**: Inter Variable

### Backend (Tauri v2 + Rust)
- **Nucleo**: Tauri v2 (`core`, `plugin-opener`)
- **Procesamiento Asincrono**: Tokio (`process`, `net`, `sync`, `time`)
- **Serializacion**: Serde / Serde JSON
- **Motor ADB**: Modulo interno con resolucion prioritaria de binarios locales y soporte para variables de entorno de auto-conexion (`ADB_MDNS_AUTO_CONNECT`).
- **Motor scrcpy**: Protocolo `scrcpy-server` v5.0.1 con gestion de sockets TCP, multiplexacion de video y control bidireccional.

---

## Estructura del Proyecto

```text
Raven/
├── docs/
│   └── screenshots/              # Capturas de pantalla de la documentacion
├── src/                          # Codigo fuente del Frontend (React + TypeScript)
│   ├── assets/                   # Recursos visuales y logotipo (raven-logo.png)
│   ├── core/                     # Componentes y utilidades compartidas
│   ├── features/                 # Modulos funcionales
│   │   ├── apps/                 # Administrador de paquetes y APKs
│   │   ├── camera/               # Streaming de camaras del dispositivo
│   │   ├── captures/             # Galeria de capturas y grabaciones
│   │   ├── device/               # Configuracion ADB y vinculacion QR/PIN
│   │   ├── files/                # Explorador de archivos Android
│   │   ├── scrcpy/               # Control de pantalla e interactividad
│   │   ├── system/               # Dashboard, actividad y telemetria
│   │   ├── terminal/             # Consola interactiva ADB
│   │   └── tools/                # Herramientas adicionales de rescate
│   ├── layouts/                  # Barra lateral, cabecera y navegacion
│   └── services/                 # Clientes IPC y contratos de datos
├── src-tauri/                    # Codigo fuente del Backend (Rust + Tauri v2)
│   ├── icons/                    # Iconos de la aplicacion de escritorio
│   ├── resources/
│   │   ├── platform-tools/       # Binario autonomo adb.exe
│   │   └── scrcpy/               # Binario autonomo scrcpy-server (v5.0.1)
│   ├── src/
│   │   ├── apps/                 # Parsers y controladores de paquetes
│   │   ├── commands/             # Comandos Tauri expuestos al frontend
│   │   ├── process/              # Ejecutor y resolutor de binarios externos
│   │   ├── scrcpy/               # Protocolo, decodificador y sockets scrcpy
│   │   ├── services/             # Servicios de comunicacion y parsing ADB
│   │   └── terminal/             # Validador de comandos de consola
│   ├── tauri.conf.json           # Configuracion del empaquetado Tauri
│   └── Cargo.toml                # Manifiesto y dependencias de Rust
├── package.json
└── README.md
```

---

## Requisitos de Desarrollo

- **Node.js**: version 20 o superior
- **Gestor de paquetes**: pnpm (recomendado) o npm
- **Rust**: compilador estable (Rust 1.80 o superior con `cargo`)
- **Herramientas de C++**: Visual Studio Build Tools (con carga de trabajo "Desarrollo para el escritorio con C++" en Windows)

---

## Instalacion y Ejecucion

### 1. Clonar el repositorio
```bash
git clone https://github.com/aescalantedev/raven.git
cd raven
```

### 2. Instalar dependencias del frontend
```bash
pnpm install
```

### 3. Ejecutar en modo desarrollo
Inicia la aplicacion de escritorio con recarga en caliente tanto para el frontend como para el backend:
```bash
pnpm tauri dev
```

### 4. Compilar para produccion
Genera el binario ejecutable optimizado e instaladores (.msi / .exe en Windows):
```bash
pnpm tauri build
```

---

## Modos de Conexion Soportados

1. **Cable USB**: Conecta el dispositivo con depuracion USB habilitada. Raven lo detectara de inmediato.
2. **Wi-Fi con Codigo QR (Recomendado)**:
   - Dirigete a `Ajustes` > `Opciones de desarrollador` > `Depuracion inalambrica`.
   - Selecciona `Vincular mediante codigo QR`.
   - Escanea el codigo QR que Raven genera en pantalla. La conexion se completara de forma automatica.
3. **Wi-Fi con Codigo PIN**:
   - En la misma seccion del telefono, pulsa `Vincular con codigo de vinculacion`.
   - Ingresa en Raven la direccion IP, el puerto temporal y el codigo de 6 digitos mostrado.

---

## Licencia

Distribuido bajo la licencia MIT. Consulta el archivo `LICENSE` para mas informacion.
