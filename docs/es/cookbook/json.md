---
title: Analizar y validar JSON
description: Analiza texto en tiempo de ejecución en JsonValue, valida campos de aplicación y construye salida JSON.
locale: "es"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/es/docs/cookbook/json"
---

# Analizar y validar JSON {#parse-and-validate-json}

`core.encoding.json` analiza texto en tiempo de ejecución en `JsonValue`, un árbol explícito
de nulos, booleanos, números, cadenas, arreglos y objetos. Decodifica ese árbol
en tus registros de aplicación comprobando los campos que necesitas.

`parse` y `parse_strict` no son deserializadores genéricos. Ninguno acepta un
parámetro de tipo ni devuelve tu registro por efecto de una anotación de tipo. Los
protocolos `Serialize` y `Deserialize` describen una interfaz de serialización
separada; derivarlos no convierte `json.parse(&text)` en una conversión a
registro.

## Inicio rápido {#quick-start}

Analiza JSON de forma estricta con un límite de tamaño en bytes, confirma la
serialización de ida y vuelta con `stringify` y verifica que las claves de
objeto duplicadas sean rechazadas:

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Duplicate keys are rejected by parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## Analizar un documento {#parse-a-document}

Usa `parse_strict` cuando el contrato de entrada requiera un límite de tamaño de documento
y el rechazo de claves de objeto repetidas:

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

El límite cuenta el código fuente UTF-8 completo en bytes, incluidos espacios en blanco
y secuencias de escape. El analizador rechaza un documento demasiado grande antes de
construir cadenas y contenedores JSON. Esto no acota las asignaciones
realizadas por la capa de entrada antes de suministrar el `Text`.

La detección de duplicados compara las claves decodificadas dentro de cada objeto. Por ejemplo,
`{"name": 1, "\u006eame": 2}` se rechaza; la misma clave en dos objetos hermanos
está permitida. También se comprueban los objetos anidados. Ambos puntos de entrada de documento
completo rechazan contenido posterior, comentarios y comas finales.

El punto de entrada de compatibilidad `parse(source: &Text)` no tiene un límite de bytes
del documento proporcionado por el llamador y conserva el último valor para una clave repetida. `decode`
usa ese mismo comportamiento. Todos estos puntos de entrada mantienen los límites de
anidamiento, cadena y colección de la implementación.

Para entrada de red acotada que llega como `&[Byte]`, usa
`decode_bytes_strict(bytes, max_bytes)`: rechaza UTF-8 inválido en su
posición de byte original, aplica `max_bytes` y rechaza claves de objeto
decodificadas duplicadas. También puedes validar UTF-8 por adelantado con
`Text.from_utf8(bytes)` antes de llamar a `parse_strict`. En cambio,
`decode_bytes` usa una conversión UTF-8 con pérdida y el analizador de
compatibilidad.

## Decodificar un registro tipado explícitamente {#decode-a-typed-record-explicitly}

El siguiente decodificador requiere que `host` sea una cadena y `port` sea un
entero de 1 a 65535. Mantiene los errores de sintaxis separados de los errores de
esquema. Los campos adicionales del objeto se ignoran en este ejemplo; añade una
comprobación de claves permitidas si tu contrato de entrada los prohíbe.

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

Por ejemplo, `{"host":"localhost","port":8080}` tiene la forma esperada.
`{"host":"localhost","port":"8080"}` falla la comprobación de entero, y un `port`
ausente produce un error de esquema diferente. La comprobación de rango pertenece a
`parse_config`; el analizador JSON no conoce las reglas de puerto de la aplicación.

Elige valores por defecto, claves renombradas, registros anidados y el comportamiento ante campos desconocidos en
tu decodificador. Un análisis JSON exitoso por sí solo no establece ninguna de esas políticas.

## Leer valores dinámicos {#read-dynamic-values}

Mantén el valor como `JsonValue` cuando su forma se determine en tiempo de ejecución.
Los accesores devuelven `Maybe` (y `is_null()` devuelve `Bool`), lo que permite manejar
explícitamente valores ausentes o de clase incorrecta:

