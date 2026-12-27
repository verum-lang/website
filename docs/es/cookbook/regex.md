---
title: Coincidencia con expresiones regulares
description: Expresiones regulares con core.text.regex — coincidencia, búsqueda, capturas, reemplazo, división y sintaxis admitida.
locale: "es"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/es/docs/cookbook/regex"
---

# Regex {#regex}

Las expresiones regulares en Verum residen en `core.text.regex`. Construye un
patrón compilado con `Regex.new(pattern)`, que valida la sintaxis y compila una
sola vez un programa de coincidencia `RxProg` reutilizable, devolviendo
`Result<Regex, RegexError>`.

:::caution{title="Usa Regex.new en lugar de literales rx# en código ejecutable"}

El literal etiquetado `rx#"..."` supera la comprobación de tipos como `Regex`,
pero en tiempo de ejecución se reduce a una constante `Text` ordinaria en lugar
de invocar a `Regex.new`. Llamar a `.find` sobre un literal `rx#"..."` despacha
por tanto hacia `Text.find` (buscando el sujeto dentro del patrón) y `.is_match`
falla en tiempo de ejecución.

Construye siempre los patrones con `Regex.new` en código ejecutable:

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

Para la gramática léxica de los literales etiquetados, véase
[language/tagged-literals](/es/docs/language/tagged-literals#pattern-matching).
:::

## Inicio rápido {#quick-start}

Compila expresiones regulares con `Regex.new` y comprueba coincidencias frente
a cadenas de entrada:

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## Coincidencia básica {#basic-match}

`is_match` comprueba si el patrón coincide en cualquier posición del `Text` de
entrada. Ancla con `^` y `$` para exigir una coincidencia sobre la cadena
completa.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // true si la línea contiene "error"
    let _b = at_start.is_match(line.clone());  // true si la línea empieza por "error"
    let _c = at_end.is_match(line.clone());    // true si la línea termina en "error"
    Result.Ok(exact.is_match(line))            // true solo si la línea es igual a "error"
}
```

## Buscar — primera coincidencia {#find-first-match}

`find` devuelve `Maybe<Text>` con la primera subcadena coincidente, o
`Maybe.None` cuando no existe ninguna coincidencia:

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## Capturas {#captures}

`captures` ejecuta el patrón sobre `text` y devuelve `Maybe<List<Text>>` para
la primera coincidencia:

- `caps[0]` — la coincidencia completa.
- `caps[i]` (para `i >= 1`) — el *i*-ésimo grupo de captura posicional (base 1).
- Los grupos opcionales que no participan aparecen como valores `Text` vacíos (`""`).

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // p. ej. "2026"
        let month = caps[2];  // p. ej. "04"
        let day = caps[3];    // p. ej. "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## Capturas con nombre {#named-captures}

Los grupos de captura con nombre (`(?<name>...)` y `(?P<name>...)`) son
rechazados por el analizador de patrones. El motor admite únicamente grupos de
captura posicionales, con el grupo `0` como la coincidencia completa y `1..N`
como grupos entre paréntesis leídos por índice desde el `List<Text>` devuelto
por `captures`.

## Iterar sobre todas las coincidencias {#iterate-all-matches}

`find_all` recorre de forma inmediata toda la entrada y devuelve cada
coincidencia no solapada como un `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` expone nueve métodos: `new`, `is_match`, `find`, `find_all`,
`captures`, `replace`, `replace_all`, `split` y `as_str`. Tanto `find_all`
como `split` asignan un `List<Text>` de forma inmediata, y `captures` devuelve
los grupos solo para la primera coincidencia. Para extraer los grupos de
captura de cada coincidencia, ejecuta `find_all` y llama a `captures` sobre
cada subcadena coincidente.

## Reemplazar {#replace}

`replace` reescribe la primera coincidencia y `replace_all` reescribe todas las
coincidencias no solapadas. Ambos aceptan un `Text` de reemplazo que admite
retrorreferencias posicionales de captura indexadas desde 1 (`$1`, `$2`, ...):

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### Lógica de reemplazo personalizada {#custom-replacement-logic}

`Regex` proporciona únicamente reemplazo basado en cadenas (`replace` y
`replace_all`); no existe una retrollamada de reemplazo basada en clausuras.
Para reescrituras calculadas por coincidencia, itera sobre las coincidencias
devueltas por `find_all` (o `captures`) y ensambla la cadena de salida en
código Verum.

## Dividir {#split}

`split` divide la entrada en cada coincidencia y devuelve un `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## Validación de cadenas de entrada {#validating-input-strings}

`Text.matches` itera sobre apariciones literales de `Text` en lugar de evaluar
un predicado de expresión regular, y la comprobación de refinamientos en tiempo
de compilación no descarga llamadas arbitrarias a funciones en tiempo de
ejecución dentro de predicados. Valida las cadenas estructuradas en las
fronteras del programa construyendo un `Regex` con `Regex.new` y comprobando
`is_match`:

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## Sintaxis de patrones y modificadores admitidos {#supported-pattern-syntax-and-flags}

El analizador de patrones de `core.text.regex_engine` acepta:

