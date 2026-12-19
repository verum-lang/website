---
sidebar_position: 1
title: base
description: El preludio de Verum — Maybe, Result, Iterator, protocolos de operadores, panic, env y celdas.
status: partial
locale: "es"
canonicalId: "stdlib/base"
canonicalSha256: "c6bdfcb18e1bb275"
slug: "/es/docs/stdlib/base"
---

# `core.base` — Tipos y protocolos fundamentales {#core-base-foundational-types-and-protocols}

Todo lo que pertenece a `core.base` se carga mediante el preludio; no es necesario usar `mount` para importarlo. Contiene los tipos y protocolos que todos los demás módulos asumen.

Esta página enumera **todos** los elementos públicos.

| Archivo | Qué contiene |
|---|---|
| `maybe.vr` | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe` |
| `result.vr` | `Result<T,E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | `Ordering` |
| `ops.vr` | `ControlFlow<B,C>`, `Try`, `FromResidual`, `Never`, `Drop` |
| `protocols.vr` | los protocolos de operadores y capacidades (Eq, Ord, Hash, Clone, Copy, Default, Debug, Display, Send, Sync, Add..Shr, From/Into, Deref/AsRef, Numeric, …) |
| `iterator.vr` | protocolo `Iterator` + más de 30 adaptadores |
| `cell.vr` | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut` |
| `memory.vr` | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<P>`, `ManuallyDrop<T>`, `MaybeUninit<T>` |
| `panic.vr` | `panic`, `assert`, `unreachable`, `todo`, `catch_unwind`, `PanicInfo` |
| *(uuid, ulid, nanoid, snowflake)* | **trasladado** | Los generadores de identificadores ahora viven en [`core.id`](/es/docs/stdlib/id). Leen un reloj de pared y extraen entropía, por lo que no son primitivas del lenguaje — `core.base.snowflake` afirmaba que un ID Snowflake pertenece junto a `Maybe` y `Result`. |
| `env.vr`             | **parcial** | Argumentos del proceso, variables de entorno, estado de salida y ubicaciones estándar. [Pruebas de conformidad de entorno](https://github.com/verum-lang/verum/tree/main/core-tests/base/env). |
| `data.vr` | `Data` (valor dinámico similar a JSON), `parse_json` |
| `serde.vr` | `Serialize`, `Deserialize`, `Serializer`, `Deserializer` |
| `error.vr` | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain` |
| `log.vr` | `LogLevel`, `Logger`, `LogRecord`, `trace`/`debug`/`info`/`warn`/`error` |
| `coinductive.vr` | análisis correcursivo (`CorecursiveCall`, `check_productivity`, `bisimilar_up_to`) |
| `primitives.vr` | métodos inherentes en `Int`, `Float`, `Bool`, `Char`, `Byte` |

## Estado de los módulos {#module-status}

Cada módulo `core.base.*` tiene un estado de conformidad explícito para que sepas en qué puedes confiar hoy frente a lo que sigue en desarrollo. El estado es la tabla de verdad sobre la superficie de la API pública del módulo ejercitada por `core-tests/base/<module>/` tanto bajo `verum test --interp` (intérprete VBC de Nivel 0) como bajo `verum test --aot` (LLVM AOT de Nivel 2). El mismo archivo fuente DEBE pasar ambos; la divergencia entre intérprete y AOT es en sí misma un fallo de prueba (consulta [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests) para ver el contrato de descubrimiento).

| Estado | Significado |
|---|---|
| **complete** | Todo lo que exige **stable**, más el umbral de cobertura que el inventario de conformidad establece para su máxima calificación: leyes algebraicas fijadas mediante pruebas de propiedades, integración entre módulos de la biblioteca estándar verificada y los hallazgos de auditoría del módulo resueltos o encauzados. Un módulo **stable** pasa a **complete** cuando todo esto aterriza; ambos términos no son sinónimos. |
| **stable** | Cada método público cuenta con pruebas de conformidad bajo `--interp` y `--aot`. Las leyes algebraicas están fijadas mediante pruebas de propiedades exhaustivas o de dominio amplio. La integración entre módulos de la biblioteca estándar está verificada. Es seguro depender de él en producción. |
| **partial** | Un subconjunto de la API pública tiene pruebas de conformidad y es estable. El resto se ejercita en `regression_test.vr` mediante pruebas marcadas con `@ignore` que fijan los defectos específicos que bloquean la cobertura. La superficie de API no ignorada es segura; todo lo demás se documenta por módulo bajo «Defectos abiertos». |
| **regression-only** | El módulo está bloqueado por defectos previos de la biblioteca estándar o del lenguaje (reasignación de IDs de función, despacho de métodos por defecto impulsado por archivo, seguimiento de generación CBGR en `&Text` devuelto, …). Las pruebas de API pública aún no pasan; solo existen regresiones marcadas con `@ignore` para fijar las formas de los errores. Evítalo en producción hasta que sea promovido. |
| **undocumented** | La documentación de esta referencia es autoritativa, pero el módulo aún no ha pasado por la suite de conformidad `core-tests/`. La página actual es una instantánea aproximada del código fuente; puede diferir del comportamiento en tiempo de ejecución. |
| **unverified** | La suite de conformidad no se ha ejecutado contra este módulo, por lo que nada en esta fila constituye una medición. A diferencia de **undocumented**, el módulo SÍ está enrutado en `core-tests/`, pero no se ha registrado ningún resultado desde la verificación de actividad que comenzó a exigir uno. |

| Módulo | Estado | Suite de conformidad |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — las suites unitarias, de propiedades y de integración están todas en verde bajo el intérprete. `Maybe<T>` implementa `Deref`, y un `None` aislado se resuelve frente al tipo esperado en lugar de frente al primer padre registrado. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — las suites unitarias, de propiedades, de integración, de bloques `try` y del protocolo `Try` están todas en verde bajo el intérprete.  |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — el despachador inserta en línea `Int.cmp`, `Float.cmp` (NaN compara Equal), `Bool.cmp` (false &lt; true) y `Text.cmp`. Las comparaciones a través de una referencia — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — siguen la misma ruta que las comparaciones sobre valores. `f"{x}"` se enruta a través de un `implement Display for T` definido por el usuario cuando existe. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — las suites unitarias, de propiedades, de integración y de regresión están en verde bajo el intérprete, cubriendo toda la superficie de `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop`.  |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — las suites unitarias, de propiedades, de integración y agnósticas de protocolo están en verde bajo el intérprete, cubriendo los protocolos de operadores y capacidades: `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into` y desde `Add` hasta `Shr`.  |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — las suites básica, de propiedades, de integración, agnóstica de protocolo y de regresión están en verde bajo el intérprete; la suite unitaria tiene una cola documentada de casos diferidos. **Los transductores funcionan de extremo a extremo.** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect` y `.compose2` se ejecutan correctamente a través de `.transduce(…)`, y `.take`, `.drop`, `.drop_while` y `.dedupe` a través de `.transduce_stateful(…)` — medido sobre `[1, 2, 3, 4]`, `compose2(map(x*2), filter(>4))` devuelve `6 8`. `Range.reduce_with` responde. **Diferido:** `reduce_with` se rechaza en un iterador cuya implementación de `Iterator` vive en un módulo distinto al que declara el protocolo — `xs.iter()`, `xs.into_iter()`, `Deque.iter()` y `"ab".chars()` informan un desajuste de tipos en el retorno del reductor, mientras que `(1..4)` y cada adaptador (`.map`, `.take`, `.rev`, `.filter`) responden. Insertar cualquier adaptador sobre un receptor rechazado lo rescata. |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — la familia `Cell` es estable, y desreferenciar un guardia de `RefCell` produce el valor: `*rc.borrow()` sobre un `RefCell<Int>` que contiene 42 devuelve 42. Lo que aún NO funciona es alcanzar un método A TRAVÉS del guardia sin escribir el `*`: una llamada como `guard.some_method()` se resuelve contra el tipo del guardia en lugar del tipo del valor, así que escribe la desreferenciación explícitamente hasta que se corrija. `LazyCell` ahora también se desreferencia — `*cell` calcula el valor en la primera lectura y devuelve el valor almacenado en caché después, llamando al inicializador exactamente una vez — de modo que `force()`, que devuelve por valor y por tanto requiere `T: Clone`, ya no es la única vía de entrada.  |
| `memory.vr`          | **partial** | El intérprete y el backend nativo ejercitan la construcción de `Heap<T>`, préstamos y mutación de carga útil, transferencias de propiedad sin procesar y destrucción. [Pruebas del ciclo de vida de Heap](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Suite de conformidad de memoria](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — la suite de conformidad está en verde bajo el intérprete. 95 pruebas unitarias + 28 de propiedades + 11 de integración + 9 fijaciones de regresión (4 con `@ignore`). Cubierta toda la superficie de panic / abort / exit / unreachable / todo + familia assert (`assert`, `assert_eq`, `assert_ne`, `assert_some`, `assert_none`, `assert_ok`, `assert_err`, `assert_approx_eq`, `assert_between`, `assert_is_sorted`, `assert_contains`, `assert_panics`) + registro `Location` de 3 campos + registro `PanicInfo` de 2 campos + catch_unwind / CatchResult / PanicHook. Cuatro fijaciones con `@ignore` por el **defecto de stub permisivo de `Formatter.write_int`**: la ruta entero→bytes referencia `Text.from_utf8_unchecked`, que era privado en `text.vr:455`; la corrección ya está preparada en el commit de ulid (`unsafe fn` → `public unsafe fn`) y se activará en la próxima actualización de la biblioteca estándar precompilada. Toda llamada `loc.fmt_debug(&mut formatter)` / `Display.fmt` llega finalmente a `write_int` y entra en pánico hasta entonces. |
| `env.vr`             | **partial** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — la suite de conformidad está en verde bajo el intérprete. 31 pruebas unitarias + de propiedades + de integración + 8 fijaciones de regresión (3 con `@ignore`). Cubierta toda la superficie de argumentos del proceso + variables de entorno + código de salida + helpers estándar (`args` / `arg` / `args_count` / `args_os` / `var` / `var_opt` / `set_var` / `remove_var` / `VarError` de 2 variantes / `exit` / `exit_success` / `exit_failure` / `home_dir` / `user` / `path` / `temp_dir` / `shell` / `locale`). Tres fijaciones con `@ignore` por **inconsistencia en el cableado de argv**: `args_count()` devuelve > 0 pero `arg(0)` devuelve `None` — `init_process_args` no se invoca o `args_count`/`arg(i)` leen de fuentes distintas. |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — la suite de conformidad está en verde bajo el intérprete. Más de 60 pruebas unitarias + de propiedades + de integración + 10 fijaciones de regresión (2 con `@ignore`). Cubierta toda la superficie de `Data` ADT de 7 variantes (Null/Bool/Int/Float/Text/Array/Object) + `DataBuilder` (new / set / push / build) + `parse_json` + `to_json` + recorrido de rutas. Dos fijaciones con `@ignore`: defecto del valor de retorno encadenado de `DataBuilder` — `.new().set(...).set(...).build()` seguido de `.len()` se enruta mal (la misma familia raíz que `base/log` §A y `base/mod` §A: seguimiento de tipos en constructores encadenados a través del retorno de `.build()`). |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — la suite de conformidad está en verde bajo el intérprete. 5 pruebas unitarias + 6 de propiedades + 7 de integración + 9 fijaciones de regresión. Cubierta toda la superficie de fábrica de `SerdeError` (new / unexpected_type / missing_field / unknown_field) + alias `SerdeResult<T>` + forma de protocolos (`Serialize` / `Deserialize` / `Serializer` / `Deserializer`). Pruebas de ida y vuelta de backends en `core-tests/encoding/<backend>/` (cbor / hex / base64 / base32 / json_pointer / varint). |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — 54/89. `StackFrame.new` / Eq / formato estables; los fallos restantes abarcan deriva en cargas útiles de variantes + despacho de formateadores Display/Debug mediante `f"{...}"`. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — la suite de conformidad está en verde bajo el intérprete. 4 pruebas unitarias + 10 de propiedades + 8 de integración + 9 fijaciones de regresión (1 con `@ignore` para §A). Cubierto por completo `LogLevel` ADT (Trace/Debug/Info/Warn/Error con severidad 0..=4, nombres canónicos en MAYÚSCULAS, orden total, Default = Info), constructores de función libre `level_*()`, constructores `LogRecord` (.new / .simple / .with_*), cadena fluida `LogRecordBuilder`, backend sin operación `NullLogger`. Una fijación con `@ignore` por el **defecto de acceso a campo en valor de retorno de constructor encadenado**: `let rec = LogRecordBuilder.new().level(L).message(M).field(...).build(); rec.level.name()` resuelve mal el desplazamiento de `.level` (la misma causa raíz de índice de campo que los casos de subíndice abajo, alcanzada a través del valor de retorno de un constructor encadenado). Solución alternativa en `integration_test`: aserciones solo de longitud; patrón con variable local tipada documentado. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — la suite de conformidad está en verde bajo el intérprete. `core/base/coinductive.vr` ampliado con constructores y accesores idiomáticos en forma de método (`CorecursiveCall.is_guarded()` / `.new`, `ProductivityResult.is_productive()` / `.is_non_productive()` / `.unguarded_names()`, `Observation.new(label, payload)`, `ObservationTrace.new` / `.from_list` / `.len` / `.is_empty` / `.get(i)` / `.prefix(n)`) — todos aditivos. `integration_test.vr` reescrito de extremo a extremo (16 pruebas) frente a la API real; `regression_test.vr` NUEVO con 6 fijaciones. Una fijación con `@ignore` (`§E`) por el defecto de acceso a campo en `t.steps[i].payload` (el resolvedor de índice de campo pierde el tipo `Observation` a través de un subíndice `List<Observation>[i]`; enlaza primero una variable local tipada). La superficie en forma de método depende de la próxima actualización de la biblioteca estándar precompilada. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, las familias `wrapping_*` y `saturating_*` son estables, al igual que las constantes — `Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`. Un método llamado sobre un receptor convertido, `(n as Byte).count_ones()`, conserva la semántica del tipo de conversión en lugar de recaer en `Int`. **Limitaciones:** las comprobaciones de endianness soportadas en el intérprete no establecen soporte completo de conversión en AOT; consulta las [limitaciones de conversión de bytes](/es/docs/stdlib/intrinsics#byte-conversion-limitations). La propagación de ancho a través de `saturating_add` en un entero con tamaño especificado y el plegado de una conversión enlazada con `let` también están incompletos. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — la suite de conformidad está en verde bajo el intérprete. 13 pruebas unitarias + 5 de propiedades + 11 de integración + 8 fijaciones de regresión (0 con `@ignore`). La prueba `integration_test` anterior a la corrección usaba una API inventada `GlobOptions.new().case_insensitive(true)` y llamaba a `.matches` sobre un `Result<GlobPattern, _>`; reescrita de extremo a extremo con `compile_with(pattern, case_sensitive: Bool)` y `compile(...).unwrap().matches_path(...)`. Cubierta toda la superficie glob POSIX: `*` (dentro de segmento) / `**` (entre segmentos) / `?` (carácter único) / `[abc]` / `[a-z]` / `[!abc]` / `\*` `\?` (escape) + compilación sensible vs. insensible a mayúsculas. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — 1/2. Protocolos marcadores IntCoercible / Indexable / RangeLike / TensorLike / BytewiseFfi cargados desde `.vr`; `numeric_field_coercion` bloqueado por deriva de índice de campo. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — la suite de conformidad está en verde bajo el intérprete. 16 pruebas unitarias + 9 de propiedades + 13 de integración + 9 del preludio + 14 fijaciones de regresión (2 con `@ignore`). Reexportaciones del preludio (Maybe / Result / Ordering / List / Map / Set / Heap), alias de tipos (Byte / Bytes / TextResult), constantes VERSION / VERSION_MAJOR / _MINOR / _PATCH y accesibilidad de protocolos Eq / Ord / Clone, todo en verde. Dos fijaciones con `@ignore`: (a) `(1..=10).sum()` devuelve 45 en lugar de 55 — el rango inclusivo `..=` descarta el límite superior (defecto en la desazucaración o en el cuerpo del método por defecto `Range.sum()`). (b) `take(&mut x)` devuelve el valor correctamente pero no restablece `x` a `T.default()`. Ambos requieren correcciones de varios días en la biblioteca estándar y generación de código VBC. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — la suite de conformidad está en verde bajo el intérprete. 27 pruebas unitarias + 9 de propiedades + 11 de integración + 7 fijaciones de regresión. Levenshtein completo + acotado (Wagner-Fischer, ventana deslizante), similitud Jaro y Jaro-Winkler, API de autocorrección `closest_text` / `closest_n` («quizás quisiste decir…»). Todas las pruebas sin `@ignore` pasan. Antes de la corrección, cada archivo de prueba usaba una API inventada (`&str.chars()`, `StringDistanceOptions`, `"x".bytes()` → `Bytes`, `[].to_bytes()`, `closest_text` de 2 argumentos); reescrito de extremo a extremo usando `Text.as_bytes()` y `max_distance` explícito. Una fijación con `@ignore` (`§G`) para el acceso a campo de tupla mediante el subíndice `List<(Text, Int)>[i].0` / `.1` que pierde el tipo de elemento (la misma causa raíz de índice de campo; clona y desestructura mediante una variable local tipada). |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — las suites unitarias, de propiedades, de integración y de regresión están en verde bajo el intérprete; la superficie de datos — el registro `SemVer` de cinco campos, el ordenamiento según las reglas de precedencia de la especificación y `SemVerError` de cuatro variantes — está cubierta por completo.  |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — las suites unitarias, de propiedades, de integración y de regresión están en verde bajo el intérprete. Se cubre toda el álgebra de restricciones: `SemVerConstraint` de nueve variantes (`Any`, `Empty`, `Eq`, `Gt`, `Gte`, `Lt`, `Lte`, `And`, `Or`), los constructores de conveniencia (`exact`, `caret`, `tilde`, `tilde_major`, `tilde_minor`, `x_range_major`, `x_range_minor`), composición con aplanamiento y absorción mediante `and` / `or`, y `MatchOptions` en modos estricto y con prelanzamientos permitidos.  |
| `retry.vr`           | **partial** | [Pruebas de conformidad de retry](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Los helpers de reintento devuelven el primer éxito o el error del intento que detuvo la operación. Los tipos de error pueden usarse sin una implementación de `Clone`. |

La tabla de estado es la verdad en tiempo de ejecución, no la anotación `lifecycle` del archivo — `lifecycle: Lifecycle.Theorem("v0.1")` es el ciclo de vida de la *especificación* (lo que promete el contrato), mientras que la tabla anterior es el ciclo de vida de la *implementación* (lo que el entorno de ejecución entrega actualmente). Cuando ambos divergen, la tabla es la fuente de verdad para quienes la llaman.

## Comportamiento de reintentos {#retry-behavior}

El argumento `max_attempts` incluye la primera llamada y debe ser al menos uno.
`retry_with_strategy` llama al predicado con una referencia al error actual
cuando hay otro intento disponible. Un resultado falso devuelve ese error
de inmediato. Un resultado verdadero aplica el retardo configurado y vuelve a
llamar a la operación. El primer retardo utiliza el índice de intento cero. En el
último intento fallido, el helper devuelve directamente el error de ese intento.

La compilación nativa de una operación de reintento puede fallar cuando el compilador pierde
la convención de llamada del callback durante la especialización.

## Trazas de observación {#observation-traces}

`ObservationTrace.prefix(n)` devuelve una traza propia que contiene hasta las
primeras `n` observaciones. Cada observación seleccionada tiene su propia etiqueta y
texto de carga útil. La traza fuente puede volver a leerse o salir de ámbito mientras el
prefijo sigue en uso. Un prefijo de longitud cero no contiene observaciones.

## Superficie de despacho de métodos {#method-dispatch-surface}

El flujo de despacho de métodos del intérprete combina varios mecanismos — cada
uno aporta una clase de comportamientos en la que confía el código de usuario. Saber
qué mecanismo se dispara para un sitio de llamada concreto ayuda a acotar los diagnósticos
en tiempo de ejecución de «método no encontrado».

| Capa | Qué despacha | Ejemplo |
|---|---|---|
| **Cuerpo numérico declarado** | Un método numérico resuelto con exactitud que tiene un cuerpo fuente conserva el contrato de su declaración antes del despacho por ancho primitivo. | `USize` y `UInt64` pueden declarar tipos de retorno distintos para el mismo nombre de método. |
| **En línea de Nivel 0** | Métodos primitivos integrados (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...) manejados por el intérprete cuando no prevalece ningún cuerpo fuente numérico seleccionado. | `42.cmp(&43) == Less` |
| **Búsqueda calificada por tipo de receptor** | `<TypeName>.<method>` contra la tabla de funciones; usa el TypeId de la cabecera de montículo del receptor para recuperar el nombre del tipo. | `MyError.message(&err)` |
| **Respaldo TypeId integrado → nombre canónico** | Cuando el receptor lleva un TypeId integrado codificado de forma fija (Range/List/Map/Set/Maybe/Result/...) pero no existe `TypeDescriptor` en `self.types`, el despachador asigna el TypeId al nombre canónico (`Range` para `TypeId(517)`, etc.) y reintenta la búsqueda. | `range.collect()` donde `range` tiene TypeId::RANGE |
| **Anulación por tipo de receptor (desajuste calificado)** | Cuando la generación de código emite `T.method` pero el receptor en tiempo de ejecución es en realidad otro tipo (deriva de alias/inferencia), el despachador reintenta con `<actual>.<bare>`. | `r.is_err()` generado como `Text.is_err` sobre un receptor `Result` |
| **Respaldo de método por defecto de protocolo** | Recorre `TypeDescriptor.protocols` del receptor; para cada impl, prueba el cuerpo por defecto del protocolo (`<ProtocolName>.<method>`). | `err.message()` sobre un `MyError` de usuario que hace `implement ErrorProtocol` sin sobrescribir `message` |
| **Autodesreferenciación del protocolo Deref** | Cuando falla el despacho de método en un receptor de montículo, recorre la cadena Deref (profundidad acotada a 4) llamando a `deref()` para desenvolver los valores internos y luego reintenta el despacho por nombre calificado. | `refmut.push(item)` sobre `RefMut<List<T>>` |
| **Reescritura de `.into()` consciente del tipo destino** | En tiempo de generación de código, `let x: T = expr.into()` se reescribe a `T.from(expr)` cuando `T.from` existe en la tabla de funciones. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Coincidencia única por sufijo simple** | Último recurso cuando el nombre simple del método es único en toda la tabla de funciones (una sola función que termina en `.<name>`); se omite en caso de ambigüedad. | `it.next()` sin calificar resolviendo a un único `*.next` |

El ancho de almacenamiento de un tipo numérico no elige su declaración de método.
Por ejemplo, `USize.to_be_bytes` declara `List<Byte>`, mientras que
`UInt64.to_be_bytes` declara `[Byte; 8]`. Una declaración anticipada sin cuerpo
fuente conserva el respaldo integrado existente. Estas reglas de declaración
preservan el contrato de retorno de cada llamada seleccionada. Los controles LLVM/JIT
de código fuente y de bytecode decodificado cubren tanto listas crecientes como arreglos fijos empaquetados;
el soporte AOT ordinario sigue sujeto a las
[limitaciones de conversión de bytes](/es/docs/stdlib/intrinsics#byte-conversion-limitations).

La tabla resume los mecanismos de despacho; su orden también depende del
receptor y de la llamada seleccionada por el compilador. Los valores por defecto de protocolo y
el reenvío mediante Deref manejan las llamadas no resueltas. Un diagnóstico de «método no encontrado»
puede indicar que no se cargó un módulo requerido, que falta una implementación de protocolo
o que el nombre de la llamada discrepa de la declaración archivada.

---

## `Maybe<T>` — valor opcional {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

El equivalente en Verum de `Option`. Se usa dondequiera que un valor pueda estar ausente.

### Construcción {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed = "42".parse_int();  // devuelve Maybe<Int>
```

### Inspección {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // requiere T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Desenvolvimiento {#unwrapping}

```verum
m.unwrap()                 // entra en pánico si es None
m.expect("must exist")     // entra en pánico con mensaje
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // requiere T: Default
```

Si un `Maybe<&T>` contiene una referencia, `expect` devuelve esa referencia.
Su tiempo de vida proviene del valor almacenado. El mensaje de error puede ser un
`Text` local que salga de ámbito antes de que quien llama use la referencia.

### Transformación {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` |  |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. Cualquier capa ausente produce `None`. |

### Combinación {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // exclusivo: Some/None o None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Interoperabilidad con Result {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Mutación {#mutating}

```verum
m.take()                       // -> Maybe<T>, deja *self = None
m.replace(value)               // -> Maybe<T>, establece *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

Una referencia almacenada conserva su referente original a través de `take()`. Si vuelves a colocar un recurso afín en la ranura, destruir el `Maybe` ejecuta el destructor de ese recurso una sola vez.

### Iteración {#iteration}

```verum
for x in m.iter() { ... }       // 0 o 1 elemento
for x in m.iter_mut() { ... }
```

### Helpers a nivel de módulo {#module-level-helpers}

`collect_maybe` consume un `ConsumingIterator<Item = Maybe<T>>`. Devuelve
`None` en el primer elemento ausente. Un cursor vacío produce `Some` con una lista
vacía. `flatten_maybe_iter` consume el mismo tipo de cursor hasta agotarlo,
omite los elementos ausentes y preserva el orden de los valores presentes. Pasa
`items.into_iter()` para transferir una lista a cualquiera de los dos helpers.

`flatten_maybe(&items)` toma prestado un `List<Maybe<T>>` y clona cada elemento
presente en la lista de salida. Requiere `T: Clone`.

### Operador `?` {#operator}

Fuera de un `try` local, `?` propaga `None` desde la función o clausura
más cercana que devuelva `Maybe`:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // devuelve None anticipadamente
    Maybe.Some(text.slice(0, space))
}
```

### Escollo — ocultamiento accidental {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` descarta la información de que el valor estaba
ausente. Cuando la ausencia pueda indicar un error, prefiere `expect` (con
un mensaje preciso) para que el pánico aporte valor diagnóstico.

---

## `Result<T, E>` — valor falible {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

El tipo de error canónico. Por convención, `E` es una enumeración de error
dedicada (`type ParseError is …`) o, para código rápido, `Text`.

### Construcción {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### Inspección {#inspecting-1}

```verum
r.is_ok() -> Bool
r.is_err() -> Bool
r.is_ok_and(|v| *v > 0)
r.is_err_and(|e| matches(e, Error.Timeout))
```

### Conversión {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Desenvolvimiento {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; entra en pánico con Err |
| `r.unwrap_err()` | T: Debug; entra en pánico con Ok |
| `r.expect("must succeed")` |  |
| `r.expect_err("must fail")` |  |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Transformación {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap sobre Ok
r.or_else(|e| recover(e))              // flatmap sobre Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

Ambas capas de un `Result` anidado deben usar el mismo tipo de error para llamar a `flatten()`. Un error de cualquiera de las capas pasa sin cambios.

### Préstamo e inspección {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // paso directo con efecto secundario en Ok
r.inspect_err(|e| log(e))  // paso directo con efecto secundario en Err
```

### Iteración {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 elementos en Err, 1 en Ok
for v in r.iter_mut() { ... }
```

### `Error` (comodín ligero) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

Implementa `Debug + Display + Describable + Eq + Clone`. Resulta útil cuando
aún no dispones de una jerarquía de errores tipada. Sustitúyelo por una enumeración
de errores dedicada (`type MyError is | NotFound | Timeout(Duration)`) una vez
que los modos de fallo se estabilicen.

### Operador `?` {#operator-1}

En una función o clausura que devuelve `Result<_, E>`, `?` desenvuelve un `Ok`
o, fuera de un `try` local, devuelve un error anticipadamente. Un operando con tipo de error
`F` requiere `E: From<F>` cuando se necesita conversión; el error devuelto
es `E.from(error)`. Las pistas de tipo de campos de registro y de otras expresiones
no cambian el tipo de retorno del invocable contenedor.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Escollo — `unwrap` en bibliotecas {#pitfall-unwrap-in-libraries}

`unwrap` está bien en pruebas y prototipos. En código de biblioteca, prefiere
`?` y deja que quien llama decida. `expect("invariant: …")` es aceptable
cuando puedes justificar por qué el pánico es la única respuesta sensata.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

El resultado de `cmp`. Primitivas de orden total.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // encadenamiento lexicográfico
o.then_with(|| compute())   // encadenamiento perezoso
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // analiza desde -1/0/1
```

Modismo de comparación lexicográfica:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` y `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

El protocolo detrás de `?`. Rara vez lo escribes directamente, pero impulsa
tipos personalizados de retorno anticipado:

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` separa una salida exitosa de un residuo de fallo.
Para un retorno anticipado, el tipo de retorno de la función o clausura contenedora
más cercana debe proporcionar la conversión `FromResidual` correspondiente. Implementar
`Try` solo para un operando no proporciona esa conversión.

La biblioteca estándar declara estas conversiones de fallo en
[`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr)
y [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr):

| Operando | Tipo de retorno del invocable | Fallo propagado | Restricción requerida |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; el error se descarta | — |

Un `try` en el mismo invocable proporciona un límite de recuperación local. Las clausuras
anidadas conservan su propio tipo de retorno y manejadores; no heredan
el ámbito de recuperación del invocable contenedor. Consulta
[invocables anidados y recuperación](/es/docs/language/error-handling#nested-callables-and-recovery).

`Never` (alias `!`) es el tipo inferior; puede coercionarse a cualquier
tipo. Lo devuelven `panic`, `exit`, bucles infinitos, etc.

---

## Protocolos de operadores {#operator-protocols}

Implementar estos protocolos hace que tu tipo funcione con la sintaxis correspondiente.
De `protocols.vr`:

| Protocolo | Sintaxis | Métodos |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (marcador) | extiende `PartialEq` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (ordenable) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | cálculo de hash | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(&self) -> Self` |
| `Copy` | copia implícita | extiende `Clone`; solo marcador |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> FmtResult` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> FmtResult` |
| `Drop` | salida de ámbito | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | aritmética | análogo |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | bit a bit | análogo |
| `AddAssign`..`ShrAssign` | `a += b`, etc. | compuesto en el lugar |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | autodesreferenciación | `deref(&self) -> &Self.Target` |
| `DerefMut` | autodesreferenciación mutable | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | variantes falibles | con tipo asociado `Error` |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | préstamo de clave de hash | `borrow(&self) -> &B` |

Una asignación como `target = source.clone()` comprueba si el valor anterior puede descartarse. Para conservar la propiedad de ese valor, llama a `core.base.memory.replace(&mut target, replacement)` y usa el resultado. Para un búfer `Text` existente, `target.clone_from(&source)` reutiliza su asignación cuando la capacidad es suficiente.

Clonar un `TypeId` preserva el identificador completo de 64 bits.
También satisface la restricción `Clone` de elemento de `List<TypeId>`.

### Protocolos numéricos {#numeric-protocols}

| Protocolo | Padres | Significado |
|---|---|---|
| `Zero` | — | Identidad aditiva: `zero()` e `is_zero()` |
| `One` | — | Identidad multiplicativa: `one()` e `is_one()` |
| `Numeric` | `Copy + Sized` | Aritmética primitiva de enteros y punto flotante |
| `SignedNumeric` | `Numeric` | Aritmética con signo |
| `Integer` | `Numeric` | Aritmética entera, incluidos enteros de 128 bits |
| `SignedInteger` | `Integer` | Aritmética entera con signo |
| `Atomic` | `Copy + Sized` | Representaciones admitidas por operaciones atómicas |

`Integer` no implica `Atomic`. Las operaciones genéricas aritméticas y bit a bit
atómicas requieren ambas restricciones, `T: Atomic + Integer`. El soporte de destino sigue siendo
independiente: usa `target_has_atomic<T>()` para el destino de ejecución seleccionado.

### Protocolos de capacidades {#capability-protocols}

| Protocolo | Significado |
|---|---|
| `Sized` | Capacidad explícita de disposición fija |
| `Send` | Seguro para mover entre hilos |
| `Sync` | Seguro para compartir `&Self` entre hilos |
| `Unpin` | No fijado estructuralmente |
| `Any` | Identidad de tipo en tiempo de ejecución mediante `type_id(&self) -> TypeId` |

`Send` y `Sync` se derivan automáticamente; opta por excluirlos con `!Send` / `!Sync` en
restricciones genéricas (`fn f<T: Send + !Sync>(x: T)`).

Las implementaciones de `Sized` se declaran junto a los tipos primitivos. Un registro
no adquiere este protocolo simplemente porque sus campos tengan tamaños conocidos.

### Protocolos de error {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol { fn from_str(s: &Text) -> Result<Self, ParseError>; }
type ToString is protocol { fn to_string(&self) -> Text; }
```

### Implementaciones que provee la biblioteca estándar {#implementations-the-stdlib-provides}

| Rasgo | Para |
|---|---|
| `Numeric` | cada entero primitivo + cada `Float*` |
| `Integer` | cada entero primitivo |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | enteros primitivos de 8, 16, 32 y 64 bits, sus alias y `Bool`; excluye enteros de 128 bits |
| `Hasher` | `DefaultHasher` (basado en FxHash, núcleo `wrapping_mul`) |

Un `Hasher` personalizado implementa `write_byte` para actualizar su estado y `finish` para
leer el hash. El `write` por defecto procesa un segmento de bytes en orden. El
`write_int` por defecto alimenta los ocho bytes en orden little-endian. Una implementación
en bloque puede especializar `write` preservando el resultado de
llamadas sucesivas a `write_byte`.

### La terna Display + Debug + Eq — contrato de tipos de error {#the-display-debug-eq-triple-error-type-contract}

Todo tipo público de la biblioteca estándar cuyo nombre termina en `Error` (y todo
tipo de máquina de estados / estado / resultado cuyos valores cruzan fronteras
de módulo) implementa **los tres** protocolos: `Display`, `Debug` y `Eq`.
El contrato se aplica en ~280 tipos de error de la biblioteca estándar que cubren
async, base, collections, compress, database/{common,sqlite,mysql,
postgres}, encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta,
net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket},
runtime, security, sys/{common,linux,darwin,windows,signal},
text, time.

Por qué los tres:

  * **`Display`** — mensaje orientado al usuario enrutado a través de `print(...)`,
    `panic(...)`, renderizador de errores, líneas de registro y cuerpos de error
    de protocolos de red. Mensaje en minúsculas o estilo oración; sin nombres de símbolos
    internos. P. ej., `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — carga útil de registro estructurado enrutada a través de `core.base.log.{trace,debug,info,warn,error}`,
    `f"{:?}"`, serializadores de instantáneas y volcados aptos para gdb.
    Representación en forma de símbolo que realiza ida y vuelta al constructor literal
    fuente. P. ej., `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — disciplina de prueba de patrones: `assert_eq(err, ExpectedKind)`
    en pruebas, `if err == NetworkError.Timeout { … }` en lógica de reintentos,
    `Set<MyError>` en flujos de deduplicación.

Receta según la forma del tipo de error (los cuatro patrones canónicos):

```verum
// Patrón 1 — Variantes exclusivamente unitarias. El helper tag-int evita la
// confusión de tipo-ruta que afecta al match en forma de par sobre tipos
// de una sola variante.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// Patrón 2 — Variantes mixtas unitarias y con carga útil. Par match directo
// con renombrado de campos en ramas con carga útil; comodín entre variantes.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Patrón 3 — Tipo unitario de una sola variante. Eq trivial; evita
// deliberadamente la forma `(SoleVariant, SoleVariant) => true` que el
// comprobador de tipos lee como búsqueda de tipo-ruta para el nombre simple.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Patrón 4 — Error en forma de registro con múltiples campos. Compara
// cada campo; igualdad estructural.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

Cuándo **no** añadir `Eq`:

  * El error envuelve un objeto de protocolo (`Heap<dyn Error>`,
    `List<Heap<dyn Error>>`). El protocolo `Error` intencionalmente
    no extiende `Eq` — comparar dos objetos de protocolo mediante el texto de `.message()`
    sería una fuga de oráculo disfrazada de igualdad estructural.
    Difiere `Eq` con un comentario en línea que explique el motivo.

  * El error transporta una carga útil de tipo `Span` (o cualquier otro tipo
    cuya implementación de `Eq` sea inestable o dependiente de la posición) y la comparación
    estructural de spans produciría falsos negativos entre reanálisis sintácticos.
    Compara solo los campos significativos y documenta la omisión.

---

## `Iterator` y adaptadores {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... más de 60 métodos por defecto
}
```

### Métodos consumidores (terminales) {#consuming-methods-terminal}

El `collect<C>()` por defecto consume el cursor y llama a la implementación `C.from_iter` seleccionada. Una cola doble preserva el orden en que el cursor produce sus elementos. Por ejemplo, recolectar 12, 40 y 21 en `Deque<Int>` produce esos valores en ese orden. Una colección de referencias puede sobrevivir a su cursor cuando los referentes originales permanecen vivos. Una fábrica que conserva un elemento no puede devolver una referencia a un campo del cursor consumido. Una fábrica que ignora el cursor puede devolver su propia colección vacía.

`last()` consume su cursor. Un cursor vacío devuelve `Maybe.None`. Para una lista como `[8, 13]`, `list.iter().last()` devuelve una referencia al elemento final, 13. La lista debe permanecer viva mientras esa referencia esté en uso. Un cursor personalizado puede devolver igualmente una referencia que recibió de quien lo llama. Una referencia hacia almacenamiento propiedad del cursor consumido no puede sobrevivir a la llamada. Una función genérica puede reenviar esta operación a través de una frontera de módulo. Quien llama debe mantener vivo el almacenamiento que proporcionó el elemento final.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

El `fold(initial, step)` por defecto devuelve `initial` para un cursor vacío. Para cada elemento, llama a `step` con el acumulador actual y el elemento, y luego lleva el valor devuelto a la siguiente llamada. Por lo tanto, un `fold` puede devolver una referencia del acumulador inicial, de un elemento o de los valores capturados por el callback. El almacenamiento que proporciona esa referencia debe permanecer vivo mientras el resultado esté en uso.

Para un cursor de tipo `OneItem` que produce una referencia suministrada por quien llama, este `fold` selecciona el elemento final.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

El `reduce(step)` por defecto llama a `next()` una vez. Si el cursor está vacío, el resultado es `Maybe.None`. En caso contrario, pasa el primer elemento y `step` al `fold` del cursor y devuelve `Maybe.Some` del resultado. Un cursor que implementa su propio `fold` controla cómo se combinan los elementos restantes.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

El `try_fold(initial, step)` por defecto devuelve `Result.Ok(initial)` para un cursor vacío. Un paso exitoso proporciona el siguiente acumulador. En el primer `Result.Err`, el método devuelve ese error de inmediato, sin solicitar otro elemento. Un error puede llevar una referencia de un elemento cuando su referente sobrevive al resultado devuelto.

El `partition(predicate)` por defecto crea dos acumuladores con `Default.default()`. El primer acumulador recibe los elementos que satisfacen el predicado. El segundo recibe los elementos restantes. Cada elemento aceptado se añade con `extend_one`.

El `unzip()` por defecto inicia dos acumuladores con `Default.default()`. Para cada par llama a `extend_one` en el acumulador izquierdo con el primer valor y en el acumulador derecho con el segundo. Ambos acumuladores reciben sus elementos en orden del cursor.

La función libre `unzip(cursor)` devuelve dos listas. Consulta el cursor directamente y mueve cada componente a su lista en orden de entrada. Una llamada a `cursor.unzip()` usa la implementación seleccionada para ese cursor. Para un cursor propietario de lista sobre pares como `(Int, &Int)`, la primera lista contiene los enteros y la segunda contiene las referencias originales. Sus referentes deben permanecer vivos mientras se usen esas referencias.

El `try_collect()` por defecto llama a `extend_one` para cada elemento `Result.Ok` y devuelve el acumulador en `Result.Ok` cuando el cursor se agota. La recolección se detiene en el primer error. Su valor se devuelve en `Result.Err`.

El `sum()` por defecto comienza con `Self.Item.zero()` y suma cada elemento en orden. El `product()` por defecto comienza con `Self.Item.one()` y multiplica cada elemento en orden. Un cursor vacío devuelve la identidad correspondiente. Ambos métodos llaman a `next()` directamente, incluso en cursores que sobrescriben `fold`.

Los métodos por defecto `sum_by(map)` y `product_by(map)` llaman a `map` una vez con una referencia compartida a cada elemento, en orden del cursor. Comienzan con la identidad aditiva o multiplicativa del tipo de resultado. Para un cursor que produce 4, 3, 2, 1, el mapeador siguiente da una suma de 14 y un producto de 120. Un cursor de enteros vacío da 0 y 1, respectivamente.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

Un mapeador puede reenviar una referencia ya almacenada en el elemento cuando su referente sobrevive al resultado. Una referencia al propio campo de un elemento temporal no puede escapar de la llamada. Un registro acumulador personalizado que lleve una referencia compartida aún puede provocar un error de destrucción tipada en el intérprete durante `sum_by`.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> cualquier C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (cortocircuita en false)
.any(|x| pred(x))        // -> Bool (cortocircuita en true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

El predicado pasado a `try_find` toma prestado cada elemento una vez, en orden de entrada. Un resultado verdadero devuelve `Result.Ok(Maybe.Some(item))`. Cuando el cursor se agota, el resultado es `Result.Ok(Maybe.None)`. El primer error detiene la búsqueda. Un error puede transportar una referencia ya almacenada en el elemento mientras su destino permanezca vivo. El compilador rechaza un error que toma prestado un campo en línea del elemento temporal, incluso si quien llama lee el error de inmediato.

Los métodos de extremos de resultado único devuelven el primer elemento con el valor o clave ganador. Un cursor vacío devuelve `Maybe.None`. Un singleton devuelve su elemento sin llamar al comparador ni a la función de clave. Con cada elemento posterior, `min_by` y `max_by` pasan primero al candidato y segundo al ganador actual. Los métodos con clave calculan la clave de cada uno de esos dos elementos para la comparación.

Por ejemplo, considera cinco registros con claves 2, 1, 4, 1, 4, en ese orden. Con esas claves como ordenamiento habitual, `min()` devuelve el segundo registro y `max()` devuelve el tercero. Un comparador que ordena las claves de mayor a menor invierte esos resultados. El comparador se ejecuta cuatro veces sobre estos cinco registros.

Un cursor puede producir un registro que contiene una referencia a datos externos. Un método de extremos puede devolver ese registro cuando el referente sobrevive al resultado. El comprobador de tipos rechaza devolver un elemento que toma prestado un campo del propio cursor consumido.

`List<Int>.iter()` produce `&Int`, por lo que una función de clave para este cursor recibe `&&Int`. Desreferencia dos veces para comparar los enteros. En la lista siguiente, `low` es 1 y `high` es 3.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

Un comparador para el mismo cursor toma dos argumentos `&&Int`. Por ejemplo, `l.iter().min_by(|a, b| (*(*a)).cmp(*b))` compara los enteros subyacentes y devuelve una referencia dentro de `l`. La lista debe sobrevivir a esa referencia.

En un iterador de doble extremo, `items.rev().fold(initial, combine)` llama a `items.rfold(initial, combine)`. En la dirección opuesta, `items.rev().rfold(initial, combine)` llama a `items.fold(initial, combine)`. El iterador inverso pasa el valor inicial y el callback al método seleccionado. Para un iterador sobre los dígitos 1, 2, 3 con los pliegues por defecto, plegar el iterador inverso con un valor inicial de 0 y el callback `|acc, digit| acc * 10 + digit` produce 321.

Los métodos por defecto `is_sorted()`, `is_sorted_by(compare)` e `is_sorted_by_key(key)` se detienen en el primer par desordenado. Un iterador vacío está ordenado. El comparador recibe primero el elemento anterior. La función de clave se ejecuta en ambos elementos de cada par adyacente, por lo que para la entrada `1, 3, 2` ve `1, 3, 3, 2`. El método por defecto `is_partitioned(predicate)` se detiene en el primer elemento coincidente que sigue a un elemento no coincidente.

El `min_max_by_key(f)` por defecto compara claves en caché mediante su método `Ord.cmp`. Las claves iguales conservan el primer elemento en orden de entrada. Para un cursor no vacío llama a `f` dos veces en el primer elemento y una vez en cada elemento posterior. Un cursor vacío no realiza llamadas a `f`. Cualquier referencia en una clave en caché debe permanecer válida mientras el cursor avanza. Para un registro con campos `score: &Int` y `serial: Int`, una clave que contiene `reading.score` conserva la referencia original. La búsqueda rechaza una clave que contiene `&reading.serial` porque puede retener esa clave después de destruir el elemento.

El `min_max()` por defecto encuentra ambos extremos en un solo recorrido. Para los enteros 7, 2, 6, 9, 1, 4, devuelve `Maybe.Some((1, 9))`. Un cursor que contiene solo 7 devuelve `Maybe.Some((7, 7))`, y un cursor vacío devuelve `Maybe.None`.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Métodos adaptadores (perezosos — devuelven nuevos iteradores) {#adapter-methods-lazy-return-new-iterators}

Construir un ciclo llama a `clone()` del cursor y almacena el cursor original junto con la copia. Un cursor puede copiar una referencia a datos externos. Si su `clone` toma la dirección de un campo en línea del cursor original, el compilador rechaza la construcción. El paso de reinicio genérico actualmente falla la comprobación estricta de tipos cuando reemplaza al cursor activo.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — los elementos externos implementan IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — produce (Int, Item)
.peekable()                   // PeekableIter — añade .peek()
.dedup()                      // DedupIter — elimina iguales consecutivos
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — paso directo con efecto secundario
.fuse()                       // FuseIter — None permanece como None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — grupos no solapados de hasta n
.windows(n)                   // WindowsIter — ventana deslizante
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — produce (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — se detiene en None
.by_ref()                     // ByRef — itera sin consumir
```

`take_while` descarta el primer elemento que falla su predicado y termina ahí. También termina si su fuente devuelve `Maybe.None`. `skip_while` produce el primer elemento que falla su predicado y cada elemento que sigue. Un final temporal mientras se omite deja el predicado activo.

`successors(first, f)` produce los elementos comenzando en `first`. En cada paso, llama a `f` una vez con una referencia compartida al elemento actual, guarda el sucesor y produce el elemento actual por valor. Una semilla vacía no produce elementos. Las consultas posteriores de un cursor agotado no llaman al callback. Destruir un cursor parcialmente consumido destruye su elemento pendiente. Un sucesor puede llevar una referencia ya almacenada en su predecesor mientras el destino esté vivo.

`dedup()` produce el primer elemento de cada racha de iguales consecutivos. Guarda un clon para la comparación y destruye cada elemento omitido. Una vez que se ha producido un elemento, la cota inferior de tamaño es cero porque cada elemento restante podría ser igual al guardado.

`pairwise()` consulta su fuente una vez en la construcción. Cada par contiene el elemento previo guardado y el siguiente elemento de la fuente. El cursor guarda un clon de ese siguiente elemento para el par siguiente. Las fuentes vacías o de un solo elemento no producen pares.

`map_while(f)` termina en el primer resultado vacío de la fuente o del callback. Las consultas posteriores permanecen vacías y nunca vuelven a llamar a la fuente ni al callback.

Cuando `chain` alcanza el final de su primer cursor avanzando hacia adelante, destruye ese cursor y continúa con el segundo. Desde atrás consulta primero el segundo cursor. `fuse` destruye su cursor interno en la primera consulta vacía desde cualquiera de los extremos. Las consultas posteriores permanecen vacías.

`peekable().peek()` toma prestado el siguiente elemento y `peek_mut()` permite a quien llama modificarlo. Las inspecciones repetidas reutilizan el mismo elemento. La siguiente llamada a `next()` toma el elemento en caché con su valor actual. Una consulta vacía también se almacena en caché. Después de que `next()` entrega ese resultado vacío, una consulta posterior reanuda el cursor subyacente. Destruir el adaptador destruye cualquier elemento que siga en su caché.

`chunks(n)` mueve elementos consecutivos a listas de hasta `n` elementos. Produce el grupo parcial final una sola vez. Después de que la fuente devuelve `Maybe.None` por primera vez, el cursor permanece agotado. El tamaño debe ser positivo.

Usa `windows(n)` para leer grupos solapados de `n` elementos desde un cursor cuyo tipo de elemento implementa `Clone`. Cada ventana completa clona sus elementos en una nueva lista. Después de la primera ventana, cada nuevo elemento de la fuente avanza la ventana una posición. Una fuente más corta que la ventana produce `Maybe.None`.

`zip_longest(other)` consulta los dos cursores de forma independiente. Una vez que un lado termina, su lugar en cada par posterior es `Maybe.None`. El cursor emparejado termina cuando ambos lados han finalizado.

`step_by(n)` produce el primer elemento y destruye los elementos que salta entre entregas. `inspect(f)` presta cada elemento producido al callback una vez, en el orden en que quien llama lo lee. Quien llama recibe el mismo elemento después de que el callback retorna.

`cloned()` llama al `Clone.clone` del elemento una vez por cada referencia producida desde cualquier extremo. Una consulta vacía omite la clonación. `cycle()` guarda un clon de su cursor inicial. Cuando el cursor actual termina, destruye ese cursor y consulta una vez un clon nuevo. Si esa consulta está vacía, la llamada devuelve `Maybe.None`.

`enumerate().next_back()` lee la longitud exacta del cursor interno antes de consultar su parte trasera, incluso en un cursor vacío. Las lecturas hacia atrás conservan los mismos índices basados en cero que las lecturas hacia adelante.

`scan(state, f)` llama a `f` cuando el cursor interno produce un elemento. El callback puede cambiar el estado almacenado y devolver `Maybe.None`. Una consulta posterior continúa desde el estado actualizado.

`filter(predicate)` prueba elementos hasta encontrar uno para producir. El predicado recibe una referencia compartida a cada elemento que visita. En un cursor de doble extremo, `next_back()` prueba los elementos en orden inverso.

Cuando el cursor interno es de doble extremo y tiene un tamaño exacto, `take(n).next_back()` produce el último elemento restante dentro de los primeros `n` elementos. Destruye cualquier elemento más allá de ese prefijo antes de retornar. Si `skip(n)` encuentra `Maybe.None` mientras salta, esa consulta cuenta hacia `n`. Una llamada posterior continúa con el recuento de saltos restante.

`flat_map(f)` lee cada cursor devuelto por `f` en orden. El callback se ejecuta una vez por cada elemento externo alcanzado. Lee el siguiente elemento externo después de que el cursor interno actual devuelve `Maybe.None` por primera vez. Cuando el cursor externo está fusionado (`fused`), el cursor resultante también lo está.

`flatten()` llama a `into_iter()` sobre cada elemento externo y produce los elementos internos en orden. El primer `Maybe.None` de un cursor interno termina ese cursor. Un cursor externo fusionado hace que el cursor aplanado sea fusionado incluso cuando sus cursores internos pueden reanudarse después de `Maybe.None`.

El cursor devuelto por `intersperse(separator)` clona su separador almacenado una vez entre cada par de elementos sucesivos. `intersperse_with(make_separator)` llama a la fábrica suministrada en las mismas posiciones. Las entradas vacías o de un solo elemento no usan separador. Ambos adaptadores leen el siguiente elemento antes de producir un separador y conservan ese elemento para la siguiente llamada.

`interleave` lee del primer cursor y luego del segundo, alternando mientras ambos produzcan elementos. Cuando un cursor se agota, el otro suministra los elementos restantes. Dos cursores fusionados con el mismo tipo de elemento producen un cursor fusionado. Por ejemplo, intercalar `1, 2, 3` con `7` produce `1, 7, 2, 3`.

### Cadenas idiomáticas {#idiomatic-chains}

```verum
// suma de cuadrados de números impares en 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// primer primo > 1000
let p = (1001..).find(|n| is_prime(n));

// deduplicar una lista ordenada y unir con comas
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// producir un Map<Int, List<Text>> agrupado por longitud
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Escollo — reutilizar un iterador consumido {#pitfall-re-using-a-consumed-iterator}

Los iteradores son de un solo uso salvo que implementen `Clone`. Usa `.by_ref()`
cuando quieras consumir solo una parte de un iterador y seguir iterando
después.

---

## Celdas (mutabilidad interior) {#cells-interior-mutability}

### `Cell<T>` — basada en copia, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // requiere T: Clone
c.replace(100);      // devuelve el valor anterior
c.take();            // devuelve el valor, deja Default (T: Default)
c.update(|v| v + 1); // aplica la función en el lugar
```

### `RefCell<T>` — comprobación de préstamos en tiempo de ejecución, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // entra en pánico si hay cualquier préstamo activo
    w.push(1);
}
{
    let r = rc.borrow();           // entra en pánico si hay préstamo mutable activo
    print(f"{r.len()}");
}

// Variantes que no entran en pánico:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — escritura única {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — cálculo perezoso {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // calcula en la primera llamada, almacena en caché
```

### Implementaciones de protocolos {#protocol-implementations}

| Tipo | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (mutabilidad interior) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (mutabilidad interior) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | sí | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` y `RefCell` **omiten deliberadamente `Hash`** — la mutabilidad
interior permitiría que el valor contenido (y por tanto su hash) cambiara
entre inserciones y búsquedas en un `Map<Cell<T>, V>`, rompiendo el
invariante del mapa. La misma política que `Cell<T>: !Hash` /
`RefCell<T>: !Hash` en Rust. `OnceCell<T>` es de escritura única: una vez que `set()`
tiene éxito, tanto `Eq` como `Hash` ven el mismo valor para siempre, por lo que el
invariante Hash–Eq se cumple y `Map<OnceCell<T>, V>` es sólido.

`Display` para `Cell` / `OnceCell` delega de forma transparente en el
`Display` del valor interno; el envoltorio es invisible en el renderizado orientado
al usuario. `Display` para `RefCell` hace lo mismo cuando no hay ningún préstamo
mutable activo y recurre al centinela `<borrowed>`
en caso contrario (porque entregar un préstamo compartido para `fmt`
de manera concurrente con un préstamo mutable violaría la comprobación dinámica
de préstamos; imprimir el centinela es preferible a entrar en pánico
dentro de la maquinaria del formateador).

Para equivalentes seguros entre hilos, consulta [`sync`](/es/docs/stdlib/sync) (`AtomicCell`,
`Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| Tipo | Semántica |
|---|---|
| `Heap<T>` | asignación única en montículo; rastreada por CBGR |
| `Shared<T>` | conteo atómico de referencias; `Send + Sync` si `T: Send + Sync` |
| `Weak<T>` | referencia sin propiedad a un `Shared<T>` (rompe ciclos) |
| `Cow<T>` | copia al escribir — `&T` prestado hasta que llamas a `.to_mut()` |
| `Pin<T>` | envuelve un valor y proporciona acceso compartido a él |
| `ManuallyDrop<T>` | envuelve `T` para evitar la destrucción automática |
| `MaybeUninit<T>` | envuelve memoria posiblemente no inicializada; inicialización segura |

### `Heap<T>` {#heap}

Un `Heap<T>` posee una asignación. Pasar el propietario por valor transfiere la
propiedad. Para tomar prestada la carga útil, `as_ref()` y `as_mut()` comparan
la generación y época almacenadas del propietario con la cabecera de la asignación.
Una discrepancia provoca un pánico.

**Construcción**

```verum
Heap.new(value: T) -> Heap<T>                          // entra en pánico si hay OOM
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // patrón de bits 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // sin pánico
```

`Heap.new_default()` y la implementación de `Default` para `Heap<T>`
asignan el valor devuelto por `T.default()`. Un registro puede proporcionar sus
propios valores iniciales de campo mediante su implementación de `Default`.

**Desreferenciación (comprobada por CBGR)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // desreferenciación implícita vía protocolo Deref — misma comprobación CBGR
```

**Extracción o transferencia de la carga útil**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` mueve el valor hacia fuera y libera la asignación.
`into_raw()` mantiene viva la asignación y transfiere la responsabilidad de
la misma a quien llama. Para reclamar la propiedad, llama a `Heap.from_raw(p)` una vez
dentro de un bloque `unsafe` con el puntero devuelto por `into_raw()`.
`leak()` consume el propietario y devuelve una referencia mutable. La
asignación permanece viva después de que el propietario salga de ámbito.

**Introspección CBGR**

Usa los siguientes métodos para inspeccionar un propietario y su cabecera de asignación.

```verum
h.generation()         -> UInt32     // valor en caché desde la construcción
h.epoch()              -> UInt16     // valor en caché desde la construcción
h.is_valid()           -> Bool       // tanto gen como epoch coinciden con la cabecera
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // relee la cabecera atómicamente (Acquire)
h.current_epoch()      -> UInt16     // relee epoch desde la cabecera
h.header_epoch()       -> UInt32     // alias de current_epoch (forma UInt32)
h.capabilities()       -> UInt16     // bits de capacidad de la cabecera
h.header_size()        -> Int        // tamaño en bytes de la cabecera CBGR — actualmente 32
```

`generation()` y `epoch()` leen los valores almacenados en el propietario.
`header_generation()` y `current_epoch()` leen los valores correspondientes
desde la cabecera de asignación con ordenamiento acquire.

**Implementaciones de protocolos**

| Protocolo | Restricción | Comportamiento |
|---|---|---|
| `Deref` / `DerefMut` | siempre | `*h` llama a `as_ref` / `as_mut` (comprobado por CBGR) |
| `Drop` | siempre | Destruye la carga útil propia y luego libera su asignación. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — asignación independiente |
| `Debug` | `T: Debug` | envuelve como `Heap(<inner>)` |
| `Display` | `T: Display` | transparente — delega en `T.fmt`, envoltorio invisible |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` y `Weak<T>` {#shared-and-weak}

```verum
// `new` es la única función asociada aquí; el resto son MÉTODOS.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

Una copia por valor de un manejador débil y un `clone()` explícito añaden cada uno un observador
débil. Almacenar el manejador en un registro le da a ese registro su propio observador.
Después de que el último propietario fuerte se destruye, los observadores existentes aún pueden copiarse
y sus llamadas a `upgrade()` devuelven `Maybe.None`.

`Weak<T>` implementa **`Eq`** y **`Hash`** basados en identidad — dos
`Weak<T>` son iguales si y solo si se produjeron a partir de la misma
asignación `Shared<T>` (coincidiendo `pointer + generation + epoch`).
Esta es la única igualdad sólida para manejadores débiles: comparar los valores
internos requeriría hacer upgrade-y-luego-deref, pero el upgrade puede fallar
a mitad de la comparación si otro hilo destruye el último `Shared`, rompiendo
la transitividad. La igualdad por identidad permite que `Map<Weak<T>, V>` funcione
(cachés para romper ciclos, registros de observadores con clave débil).
`Debug` en `Weak<T>` renderiza `Weak { gen: N, epoch: M, alive }` o
`… dropped }` para volcados post mortem sin filtrar punteros sin procesar.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // clona si es Borrowed
```

### `Pin<T>` {#pin}

`pin.set(value)` requiere `T: Unpin`. Almacena el reemplazo y devuelve el valor anterior. Quien llama toma posesión de ese valor y debe consumirlo cuando `T` es lineal. Llamar a `pin.into_inner()` transfiere el reemplazo a quien llama.

La carga útil vive en línea dentro del envoltorio. Mover el envoltorio puede cambiar la dirección de la carga útil.

### Helpers de punteros sin procesar {#raw-pointer-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // fugas de memoria
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
```

### Implementaciones de protocolos — Display es transparente, Debug es envuelto {#protocol-implementations-display-is-transparent-debug-is-wrapped}

Los tipos de punteros inteligentes en `core.base.memory` siguen una asimetría
deliberada entre **Display** y **Debug**:

| Tipo | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — envoltorio invisible | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — envoltorio invisible | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — invisible | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Justificación**:

  * `Display` es para el **renderizado orientado al usuario** — `print(x)`,
    `f"…{x}…"`, cuerpos de error de protocolos de red, líneas de registro. Los punteros
    estilo caja son conceptualmente invisibles en esta capa:
    `print(Heap.new(42))` debe producir `42`, no `Heap(42)`.

  * `Debug` es para la **carga útil de registro estructurado** — `core.base.log.{trace,debug,info,warn,error}`,
    `f"…{x:?}…"`, volcados estilo gdb, serializadores de instantáneas. Aquí el
    envoltorio SÍ es información: distinguir `Heap("hello")` frente a `"hello"`
    sin envolver diferencia «propiedad en el montículo» de un valor en pila
    durante el análisis de incidentes.

Esta separación refleja la convención de `Display for Box<T>` / `Debug for Box<T>`
de Rust y se alinea con el
[contrato de terna Display + Debug + Eq](#the-display-debug-eq-triple-error-type-contract)
anterior: todo tipo público de puntero de la biblioteca estándar ahora proporciona
`Display + Debug + Eq + Hash + Clone + Default + Ord` (condicionado por las
restricciones del tipo interno).

Para ver todas las primitivas de memoria consulta [`mem`](/es/docs/stdlib/mem).

---

## `panic` y aserciones {#panic-and-assertions}

### Pánicos {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // inmediato; sin desenrollado de pila
exit(code) -> !
```

### Aserciones {#assertions}

Aserciones centrales — siempre activas, entran en pánico al fallar:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Aserciones extendidas (añadidas para pruebas de calidad de referencia — consulta
**[Herramientas → Pruebas](/es/docs/tooling/testing)**):

```verum
// Comparación de Float con tolerancia — úsala EN LUGAR de assert_eq
// en cualquier valor de tipo Float; la igualdad IEEE-754 directa casi nunca es
// lo que deseas después de aritmética.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Comprobación de rango inclusivo: falla si v < lo o v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Comprobación de orden ascendente sobre &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Comprobación de pertenencia. Escaneo lineal O(n).
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Espera que la clausura entre en pánico. Tiene éxito si y solo si lo hace; falla la
// aserción si la clausura retorna normalmente. Implementada mediante
// catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Variantes solo de depuración — eliminadas en compilaciones release:

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### Marcadores {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("phase 2") -> !
todo("write me") -> !
```

### Captura de pánicos {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Usa `catch_unwind_async` cuando el callback espera trabajo asíncrono (`await`). Un retorno normal produce
`Result.Ok(value)`. Un pánico que se desenrolla a través de ese callback produce el mismo
mensaje y ubicación fuente que la operación síncrona.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Helpers en tiempo de compilación {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

Con el desenrollado habilitado, `catch_unwind` devuelve `Result.Err(PanicInfo)` cuando
el callback entra en pánico. Para un pánico lanzado por `panic_at`, `info.location()`
devuelve el archivo, línea y columna registrados dentro de `Maybe.Some`. Para
`panic(message)`, devuelve `Maybe.None`. `resume_unwind` preserva el mensaje y la ubicación originales.

La función insegura [`core.sys.init.set_panic_handler`](./sys.md#initialization)
instala un callback que se ejecuta una vez cuando comienza un pánico. Recibe el
mensaje, archivo, línea y columna a través de `&SysInitPanicInfo`. El compilador
debe poder demostrar que tanto la llamada como la limpieza de cualquier valor
capturado se completan sin suspenderse. El manejador por defecto escribe los detalles
del pánico en la salida de error estándar.

### `dbg` — imprimir y dejar pasar {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — entorno del proceso {#env-process-environment}

### Argumentos de CLI {#cli-arguments}

`args()` devuelve el nombre del programa seguido de sus argumentos como un `List<Text>`.
En el intérprete, el índice cero es la ruta de entrada. En un ejecutable nativo es
el nombre del programa suministrado por el sistema operativo. Los argumentos vacíos y los
valores literales `--` pasados al programa ocupan cada uno una posición.

`args_count()` devuelve el número de entradas. `arg(i)` lee una entrada como
`Maybe<Text>` y devuelve `Maybe.None` para un índice fuera de la lista.
`args_os()` itera sobre las mismas entradas como texto. En la frontera del SO,
el UTF-8 mal formado se decodifica con el carácter de reemplazo estándar.

### Variables de entorno {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // iterador sobre (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` es `NotPresent | NotUnicode(List<Byte>)`.

`vars()` toma una instantánea del entorno del proceso. Cada par contiene
el nombre y su valor, incluido un valor vacío o cualquier carácter `=`
dentro del valor. Los cambios realizados después de la llamada son visibles para un nuevo iterador.

### Ubicaciones estándar {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME o USERPROFILE
user() -> Maybe<Text>           // USER o USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL o COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP o /tmp
```

### Información de la plataforma {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" o "windows"
```

### Salida {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Utilidades de ruta {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // divide una cadena estilo PATH
```

---

## `Data` — valor dinámico tipado {#data-dynamic-typed-value}

Cuando realmente no conoces el esquema (p. ej., al leer configuración JSON
arbitraria), `Data` es el valor dinámico similar a JSON:

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### Construcción y análisis sintáctico {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Predicados de tipo y accesores {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Acceso a objetos y arreglos {#object-and-array-access}

Un objeto usa una clave `Text` y un arreglo usa un índice `Int`. Los corchetes seleccionan
el valor `Data` almacenado, de modo que expresiones como `root["items"][0]` pueden seguir
valores anidados. Una clave ausente, un índice fuera de rango o el tipo incorrecto de
contenedor provoca un pánico.

En macOS, el código nativo puede abortar al construir un objeto `Data` que contiene
un arreglo y un segundo campo, antes de la primera búsqueda. El intérprete puede
construir e indexar el mismo objeto.

| Operación | Resultado |
|---|---|
| `value.get(key)`, `value.at(index)` | Una referencia compartida en `Maybe.Some` cuando la ranura existe. |
| `value.get_mut(key)`, `value.at_mut(index)` | Una referencia mutable en `Maybe.Some`. Escribir a través de ella actualiza el contenedor. |
| `value.keys()`, `value.values()` | Una lista opcional de claves o valores de un objeto. |

Las búsquedas opcionales devuelven `Maybe.None` para una clave ausente, un índice negativo o
fuera de rango, o un tipo distinto de contenedor. Una ranura que contiene
`Data.Null` sigue produciendo `Maybe.Some`.

### Fusión y salida de texto {#merging-and-text-output}

`value.merge(&other)` y `value.deep_merge(&other)` combinan valores.
`value.to_json()` renderiza JSON y `value.to_json_pretty()` añade
sangría. Las claves de objeto y los valores de texto se entrecomillan y escapan.
`value.to_string()` devuelve los caracteres originales de un valor de texto y
usa la forma JSON compacta para otras variantes.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

Para esquemas tipados, prefiere tipos registro dedicados con `@derive(Serialize,
Deserialize)` — consulta [`serde.vr`](#serialisation-serialize-deserialize) a continuación.

---

## Serialización — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

El formato lo suministra una implementación de los protocolos duales `Serializer` /
`Deserializer` (uno por formato: JSON, TOML, YAML, …). La mayoría de los
tipos de usuario simplemente usan `@derive(Serialize, Deserialize)` y dejan que un
`cog` externo (p. ej. `toml`, equivalente a `serde_json`) impulse el formato.

Constructores auxiliares:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | Un controlador de formato toma prestado su serializador activo cuando inicia un registro. |
| `RecordSerializer.serialize_field(name, &value)` | Escribe el nombre del campo y luego pide al valor que se serialice en el mismo formato. |
| `RecordSerializer.end()` | Consume el escritor y devuelve la salida de `serialize_none()` del formato. |

Un error de nombre detiene la escritura del campo antes de que el formato reciba su valor.
Un error de valor se devuelve a quien llama después de haberse escrito el nombre.
Un formato que almacena solo contadores escalares puede finalizar el mismo escritor con
`end()` tras una escritura de campo exitosa o tras manejar un error de campo.
Si el formato conserva una referencia a un valor de campo, ese valor debe vivir tanto
como el formato lo utilice.

`SerdeError` es el error común: los constructores incluyen
`unexpected_type(expected, found)`, `missing_field(name)` y
`unknown_field(name)`.

---

## `error` — trazas de pila y cadenas {#error-backtraces-and-chains}

Un `StackFrame` expone el nombre de su función, nombre de archivo, línea y columna. Lee los
marcos de un `Backtrace` mediante `frames()` en orden del más interno al más externo.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Método | Resultado |
|---|---|
| `Backtrace.capture()` | Captura la pila de llamadas VBC actual en el intérprete. El código nativo devuelve una traza vacía. |
| `Backtrace.from_frames(frames)` | Conserva los marcos suministrados en orden. |
| `bt.frames()` | Toma prestada la lista de marcos. |
| `bt.is_empty()`, `bt.len()` | Informan si la lista está vacía y cuántos marcos contiene. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Renderizado de cadenas de error {#chain-rendering}

`format_error_chain(&error)` devuelve la primera descripción seguida de una
línea que comienza con `caused by: ` para cada fuente. `ErrorChain.new(&error)`
produce las mismas descripciones en orden. Cada llamada a `next()` avanza a
la siguiente causa. Una vez que el iterador devuelve `Maybe.None`, las llamadas
posteriores devuelven `Maybe.None`.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — protocolo de registro estructurado {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* opaco */ };
```

### Constructores de nivel (funciones libres) {#level-constructors-free-functions}

Para sitios de importación con `mount` que prefieren el estilo de función libre sobre
`LogLevel.Trace`:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` por sí mismo implementa `Eq`, `Ord`, `Clone`, `Copy`, `Hash`,
`Display`, `Debug`, `Default` (por defecto `Info`); `severity()` →
`0..4` y `name()` → `"TRACE".."ERROR"` son los accesores principales.

### Construcción de `LogRecord` {#logrecord-construction}

*Métodos de construcción encadenables (cada uno devuelve un nuevo registro):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | canónico de 3 argumentos |
| `LogRecord.simple(level, message)` | atajo, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — constructor imperativo {#logrecordbuilder-imperative-builder}

Para sitios donde un registro se ensambla a través de rutas de flujo de control
(p. ej., adjuntar campos condicionalmente antes de finalizar):

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon::disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

Valores por defecto: `Info` / mensaje vacío / sin campos / sin ubicación fuente.

### Registro con un proveedor {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn` y `error` reenvían su nivel y mensaje
al registrador en el ámbito actual. Declara `using [Logger]` en funciones
que usen estas operaciones y suministra un backend con `provide`.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` descarta los mensajes. Para suministrar un backend de aplicación, implementa
`Logger.log` y `Logger.is_enabled` en su tipo. Un `provide Logger` anidado
selecciona el backend interno para ese bloque y restaura el backend externo cuando
el bloque termina. [Proveedores de contexto](./context.md)

---

## `coinductive` — análisis de productividad y bisimulación {#coinductive-productivity-bisimulation-analysis}

Usa `corec_call` para registrar una llamada recursiva y su profundidad de guarda. `check_productivity` informa los nombres de las llamadas no resguardadas. Para el comportamiento observado, construye una traza a partir de observaciones etiquetadas con `trace`.

`bisimilar_up_to(left, right, depth)` compara etiquetas y cargas útiles en orden. `Distinct.divergence_at` es el índice basado en cero de la primera observación que difiere, incluida una observación presente en un solo lado. `Bisimilar.observed_depth` cuenta cuántas observaciones coincidieron dentro de la cota solicitada. Una cota de cero no inspecciona ninguna de las dos trazas.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## Métodos primitivos (`primitives.vr`) {#primitive-methods-primitives-vr}

Métodos inherentes en los tipos numéricos y de carácter integrados. Selección
destacada — consulta el código fuente para ver la lista completa.

Para receptores enteros con signo y sin signo, `x.min(y)` y `x.max(y)` seleccionan
el operando menor o mayor usando el ordenamiento entero del receptor. Con
`lo <= hi`, `x.clamp(lo, hi)` devuelve `lo` por debajo del intervalo, `hi` por encima
de él y `x` dentro de él. Los tres métodos preservan el ancho entero completo,
incluso para `Int128` y `UInt128`.

El método numérico `value.format_width(width, fill)` renderiza el texto decimal por defecto y
lo rellena a la izquierda. El signo cuenta hacia el ancho. Por ejemplo, un ancho
de cuatro con `.` como carácter de relleno renderiza `-7` como `..-7`. Un ancho menor o
igual a la longitud del número preserva todos los dígitos.

Los métodos numéricos `to_ne_bytes` y `from_ne_bytes` usan el orden de bytes
del destino de compilación. Cada valor ocupa su ancho completo de almacenamiento. Por ejemplo,
`Int` produce un `List<Byte>` de ocho elementos y `UInt128` produce un
`List<Byte>` de 16 elementos. Estas listas son de propiedad independiente y mutables.
`Int32`, `UInt32` y los tipos de punto flotante usan arreglos fijos de bytes.
`ISize` y `USize` usan un `List<Byte>` cuya longitud coincide con el ancho de
puntero en bytes del destino. Una lista pasada a `from_ne_bytes` debe contener
exactamente el número de bytes requerido por el tipo receptor.

### `Int` (64 bits con signo) {#int-64-bit-signed}

```
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two
arithmetic:   abs, signum, pow(n), min, max, clamp
checked:      checked_add, checked_sub, checked_mul, checked_div, ...
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, ...
saturating:   saturating_add, saturating_sub, saturating_mul
overflowing:  overflowing_add (-> (T, Bool)), ...
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes
conversion:   to_float, to_binary, to_hex, to_octal, to_text, parse_int
euclidean:    div_euclid, rem_euclid
range:        in_range, ilog2, ilog10, abs_diff
```

Usa `n.unsigned_abs()` cuando la magnitud deba caber para todo `Int`.
Su resultado `UInt64` representa exactamente la magnitud de `Int.MIN` como
`9223372036854775808_u64`.

### `Float` (64 bits) {#float-64-bit}

```
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.NAN
              Float.INFINITY  Float.NEG_INFINITY
classify:     is_nan, is_infinite, is_finite, is_normal,
              is_sign_positive, is_sign_negative
arithmetic:   abs, signum, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(n), exp, log, log10, log2
trig:         sin, cos, tan, asin, acos, atan, atan2
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, copysign, fma, hypot
conversion:   to_int, to_bits, from_bits, to_string, parse_float
```

`Float32` usa precisión IEEE 754 binary32. Una conversión desde `Float`, un literal
`f32` y un literal asignado a un enlace `Float32` redondean todos a esa
precisión. Por ejemplo, `16777217.0 as Float32` al ensancharse de vuelta da
`16777216.0`. `Float32.to_bits()` devuelve un `UInt32`. La codificación de
`1.0f32` es `0x3f800000`, y `1e-40` es subnormal en binary32.

### `Bool` {#bool}

```
.count()                // recuento de `true` en un segmento (modismo de extensión)
.to_int()               // 0 o 1
.to_text()              // "true" / "false"
parse_bool(text)
```

### `Char` {#char}

```
classify: is_alphabetic, is_numeric, is_whitespace, is_control,
          is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
encoding: encode_utf8, escape_debug
constants:Char.MIN  Char.MAX  Char.UNICODE_LIMIT
```

### `Byte` {#byte}

```
is_ascii, is_ascii_digit, is_ascii_alphabetic, is_ascii_whitespace
to_int, to_char, to_text
Byte.from_int(n)
```

---

## IDs y versionado {#ids-and-versioning}

### `uuid` — RFC 4122 / 9562 {#uuid-rfc-4122-9562}

```verum
let v4 = Uuid.new_v4();                // 122 bits aleatorios
let v7 = Uuid.new_v7();                // 48 bits unix-ms + 74 bits aleatorios
let text: Text = v7.to_text();
let back = Uuid.parse(&text)?;
```

v7 está ordenado por tiempo — el ordenamiento lexicográfico coincide con el ordenamiento
cronológico, ideal para claves primarias de bases de datos (sin fragmentación de árboles B). El
prefijo de marca temporal de 48 bits proviene de
`core.time.system_time.SystemTime.now().timestamp_millis()`
(reloj de pared, `clock_gettime(CLOCK_REALTIME)` en Unix); los
74 bits aleatorios restantes provienen del CSPRNG de la plataforma mediante
`core.sys.common.random_bytes`.

### `snowflake` — IDs de 64 bits de Twitter {#snowflake-twitter-64-bit-ids}

```verum
let mut gen = Snowflake.new(DEFAULT_EPOCH_MS, worker_id)?;
let id: UInt64 = gen.next_id()?;

// Descomponer.
let parts = snowflake.parse(id, DEFAULT_EPOCH_MS);
// { timestamp_ms, worker_id, sequence }
```

Disposición de bits: `[ 0 | 41-bit unix-ms | 10-bit worker | 12-bit seq ]`.
Monótonamente creciente dentro de un trabajador; el generador expone
dos errores distintos de regresión del reloj para que los relojes de pared no monótonos
nunca produzcan silenciosamente IDs no monótonos:

- `ClockRegressed(delta_ms)` — el reloj de pared retrocedió respecto
  al último ID emitido por este generador.
- `ClockBeforeEpoch(delta_ms)` — el reloj de pared es **anterior** a
  la época configurada (p. ej., sistemas embebidos con un RTC sin configurar
  que lee 1970 frente a la época de Twitter de 2010, o pruebas que usan una
  época futura). Antes de la corrección, la resta subyacente producía subdesbordamiento
  silencioso en `UInt64` y el valor desplazado por bits producía
  IDs corruptos no ordenables sin reportar ningún error.

La fuente del reloj de pared es `core.time.system_time.SystemTime.now()
.timestamp_millis()` — `clock_gettime(CLOCK_REALTIME)` en
Linux/macOS, `GetSystemTimePreciseAsFileTime` en Windows.

Se satura a 4 M IDs/s por trabajador (la secuencia de 12 bits da la vuelta cada
ms).

Elige UUID v4/v7 para interoperabilidad entre sistemas, y Snowflake para claves
primarias compactas de bases de datos con fragmentación explícita por trabajador.

### `nanoid` — IDs cortos seguros para URL {#nanoid-url-safe-short-ids}

```verum
let id = nanoid.generate();                                 // 21 caracteres ≈ 126 bits
let short = nanoid.generate_len(10);
let hex = nanoid.generate_with_alphabet(b"0123456789abcdef", 16);
```

Compatible byte a byte con las bibliotecas `nanoid` de JS/Go/Rust/Python.
El muestreo por rechazo sobre la máscara potencia de dos más pequeña
que cubre el alfabeto elimina el sesgo de módulo. Colisión por paradoja del cumpleaños
≈ 1 por 2,4 × 10¹⁸ IDs con la longitud por defecto.

### `semver` — Versionado semántico 2.0.0 {#semver-semantic-versioning-2-0-0}

```verum
let v = semver.parse(&Text.from("1.0.0-beta.1+build.5"))?;
// v.major = 1, v.pre_release = ["beta", "1"], v.build_meta = ["build", "5"]

let a = semver.parse(&Text.from("1.0.0-alpha"))?;
let b = semver.parse(&Text.from("1.0.0"))?;
assert(semver.cmp(&a, &b) < 0);      // release > prerelease (§11.3)
```

Analizador estricto §9 — se rechazan los ceros a la izquierda en identificadores
numéricos. Orden total completo §11: mayor/menor/parche →
prelanzamiento frente a lanzamiento → numérico < alfanumérico → menos
identificadores < más cuando el prefijo común es igual. Metadatos de compilación
ignorados en la precedencia (§10).

### `glob` — coincidencia de patrones estilo shell {#glob-shell-style-pattern-matching}

```verum
glob.matches("src/**/*.rs", "src/foo/bar.rs")    // true
glob.matches("*.rs", "src/lib.rs")               // false — * no cruza /

let pat = glob.compile("target/**")?;
pat.matches_path("target/debug/verum")           // true
```

| Forma | Coincide con |
| ---- | ------- |
| `*` | secuencia de caracteres que no son separadores |
| `**` | cualquier número de segmentos de ruta |
| `?` | un único carácter que no es separador |
| `[abc]` / `[a-z]` / `[!abc]` | clase / rango / negada |
| `\c` | literal `c` |

`**` sigue `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — la
convención de Bazel / Cargo / Jest / `.gitignore`.

---

## Véase también {#see-also}

- **[collections](/es/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/es/docs/stdlib/text)** — `Text` (cadena UTF-8), `Char`, formateador, expresiones regulares, literales etiquetados.
- **[mem](/es/docs/stdlib/mem)** — asignador CBGR y la implementación bajo `Heap` / `Shared`.
- **[sync](/es/docs/stdlib/sync)** — equivalentes seguros entre hilos de `Cell`, atómicos, `Mutex`, `RwLock`.
- **[Lenguaje → patrones](/es/docs/language/patterns)** — sintaxis de patrones usada con `Maybe` / `Result`.
- **[Lenguaje → manejo de errores](/es/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.
