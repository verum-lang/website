---
title: encoding
description: "Codificación y serialización de datos (JSON, CBOR, MessagePack, Base64/subconjunto cubierto, hex, PEM, JCS, JSON Pointer, varint, DER)"
status: regression-only
locale: "es"
canonicalId: "stdlib/encoding"
canonicalSha256: "469ac231d84ef5d5"
slug: "/es/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Capa 4.7 — Codificación y serialización de datos**

Codificadores y decodificadores en Verum puro para todos los formatos de cable a los
que suele recurrir el código en producción. El módulo abarca codificaciones textuales
(JSON, Base64/32/58, hex, PEM), formatos binarios de cable (CBOR, MessagePack, DER,
varint) y los subformatos «canónicos» o «de puntero» críticos para la interoperabilidad
que se superponen sobre ellos.

## Submódulos {#submodules}

| Submódulo | Propósito | Referencia |
|-----------|-----------|------------|
| `encoding.json` | Análisis de JSON en `JsonValue` y serialización | RFC 8259 |
| `encoding.value` | Conversión entre JSON y el tipo compartido `Value` | `core.encoding.value` |
| `encoding.jcs` | JSON Canonicalization Scheme (determinista para firmas) | RFC 8785 |
| `encoding.json_pointer` | Sintaxis de rutas para consultar subvalores JSON | RFC 6901 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Codificador/decodificador binario MessagePack | spec.md |
| `encoding.base64` | Base64 (+ variante segura para URL) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (insensible a mayúsculas, validación de bits finales) | RFC 4648 §6 |
| `encoding.base58` | Base58 estilo Bitcoin + Base58Check | Satoshi |
| `encoding.hex` | Codificador + decodificador hexadecimal en minúsculas | RFC 4648 §8 |
| `encoding.pem` | Envoltorio textual PEM para bloques DER | RFC 7468 |
| `encoding.varint` | Varints de 1–9 bytes estilo SQLite | sqlite.org |
| `encoding.der` | Reglas de codificación distinguidas ASN.1 (DER) | X.690 |

Otras dos codificaciones varint hermanas residen en la biblioteca estándar junto a los
formatos de cable que las necesitan y no se duplican aquí: **LEB128** reside en
`core.protobuf.wire` (estilo Protocol Buffers, *little-endian*) y **QUIC varint**
reside en `core.net.http3.frame` (con prefijo de longitud de 1/2/4/8 bytes, RFC 9000 §16).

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

`JsonValue` implementa `PartialEq`. Los arreglos se comparan elemento por elemento en orden.
Los objetos comparan sus claves y valores correspondientes, con independencia del orden
de inserción. Las cadenas se comparan por su contenido Unicode. La operación `test` de
JSON Patch utiliza la misma comparación. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` y `JsonFloat` resultan iguales cuando representan el mismo número.
Por ejemplo, el entero `9007199254740993` difiere del valor `binary64`
`9007199254740992.0`. Un `JsonFloat(Float.nan())` construido directamente resulta
distinto de sí mismo, incluso dentro de un arreglo o un objeto. El código genérico
que compara valores JSON puede requerir `PartialEq`.

`parse` lee un documento completo y rechaza contenido posterior, comentarios,
comas finales y cadenas con comillas simples. Las claves de objeto repetidas conservan el
último valor. `decode` es un alias de `parse`; `encode` es un alias de `stringify`.

`parse_strict` añade un límite de bytes proporcionado por el llamador y rechaza las claves
decodificadas repetidas con `DuplicateKey`, incluidas grafías como `"name"` y
`"\u006eame"` en el mismo objeto. Aplica esa regla a los objetos anidados;
la misma clave en objetos separados está permitida. El límite cuenta la totalidad del
origen UTF-8, incluidos espacios en blanco y secuencias de escape, antes de construir cadenas
o contenedores JSON. Un documento demasiado grande devuelve `DocumentTooLarge`;
un límite negativo devuelve `InvalidLimit`. Un límite de cero no admite ningún
documento no vacío.

Ambos analizadores de documento completo conservan los límites de anidamiento, cadenas y
colecciones del analizador. `parse_value` lee un valor y permite contenido posterior, pero
no devuelve ni la entrada restante ni un desplazamiento. No es un analizador incremental
basado en eventos.

El análisis construye un árbol de valores en propiedad. Las cadenas usan almacenamiento `Text`;
los arreglos y objetos usan almacenamiento `List` y `Map`. El analizador no garantiza cero
asignaciones. Su resultado es siempre `JsonValue`: una anotación de registro o
`@derive(Deserialize)` no cambia el tipo de retorno del analizador. Consulte el
[manual de JSON](/es/docs/cookbook/json) para la validación explícita de campos.

`decode_bytes` construye texto con `Text.from_utf8_lossy` antes de invocar `parse`.
Cuando deba rechazarse UTF-8 inválido, valide los bytes con `Text.from_utf8` y gestione
ese error antes de llamar a `parse_strict`.

`stringify` genera una salida compacta en un `Text`; `stringify_pretty` utiliza
sangría fija de dos espacios. Ninguno acepta un sumidero de escritura ni opciones de
formato. Los miembros de un objeto siguen el orden de iteración del mapa, sin ordenación
canónica de claves. Compruebe que los valores de punto flotante sean finitos antes de
serializarlos; el serializador devuelve `Text`, sin un resultado de error de validación.

`JsonError` expone `kind`, `message`, `line`, `column` y `byte_offset`.
Las líneas y columnas del analizador comienzan en uno. Una columna cuenta los bytes UTF-8
desde el inicio de su línea. El desplazamiento en bytes comienza en cero y cuenta desde el
inicio de toda la entrada. Un diagnóstico de clave duplicada apunta a la comilla de apertura
de la clave repetida. Un error al final de la entrada puede tener un desplazamiento igual a
la longitud de la entrada.

Los llamadores pueden construir y actualizar estos registros de diagnóstico. La validación
de campos en la aplicación puede usar diagnósticos independientes para sus propias reglas.
Las firmas públicas y el comportamiento del analizador están definidos en
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` convierte objetos JSON en entradas `VMap` en el orden de iteración del
mapa de origen. Los objetos y arreglos anidados conservan su contenido.
`to_json(&value)` devuelve un `Result` e informa un error de conversión para bytes,
UUID, valores decimal128, marcas de tiempo y valores de extensión.

