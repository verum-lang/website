---
sidebar_position: 11
title: configuration
description: "Subsistema de configuración independiente del formato — modelo ConfigValue, FormatRegistry, adaptadores TOML 1.0 y JSON, conversión entre formatos comprobada por capacidades y taxonomía ConfigError."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en core-tests/configuration/{error,format,value,merge,convert,toml,json}, cubriendo identificadores de formato, enrutamiento de ConfigError, Clone/Debug/Eq de ConfigValue, combinación de superposiciones, conversión comprobada por capacidades e ida y vuelta de TOML 1.0 / JSON. La limpieza de Shared<dyn ConfigFormat> bajo el intérprete y la paridad con AOT nativo se siguen por separado."
locale: "es"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/es/docs/stdlib/configuration"
---

# `core.configuration` — Subsistema universal de configuración {#core-configuration-universal-configuration-subsystem}

`core.configuration` proporciona una superficie unificada en el **Anillo 2 (data)** para analizar, serializar y convertir documentos de configuración entre formatos mediante una representación compartida `ConfigValue`. Los adaptadores integrados cubren **TOML 1.0** (`core.configuration.toml`) y **JSON** (`core.configuration.json`), y los formatos personalizados se conectan al mismo `FormatRegistry` a través del protocolo `ConfigFormat`.

**Cuándo elegir `core.configuration` frente a `core.encoding`:**

- Utilice `core.configuration` para archivos de configuración redactados por humanos (manifiestos, ajustes de servicio, documentos TOML), detección automática de formato por ruta/extensión/MIME y conversión entre formatos comprobada por capacidades con políticas explícitas de pérdida.
- Utilice [`core.encoding`](/es/docs/stdlib/encoding) directamente para intercambio entre máquinas en formato de red (JSON, Base64, hexadecimal, varint, JSON Pointer) sin abstracciones de concentrador de configuración.

## Inicio rápido {#quick-start}

### Auxiliares puros de análisis TOML e identificadores de formato (ejecutables sin E/S de disco) {#pure-toml-helpers}

```verum
mount core.configuration.toml.{parse, stringify_pretty};
mount core.configuration.{format_id_json, format_id_toml};
mount core.configuration.error.{ConfigErrorKind, config_error_kind_name};

fn main() {
    let src = "name = \"orders-api\"\nport = 8080\n";
    let doc = parse(&src).unwrap();
    let rendered = stringify_pretty(&doc);
    assert(rendered.contains("orders-api"));
    assert(rendered.contains("8080"));
    assert(format_id_toml() != format_id_json());
    let name = config_error_kind_name(&ConfigErrorKind.UnexpectedEof);
    assert_eq(name, "UnexpectedEof");
    print(f"configuration ok: toml={format_id_toml()}, kind={name}\n");
}
```

