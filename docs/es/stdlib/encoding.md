---
title: encoding
description: "Codificación y serialización de datos (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hexadecimal, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: regression-only
locale: "es"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/es/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Capa 4.7 — Codificación y serialización de datos**

Codificadores y decodificadores en Verum puro para cada formato de
transmisión al que suele recurrir el código de producción. El módulo
cubre codificaciones textuales (JSON, Base64/32/58, hexadecimal, PEM),
formatos binarios de transmisión (CBOR, MessagePack, DER, varint) y los
subformatos «canónicos» / de «puntero» críticos para la interoperabilidad
superpuestos sobre ellos.

## Submódulos {#submodules}

| Submódulo | Propósito | Referencia |
|-----------|-----------|------------|
| `encoding.json` | Análisis de JSON en `JsonValue` y serialización | RFC 8259 |
| `encoding.jsonb` | Envoltorio JSON binario con prefijo de versión | `core.encoding.jsonb` |
| `encoding.value` | Conversión entre JSON y el tipo compartido `Value` | `core.encoding.value` |
| `encoding.jcs` | JSON Canonicalization Scheme (determinista para firma) | RFC 8785 |
| `encoding.json_pointer` | Sintaxis de ruta para búsqueda de subvalores JSON | RFC 6901 |
| `encoding.json_patch` | Transformaciones de documentos JSON Patch | RFC 6902 |
| `encoding.bson` | Códec de documentos JSON binarios | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Codificador/decodificador binario MessagePack | spec.md |
| `encoding.base64` | Base64 (+ variante segura para URL) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (insensible a mayúsculas, validación de bits finales) | RFC 4648 §6 |
| `encoding.base58` | Base58 estilo Bitcoin + Base58Check | Satoshi |
| `encoding.hex` | Codificador hexadecimal en minúsculas + decodificador | RFC 4648 §8 |
| `encoding.pem` | Envoltorio textual PEM para blobs DER | RFC 7468 |
| `encoding.varint` | Varints de 1–9 bytes estilo SQLite y de 1/2/4/8 bytes estilo QUIC | sqlite.org / RFC 9000 §16 |
| `encoding.der` | Reglas de codificación distinguida ASN.1 | X.690 |

**LEB128** (estilo Protocol Buffers, little-endian) reside junto a su
formato de transmisión en `core.protobuf.wire` en lugar de duplicarse aquí.

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue` implementa `PartialEq`. Los arreglos comparan elemento por
elemento en orden. Los objetos comparan sus claves y valores
correspondientes, independientemente del orden de inserción. Las cadenas
comparan por su contenido Unicode. La operación `test` de JSON Patch
utiliza la misma comparación. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` y `JsonFloat` se comparan como iguales cuando representan el
mismo número. Por ejemplo, el entero `9007199254740993` difiere del
valor binary64 `9007199254740992.0`. Un `JsonFloat(Float.nan())`
construido directamente se compara como distinto a sí mismo, incluso
dentro de un arreglo o un objeto. El código genérico que compara valores
JSON puede requerir `PartialEq`.

`parse` lee un documento completo y rechaza contenido posterior,
comentarios, comas finales y cadenas entre comillas simples. Las claves
de objeto repetidas conservan el último valor. `decode` es un alias de
`parse`; `encode` es un alias de `stringify`.

`parse_strict` añade un límite de bytes proporcionado por el llamador y
rechaza claves decodificadas repetidas con `DuplicateKey`, incluidas
grafías como `"name"` y `"\u006eame"` en el mismo objeto. Aplica esa
regla a los objetos anidados; se permite la misma clave en objetos
separados. El límite cuenta todo el origen UTF-8, incluidos espacios en
blanco y secuencias de escape, antes de construir cadenas o contenedores
JSON. Un documento demasiado grande devuelve `DocumentTooLarge`; un
límite negativo devuelve `InvalidLimit`. Un límite cero no admite ningún
documento no vacío.

Ambos analizadores de documento completo conservan los límites de
anidamiento, cadena y colección del analizador. `parse_value` lee un
valor y permite contenido posterior, pero no devuelve ni la entrada
restante ni un desplazamiento. No es un analizador incremental basado en
eventos.

El análisis construye un árbol de valores propio. Las cadenas utilizan
almacenamiento `Text`; los arreglos y objetos utilizan almacenamiento
`List` y `Map`. El analizador no ofrece garantía de cero asignaciones.
Su resultado es siempre `JsonValue`: una anotación de registro o
`@derive(Deserialize)` no cambia el tipo de retorno del analizador.
Consulta el [recetario de JSON](/es/docs/cookbook/json) para la validación
explícita de campos.

