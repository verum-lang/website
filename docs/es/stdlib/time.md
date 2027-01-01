---
sidebar_position: 2
title: time
description: "Duration, Instant, SystemTime, RFC 3339, cron, análisis de duraciones y Día juliano — tiempo monótono y tiempo de reloj de pared."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan para duration_parse, system_time, rfc3339, interval y cron (stable); duration, julian, stopwatch, instant y mod cuentan con cobertura parcial medida en el intérprete, mientras que la paridad AOT nativa se sigue por separado."
locale: "es"
canonicalId: "stdlib/time"
canonicalSha256: "b84d28f39ea73dae"
slug: "/es/docs/stdlib/time"
---

# `core.time` — Duraciones, instantes y calendarios {#core-time-durations-instants-calendars}

Tiempo monótono (`Instant`), tiempo de reloj de pared (`SystemTime`), duraciones con
signo en nanosegundos (`Duration`), marcas de tiempo RFC 3339, planificación con
crontab POSIX, análisis de duraciones legibles y conversiones de Día juliano.
`core.time` se ubica en **Ring 2 (`data`)**; los temporizadores repetitivos (`Interval` y
`AsyncInterval`) residen en [`core.async.interval`](/es/docs/stdlib/async#timers)
(Ring 3) porque `AsyncInterval` implementa `Stream`.

| Archivo | Contenido |
|---|---|
| `duration.vr` | `Duration` — lapso de tiempo con signo en nanosegundos + constructores sufijos en `Int` |
| `duration_parse.vr` | Analizador de cadenas de duración legibles (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — punto monótono en el tiempo |
| `stopwatch.vr` | `Stopwatch` — cronómetro monótono pausable (`start`, `stop`, `lap`, `elapsed`, `restart`) |
| `system_time.vr` | `SystemTime`, `SystemTimeError`, auxiliares de época Unix (`now_unix_*`, `epoch_seconds`) |
| `rfc3339.vr` | Analizador y formateador de marcas de tiempo RFC 3339 |
| `cron.vr` | Analizador de crontab POSIX de 5 campos y planificador de próximo disparo |
| `julian.vr` | Conversiones Día juliano ↔ Unix / Gregoriano (Richards 1998) |
| `mod.vr` | Espacio de nombres `Time` + reexportaciones |

## Inicio rápido {#quick-start}

```verum
mount core.time.{Duration, Instant};
mount core.time.rfc3339.{parse as parse_rfc3339, format_rfc3339};
mount core.time.duration_parse.{parse as parse_duration};

fn main() {
    let budget: Duration = parse_duration(&"250ms").unwrap();
    assert_eq(budget.as_millis(), 250);

    let started = Instant.now();
    let elapsed = started.elapsed();
    assert(elapsed.as_nanos() >= 0);

    let ts = parse_rfc3339(&"2026-06-15T12:30:00Z").unwrap();
    assert_eq(format_rfc3339(&ts), "2026-06-15T12:30:00Z");
}
```

### Elegir un tipo de tiempo {#choosing-a-time-type}

| Necesidad | Qué usar | Garantía del reloj |
|---|---|---|
| Lapso de tiempo, tiempo límite o delta aritmético | `Duration` (`core.time`) | Nanosegundos con signo (`Int`); analice cadenas legibles con `core.time.duration_parse.parse` |
| Medir latencia transcurrida o plazos | `Instant` / `Stopwatch` | Monótono — nunca retrocede ante cambios NTP o de horario de verano |
| Marca de tiempo de reloj de pared para registros o almacenamiento | `SystemTime` / `core.time.rfc3339` | UTC civil / época Unix; puede ajustarse al sincronizar el reloj |
| Planificación de calendario recurrente (`0 9 * * 1-5`) | `CronExpr` (`core.time.cron`) | Cálculo puro de próximo disparo en crontab POSIX de 5 campos en UTC |
| Fechas históricas / `julianday` de SQLite | `core.time.julian` | Gregoriano proléptico ↔ Día juliano / Día juliano modificado |
| Flujo periódico asíncrono de marcas de tiempo | [`core.async.interval`](/es/docs/stdlib/async#timers) | Implementa `Stream` sobre ejecutores asíncronos del Anillo 3 |

## Estado de los módulos {#module-status}

Cada módulo `core.time.*` lleva un estado de conformidad explícito — el mismo
contrato que [`core.base`](./base.md#module-status) y
[`core.collections`](./collections.md#module-status). La fila de estado es la
tabla de verdad sobre la API pública del módulo ejercitada por
`core-tests/time/<module>/` tanto bajo Nivel 0 (intérprete) como bajo Nivel 1
(AOT). La divergencia entre niveles es en sí misma un fallo de prueba.

| Estado | Significado |
|---|---|
| **complete** | Todo lo que exige **stable**, más el umbral de cobertura que el inventario de conformidad establece para su máxima calificación: leyes algebraicas fijadas mediante pruebas de propiedades, integración entre módulos de la biblioteca estándar verificada y los hallazgos de auditoría del módulo resueltos o encauzados. Un módulo **stable** pasa a **complete** cuando todo esto aterriza — ambos términos no son sinónimos. |
| **stable** | Cada método público cuenta con pruebas de conformidad bajo intérprete + AOT; leyes algebraicas fijadas. |
| **partial** | Subconjunto estable; el resto está bloqueado por defectos previos, documentados por módulo. |
| **regression-only** | Las pruebas quedan bloqueadas por defectos a nivel de lenguaje (reasignación de IDs de función en llamadas auxiliares entre módulos, resolución de `monotonic_nanos` impulsada por archivo, …). |
| **undocumented** | Instantánea del código fuente; aún sin fijación de conformidad en tiempo de ejecución. |
| **unverified** | La suite de conformidad no se ha ejecutado contra este módulo, por lo que nada en su fila es una medición. A diferencia de **undocumented**, el módulo SÍ está enrutado en `core-tests/`, pero no se ha registrado ningún resultado desde la verificación de actividad que comenzó a exigir uno. |

| Módulo | Estado | Suite de conformidad |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — los constructores/accesores basados en registros, la descomposición con signo, la salida de Debug negativa y la guarda de multiplicación `Int.MIN × -1` cuentan con cobertura de regresión. El ordenamiento de registros y `d / Int` en la canalización de pruebas siguen siendo limitaciones fijadas. Queda pendiente una revalidación nativa más amplia. |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — pasa bajo el intérprete y cubre el análisis de duraciones legibles e ISO 8601 junto con rutas de error estructuradas; la validación más amplia de paridad AOT sigue en seguimiento. |
| `instant.vr` | **partial** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` y `Time.monotonic` usan `core.intrinsics.runtime.time.monotonic_nanos`. La aritmética con signo, las comprobaciones de tiempo transcurrido y los viajes de ida y vuelta de registros pasan bajo el intérprete; los casos límite de saturación y el ordenamiento de registros siguen rastreándose por separado. |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — `Stopwatch` multiplataforma respaldado por `monotonic_nanos` y `Duration`, cubriendo `new`, `started`, `stopped`, `start`, `stop`, `reset`, `restart`, `elapsed`, `lap` e `is_running`. |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — `checked_add`/`checked_sub` con signo y normalización de acarreo que preservan `nanos ∈ [0, 1e9)`, semántica de línea temporal con signo donde `Maybe.None` señala desbordamiento de `Int64` mientras las marcas anteriores a la época siguen siendo válidas (coherente con `from_timestamp(-100)`), y entradas negativas normalizadas por suelo en `from_timestamp_millis`. El ordenamiento de registros sigue siendo una limitación conocida. |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — la cobertura del intérprete incluye formateo en UTC y con desplazamiento, división euclidiana de días anteriores a 1970 y análisis de ida y vuelta. |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — la cobertura del intérprete incluye la semántica de suelo de `decompose` y la alineación por minutos para instantes anteriores a la época. |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — las conversiones de calendario puras en `Int`/`Float` pasan bajo el intérprete y cubren casi todos los casos bajo AOT. |
| `mod.vr` | **partial** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — controles focalizados en el intérprete cubren duraciones de espera negativas, viajes de ida y vuelta de constructores/accesores de reloj en vivo y acotamiento monótono/`Instant`; los casos límite de formateo siguen rastreándose por separado. |

La cobertura del intérprete y la cobertura nativa son independientes. Las auditorías por módulo
registran las comprobaciones nativas pendientes, incluidas las rutas de porciones de bytes y despacho de métodos.
Un resultado `stable` en el intérprete no establece paridad AOT; la promoción a
`complete` requiere la cobertura definida en la [convención de estados](./status-convention.md).

La tabla de estado es la verdad en tiempo de ejecución, no la anotación `lifecycle`
del archivo: `lifecycle: Lifecycle.Definition` en `@arch_module(...)` es la
declaración de ciclo de vida del módulo fuente, mientras que la tabla anterior
registra lo que el entorno de ejecución entrega actualmente. Cuando ambos
divergen, la tabla es la fuente de verdad para quienes llaman a la API.

---

## `Duration` {#duration}

Lapso de tiempo con resolución de nanosegundos.

### Construcción {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| Constructor | Alias corto | Significado |
|---|---|---|
| `Duration.zero()` | — | Duración de longitud cero (`0 ns`) |
| `Duration.max_value()` | — | Máxima duración con signo representable (`Int.max_value()` ns) |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` nanosegundos (con signo) |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` microsegundos (con signo) |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` milisegundos (con signo) |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` segundos (con signo) |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` minutos (con signo) |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` horas (con signo) |
| `Duration.from_days(n)` | — | `n` días de 24 horas (con signo) |
| `Duration.from_weeks(n)` | — | `n` semanas de 7 días (con signo) |
| `Duration.from_secs_f64(f)` | — | Segundos fraccionarios truncados hacia cero a nanosegundos |

`Duration` tiene **signo**, y cada constructor conserva el signo:
`Duration.from_nanos(-1).as_nanos()` es `-1`, no cero. La resta
mantiene un resultado negativo en lugar de recortar — recurre a
`saturating_sub` cuando quieras recortar a cero. Esto es lo que permite que
`duration_parse.parse(&Text.from("-15m"))` signifique quince minutos
hacia atrás, y coincide con Go, Java y C++ en lugar de Rust.

`Duration.zero()` y `Duration.max_value()` son métodos estáticos (no existen
constantes asociadas `Duration.ZERO` ni `Duration.MAX`). Los constructores
cortos (`Duration.nanos`, `.micros`, `.millis`, `.secs`, `.mins`,
`.hours`) delegan directamente en la misma representación que sus
equivalentes `from_*`.

### Azúcar sintáctico para literales (en cualquier entero) {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// La familia se detiene en `hours` a propósito: refleja exactamente los
// constructores cortos propios de `Duration`, sin sinónimos. Para lapsos más largos nombra
// el constructor — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### Inspección {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### Aritmética {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// El escalado es por `Int`. No hay multiplicación por factor flotante ni
// `saturating_div`: la división solo puede fallar ante un divisor cero, lo cual
// `checked_div` ya informa.
```

Implementa `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Default`, `Clone`, `Copy`, `Hash`, `Debug` y `Display` (y expone `public nanos: Int` además de las constantes de escala de unidades `NANOS_PER_MICRO`, `NANOS_PER_MILLI`, `NANOS_PER_SEC`, `NANOS_PER_MIN`, `NANOS_PER_HOUR`, `MILLIS_PER_SEC`, `MICROS_PER_SEC`).
Todos los constructores puros de `Duration`, los accesores de unidades, `is_zero()` y
los métodos aritméticos `checked_*` / `saturating_*` se declaran `pure fn`, por lo que
se componen directamente dentro de combinadores síncronos como
`Maybe.and_then` sin provocar un error de restricción `excludes {Async}`.

---

## `Instant` — tiempo monótono {#instant-monotonic-time}

Siempre avanza hacia adelante. No le afectan los ajustes del reloj de pared (NTP, horario de verano,
cambios manuales de hora). Úsalo para medir tiempo transcurrido.

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // desde este instante
i.duration_since(earlier) -> Maybe<Duration>   // None si i < earlier
i.saturating_duration_since(earlier) -> Duration  // cero si i < earlier

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // comparación
```

`Instant` implementa `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Clone`, `Copy`,
`Hash`, `Debug` y `Display` (además de `Sub<Instant, Output = Duration>`).

Importa `core.base.protocols.Ord` con `mount` para comparar dos instantes con `cmp`. Para
`early = Instant.from_nanos(17)` y `late = Instant.from_nanos(43)`,
`early.cmp(&late)` devuelve `Ordering.Less`. Intercambiar los argumentos devuelve
`Ordering.Greater`. Comparar un instante consigo mismo devuelve `Ordering.Equal`.

### Medición típica {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — cronometraje monótono pausable {#stopwatch}

Cronómetro monótono multiplataforma que sigue el mismo patrón de declaración
única que `Instant` y `Duration`. Las lecturas de reloj delegan en
`core.intrinsics.runtime.time.monotonic_nanos`, y los lapsos transcurridos devuelven
valores canónicos de `Duration`. Implementa `Clone` y `Copy`.

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // creado en ejecución
Stopwatch.started() -> Stopwatch    // alias explícito de new()
Stopwatch.stopped() -> Stopwatch    // creado en pausa en 0 ns

sw.start()                          // reanudar (sin efecto si ya está en ejecución)
sw.stop()                           // pausar, conservando el tiempo transcurrido acumulado
sw.reset()                          // borrar el tiempo transcurrido y detener
sw.restart()                        // borrar el tiempo transcurrido e iniciar de inmediato
sw.elapsed() -> Duration            // tiempo total acumulado + duración de la ejecución actual
sw.lap() -> Duration                // devuelve el tiempo transcurrido y reinicia el contador (mantiene el estado de ejecución)
sw.is_running() -> Bool
```

```verum
mount core.time.{Stopwatch, Duration};

fn measure_phases() -> (Duration, Duration) {
    let mut sw = Stopwatch.started();
    let phase1 = sw.lap();
    sw.stop();
    let paused = sw.elapsed();
    sw.start();
    let phase2 = sw.elapsed();
    assert(paused >= Duration.zero());
    (phase1, phase2)
}
```

---

## `SystemTime` — tiempo de reloj de pared {#systemtime-wall-clock-time}

Vinculado al tiempo del mundo real. Sujeto a ajustes (NTP, horario de verano, segundos intercalares).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z (función estática)
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // segundos Unix enteros
t.timestamp_millis() -> Int              // milisegundos Unix
t.timestamp_nanos() -> Int               // nanosegundos Unix
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` es posterior a `self`
    | Overflow;                    // el lapso no cabe en nanosegundos Int64

err.duration() -> Duration         // el lapso hacia atrás; cero para `Overflow`
```

`core.time.system_time` también exporta funciones libres de conveniencia para marcas de tiempo Unix de reloj de pared: `now_unix_ns()`, `now_unix_us()`, `now_unix_ms()`, `now_unix_s()` y `epoch_seconds()` (alias de `now_unix_s()`).

### Auxiliar de época Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### Cuándo usar cuál {#when-to-use-which}

| Necesidad | Usar |
|---|---|
| Medir tiempo transcurrido | `Instant` |
| Cronometraje con pausa / reanudación / vueltas | `Stopwatch` |
| Planificar trabajo futuro | `Instant.now() + duration` |
| Marca de tiempo para registros o visualización al usuario | `SystemTime` |
| Comparar con `mtime` del sistema de archivos | `SystemTime` |
| Almacenar como registro persistente | `SystemTime` (convertir a época UNIX) |

---

## Espera {#sleep}

```verum
Time.sleep(duration)                            // bloqueante
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // asíncrono (de core.async)
sleep_until(instant).await
```

---

## Intervalos repetitivos (`core.async.interval`) {#repeating-intervals-core-async-interval}

`Interval` (`tick() -> Int` bloqueante) y `AsyncInterval` (`Stream` con `Item = ()`) residen en **`core.async.interval`** (Ring 3), no en `core.time`, porque `AsyncInterval` depende de `core.async.poll` y `core.async.stream`.

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

Consulta **[`core.async` → Temporizadores e intervalos](/es/docs/stdlib/async#timers)** para la referencia completa de la API y la tabla comparativa entre `core.async.interval.Interval`, `core.async.interval.AsyncInterval`, `core.async.timer.TimerInterval` y `core.async.stream.StreamInterval`.

---

## Espacio de nombres `Time` {#time-namespace}

Métodos estáticos de conveniencia. El tiempo de reloj de pared no está aquí deliberadamente:
es una capacidad a la que se accede mediante el contexto `Clock`, no un método estático
que cualquiera pueda invocar. Para obtener un punto monótono, usa `Instant.now()`.

```verum
Time.now() -> Duration                  // monótono, desde la época
Time.monotonic() -> Int                 // nanosegundos sin procesar
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## Intrínsecos de bajo nivel {#low-level-intrinsics}

Estos intrínsecos `@requires_runtime` residen en `core.intrinsics.runtime.time`
(no se reexportan desde `core.time`) y respaldan las API de alto nivel `Instant`,
`SystemTime`, `Stopwatch` y `Time`:

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / equivalente
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / equivalente
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## Marcas de tiempo para registros {#timestamps-for-logs}

Modismo habitual — registrar el tiempo absoluto y el tiempo monótono transcurrido:

```verum
type LogLine is {
    wall_time: SystemTime,
    elapsed_ms: Int,
    message: Text,
};

fn now_line(msg: Text, program_start: Instant) -> LogLine {
    LogLine {
        wall_time: SystemTime.now(),
        elapsed_ms: program_start.elapsed().as_millis(),
        message: msg,
    }
}
```

---

## `rfc3339` — marcas de tiempo ISO 8601 {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// Analizar.
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// Formatear.
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Gramática completa de RFC 3339 con aritmética de fechas civil-desde-días de Howard Hinnant
(sin dependencia externa de intrínsecos matemáticos). Separadores `T` / `Z`
insensibles a mayúsculas y minúsculas, tolerancia de espacio en lugar de `T`,
fracciones con precisión de nanosegundos (rellenadas/truncadas a 9 dígitos),
desplazamiento conservado al analizar y aplicado para trasladar `unix_seconds`
a UTC verdadero. `core.time.rfc3339` también exporta `format_utc_with_nanos`,
`format_iso8601_basic`, `now_utc`, `add_seconds` y `diff_seconds`.
`Rfc3339Time` deriva `Eq`, `Clone` y `Debug`, y `Rfc3339Error`
(`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`) implementa
`Display`, `Debug`, `PartialEq` y `Eq`. Los segundos intercalares `:60` anteriores a 2012
se aceptan al analizar y se colapsan a `:59` en la salida en segundos Unix.

## `cron` — evaluador de expresiones crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

Las planificaciones mal formadas devuelven `CronError` (`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`, implementando `Display`, `Debug`, `PartialEq` y `Eq`).

Analiza el crontab POSIX de 5 campos:

```
┌─── minuto (0-59)
│ ┌── hora (0-23)
│ │ ┌─ día del mes (1-31)
│ │ │ ┌ mes (1-12; JAN-DEC)
│ │ │ │ ┌ día de la semana (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

Cada forma sintáctica (`*`, literal, `a-b`, `a-b/s`, `*/s`, `a,b,c`),
alias `JAN..DEC` / `SUN..SAT` insensibles a mayúsculas y minúsculas, y semántica OR de vixie-cron
cuando tanto DOM como DOW están restringidos explícitamente
(el comportamiento predeterminado de cron desde la reescritura de Paul Vixie en 1987).

`next_after_unix` usa planificación con salto por campo más grueso para reducir
el barrido en el peor caso de minuto a minuto a mes a mes
cuando está lejos de una coincidencia. Un techo de búsqueda de 8 años protege contra
especificaciones patológicas que no admiten ningún disparo.

---

## `duration_parse` — cadenas de duración legibles {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 h + 30 min
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ms
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 s
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // lapso negativo
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

Se reconocen dos gramáticas:

| Forma | Ejemplo | Notas |
|-------|---------|-------|
| Estilo Go compacto | `1h30m`, `500ms`, `2h 30m` | tolera espacios en blanco; admite fracciones |
| Duración ISO 8601 | `PT1H30M`, `P1D`, `PT0.5S` | archivos de configuración entre lenguajes |

### Unidades soportadas {#supported-units}

| Unidad | Sufijo | Ejemplo |
|--------|--------|---------|
| nanosegundos | `ns` | `100ns` |
| microsegundos | `us` / `µs` | `250us` |
| milisegundos | `ms` | `500ms` |
| segundos | `s` | `30s` |
| minutos | `m` | `5m` |
| horas | `h` | `2h` |
| días | `d` | `7d` |
| semanas | `w` | `1w` |

Se usa en archivos de configuración (`timeout = "30s"`), banderas de CLI (`--interval 5m`)
y APIs de planificación. Las entradas de más de `MAX_DURATION_INPUT_BYTES` (`256`)
se rechazan antes del análisis. `DurationParseError`
(`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`)
implementa `Display`, `Debug`, `PartialEq` y `Eq`; los errores tipográficos afloran como
`DurationParseError.UnknownUnit` en lugar de asumir silenciosamente un valor por defecto.

## `julian` — Día juliano ↔ Unix / Gregoriano {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

El Día juliano (JD) es el recuento continuo de días desde el mediodía UTC del
4713-01-01 a. C. (calendario juliano proléptico). `julianday(...)` / `strftime('%J', ...)` de SQLite
almacenan marcas de tiempo de esta
forma; los cálculos astronómicos y de efemérides también lo utilizan.

### Constantes de época {#epoch-constants}

| Constante | Valor | Referencia |
|-----------|-------|------------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | Base del Día juliano modificado (1858-11-17) |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | Escalas enteras de día (`SECS_PER_DAY_F`, `MILLIS_PER_DAY_F` para `Float64`) |

### Superficie de conversión {#conversion-surface}

```verum
public fn julian_from_unix_ms(ms: Int64) -> Float64;
public fn unix_ms_from_julian(jd: Float64) -> Int64;
public fn julian_from_unix_secs(s: Int64) -> Float64;
public fn unix_secs_from_julian(jd: Float64) -> Int64;

public fn julian_from_ymd(year: Int, month: Int, day: Int) -> Float64;
public fn ymd_from_julian(jd: Float64) -> (Int, Int, Int);

public fn time_fraction_from_hms(hour: Int, min: Int, sec: Int, ms: Int) -> Float64;
public fn hms_from_julian(jd: Float64) -> (Int, Int, Int, Int);  // (h, m, s, ms)

public fn julian_from_gregorian(y: Int, mo: Int, d: Int,
                                h: Int, mi: Int, s: Int, ms: Int) -> Float64;
public fn gregorian_from_julian(jd: Float64)
    -> (Int, Int, Int, Int, Int, Int, Int);  // (y, mo, d, h, mi, s, ms)

public fn mjd_from_julian(jd: Float64) -> Float64;
public fn julian_from_mjd(mjd: Float64) -> Float64;
```

Los algoritmos son los de Richards (*Mapping Time*, 1998). La ruta del número de día
usa aritmética entera; solo la fracción de hora del día emplea
`Float64` — la mantisa de 53 bits de Float64 conserva la resolución de milisegundos
sin pérdidas durante ±80 millones de años en torno a 1970.

---

## Limitaciones conocidas {#open-defects}

`Duration` tiene signo: `Duration.nanos(-1).as_nanos()` y
`Duration.from_nanos(-1).as_nanos()` devuelven ambos `-1`, y
`duration_parse.parse(&Text.from("-15m"))` acepta un lapso negativo.
`duration_since` informa `Overflow` más allá del rango de nanosegundos de `Int64`
en lugar de envolver el resultado. Las limitaciones restantes se enumeran a continuación.

| Módulo | Limitación actual | Notas |
|---|---|---|
| `cron.vr` | Sin soporte para extensiones vixie-cron (`@hourly`/`W`/`L`/`#n`). | Solo se analizan expresiones crontab POSIX estándar de 5 campos. |

## Véase también {#see-also}

- **[async → temporizadores](/es/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/es/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/es/docs/stdlib/sys)** — equivalentes de plataforma `clock_gettime` / libSystem.
- **[`stdlib/database`](/es/docs/stdlib/database)** — SQLite nativo consume `julian` para marcas de tiempo `julianday(...)` / `date(...)`.