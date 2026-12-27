---
sidebar_position: 5
title: Rendimiento
description: Cómo medir, comprender y mejorar el rendimiento en Verum.
locale: "es"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/es/docs/guides/performance"
---

# Rendimiento {#performance}

El código en Verum ya parte siendo rápido (AOT con LLVM, análisis de escape de CBGR) y puede
volverse muy rápido con esfuerzo focalizado. Esta guía explica cómo
medir y dónde invertir ese esfuerzo.

## Inicio rápido {#quick-start}

Promueve explícitamente los parámetros de slice o arreglo fijo en bucles internos críticos a referencias `&checked` de Nivel 1 para que el análisis de escape garantice cero sobrecarga de comprobación CBGR:

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## La velocidad de Verum {#the-speed-of-verum}

Espera, de serie:

| Carga de trabajo | Referencia frente a C |
|---|---|
| Bucles numéricos ajustados | 1× — paridad |
| Estructuras intensivas en punteros | 1× — paridad (comprobaciones CBGR eliminadas por análisis de niveles) |
| Servidores asíncronos / limitados por E/S | comparable a tokio en Rust |
| Operaciones matemáticas / de tensores | ≥1× con SIMD |
| Cargas intensivas en el asignador | clase Mimalloc |

La paridad con C es el umbral de aceptación para toda clase de carga de trabajo: un
benchmark por debajo de 1× es un defecto en vías de cerrarse, nunca un objetivo
publicado. Los resultados por encima de la paridad son el propósito del diseño donde
la optimización de programa completo (fusión, desvirtualización, eliminación de
comprobaciones de límites) ve más de lo que un compilador de C puede ver.

La varianza dentro del rango refleja qué tan bien el análisis de escape de CBGR
promueve las referencias en tu código concreto.

## Mide primero {#measure-first}

```bash
verum bench                              # ejecuta todas las funciones @bench
verum profile --cpu [file.vr]            # tiempo de compilador transcurrido
verum profile --memory [file.vr]         # niveles de referencia del compilador y modelo de costo estático
verum profile --compilation [file.vr]    # tiempos de compilación por fase
verum analyze --escape                   # informe de promoción de niveles de referencia
verum analyze --refinement               # cobertura de refinamientos
verum build --timings                    # tiempo de compilación por fase
```

Escribe benchmarks como funciones `@bench` sin argumentos (descubiertas en
`benches/`, `tests/` y `src/` por `verum bench`):

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench` invoca cada función `@bench` sin argumentos a través de fases de
calentamiento y medición, y calcula la mediana y los intervalos de confianza.
(Para bancos de medición programáticos en código fuera de `verum bench`,
`core.runtime.Bencher` ofrece `Bencher.new()` y `.iter(...)`.)

Nunca microoptimices antes de perfilar. En particular:

- **La sobrecarga de CBGR suele ser cero** (promovida a `&checked T`).
- **LLVM realiza *inlining* agresivo** con `[optimization] level = 3` (compilaciones release).
- **`Iterator.fold` suele ser tan rápido como un bucle escrito a mano.**

## Las 5 mejoras principales {#the-top-5-wins}

### 1. Activa el modo release {#1-turn-on-release-mode}

```bash
verum build --release
```

Las compilaciones de depuración predeterminadas son de 2 a 20× más lentas. Esta es la mayor
ganancia individual; mide siempre sobre compilaciones release.

### 2. Activa LTO en el perfil release {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # menos unidades de traducción = mejor inlining

[lto]
enabled = true
mode = "thin"          # o "full" para ganar un punto porcentual más con un costo de compilación mucho mayor
```

LTO `thin` ofrece la mayor parte del beneficio a ~2× el tiempo de compilación respecto a no usar
LTO. LTO `full` añade un pequeño porcentaje adicional a costa de 5–10× el tiempo de compilación.

### 3. CPU específica del destino {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # para máquinas en las que desplegarás directamente
# o para una línea base de ISA específica:
target_cpu = "x86_64-v3"
```

`native` habilita AVX2 / AVX-512 / BMI / FMA / lo que tenga el destino.
Para binarios release distribuidos en hardware heterogéneo, usa
`@multiversion` en funciones críticas (véase más abajo).

### 4. Promoción de nivel CBGR {#4-cbgr-tier-promotion}

Si `verum analyze --escape` muestra una tasa de promoción baja en una función
crítica, reescribe el código para que el compilador pueda demostrar ámbito local. Causas comunes
de escape:

- Almacenar una referencia en un registro que sobrevive al ámbito (usa
  `Heap<T>` para poseer o `Shared<T>` para compartir).
- Pasar una referencia a una función opaca (el compilador no puede ver
  qué ocurre con ella).
- Devolver una referencia desde una función cuyas entradas son todas poseídas
  (la referencia no tiene de qué tomar prestado).

Tras la reescritura, solicita `&checked T` explícitamente: el compilador
confirmará que la promoción fue posible.

### 5. Elige la estructura de datos adecuada {#5-choose-the-right-data-structure}

- **Búsquedas lineales con n pequeño**: `List<T>` vence a `Set<T>` hasta que el conjunto
  sea lo bastante grande para amortizar el hashing. Regla práctica: < 16 elementos,
  prefiere `List`.
- **Iteración ordenada + búsqueda**: `BTreeMap` frente a `Map`. El mismo compromiso O(log n)
  frente a O(1) que en Rust.
- **Productor/consumidor**: prefiere `channel` (MPSC) frente a `Mutex<List<T>>`
  + `Condvar`.

## Optimizaciones focalizadas {#targeted-optimisations}

### SIMD explícito mediante `core.simd` {#explicit-simd-via-core-simd}

El SIMD explícito requiere un destino de despliegue conocido. La consulta de
características de CPU de la plataforma no tiene implementación ejecutable, por lo que
`@cfg(target_has_feature("avx2"))` no puede establecer que el destino soporte
AVX2. Elige instrucciones solo cuando el destino de despliegue las garantice.

Consulta [`simd`](/es/docs/stdlib/simd).

### Despacho de CPU en tiempo de ejecución con `@multiversion` {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Compilación de una sola versión"}

`@multiversion` requiere al menos una entrada con nombre `variant = "features"`;
el front-end registra sus variantes, pero el compilador emite un único cuerpo
compilado sin despacho CPUID en tiempo de ejecución. Escribe la implementación
predeterminada de modo que sea completa y correcta por sí misma, ya que es la
única versión que se ejecuta.

:::

### `@inline(always)` y `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Úsalos con moderación: las heurísticas propias de LLVM son muy buenas. Resérvalos
para casos donde el perfilado demuestre que marcan diferencia.