- Literales y literales escapados (`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- Clases de caracteres `[a-z]` y clases negadas `[^...]` con rangos y escapes
  dentro de clase.
- Clases abreviadas ASCII `\d`, `\w`, `\s` y sus negaciones `\D`, `\W`, `\S`.
- `.` que coincide con cualquier byte excepto `\n`.
- Cuantificadores codiciosos `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` sobre
  cualquier átomo, incluidos los grupos de captura (con semántica de captura de
  última repetición y protección contra repeticiones de longitud cero).
- Alternancia `|` en el nivel superior y dentro de grupos (primera coincidencia
  por la izquierda).
- Anclas de línea `^` y `$`.
- Grupos de captura posicionales `(...)`.

Las construcciones mal formadas o no admitidas devuelven `Result.Err(RegexError)`
indicando el desplazamiento en bytes donde se detuvo el análisis.

:::caution{title="Los modificadores en línea no están admitidos"}

Las directivas de modificadores en línea (`(?i)`, `(?m)`, `(?s)`, `(?x)`,
`(?-u)`) son rechazadas por `Regex.new`:

| Patrón | Resultado |
|---|---|
| `(?i)hello` | `Result.Err` (rechazado) |
| `(?m)^start` | `Result.Err` (rechazado) |
| `(?s).` | `Result.Err` (rechazado) |
| `(?x)a b` | `Result.Err` (rechazado) |
| `(?-u)\d+` | `Result.Err` (rechazado) |
| `hello` | `Result.Ok` (coincide) |

Para coincidencias sin distinción entre mayúsculas y minúsculas, normaliza el
uso de mayúsculas/minúsculas de la entrada antes de comparar o enumera las
alternativas en una clase de caracteres como `[Hh]ello`.
:::

## Soporte Unicode {#unicode-support}

El motor de expresiones regulares en Verum puro está **orientado a bytes** y
sus clases abreviadas (`\d`, `\w`, `\s`, `\D`, `\W`, `\S`) son **únicamente
ASCII**. Las clases de propiedades Unicode (`\p{...}`, `\P{...}`) son
rechazadas por `Regex.new`, y `.` coincide con cualquier byte individual
distinto de `\n`.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

Para coincidencias no ASCII, compara literales explícitos o
normaliza/clasifica los caracteres antes de invocar al motor de expresiones
regulares.

## Grupos sin captura {#non-capturing-groups}

Los grupos sin captura `(?:...)` son rechazados por el analizador de patrones.
Utiliza grupos entre paréntesis ordinarios `(...)` para agrupar alternancias o
cuantificadores cuando no necesites el valor capturado:

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## Lookaround {#lookaround}

Las aserciones de búsqueda hacia delante y hacia atrás (`(?=...)`, `(?!...)`,
`(?<=...)`, `(?<!...)`) son rechazadas por `Regex.new`. Expresa el contexto
circundante como parte de la coincidencia y extrae el grupo de captura interno,
o divide la comprobación en dos coincidencias.

## Notas de rendimiento {#performance-notes}

- **Compilación única en `Regex.new`.** `Regex.new` analiza el patrón una sola
  vez en un programa interno `RxProg`; cada método toma prestado `&self.program`
  sin volver a analizar. Construye los valores `Regex` una sola vez y
  reutilízalos en búsquedas repetidas.
- **Complejidad de retroceso (*backtracking*).** El motor es un comparador con
  retroceso cuyo tiempo en el peor caso es exponencial en patrones con
  cuantificadores anidados o ambiguos. Evita ejecutar patrones no confiables o
  cuantificadores anidados sobre entradas no confiables.
- **Coincidencia ASCII orientada a bytes.** Las clases abreviadas coinciden con
  rangos de bytes ASCII.
- **Prefiere operaciones literales de `Text`.** Al comprobar una subcadena o
  prefijo fijos, prefiere `Text.contains`, `Text.starts_with` o `Text.ends_with`
  frente a construir una expresión regular.

## Problemas frecuentes {#pitfalls}

### Escape de metacaracteres {#metacharacter-escaping}

Dentro de los literales de cadena ordinarios (`"..."`), las barras invertidas
siguen las reglas de escape de cadenas, de modo que los escapes de expresiones
regulares requieren barras invertidas duplicadas (`"\\d+"`, `"\\s+"`, `"\\."`).

### Anclaje {#anchoring}

- `Regex.new("\\d+")` coincide con dígitos **en cualquier parte** de la cadena.
- `Regex.new("^\\d+$")` coincide **solo** cuando toda la cadena está formada por dígitos.
- `Regex.new("^\\d+")` coincide solo cuando aparecen dígitos al principio.

### Formatos estructurados {#structured-formats}

No analices HTML, JSON ni SQL anidados con expresiones regulares. Utiliza
analizadores dedicados o los decodificadores estructurados de la biblioteca
estándar para gramáticas recursivas.

### Cuantificadores codiciosos {#greedy-quantifiers}

Los cuantificadores (`*`, `+`, `?`, `{m,n}`) son codiciosos — `"<.+>"` coincide
desde el primer `<` hasta el último `>` en `"<a><b>"`. Restringe en su lugar la
clase de caracteres, por ejemplo `"<[^>]+>"`.

## Véase también {#see-also}

- **[language/tagged-literals](/es/docs/language/tagged-literals)** — sintaxis
  léxica de los literales etiquetados, incluido `rx#`.
- **[`stdlib/text`](/es/docs/stdlib/text)** — operaciones de `Text` y `Regex`.
- **[Validación](/es/docs/cookbook/validation)** — patrones de validación en
  fronteras.
- **[Patrones de refinamiento](/es/docs/cookbook/refinements)** — tipos de
  refinamiento para valores de dominio validados.
