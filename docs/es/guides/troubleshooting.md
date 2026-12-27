---
sidebar_position: 4
title: Solución de problemas
description: Errores comunes y cómo resolverlos.
locale: "es"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/es/docs/guides/troubleshooting"
---

# Solución de problemas {#troubleshooting}

Recetas breves para fallos comunes. Para un código de diagnóstico específico, ejecuta
`verum explain E####` (por ejemplo, `verum explain E310` o
`verum explain E0601`).

## Inicio rápido {#quick-start}

Mantén las expresiones `match` exhaustivas sobre todas las variantes de un tipo suma para que el compilador nunca emita `E0601`:

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## Triaje rápido — del síntoma al comando {#symptom-to-command}

| Síntoma | Primer comando a ejecutar | Qué te indica |
|---|---|---|
| Error de sintaxis, `mount` o tipos | `verum check` | Diagnósticos rápidos del frontend sin generación de código ni enlazado |
| Código de error desconocido (`E####` / `W####`) | `verum explain E####` | Explicación de la regla, reproductor mínimo y patrón de corrección |
| Fallo de refinamiento / `requires` / `ensures` | `verum verify` (o `verum verify --dump-smt <DIR>`) | Imprime contraejemplos concretos del solucionador y opcionalmente vuelca consultas `.smt2` |
| Error de escape de `&checked T` (`E310`) o comprobación CBGR inesperada | `verum analyze --escape` | Informe de análisis de escape que muestra por qué una referencia permaneció en el Nivel 0 |
| Caída del compilador o informe de error interno | `verum diagnose show` | Inspecciona el paquete de fallos local capturado y los rastros de ejecución |
| Problema de cadena de herramientas, enlazador o entorno de destino | `verum doctor` | Comprueba el estado de la cadena de herramientas, los destinos y las rutas del entorno |

## Errores de compilación {#build-errors}

### Violación de refinamiento o de contrato {#refinement-or-contract-violation}