`decode_bytes` construye texto con `Text.from_utf8_lossy` antes de
llamar a `parse`. Cuando deba rechazarse UTF-8 inválido, valida los bytes
con `Text.from_utf8` y gestiona ese error antes de llamar a
`parse_strict`.

`stringify` genera una salida compacta en un `Text`; `stringify_pretty`
utiliza una sangría fija de dos espacios. Ninguno acepta un receptor de
escritura ni opciones de formateo. Los miembros del objeto siguen el
orden de iteración del mapa, sin ordenamiento canónico de claves.
Comprueba la finitud de los valores en coma flotante antes de serializar;
el serializador devuelve `Text`, sin un resultado de error de validación.

`JsonError` expone `kind`, `message`, `line`, `column` y `byte_offset`.
Las líneas y columnas del analizador empiezan en uno. Una columna cuenta
bytes UTF-8 desde el inicio de su línea. El desplazamiento de bytes
empieza en cero y cuenta desde el inicio de toda la entrada. Un
diagnóstico de clave duplicada apunta a la comilla de apertura de la
clave repetida. Un error al final de la entrada puede tener un
desplazamiento igual a la longitud de la entrada.

Los llamadores pueden construir y actualizar estos registros de
diagnóstico. La validación de campos de la aplicación puede usar
diagnósticos separados para sus propias reglas. Las firmas públicas y
el comportamiento del analizador están definidos en
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` convierte objetos JSON en entradas `VMap` en el orden
de iteración del mapa de origen. Los objetos y arreglos anidados
conservan su contenido. `to_json(&value)` devuelve un `Result` e informa
un error de conversión para bytes, UUID, valores decimal128, marcas de
tiempo y valores de extensión.

Si un `VMap` repite un nombre de objeto, `to_json` devuelve
`CeDuplicateMapKey(name)`. La función `encode_value` de JSONB transporta
este error en `JbeBadValue`. `to_json_lossy` conserva el último valor
para cada nombre repetido. `to_json_lossy(&value)` representa las marcas
de tiempo como milisegundos enteros. Escribe los datos binarios en
hexadecimal en minúsculas con el prefijo `bytes:`, `uuid:`, `decimal:` o
`ext(tag):`. Por ejemplo, los bytes `[0_u8, 15_u8, 160_u8, 255_u8]`
producen la cadena JSON `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 alfabeto seguro para URL
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

El codificador predeterminado emite relleno `=`. La variante segura para
URL usa `-_` en lugar de `+/` y omite el relleno (apta para la web).

### Canonicidad {#canonicality}

Ambos decodificadores aplican la regla de bits finales de RFC 4648 §3.5:
los bits bajos no utilizados del carácter final deben ser cero. Ambos
también rechazan formas de relleno no canónicas: que múltiples entradas
distintas se decodifiquen a los mismos bytes es una superficie de
maleabilidad para las comprobaciones de igualdad de JWT / tokens de
capacidad, por lo que los decodificadores tratan el relleno no canónico
como `Base64Error.InvalidPadding`:

| `n % 4` | `decode` estándar | `decode_url` seguro para URL |
|---------|-------------------|------------------------------|
| 0 | aceptado (bloque completo) | aceptado |
| 1 | `InvalidLength` | `InvalidLength` (cola suelta) |
| 2 | requiere `==` (`AABB==`); rechaza `AA` | acepta `AA` (sin relleno) **o** `AA==`; rechaza `AA=` (forma intermedia) |
| 3 | requiere `=` (`AAA=`); rechaza `AAA` | acepta `AAA` (sin relleno) **o** `AAA=`; rechaza `AAA==` |

La entrada segura para URL con formas de relleno malformadas (como `AA=`
o `AAA==`) se rechaza con `InvalidPadding`.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // minúsculas
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Decodificador insensible a mayúsculas, codificador en minúsculas (coincide
con RFC 4648 §8).

## `varint` — estilo SQLite {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Forma big-endian de 1–9 bytes utilizada en todo el formato de archivo de
SQLite (consulta
[sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html)
bajo «Varint»). Los bytes 1–8 transportan 7 bits de datos + bit de
continuación en el MSB; el byte 9 (si está presente) contiene los 8 bits
restantes sin continuación. Se cubre todo el rango i64 con signo; los
valores negativos usan la forma de 9 bytes porque su bit superior siempre
está activado, a diferencia de LEB128 que aplica zig-zag primero.

Errores (`VarintErrorKind`):