### Detección automática del formato a partir de la ruta del archivo {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // Detectar automáticamente el formato por la extensión del archivo mediante builtin_registry().
    let filename = "Verum.toml";
    let doc = load_text_for_path(toml_source, &filename)?;
    let root = as_table(&doc).unwrap();
    let k_name = "name".to_text();
    let k_port = "port".to_text();
    let name_val = root.get_key_value(&k_name).unwrap().1;
    let port_val = root.get_key_value(&k_port).unwrap().1;
    let name = as_string(name_val).unwrap();
    let port = as_int(port_val).unwrap();
    assert(!name.is_empty());
    assert(port > 0);

    // Serializar el ConfigValue analizado como JSON mediante builtin_registry().
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Cómo elegir una API de configuración {#choosing-a-configuration-api}

| Necesidad | API | Notas |
| --- | --- | --- |
| Analizar o formatear TOML 1.0 directamente | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Superficie directa `TomlValue` / `TomlError` sin sobrecarga de búsqueda en el registro |
| Detectar automáticamente el formato de configuración por el nombre de archivo | `load_text_for_path(text, &filename)` | Enruta `.toml` y `.json` a través de `builtin_registry()` hacia `ConfigValue` |
| Analizar o serializar con un identificador de formato explícito | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Selección determinista de formato sin depender de las extensiones de archivo |
| Convertir documentos entre formatos con comprobaciones de fidelidad | `convert(text, &src_id, &dst_id, policy)` | Aplica `LossPolicy` e informa `ConversionWarning` cuando el formato de destino carece de los tipos de origen |
| Superponer anulaciones de entorno sobre valores predeterminados base | `merge_values` / `merge_tables` (`core.configuration.value`) | Combinación profunda recursiva de superposiciones sobre tablas `ConfigValue` |
| Intercambio entre máquinas en formato de red (JSON, Base64, hex, varint) | [`core.encoding`](/es/docs/stdlib/encoding) | Códecs de más bajo nivel sin abstracciones de concentrador de configuración ni superposiciones |

## Estructura de módulos {#module-layout}

| Archivo | Contenido |
| --- | --- |
| `mod.vr` | Reexportaciones raíz, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | ADT `ConfigValue` de 14 variantes, predicados (`is_*`), accesores (`as_*`), `type_name`, constructores y combinación recursiva de superposiciones (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, auxiliares de búsqueda y detección. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name` y auxiliares canónicos `format_id_*`. |
| `toml.vr` | Analizador TOML 1.0 (`parse`, `parse_table`), serializador (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | Adaptador JSON (`JsonFormat`, `json_format`) sobre `core.encoding.json` con `json_to_config_value`, `json_from_config_value`, `from_json_error` y `register_json_format`. |

## Puntos de entrada de nivel superior (`core.configuration`) {#top-level-entry-points-core-configuration}

La raíz del módulo mantiene un registro singleton inicializado de forma perezosa (`builtin_registry()`) que publica los adaptadores TOML y JSON en el primer acceso.

| Función | Firma | Comportamiento |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | Devuelve el registro compartido precargado con TOML y JSON. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | Analiza `text` usando el adaptador registrado para `format_id`. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | Detecta automáticamente el formato a partir de la extensión de `filename` y analiza `text`. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | Serializa `value` usando el adaptador registrado para `format_id`. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Analiza con `src_id`, aplica comprobaciones de capacidades bajo `policy` y serializa con `dst_id`. |

## `ConfigValue` — Modelo universal de valores {#configvalue-universal-value-hub}

`ConfigValue` implementa `Clone` (copia profunda recursiva), `Debug`, `PartialEq` estructural y `Eq`. Cada adaptador de formato analiza hacia `ConfigValue` y serializa las variantes soportadas de vuelta a texto.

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

### Predicados, accesores y constructores {#predicates-accessors-and-constructors}

Todas las funciones siguientes se definen en `core.configuration.value` y se reexportan en `core.configuration`:

| Grupo | Funciones | Notas |
| --- | --- | --- |
| Predicados (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` coincide con `ConfigInt` o `ConfigFloat`; `is_datetime` coincide con las cuatro variantes temporales. |
| Accesores de valor | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` también amplía `ConfigInt` a `Float`. |
| Accesores prestados | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Toman prestada la carga útil sin clonar. |
| Diagnósticos | `type_name(&ConfigValue) -> Text` | Devuelve `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"` o `"tagged:<tag>"`. |
| Constructores | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Constructores concisos de valores para creación programática. |
| Combinación de superposiciones | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Combinación recursiva inmutable: las entradas `ConfigTable` anidadas se combinan clave por clave mientras que los escalares y arreglos de `overlay` reemplazan a `base`. |

## `ConfigFormat`, `FormatCapabilities` y `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### Protocolo `ConfigFormat` y `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` extiende `Send + Sync` para que los adaptadores puedan compartirse de forma segura entre hilos dentro de `FormatRegistry`:

```verum
public type ConfigFormat is protocol extends Send + Sync {
    fn format_id(&self) -> FormatId;
    fn display_name(&self) -> Text;
    fn extensions(&self) -> List<Text>;
    fn mime_types(&self) -> List<Text>;
    fn capabilities(&self) -> FormatCapabilities;
    fn parse(&self, source: &Text) -> Result<ConfigValue, ConfigError>;
    fn parse_with_options(&self, source: &Text, options: &ConfigFormatOptions) -> Result<ConfigValue, ConfigError>;
    fn stringify(&self, value: &ConfigValue) -> Result<Text, ConfigError>;
    fn stringify_with_options(&self, value: &ConfigValue, options: &ConfigFormatOptions) -> Result<Text, ConfigError>;
};
```

`ConfigFormatOptions` transporta un `payload: ConfigValue` público. `empty_options()` construye una tabla vacía; los adaptadores sin opciones configurables llaman a `options.require_empty(format_id)`, que devuelve `ConfigErrorKind.UnsupportedFeature` ante cualquier carga útil no vacía.

### `FormatCapabilities` {#formatcapabilities}

Cada campo de `FormatCapabilities` es un `Bool` público. `default_capabilities()` habilita `has_null`, `has_heterogeneous_arrays` y `single_root`, y establece todos los demás campos en `false`:

| Campo | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
| --- | --- | --- |
| `preserves_comments` | `false` | `false` |
| `has_null` | `true` | `false` |
| `has_bytes` | `false` | `false` |
| `has_offset_datetime` | `false` | `true` |
| `has_local_datetime` | `false` | `true` |
| `has_duration` | `false` | `false` |
| `has_references` | `false` | `false` |
| `has_heterogeneous_arrays` | `true` | `true` |
| `preserves_key_order` | `false` | `false` |
| `single_root` | `true` | `true` |

### `FormatRegistry` {#formatregistry}

`FormatRegistry` almacena entradas `Shared<dyn ConfigFormat>` bajo un `RwLock`. Las búsquedas clonan el manejador `Shared` y liberan el bloqueo de lectura antes de ejecutar código del adaptador. Las búsquedas por extensión, ruta y MIME no distinguen mayúsculas de minúsculas ASCII.

| Función | Firma | Descripción |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Crea un registro privado vacío. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Registra un adaptador; rechaza `format_id` duplicados. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Búsqueda por `FormatId` exacto. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Coincide con la extensión (sin punto inicial), sin distinguir mayúsculas/minúsculas. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Extrae la extensión del último segmento de ruta y busca coincidencia. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Coincide con el tipo MIME registrado, sin distinguir mayúsculas/minúsculas. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Obtiene una instantánea de todos los valores `FormatId` registrados. |

:::note{title="Advertencia sobre destructores en el intérprete"}
Bajo el intérprete, destruir el último propietario de `Shared<dyn ConfigFormat>` tras una búsqueda en el registro y una llamada al adaptador exitosas informa actualmente un error de limpieza.
:::

## Conversión entre formatos y `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` compone análisis, comprobación de capacidades, coerción y serialización:

| Elemento | Firma / Campos | Descripción |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Elige si las características no soportadas por el destino fallan (`ConfigErrorKind.LossyConversion`), realizan coerción en silencio o realizan coerción con advertencias estructuradas. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Describe un valor convertido por coerción y su ruta por puntos/índices (`""` en la raíz). |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Texto de destino más las advertencias recopiladas (vacías bajo `Reject` y `Accept`). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Recorrido de prueba que devuelve entradas `"<path>: <feature>"` (`"<root>: <feature>"` en la raíz; `"local-date-or-time"` para `ConfigLocalDate`/`ConfigLocalTime`; no entra recursivamente en cargas útiles de `ConfigTagged`) por cada valor que se perdería; una lista vacía significa conversión sin pérdida. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Adapta `value` a `dst.capabilities()` bajo `policy` y serializa a cadena. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Analiza `source` con `src` y luego ejecuta `convert_value_to_text` hacia `dst`. |

Cuando `policy` es `Accept` o `AcceptWithWarnings`, las características ausentes de `FormatCapabilities` del destino se convierten por coerción como sigue:

| Variante de origen | Capacidad de destino comprobada | Representación tras coerción |
| --- | --- | --- |
| `ConfigNull` | `has_null` | Cadena vacía `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | Cadena Base64 estándar con relleno (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | Cadena RFC 3339 (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | Cadena RFC 3339 (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Texto compacto de duración (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, con un `"-"` inicial para duraciones negativas; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(siempre con pérdida)* | Elimina la etiqueta y convierte recursivamente `payload` (`coerced_to: "untagged-payload"`). |
| `ConfigArray` heterogéneo | `has_heterogeneous_arrays` | Arreglo de valores de elementos convertidos a cadena (`""` para nulo, `"true"`/`"false"` para booleanos, texto decimal para enteros/flotantes, texto sin procesar para cadenas, Base64 para bytes, RFC 3339 para temporales, texto compacto para duraciones, cargas útiles sin etiqueta para valores etiquetados, `[a, b]` para arreglos anidados y `{k=v}` para tablas anidadas; `coerced_to: "string-array"`). |

## Adaptadores de formato integrados {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` implementa un analizador y serializador estricto de [TOML 1.0.0](https://toml.io/en/v1.0.0) con límites de recursos integrados (profundidad 128, cadena 32 MiB, arreglo 1 000 000 de elementos, tabla 1 000 000 de claves).

- **`TomlValue` (10 variantes):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` y `TomlErrorKind`:** `TomlError` expone `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (línea indexada desde 1 y columna de byte UTF-8) y `message(&self) -> &Text`, e implementa `Display`, `Debug`, `PartialEq` y `Eq`. `TomlErrorKind` tiene 16 variantes (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| Función | Firma | Descripción |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Analiza un documento TOML como `TomlValue.TomlTable`. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Analiza directamente en el mapa de tabla raíz. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Representación compacta en línea. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Disposición de tabla multilínea con claves/subtablas ordenadas preservando el orden de los elementos en arreglos de tablas. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | Inserción sin pérdidas en `ConfigValue`. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Inversa parcial; rechaza `ConfigNull`, `ConfigBytes`, `ConfigDuration` y `ConfigTagged` con `UnsupportedFeature`. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | Adaptador `ConfigFormat` (`format_id = "toml"`, extensión `"toml"`, MIME `"application/toml"` y `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | Registra `TomlFormat` en `reg`. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` envuelve `core.encoding.json` como un adaptador `ConfigFormat` (`format_id = "json"`, extensión `"json"`, MIME `"application/json"`). A diferencia de `core.configuration.toml`, sus auxiliares de conversión llevan un prefijo `json_`:

| Función | Firma | Descripción |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | Construye el adaptador JSON de `ConfigFormat`. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | Inserción sin pérdidas que preserva `JsonInt`, `JsonFloat`, `JsonNull`, arreglos y objetos. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Rechaza flotantes no finitos (`InvalidNumber`) y variantes no JSON como bytes, fechas/horas, duraciones y valores etiquetados (`UnsupportedFeature`). |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Traduce `JsonError` preservando línea, columna, desplazamiento en bytes y mensaje. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | Registra `JsonFormat` en `registry`. |

## Taxonomía de errores {#error-taxonomy}

Un `ConfigError` transporta el `format_id` de origen, `kind` estructurado, coordenadas de origen (`line` y `column` están indexadas desde 1 con columnas de bytes UTF-8; `byte_offset` está indexado desde 0), `message` legible por humanos y `path` opcional en el documento:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` establece `path` a `Maybe.None`.
- `with_path(err: ConfigError, path: Text) -> ConfigError` adjunta `Maybe.Some(path)` preservando todos los demás campos.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` asigna cada tipo a la clasificación de cinco niveles `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`). `ConfigError`, `ConfigErrorKind` y `ConfigErrorCategory` implementan todos `Display`, `Debug`, `PartialEq`, `Eq` y `Clone`.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` devuelve el nombre canónico de la variante. Tenga en cuenta que `config_error_kind_name` reside en **`core.configuration.error`** y **no** se reexporta en la raíz `core.configuration`.

### `FormatId` y auxiliares canónicos {#formatid-and-canonical-helpers}

`FormatId` es un `Text` refinado que acepta de 1 a 32 bytes ASCII: el primer byte debe ser una letra minúscula `a`–`z`, y los bytes restantes pueden ser `a`–`z`, `0`–`9`, `_` o `-`. Implementa `PartialEq`, `Eq`, `Clone`, `Hash` y `Debug` directamente sobre su portador `Text` subyacente.

`core.configuration.error` (reexportado en la raíz) define 13 factorías canónicas de `FormatId`: `format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue` y `format_id_dhall`. Solo TOML y JSON incluyen adaptadores integrados; los identificadores restantes quedan reservados para adaptadores personalizados registrados con `FormatRegistry`.

### Variantes de `ConfigErrorKind` {#configerrorkind-variants}

| Grupo | `ConfigErrorCategory` | Variantes |
| --- | --- | --- |
| Sintáctico | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Estructural | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Semántico / esquema | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Límites de recursos | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Conversión | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| E/S | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## Ejemplos prácticos TOML ↔ JSON {#worked-toml-json-examples}

### Composición directa de adaptadores (subconjunto sin pérdida) {#direct-adapter-composition-lossless-subset}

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

### Conversión comprobada por capacidades con advertencias {#capability-checked-conversion-with-warnings}

Cuando un documento TOML contiene una fecha y hora nativa (de la que JSON carece), `LossPolicy.AcceptWithWarnings` la convierte en una cadena RFC 3339 e informa la ruta exacta del documento:

```verum
mount core.configuration.{
    ConfigError, ConvertedDocument, LossPolicy, convert_text,
};
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn export_manifest_json(toml_doc: &Text) -> Result<ConvertedDocument, ConfigError> {
    let src = toml_format();
    let dst = json_format();
    let converted = convert_text(toml_doc, &src, &dst, LossPolicy.AcceptWithWarnings)?;
    for w in converted.warnings.iter() {
        print(f"coerced {w.path}: {w.feature} -> {w.coerced_to}");
    }
    Result.Ok(converted)
}
```

### Superposición de configuración y variables de entorno {#layering-configuration-and-environment-variables}

Utilice `merge_values` / `merge_tables` para superponer valores predeterminados, ajustes de archivo y anulaciones de entorno sin mutar las entradas (`core.configuration` no incluye un enlazador de esquemas tipado ni un interpolador de plantillas integrados):

```verum
mount core.base.env.vars;
mount core.configuration.{ConfigValue, merge_tables, string_v};

fn overlay_env_prefix(base: &Map<Text, ConfigValue>, prefix: &Text) -> Map<Text, ConfigValue> {
    let mut env_layer: Map<Text, ConfigValue> = Map.new();
    for (key, value) in vars() {
        if key.starts_with(prefix) {
            let trimmed = key.substring(prefix.len(), key.len()).to_lowercase();
            env_layer.insert(trimmed, string_v(value));
        }
    }
    merge_tables(base, &env_layer)
}
```

## Estado {#status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err` y `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) y [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — predicados, accesores, `Clone`/`Debug`/`Eq` recursivos de `ConfigValue` y `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) y [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — opciones de protocolo y capacidades cubiertas bajo el intérprete; la limpieza de `Shared<dyn ConfigFormat>` se sigue por separado. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — validación, coerción de `LossPolicy` y diagnósticos de rutas anidadas. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — analizador, escritor con formato, rutas de tablas y casos de prueba de manifiestos TOML 1.0. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — recorrido completo del adaptador JSON y traducción de errores. |

## Véase también {#see-also}

- [`core.encoding`](/es/docs/stdlib/encoding) — códecs JSON y Base64 subyacentes.
- [`core.time`](/es/docs/stdlib/time) — portadores `Rfc3339Time` y `Duration` integrados en `ConfigValue`.
- [`core.cog`](/es/docs/stdlib/cog) — manifiestos de paquete analizados con `core.configuration.toml`.
- [`core.base`](/es/docs/stdlib/base) — `core.base.env.vars()` para superposiciones del entorno del proceso.
