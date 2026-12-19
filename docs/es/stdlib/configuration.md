---
sidebar_position: 11
title: configuration
description: "Subsistema universal de configuración — analizar, serializar, validar, convertir, fusionar e interpolar entre formatos (TOML / YAML / JSON / INI / env)."
status: regression-only
locale: "es"
canonicalId: "stdlib/configuration"
canonicalSha256: "e4996773e2ccfa4c"
slug: "/es/docs/stdlib/configuration"
---

# `core.configuration` — Subsistema universal de configuración {#core-configuration-universal-configuration-subsystem}

Una superficie unificada para analizar, serializar, validar, convertir,
fusionar e interpolar configuraciones en cualquier formato compatible.

## Resumen de la arquitectura {#architecture-summary}

```
┌──────────────────────────────────────────────────────────┐
│ Capa 4 — este módulo: Configuration<T>::load*            │
├──────────────────────────────────────────────────────────┤
│ Capa 3 — esquema, ruta, fusión, env, conversión          │
├──────────────────────────────────────────────────────────┤
│ Capa 2 — protocolo de formato + registro, error          │
├──────────────────────────────────────────────────────────┤
│ Capa 1 — adaptadores de formato (TOML y JSON)            │
├──────────────────────────────────────────────────────────┤
│ Capa 0 — valor (ADT ConfigValue — núcleo categórico)     │
└──────────────────────────────────────────────────────────┘
```

**Posición categórica**: este módulo es la **categoría rebanada (slice category)**
sobre `ConfigValue` cuyos objetos son registros tipados `T` y cuyos morfismos
son adaptadores de carga/guardado que preservan refinamientos. El tipo
`Configuration<T>` es la clausura universal: cualquier `T` que admita
`@derive(ConfigSchema)` se puede cargar y guardar automáticamente en todos
los formatos registrados con la misma forma en el sitio de llamada.

## Organización {#layout}

| Archivo | Contenido |
|---|---|
| `mod.vr` | reexportaciones + API de usuario `Configuration<T>::load*` |
| `value.vr` | ADT `ConfigValue` — núcleo categórico para todos los formatos |
| `format.vr` | `ConfigFormat`, opciones, capacidades y registro de formatos |
| `convert.vr` | conversión `ConfigValue ↔ tipos Verum` |
| `error.vr` | taxonomía de `ConfigError` |
| `toml.vr` | analizador, escritor y adaptador de configuración TOML |
| `json.vr` | adaptador JSON construido sobre `core.encoding.json` |

## ConfigValue — el núcleo categórico {#configvalue-the-categorical-hub}

```verum
// Cada variante lleva el prefijo `Config`, y hay catorce: las cuatro
// formas de fecha y hora de TOML son ramas distintas, y los bytes,
// las duraciones y un envoltorio etiquetado forman parte del modelo.
public type ConfigValue is
      ConfigNull
    | ConfigBool(Bool)
    | ConfigInt(Int)
    | ConfigFloat(Float)
    | ConfigString(Text)
    | ConfigBytes(List<Byte>)
    | ConfigOffsetDateTime(Rfc3339Time)
    | ConfigLocalDateTime(Rfc3339Time)
    | ConfigLocalDate(Rfc3339Time)
    | ConfigLocalTime(Rfc3339Time)
    | ConfigDuration(Duration)
    | ConfigArray(List<ConfigValue>)
    | ConfigTable(Map<Text, ConfigValue>)
    | ConfigTagged(Text, Heap<ConfigValue>);
```

Un registro de formatos conserva cada adaptador registrado. `get_format` busca su
identificador registrado y devuelve un manejador al mismo adaptador. La detección
de rutas y tipos MIME compara sin distinguir mayúsculas de minúsculas e invoca a los
adaptadores tras liberar el bloqueo de lectura del registro. Un identificador, extensión
o tipo MIME ausente produce `Maybe.None`. Registrar dos veces el mismo identificador
devuelve un error.

Actualmente, el intérprete informa un error cuando se destruye el último propietario
compartido de un `dyn ConfigFormat` registrado, después de una búsqueda y una llamada
al adaptador exitosas.

Los adaptadores analizan el texto fuente en `ConfigValue` y serializan los valores
compatibles de vuelta a texto. Quien llama puede pasar el valor producido por un
adaptador a otro.

