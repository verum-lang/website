---
sidebar_position: 3
title: text
description: Text, Char, cadenas de formato, expresiones regulares, literales etiquetados, plegado de mayúsculas y minúsculas, TextBuilder y representaciones numéricas de texto.
status: partial
status_detail: "Las API de texto y caracteres tienen cobertura parcial en el intérprete y en código nativo. Los controles de módulos cubiertos incluyen texto principal, caracteres, plegado de mayúsculas y minúsculas, el constructor, formateo, expresiones regulares, literales etiquetados, bytes, copia en escritura (copy-on-write) y almacenamiento. El formateo numérico y los casos de regresión compartidos entre procesos mantienen limitaciones."
status_defects:
  - area: "texto"
    summary: "Quedan dos casos fijados y ambos aparecen solo cuando varias pruebas comparten un proceso: ordenar mediante una comparación que responde Less, y un fold que construye una cadena formateada. Ninguno se reproduce en un programa independiente."
  - area: "caracteres"
    summary: "Se conservan dos sondas para una comparación ASCII insensible a mayúsculas y minúsculas y para una clasificación de categoría general."
  - area: "numérico"
    summary: "decimal es el módulo más débil del árbol: la negación sobre un receptor entero no se despacha, y los fallos posteriores derivan de ello. bigint está completo."
locale: "es"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/es/docs/stdlib/text"
---

# `core.text` — Texto UTF-8, Char, formateo y expresiones regulares {#core-text-utf-8-text-char-formatting-regex}

> **Leyenda de estados.** Véase [sistema de insignias de estado de la biblioteca estándar](/es/docs/stdlib/overview#stdlib-status-badge-system).
>
> El receptor Text es el tipo más utilizado en la biblioteca estándar después de `Int`,
> por lo que cualquier defecto en Text se propaga ampliamente. La suite de conformidad en
> `core-tests/text/` fija cada comportamiento de la API pública con `@test`, cada
> ley algebraica con `@property`/barridos exhaustivos, cada integración entre módulos de
> la biblioteca estándar con `@test` y cada defecto activo con una prueba de regresión marcada con
> `@ignore`. Cuando se cierra un defecto, eliminar el `@ignore` debería
> hacer que la prueba pase inmediatamente.

`Text` es el tipo de cadena UTF-8 de Verum: mutable en el lugar mediante `&mut`, con
almacenamiento de cadenas pequeñas para valores cortos. Sus campos en el código fuente son
`{ptr: &unsafe Byte, len: Int, cap: Int}`. El entorno de ejecución también rastrea la propiedad
del almacenamiento; la capacidad por sí sola no identifica al asignador ni permite liberar
el búfer. Estos campos no definen una ABI externa portable.

- **Ubicación en anillos (`core/rings.toml`):** `text.text`, `text.char` y `text.binary64` (análisis IEEE 754 de decimal a binary64) se ubican en **Ring 0 (`primitive`)**, y `Text` es reexportado automáticamente por `core.prelude`. El módulo paraguas `core.text` junto con `format`, `regex`, `builder`, `case_fold`, `tagged_literals` y `numeric` se ubican en **Ring 2 (`data`)**.
- **Ruta de montaje:** `Text` está disponible sin montaje explícito; monte utilidades adicionales desde `core.text.{...}`, `core.text.prelude.*` o submódulos específicos (`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`).

### Elegir una API de texto {#choosing-a-text-api}

| Necesidad | API / Submódulo | Por qué |
|---|---|---|
| Cadenas UTF-8 de uso general | `Text` (`core.prelude`) | Mutación en el lugar mediante `&mut`, almacenamiento de cadenas pequeñas, porciones UTF-8 completas e iteradores |
| Construcción incremental en bucles | `TextBuilder` (`core.text.builder`) | Búfer preasignado que evita reasignaciones cuadráticas al concatenar |
| Coincidencia de patrones y extracción | `Regex` (`core.text.regex`) | Motor de expresiones regulares en Verum puro, independiente del nivel de ejecución |
| Interpolación y formateo personalizado | `f"..."` / `core.text.format` | Literales de formato en tiempo de compilación, además de `Formatter`, conversión de base numérica y utilidades `Display`/`Debug` |
| Comparación ASCII insensible a mayúsculas y minúsculas | `core.text.case_fold` | Plegado de mayúsculas y minúsculas y comparación ASCII compatibles con `NOCASE` de SQLite |
| Cadenas numéricas de precisión arbitraria | `core.text.numeric.{bigint, decimal, rational}` | Enteros exactos (`BigInt`), decimales (`Decimal`, `BigDecimal`) y racionales |

## Inicio rápido {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### Conversiones de un vistazo {#text-conversions}

| De → A | Expresión idiomática | Notas |
|---|---|---|
| `Text` → `&Text` | `&s` (o `&"literal"`) | Préstamo sin copia; requerido por parámetros `&Text` |
| `Text` → `&[Byte]` | `s.as_bytes()` | Porción (*slice*) de bytes UTF-8 sin asignación |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | Valida UTF-8 |
| Concatenación repetida → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | Evita reasignaciones cuadráticas en bucles |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | Análisis verificado que devuelve `Result` |
| Enteros / decimales de precisión arbitraria | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) y `Decimal` |