Si un `VMap` repite un nombre de objeto, `to_json` devuelve `CeDuplicateMapKey(name)`.
La función `encode_value` de JSONB transporta este error en `JbeBadValue`.
`to_json_lossy` conserva el último valor para cada nombre repetido.
`to_json_lossy(&value)` representa las marcas de tiempo como milisegundos enteros.
Escribe los datos binarios en hexadecimal minúscula con el prefijo `bytes:`,
`uuid:`, `decimal:` o `ext(tag):`. Por ejemplo, los bytes
`[0_u8, 15_u8, 160_u8, 255_u8]` producen la cadena JSON `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // alfabeto seguro para URL §5
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

El codificador predeterminado emite relleno `=`. La variante segura para URL usa `-_`
en lugar de `+/` y omite el relleno (apta para web).

### Canonicidad {#canonicality}

Ambos decodificadores aplican la regla de bits finales de RFC 4648 §3.5:
los bits bajos no utilizados del carácter final deben ser cero. Ambos rechazan
también formas de relleno no canónicas: que múltiples entradas distintas
decodifiquen a los mismos bytes supone una superficie de maleabilidad para las
comprobaciones de igualdad en JWT / tokens de capacidad, por lo que los decodificadores
tratan el relleno no canónico como `Base64Error.InvalidPadding`:

| `n % 4` | `decode` estándar | `decode_url` seguro para URL |
|---------|-------------------|------------------------------|
| 0 | aceptado (bloque completo) | aceptado |
| 1 | `InvalidLength` | `InvalidLength` (cola suelta) |
| 2 | requiere `==` (`AABB==`); rechaza `AA` | acepta `AA` (sin relleno) **o** `AA==`; rechaza `AA=` (forma intermedia) |
| 3 | requiere `=` (`AAA=`); rechaza `AAA` | acepta `AAA` (sin relleno) **o** `AAA=`; rechaza `AAA==` |

Las entradas seguras para URL que mezclan formas (p. ej., `AA`, `AA=`, `AA==`, todas
decodificando al mismo byte) ahora se rechazan con `InvalidPadding` siempre que haya
cualquier relleno incorrecto; antes de la corrección, el decodificador seguro para URL
aceptaba las tres.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // minúsculas
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Decodificador insensible a mayúsculas y minúsculas, codificador en minúsculas (conforme a RFC 4648 §8).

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

Forma *big-endian* de 1–9 bytes utilizada en todo el formato de archivo de SQLite (véase
[sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html)
en «Varint»). Los bytes 1–8 transportan 7 bits de datos + el bit de continuación en el
MSB; el byte 9 (si está presente) contiene los 8 bits restantes sin bit de continuación.
Se cubre todo el rango `i64` con signo: los valores negativos usan la forma de 9 bytes porque
su bit superior siempre está activo, a diferencia de LEB128 que aplica primero *zig-zag*.

Errores (`VarintErrorKind`):

| Variante | Cuándo |
|----------|--------|
| `Truncated` | El búfer de entrada termina a mitad del varint o antes del byte 9 |
| `Overflow` | Reservado para futuras extensiones; ninguna entrada `i64` lo activa |

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` requiere nombres de miembro JSON únicos. Una clave repetida se
rechaza incluso cuando una grafía utiliza un escape Unicode. Los objetos canónicos
ordenan los nombres de sus miembros por unidades de código UTF-16, incluidos los objetos anidados.