| Clase | Cuándo |
|-------|--------|
| `Truncated` | El búfer de entrada termina a mitad de un varint o antes del byte 9 |
| `Overflow` | Reservado para futuras extensiones; ninguna entrada i64 lo desencadena |

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` requiere nombres de miembros JSON únicos. Una clave
repetida se rechaza incluso cuando una grafía utiliza un escape Unicode.
Los objetos canónicos ordenan los nombres de sus miembros por unidades de
código UTF-16, incluidos los objetos anidados.

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

La serialización JSON determinista que requieren los flujos de firma:
salida idéntica byte a byte independientemente del orden de inserción de
las claves del mapa, para que firmante y verificador produzcan la misma
entrada.

| Regla | § | Efecto |
|-------|---|--------|
| Claves ordenadas por unidad de código UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Sin espacios en blanco | 3.2.4 | forma compacta |
| Los flotantes de valor entero se colapsan | 3.2.2.1 | `1.0` → `1` |
| Escapes de cadena mínimos | 3.2.1 | solo `"`, `\`, U+0000..U+001F |

Utilizado por JWS-on-JSON, W3C Verifiable Credentials, DIDs, eventos de
sala Matrix y manifiestos de compilación firmados.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Los caracteres del plano astral (U+10000+) se decodifican en pares
sustitutos UTF-16 antes de la comparación para que el orden de
clasificación coincida con la forma `JSON.stringify(sorted)` utilizada por
otras implementaciones de JCS. Los valores `NaN` / ±Inf devuelven
`UnsupportedValue`: JSON no puede representarlos.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Sintaxis de ruta para referenciar un subvalor específico dentro de un
documento JSON. La pieza fundamental detrás de JSON Patch (RFC 6902),
`$ref` de OpenAPI, el recorrido de JSON Schema y las transformaciones
operacionales CRDT.

| Token | Ejemplo | Significado |
|-------|---------|-------------|
| `""` | raíz | documento completo |
| `"/foo"` | `document["foo"]` | propiedad por nombre |
| `"/foo/0"` | `document["foo"][0]` | índice de arreglo |
| `"/a~1b"` | `document["a/b"]` | `/` escapado |
| `"/m~0n"` | `document["m~n"]` | `~` escapado |

API constructora para construcción programática:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` devuelve `Maybe.Some(Int)` para cualquiera de los
tipos principales enteros de CBOR cuando el valor decodificado cabe en
`Int`. Otros tipos de valor y enteros fuera de rango devuelven
`Maybe.None`. Una carga útil de entero negativo de cero representa −1.

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Formato binario compacto autodescriptivo utilizado por COSE (RFC 9052),
CWT (RFC 8392), atestación WebAuthn, cargas útiles IoT / CoAP y la
propia cabecera de caché en disco de la stdlib de Verum.

Cobertura de tipos: enteros sin signo/negativos, cadenas de bytes,
cadenas de texto, arreglos, mapas, valores etiquetados,
bool/null/undefined, flotantes de precisión media/simple/doble. El
decodificador acepta formas de longitud definida e indefinida; el
codificador emite solo longitud definida (según la recomendación de
§4.1). Las cargas útiles f16/f32 se amplían a f64 mediante conversión
manual exacta bit a bit, sin dependencia de intrínsecos de conversión de
flotantes.

Una cadena de texto malformada devuelve `CborError.InvalidUtf8`. Cada
fragmento de una cadena de texto de longitud indefinida debe contener
escalares Unicode completos. Dividir los bytes de un escalar entre
fragmentos también devuelve este error.

`encode_canonical` ordena las claves de mapa por orden lexicográfico de
bytes codificados para una firma determinista (la forma requerida por
COSE).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Alternativa binaria a JSON utilizada por Redis RESP3, el adaptador MySQL
de Pinterest, PyPy y bibliotecas msgpack de Erlang / Ruby / Python.
Cobertura completa de tipos: nil / bool / int (rango u64 / i64 con
codificación en el contenedor más pequeño) / float32 / float64 / str /
bin / array / map / ext. El codificador selecciona automáticamente la
forma de transmisión más compacta para cada valor; el decodificador
maneja cada variante fija y de longitud 8/16/32.

El anidamiento está protegido en `MAX_MSGPACK_NESTING = 128`; las
entradas patológicas devuelven `NestingTooDeep` en lugar de desbordar la
pila. Los bytes finales tras un valor completo devuelven
`TrailingBytes`, sin análisis parcial silencioso.

La decodificación de una carga útil de cadena malformada devuelve
`MsgPackError.InvalidUtf8`. Las cargas útiles binarias conservan bytes
arbitrarios, incluido 0xFF.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 alfabeto estándar
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 alfabeto ExtendedHex
};
```

