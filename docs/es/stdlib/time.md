---
sidebar_position: 2
title: time
description: Duration, Instant, SystemTime, Interval — tiempo monótono y tiempo de reloj de pared.
status: partial
locale: "es"
canonicalId: "stdlib/time"
canonicalSha256: "68a27c2fe22d9018"
slug: "/es/docs/stdlib/time"
---

# `core.time` — Duraciones, instantes y temporizadores {#core-time-durations-instants-timers}

Tiempo monótono (`Instant`), tiempo de reloj de pared (`SystemTime`), duraciones
y flujos de intervalos.

| Archivo | Contenido |
|---|---|
| `duration.vr` | `Duration` — lapso de tiempo |
| `duration_parse.vr` | Analizador de cadenas de duración legibles (`"1h30m"`, `"500ms"`, ISO 8601 `"PT…"`) |
| `instant.vr` | `Instant` — punto monótono en el tiempo |
| `system_time.vr` | `SystemTime`, `SystemTimeError` |
| `interval.vr` | `Interval`, `AsyncInterval` — flujos de pulsos |
| `rfc3339.vr` | Analizador y formateador de marcas de tiempo RFC 3339 |
| `cron.vr` | Analizador de crontab POSIX de 5 campos y planificador de próximo disparo |
| `julian.vr` | Conversiones Día juliano ↔ Unix / Gregoriano (Richards 1998) |
| `mod.vr` | Espacio de nombres `Time` + reexportaciones |

## Estado de los módulos {#module-status}

