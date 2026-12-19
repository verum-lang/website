---
sidebar_position: 3
title: text
description: "Text, Char, cadenas de formato, expresiones regulares, literales etiquetados, plegado de mayúsculas/minúsculas, TextBuilder y representaciones numéricas en texto."
status: partial
status_detail: "Las API de texto y caracteres tienen cobertura parcial en el intérprete y en código nativo. Los controles de módulos cubiertos incluyen texto central, caracteres, plegado de mayúsculas/minúsculas, el constructor (builder), formateo, expresiones regulares, literales etiquetados, bytes, copia en escritura (copy-on-write) y almacenamiento. El formateo numérico y los casos de regresión con proceso compartido conservan limitaciones. Las llamadas a slice fuera de rango truncan los límites silenciosamente en lugar de hacer cumplir el contrato de límites declarado; véase la sección Segmentación (slicing)."
status_defects:
  - area: "texto"
    summary: "Permanecen dos pines y ambos aparecen únicamente cuando varias pruebas comparten un mismo proceso: ordenar mediante una comparación que responde Less, y un fold que construye una cadena formateada. Ninguno se reproduce en un programa independiente."
  - area: "caracteres"
    summary: "Se conservan dos sondas para una comparación ASCII sin distinción de mayúsculas/minúsculas y para una clasificación de categoría general."
  - area: "numérico"
    summary: "`decimal` es el módulo más débil del árbol: la negación sobre un receptor entero no se despacha, y los fallos derivados se deben a ello. `bigint` está completo."
locale: "es"
canonicalId: "stdlib/text"
canonicalSha256: "1403ba6c408636d6"
slug: "/es/docs/stdlib/text"
---

# `core.text` — Texto UTF-8, Char, formateo y expresiones regulares {#core-text-utf-8-text-char-formatting-regex}

