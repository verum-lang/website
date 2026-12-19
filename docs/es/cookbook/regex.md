---
title: Coincidencia con expresiones regulares
description: Expresiones regulares comprobadas en tiempo de compilación — coincidencia, capturas, reemplazo, iteración, modificadores y Unicode.
locale: "es"
canonicalId: "cookbook/regex"
canonicalSha256: "b86931339ec79336"
slug: "/es/docs/cookbook/regex"
---

# Regex {#regex}

:::danger{title="rx#&quot;...&quot; no funciona actualmente — usa Regex.new"}

Comprobado con ambas grafías del mismo patrón en un único programa:

```verum
Regex.new("abc")?.find("xabcy")     // Some(abc)   correcto
rx#"abc".find("xabcy")              // None        INCORRECTO y silencioso
rx#"abc".is_match("xabcy")          // fallo: desreferenciación de puntero nulo
```

El literal pasa el comprobador de tipos como un `Regex`, pero en tiempo
de ejecución es un simple `Text`, de modo que `.find` se resuelve a
`Text.find` y busca el PATRÓN dentro del SUJETO. La pista reveladora es
que intercambiar ambos hace que «funcione»: `rx#"xabcy".find("abc")`
responde `Some(1)`, idéntico byte a byte a `"xabcy".find("abc")` sobre
una cadena ordinaria.

**Es silencioso en la llamada habitual.** Un patrón probado contra una
entrada que NO debería coincidir devuelve la respuesta correcta por la
razón equivocada; el fallo solo aparece con entradas que sí deberían
coincidir.

Hasta que se corrija, construye las expresiones regulares mediante el
constructor, que devuelve un `Result`:

```verum
mount core.text.regex.{Regex};

match Regex.new("^[^@\s]+@[^@\s]+\.[^@\s]+$") {
    Result.Ok(rx)  => { if rx.is_match(input) { print("valid"); } }
    Result.Err(e)  => { print("bad pattern"); }
}
```

Cada bloque `rx#` de esta página está escrito en la sintaxis prevista y
se conserva como tal; léelos como la forma que persigue la API y recurre
a `Regex.new` en el código que ejecutes.
:::

Se pretende que todas las expresiones regulares en Verum vivan detrás
del literal etiquetado `rx#`, que valida el patrón en **tiempo de
compilación**. Una expresión regular inválida es un error de compilación,
no una excepción en tiempo de ejecución.

