# Reglas de Arquitectura y Clean Code — Proyecto Raven

> **Contexto para el Agente (Antigravity / GEMINI.md):**  
> Estas son las reglas estrictas de arquitectura, calidad y revisión para el repositorio **Raven** (Frontend: React 19 + TypeScript + Tailwind v4 / Material 3 | Backend: Tauri v2 + Rust).  
> Antes de crear, modificar o refactorizar cualquier archivo, verifica el cumplimiento de estas reglas y aplica la *Regla del Boy Scout* (deja el código más limpio de lo que lo encontraste).

---

## 1. Principios Generales (Clean Code & SRP)

1. **Principio de Responsabilidad Única (SRP):** Cada módulo, servicio, hook o componente debe tener una única razón para cambiar. Nunca mezcles reglas de negocio, parseo de strings externos, acceso a procesos del sistema y presentación UI en el mismo archivo.
2. **Funciones pequeñas y flujo plano:**
   - Evita funciones largas (> 40-50 líneas) y anidaciones profundas (`if/else` dentro de `if/else`).
   - Usa retornos tempranos (*guard clauses*) y el operador `?` en Rust para mantener la lectura lineal.
3. **Nombres con intención:** Prohibido usar abreviaturas crípticas (`tmp`, `res`, `proc`, `d`). Los nombres deben explicar el *qué* y el *porqué* sin necesitar comentarios obvios.
4. **Comentarios solo para el "porqué":** No comentes *qué* hace el código; extrae una función bien nombrada. Reserva los comentarios para protocolos binarios (`scrcpy`), peculiaridades de `adb` o decisiones técnicas no evidentes.
5. **No te repitas (DRY con criterio):** Extrae lógica duplicada solo cuando represente la misma regla de negocio o parseo, evitando acoplar dominios independientes por simple similitud visual.

---

## 2. Reglas del Backend (`src-tauri/src/`)

### 2.1 Comandos Tauri (`src-tauri/src/commands/`)
- **Adaptadores ultra delgados:** Todo handler `#[tauri::command]` debe limitarse a:
  1. Recibir y validar los parámetros DTO de entrada.
  2. Delegar la ejecución al servicio o manager correspondiente.
  3. Devolver `Result<T, AppError>` serializable.
- **Límite estrictamente sugerido:** Si un comando supera las **15–20 líneas**, contiene lógica condicional de negocio o parsea salida de consola, **debe extraerse** a su `service.rs` o `parser.rs`.

### 2.2 Organización por Dominio vs. Servicios Compartidos
- Mantén la separación por dominios (`apps/`, `camera/`, `captures/`, `diagnostics/`, `files/`, `scrcpy/`, `terminal/`, `tools/`).
- **Auditoría obligatoria de duplicación:** Revisa y unifica cualquier solapamiento entre `src/services/` (ej. `diagnostic_service.rs`, `adb_parser.rs`) y los módulos de dominio (`src/diagnostics/service.rs`, `apps/parser.rs`, `files/parser.rs`). Un parser o servicio no debe existir duplicado en dos carpetas.

### 2.3 Gestión de Estado (`src-tauri/src/state/app_state.rs`)
- **Evita el antipatrón "Objeto Dios":** `AppState` no debe acumular decenas de `Mutex<...>` o `RwLock<...>` primitivos sueltos.
- Cada gestor con ciclo de vida propio (`scrcpy/session_manager.rs`, `camera/session_manager.rs`, `captures/gallery_store.rs`) debe encapsular su propio estado interno y concurrencia, exponiendo métodos seguros.
- **Prevención de deadlocks:** Nunca mantengas un lock (`MutexGuard`) adquirido mientras ejecutas operaciones `async` (`.await`) o subprocesos bloqueantes.

### 2.4 Procesos Externos (`process/external_runner.rs`)
- Toda invocación a `adb.exe`, `fastboot.exe`, `sqlite3.exe` o `scrcpy-server` debe pasar por `external_runner.rs` (nunca `std::process::Command` suelto en comandos o vistas).
- **Cierre limpio (Zero Orphan Processes):** Garantiza que todo proceso hijo (`scrcpy`, streams de `logcat`, túneles `adb forward`) tenga un mecanismo explícito de limpieza (`Drop` o shutdown hook de Tauri) al desconectar el dispositivo o cerrar la ventana.

### 2.5 Parsers Puros y Tipado Fuerte
- **Funciones puras en `parser.rs`:** Los parsers de salida de ADB/shell (`apps/parser.rs`, `files/parser.rs`, `diagnostics/parser.rs`) deben recibir `&str` y devolver tipos estructurados sin efectos secundarios ni llamadas I/O. Esto permite probarlos con `cargo test` sin hardware físico.
- **Cero `.unwrap()` en producción:** Prohibido usar `.unwrap()` o `.expect()` fuera de `#[cfg(test)]`. Usa `thiserror` para errores tipados que implementen `serde::Serialize` y propaga con `?`.
- **Modelado de estados:** Usa `enum` explícitos (ej. `EstadoSesion`, `ModoConexion`) en lugar de múltiples banderas `bool` combinadas.

---

## 3. Reglas del Frontend (`src/`)

### 3.1 Frontera Única de IPC (`src/services/ipc/`)
- **Prohibido importar `@tauri-apps/api` en `src/features/` o `src/app/`.**
- Toda llamada `invoke(...)` o suscripción `listen(...)` debe estar encapsulada en clientes tipados dentro de `src/services/ipc/`.
- **Contratos sincronizados (`contracts.ts`):** Los tipos de entrada/salida de IPC deben reflejar exactamente los `DTO` serializados por Rust. Evita duplicar interfaces entre `src/features/*/models/` y `src/services/ipc/contracts.ts`.

### 3.2 Vistas, Hooks y Componentes (`src/features/`)
- **Límite de tamaño en vistas (`*View.tsx`):** Si una vista supera las **250–300 líneas** (ej. `FileExplorerView.tsx`, `AdbTerminalView.tsx`, `DeviceToolsView.tsx`), divide:
  - Lógica de estado, efectos y suscripciones -> `hooks/use<Feature>.ts`.
  - Sub-secciones visuales -> `components/<SubComponente>.tsx`.
- **Tokens de Diseño:** Usa exclusivamente los tokens semánticos de Material 3 (`--color-m3-*` / `raven-*` definidos en `src/app/styles/theme.css` y `src/core/theme/`). Evita colores hexadecimales hardcodeados en componentes.

---

## 4. Checklist de Auditoría para el Agente

Antes de dar por terminada una tarea o al realizar una revisión de salud del proyecto, el agente debe ejecutar y verificar:

- [ ] **Rust Format & Lints:** Ejecutar `cargo fmt --check` y `cargo clippy -- -W clippy::cognitive_complexity` sin advertencias críticas.
- [ ] **TypeScript Check:** Ejecutar `npx tsc --noEmit` sin errores de tipos ni `any` implícitos.
- [ ] **Auditoría de Comandos:** Verificar que ningún `#[tauri::command]` en `src-tauri/src/commands/` contenga lógica de negocio ni parsing directo.
- [ ] **Auditoría de IPC:** Confirmar mediante búsqueda que no existen llamadas directas a `invoke(` fuera de `src/services/ipc/`.
- [ ] **Auditoría de Duplicación:** Revisar que `src-tauri/src/services/` y los módulos de dominio (`diagnostics/`, `apps/`, `files/`) no tengan responsabilidades duplicadas.
- [ ] **Tests Unitarios en Parsers:** Verificar que todo nuevo parser o validador (`terminal/validator.rs`, `*/parser.rs`) incluya casos de prueba `#[test]`.