### Sugerencias de desenrollado de bucles y vectorización {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // conteo posicional N, o @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // o posicional @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Optimización guiada por perfil (PGO) {#profile-guided-optimisation}

La optimización guiada por perfil (`--pgo`) no es compatible con `verum build`. Para compilaciones release, usa la optimización en tiempo de enlace (LTO) y los perfiles de compilación:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` expone `--release`, `--profile <NAME>`, `--lto thin|full` y los indicadores de inspección `--emit-*` (`--emit-llvm`, `--emit-asm`, `--emit-bc`, `--emit-vbc`); ni `--pgo` ni `--opt-level` se aceptan en la línea de comandos.

## Memoria / asignación {#memory-allocation}

### Usa `Shared<T>` / `Heap<T>` de forma deliberada {#use-shared-heap-deliberately}

Cada `Heap.new` / `Shared.new` es una asignación. Para una ruta crítica
que cree muchos valores en el heap de vida corta, considera:

1. **Un búfer local** reutilizado entre iteraciones.
2. **Una arena** (`core.mem.arena.GenerationalArena`) — una arena de incremento
   de bytes no genérica con crecimiento fijado por fragmentos y reinicio en bloque O(1).

### Prefiere `&[T]` frente a `List<T>` en parámetros {#prefer-t-over-list-in-parameters}

Aceptar `&List<T>` exige que el llamador tenga una `List` concreta; aceptar
`&[T]` es más general y permite que el llamador pase un slice, un arreglo
o un subrango de una `List`.

### Preasigna cuando se conoce el tamaño {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

frente a

```verum
let out: List<_> = iter.map(transform).collect();   // también dimensiona correctamente mediante size_hint()
```

La segunda forma puede ser equivalente si el iterador tiene un `size_hint`
preciso. Perfila ambas.

## Rendimiento asíncrono {#async-performance}

### No hagas `await` dentro de un guardia de `Mutex` {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` es síncrono y bloquea el hilo del sistema
operativo. Mantener su `MutexGuard` a través de un punto `.await` bloquea el
hilo trabajador y serializa otras tareas. Recopila el trabajo que necesitas,
suelta el guardia y luego haz `await`:

```verum
// No hagas esto
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // bloquea el hilo trabajador a través de .await
guard.commit(data);

// Haz esto
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### Usa `spawn_blocking` para trabajo limitado por CPU {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Reserva un hilo del grupo de hilos para que el ejecutor asíncrono siga procesando
otras tareas.

### Elige el ejecutor adecuado {#pick-the-right-executor}

Configura el planificador asíncrono bajo `[runtime].async_scheduler` en
`verum.toml`. `work_stealing` es el predeterminado (`multi_threaded` también está
disponible). Para cargas de trabajo monohilo sensibles a la latencia (juegos,
GUIs, sistemas embebidos), selecciona `single_threaded`: elimina la sobrecarga de
sincronización entre hilos en cada despertar de tarea.

## Rendimiento de la verificación {#verification-performance}

### Almacena en caché las pruebas SMT {#cache-smt-proofs}

Activado por defecto: los resultados se indexan por la huella SMT-LIB de la
obligación. Entre compilaciones, lo habitual es una tasa de aciertos de ~85%. Compruébalo:

```bash
verum smt-stats
```

### Evita cuantificadores no acotados {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` obliga al solucionador a sintetizar disparadores (*triggers*).
Siempre que sea posible, acota el cuantificador: `forall x in 0..n. P(x)`.

### Refleja predicados comunes {#reflect-common-predicates}

En lugar de incrustar un predicado de 10 líneas en 50 refinamientos distintos,
extráelo a una función reflejada. El solucionador reutiliza el axioma entre
obligaciones.

## Rendimiento en tiempo de compilación {#compile-time-performance}

Si `verum build` es lento en compilaciones limpias:

```toml
[profile.dev]
codegen_units = 256      # mayor paralelismo
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` muestra adónde va el tiempo. Puntos calientes habituales:

- Análisis semántico y análisis de escape de CBGR en código con muchos genéricos.
- Verificación formal cuando muchas funciones `@verify(formal)` conllevan
  obligaciones grandes.
- Reducción nativa AOT (de VBC a LLVM) cuando LTO es `full`.

## Véase también {#see-also}

- **[intrinsics](/es/docs/stdlib/intrinsics)** — primitivas de rendimiento de bajo
  nivel.
- **[simd](/es/docs/stdlib/simd)** — vectorización portable.
- **[Resolución de problemas](/es/docs/guides/troubleshooting)** — cuando el rendimiento es
  catastróficamente malo.
- **[Arquitectura → niveles de ejecución](/es/docs/architecture/runtime-tiers)**
  — el modelo de ejecución intérprete / AOT, los niveles de seguridad CBGR y
  los cinco perfiles de ejecución.
