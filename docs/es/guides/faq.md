---
sidebar_position: 1
title: Preguntas frecuentes
description: Respuestas a las preguntas que te hiciste antes de instalar.
locale: "es"
canonicalId: "guides/faq"
canonicalSha256: "6693dc85d640b143"
slug: "/es/docs/guides/faq"
---

# Preguntas frecuentes {#frequently-asked-questions}

## Inicio rápido {#quick-start}

Combina un tipo de refinamiento (`MetricValue`), colecciones semánticas
(`List<T>`) y referencias prestadas de Nivel 0 predeterminadas
(`&List<MetricValue>`) en un ejemplo mínimo ejecutable:

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## Lenguaje {#language}

### ¿Cuál es la estabilidad actual? {#what-is-the-current-stability}

El conjunto de características básicas documentadas está implementado y ejercitado
por el conjunto de conformidad: tipos de refinamiento, tipos dependientes, HoTT
cúbico, verificación SMT, intérprete VBC (Verum Bytecode) y compilación AOT con
LLVM; todo se distribuye en un único binario `verum`. Persisten asperezas en
características más recientes (normalización cúbica, GPU con MLIR). Cabe esperar
cierta fricción propia de adopción temprana.

### ¿Qué tan rápido es? {#how-fast-is-it}

Las compilaciones LLVM-AOT mantienen un **estándar de paridad con C nativo (1×)**: una carga de trabajo
que rinda por debajo de la paridad se trata como un defecto a corregir, no como un rango
aceptable. El
[modelo de referencias CBGR](/es/docs/language/cbgr) tiene un objetivo de diseño
de **< 15 ns** para desreferencias de Nivel 0 no promovidas: imperceptible
en la mayoría del código y eliminado por completo (`0 ns`) cuando el análisis de
escape promueve las referencias a `&checked T`.

### ¿Puedo usarlo para desarrollo embebido o bare-metal? {#can-i-use-it-for-embedded-bare-metal-work}