Alfabeto estándar `A-Z` + `2-7`, insensible a mayúsculas al decodificar,
rellenado con `=` a un múltiplo de 8 caracteres. Alfabeto ExtendedHex
`0-9` + `A-V` (usado por nombres de propietario con hash NSEC3; conserva
el orden de clasificación con los bytes subyacentes).

### Canonicidad {#canonicality-1}

Validación de bits finales: los bits bajos no utilizados del último
quinteto DEBEN ser cero (distinto de cero → `TrailingBits`). Además, los
decodificadores rechazan conteos de relleno no canónicos. RFC 4648 §6
fija `pad ∈ {0, 1, 3, 4, 6}` (codificando 5 / 4 / 3 / 2 / 1 bytes);
otros conteos permitirían a un atacante falsificar múltiples
codificaciones distintas del mismo secreto TOTP / dirección onion
alternando los caracteres reales no utilizados. Los decodificadores
exponen estos casos como `Base32Error.InvalidLength(pad)`:

| relleno | Válido | Bytes codificados |
|---------|--------|-------------------|
| 0 | sí | 5 (bloque completo) |
| 1 | sí | 4 |
| 2 | **no** | no canónico |
| 3 | sí | 3 |
| 4 | sí | 2 |
| 5 | **no** | no canónico |
| 6 | sí | 1 |
| 7, 8 | **no** | no canónico |

`decode_no_pad` / `decode_hex_no_pad` aceptan entradas estilo código QR que
omiten el relleno, usadas para compartir secretos TOTP (Google
Authenticator). El relleno sintetizado siempre cae dentro del conjunto
canónico, por lo que se aplica la misma comprobación.

## `base58` — estilo Bitcoin {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Alfabeto `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`
(omite `0`, `O`, `I`, `l` para evitar confusión humana al copiar y
pegar). Los bytes de prefijo cero se asignan a `1` iniciales (la regla
clásica de Bitcoin). `encode_check` / `decode_check` añaden un sufijo de
4 bytes de doble SHA-256: un cambio de un carácter tiene probabilidad
2^-32 de pasar.

Utilizado por direcciones heredadas de Bitcoin (P2PKH / P2SH), claves
públicas de Solana, Stellar StrKey, CIDs v0 de IPFS y subdirecciones de
Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` codifica y decodifica bloques etiquetados. Cada
`PemBlock` expone su etiqueta y bytes decodificados. `encode_block` y
`encode_bundle` ajustan las líneas Base64 a 64 caracteres.

`decode_all` valida el paquete y devuelve cada bloque en orden de
entrada. `decode_one` también valida el paquete y devuelve su primer
bloque. Para lecturas incrementales, crea un `PemReader` con
`PemReader.new(&text)`. Cada llamada a `next_block()` devuelve un bloque,
el fin de la entrada o un `PemError`. El lector omite el texto de
preámbulo y comprueba etiquetas coincidentes, datos Base64 y límites de
tamaño a medida que lee cada bloque.

## `der` {#der}

`DerReader.peek_tag()` devuelve la siguiente etiqueta ASN.1 y preserva el
cursor. `read_tag_length()` devuelve la etiqueta y la longitud de la
carga útil y avanza hasta el primer byte de carga útil. Un literal `Tag`
tiene tres campos públicos: su `class_` contiene un `TagClass`,
`constructed` es el bit de construcción y `number` es el número de
etiqueta `UInt32` decodificado.

`DerReader.new(input)` copia el segmento de entrada en una lista de bytes
propia. Usa `position()` para observar el desplazamiento de bytes actual
del lector. Un analizador en otro módulo puede construir un registro
`DerError` con `kind`, `position` y `message`, y leer estos campos cuando
un decodificador devuelve un error.

`read_utc_time()` y `read_generalized_time()` comprueban la fecha
gregoriana, la hora del día y el marcador UTC final. Un `DerTime`
analizado expone `unix_seconds()`. Los años UTCTime de 50 a 99 se
refieren a 1950–1999, y los años de 00 a 49 se refieren a 2000–2049. Las
fechas anteriores a 1970 producen marcas de tiempo Unix negativas. Los
llamadores X.509 pueden usar `CertValidity.unix_bounds()` para leer
ambos extremos inclusivos.

`DerReader.skip_element()` consume una etiqueta, longitud y carga útil
completas. Un elemento truncado devuelve un `DerError`. Un `BitString`
decodificado tiene un método `into_parts()` que devuelve sus bytes y el
número de bits no utilizados en el último byte.

## Ejemplo — ida y vuelta en JSON {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Ejemplo — codificación de token portador {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
