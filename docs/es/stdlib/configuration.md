---
sidebar_position: 11
title: configuration
description: "Subsistema de configuración independiente del formato — modelo ConfigValue, FormatRegistry, adaptadores TOML y JSON, conversión entre formatos comprobada por capacidades y taxonomía ConfigError."
status: regression-only
locale: "es"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/es/docs/stdlib/configuration"
---

# `core.configuration` — Subsistema universal de configuración {#core-configuration-universal-configuration-subsystem}

Una interfaz unificada para analizar, serializar y convertir documentos de configuración entre formatos registrados mediante una representación `ConfigValue` compartida.

## Resumen de arquitectura {#architecture-summary}

```text
┌───────────────────────────────────────────────────────────────────┐
│ Layer 3 — entry points: load_text, dump_text, convert, registry   │
├───────────────────────────────────────────────────────────────────┤
│ Layer 2 — format protocol + registry, conversion, error taxonomy  │
├───────────────────────────────────────────────────────────────────┤
│ Layer 1 — built-in format adapters (TOML and JSON)                │
├───────────────────────────────────────────────────────────────────┤
│ Layer 0 — value (ConfigValue ADT — universal hub)                 │
└───────────────────────────────────────────────────────────────────┘
```

Cada formato de configuración implementa `ConfigFormat`, analizando texto a `ConfigValue` y serializando `ConfigValue` de vuelta a texto. Las conversiones entre dos formatos cualesquiera se componen a través de `ConfigValue` y se validan frente a las `FormatCapabilities` declaradas por el formato de destino.

## Estructura {#layout}

| Archivo | Contenido |
|---|---|
| `mod.vr` | Reexportaciones, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | ADT `ConfigValue`, predicados (`is_*`), accesores (`as_*`), `type_name`, constructores auxiliares |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | Analizador TOML 1.0 (`parse`, `parse_table`), escritor (`stringify`, `stringify_pretty`) y adaptador `TomlFormat` |
| `json.vr` | Adaptador JSON (`JsonFormat`) construido sobre `core.encoding.json` (`to_config_value`, `from_config_value`, `from_json_error`) |

## `ConfigValue` — el nodo categórico {#configvalue-the-categorical-hub}