Cuando `verum verify` detecta una poscondición o una obligación de refinamiento
incumplida, imprime un informe de verificación por función que contiene la
obligación fallida y un contraejemplo en lugar de un bloque de error de compilación
al estilo de `rustc`. Consulta
[herramientas → LSP](/es/docs/tooling/lsp#diagnostics) para ver un ejemplo capturado
de la salida de diagnóstico.

Para satisfacer una precondición o una obligación de refinamiento en el punto de llamada:
1. Acota el valor con una guarda antes de llamar (`if input != 0 { divide(10, input) }`), *o*
2. Lleva el refinamiento en el parámetro del llamador (`input: Int { self != 0 }`).

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

El análisis de escape no pudo demostrar que una referencia `&checked T` permanezca
dentro del tiempo de vida de su destino (o detectó un préstamo en conflicto o un
uso tras movimiento). Puedes:
1. Usar una referencia gestionada `&T` y aceptar la comprobación CBGR (la advertencia
   `W1009` indica las referencias que permanecen en el nivel 0); *o*
2. Reestructurar la llamada para que el destino de la referencia sea demostrablemente local
   y no escape.

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

Añade las ramas de coincidencia faltantes. El compilador informa qué patrones no están
cubiertos por la expresión `match`.

### `[E200]` / `[E203]: import or module not found` {#e200-e203-import-or-module-not-found}

Ruta de `mount` mal escrita, o la dependencia no está declarada en
`verum.toml`. Ejecuta `verum check` — valida las importaciones y la resolución
de módulos antes de la generación de código.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

A tu plataforma le falta un enlazador. En Debian/Ubuntu:
`apt install build-essential`; en Arch: `pacman -S base-devel`; en
macOS: `xcode-select --install`.

## Problemas de verificación {#verification-issues}

### "El motor de verificación agotó el tiempo de espera" {#the-verification-engine-timed-out}

En `verum.toml`, `[verify].solver_timeout_ms` toma por defecto `10_000` ms
(10 s), con multiplicadores por estrategia (`fast` 0.3×, `thorough` 2×,
`certified` 3×, `synthesize` 5×). En la CLI, `verum verify --timeout`
toma por defecto `120` segundos. Causas comunes de agotamiento de tiempo:

- Cuantificador no acotado: `forall x: Int. P(x)` → acótalo — `forall x in 0..n. P(x)`.
- No linealidad pesada: escala a `@verify(thorough)` o ejecuta
  `verum verify --solver portfolio` para probar múltiples estrategias de verificación.
- Resultado obsoleto en caché: `verum clean` y reintenta.

Aumenta el límite por proyecto en `verum.toml`:

```toml
[verify]
solver_timeout_ms = 30_000
```

### "Los motores de verificación discreparon sobre la obligación" {#verification-backends-disagreed-on-obligation}

Una ejecución de validación cruzada de doble motor (`@verify(reliable)` o
`@verify(certified)`) detectó que dos motores independientes discreparon. Captura
el código fuente que falla junto con la traza de verificación y las consultas
volcadas para que pueda investigarse el problema:

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### "Puedo ver que mi obligación es verdadera, pero la verificación automática no" {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

Tres palancas:
1. **Añade un predicado auxiliar puro** que nombre la propiedad clave para que el
   verificador pueda reutilizar el fragmento en lugar de volver a derivarlo.
2. **Proporciona una pista mediante `have`** dentro de un bloque de prueba:
   `have h: x < y by auto;`.
3. **Sube a `@verify(proof)`** (o `@verify(certified)` cuando también
   necesites un certificado de prueba exportable) y escribe explícitamente la
   prueba con tácticas.

### "No se puede reflejar una función reflejada — NotReflectable" {#cannot-reflect-a-reflected-function-notreflectable}

La función violó la puerta de solidez (pura + total + cerrada).
Comprueba:
- Pura: sin E/S, sin mutación, sin contexto.
- Total: cubre cada entrada. Usa una medida `decreases` en la recursión.
- Cerrada: sin variables libres capturadas del entorno.

Consulta [reflexión de refinamientos → limitaciones](/es/docs/verification/refinement-reflection).

## Problemas en tiempo de ejecución {#runtime-issues}

### "UseAfterFreeError" {#useafterfreeerror}

CBGR detectó una referencia colgante o una cabecera de generación/época no válida.
`UseAfterFreeError` incluye:
- El nombre del tipo de destino (`type_name`).
- La generación y la época esperadas (`expected_gen`, `expected_epoch`)
  frente al par `(actual_gen, actual_epoch)` observado (`actual`).
- Una `description` de diagnóstico.

Esto suele indicar un `&unsafe T` mantenido más allá del tiempo de vida de su
destino, un reinicio de arena mientras un manejador seguía activo o una referencia
que sobrevivió a su asignación. Revisa el comentario `SAFETY` de cada bloque `&unsafe`
y asegúrate de que el invariante afirmado se cumpla.

### "Desbordamiento de pila" {#stack-overflow}

Recursión profunda. Puedes:
- Reescribirla como iteración con una lista de trabajo explícita.
- Aumentar el tamaño de pila de las tareas lanzadas en `verum.toml`:
  `[runtime] task_stack_size = 4_194_304` (0 usa el valor predeterminado del SO).
- Usar un trampolín o estilo de paso de continuaciones para cadenas de llamadas
  mutuamente recursivas.

### "Intento de pánico durante un pánico" {#attempt-to-panic-during-panic}

Un destructor (`fn drop`) entró en pánico mientras el proceso ya estaba
desenrollando la pila. Haz que `drop` sea infalible: absorbe o registra los
errores en su interior, no los propagues.

### "La tarea de la nursery entró en pánico" {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

Con `on_error: cancel_all`, los hermanos se cancelan y la nursery devuelve
`NurseryError.Panic(msg)`. Captúralo con
`recover { NurseryError.Panic(msg) => ... }` si el pánico es recuperable;
de lo contrario, deja que se propague.

## Problemas de rendimiento {#performance-issues}

### "Mi bucle crítico es lento" {#my-hot-loop-is-slow}

Ejecuta `verum analyze --escape` para inspeccionar las tasas de promoción de CBGR
y ver por qué referencias individuales permanecieron en el nivel 0:

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

Una tasa de promoción baja significa que la mayoría de las referencias `&T`
están realizando comprobaciones en tiempo de ejecución. Opciones:
1. Refactoriza para que las referencias no escapen — por ejemplo, iteración
   sobre una colección o porción local.
2. Pide `&checked T` explícitamente; el compilador te informará por qué no
   puede demostrar la seguridad.
3. Para bucles internos críticamente calientes y demostrados, usa `&unsafe T` con
   una justificación `// SAFETY: ...`.

### "La compilación es lenta" {#build-is-slow}

```bash
verum build --timings
```

muestra los tiempos por fase. Culpables habituales:
- Verificación de contratos y refinamientos en un archivo grande con muchas
  funciones `@verify(formal)`: acota la verificación formal a funciones críticas,
  o define perfiles con nombre `[verify.profiles.<name>]` en `verum.toml` y
  selecciónalos con `verum verify --verify-profile <name>`.
- Generación de código AOT con LLVM en un cog grande: aumenta `codegen_units`
  en `[profile.release]` (más paralelismo, algo menos de *inlining* entre unidades).

### "El binario de release es demasiado grande" {#release-binary-too-large}

Ajusta la optimización de release y LTO en `verum.toml`:

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

Elimina los símbolos en tiempo de compilación mediante banderas de la CLI:

```bash
verum build --release --lto full --strip
```

Vuelca el VBC con `verum build --emit-vbc` e inspecciona el desensamblado
`.vbc.txt` emitido en busca de funciones sobredimensionadas (una expansión amplia
de macros es una causa común).

## Problemas con la cadena de herramientas {#toolchain-issues}

### "verum: command not found" tras la instalación {#verum-command-not-found-after-install}

El instalador coloca el binario en `~/.verum/bin`. Añádelo a `PATH`:

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### "No se encuentra verum.toml" {#verum-toml-not-found}

Estás ejecutando `verum build` desde fuera de un directorio de proyecto. Entra
en el directorio del proyecto con `cd`, o pasa la ruta del proyecto (o el archivo
`.vr`) de forma posicional: `verum build path/to/project`.

### "El LSP no responde" {#lsp-not-responding}

En tu editor, inspecciona el canal de salida de Verum Language Server (por
ejemplo, Output → Verum Language Server en VS Code, o `:LspLog` en
Neovim). Causas habituales:
- Binario `verum` incorrecto en `PATH`; comprueba `verum --version`.
- Espacio de trabajo sin `verum.toml`; el LSP necesita una raíz de proyecto.
- Proyecto grande al abrirlo por primera vez; la indexación inicial puede tardar
  decenas de segundos.

### "`@verify(proof)` o `@verify(certified)` necesita un término de prueba" {#verify-proof-or-verify-certified-needs-a-proof-term}

Las estrategias que requieren términos de prueba verificados por el núcleo rechazan
las declaraciones cuyas obligaciones no pueden descargarse sin un cuerpo de prueba.
Comienza con `proof by auto;` en el teorema o lema y refina paso a paso usando
tácticas (`have`, `induction`, `rewrite`, `smt`). Consulta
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

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

Alinea las restricciones de versión en `[dependencies]` entre los cogs (por
ejemplo, actualizando `cog-a` a una versión compatible con `2.0` o seleccionando una
versión compatible de `cog-b`), y luego actualiza `Verum.lock` con
`verum deps update`.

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

- `verum explain E####` — explicación detallada de un código de diagnóstico.
- [Diagnóstico de fallos](/es/docs/tooling/diagnostics) — informes,
  migas de pan, manejo de señales.
- [Glosario](/es/docs/reference/glossary) — cada término definido.
- [Preguntas frecuentes](/es/docs/guides/faq) — preguntas conceptuales comunes.
- Discusiones de GitHub en el repositorio del proyecto
- IRC / Matrix: #verum en libera.chat