## Protocolo de formato y opciones {#format-protocol-and-options}

`ConfigFormat` identifica un adaptador mediante `format_id()`,
`display_name()`, `extensions()` y `mime_types()`. Sus métodos `parse` y
`stringify` convierten entre texto y `ConfigValue`. Los métodos correspondientes
`parse_with_options` y `stringify_with_options` reciben un argumento
`&ConfigFormatOptions`.

`ConfigFormatOptions.payload` es un `ConfigValue` público. `empty_options()`
construye una tabla vacía. Los adaptadores que solo aceptan este valor predeterminado
llaman a `options.require_empty(format_id)`. Una tabla no vacía o cualquier otro valor
devuelve `ConfigErrorKind.UnsupportedFeature` con ese identificador de formato,
coordenadas de origen en cero y `Maybe.None` como ruta.

`capabilities()` devuelve `FormatCapabilities` con campos públicos que los
llamadores pueden inspeccionar antes de la conversión. `default_capabilities()`
establece `has_null`, `has_heterogeneous_arrays` y `single_root` en `true`. La
preservación de comentarios, bytes, fechas y horas con desplazamiento o locales,
duraciones, referencias y preservación del orden de claves toman `false` por defecto.
Cada adaptador suministra las capacidades que su códec admite.

El adaptador TOML informa `has_heterogeneous_arrays` como `true`. Por ejemplo,
`parse_table` lee `items = [1, true, "two"]` como un entero, un booleano y
una cadena en ese orden. Las tablas TOML usan `Map`, por lo que `preserves_key_order`
es `false`.

El escritor TOML emite los nombres de tabla y las claves en orden clasificado y
preserva el orden de las entradas de arreglos, incluidos los arreglos de tablas.

El adaptador JSON preserva enteros, valores en punto flotante, cadenas, booleanos,
nulos, arreglos y objetos. Su escritor devuelve `InvalidNumber` para flotantes no
finitos y `UnsupportedFeature` para valores como bytes, fechas y duraciones.
Un documento mal formado incluye la línea, la columna y el desplazamiento en bytes
del analizador JSON.

Para la conversión entre formatos, `convert_value_to_text` aplica las capacidades
declaradas del destino. Con `LossPolicy.AcceptWithWarnings`, un valor de bytes
destinado a JSON se convierte en una cadena en el alfabeto Base64 estándar con
relleno. El `ConvertedDocument` devuelto expone `text` y `warnings`. Cada
advertencia identifica la característica original (`feature`), su representación
coercitiva (`coerced_to`) y la ruta (`path`) en el documento de origen. Utilice
`LossPolicy.Reject` para devolver un error de conversión cuando el destino no
pueda representar el valor directamente.

## `Configuration<T>` tipado {#typed-configuration}

```verum
public type Configuration<T> is { value: T };

public fn load_str<T: ConfigSchema>(
    source: &Text,
    format: &Text,
) -> Result<Configuration<T>, ConfigError>;

public fn load_file<T: ConfigSchema>(
    path: &Text,
) -> Result<Configuration<T>, ConfigError>;  // formato inferido a partir de la extensión

public fn save_str<T: ConfigSchema>(
    config: &Configuration<T>,
    format: &Text,
) -> Result<Text, ConfigError>;

public fn save_file<T: ConfigSchema>(
    config: &Configuration<T>,
    path: &Text,
) -> Result<(), ConfigError>;
```

`@derive(ConfigSchema)` en cualquier tipo registro genera la conversión
`ConfigValue ↔ T`. Los tipos de refinamiento se preservan a lo largo del viaje
de ida y vuelta: `port: Int { > 0 && < 65536 }` rechaza valores fuera de rango
en el momento de la carga con un `ConfigError` estructurado cuyo `kind` es
`ConfigErrorKind.RefinementViolation`, llevando la ruta del campo en `path` y el
motivo legible por humanos en `message`.

## Taxonomía de errores {#error-taxonomy}

Un `ConfigError` lleva el formato que lo notificó, un tipo estructurado y un
mensaje. Quienes llaman pueden leer cada campo directamente. Para un error
ubicado en el código fuente, `line` y `column` comienzan en uno. La columna cuenta
bytes UTF-8 desde el principio de la línea. `byte_offset` cuenta bytes desde el
principio del documento, comenzando en cero.