| Archivo | Contenido | Estado |
|---|---|---|
| [`text.vr`](#text) | API UTF-8 de `Text`, iteradores (`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | Clasificación de `Char`, codificación UTF-16, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — siete operaciones sobre el motor en Verum puro (`regex_engine.vr`), independiente del nivel | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | validadores en tiempo de ejecución `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (SQLite `NOCASE` solo ASCII) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — construcción incremental de cadenas | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **stable / partial** (`BigInt`, `modular`, `Rational`: stable; `Decimal`, `BigDecimal`: partial) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Vocabulario de estados — compartido con el inventario de conformidad (`core-tests/INVENTORY.md`); cada fila de módulo anterior y en [Conformidad y limitaciones conocidas](#conformance-defects) enlaza directamente con su carpeta de suite de conformidad:

| Estado | Significado |
|---|---|
| **complete** | Todo lo que exige **stable**, más el nivel de cobertura que el inventario de conformidad establece para su calificación máxima: leyes algebraicas fijadas mediante pruebas de propiedades, integración entre módulos de la biblioteca estándar verificada y los hallazgos de auditoría del módulo resueltos o encauzados. Un módulo **stable** pasa a **complete** cuando todo ello se cumple; ambos términos no son sinónimos. |
| **stable** | Cada método público cuenta con pruebas de conformidad. Las leyes algebraicas están fijadas mediante pruebas de propiedades exhaustivas o de dominio amplio. La integración entre módulos de la biblioteca estándar está verificada. El intérprete y AOT coinciden en cada prueba. Es seguro depender de él en producción. |
| **partial** | Un subconjunto de la API pública cuenta con pruebas de conformidad y es estable. El resto se ejercita en `regression_test.vr` mediante pruebas marcadas con `@ignore` que fijan los defectos específicos que bloquean la cobertura. La superficie de API no ignorada es segura; todo lo demás se documenta por módulo en «Conformidad y limitaciones conocidas». |
| **regression-only** | El módulo está bloqueado por defectos previos en la biblioteca estándar o en el lenguaje. Las pruebas de la API pública aún no pasan; solo existen regresiones con `@ignore` para fijar la forma de los errores. Evítelo en producción hasta su promoción. |
| **undocumented** | La documentación de esta referencia es autoritativa, pero el módulo aún no ha pasado por la suite de conformidad `core-tests/`. La página actual es una instantánea aproximada del código fuente; puede diferir del comportamiento en tiempo de ejecución. |
| **unverified** | La suite de conformidad no se ha ejecutado contra este módulo, por lo que nada en su fila constituye una medición. Es distinto de **undocumented**: el módulo SÍ está conectado a `core-tests/`, pero no se ha registrado ningún resultado desde la comprobación de actividad que comenzó a exigirlo. |

`Text` implementa: `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr` (y `FromStr` para cada tipo primitivo a través de `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Construcción {#construction}

```verum
let s: Text = "hello";                 // literal estático (cap = 0)
let s2 = Text.new();                   // vacío
let s3 = Text.with_capacity(64);       // preasigna; len() == 0
let s4 = Text.try_with_capacity(1024); // contraparte falible
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // alias de from_utf8 (alias de compatibilidad)
let s6 = Text.from_utf8_lossy(bytes);  // reemplaza UTF-8 malformado por U+FFFD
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

`capacity()` es el número de bytes que puede contener el almacenamiento actual. Un valor de texto
fijo informa su longitud en bytes. `Text.with_capacity(n)` produce un texto vacío
con espacio para al menos `n` bytes cuando `n` es positivo. Las solicitudes no positivas
producen un texto vacío con capacidad cero.

Añadir más allá de la capacidad reservada hace crecer el mismo valor de texto. Por ejemplo,
insertar los bytes de `a` y `b` en `Text.with_capacity(1)` deja el
valor igual a `"ab"` con una longitud de dos bytes.

`Text.try_with_capacity(n)` informa los fallos de asignación mediante `AllocError`.
Cuando añadir el terminador produciría desbordamiento, devuelve
`AllocError.CapacityOverflow { requested: n }` antes de asignar.
`Text.with_capacity(n)` entra en pánico si falla la asignación.

Una copia en propiedad conserva los bytes inicializados. La capacidad sobrante pertenece al
búfer concreto. Use `reserve` en la copia cuando necesite espacio para más bytes.

La copia nativa asume un registro `Text` y un búfer de respaldo vivos y válidos; no
valida punteros inseguros arbitrarios. Las variables locales y parámetros en propiedad
usan limpieza tipada con la propiedad del almacenamiento suministrada por la operación de asignación.
Las asignaciones a variables locales en propiedad y campos de registro liberan su almacenamiento anterior; los bytes de literales agrupados
permanecen compartidos. La recuperación completa en todos los contenedores y salidas excepcionales
aún no está verificada. Véase
[copia de valores en propiedad](../language/references.md#copying-owned-values).

### Indexación (basada en bytes y en caracteres) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // byte sin procesar
s.char_at(byte_idx)  -> Maybe<Char>            // carácter que comienza en byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-ésimo escalar Unicode
s.byte_index_of_char(n) -> Maybe<Int>          // desplazamiento en bytes del n-ésimo carácter
s.is_char_boundary(idx) -> Bool                // punto de división seguro por byte
```

`Text` **no** está indexado por caracteres — `s[i]` sería ambiguo sobre UTF-8
y no se proporciona deliberadamente.

### Iteración {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (dividido por '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — véase más abajo
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — véase más abajo
s.to_chars()     -> List<Char>     // atajo para recolectar en lista, MATERIALIZADO
```

La lista contiene un elemento por cada valor escalar Unicode, en el orden de origen. Por ejemplo, `"Aλ🙂".to_chars()` produce `['A', 'λ', '🙂']`. Un texto vacío produce una lista vacía.

:::danger{title="matches y match_indices devuelven VACÍO en el Nivel 0"}
Comprobado, y se trata de una respuesta incorrecta más que de un fallo abrupto:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // se ejecuta cero veces
```

Al avanzar el iterador manualmente se observa que la primera llamada a `next()` ya responde
`Maybe.None`, mientras que los dos pasos que ejecuta su cuerpo —`slice` y luego
`find`— tienen éxito cuando se escriben en el punto de llamada dentro del mismo
programa. De modo que quien llama para contar ocurrencias obtiene cero y continúa.

Use `find` en un bucle, avanzando más allá de cada coincidencia, hasta que termine.
:::

`lines`, `matches` y `match_indices` devuelven `Text` EN PROPIEDAD, no `&Text` —
`Lines.next` devuelve `Maybe<Text>`. Cada línea es una asignación nueva, por lo que
dividir un archivo grande en líneas cuesta el tamaño del archivo de nuevo. El
receptor es `&self` y permanece prestado durante el tiempo de vida del iterador; lo
que pasa a ser en propiedad son los ELEMENTOS.

Los cuatro tipos de iterador principales (`Chars`, `ByteIter`, `CharIndices`, `Lines`)
implementan `Iterator`, `IntoIterator` y `FusedIterator`; `TextMatches`
y `TextMatchIndices` implementan `Iterator` e `IntoIterator`.

### Segmentación {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // rango de bytes
s.substring(start_byte, end_byte) -> Text      // rango de bytes (delega en slice)
s.split_at(mid: Int) -> (Text, Text)           // división por byte
```

`slice(start_byte, end_byte)` valida tanto el rango de bytes (`0 <= start <= end <= s.len()`) como los límites de carácter UTF-8 en ambos extremos, entrando en pánico si cualquiera de los índices está fuera de rango o cae dentro de un punto de código multibyte:

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### Predicados {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // cada carácter is_numeric
s.is_alphabetic() -> Bool              // cada carácter is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // cada carácter is_whitespace; "" → false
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
s.rsplitn(n: Int, sep: &Text) -> List<Text> // de derecha a izquierda; el resto sin dividir
                                            //   es el ÚLTIMO elemento
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // conserva el separador
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // alias de split_whitespace
s.lines() -> Lines
```

> **Contrato de orden de `rsplit`.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]` y
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — el orden estándar de la industria
> de derecha a izquierda, fijado por los controles `regression_z_rsplit*` en
> `core-tests/text/text/regression_test.vr`.

### Recorte y eliminación de prefijos o sufijos {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // un solo Char sin asignar un Text de 1 carácter
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(rest) si coincide, None en caso contrario
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // rest si coincide, self en caso contrario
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
s.swapcase() -> Text                           // mayúsculas↔minúsculas
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // en el lugar, &mut self
s.make_ascii_lowercase()
```

> **Conversión de mayúsculas y minúsculas en el lugar.** `make_ascii_*` se implementa como
> reconstruir y asignar (`*self = self.to_ascii_*()`), lo cual es correcto
> para toda forma de `Text` (valor en línea SSO, literal estático, registro en el montículo).
> La cobertura distingue cada representación mediante
> `regression_z_make_ascii_*` (una guarda por clase de representación).

### Reemplazo {#replacement}

`Text.replace` busca de izquierda a derecha y avanza más allá de cada coincidencia.
Por ejemplo, `"ababa".replace(&"aba", &"X")` devuelve `"Xba"`. Un patrón
vacío conserva la entrada. Si el asignador rechaza el tamaño del texto de
reemplazo, la llamada lanza un pánico de asignación.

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

`pad_left`, `pad_right` y `pad_center` miden la anchura en valores escalares
Unicode. Cada posición de relleno contiene un `Char` completo. Rellenar `é7` por la
izquierda hasta una anchura de cuatro con `界` produce `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // alinea a la derecha, rellena a la izquierda
s.pad_right(width: Int, fill: Char) -> Text    // alinea a la izquierda, rellena a la derecha
s.pad_start(width: Int, fill: Char) -> Text    // alias de pad_left
s.pad_end(width: Int, fill: Char) -> Text      // alias de pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // rellena con ceros numéricamente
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
s.to_int() -> Int                              // entra en pánico si no es válido
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // consume
s.encode_utf16() -> List<Int>
```

`parse_float()` acepta un decimal completo con signo, con punto y exponente opcionales.
Redondea al valor binary64 más cercano, eligiendo la mantisa par
en un punto medio exacto. Por ejemplo, `"0.75"` se representa de forma
exacta y `"5e-324"` se redondea al subnormal positivo más pequeño. Los valores
que superan el umbral de desbordamiento se redondean a infinito con signo.

`to_float()` lee un prefijo decimal tras espacios en blanco iniciales. Por ejemplo,
`"  +.75tail".to_float()` devuelve `0.75`. La misma entrada produce un
`ParseError` con `parse_float()`.

`FromStr` está implementado para `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool` y el propio `Text` (`Int64`/`ISize`, `USize` y `Float64`
heredan `FromStr` mediante sus alias de coherencia de protocolo `Int`,
`UInt64` y `Float`).

### Construcción (incremental) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // mediante AddAssign

// Concatenación intensiva: prefiera TextBuilder (véase más abajo)
```

### Escollos {#pitfalls}

- **índice de byte ≠ índice de carácter** — `s.find(&"…") -> Maybe<Int>` devuelve un
  desplazamiento en bytes. Segmentar por un desplazamiento en caracteres requiere `byte_index_of_char`
  o `char_indices()`.
- **El almacenamiento de literales es compartido** — `truncate` crea almacenamiento en propiedad antes de
  acortar un valor respaldado por un literal. Conserva los límites de carácter UTF-8
  y rechaza longitudes negativas. `clear` utiliza la misma operación de truncado.
- **Insertar o extraer en un `Text` mutable** — los métodos de inserción y
  eliminación de caracteres que implican desreferenciación de `&mut Char` tienen
  limitaciones conocidas en ciertas rutas de despacho; prefiera `TextBuilder` o
  construcción basada en slices al componer cadenas de forma incremental.

### Tipos de error {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // implementa Display, Debug, Eq
public type Utf16Error is { index: Int };              // implementa Display, Debug, Eq
public type ParseError is { public message: Text };    // implementa Display, Debug, Eq
```

---

## `Char` {#char}

`Char` es un valor escalar Unicode (hasta `U+10FFFF`, excluidos los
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
número letra (`GeneralCategory.Nl`). La categoría `Cs` describe los puntos de código
sustitutos, que están fuera del rango de valores `Char` válidos.
[Datos de General_Category de Unicode](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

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

Predicados de grupo (`public pure fn`): `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. Implementa `Debug`.

### `CharPattern` — protocolo de predicado de caracteres {#charpattern-character-predicate-protocol}

`CharPattern` está implementado por `Char` (coincide consigo mismo), `fn(Char) -> Bool`
(predicado arbitrario), `AnyChar` (construido con `char_any_of(&[c1, c2, ...])`),
y `CharRange` (construido con `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // alias
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Prueba de caracteres individuales con CharPattern:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches toma &Text; use trim_matches_char para un único Char:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## Cadenas de formato — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // formato Debug
let hex = f"{byte:02X}";                 // hexadecimal en mayúsculas de 2 caracteres
let pct = f"{ratio:.2%}";                // porcentaje con 2 decimales
let pad = f"{name:>20}";                 // alineado a la derecha con anchura 20
let lz  = f"{n:05}";                     // relleno con ceros de anchura 5
```

### Gramática del especificador de formato {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Campo | Valores |
|---|---|
| `fill` | cualquier carácter (por defecto: espacio) |
| `align` | `<` izquierda, `>` derecha, `^` centrado |
| `sign` | `+` siempre, `-` solo negativos (por defecto), espacio para espacio inicial |
| `#` | forma alternativa (`0x` para hexadecimal, `0b` para binario, ...) |
| `0` | rellena con ceros los valores numéricos |
| `width` | entero; o `*` para leer del siguiente argumento |
| `precision` | entero; controla dígitos decimales / truncado de cadenas |
| `type` | `?` Debug, `x`/`X` hexadecimal, `o` octal, `b` binario, `e`/`E` científica, `%` porcentaje |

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

## Formateo {#formatting-write}

:::note{title="Protocolo Write de sumidero de bytes"}
`core.text.format` no define un protocolo `Write` separado — [`core.io.protocols.Write`](/es/docs/stdlib/io) es el único protocolo de sumidero de bytes en toda la biblioteca estándar. `core.text.format` proporciona `WriteError` / `WriteErrorKind`, reexporta los tipos canónicos de formateo desde `core.base.protocols` y define protocolos especializados de formateo numérico y auxiliares de impresión.
:::

### `WriteError` y `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` y `WriteError.buffer_full()` son constructores públicos.
`WriteErrorKind` y `WriteError` implementan ambos `PartialEq`, `Eq`, `Display` y `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // por defecto Left
public type Sign is Minus | Plus | Space;                 // por defecto Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| Operación | Resultado |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Alineación a la izquierda, relleno con espacios, signo menos para números negativos y salida entera decimal. |
| `spec.with_width(w)` | Establece la anchura mínima de campo. |
| `spec.with_precision(p)` | Establece la precisión. |
| `spec.with_align(a)` | Selecciona alineación a la izquierda, derecha o centrada. |
| `spec.with_fill(c)` | Selecciona el carácter de relleno. |
| `spec.zero_padded()` | Selecciona alineación a la derecha y relleno con ceros. |
| `spec.with_type(t)` | Selecciona la base entera con `'b'`, `'o'`, `'x'` o `'X'`. |
| `spec.alternate_form()` | Incluye el prefijo de base, incluso para el cero. |

Cada constructor devuelve la especificación actualizada. Por ejemplo, un formateador que use
`FormatSpec.new().with_type('x').alternate_form()` escribe `0x0` para cero y
`-0x8000000000000000` para `Int.MIN`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

El receptor en cada implementación de `Display` / `Debug` (`TextFormatter` es un alias de `Formatter`, definido en `core.base.protocols` y reexportado por `core.text.format`). `Formatter` proporciona métodos propios de escritura (`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), accesores de especificación (`width`, `precision`, `align`, `fill`, `alternate`) y constructores de depuración estructurada (`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`).

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### Protocolos de formateo especializados {#specialized-formatting-protocols}

`core.text.format` define seis protocolos especializados de formateo para representaciones numéricas alternativas:

| Protocolo | Espec. de formato | Método | Impl. integrada |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

Funciones de formateo de conveniencia en `core.text.format`:

```verum
int_to_text(n: Int) -> Text                      // decimal; maneja Int.MIN de forma segura
int_to_text_radix(n: Int, radix: Int) -> Text    // base 2..=36, dígitos en minúsculas
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // precisión por defecto 6
format_upper_exp(value: &Float) -> Text          // precisión por defecto 6
```

### Ayudantes de depuración {#debug-helpers}

Un constructor toma prestado su destino hasta que termina el formateo. Use `field` para
un registro o tupla, `entry` para una lista o mapa y `finish()` para escribir la
representación. El orden de los miembros es el orden en que añadió los valores.

| Constructor | Miembros | Salida de ejemplo |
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

Cree el constructor con `let mut fields = out.debug_tuple("Pair")`, y luego pase
`&mut fields` y las dos coordenadas a `pair_fields`.

`DebugList.entries` acepta un `Iterator` cuyo elemento implementa `Debug`.
Los constructores de mapas formatean cada clave antes que su valor. Cuando un miembro devuelve un
`FormatError`, el constructor conserva ese error, omite los miembros siguientes
y lo devuelve desde `finish()`. El destino conserva su texto anterior.
En caso de éxito, el formateador de destino aplica su especificación de formato activa
a cada componente que escribe.

### Funciones de impresión (requieren `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // pura
format_debug_text(s: &Text) -> Text                   // pura; Text entrecomillado/escapado
format_display<T: Display>(value: &T) -> Text         // pura
dbg<T: Debug>(value: T) -> T                          // imprime en stderr, deja pasar el valor
```

`FmtResult` es `Result<(), FormatError>` — el tipo de retorno canónico de
`Display.fmt` y `Debug.fmt_debug`.

### Constantes de módulo y `core.text.prelude` {#module-constants-and-core-text-prelude}

Definidas en `core/text/mod.vr`:

```verum
public const SSO_CAPACITY: Int = 23;                // capacidad en bytes para cadena pequeña en línea
public const MAX_UTF8_BYTES: Int = 4;               // máximo de bytes UTF-8 por Char
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

Para archivos con formateo intensivo y salida por stdout/stderr, `mount core.text.prelude.*;` incorpora al ámbito `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter` y `FormatSpec` en un único montaje.

---

## Expresiones regulares (Regex) {#regex}

`Regex.new(pattern)` compila un patrón una vez. Devuelve `Result<Regex, RegexError>`. Un error de análisis informa el desplazamiento en bytes donde se detuvo el análisis. Conserve el valor `Regex` para buscar en múltiples textos o aplicar varias operaciones al mismo texto.

| Método | Resultado | Significado |
|--------|-----------|-------------|
| `is_match(text)` | `Bool` | Si existe una coincidencia |
| `find(text)` | `Maybe<Text>` | Primera coincidencia |
| `find_all(text)` | `List<Text>` | Todas las coincidencias sin solapamiento |
| `replace(text, replacement)` | `Text` | Reemplaza la primera coincidencia |
| `replace_all(text, replacement)` | `Text` | Reemplaza cada coincidencia |
| `split(text)` | `List<Text>` | Segmentos de texto entre coincidencias |
| `captures(text)` | `Maybe<List<Text>>` | Coincidencia completa seguida de capturas numeradas |
| `as_str()` | `Text` | Patrón original |

### Motor {#engine}

Las siete operaciones de coincidencia toman prestado el mismo programa compilado. El [comparador está escrito en Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

El comparador admite las siguientes construcciones.

| Característica | Notas |
|----------------|-------|
| literales, `\.` `\$` `\\` `\n` `\t` `\r` | literales escapados |
| `[a-z]`, `[^…]` | rangos + escapes dentro de clase |
| `\d \w \s` / `\D \W \S` | semántica ASCII |
| `.` | cualquier byte excepto `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | codiciosos, sobre CUALQUIER átomo incl. grupos |
| `(…)` | capturas posicionales; los cuantificadores de grupo usan la captura de la última repetición |
| `a\|b` (nivel superior y agrupado) | alternancia de izquierda a derecha |
| `^` `$` | anclas |

El comparador utiliza retroceso (*backtracking*). Las repeticiones ambiguas pueden tomar tiempo exponencial respecto a la longitud de la entrada.

### Sintaxis de reemplazo {#replacement-syntax}

Ambos métodos de reemplazo leen `$0` como la coincidencia completa, `$1`, `$2` y los números siguientes como grupos de captura, y `$$` como un dólar literal. Consumen todos los dígitos decimales consecutivos en un número de grupo. Un grupo ausente o que no participó aporta una cadena vacía. Un dólar seguido de texto ordinario, como `$x`, permanece literal.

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
Etiquetas reconocidas (cada una se compila a una comprobación en tiempo de ejecución `validate_<tag>(literal_text)`;
entra en pánico ante `false`):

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
public fn validate_json(s: Text) -> Bool   // debe comenzar con { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // debe comenzar con SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (insensible a mayúsculas/minúsculas);
public fn validate_uri(s: Text)  -> Bool   // debe contener ://;
```

Estos validadores son comprobaciones de **forma estructural**, no analizadores completos —
rechazan entradas obviamente malformadas pero no garantizan la
validez sintáctica. Para una validación completa, pase el valor por un
analizador específico (`json.parse(&t)`, `sql.parse(&t)`, ...).

Las etiquetas desconocidas pasan a ser definidas por el usuario mediante `@meta_macro` — véase
[metaprogramación](/es/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Construcción incremental de texto sin asignaciones repetidas. Respaldado por un
único búfer `Text` creciente; O(1) amortizado por byte.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // añade '\n'

let s = b.build();                       // clona el búfer (el constructor es reutilizable)
let s2 = b.into_text();                  // consume el constructor
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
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

## Comparación con plegado de mayúsculas y minúsculas {#case-folded-comparison}

Plegado de mayúsculas y minúsculas para el subconjunto ASCII — coincide con la semántica documentada
de intercalación `NOCASE` de SQLite. Los bytes no ASCII pasan sin cambios; para el
plegado de mayúsculas y minúsculas Unicode completo (`CaseFolding.txt`, estado = C+S+T) incorpore
el paquete `cog.verum.collation-icu`.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Plegado
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// Comparación — no asigna; insensible a mayúsculas/minúsculas por byte
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Función | Comportamiento |
|---------|----------------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; identidad en otro caso |
| `fold_byte_ascii(b)` | Variante de byte — el llamador preverifica ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Minúsculas ASCII en toda la cadena; no ASCII intacto |
| `compare_ascii_nocase(a, b)` | `Ordering` — lexicográfico sobre bytes plegados |
| `equal_ascii_nocase(a, b)` | Igualdad booleana, con salida temprana |

Utilizado por `core.database.sqlite.native.l2_record.collation.NOCASE`,
que es la intercalación que el puerto nativo de SQLite expone de forma predeterminada.

---

## Representaciones numéricas de texto {#numeric-text-representations}

Cinco submódulos bajo `core.text.numeric` (véase [`core.text.numeric`](./decimal.md) para la referencia completa):

| Módulo | Tipo | Propósito |
|---|---|---|
| `decimal` | `Decimal` *(campos privados `coefficient`, `scale`)* | Precisión fija (escala 0..=18, coeficiente `Int` con signo de 64 bits). Códec `NUMERIC` de PG. Cargas financieras. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | Entero con signo de precisión arbitraria (fragmentos en base `10^9`, little-endian). |
| `bigdecimal` | `BigDecimal` *(campos privados `coefficient`, `scale`)* | Hermano de Decimal con coeficiente BigInt. Escala hasta 1024. |
| `rational` | `Rational` *(campos privados `numerator`, `denominator`)* | Aritmética racional exacta en forma canónica reducida (MCD euclidiano). |
| `modular` | (funciones libres) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

Cobertura de protocolos estándar en `core.text.numeric`:

- `Decimal` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` y `Ord`.
- `RoundingMode` implementa `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` y `Eq`.
- `BigInt`, `BigDecimal` y `Rational` implementan cada uno `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` y `Ord`.
- Los cinco tipos de error (`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) implementan `Clone`, `Display`, `Debug`, `PartialEq` y `Eq`.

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
La multiplicación es escolar O(N×M); la división usa el algoritmo D de Knuth.

### `BigDecimal` {#bigdecimal}

Misma superficie que `Decimal` pero con coeficiente BigInt. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Aritmética racional exacta. Siempre canónica (reducida por MCD). La API incluye
`add` / `sub` / `mul` / `div` / `reciprocal` además de `parse_rational`.

### `modular` {#modular}

Funciones libres de teoría de números sobre BigInt:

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
  un valor. Los valores más grandes utilizan un descriptor y almacenamiento de bytes. El almacenamiento nativo
  tiene una representación separada; ninguna de las dos disposiciones constituye una ABI portable a nivel de código fuente.
- **Decodificación UTF-8.** En caso de fallo, `from_utf8` devuelve un `Utf8Error` cuyo
  `valid_up_to()` indica la longitud en bytes del prefijo válido.
  `from_utf8_lossy` emite un U+FFFD por cada subparte maximal de una secuencia
  malformada. Por ejemplo, `E2 82 41` se decodifica como `�A`, y `FF FF` se decodifica como
  `��`. El método público `push_byte` espera que el llamador preserve UTF-8
  válido. Utilice una colección de bytes para entradas arbitrarias.
  [Estándar Unicode, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` frente a `Text`**: `&Text` es la forma prestada (económica de pasar);
  `Text` es en propiedad. Protocolos como `AsRef<Text>` permiten que la mayoría de las API acepten cualquiera de las dos.
- **Coste de concatenación**: `s + &t` asigna un nuevo `Text`. Para construcción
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

## Conformidad y limitaciones conocidas {#conformance-defects}

La suite `core-tests/text/` fija el contrato en cada submódulo:

| Submódulo | Estado | Suite de conformidad y notas actuales |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — la desambiguación de nombres con ámbito `mount` entre `core.text.ParseError` y `core.cli.error.ParseError` sigue limitada en código de usuario AOT. |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — la clasificación y codificación Unicode básicas pasan bajo el intérprete; algunas regresiones de casos límite siguen en seguimiento. |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — el plegado de mayúsculas/minúsculas solo ASCII (semántica `NOCASE` de SQLite; los bytes no ASCII pasan sin cambios) pasa bajo el intérprete. |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — la construcción incremental de texto pasa bajo el intérprete. |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — utiliza enlaces locales explícitos de desreferenciación para los auxiliares de formateo sobre `&Primitive` (véase más abajo). |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — la compilación, búsqueda, captura, división y reemplazo con expresiones regulares en Verum puro pasan bajo el intérprete. |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — los validadores estructurales para literales etiquetados JSON, SQL y URI pasan bajo el intérprete. |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — la negación aritmética y las operaciones dependientes siguen siendo parciales. |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — la aritmética de enteros de precisión arbitraria pasa bajo el intérprete. |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — los constructores y las guardas de signo pasan; la suma y la multiplicación siguen siendo parciales. |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — la aritmética racional reducida exacta pasa bajo el intérprete. |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — MCD, exponenciación/inverso/raíz cuadrada modulares, primalidad y TRC pasan bajo el intérprete. |

### Limitaciones clave del compilador y el tiempo de ejecución {#highest-leverage-open-defects}

Dos limitaciones a nivel de compilador afectan a quienes usan `core.text`:

| Área | Limitación actual |
|---|---|
| Resolución de nombres con ámbito `mount` en AOT | En compilaciones nativas AOT, un `ParseError` sin calificar en código de usuario puede colisionar entre `core.text.ParseError` y `core.cli.error.ParseError`; califique la ruta explícitamente cuando ambos módulos estén montados. |
| Desreferenciación automática en primitivas | Invocar un método con receptor por valor directamente sobre un parámetro `&Primitive` (`value.to_hex()`) puede pasar bits de referencia en lugar del escalar desreferenciado; `core.text.format` evita esto mediante enlaces locales de desreferenciación explícitos. |

#### Contrato de formateo {#formatting-contract}

Las funciones libres de la biblioteca estándar con forma `public fn f(value: &Primitive)`
que invocan un método con receptor por valor sobre `value` materializan la
desreferenciación mediante un enlace local:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // materializa en un registro Int nuevo
    v.to_hex()
}
```

Llamar a `value.to_hex()` directamente pasa el registro de referencia CBGR en
lugar del valor `Int` desreferenciado, y `(*value).to_hex()` se repliega de
nuevo a la misma forma de despacho en el intérprete. Materializar
`let v: Int = *value;` garantiza que el valor escalar se pase limpiamente (el
mismo patrón empleado por `format_lower_exp` y `format_upper_exp` mediante
`float_to_exp(*value, 6, false)`).

#### Contrato de despacho de métodos para primitivas {#architectural-rule-pinned-by-the-b-close}

Los tipos primitivos que comparten una clase subyacente NaN-boxed en tiempo de
ejecución (`Char → Int`, `Byte → Int`, `Float32 → Float`) requieren manejadores
explícitos de despacho de métodos para los métodos con argumento `&mut` cuyo
descenso `@intrinsic("...")` no se activa en sitios ordinarios de llamada de
método del usuario (como `ch.encode_utf8(...)`), ya que el despacho dinámico de
métodos se indexa por la clase en tiempo de ejecución del receptor.

## Véase también {#see-also}

- [`base`](/es/docs/stdlib/base) — protocolos `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/es/docs/stdlib/io) — `Read` / `Write` para E/S de texto en flujo.
- [`collections`](/es/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Lenguaje → tipos de refinamiento](/es/docs/language/refinement-types) — p. ej. `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