```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

La serialización JSON determinista que exigen los flujos de firma:
salida idéntica byte a byte con independencia del orden de inserción de las claves del mapa,
de modo que el firmante y el verificador produzcan la misma entrada.

| Regla | §   | Efecto |
| ----- | --- | ------ |
| Claves ordenadas por unidad de código UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Sin espacios en blanco | 3.2.4 | forma compacta |
| Flotantes con valor entero colapsan | 3.2.2.1 | `1.0` → `1` |
| Escapes de cadena mínimos | 3.2.1 | solo `"`, `\`, U+0000..U+001F |

Utilizado por JWS sobre JSON, W3C Verifiable Credentials, DID, eventos de sala Matrix
y manifiestos de compilación firmados.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Los caracteres del plano astral (U+10000+) se decodifican en pares subrogados UTF-16
antes de la comparación, de modo que el orden de clasificación coincida con la forma
`JSON.stringify(sorted)` usada por otras implementaciones de JCS.
Los valores `NaN` / ±Inf devuelven `UnsupportedValue`: JSON no puede representarlos.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Sintaxis de rutas para referenciar un subvalor específico dentro de un documento JSON.
Es la pieza fundamental detrás de JSON Patch (RFC 6902), `$ref` de OpenAPI, el recorrido
de JSON Schema y las transformaciones operacionales de CRDT.

| Token | Ejemplo | Significado |
| ----- | ------- | ----------- |
| `""` | raíz | documento completo |
| `"/foo"` | `document["foo"]` | propiedad por nombre |
| `"/foo/0"` | `document["foo"][0]` | índice de arreglo |
| `"/a~1b"` | `document["a/b"]` | `/` escapado |
| `"/m~0n"` | `document["m~n"]` | `~` escapado |

API constructora (*builder*) para construcción programática:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` devuelve `Maybe.Some(Int)` para cualquiera de los tipos principales de
enteros CBOR cuando el valor decodificado cabe en `Int`. Otros tipos de valores y los
enteros fuera de rango devuelven `Maybe.None`. Una carga útil de entero negativo igual a
cero representa −1.


```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Formato binario compacto autodescriptivo utilizado por COSE (RFC 9052),
CWT (RFC 8392), atestación WebAuthn, cargas útiles IoT / CoAP y la cabecera de caché
en disco de la propia biblioteca estándar de Verum.

Cobertura de tipos: enteros sin signo y negativos, cadenas de bytes, cadenas de texto,
arreglos, mapas, valores etiquetados, bool/null/undefined y flotantes de media, simple y
doble precisión. El decodificador acepta formas de longitud definida e indefinida; el
codificador emite únicamente formas de longitud definida (según la recomendación de §4.1).
Las cargas `f16`/`f32` se amplían a `f64` mediante conversión manual exacta bit a bit, sin
dependencia de intrínsecos de conversión flotante.

Una cadena de texto mal formada devuelve `CborError.InvalidUtf8`. Cada fragmento de una
cadena de texto de longitud indefinida debe contener escalares Unicode completos. Dividir
los bytes de un mismo escalar entre fragmentos también devuelve este error.

`encode_canonical` ordena las claves del mapa en orden lexicográfico de bytes codificados
para una firma determinista (la forma exigida por COSE).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Alternativa binaria a JSON utilizada por Redis RESP3, el adaptador MySQL de Pinterest,
PyPy y bibliotecas msgpack de Erlang / Ruby / Python. Cobertura completa de tipos:
nil / bool / int (rango `u64` / `i64` con codificación en el contenedor más pequeño) /
float32 / float64 / str / bin / array / map / ext. El codificador selecciona automáticamente
la forma de cable más compacta para cada valor; el decodificador maneja todas las variantes
fijas y de longitud de 8/16/32 bits.

Anidamiento protegido en `MAX_MSGPACK_NESTING = 128`; las entradas patológicas devuelven
`NestingTooDeep` en lugar de desbordar la pila. Los bytes finales tras un valor completo
devuelven `TrailingBytes`, sin análisis parcial silencioso.