Para la gramática léxica completa de `rx#"..."`, véase
[language/tagged-literals](/es/docs/language/tagged-literals#pattern-matching).

## Coincidencia básica {#basic-match}

```verum
let email = rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$";

if email.is_match(input) {
    print("valid");
}
```

`matches` comprueba si la entrada **completa** satisface el patrón
(equivalente a una coincidencia anclada). Para una coincidencia parcial,
usa `is_match`.

```verum
rx#"error".is_match(line)           // true si la línea contiene "error"
rx#"^error".is_match(line)          // solo si la línea empieza por "error"
rx#"error$".is_match(line)          // solo si la línea termina en "error"
```

## Buscar — primera coincidencia {#find-first-match}

```verum
let date = rx#"(\d{4})-(\d{2})-(\d{2})";

if let Maybe.Some(m) = date.find(&text) {
    print(f"match at {m.start()}..{m.end()}: {m.as_str()}");
}
```

`find` devuelve `Maybe<Match>`; `Match` contiene:

- `.start() -> Int` — desplazamiento en bytes del inicio de la coincidencia.
- `.end() -> Int` — desplazamiento en bytes tras la coincidencia.
- `.as_str() -> &Text` — la subcadena coincidente.
- `.range() -> Range<Int>` — atajo para `start()..end()`.

## Capturas {#captures}

```verum
if let Maybe.Some(caps) = date.captures(&"Event on 2026-04-15 today") {
    let year  = caps.get(1).unwrap().as_str();      // "2026"
    let month = caps.get(2).unwrap().as_str();      // "04"
    let day   = caps.get(3).unwrap().as_str();      // "15"
}
```

Grupos numerados:

- `caps.get(0)` — la coincidencia completa.
- `caps.get(n)` — el *n*-ésimo grupo de captura (base 1).
- `caps.len()` — número de grupos + 1 (por la coincidencia completa).

## Capturas con nombre {#named-captures}

:::danger{title="No aceptado por el analizador sintáctico — usa grupos posicionales"}

Tanto `(?P<name>...)` como `(?<name>...)` se rechazan en tiempo de
compilación, mientras que `([0-9]{4})` sí se acepta. El motor declara
únicamente grupos de captura posicionales, con el grupo 0 como la
coincidencia completa.

```verum
// previsto, y rechazado actualmente
let pat = rx#"(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})";

// aceptado
let pat = rx#"(\d{4})-(\d{2})-(\d{2})";
```

`captures` devuelve los grupos en orden, así que léelos por posición.
:::

## Iterar sobre todas las coincidencias {#iterate-all-matches}

```verum
// `find_all` devuelve un `List<Text>` de forma INMEDIATA — no existe
// `find_iter`, y las coincidencias ya son Text, así que no hay `.as_str()`.
let tokens = rx#"\w+";
for m in tokens.find_all(text) {
    print(f"token: {m}");
}

// `captures` devuelve `Maybe<List<Text>>` solo para la PRIMERA coincidencia —
// el grupo 0 es la coincidencia completa, 1.. son los grupos. No existe
// `captures_iter` ni un objeto `Captures` con `.get(i)`.
let pairs = rx#"(\w+)\s*=\s*(\w+)";
match pairs.captures(config) {
    Maybe.Some(caps) => apply(caps[1], caps[2]),
    Maybe.None       => {}
}
```

:::caution{title="Ninguno es perezoso, y no existe captura de todas las coincidencias"}

`Regex` ofrece `as_str` / `captures` / `find` / `find_all` / `is_match` /
`new` / `replace` / `replace_all` / `split`. `find_all` construye todo el
`List<Text>` antes de regresar, así que sobre una entrada grande asigna
todas las coincidencias tanto si las consumes como si no — esta sección
afirmaba anteriormente que ambas formas eran perezosas, lo cual era una
promesa de rendimiento sobre métodos que no existen.

Para recorrer las capturas de TODAS las coincidencias, actualmente
debes iterar tú mismo: `find_all` para los textos coincidentes y luego
`captures` sobre cada uno.

:::

## Reemplazar {#replace}

```verum
// Reemplazar la primera aparición:
let first = rx#"\bfoo\b".replace(&s, "bar");

// Reemplazar todas:
let all = rx#"\bfoo\b".replace_all(&s, "bar");

// Referencias a grupos en el reemplazo (numerados):
let reformat = rx#"(\d{4})-(\d{2})-(\d{2})".replace_all(&text, "$3/$2/$1");

// Grupos con nombre en el reemplazo:
let rewritten = rx#"(?<year>\d{4})-(?<month>\d{2})"
    .replace_all(&text, "${month}-${year}");
```

### Reemplazar con una función {#replace-with-a-function}

Para aplicar lógica en el reemplazo:

```verum
let censored = rx#"\b\w{8,}\b".replace_all_with(&text, |m| {
    m.as_str().chars().map(|_| '*').collect<Text>()
});
```

La clausura recibe cada `Match` y devuelve el `Text` de reemplazo.

## Dividir {#split}

```verum
let sep = rx#"[\s,]+";
let tokens: List<Text> = sep
    .split(&text)
    .filter(|s| !s.is_empty())
    .map(|s| s.to_text())
    .collect();
```

`split` devuelve un iterador de subcadenas separadas por la expresión
regular.

### Dividir con un límite {#split-with-a-limit}

```verum
let first_three: List<Text> = sep.splitn(&text, 3).collect();
// Como máximo 3 elementos; el resto del texto queda en el último.
```

## Como predicado de tipo {#as-a-type-predicate}

Esta es la forma que persigue el diseño, y se escribe aquí como tal:

```verum
type Email  is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type UUIDv4 is Text { self.matches(rx#"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$") };
type Slug   is Text { self.matches(rx#"^[a-z0-9]+(-[a-z0-9]+)*$") };
type Phone  is Text { self.matches(rx#"^\+?\d[\d\s-]{7,}$") };
```

:::warning{title="Nada de eso se aplica hoy en día, aunque esta página solía afirmar que sí"}

Comprobado por tres razones independientes, cualquiera de las cuales es
suficiente:

* `Text.matches(&self, pattern: &Text) -> TextMatches` recibe un **`Text`**
  y devuelve un **iterador**, no un `Bool`. No es un predicado ni recibe
  una expresión regular.
* `rx#"..."` es un `Text` en tiempo de ejecución (véase el recuadro al
  principio), por lo que el argumento tampoco es una expresión regular.
* Un predicado de refinamiento que LLAMA a una función no es decidido por
  el solucionador — compila con un `W0500` indicando que la restricción
  no se hace cumplir. Esa advertencia es la señal honesta; el tipo sigue
  admitiendo cualquier valor.

La línea `Slug` anterior también perdió su `(?:`: los grupos sin captura
son rechazados por el analizador sintáctico del motor. Un grupo `(`
ordinario cumple la misma función aquí y sí se acepta.

Comprueba la primera razón por ti mismo — la declaración indica qué
recibe y qué devuelve:

```bash
grep -n 'public fn matches' core/text/text.vr
```

Valida en código hasta que esto llegue — construye la expresión regular
con `Regex.new` y comprueba su `is_match` en la frontera por donde el
valor entra en tu programa.
:::

## Modificadores {#flags}

:::danger{title="El motor no acepta ningún modificador en línea"}

Todos estos son RECHAZADOS por el analizador de patrones — comprobado
mediante `Regex.new`, con un patrón sin modificadores como control:

| escrito | veredicto |
|---|---|
| `(?i)hello` | rechazado en compilación |
| `(?m)^start` | rechazado en compilación |
| `(?s).` | rechazado en compilación |
| `(?x)…` | rechazado en compilación |
| `(?-u)\d+` | rechazado en compilación |
| `hello` (control) | coincide |

Ejecútalo tú mismo — el control de la última fila es lo que separa «el
modificador no está soportado» de «el arnés está roto»:

```verum
mount core.text.regex.{Regex};

fn probe(pat: Text, subj: Text) {
    match Regex.new(pat) {
        Result.Ok(r)  => { print(f"{pat} -> {r.is_match(subj)}"); }
        Result.Err(_) => { print(f"{pat} -> rejected at compile"); }
    }
}

fn main() {
    probe("(?i)hello", "HELLO");
    probe("hello", "hello");       // el control
}
```

Los grupos sin captura `(?:…)` también se rechazan; un grupo simple
`(…)` se acepta y hace el mismo trabajo cuando no necesitas la captura.

Lo que el motor sí soporta, según su propia declaración: literales y
literales escapados, clases de caracteres con rangos y negación, los
cuantificadores codiciosos `*` `+` `?` `{m}` `{m,}` `{m,n}` sobre
cualquier átomo incluidos grupos, alternancia `|` en el nivel superior y
dentro de grupos, las anclas `^` y `$`, y grupos de captura
posicionales. `\d` `\w` `\s` y sus negaciones son **ASCII**, y `.`
coincide con cualquier byte excepto un salto de línea.

Para ignorar mayúsculas y minúsculas, convierte el sujeto a minúsculas
antes de comprobar la coincidencia o escribe las alternativas en la
clase: `[Hh]ello`.
:::

## Soporte Unicode {#unicode-support}

:::danger{title="No hay soporte — el motor está orientado a bytes y sus clases son ASCII"}

Esta sección solía afirmar lo contrario.

```verum
Regex.new("\\w+")?.is_match("привет")   // false
Regex.new("\\w+")?.is_match("abc")      // true   — el control
Regex.new("\\p{L}+")                    // rechazado en compilación
```

`\d` `\w` `\s` y sus negaciones son ASCII; `.` coincide con cualquier byte
excepto un salto de línea. Todas las formas `\p{...}` / `\P{...}` son
rechazadas por el analizador sintáctico, al igual que `(?-u)` — no
existe ningún modo Unicode que desactivar.

Haz coincidir texto no ASCII escribiendo explícitamente los bytes o los
caracteres deseados en una clase, o filtrando la entrada antes de que
llegue a la expresión regular.
:::

## Grupos sin captura {#non-capturing-groups}

:::danger{title="(?:...) es rechazado por el analizador sintáctico"}

`(?:abc)+` se rechaza en tiempo de compilación, mientras que `(abc)+` sí
se acepta. Cuando no necesites la captura, usa un grupo ordinario e
ignóralo — la alternancia y el cuantificador se comportan igual.

```verum
// previsto, y rechazado actualmente
let words = rx#"(?:word1|word2|word3)";

// aceptado
let words = rx#"(word1|word2|word3)";
```
:::

## Lookaround {#lookaround}

:::danger{title="No se acepta ningún lookaround, y la afirmación de linealidad también era incorrecta"}

`(?=...)`, `(?!...)`, `(?<=...)` y `(?<!...)` se rechazan todos en tiempo
de compilación.

Esta sección también afirmaba que el lookaround «mantiene el motor lineal
(de clase RE2) — no es posible ningún backtracking catastrófico». La
propia declaración del motor dice lo contrario: es un motor con
retroceso cuyo peor caso es exponencial, como todo motor de
backtracking. Trata en consecuencia cualquier patrón que ejecutes sobre
entradas no confiables.

Ambas mitades se comprueban con un comando cada una:

```bash
# el veredicto del analizador — ejecuta la sonda del recuadro Modificadores con "foo(?=bar)"
# las propias palabras del motor sobre su complejidad:
grep -n 'backtrack' core/text/regex_engine.vr
```

Expresa el contexto circundante como parte de la coincidencia y
recórtalo después, o divide la decisión en dos coincidencias.
:::

## Sustitución en un constructor {#substitution-in-a-builder}

:::caution{title="El reemplazo mediante clausura no está disponible"}
No existe `RegexReplaceBuilder`, ni `with_closure` ni `replace_all_with`.
`Regex` ofrece dos reemplazos y ambos reciben una **cadena** de
reemplazo:

```verum
rx.replace(text, replacement)        // primera coincidencia
rx.replace_all(text, replacement)    // todas las coincidencias
```

Para un cálculo por coincidencia, itera tú mismo sobre las
coincidencias y construye la salida — el motor no volverá a llamar a tu
código.
:::

Útil para transformaciones de mayúsculas/minúsculas, marcado circundante
o reescrituras sensibles al contexto.

## Notas de rendimiento {#performance-notes}

Comprobado frente a la propia declaración del motor y frente a
`core/text/regex.vr`. Tres de las cinco afirmaciones que antes contenía
esta sección eran erróneas, y las tres estaban equivocadas en la
dirección que perjudicaría al lector.

- **La compilación ocurre en cada llamada, no una sola vez.** Cada
  método pasa el patrón en bruto al motor, que lo vuelve a analizar.
  Asociar la expresión regular a un `const` o a un `static` guarda el
  patrón, no un programa compilado — esta sección solía recomendar eso
  como optimización y no aporta nada.
- **Es un motor de BACKTRACKING, no RE2.** El motor declara «peor caso
  exponencial como todo backtracker»; el corpus de conformidad y los
  patrones de validación habituales son aproximadamente lineales, lo que
  no constituye una garantía. **No ejecutes un patrón procedente de una
  fuente no confiable y ten cuidado con cuantificadores anidados sobre
  entradas no confiables.**
- **ASCII, no Unicode.** Véase la sección de soporte Unicode más arriba.
- **Prefiere coincidencias literales**: si solo necesitas «contiene» o
  «empieza por», usa `Text.contains` / `Text.starts_with`. Ese consejo
  se mantiene; la cifra «10× más rápido» que aparecía al lado se retira,
  porque nada en el repositorio la mide.

## Problemas frecuentes {#pitfalls}

### Escape de metacaracteres {#metacharacter-escaping}

En multilínea en bruto (`rx#"""..."""`), no hace falta duplicar las barras
invertidas:

```verum
rx#"""\d+"""                   // coincide con uno o más dígitos
rx#"\d+"                        // lo mismo, en una sola línea
```

En `rx#"..."` con comillas simples, las barras invertidas escapan según
las reglas normales de cadena, de modo que `\\d+` pasa a ser `\d+` tras
procesar los escapes. Prefiere las comillas triples para patrones
complejos.

### Anclaje {#anchoring}

- `rx#"\d+"` — coincide **en cualquier parte** donde aparezcan dígitos.
- `rx#"^\d+$"` — coincide **solo** si toda la cadena son dígitos.
- `rx#"^\d+"` — coincide solo si aparecen dígitos al principio.

Usa `matches()` para toda la cadena y `is_match()` para cualquier
posición.

### No uses expresiones regulares para analizar HTML/JSON/SQL {#don-t-use-regex-for-html-json-sql-parsing}

Usa en su lugar los literales etiquetados (`html#`, `json#`, `sql#`) —
analizan con gramáticas reales, manejan correctamente el anidamiento y
los comentarios y ofrecen acceso tipado. Las expresiones regulares son
para patrones verdaderamente regulares.

### `\b` es consciente de Unicode {#b-is-unicode-aware}

Por defecto `\b` usa límites de palabra Unicode; esto es más lento que
solo ASCII. Usa `(?-u)\b` si sabes que tu entrada es ASCII.

### Codicioso por defecto {#greedy-by-default}

`rx#"<.+>"` coincide con *tanto como sea posible* — en `<a><b>` coincide
con toda la cadena. Usa `<.+?>` para coincidencia no codiciosa, o
`<[^>]+>` para exclusión por clase de caracteres.

## Véase también {#see-also}

- **[language/tagged-literals](/es/docs/language/tagged-literals)** —
  la familia `rx#`.
- **[`stdlib/text`](/es/docs/stdlib/text)** — `Regex`, `Match`,
  `Captures`, `RegexBuilder`.
- **[Validación](/es/docs/cookbook/validation)** — validación basada en
  refinamientos que incrusta comprobaciones con expresiones regulares.
- **[Patrones de refinamiento](/es/docs/cookbook/refinements)** —
  expresiones regulares en refinamientos.