| Accesor | Resultado |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`; solo la variante entera |
| `as_float()` | `Maybe<Float>`; también convierte la variante entera |
| `as_string()` | `Maybe<Text>`; clona la carga útil de la cadena |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

También se exportan los accesores mutables `as_array_mut()` y `as_object_mut()`, junto
con el alias `JsonMap` para `Map<Text, JsonValue>`.

`core.base.data.parse_json(input: Text)` es un analizador separado que devuelve
`Result<Data, DataError>`. `Data` y `JsonValue` tienen variantes y accesores
diferentes. El analizador JSON no proporciona una conversión de registro `Data.try_into<User>()`;
usa el enfoque de decodificación explícita anterior o un deserializador
implementado por separado.

## Construir salida JSON {#build-json-output}

Construye un `JsonValue` y pásalo a `stringify`, `encode` (alias de
`stringify`) o `stringify_pretty`. Continuando con `ServerConfig` de arriba:

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

Los constructores `json_null`, `json_bool`, `json_int`, `json_float`, `json_string`,
`json_array` y `json_object` envuelven las variantes de valor correspondientes.
`json_number` es otro nombre para el constructor de punto flotante.

Ambos serializadores devuelven un `Text` completo. La impresión con formato (`pretty printing`) usa
sangría fija de dos espacios; no hay parámetro de receptor de escritura (`writer-sink`) ni de
opciones de formato. Escribe el texto devuelto mediante la API de E/S que elijas.

## Manejar errores del analizador {#handle-parser-errors}

`JsonError` es un registro. Lee sus campos `line`, `column`, `byte_offset` y
`message` para un diagnóstico, o haz `match` sobre `kind` para una política particular.
Las posiciones de línea y columna comienzan en uno (y las columnas cuentan bytes de código fuente),
y `byte_offset` comienza en cero desde el inicio de la entrada.

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

El analizador estricto añade estas clases de error a los errores compartidos de sintaxis y límite:

| Clase | Significado |
|---|---|
| `DuplicateKey` | Una clave de objeto decodificada se repite dentro del mismo objeto |
| `DocumentTooLarge` | La longitud en bytes del código fuente excede `max_bytes` |
| `InvalidLimit` | `max_bytes` es negativo |

Un documento vacío sigue fallando el análisis. Un límite de cero bytes no permite ningún
documento JSON no vacío. Los errores de esquema, como un campo de aplicación ausente, los maneja
el decodificador, como hace `ConfigError.Schema` arriba; no son variantes de
`JsonErrorKind`.

## Procesar JSON Lines {#process-json-lines}

El análisis construye un árbol de valores completo. No hay analizador de eventos JSON ni
serializador en flujo en este módulo. Para JSON Lines, encuadra y acota cada
línea completa en tu capa de entrada, y luego analiza una línea a la vez:

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

Maneja las líneas en blanco según tu formato de archivo. Cada línea aceptada produce un
`JsonValue`; aplica después tu decodificador de registros. Analizar una línea a la vez
acota el documento pasado al analizador, pero un lector de entrada también necesita su
propio límite de longitud de línea.

`parse_value` acepta un valor inicial seguido de más entrada. Su resultado no tiene
conteo de bytes consumidos ni cursor, por lo que no proporciona encuadre incremental de
flujos.

## Detalles de representación {#representation-details}

- **Memoria:** las cadenas analizadas poseen almacenamiento `Text`; los arreglos y objetos poseen
  almacenamiento `List` y `Map`. No asumas un análisis sin asignaciones.
- **Números:** `JsonInt` almacena `Int`; las formas decimales o exponenciales usan `JsonFloat`.
  Un token entero fuera del rango de `Int` recurre a punto flotante,
  lo que puede perder precisión. Valida explícitamente los requisitos numéricos exactos.
- **Salida de punto flotante:** JSON no tiene valores `NaN` ni infinito. Valida
  la finitud antes de serializar; `stringify` devuelve `Text` sin resultado de
  error para esos valores.
- **Orden de objetos:** la serialización sigue el orden de iteración del mapa y no
  ordena las claves. No uses la salida ordinaria de `stringify` como JSON canónico para
  firmas.

Estas API en tiempo de ejecución están definidas en
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).
Los [literales etiquetados](/es/docs/language/tagged-literals) usan una ruta de compilador
separada; su validación no se ejecuta cuando se analiza un `Text` en tiempo de ejecución.

## Véase también {#see-also}

- [Referencia de codificación](/es/docs/stdlib/encoding) — valores JSON, puntos de entrada y
  otros formatos de datos.
- [Biblioteca base](/es/docs/stdlib/base) — las interfaces separadas `Data`, `Serialize` y
  `Deserialize`.
- [Auxiliares de texto](/es/docs/stdlib/text) — texto y conversión UTF-8.
