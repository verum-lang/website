---
sidebar_position: 4
title: Solución de problemas
description: Errores comunes y cómo resolverlos.
locale: "es"
canonicalId: "guides/troubleshooting"
canonicalSha256: "8cab7c3adac74881"
slug: "/es/docs/guides/troubleshooting"
---

# Solución de problemas {#troubleshooting}

Recetas breves para fallos comunes. Para un código de error específico, ejecuta
`verum explain V####`.

## Errores de compilación {#build-errors}

### Violación de refinamiento en el punto de llamada {#refinement-violated-at-call-site}

**Esta sección mostraba anteriormente una transcripción inventada para este
error y se ha corregido en lugar de parchearse.** Probado directamente:
una función que requiere `b != 0`, llamada con un literal `0`, informó
`Proved` bajo `verum verify` — no un fallo. Por lo tanto, la afirmación
subyacente ("el solucionador SMT rechaza una obligación no establecida en
el punto de llamada") no se reproduce actualmente, con independencia de cómo
sería la salida de fallo. Si encuentras un caso real de esto, la salida
real de `verum verify` es un informe por función con un contraejemplo en
bruto, no un bloque `error[...]` anclado al código fuente — consulta
[herramientas → LSP](/es/docs/tooling/lsp#diagnostics) para ver un ejemplo
capturado de la forma real (para una poscondición, no una precondición —
esa mitad está confirmada de forma independiente).

Si restringir el valor antes de la llamada (`if input != 0 { divide(10,
input) }`) o cambiar el tipo del parámetro a `Int { self != 0 }`
no resuelve lo que ves, has encontrado algo que vale la pena reportar
más que un patrón conocido.

### `[V5201]: cannot prove reference is safe for &checked T` {#v5201-cannot-prove-reference-is-safe-for-checked-t}

El análisis de escape no pudo promover un `&T` a `&checked T`. Puedes:
1. Quitar `checked` — aceptar la comprobación (1.2–1.7 ns); *o*
2. Reestructurar la llamada para que el destino de la referencia sea demostrablemente local.

### `[V4101]: non-exhaustive patterns` {#v4101-non-exhaustive-patterns}

Añade las ramas faltantes. El compilador imprime qué falta:

```
note: pattern `Err(ConnectionError.Timeout { .. })` not covered
```

### `[V1001]: `mount` target not found` {#v1001-mount-target-not-found}

Ruta mal escrita, o la dependencia no está declarada en `verum.toml`. Ejecuta
`verum check` — valida las importaciones antes de compilar.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

A tu plataforma le falta un enlazador. En Debian/Ubuntu:
`apt install build-essential`; en Arch: `pacman -S base-devel`; en
macOS: `xcode-select --install`.

## Problemas con SMT {#smt-issues}

### "El solucionador agotó el tiempo de espera" {#the-solver-timed-out}

El tiempo de espera predeterminado es de 5 s por obligación. Causas:
- Cuantificador no acotado: `forall x: Int. P(x)` → acótalo — `forall x in 0..n. P(x)`.
- No linealidad pesada: escala a `@verify(thorough)` — hace competir al
  adaptador predeterminado con un adaptador con capacidad CAD (mejor en aritmética no lineal).
- Resultado obsoleto en caché: `verum clean` y reintenta.

Aumentar por proyecto: `verum.toml [verify] solver_timeout_ms = 30_000`.

### "Los solucionadores discreparon sobre la obligación" {#solvers-disagreed-on-obligation}

Una ejecución de portafolio encontró dos adaptadores en desacuerdo. Muy raro —
normalmente es un error del solucionador. Repórtalo con el código fuente que
falla y la traza del demostrador
(`VERUM_TRACE_PROOFS=1 verum verify …`)
para que el equipo de Verum pueda reportarlo al proyecto original.

### "Puedo ver que mi obligación es verdadera, pero el solucionador no" {#i-can-see-my-obligation-is-true-but-the-solver-can-t}

Tres opciones:
1. **Añade un predicado auxiliar puro** que nombre el predicado clave. El
   solucionador puede reutilizar el fragmento en lugar de volver a derivarlo.
2. **Proporciona una pista mediante `have`** dentro de un bloque de prueba:
   `have h: x < y by auto;`.
3. **Sube a `@verify(certified)`** y escribe la prueba manualmente.

### "No se puede reflejar una función reflejada — NotReflectable" {#cannot-reflect-a-reflected-function-notreflectable}

La función violó la puerta de solidez (pura + total + cerrada).
Comprueba:
- Pura: sin E/S, sin mutación, sin contexto.
- Total: cubre cada entrada. Usa una medida `decreases` en la recursión.
- Cerrada: sin variables libres capturadas del entorno.

Consulta [reflexión de refinamientos → limitaciones](/es/docs/verification/refinement-reflection).

## Problemas en tiempo de ejecución {#runtime-issues}

### "UseAfterFreeError" {#useafterfreeerror}

CBGR detectó una referencia colgante. El error incluye:
- La dirección del puntero.
- La generación + época esperada frente a la real.
- Un seguimiento de pila en la creación y en el intento de desreferencia.

Casi siempre significa que un `&unsafe T` se mantuvo más allá del tiempo de
vida de su destino, o que una referencia se almacenó en una variable estática /
global y sobrevivió a la asignación. Revisa el comentario `SAFETY` del bloque
`&unsafe`; asegúrate de que el invariante afirmado realmente se cumpla.

### "Desbordamiento de pila" {#stack-overflow}

Recursión profunda. Puedes:
- Reescribirla como iteración.
- Aumentar el tamaño de la pila: `verum.toml [runtime] stack_size = 4_194_304`.
- Usar un trampolín / CPS para cadenas de llamadas mutuamente recursivas.

### "Intento de pánico durante un pánico" {#attempt-to-panic-during-panic}

Un destructor (`fn drop`) entró en pánico mientras el proceso ya estaba
desenrollando la pila. Haz que `drop` sea infalible: absorbe o registra los
errores en su interior, no los propagues.

### "La tarea de la nursery entró en pánico" {#nursery-task-panicked}

```
NurseryError.Panic { task_name, info }
```

Con `on_error: cancel_all`, los hermanos se cancelan; la nursery
devuelve el error. Captúralo con `recover { NurseryError.Panic(_) => ... }`
si el pánico es recuperable; de lo contrario, deja que se propague.

## Problemas de rendimiento {#performance-issues}

### "Mi bucle crítico es lento" {#my-hot-loop-is-slow}

Ejecuta `verum analyze --escape`:

```
function          total   tier0   tier1   tier2   promoted
tight_loop           48      45       3       0     3/48 (6.3%)
```

Una tasa de promoción baja significa que la mayoría de las referencias `&T`
están realizando comprobaciones en tiempo de ejecución. Opciones:
1. Refactoriza para que las referencias no escapen — por ejemplo, iteración
   sobre un arreglo local.
2. Pide `&checked T` explícitamente; el compilador te dirá exactamente
   por qué no puede demostrar la seguridad.
3. Para bucles internos críticamente calientes y demostrados, `&unsafe T` con
   un bloque justificativo `SAFETY`.

### "La compilación es lenta" {#build-is-slow}

```bash
verum build --timings
```

muestra el tiempo por fase. Culpables habituales:
- Contratos de la Fase 3a o verificación de refinamientos de la Fase 4 en un
  archivo grande con muchas funciones `@verify(formal)`: acota lo que necesita
  SMT, o sube `[verify] solver_timeout_ms` solo para las funciones que lo
  necesiten mediante `[verify.modules.*]`.
- Fase 7 (AOT: VBC → LLVM) en un cog grande: aumenta `codegen_units`
  en `[profile.release]` (más paralelismo, algo menos de *inlining*).

### "El binario de release es demasiado grande" {#release-binary-too-large}

```toml
[profile.release]
optimize = "aggressive"
lto      = "full"
strip    = true
panic    = "abort"
```

Vuelca el VBC con `verum build --emit-vbc` e inspecciona
`target/release/*.vbc.txt` en busca de funciones sobredimensionadas
(una expansión de macros descontrolada es una causa común).

## Problemas con la cadena de herramientas {#toolchain-issues}

### "verum: command not found" tras la instalación {#verum-command-not-found-after-install}

El instalador coloca el binario en `~/.verum/bin`. Añádelo a `PATH`:

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### "No se encuentra verum.toml" {#verum-toml-not-found}

Estás ejecutando `verum build` desde fuera de un directorio de proyecto. Entra
en uno con `cd`, o pasa `--manifest-path path/to/verum.toml`.

### "El LSP no responde" {#lsp-not-responding}

En tu editor, revisa el registro: comando `VerumLSPLog` en VS Code, o
`:LspLog` en neovim. Causas habituales:
- Binario `verum` incorrecto en PATH; comprueba `verum --version`.
- Espacio de trabajo sin `verum.toml`; el LSP necesita una raíz de proyecto.
- Proyecto enorme al abrirlo por primera vez; la indexación inicial puede tardar
  decenas de segundos.

### "`@verify(certified)` necesita un término de prueba, pero no proporcioné ninguno" {#verify-certified-needs-a-proof-term-but-i-didn-t-supply-one}

La transcripción que se mostraba aquí anteriormente no se volvió a verificar
de forma independiente antes de que los otros ejemplos de estilo `error[V####]`
de esta página resultaran tener una forma inventada (véase la nota anterior),
por lo que se ha eliminado en lugar de mantenerla sin comprobar. Si
`@verify(certified)` rechaza una declaración sin término de prueba, comienza
con `proof by auto` y refina a partir de ahí. Consulta
[verificación → pruebas](/es/docs/verification/proofs).

## Problemas de empaquetado {#packaging-issues}

### "Discrepancia en la suma de verificación del archivo de publicación" {#publication-archive-checksum-mismatch}

El cliente calcula el hash de los bytes exactos del archivo fuente y compara
el resultado con la suma de verificación en los metadatos de publicación antes
de enviar una solicitud HTTP. Vuelve a crear el archivo y sus metadatos juntos,
y asegúrate de que el archivo no cambie entre el cálculo de su resumen y su
carga.

Un conflicto de versiones del registro es una respuesta independiente del
servidor. Consulta [publicación](/es/docs/tooling/cog-packages#publishing)
para conocer las comprobaciones del cliente y los límites de integración del
registro.

### "Conflicto de versiones de dependencias" {#dependency-version-conflict}

```
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Actualiza cog-a para usar serde 2.0 (si está disponible), o fija cog-b a una
versión compatible con serde-1.4 en `[overrides]`.

## Fallos del compilador (pánicos, SIGSEGV, …) {#compiler-crashes-panics-sigsegv}

Si `verum` falla — entra en pánico o muere con `[1] … segmentation fault` —
la cadena de herramientas ya ha capturado los detalles. No vuelvas a ejecutar
con registro personalizado; simplemente lee el informe que acaba de escribir el
generador de informes.

### Localizar el informe {#locate-the-report}

```bash
verum diagnose list
```

Cada línea muestra la ruta del informe, el tipo (`panic` frente a señal fatal),
el mensaje, la identidad de compilación y la *última fase conocida* de la
canalización de compilación. Esa fase suele bastar para categorizar el fallo.

### Leer el informe más reciente {#read-the-most-recent-report}

```bash
verum diagnose show                       # formato completo legible por humanos
verum diagnose show --json                # formato estructurado
verum diagnose show --scrub-paths         # seguro para pegar públicamente
```

El informe contiene:

- el comando `verum …` exacto, el directorio de trabajo actual (`cwd`) y el entorno filtrado;
- la identidad de compilación (versión de `verum`, SHA de git, perfil, destino,
  versión de `rustc`) — suficiente para que cualquiera reproduzca la compilación;
- un rastro de migas de pan hasta la fase que falla
  (por ejemplo, `compiler.phase.generate_native`, `compiler.phase.verify`);
- un seguimiento inverso de Rust (*backtrace*).

Si el seguimiento inverso solo muestra símbolos LLVM decorados (*mangled*),
recompila con el perfil `release-debug-tables` y reintenta — las tablas de
líneas terminan en un paquete externo `.dSYM` / `.dwp` y el generador de
informes las recoge automáticamente:

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # reproduce el fallo
verum diagnose show                              # file:line ahora se resuelve
```

### Abrir una incidencia {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # tar.gz para adjuntar
verum diagnose submit --dry-run                  # o deja que gh lo haga
```

`submit` redacta una incidencia de GitHub a través de la CLI `gh`,
prerrellenada con el resumen del último informe (con las rutas depuradas).
Consulta **[Herramientas → Diagnóstico de fallos](/es/docs/tooling/diagnostics)**
para ver el flujo de trabajo completo.

## Obtener más ayuda {#getting-more-help}

- `verum explain V####` — explicación detallada de un código de error.
- [Diagnóstico de fallos](/es/docs/tooling/diagnostics) — informes,
  migas de pan, manejo de señales.
- [Glosario](/es/docs/reference/glossary) — cada término definido.
- [Preguntas frecuentes](/es/docs/guides/faq) — preguntas conceptuales comunes.
- Discusiones de GitHub en el repositorio del proyecto
- IRC / Matrix: #verum en libera.chat