Sí. La biblioteca estándar separa los destinos autónomos (*freestanding*) y
mínimos mediante `@cfg(runtime = "embedded")` (solo pila, sin heap) y
`@cfg(runtime = "none")` (sin entorno de ejecución, `core/sys/no_runtime.vr`);
en `verum.toml`, `[runtime]` configura el comportamiento del entorno de ejecución
(`cbgr_mode`, `async_scheduler`, `heap_policy`, etc.) en lugar de recibir una
clave de cadena `runtime = "..."` — consulta
[Niveles y perfiles de ejecución](/es/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
para ver la matriz exacta de perfiles y las limitaciones actuales del selector de
CLI. Los programas AOT generados requieren llamadas al sistema directas en
Linux/FreeBSD, libSystem en macOS, kernel32/ntdll en Windows y utilidades
bare-metal en destinos embebidos. Persisten lagunas en la implementación nativa;
consulta el [estado de AOT sin libc](/es/docs/architecture/no-libc-architecture)
antes de depender de un artefacto para despliegue autónomo. La CLI anfitriona y
el intérprete tienen un requisito distinto de compatibilidad con sistema
operativo limpio y pueden usar libc.

### ¿Tiene recolección de basura? {#does-it-have-garbage-collection}

No. CBGR (referencias generacionales basadas en capacidades) es el modelo de memoria: propiedad única (`Heap<T>`),
compartición con conteo atómico de referencias (`Shared<T>`) y referencias prestadas
(`&T`) que portan un contador de generación comprobado al desreferenciar
(objetivo de diseño `< 15 ns`, o `0 ns` cuando las promueve el análisis de
escape). Sin pausas de GC.

### ¿Qué hay de la programación asíncrona? {#what-about-async}

De primera clase: `async fn`, `.await`, ejecutor con robo de trabajo, canales,
difusión (*broadcast*) y semáforos asíncronos, concurrencia estructurada mediante
`nursery` y `select` como expresión con palabra clave propia (junto con `Mutex`
y `RwLock` síncronos en `core.sync`). Consulta
[async](/es/docs/stdlib/async).

### ¿Funciona en Windows / macOS / Linux? {#does-it-work-on-windows-macos-linux}

En los tres, además de WASM, entornos embebidos y `no_runtime`. Los destinos iOS y Android
todavía no están soportados.

---

## Verificación {#verification}

### ¿Es un demostrador de teoremas? {#is-this-a-theorem-prover}

Es *capaz de* realizar demostraciones al nivel de un demostrador de teoremas (consulta
[demostraciones](/es/docs/verification/proofs)), pero no estás obligado a usarlo así.
La mayoría del código emplea [tipos de refinamiento](/es/docs/language/refinement-types) +
`@verify(formal)`, lo cual se siente como «comprobación de tipos muy estricta», no como
«demostración de teoremas».

### ¿Tengo que demostrarlo todo? {#do-i-have-to-prove-everything}

No. La verificación es un [espectro](/es/docs/foundations/gradual-verification).
Los perfiles `application` y `systems` usan `runtime` de forma predeterminada
(mientras que el perfil `research` usa `formal` en `dev`/`test` y `certified`
en `release`, y `[verify].default_strategy` toma `"formal"` como valor
predeterminado). Solo optas por `@verify(static)`, `@verify(formal)` o niveles
superiores donde realmente importa.

### ¿Qué solucionador SMT utiliza? {#which-smt-solver-does-it-use}

La capa del lenguaje es agnóstica al backend. La cadena de herramientas incluye
adaptadores de solucionadores detrás del enrutador de capacidades: distintas teorías
(LIA / vectores de bits / arreglos frente a cadenas, aritmética no lineal, SyGuS,
búsqueda de modelos finitos) se enrutan hacia diferentes adaptadores; `@verify(thorough)`
realiza validación cruzada entre ellos.
Consulta [enrutamiento SMT](/es/docs/verification/smt-routing).

### ¿Qué ocurre cuando el solucionador excede el tiempo límite? {#what-happens-when-the-solver-times-out}

El límite predeterminado es de 10 s por obligación (`solver_timeout_ms = 10000`). Al agotarse el tiempo, el respaldo reintenta con otro
solucionador. Es configurable en `verum.toml [verify]` mediante
`solver_timeout_ms` y perfiles con nombre `[verify.profiles.<name>]`
(seleccionados con `--verify-profile <name>`; ten en cuenta que `[verify.modules.*]`
se analiza de forma prospectiva y aún no está conectado al despacho).

### ¿Puedo comprobar las pruebas de una biblioteca externa sin volver a verificarla? {#can-i-check-proofs-of-an-external-library-without-re-verifying}

Sí, mediante código portador de pruebas (*proof-carrying code*). Un archivo VBC incrusta certificados `ProofCertificate`
para sus obligaciones; un consumidor verifica el paquete sin conexión y sin
ejecutar el compilador completo. Consulta
[proof → PCC](/es/docs/stdlib/proof#proof-carrying-code-pcc-vr).

---

## Tipos {#types}

### ¿Los tipos de refinamiento realmente tienen costo cero en tiempo de ejecución? {#do-refinement-types-really-have-zero-runtime-cost}

Sí. Todo refinamiento se borra tras la comprobación de tipos. En tiempo de ejecución, el valor es simplemente
un `Int` (o el tipo base que corresponda).

### ¿Puedo usarlos para modelar el dominio? {#can-i-use-them-for-domain-modelling}

Ese es su uso principal:

```verum
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

Para formatos completos de expresiones regulares como direcciones de correo
electrónico, valida en la frontera con `core.text.regex.Regex.new` y envuelve
el resultado en un newtype. Consulta [patrones de refinamiento](/es/docs/cookbook/refinements).

### ¿Cuál es la diferencia entre `List<T>` y `Vec<T>`? {#what-s-the-difference-between-list-and-vec}

No existe `Vec`. [Honestidad semántica](/es/docs/foundations/semantic-honesty):
los tipos describen significado, no disposición en memoria. `List<T>` expresa el significado
de colección ordenada. La implementación predeterminada es un búfer contiguo
redimensionable; la de mañana podría ser distinta, sin cambios en el código fuente.

### ¿Puedo seguir haciendo operaciones de bajo nivel con `unsafe`? {#can-i-still-do-unsafe-low-level-stuff}

Sí: `&unsafe T`, `*const T`, `*mut T`, `*volatile T`, `unsafe fn` y
bloques `extern "C"`. Se usan para FFI, E/S mapeada en memoria, implementaciones de
asignadores y primitivas dentro de `core.mem`.

---

## Herramientas {#tooling}

### ¿Soporte para IDE? {#ide-support}

LSP 3.17 completo. Extensión para VS Code ([Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)), configuración para Neovim y
configuración para `lsp-mode` en Emacs disponibles en [Instalación](/es/docs/getting-started/installation).
Características: diagnósticos en tiempo real con contraejemplos, completado,
pistas de tipos intercaladas, pistas de nivel de referencia CBGR, pistas de refinamiento y correcciones
rápidas.

### ¿Depurador? {#debugger}

`verum dap` implementa el Debug Adapter Protocol. Funciona con cualquier
interfaz compatible con DAP (VS Code, nvim-dap, IntelliJ).

### ¿Registro de paquetes? {#package-registry}

`verum package publish`, `search` e `install` usan la URL `[registry].index` del
proyecto. El servicio de registro y el flujo completo de publicación a compilación
están en desarrollo. La publicación de código fuente acepta dependencias de registro
versionadas; las dependencias locales y de Git deben sustituirse explícitamente antes de
publicar. El manifiesto de la CLI rechaza los campos de dependencia IPFS. Consulta
[Paquetes cog](/es/docs/tooling/cog-packages) para ver los comandos admitidos y sus limitaciones.

### ¿Puedo compilar un único binario que llame a código C? {#can-i-write-one-binary-that-calls-out-to-c}

Sí. Un bloque `extern "C"` con un contrato de frontera (precondiciones,
efectos de memoria, seguridad entre hilos, transferencia de propiedad y protocolo de errores).
Consulta [FFI](/es/docs/language/ffi).

### ¿Dónde está el equivalente a `cargo add`? {#where-s-cargo-add}

`verum deps add <dep>`. Para la lista completa de comandos de la cadena de herramientas, consulta la
[referencia de la CLI](/es/docs/reference/cli-commands).

---

## Aprendizaje {#learning}

### ¿Por dónde empiezo? {#where-do-i-start}

1. [Instalación](/es/docs/getting-started/installation) (`curl ... | sh`).
2. [Hola, mundo](/es/docs/getting-started/hello-world) (5 minutos).
3. [Recorrido por el lenguaje](/es/docs/getting-started/tour) (10 minutos).
4. Elige una [receta del recetario](/es/docs/cookbook) que se parezca a tu tarea.
5. Lee la [filosofía](/es/docs/foundations/principles) cuando quieras
   entender *por qué*.

### Ya conozco Rust / TypeScript / Go. ¿Dónde está la tabla de referencia rápida? {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [Desde Rust](/es/docs/migrating/from-rust)
- [Desde TypeScript](/es/docs/migrating/from-typescript)
- [Desde Go](/es/docs/migrating/from-go)

### ¿Cuál es el orden de estudio recomendado para las características avanzadas? {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **Tipos de refinamiento** — se usan en todas partes; empieza por ahí.
2. **Sistema de contextos** — `using [...]` reemplaza a las variables globales.
3. **Concurrencia estructurada** — `nursery`, `select`.
4. **Referencias de tres niveles** — CBGR es invisible al principio; cuando
   el rendimiento importe, promueve a `&checked T`.
5. **`@verify(formal)`** — anota una función crítica y observa qué te
   dice el solucionador.
6. **Tipos dependientes / cúbicos** — recurre a ellos cuando tengas una
   razón concreta.

---

## Diseño {#design}

### ¿Por qué no hay `null`? {#why-no-null}

Porque permitir nulos por defecto conduce a errores multimillonarios.
`Maybe<T>` convierte la ausencia en un caso explícito que el compilador te obliga
a manejar.

### ¿Por qué tres niveles de referencias? {#why-three-reference-tiers}

Porque con un solo nivel o bien pagas la comprobación siempre (objetivo de diseño
`< 15 ns` — poco, pero no gratis en un bucle crítico) o es cero siempre (demasiado inseguro por defecto).
El análisis de escape
promueve automáticamente `&T` a `&checked T` cuando es demostrablemente seguro; conservas
la ergonomía y el compilador hace el trabajo.

### ¿Por qué `@` y no `!` para las macros? {#why-not-for-macros}

Porque `!` está reservado para el NOT lógico y el tipo *never*, Verum usa el
prefijo `@` de manera uniforme para construcciones en tiempo de compilación
(`@derive`, `@cfg`, `@verify` y macros definidas por el usuario como
`@sql_query`), mientras que las operaciones integradas como `print(...)` y
`assert(...)` son funciones ordinarias y `f"..."` es un literal de formato.

### ¿Por qué llamar `cog` al gestor de paquetes? {#why-name-the-package-manager-cog}

Porque «package» está sobrecargado, «crate» ya está tomado y un **cog** (engranaje) es
una pieza que engrana con otras para impulsar maquinaria más grande. La
metáfora se ganó su lugar.

### ¿Por qué en latín? {#why-latin}

*Verum* significa «verdad». El lenguaje está construido en torno a lograr que las verdades
de un programa sean verificables mecánicamente. Y es el nombre distintivo más corto
que pudimos encontrar.

---

## Véase también {#see-also}

- **[Resolución de problemas](/es/docs/guides/troubleshooting)** — cuando algo
  sale mal.
- **[Mejores prácticas](/es/docs/guides/best-practices)** — cómo estructuran el código
  los usuarios experimentados.
- **[Filosofía](/es/docs/foundations/principles)** — el fundamento de diseño.