Decodificar una carga útil de cadena mal formada devuelve `MsgPackError.InvalidUtf8`.
Las cargas binarias conservan bytes arbitrarios, incluido `0xFF`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // alfabeto estándar §6
    encode_hex, decode_hex, decode_hex_no_pad,        // alfabeto ExtendedHex §7
};
```

Alfabeto estándar `A-Z` + `2-7`, insensible a mayúsculas y minúsculas al decodificar, con
relleno `=` hasta un múltiplo de 8 caracteres. Alfabeto `ExtendedHex` `0-9` + `A-V`
(utilizado por nombres de propietario con *hash* NSEC3; conserva el orden de clasificación
respecto a los bytes subyacentes).

### Canonicidad {#canonicality-1}

Validación de bits finales: los bits bajos no utilizados del último quinteto DEBEN ser
cero (distinto de cero → `TrailingBits`). Además, los decodificadores rechazan los
recuentos de relleno no canónicos. RFC 4648 §6 fija `pad ∈ {0, 1, 3, 4, 6}` (codificando
5 / 4 / 3 / 2 / 1 bytes); otros recuentos permitirían a un atacante falsificar múltiples
codificaciones distintas del mismo secreto TOTP o dirección *onion* alternando los
caracteres reales no utilizados. Los decodificadores los notifican como
`Base32Error.InvalidLength(pad)`:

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

`decode_no_pad` / `decode_hex_no_pad` aceptan entradas estilo código QR que omiten el
relleno, utilizadas para compartir secretos TOTP (Google Authenticator). El relleno
sintetizado siempre cae en el conjunto canónico, por lo que se aplica la misma
comprobación.

## `base58` — estilo Bitcoin {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Alfabeto `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`
(omite `0`, `O`, `I`, `l` para evitar confusión humana al copiar y pegar). Los bytes de
prefijo cero se asignan a `1` iniciales (la regla clásica de Bitcoin). `encode_check` /
`decode_check` añaden un sufijo doble-SHA256 de 4 bytes: la alteración de un solo carácter
tiene una probabilidad de 2^-32 de pasar.

Utilizado por direcciones heredadas de Bitcoin (P2PKH / P2SH), claves públicas de Solana,
Stellar StrKey, CID v0 de IPFS y subdirecciones de Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` codifica y decodifica bloques etiquetados. Cada `PemBlock` expone su
etiqueta y sus bytes decodificados. `encode_block` y `encode_bundle` ajustan las líneas
Base64 a 64 caracteres.

`decode_all` valida el paquete y devuelve todos los bloques en orden de entrada.
`decode_one` también valida el paquete y devuelve su primer bloque.
Para lecturas incrementales, cree un `PemReader` con `PemReader.new(&text)`.
Cada llamada a `next_block()` devuelve un bloque, el fin de la entrada o un `PemError`.
El lector omite el texto de preámbulo y comprueba etiquetas coincidentes, datos Base64
y límites de tamaño a medida que lee cada bloque.

## `der` {#der}

`DerReader.peek_tag()` devuelve la siguiente etiqueta ASN.1 y preserva el cursor.
`read_tag_length()` devuelve la etiqueta y la longitud de la carga útil, y avanza hasta
el primer byte de la carga útil. Un literal `Tag` tiene tres campos públicos: su `class_`
contiene un `TagClass`, `constructed` es el bit de construido y `number` es el número de
etiqueta `UInt32` decodificado.

`DerReader.new(input)` copia el segmento (*slice*) de entrada en una lista de bytes en propiedad.
Use `position()` para observar el desplazamiento actual en bytes del lector.
Un analizador en otro módulo puede construir un registro `DerError` con `kind`,
`position` y `message`, y leer estos campos cuando un decodificador devuelve un error.

`read_utc_time()` y `read_generalized_time()` comprueban la fecha gregoriana, la hora del
día y el marcador UTC final. Un `DerTime` analizado expone `unix_seconds()`. Los años
`UTCTime` del 50 al 99 corresponden a 1950–1999, y los años del 00 al 49 corresponden a
2000–2049. Las fechas anteriores a 1970 producen marcas de tiempo Unix negativas. Los
llamadores X.509 pueden usar `CertValidity.unix_bounds()` para leer ambos extremos inclusivos.

`DerReader.skip_element()` consume una etiqueta, longitud y carga útil completas.
Un elemento truncado devuelve un `DerError`. Un `BitString` decodificado dispone de un
método `into_parts()` que devuelve sus bytes y el número de bits no utilizados en el
último byte.

## Ejemplo: ida y vuelta con JSON {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Ejemplo: codificación de token portador {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