Cada módulo `core.time.*` lleva un estado de conformidad explícito — el mismo
contrato que [`core.base`](./base.md#module-status) y
[`core.collections`](./collections.md#module-status). La fila de estado es la
tabla de verdad sobre la API pública del módulo ejercitada por
`core-tests/time/<module>/` tanto bajo Nivel 0 (intérprete) como bajo Nivel 2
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
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — en verde bajo el intérprete; AOT pasa la mayor parte de la suite (queda una pequeña cola; la subsuite unitaria vuelve a ejecutarse en 34/34 — los fallos residuales corresponden a la inestabilidad de fallo de compilación de capa 4, no a defectos de valor; el par histórico de rutas de error está CERRADO mediante cuatro correcciones apiladas que culminan en el contrato de plausibilidad sin texto). |
| `instant.vr` | **unverified** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` y `Time.monotonic` usan `core.intrinsics.runtime.time.monotonic_nanos`. La aritmética con signo y los viajes de ida y vuelta de registros cuentan con controles focalizados; el ordenamiento de registros sigue fijado. El reloj es relativo al proceso, por lo que los controles de resta deben comenzar lejos de cero. |
| `system_time.vr`    | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — intérprete 55/56 (1 rojo = fijación de ordenamiento). `checked_add`/`checked_sub` con signo y normalización de acarreo (el invariante `nanos ∈ [0,1e9)` se cumplía para duraciones negativas antes de la corrección solo por suerte); **semántica de línea temporal con signo** — `Maybe.None` solo señala desbordamiento de Int64, los resultados anteriores a la época son válidos (coherente con `from_timestamp(-100)`); `from_timestamp_millis` normaliza por suelo las entradas negativas. Fijado en `regression_test.vr §B–§D`. |
| `interval.vr` | **stable** | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) — la cobertura del intérprete incluye integración bloqueante de `tick()` y el recorte de período negativo. El sondeo asíncrono en vivo requiere cobertura separada del ejecutor. |
| `rfc3339.vr`        | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — en verde bajo el intérprete. **Formateo anterior a 1970 corregido** (división truncada→euclidiana de días; `format_utc(-1)` mostraba "1970-01-01T00:00:01Z" antes de la corrección) y viaje de ida y vuelta fijado (`regression_test.vr §E`). Las pruebas unitarias de desplazamiento eran defectuosas en sí mismas (fechas de 2026 con expectativas ancladas a la época) — corregido. |
| `cron.vr`           | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — toda la suite pasa bajo el intérprete, incluida la semántica de suelo de `decompose` y la alineación por minutos para instantes anteriores a la época.  |
| `julian.vr`         | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — en verde bajo el intérprete, y todos los casos menos uno bajo AOT — el mejor de la familia, al ser matemática pura de Int/Float sin recorrido de porciones de bytes. |
| `mod.vr` | **unverified** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — controles focalizados en el intérprete cubren duraciones de espera negativas, viajes de ida y vuelta de constructores/accesores de reloj en vivo, acotamiento monótono/`Instant` y bloqueo de `Interval.tick()`, además del comportamiento de período perdido y período cero. |

La cobertura del intérprete y la cobertura nativa son independientes. Las auditorías por módulo
registran las comprobaciones nativas pendientes, incluidas las rutas de porciones de bytes y despacho de métodos.
Un resultado `stable` en el intérprete no establece paridad AOT; la promoción a
`complete` requiere la cobertura definida en la [convención de estados](./status-convention.md).

La tabla de estado es la verdad en tiempo de ejecución, no la anotación `lifecycle`
del archivo: `lifecycle: Lifecycle.Theorem("v0.1")` es el ciclo de vida de la *especificación*
(lo que promete el contrato); la tabla anterior es el
ciclo de vida de la *implementación* (lo que el entorno de ejecución entrega actualmente).
Cuando ambos divergen, la tabla es la fuente de verdad para quienes llaman a la API.

---

## `Duration` {#duration}

Lapso de tiempo con resolución de nanosegundos.

### Construcción {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| | |
|---|---|
| `Duration.from_secs(secs)` |  |
| `Duration.from_millis(ms)` |  |
| `Duration.from_micros(us)` |  |
| `Duration.from_nanos(ns)` |  |
| `Duration.from_secs_f64(f)` |  |
| `Duration.ZERO` |  |
| `Duration.MAX` |  |

`Duration` tiene **signo**, y cada constructor conserva el signo:
`Duration.from_nanos(-1).as_nanos()` es `-1`, no cero. La resta
mantiene un resultado negativo en lugar de recortar — recurre a
`saturating_sub` cuando quieras recortar a cero. Esto es lo que permite que
`duration_parse.parse(&Text.from("-15m"))` signifique quince minutos
hacia atrás, y coincide con Go, Java y C++ en lugar de Rust.

Cada constructor tiene un alias corto sin el prefijo `from_` —
`Duration.nanos(n)`, `.micros(n)`, `.millis(n)`, `.secs(n)` — y las
dos grafías son la misma función.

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

Implementa `Eq`, `Ord`, `Clone`, `Copy`, `Hash`, `Debug`, `Display`.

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
i + duration        i - duration
i < other    i == other                   // comparación
```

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

## `SystemTime` — tiempo de reloj de pared {#systemtime-wall-clock-time}

Vinculado al tiempo del mundo real. Sujeto a ajustes (NTP, horario de verano, segundos intercalares).

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH                    // 1970-01-01T00:00:00Z

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.elapsed() -> Result<Duration, SystemTimeError>
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` es posterior a `self`
    | Overflow;                    // el lapso no cabe en nanosegundos Int64

err.duration() -> Duration         // el lapso hacia atrás; cero para `Overflow`
```

### Auxiliar de época Unix {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH)
    .unwrap_or(Duration.ZERO)
    .as_millis();
```

### Cuándo usar cuál {#when-to-use-which}

| Necesidad | Usar |
|---|---|
| Medir tiempo transcurrido | `Instant` |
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

## `Interval` — temporizador repetitivo {#interval-repeating-timer}

Hay dos tipos, y elegir el incorrecto es el error habitual: `Interval`
**bloquea el hilo llamador**, mientras que `AsyncInterval` es un `Stream`.

```verum
Interval.new(period: Duration) -> Interval        // primer pulso tras un período
Interval.immediate(period: Duration) -> Interval  // el primer pulso se dispara de inmediato

iv.tick() -> Int          // BLOQUEA hasta el siguiente pulso; véase más abajo
iv.period() -> Duration
iv.reset()                // siguiente pulso un período completo a partir de ahora
```

`tick()` devuelve **cuántos períodos transcurrieron**, normalmente `1`. Un
llamador lento que perdió pulsos obtiene el recuento de los que se retrasó, y la
planificación avanza más allá de ellos — así el intervalo no acumula deriva,
y tú decides qué significa un pulso perdido:

```verum
let mut iv = Interval.new(1.secs());
loop {
    let missed = iv.tick() - 1;
    if missed > 0 {
        print(f"fell behind by {missed} tick(s)");
    }
    heartbeat();
}
```

No existe un parámetro `MissedTickBehavior`: el valor de retorno es el informe,
y ponerse al día es la política fija.

### `AsyncInterval` — la forma de flujo {#asyncinterval-the-stream-form}

```verum
interval(period: Duration) -> AsyncInterval
interval_ms(ms: Int) -> AsyncInterval
AsyncInterval.new(period) -> AsyncInterval
aiv.reset()
```

Implementa `Stream` con `Item = ()`, por lo que se compone con los combinadores
de flujo en lugar de ser pulsado manualmente:

```verum
interval(Duration.millis(100))
    .take(5)
    .for_each(|_| { print("tick"); })
    .await;
```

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

```verum
monotonic_nanos() -> UInt64              // CLOCK_MONOTONIC / equivalente
realtime_nanos() -> UInt64               // CLOCK_REALTIME / equivalente
realtime_secs() -> Int64
sleep_ms(ms)                             sleep_ns(ns)
```

Estos son los intrínsecos `@requires_runtime` que respaldan la API de alto nivel.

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
a UTC verdadero. Los campos fuera de rango se tipan como
`Rfc3339Error.OutOfRange`. Los segundos intercalares `:60` anteriores a 2012
se aceptan al analizar y se colapsan a `:59` en la salida en segundos Unix.

## `cron` — evaluador de expresiones crontab {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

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
y APIs de planificación. Los errores tipográficos afloran como `DurationParseError.UnknownUnit`
en lugar de asumir silenciosamente un valor por defecto.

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

## Defectos abiertos {#open-defects}

`Duration` tiene signo: `Duration.nanos(-1).as_nanos()` y
`Duration.from_nanos(-1).as_nanos()` devuelven ambos `-1`, y
`duration_parse.parse(&Text.from("-15m"))` acepta un lapso negativo.
`duration_since` informa `Overflow` más allá del rango de nanosegundos de Int64
en lugar de envolver el resultado. Las limitaciones restantes se enumeran a continuación.

| ID | Módulo | Superficie | Vía de resolución |
|---|---|---|---|
| `cron §A` | `cron.vr` | Sin soporte para extensiones vixie-cron (`@hourly`/`W`/`L`/`#n`). | Una brecha funcional documentada; la forma que adoptaría es una bandera `extensions: bool` en el constructor. |
| `rfc3339 §A/§B/§C` | `rfc3339.vr` | Faltan fijaciones para fracción vacía / truncamiento de 10+ dígitos / desplazamiento fuera de rango. | Fijaciones para los tres casos más una guarda de frontera. |
| `interval §A/§B` | `interval.vr` | Pruebas en vivo de `Interval.tick()` bloqueante y `AsyncInterval.poll_next` bloqueadas por el marcador `@slow` + arnés del ejecutor. | Fijar en `vcs/specs/L2-standard/async/` una vez aterrice el arnés del ejecutor. |

## Véase también {#see-also}

- **[async → temporizadores](/es/docs/stdlib/async#timers)** — `sleep`, `timeout`, `Interval`.
- **[intrinsics](/es/docs/stdlib/intrinsics)** — `monotonic_nanos`, `rdtsc`, `rdtscp`.
- **[sys](/es/docs/stdlib/sys)** — equivalentes de plataforma `clock_gettime` / libSystem.
- **[`stdlib/database`](/es/docs/stdlib/database)** — SQLite nativo consume `julian` para marcas de tiempo `julianday(...)` / `date(...)`.