```verum
public type ConfigError is {
    public format_id: FormatId,
    public kind: ConfigErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
    public path: Maybe<Text>,
};
```

`config_err` construye un error con `path` establecido en `Maybe.None`.
`with_path(error, path)` devuelve un error con esa ruta de documento y
preserva el formato, el tipo, la posición en el código fuente y el mensaje. Utilice
`format_id_json()` para diagnósticos de JSON. `core.configuration.json.from_json_error`
traduce un diagnóstico del analizador a la taxonomía de configuración y preserva
sus coordenadas y mensaje notificados.

`FormatId` acepta de 1 a 32 bytes ASCII: el primero debe ser una letra minúscula `a`–`z`,
y el resto pueden ser letras minúsculas, dígitos, `_` o `-`.
Es un `Text` refinado con implementaciones explícitas de `PartialEq`, `Eq`, `Hash` y
`Debug`. La comparación y el cálculo de hash observan el texto subyacente
mediante préstamos de solo lectura. Los identificadores iguales tienen el mismo hash
que su portador de texto. El formateo de depuración usa el formateador de texto para
entrecomillar y escapar el identificador.

`kind` identifica el fallo específico.

| Grupo | Tipos |
|---|---|
| Sintáctico | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Estructural | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Límites | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Cargador tipado | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` |
| Referencias | `InvalidReference` `CircularReference` |
| Conversión | `LossyConversion` `UnsupportedFeature` |
| E/S | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Fusión e interpolación {#merge-interpolation}

```verum
public fn merge(base: ConfigValue, overlay: ConfigValue) -> ConfigValue;
public fn interpolate(value: &mut ConfigValue, env: &Map<Text, Text>)
    -> Result<(), ConfigError>;
```

La fusión es recursiva en profundidad: las claves de `Table` se unen de forma
recursiva, los `Array` de la capa superpuesta reemplazan a los de la base y en los
escalares gana la capa superpuesta. La interpolación expande la sintaxis
`${ENV_VAR}` / `${ENV_VAR:-default}` frente al mapa de entorno proporcionado.

## Estado {#status}

| Archivo | Estado |
|---|---|
| `mod.vr` | **undocumented** — superficie completa de carga/guardado — aún sin suite de conformidad |
| `value.vr` | Catorce variantes de valor — [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) |
| `format.vr` | Las opciones y los campos de capacidades tienen cobertura ejecutable. El tiempo de vida y la inicialización del registro siguen bajo validación. [Pruebas de formato](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) |
| `convert.vr` | **unverified** — ConfigValue ↔ T (incl. preservación de refinamientos) — [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) |
| `error.vr` | **regression-only** — taxonomía completa — [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) |
| `toml.vr` | Tablas anidadas, arreglos de tablas, escrituras ordenadas, errores tipados y viajes de ida y vuelta. [Pruebas TOML](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) |
| `json.vr` | Viajes de ida y vuelta de objetos anidados, identificador, coordenadas de error y manejo de opciones no soportadas. [Pruebas JSON](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) |

## Ejemplo de composición {#composition-example}

Esta función convierte un documento TOML que contiene valores compatibles con JSON.
Por ejemplo, `answer = 42` produce `{"answer":42}`. Quien llama recibe
el error de análisis o serialización si alguna de las operaciones falla.

```verum
mount core.configuration.error.ConfigError;
mount core.configuration.format.ConfigFormat;
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn toml_to_json(source: &Text) -> Result<Text, ConfigError> {
    let value = toml_format().parse(source)?;
    json_format().stringify(&value)
}
```

Use `core.base.env.vars()` para leer una instantánea del entorno del proceso.
Cada iteración produce un par `(Text, Text)` que contiene un nombre y su valor.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // pliegue en su propia capa superpuesta según requiera su estrategia de fusión
}
```

No existe un puente prefabricado `configuration.from_env::<T>()` desde ese iterador
hacia una capa superpuesta tipada, ni ninguna función de conveniencia
`Configuration<T>::load*` que envuelva ruta, análisis y fusión en una sola llamada.
El código de la aplicación ensambla los valores predeterminados, las capas de archivo
y las de entorno a partir de estas primitivas.

El fundamento categórico (categoría rebanada sobre `ConfigValue`) garantiza que
estas composiciones sean asociativas y preserven la identidad: el resultado de
fusionar valores predeterminados+usuario+entorno es independiente de la agrupación.