> **Leyenda de estado.** Véase [sistema de insignias de estado de la biblioteca estándar](/es/docs/stdlib/overview#stdlib-status-badge-system).
>
> El receptor `Text` es el tipo más utilizado de la biblioteca estándar después de `Int`,
> por lo que cualquier defecto en `Text` se propaga ampliamente. La suite de conformidad en
> `core-tests/text/` fija cada comportamiento de la API pública con `@test`, cada
> ley algebraica con `@property`/barridos exhaustivos, cada integración entre módulos de la
> biblioteca estándar con `@test` y cada defecto activo con una prueba de regresión marcada
> con `@ignore`. Cuando se cierra un defecto, quitar `@ignore` debe volver
> inmediatamente verde la prueba.

`Text` es el tipo de cadena de Verum: UTF-8, mutable en el lugar mediante `&mut`, con
almacenamiento de cadenas pequeñas para valores cortos. Sus campos en el código fuente son
`{ptr: &unsafe Byte, len: Int, cap: Int}`. El entorno de ejecución también rastrea la
propiedad del almacenamiento; la capacidad por sí sola no identifica al asignador ni permite
liberar el búfer. Estos campos no definen una ABI externa portable.

| Archivo | Contenido | Estado |
|---|---|---|
| [`text.vr`](#text) | `Text` + superficie de más de 100 métodos de API | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` + clasificación, conversión, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `Alignment`, `Sign`, `DebugStruct`/`Tuple`/`List`/`Map`, `Write`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — 7 operaciones sobre el motor puro en Verum (`regex_engine.vr`), independiente del nivel | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | Validadores en tiempo de ejecución `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (SQLite NOCASE) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — construcción incremental de cadenas | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `Modular` | **unverified** — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Vocabulario de estado — el mismo que utiliza `core-tests/`. Tenga en cuenta que las filas anteriores no incluyen ningún enlace a una carpeta de conformidad, por lo que, a diferencia de las demás páginas de la biblioteca estándar, nada aquí puede verificarse contra el registro propio de la suite:

| Estado | Significado |
|---|---|
| **complete** | Todo lo que exige **stable**, más el umbral de cobertura que el inventario de conformidad establece para su máxima calificación: leyes algebraicas fijadas mediante pruebas de propiedades, integración entre módulos verificada y hallazgos de auditoría del módulo aterrizados o enrutados. Un módulo **stable** asciende a **complete** cuando todo ello se cumple; ambos términos no son sinónimos. |
| **stable** | Cada método público cuenta con pruebas de conformidad. Las leyes algebraicas están fijadas mediante pruebas de propiedades exhaustivas o sobre dominios amplios. La integración entre módulos de la biblioteca estándar está verificada. El intérprete y AOT coinciden en todas las pruebas. Seguro para depender de él en producción. |
| **partial** | Un subconjunto de la API pública cuenta con pruebas de conformidad y es estable. El resto se ejercita en `regression_test.vr` mediante pruebas con `@ignore` que fijan los defectos específicos que bloquean la cobertura. La superficie de API no ignorada es segura; todo lo demás está documentado por módulo bajo «Defectos abiertos». |
| **regression-only** | El módulo está bloqueado por defectos previos en la biblioteca estándar o a nivel del lenguaje. Las pruebas de API pública aún no pasan — solo existen regresiones con `@ignore` para fijar las formas de los errores. Evitar en producción hasta su promoción. |
| **undocumented** | La documentación de esta referencia es autoritativa, pero el módulo aún no ha pasado por la suite de conformidad `core-tests/`. La página actual es una instantánea aproximada del código fuente; puede diferir del comportamiento en tiempo de ejecución. |
| **unverified** | La suite de conformidad no se ha ejecutado contra este módulo, por lo que nada en su fila es una medición. Distinto de **undocumented**: el módulo SÍ está enrutado en `core-tests/`, pero no se ha registrado ningún resultado desde la comprobación de actividad que comenzó a exigir uno. |

`Text` implementa: `Clone`, `Drop`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&str>`, `From<Char>`,
`FromStr` (y `FromStr` para cada tipo primitivo a través de `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Construcción {#construction}

```verum
let s: Text = "hello";                 // literal estático (cap = 0)
let s2 = Text.new();                   // vacío
let s3 = Text.with_capacity(64);       // preasignar; len() == 0
let s4 = Text.try_with_capacity(1024); // contraparte falible
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // alias de from_utf8 (alias de compatibilidad)
let s6 = Text.from_utf8_lossy(bytes);  // reemplaza UTF-8 malformado con U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD en sustitutos no emparejados
let s9 = Text.from_char('A');          // Text de un solo carácter
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // literal de formato
```

### Longitud y capacidad {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` cuenta los bytes UTF-8 inicializados, incluidos los bytes NUL incrustados.
`char_count()` cuenta los valores escalares Unicode. `as_bytes()` toma prestados los bytes
inicializados. La capacidad sobrante y el terminador NUL final quedan fuera de esa vista.

#### Seguimiento de capacidad {#capacity-tracking}

`capacity()` es la cantidad de bytes que el almacenamiento actual puede contener. Un valor de texto
fijo informa su longitud en bytes. `Text.with_capacity(n)` produce un texto vacío
con espacio para al menos `n` bytes cuando `n` es positivo. Las solicitudes no positivas
producen texto vacío con capacidad cero.

Añadir más allá de la capacidad reservada hace crecer el mismo valor de texto. Por ejemplo,
insertar los bytes de `a` y `b` en `Text.with_capacity(1)` deja el
valor igual a `"ab"` con una longitud de dos bytes.

`Text.try_with_capacity(n)` informa los fallos de asignación mediante `AllocError`.
Cuando añadir el terminador produciría desbordamiento, devuelve
`AllocError.CapacityOverflow { requested: n }` antes de asignar.
`Text.with_capacity(n)` entra en pánico si falla la asignación.

Una copia en propiedad conserva los bytes inicializados. La capacidad sobrante pertenece al
búfer particular. Use `reserve` en la copia cuando necesite espacio para más bytes.

La copia nativa asume un registro `Text` y un búfer de respaldo válidos y vivos;
no valida punteros `unsafe` arbitrarios. Las variables locales y parámetros en propiedad
usan limpieza tipada con la propiedad del almacenamiento suministrada por la operación asignadora.
Las asignaciones a variables locales en propiedad y campos de registro liberan su almacenamiento previo; los bytes de literales agrupados
permanecen compartidos. La recuperación completa en todos los contenedores y salidas excepcionales
aún no está verificada. Véase
[copia de valores en propiedad](../language/references.md#copying-owned-values).

### Indexación (basada en bytes y en caracteres) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // byte sin procesar
s.char_at(byte_idx)  -> Maybe<Char>            // carácter que comienza en byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-ésimo escalar Unicode
s.byte_index_of_char(n) -> Maybe<Int>          // desplazamiento en bytes del n-ésimo carácter
s.is_char_boundary(idx) -> Bool                // punto seguro de división por bytes
```

`Text` **no** está indexado por caracteres — `s[i]` sería ambiguo sobre UTF-8
y no se proporciona deliberadamente.

### Iteración {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (divide por '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — véase más abajo
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — véase más abajo
s.to_chars()     -> List<Char>     // atajo collect-to-list, MATERIALIZADO
```

La lista contiene un elemento por cada valor escalar Unicode, en el orden de origen. Por ejemplo, `"Aλ🙂".to_chars()` produce `['A', 'λ', '🙂']`. Un texto vacío produce una lista vacía.

:::danger{title="`matches` y `match_indices` devuelven VACÍO en el Nivel 0"}
Comprobado, y devuelve una respuesta incorrecta en lugar de fallar:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // se ejecuta cero veces
```

Al avanzar el iterador manualmente se observa que el primer `next()` ya responde
`Maybe.None`, mientras que los dos pasos que realiza su cuerpo — `slice` y luego
`find` — ambos tienen éxito cuando se escriben en el punto de llamada del mismo
programa. Así, un llamador que cuenta ocurrencias obtiene cero y sigue adelante.

Use `find` en un bucle, avanzando más allá de cada coincidencia, hasta que esto se resuelva.
:::

`lines`, `matches` y `match_indices` devuelven `Text` EN PROPIEDAD, no `&Text` —
`Lines.next` devuelve `Maybe<Text>`. Cada línea es una asignación nueva, por lo que
dividir un archivo grande en líneas cuesta el archivo nuevamente. El
receptor es `&self` y permanece prestado durante el tiempo de vida del iterador;
son los ELEMENTOS los que están en propiedad.

Los cuatro tipos de iterador implementan `Iterator`, `IntoIterator` y
`FusedIterator`.

### Segmentación (slicing) {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // rango de bytes
s.substring(start_char, end_char) -> Text      // rango de caracteres
s.split_at(mid: Int) -> (Text, Text)           // división por byte
```

:::warning

**Limitación conocida:** `slice` no hace cumplir su propio
contrato de límites cuando se interpreta. El cuerpo declarado aserta —
`assert(end >= start && end <= len, "slice end out of bounds")` — pero el
intérprete trunca los límites silenciosamente en su lugar:

```verum
fn main() {
    let s: Text = "hello";
    print(f"1..3  -> {s.slice(1, 3)}");
    print(f"1..99 -> {s.slice(1, 99)}");
    print(f"9..99 -> {s.slice(9, 99)}");
    print(f"3..1  -> {s.slice(3, 1)}");
}
```

```text
1..3  -> el
1..99 -> ello
9..99 ->
3..1  ->
```

Los últimos tres están todos fuera de rango y ninguno lo indica. Compruebe
los índices contra `s.len()` por su cuenta en lugar de confiar en la aserción para
atrapar un error — un segmento que devuelve silenciosamente menos de lo pedido
es el modo de fallo esperado, no un pánico.

:::

### Predicados {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // cada carácter cumple is_numeric
s.is_alphabetic() -> Bool              // cada carácter cumple is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // cada carácter cumple is_whitespace; "" → false
s.is_blank() -> Bool                   // vacío o solo espacios en blanco
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Búsqueda {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // primer índice en bytes (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // último índice en bytes
s.find_char(ch: Char) -> Maybe<Int>            // primer byte del carácter
s.index_of(needle: &Text) -> Maybe<Int>        // alias de find
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // conteo sin solapamiento
s.count_matches(pattern: &Text) -> Int         // alias de count
```

### División {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // partes DE DERECHA A IZQUIERDA
s.rsplitn(n: Int, sep: &Text) -> List<Text> // de derecha a izquierda; el resto sin
                                            //   dividir es el ÚLTIMO elemento
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // conserva el separador
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // alias de split_whitespace
s.lines() -> Lines
```

> **Contrato de orden de `rsplit`.**
> `"a,b,c".rsplit(",")` → `["c", "b", "a"]` y
> `"a,b,c,d".rsplitn(2, ",")` → `["d", "a,b,c"]` — el orden estándar de la industria
> de derecha a izquierda. Fijado por
> `core-tests/text/text/regression_test.vr::regression_z_rsplit*`.

### Recorte y eliminación de prefijos/sufijos {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(resto) si coincide, None en caso contrario
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // resto si coincide, self en caso contrario
s.remove_suffix(suffix: &Text) -> Text
```

### Conversión de mayúsculas y minúsculas {#case-conversion}

```verum
s.to_uppercase() -> Text                       // Unicode completo
s.to_lowercase() -> Text
s.to_upper() -> Text                           // alias
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // más rápido; solo ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // primer carácter en mayúscula
s.to_title_case() -> Text                      // cada palabra en mayúscula inicial
s.swapcase() -> Text                           // mayúscula↔minúscula
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // en el lugar, &mut self
s.make_ascii_lowercase()
```

> **Conversión de mayúsculas/minúsculas en el lugar.** `make_ascii_*` se implementa como
> reconstruir y asignar (`*self = self.to_ascii_*()`), lo cual es correcto
> para toda forma de `Text` (valor inline SSO, literal estático, registro en el montículo).
> La cobertura distingue cada representación mediante
> `regression_z_make_ascii_*` (una guarda por clase de representación).

### Reemplazo {#replacement}

`Text.replace` busca de izquierda a derecha y avanza más allá de cada coincidencia.
Por ejemplo, `"ababa".replace(&"aba", &"X")` devuelve `"Xba"`. Un patrón vacío
conserva la entrada. Si el asignador rechaza el tamaño del texto de
reemplazo, la llamada provoca un pánico de asignación.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // todas las coincidencias
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Mutación (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Añade dígitos decimales con signo al búfer actual. |
| `s.push_byte(b: Byte)` | asume contexto UTF-8 válido |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### Relleno y centrado {#padding-centering}

`pad_left`, `pad_right` y `pad_center` miden el ancho en valores escalares
Unicode. Cada posición de relleno contiene un `Char` completo. Rellenar `é7` por la
izquierda hasta un ancho de cuatro con `界` produce `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // alinea a la derecha, rellena a la izquierda
s.pad_right(width: Int, fill: Char) -> Text    // alinea a la izquierda, rellena a la derecha
s.pad_start(width: Int, fill: Char) -> Text    // alias de pad_left
s.pad_end(width: Int, fill: Char) -> Text      // alias de pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // relleno numérico con ceros
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size espacios
```

### Concatenación / Unión / Repetición / Inversión {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // por escalar Unicode
```

### Análisis y conversión {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // entra en pánico si es inválido
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // consume el receptor
s.encode_utf16() -> List<Int>
```

`parse_float()` acepta un decimal completo con signo, punto decimal opcional y
exponente. Redondea al valor binary64 más cercano, eligiendo el significando
par en un punto medio exacto. Por ejemplo, `"0.75"` se representa de forma
exacta y `"5e-324"` se redondea al subnormal positivo más pequeño. Los valores
que superan el umbral de desbordamiento se redondean a infinito con signo.

`to_float()` lee un prefijo decimal después de espacios en blanco iniciales. Por ejemplo,
`"  +.75tail".to_float()` devuelve `0.75`. La misma entrada produce un
`ParseError` con `parse_float()`.

`FromStr` está implementado para cada primitivo: `Int`, `Int8`, `Int16`,
`Int32`, `Int64`, `Int128`, `UInt8`, `UInt16`, `UInt32`, `UInt64`,
`UInt128`, `ISize`, `USize`, `Float`, `Float32`, `Float64`, `Bool` y el propio
`Text`.

### Construcción incremental {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // mediante AddAssign

// Concatenación intensiva: prefiera TextBuilder (véase más abajo)
```

### Errores comunes {#pitfalls}

- **índice en bytes ≠ índice en caracteres** — `s.find("…") -> Maybe<Int>` devuelve un
  desplazamiento en bytes. Segmentar mediante un desplazamiento en caracteres requiere `byte_index_of_char`
  o `char_indices()`.
- **El almacenamiento de literales es compartido** — `truncate` crea almacenamiento en propiedad antes de
  acortar un valor respaldado por un literal. Conserva los límites de caracteres UTF-8
  y rechaza longitudes negativas. `clear` utiliza la misma operación de truncamiento.
- **Insertar / extraer (`pop`) sobre un `Text` mutable invoca la desreferenciación `&mut Char`** —
  véase `core-tests/text/char/audit.md §A` para la clase de defecto activa.

### Tipos de error {#error-types}

```verum
public type Utf8Error  is { valid_up_to: Int };       // implementa Display, Debug, Eq
public type Utf16Error is { index: Int };             // implementa Display, Debug, Eq
public type ParseError is { message: Text };          // implementa Display, Debug, Eq
```

---

## `Char` {#char}

`Char` es un valor escalar Unicode (hasta `U+10FFFF`, excluyendo
sustitutos).

### Clasificación ASCII {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Clasificación Unicode {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Conversión {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // Unicode completo
c.make_ascii_uppercase()                                        // &mut self, en el lugar
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### Codificación UTF-8 / UTF-16 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3 o 4
c.len_utf16() -> Int                 // 1 o 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // devuelve los bytes escritos
c.encode_utf16(buf: &mut [Int])  -> Int     // devuelve las unidades de código escritas
```

### Categorías Unicode {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` devuelve una de las 30 categorías definidas por Unicode 17.0.
Por ejemplo, `'ǅ'` es una letra en formato título (`GeneralCategory.Lt`), y `'Ⅻ'` es un
número de letra (`GeneralCategory.Nl`). La categoría `Cs` describe puntos de código
sustitutos, que quedan fuera del rango de valores `Char` válidos.
[Datos General_Category de Unicode](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Letra
    | Mn | Mc | Me                                // Marca
    | Nd | Nl | No                                // Número
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Puntuación
    | Sm | Sc | Sk | So                           // Símbolo
    | Zs | Zl | Zp                                // Separador
    | Cc | Cf | Cs | Co | Cn;                     // Otro
```

Predicados de grupo: `is_letter()`, `is_mark()`, `is_number()`,
`is_punctuation()`, `is_symbol()`, `is_separator()`, `is_other()`.
Implementa `Debug`.

### `CharPattern` — protocolo de predicado {#charpattern-predicate-trait}

`CharPattern` está implementado por `Char` (coincide consigo mismo), `fn(Char) -> Bool`
(predicado arbitrario), `AnyChar` (construido con `char_any_of(&[c1, c2, ...])`)
y `CharRange` (construido con `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // alias
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Utilizado por Text.trim_matches, Text.split, etc.
s.trim_matches(char_any_of(&[' ', '\t', '\n']))
```

---

## Cadenas de formato — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // formato Debug
let hex = f"{byte:02X}";                 // hex en mayúsculas de 2 caracteres
let pct = f"{ratio:.2%}";                // porcentaje con 2 decimales
let pad = f"{name:>20}";                 // alineación derecha con ancho 20
let lz  = f"{n:05}";                     // relleno con ceros de ancho 5
```

### Gramática de especificadores de formato {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Campo | Valores |
|---|---|
| `fill` | cualquier carácter (por defecto: espacio) |
| `align` | `<` izquierda, `>` derecha, `^` centro |
| `sign` | `+` siempre, `-` solo negativos (por defecto), espacio para espacio inicial |
| `#` | forma alternativa (`0x` para hex, `0b` para binario, ...) |
| `0` | relleno numérico con ceros |
| `width` | entero; o `*` para leer del siguiente argumento |
| `precision` | entero; controla dígitos decimales en flotantes / truncamiento de cadenas |
| `type` | `?` Debug, `x`/`X` hex, `o` octal, `b` binario, `e`/`E` científica, `%` porcentaje |

### Ejemplos {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // truncar a 5 caracteres
```

---

## Formateo y `Write` {#formatting-write}

### Protocolo `Write` {#write-protocol}

Dónde escribe el formateo.

```verum
public type Write is protocol {
    fn write(&mut self, bytes: &[Byte]) -> IoResult<Int>;
    fn write_str(&mut self, s: &Text)   -> IoResult<()>;       // impl por defecto
    fn write_char(&mut self, c: Char)   -> IoResult<()>;       // impl por defecto
    fn flush(&mut self)                 -> IoResult<()>;
};
```

### `WriteError` y `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

WriteError.io()           -> WriteError
WriteError.buffer_full()  -> WriteError
```

`WriteErrorKind` implementa `Eq`, `Display`, `Debug`. `WriteError`
implementa `Eq`, `Display`, `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // por defecto Left
public type Sign is Minus | Plus | Space;                 // por defecto Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    fill: Char,
    align: TextAlignment,
    sign: Sign,
    width: Maybe<Int>,
    precision: Maybe<Int>,
    alternate: Bool,
    format_type: Maybe<Char>,
};
```

| Operación | Resultado |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Alineación a la izquierda, relleno con espacios, signo menos para números negativos y salida entera decimal. |
| `spec.with_width(w)` | Establece el ancho mínimo de campo. |
| `spec.with_precision(p)` | Establece la precisión. |
| `spec.with_align(a)` | Selecciona alineación izquierda, derecha o centrada. |
| `spec.with_fill(c)` | Selecciona el carácter de relleno. |
| `spec.zero_padded()` | Selecciona alineación a la derecha y relleno con ceros. |
| `spec.with_type(t)` | Selecciona la base entera con `'b'`, `'o'`, `'x'` o `'X'`. |
| `spec.alternate_form()` | Incluye el prefijo de base, incluso para cero. |

Cada método constructor devuelve la especificación actualizada. Por ejemplo, un formateador que usa
`FormatSpec.new().with_type('x').alternate_form()` escribe `0x0` para cero y
`-0x8000000000000000` para `Int.MIN`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

El receptor en toda implementación de `Display` / `Debug`. Implementa `Write`.

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"({self.x}, {self.y})")
    }
}

```

### Auxiliares de depuración {#debug-helpers}

Un constructor toma prestado su destino hasta que finaliza el formateo. Use `field` para
un registro o tupla, `entry` para una lista o mapa y `finish()` para escribir la
representación. El orden de los miembros es el orden en que añadió los valores.

| Constructor | Miembros | Ejemplo de salida |
|---|---|---|
| `DebugStruct` | Campos etiquetados | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Campos posicionales | `Pair(12, 7)` |
| `DebugList` | Valores | `[start, a, bc]` |
| `DebugMap` | Pares clave/valor | `{left: 1, right: 2}` |

Por ejemplo, una función puede recibir un constructor de tupla mutable y formatear ambas
coordenadas mediante sus implementaciones de `Debug`.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Cree el constructor con `let mut fields = out.debug_tuple("Pair")` y luego pase
`&mut fields` y las dos coordenadas a `pair_fields`.

`DebugList.entries` acepta un `Iterator` cuyo elemento implementa `Debug`.
Los constructores de mapas formatean cada clave antes que su valor. Cuando un miembro devuelve un
`FormatError`, el constructor conserva ese error, omite los miembros siguientes
y lo devuelve desde `finish()`. El destino conserva su texto anterior.
Si tiene éxito, el formateador de destino aplica su especificación de formato activa
a cada componente que escribe.

### Funciones de impresión (requieren `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // pura
format_display<T: Display>(value: &T) -> Text         // pura
dbg<T: Debug>(value: T) -> T                          // imprime en stderr y deja pasar el valor
```

`FormatResult` es `Result<(), FormatError>` — el tipo de retorno canónico de
`Display.fmt` y `Debug.fmt_debug`.

---

## Expresiones regulares (`Regex`) {#regex}

`Regex.new(pattern)` compila un patrón una sola vez. Devuelve `Result<Regex, RegexError>`. Un error de análisis informa el desplazamiento en bytes donde se detuvo el análisis. Conserve el valor `Regex` para buscar en varios textos o aplicar varias operaciones sobre el mismo texto.

| Método | Resultado | Significado |
|--------|-----------|-------------|
| `is_match(text)` | `Bool` | Si existe alguna coincidencia |
| `find(text)` | `Maybe<Text>` | Primera coincidencia |
| `find_all(text)` | `List<Text>` | Todas las coincidencias no solapadas |
| `replace(text, replacement)` | `Text` | Reemplaza la primera coincidencia |
| `replace_all(text, replacement)` | `Text` | Reemplaza todas las coincidencias |
| `split(text)` | `List<Text>` | Segmentos de texto entre coincidencias |
| `captures(text)` | `Maybe<List<Text>>` | Coincidencia completa seguida de capturas numeradas |
| `as_str()` | `Text` | Patrón original |

### Motor {#engine}

Las siete operaciones de coincidencia toman prestado el mismo programa compilado. El [motor de coincidencia está escrito en Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

El motor de coincidencia admite las siguientes construcciones.

| Característica | Notas |
|----------------|-------|
| literales, `\.` `\$` `\\` `\n` `\t` `\r` | literales escapados |
| `[a-z]`, `[^…]` | rangos + escapes dentro de clase |
| `\d \w \s` / `\D \W \S` | semántica ASCII (v1) |
| `.` | cualquier byte excepto `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | codiciosos (greedy), sobre CUALQUIER átomo incluidos grupos |
| `(…)` | capturas posicionales; los cuantificadores de grupo usan la captura de la última repetición |
| `a\|b` (nivel superior y agrupado) | alternancia de izquierda a derecha (primera coincidencia) |
| `^` `$` | anclas |

El motor utiliza retroceso (backtracking). Las repeticiones ambiguas pueden tomar un tiempo exponencial respecto a la longitud de la entrada.

### Sintaxis de reemplazo {#replacement-syntax}

Ambos métodos de reemplazo interpretan `$0` como la coincidencia completa, `$1`, `$2` y números siguientes como grupos de captura, y `$$` como un dólar literal. Consumen todos los dígitos decimales consecutivos en un número de grupo. Un grupo ausente o no participante aporta una cadena vacía. Un dólar seguido de texto ordinario, como `$x`, permanece literal.

### Grupos de captura {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

Un grupo que no participó aporta una cadena vacía.

---

## Literales etiquetados {#tagged-literals}

Validadores en tiempo de compilación y en tiempo de ejecución para literales de cadena etiquetados.
Etiquetas reconocidas (cada una compila a una comprobación en tiempo de ejecución `validate_<tag>(literal_text)`; entra en pánico con `false`):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (escape por defecto)
url#"https://example.com/search?q=${q}"        // → Url (codificado para URL)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Validadores en tiempo de ejecución {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // debe comenzar por { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // debe comenzar con SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (sin distinguir mayúsculas/minúsculas);
public fn validate_uri(s: Text)  -> Bool   // debe contener ://;
```

Estos validadores son comprobaciones de **forma estructural**, no analizadores completos —
rechazan entradas claramente malformadas, pero no garantizan
validez sintáctica. Para una validación completa, pase el valor por un
analizador específico (`json.parse(&t)`, `sql.parse(&t)`, ...).

Las etiquetas desconocidas pasan a ser definidas por el usuario mediante `@meta_macro` — véase
[metaprogramación](/es/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Construcción incremental de texto sin asignaciones repetidas. Respaldado por un
único búfer `Text` creciente; costo amortizado O(1) por byte.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // añade '\n'

let s = b.build();                       // clona el búfer (el constructor sigue reutilizable)
let s2 = b.into_text();                  // consume el constructor
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_line(text: &Text)                   // añade text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // clona
b.into_text() -> Text                      // consume
b.clone()     -> TextBuilder
```

Implementa `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Comparación sin distinción de mayúsculas/minúsculas {#case-folded-comparison}

Plegado de mayúsculas/minúsculas en el subconjunto ASCII — coincide con la semántica
de intercalación `NOCASE` documentada de SQLite. Los bytes no ASCII pasan sin cambios; para un plegado
Unicode completo (`CaseFolding.txt`, estado = C+S+T), opte por
el paquete `cog.verum.collation-icu`.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Plegado
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello".into());     // "hello"

// Comparación — no asigna; insensible a mayúsculas/minúsculas byte a byte
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Función | Comportamiento |
|---------|----------------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; identidad en cualquier otro caso |
| `fold_byte_ascii(b)` | Variante de byte — el llamador verifica previamente que es ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Minúsculas ASCII en toda la cadena; no ASCII sin cambios |
| `compare_ascii_nocase(a, b)` | `Ordering` — lexicográfico sobre bytes plegados |
| `equal_ascii_nocase(a, b)` | Igualdad booleana con salida temprana |

Utilizado por `core.database.sqlite.native.l2_record.collation.NOCASE`,
que es la intercalación que expone de serie la adaptación nativa de SQLite.

---

## Representaciones numéricas en texto {#numeric-text-representations}

Cinco submódulos bajo `core.text.numeric`:

| Módulo | Tipo | Propósito |
|---|---|---|
| `decimal` | `Decimal { coefficient: Int, scale: Int }` | Precisión fija (escala 0..=18, coeficiente i64). Códec `NUMERIC` de PG. Cargas de trabajo financieras. |
| `bigint` | `BigInt { sign: Bool, digits: List<Int> }` | Entero con signo de precisión arbitraria (bloques en base `10^9`, little-endian). |
| `bigdecimal` | `BigDecimal { coefficient: BigInt, scale: Int }` | Hermano de `Decimal` con coeficiente `BigInt`. Escala de hasta 1024. |
| `rational` | `Rational { num: BigInt, den: BigInt }` | Aritmética racional exacta en forma canónica reducida (MCD euclidiano). |
| `modular` | (funciones libres) | `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `is_probable_prime`, `crt`, `crt2` |

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`. `RoundingMode` es `HalfEven | HalfUp | HalfDown | Truncate`.

`DecimalError` es uno de:
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`.

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

Constantes: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
La multiplicación es escolar O(N×M); la división usa el Algoritmo D de Knuth.

### `BigDecimal` {#bigdecimal}

Misma superficie que `Decimal`, pero con coeficiente `BigInt`. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Aritmética racional exacta. Siempre canónica (reducida por MCD). La API incluye
`add` / `sub` / `mul` / `div` / `inv`, además de `parse_rational`.

### `modular` {#modular}

Funciones libres de teoría de números sobre `BigInt`:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) con a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Notas de implementación {#implementation-notes}

- **Almacenamiento**: el intérprete puede codificar hasta seis bytes UTF-8 directamente en
  un valor. Los valores mayores usan un descriptor y almacenamiento de bytes. El almacenamiento nativo
  tiene una representación separada; ninguno de los dos diseños constituye una ABI portable a nivel de código fuente.
- **Decodificación UTF-8.** En caso de fallo, `from_utf8` devuelve un `Utf8Error` cuyo
  `valid_up_to()` indica la longitud en bytes del prefijo válido.
  `from_utf8_lossy` emite un U+FFFD por cada subparte maximal de una secuencia
  malformada. Por ejemplo, `E2 82 41` se decodifica como `�A`, y `FF FF` se decodifica como
  `��`. El método público `push_byte` espera que el llamador preserve UTF-8
  válido. Use una colección de bytes para entradas arbitrarias.
  [Estándar Unicode, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` frente a `Text`**: `&Text` es la forma prestada (económica de pasar);
  `Text` está en propiedad. Protocolos como `AsRef<Text>` permiten que la mayoría de las API acepten cualquiera de los dos.
- **Costo de concatenación**: `s + &t` asigna un nuevo `Text`. Para construcción
  intensiva, utilice `TextBuilder`.

## Ejemplo — contador de frecuencia de palabras {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## Conformidad y defectos {#conformance-defects}

La suite `core-tests/text/` fija el contrato; cada submódulo tiene su
propio `audit.md` que cataloga los defectos abiertos y las superficies de divergencia.

| Submódulo | Estado | Qué lo bloquea | Auditoría |
|---|---|---|---|
| `text/text` | **partial** | §Y sigue abierto en el Nivel 1. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md) |
| `text/char` | **partial** | Dos pines menores con `@ignore` — el residual §B y la sonda §D. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/char/audit.md) |
| `text/case_fold` | **stable** | En verde fuera de la cascada previa de `Text.eq`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold/audit.md) |
| `text/builder` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder/audit.md) |
| `text/format` | **stable** | La auditoría describe la solución alternativa de §H; la regresión correspondiente de generación de código permanece marcada con `@ignore`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md) |
| `text/regex` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex/audit.md) |
| `text/tagged_literals` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals/audit.md) |
| `text/numeric/decimal` | **partial** | Despacho §A de `Int.neg`, seguido de la cascada §B / §C. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal/audit.md) |
| `text/numeric/bigint` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint/audit.md) |
| `text/numeric/bigdecimal` | **stable** | Los constructores y guardas de signo se cumplen; `add` / `mul` dependen en cascada del cierre de `bigint`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal/audit.md) |
| `text/numeric/rational` | **stable** | En cascada desde el cierre de `bigint`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational/audit.md) |
| `text/numeric/modular` | **stable** | Fuera del bloqueo transitivo §A. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular/audit.md) |

### Defectos abiertos de mayor impacto {#highest-leverage-open-defects}

Cerrar el defecto de alcance de `mount` en AOT repercutiría en cascada sobre las brechas
de pruebas restantes en la ruta AOT:

| ID | Superficie | Esfuerzo estimado | Pruebas desbloqueadas |
|---|---|---|---:|
| §Y | El comprobador de tipos AOT respeta los nombres con alcance de `mount` para que `core.text.ParseError` prevalezca sobre `core.cli.error.ParseError` en código de usuario | medio (`crates/verum_types/src/infer/modules.rs`) | 1 + otras desconocidas (ruta AOT) |
| §H | Desreferenciación automática fundamental `(&Primitive).value_self_method()` en `compile_method_call` (la solución alternativa aterrizó en la biblioteca estándar; la corrección de generación de código permanece con `@ignore` como `regression_h_ref_int_to_hex_auto_deref_pinned`) | generación de código VBC (Verum Bytecode) multisesión | 1 (y elimina la obligación de disciplina de desreferenciación con enlace `let` en toda la biblioteca estándar) |

Los controles del intérprete y las limitaciones restantes del backend están registrados en
[`core-tests/text/text/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md).
Consulte §Y para la hipótesis de alcance de `mount` en AOT y
[`core-tests/text/format/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md)
§H para el defecto de desreferenciación automática de referencias. La biblioteca utiliza una
solución alternativa local con enlace `let` para este último; eso no cierra el problema del compilador.

#### Contrato de formateo {#formatting-contract}

Toda función libre de la biblioteca estándar con la forma `public fn f(value: &Primitive)`
que llame a un método de receptor por valor (`value-self`) sobre `value` DEBE materializar
la desreferenciación mediante un enlace local:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // materializa en un registro Int nuevo
    v.to_hex()
}
```

La forma directa `value.to_hex()` pasa silenciosamente los bits del puntero CBGR (referencias generacionales basadas en capacidades)
como argumento `self: Int` (el despachador trata el registro de referencia
como el registro de valor) y produce basura — `format_hex(&255)`
devolvía `"-6c00000002"` en lugar de `"ff"`. La abreviatura `(*value).to_hex()`
es plegada de nuevo hacia el despacho con receptor directo por la generación de código
actual del Nivel 0 y NO sobrevive. Ya existe un patrón hermano
establecido en `format_lower_exp` / `format_upper_exp` (que usan
`float_to_exp(*value, 6, false)`).

#### Regla arquitectónica fijada por el cierre de §B {#architectural-rule-pinned-by-the-b-close}

Todo tipo primitivo que haga NaN-boxing hacia un `Value` de tipo ajeno (`Char →
Int`, `Byte → Int`, `Float32 → Float`, …) DEBE tener registrada una intercepción
en la ruta `CallM` para cada método con argumento `&mut` cuya reducción
a opcode intrínseco NO se dispare desde sitios normales de llamada a método en código de usuario.
Las rutas intrínsecas `CharSubOpcode` / `ByteSubOpcode` / … cubren
la forma de llamada reducida en línea (declaraciones `@intrinsic("…")`), pero una llamada
ordinaria del usuario `ch.encode_utf8(...)` se reduce a `CallM`, que se indexa
por el tipo en tiempo de ejecución del receptor — y el tipo en tiempo de ejecución de `Char` es `Int`.
Sin una intercepción, cada llamada de este tipo entra en pánico con «method '…' not
found on receiver of runtime kind 'Int'». Referencia de verificación: busque con `grep` cada
rama `<Foreign>SubOpcode::<Method>` en `crates/verum_vbc/src/interpreter/dispatch_table/handlers/`
y asegúrese de que su contraparte esté en la cadena de intercepción
`method_dispatch::handle_call_method`.

## Véase también {#see-also}

- [`base`](/es/docs/stdlib/base) — protocolos `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/es/docs/stdlib/io) — `Read` / `Write` para E/S de texto en flujo.
- [`collections`](/es/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Lenguaje → tipos de refinamiento](/es/docs/language/refinement-types) — p. ej., `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