```verum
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

`core.configuration.value` también proporciona predicados de tipo (`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), accesores que devuelven `Maybe` (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name` y atajos de construcción (`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`).

Un `FormatRegistry` conserva cada adaptador registrado tras `Shared<dyn ConfigFormat>`. `get_format` busca su identificador registrado y devuelve un manejador al mismo adaptador. La detección por ruta, extensión y MIME (`detect_by_path`, `detect_by_extension`, `detect_by_mime`) compara sin distinguir mayúsculas de minúsculas e invoca a los adaptadores tras liberar el bloqueo de lectura del registro. Un identificador, extensión o tipo MIME ausente produce `Maybe.None`. Registrar dos veces el mismo identificador devuelve `Result.Err`.

El intérprete informa actualmente un error cuando se destruye el último propietario compartido de un `dyn ConfigFormat` registrado, después de una búsqueda y llamada al adaptador exitosas.

Los adaptadores analizan texto fuente en `ConfigValue` y serializan valores compatibles de vuelta a texto. Quien llama puede pasar el valor producido por un adaptador directamente a otro.

## Protocolo de formato y opciones {#format-protocol-and-options}

`ConfigFormat` extiende `Send + Sync` e identifica un adaptador mediante `format_id()`, `display_name()`, `extensions()` y `mime_types()`. Sus métodos `parse` y `stringify` convierten entre texto y `ConfigValue`. Los métodos correspondientes `parse_with_options` y `stringify_with_options` reciben un argumento `&ConfigFormatOptions`.

`ConfigFormatOptions.payload` es un `ConfigValue` público. `empty_options()` construye una tabla vacía. Los adaptadores que solo aceptan este valor por defecto llaman a `options.require_empty(format_id)`. Una tabla no vacía o cualquier otro valor devuelve `ConfigErrorKind.UnsupportedFeature` con ese identificador de formato, coordenadas fuente a cero y `Maybe.None` como ruta.

`capabilities()` devuelve `FormatCapabilities` con campos públicos que el llamador puede inspeccionar antes de convertir. `default_capabilities()` establece `has_null`, `has_heterogeneous_arrays` y `single_root` en `true`. La preservación de comentarios, los bytes, las fechas/horas con desplazamiento y locales, las duraciones, las referencias y la preservación del orden de claves son `false` por defecto. Cada adaptador declara las capacidades que admite su códec.

El adaptador TOML (`toml_format()`) declara `has_heterogeneous_arrays` como `true`. Por ejemplo, `parse_table` lee `items = [1, true, "two"]` como un entero, un booleano y una cadena en ese orden. Las tablas TOML usan `Map`, por lo que `preserves_key_order` es `false`. El escritor TOML emite nombres de tabla y claves en orden alfabético y conserva el orden de los elementos de arreglo, incluidos los arreglos de tablas.

El adaptador JSON (`json_format()`) conserva enteros, flotantes, cadenas, booleanos, nulo, arreglos y objetos. Su escritor devuelve `ConfigErrorKind.InvalidNumber` para flotantes no finitos y `ConfigErrorKind.UnsupportedFeature` para valores como bytes, fechas y duraciones. Un documento mal formado conserva la línea, columna y desplazamiento en bytes del analizador JSON.

Para la conversión entre formatos, `convert_value_to_text` y `convert_text` aplican las capacidades declaradas del destino (y `validate_conversion(value, dst_caps)` informa de las características que se perderían sin generar salida). Con `LossPolicy.AcceptWithWarnings`, un valor de bytes destinado a JSON se convierte en una cadena en el alfabeto Base64 estándar con relleno. El `ConvertedDocument` devuelto expone `text` y `warnings`. Cada `ConversionWarning` identifica la `feature` original, su representación `coerced_to` y el `path` en el documento fuente. Usa `LossPolicy.Reject` para devolver `ConfigErrorKind.LossyConversion` cuando el destino no puede representar el valor directamente, o `LossPolicy.Accept` para convertir en silencio.

## Puntos de entrada de nivel superior {#top-level-entry-points}

`core.configuration` exporta un registro integrado inicializado de forma perezosa (`builtin_registry()`) precargado con los adaptadores TOML y JSON, junto con cuatro funciones de conveniencia:

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

Se pueden añadir adaptadores personalizados que implementen `ConfigFormat` a un registro privado creado con `registry_new()` o a `builtin_registry()` mediante `register_format`.

## Taxonomía de errores {#error-taxonomy}

Un `ConfigError` incluye el formato que lo notificó, un tipo estructurado y un mensaje. Quien llama puede leer cada campo directamente. Para un error localizado en el origen, `line` y `column` empiezan en uno. La columna cuenta bytes UTF-8 desde el principio de la línea. `byte_offset` cuenta bytes desde el principio del documento empezando en cero.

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

`config_err` construye un error con `path` en `Maybe.None`. `with_path(error, path)` devuelve un error con esa ruta de documento preservando formato, tipo, posición fuente y mensaje. `config_error_kind_name(&kind)` devuelve el nombre canónico de la variante, y `category(&kind)` clasifica cada `ConfigErrorKind` en la `ConfigErrorCategory` de cinco niveles (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`).

`core.configuration.error` ofrece auxiliares canónicos de `FormatId` (`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`). Solo TOML y JSON incluyen adaptadores integrados; el resto de identificadores están disponibles para adaptadores personalizados o externos. `core.configuration.json.from_json_error` traduce un `JsonError` a `ConfigError` conservando sus coordenadas y mensaje originales.

`FormatId` acepta de 1 a 32 bytes ASCII: el primero debe ser una letra minúscula `a`–`z`, y el resto pueden ser minúsculas, dígitos, `_` o `-`. Es un `Text` refinado con implementaciones explícitas de `PartialEq`, `Eq`, `Clone`, `Hash` y `Debug`. La comparación y el hash observan el texto subyacente mediante préstamos de solo lectura; identificadores iguales tienen el mismo hash que su texto portador. El formato `Debug` envuelve el identificador validado directamente entre comillas dobles porque el alfabeto ASCII permitido no contiene caracteres que requieran escape.

`kind` identifica el fallo concreto:

| Grupo | Tipos |
|---|---|
| Sintáctico | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Estructural | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Límites de recursos | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Semántico / esquema | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Conversión | `LossyConversion` `UnsupportedFeature` |
| E/S | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Ejemplo de composición {#composition-example}

Esta función convierte un documento TOML que contiene valores compatibles con JSON. Por ejemplo, `answer = 42` produce `{"answer":42}`. Quien llama recibe el error de análisis o serialización si falla cualquiera de las dos operaciones.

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

Usa `core.base.env.vars()` para leer una instantánea del entorno del proceso. Cada iteración produce un par `(Text, Text)` con un nombre y su valor.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // fold into your own overlay however your merge strategy wants it
}
```

No existe un cargador tipado por esquemas, un fusionador recursivo de capas ni un interpolador de entorno integrado en `core.configuration`. El código de aplicación compone sus valores por defecto, documentos analizados y superposiciones de entorno directamente a partir de `ConfigValue`, `ConfigFormat` y `core.base.env.vars()`.
