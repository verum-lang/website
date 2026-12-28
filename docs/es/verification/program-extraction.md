---
sidebar_position: 14
title: Extracción de programas
description: "Elevación Curry-Howard de pruebas constructivas a código ejecutable (Verum / OCaml / Lean / Coq), con envoltorios de enlace nativo mediante realize=."
locale: "es"
canonicalId: "verification/program-extraction"
canonicalSha256: "2464196067b288f7"
slug: "/es/docs/verification/program-extraction"
---

# Extracción de programas {#program-extraction}

`verum extract` recorre cada marcador `@extract` / `@extract_witness` / `@extract_contract` en su proyecto y emite el **contenido computacional** de cada declaración marcada como código ejecutable del lenguaje destino. Es el complemento operativo de `verum export` (que exporta `typed-ir` y `owl2-fs`, mientras rechaza formatos de certificados de asistentes de pruebas externos con código de salida `106`; véase [Exportación de pruebas](./proof-export.md)).

## Inicio rápido {#quick-start}

Extraiga código ejecutable directamente a partir de una función pura verificada formalmente
cuyas obligaciones de prueba se borran en tiempo de ejecución:

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. Fundamento teórico: la correspondencia de Curry-Howard {#1-theoretical-underpinning-the-curry-howard-correspondence}

La identificación fundacional de la teoría de tipos entre *pruebas* y *programas* es lo que da sentido a la extracción:

```text
                Lado lógico                        Lado computacional
      ----------------------------       ------------------------------
      Proposición         A              Tipo                      A
      Prueba de A         a : A          Término de tipo A         a : A
      Implicación         A → B          Tipo función              A → B
      Conjunción          A ∧ B          Tipo producto             A × B
      Disyunción          A ∨ B          Tipo suma                 A + B
      Cuant. universal    ∀ x:A. P(x)    Función dependiente  Π x:A. P(x)
      Cuant. existencial  ∃ x:A. P(x)    Par dependiente      Σ x:A. P(x)
      Negación            ¬A             Función a ⊥               A → Empty
      Igualdad (HoTT)     a = b          Tipo camino          Path<A>(a,b)
      Refinamiento        {x:A | P(x)}   Sigma sobre Bool     Σ x:A. P(x)
```

Una prueba de `∀x. ∃y. P(x, y)` es, por tanto, una función que, dado cualquier `x`, produce tanto un `y` como la evidencia de que `P(x, y)` se cumple. El *contenido computacional* es la propia función `λ x → y`; todo lo demás es evidencia del verificador.

`verum extract` etiqueta el tipo de extracción en el comentario de cabecera emitido (`@extract` / `@extract_witness` / `@extract_contract`) y emite un andamiaje para el destino que elija. (En el emisor actual, los tres marcadores utilizan la misma reducción de cuerpo `emit_scaffold` y no sintetizan aserciones de contrato en tiempo de ejecución para `@extract_contract` ni extraen un cuerpo de prueba para `@extract_witness`.)

### Por qué esto importa en la práctica {#why-this-matters-in-practice}

- El código que llega a producción *ya fue demostrado correcto* en el verificador de Verum. La extracción no es un paso de prueba separado: es la proyección del término verificado sobre una superficie ejecutable.
- El código extraído no depende de Verum en tiempo de ejecución; puede enviarlo a cualquier entorno que compile OCaml / Lean / Coq o que ejecute Verum directamente.
- La superficie de errores se reduce al *reductor (lowerer)*, al *compilador destino* y al *entorno de ejecución*, ninguno de los cuales está en la TCB de pruebas.

## 2. Los tres modos de extracción {#2-the-three-extraction-modes}

| Marcador | Qué se emite | Uso típico |
|----------|--------------|------------|
| `@extract` | cuerpo de la declaración (núcleo puro reducido o andamiaje) | algoritmos concretos con pre/postcondiciones verificadas |
| `@extract_witness` | expresión de proposición de la declaración (etiquetada como `@extract_witness` en la cabecera) | especificaciones constructivas de existencia |
| `@extract_contract` | cuerpo de la declaración etiquetado como `@extract_contract` en la cabecera (la síntesis de aserciones de contrato en tiempo de ejecución aún no se emite) | declaraciones de frontera marcadas para preservación de contratos |

Cada marcador acepta:

- Un **destino** posicional opcional: `verum` (predeterminado), `ocaml`, `lean` o `coq`.
- Una palabra clave opcional **`realize="<fn_name>"`** que delega en una función nativa escrita a mano en lugar de sintetizar el cuerpo.

Una misma declaración puede llevar múltiples marcadores `@extract`; todos los destinos escriben en un único directorio de salida plano (`extracted/<decl>.<ext>`).

### 2.1 `@extract`: extracción del cuerpo completo {#2-1-extract-full-body-extraction}

Úselo cuando la función o el teorema tenga un contenido computacional significativo que desee como código ejecutable:

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

Tras `verum extract`, `extracted/factorial.vr` emite el andamiaje del destino Verum. Para destinos distintos de Verum (`ocaml`, `lean`, `coq`), `emit_scaffold` emite actualmente andamiajes unitarios sin argumentos (`let factorial () = …`, `def factorial : Unit := …`, `Definition factorial := … .`) sin reducir listas de parámetros ni tipos de retorno, por lo que las declaraciones parametrizadas requieren conectar los parámetros antes de compilar bajo `dune`, `lake` o `coqc`.

### 2.2 `@extract_witness`: extracción solo de testigos {#2-2-extractwitness-witness-only-extraction}

Úselo para marcar teoremas constructivos para extracción de testigos. En el emisor actual, `collect_extract_requests` reduce la expresión `proposition` del teorema a un andamiaje sin argumentos etiquetado con `@extract_witness` en lugar de sintetizar un testigo ejecutable a partir del cuerpo `proof`:

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

### 2.3 `@extract_contract`: extracción con preservación de contratos {#2-3-extractcontract-contract-preserving-extraction}

Marca una declaración cuyo refinamiento está pensado para comprobarse en una frontera FFI o menos tipada:

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

En el emisor actual (`emit_scaffold`), `@extract_contract` registra el tipo de marcador en el comentario de cabecera del archivo y emite el mismo andamiaje de cuerpo reducido que `@extract` — la inyección automática de aserciones en tiempo de ejecución aún no se genera.

## 3. Destinos y convenciones por destino {#3-targets-and-per-target-conventions}

| Destino | Extensión | Comentario | Sintaxis de bloque | Forma del módulo |
|---------|-----------|------------|--------------------|------------------|
| `verum` | `.vr` | `//` | `{ … }` | reverificar con `verum check` |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

Las rutas de salida apuntan por defecto a `<project>/extracted/<decl-name>.<ext>`; puede sobrescribirlas con `--output <dir>`.

### 3.1 Matriz de cobertura {#3-1-coverage-matrix}

Los reductores (lowerers) de OCaml / Lean / Coq son de *cobertura parcial por diseño*: traducen de manera idiomática el núcleo puramente funcional y recurren a un andamiaje de comentarios de metadatos para formas fuera de su vocabulario. El destino `verum` es estructural (signatura + cuerpo literal) y cubre todo lo que `verum check` acepta.

| Constructor | Verum | OCaml | Lean 4 | Coq |
|-------------|:-----:|:-----:|:------:|:---:|
| Literales (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| Variables / rutas | ✓ | ✓ (transformados) | ✓ | ✓ |
| Operadores binarios (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| Comparación (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| Bit a bit (&, \|, ^, <<, >>) | ✓ | `land` / `lor` / etc. | `&&&` / `\|\|\|` | ✗ (solo prefijo) |
| Lógicos && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| Concatenación `++` | ✓ | `@` | `++` | `++` |
| Unario `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| Llamadas a función | ✓ | ✓ | ✓ | ✓ |
| Llamadas a método `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| Acceso a campo `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| Tubería `\|>` | ✓ | ✓ (nativa) | ✓ (nativa) | `(f x)` (reescritura) |
| Tuplas `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| TupleIndex `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| Indexación `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (requiere valor por defecto) |
| NullCoalesce `a ?? b` | ✓ | match sobre Option | match sobre `some` | match sobre `Some` |
| Expresiones match | ✓ | ✓ | ✓ | ✓ |
| Clausuras `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Guardas en brazos de match | ✓ | ✗ | ✗ | ✗ |
| Clausuras con `async` / `move` / context | ✓ | ✗ | ✗ | ✗ |
| Métodos genéricos con `<T>` | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| Mutación, async, await | ✓ | ✗ | ✗ | ✗ |
| Patrones de registro / slice / rango | ✓ | ✗ | ✗ | ✗ |

Cuando una subforma no está soportada, el reductor devuelve `None` y el emisor recurre a un comentario de metadatos que contiene el código fuente Verum original para su traducción manual:

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

Esto mantiene el archivo estructuralmente bien formado (compila como un stub) sin emitir código incorrecto en silencio.

### 3.2 Transformación de identificadores {#3-2-identifier-mangling}

OCaml tiene reglas de identificadores más estrictas que Verum:

- Los identificadores de Verum son alfanuméricos + guion bajo — ya son válidos en OCaml.
- Los nombres de Verum que comienzan con un dígito reciben el prefijo `_` (p. ej., `1foo` → `_1foo`).
- Los caracteres no alfanuméricos en nombres definidos por el usuario se asignan a `_` (p. ej., `plus.comm` → `plus_comm`).
- Los nombres de enlaces OCaml de nivel superior (`mangle_ocaml_ident`) anteponen `_` a los nombres que comienzan con una mayúscula ASCII y convierten la letra inicial a minúscula (p. ej., `Foo` → `_foo`), mientras que `ocaml_lower::mangle_ident` a nivel de expresión preserva los constructores de variante en mayúscula.

Los emisores de Lean y Coq no transforman identificadores.

### 3.3 Escapado de cadenas {#3-3-string-escaping}

Se respetan las convenciones de comillas y escape de cada destino:

| Destino | `"` | `\` | salto de línea | no ASCII |
|---------|-----|-----|----------------|----------|
| OCaml   | `\"` | `\\` | `\n` | paso directo (UTF-8) |
| Lean    | `\"` | `\\` | `\n` | paso directo (UTF-8) |
| Coq     | `""` | paso directo | paso directo | paso directo |

## 4. La directiva `realize="<fn_name>"` {#4-the-realize-directive}

`realize=` cortocircuita la ruta de síntesis de cuerpo: en lugar de reducir el término de prueba, el emisor genera un envoltorio ligero que delega en la función nativa nombrada. La signatura verificada de superficie se preserva; el cuerpo se convierte en una única llamada de delegación.

Este es el patrón canónico para enlazar una especificación verificada con una intrínseca del entorno de ejecución, un envoltorio de llamada al sistema externa o una primitiva SIMD/ensamblador escrita a mano —sin perder los tipos comprobados por pruebas en la frontera.

### 4.1 Cuándo usarla {#4-1-when-to-use-it}

- La prueba captura el *contrato* de una primitiva que ya existe en otro entorno de ejecución (libc, OpenSSL, una intrínseca de hardware).
- El cuerpo en Verum es un marcador de posición o pseudocódigo que no constituye la ruta de ejecución prevista.
- Desea que el verificador haga cumplir un refinamiento en el sitio de llamada, pero el cómputo real debe llegar a una implementación ajustada manualmente.

### 4.2 Formas de envoltorio por destino {#4-2-per-target-wrapper-shapes}

| Destino | Envoltorio |
|---------|------------|
| Verum   | `@extracted public fn name(...) { native_fn() }` |
| OCaml   | `let name () = native_fn ()` |
| Lean    | `def name : Unit := native_fn ()` |
| Coq     | `Definition name := native_fn tt.` |

### 4.3 Ejemplo práctico: enlace `realize` nativo {#4-3-worked-example-x25519-binding}

```verum
// Enlace `@extract(ocaml, realize = ...)` ilustrativo para un envoltorio de
// multiplicación escalar X25519 (en la stdlib, `core/security/ecc/x25519.vr`
// enlaza directamente mediante `@intrinsic("verum.x25519.scalar_mult")` en
// lugar de `@extract`). Pasar `ocaml` explícitamente selecciona la salida `.ml`;
// omitir el destino usa `verum` (`.vr`) por defecto.

@extract(ocaml, realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // El cuerpo es un marcador de posición — el enlace realize toma el control
    // en tiempo de extracción. El verificador sigue comprobando los tipos de
    // la superficie, de modo que los llamadores obtienen la signatura verificada
    // sin pagar el coste de la versión de referencia en Verum.
    ...
}
```

Tras `verum extract`, la salida en OCaml es:

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(ocaml)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

Puede combinar un destino explícito con `realize=`:

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 Múltiples destinos, un único enlace {#4-4-multiple-targets-one-binding}

Apile marcadores `@extract` para distribuir un único enlace `realize` entre familias de destinos:

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. Flujo de trabajo de CLI: `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| Argumento | Significado |
|-----------|-------------|
| (sin argumentos) | recorre cada `.vr` bajo el directorio del manifiesto |
| `<file.vr>` | explora solo el archivo indicado |
| `--output <dir>` | escribe en `<dir>/` (por defecto `extracted/`) |

Códigos de salida:

- `0` — se ejecutó hasta completarse (incluso cuando no se encuentran marcadores o cuando archivos individuales no analizables se cuentan como `skipped`).
- distinto de cero — error de E/S o error estricto de argumentos de CLI.

`discover_vr_files` recorre el árbol del proyecto mediante `walkdir::WalkDir` (en orden del sistema de archivos, sin ordenar) y escribe un archivo por cada declaración extraída en `<output>/<decl>.<ext>`.

## 6. Pista de auditoría y frontera de confianza {#6-audit-trail-and-trusted-boundary}

Cada archivo emitido lleva una cabecera que indica:

1. El tipo de extracción (`@extract` / `@extract_witness` / `@extract_contract`).
2. El destino.
3. El archivo `.vr` de origen del cual proviene la declaración.
4. Si está activo un enlace `realize=` y el nombre de la función nativa enlazada.
5. Si la reducción del cuerpo tuvo éxito o recurrió al andamiaje de comentario de metadatos.

Estas cinco líneas son estables, legibles por máquina y están pensadas para poder buscarlas con `grep` por auditores aguas abajo:

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

Los enlaces realize forman parte de la frontera de confianza: el verificador demostró la *superficie*, no la implementación nativa. Rastréelos explícitamente en su auditoría de cadena de suministro.

## 7. Comparación: extract frente a export {#7-comparison-extract-vs-export}

| Eje | `verum extract` | `verum export` |
|-----|-----------------|----------------|
| Salida | código ejecutable / andamiajes | IR tipado con versión (`typed-ir`) u ontología en sintaxis funcional OWL 2 (`owl2-fs`) |
| Destino predeterminado | Verum (reverificable) | ninguno (debe pasar `--to`) |
| Destinos soportados | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs` (los formatos de asistentes de pruebas externos `dedukti`, `coq`, `lean`, `agda`, `metamath` se rechazan con código de salida `106` antes de escribir) |
| Controlador por decl. | atributos tipados `@extract*` | un único archivo verificado (`typed-ir`) o atributos `@owl2_*` del proyecto (`owl2-fs`) |
| Ruta de salida predeterminada | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) o `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| Soporte de `realize=` | sí | no |

Use `verum extract` cuando quiera **código ejecutable** derivado de
declaraciones verificadas. Use `verum export --to typed-ir` o
`--to owl2-fs` para artefactos de AST tipado u ontología OWL 2; para
certificados de prueba nativos verificados (`verum-native/1` / `.vproof`),
véase [Exportación de pruebas](./proof-export.md) y
[Reproducción nativa de pruebas](../tooling/native-proof-replay.md).

## 8. Patrones y recetas comunes {#8-common-patterns-and-recipes}

### 8.1 Extracción multidestino {#8-1-multi-target-extraction}

Emita la misma definición verificada en múltiples lenguajes destino apilando marcadores `@extract`:

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

Canalización de CI (tras conectar las signaturas de parámetros en cualquier andamiaje unitario distinto de Verum):

```bash
verum extract --output build/extracted
verum check build/extracted/safe_div.vr
```

### 8.2 Marcado de exportaciones FFI con `@extract_contract` {#82-refinement-preserving-ffi-export}

Etiquete las declaraciones de frontera con `@extract_contract` para que la revisión y las herramientas aguas abajo sepan que el refinamiento es portador de contrato (recordando que el `emit_scaffold` actual registra `@extract_contract` en el comentario de cabecera sin sintetizar aún aserciones en tiempo de ejecución):

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

### 8.3 Especificación verificada, implementación ajustada manualmente {#8-3-verified-spec-hand-tuned-implementation}

Fije una superficie verificada a una rutina ajustada manualmente sin perder la signatura comprobada por pruebas:

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // El cuerpo en Verum demuestra la postcondición; el enlace realize
    // enruta las llamadas en tiempo de ejecución hacia la primitiva SIMD.
    ...
}
```

### 8.4 Extracción selectiva {#8-4-selective-extraction}

Recorra solo un archivo:

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

Útil para ciclos internos rápidos de CI donde recorrer todo el proyecto resulta excesivo.

## 9. Errores comunes {#9-common-pitfalls}

- **El respaldo del reductor no es un fallo.** Un andamiaje de comentario de metadatos en la salida de OCaml/Lean/Coq significa que la construcción salió del subconjunto de cobertura parcial; la fuente Verum verificada se preserva en el comentario. Tradúzcala manualmente o quédese con el destino Verum.
- **`realize=` omite por completo la reducción del cuerpo.** Si establece `realize="..."`, el cuerpo se reemplaza incondicionalmente por el envoltorio de delegación: nunca se consulta al reductor. Úselo cuando desee explícitamente *ese* enlace.
- **La sintaxis destino es idiomática por destino, no Verum literal.** `Eq` se reduce a `=` en OCaml, `==` en Lean (igualdad decidible en tiempo de ejecución), `=?` en Coq (igualdad booleana de mathcomp). Lea la tabla de cobertura en §3.1 antes de depender de una superficie específica.
- **Identificadores transformados (solo OCaml).** La salida de OCaml de nivel superior transforma `plus.comm` en `plus_comm` y `Foo` con mayúscula inicial en `_foo`. Los emisores de Lean y Coq preservan literalmente los nombres de identificadores de Verum sin transformación.
- **Las guardas de match se omiten.** Un brazo de `match` con una guarda `when` devuelve `None` desde el reductor (respaldo elegante). Reestructúrelo como `if` anidados dentro del cuerpo para que el reductor parcial pueda manejarlo.

## 10. Véase también {#10-see-also}

- **[Referencia → Registro de atributos](/es/docs/reference/attribute-registry#program-extraction)** — tabla completa de atributos.
- **[Referencia → Comandos de CLI](/es/docs/reference/cli-commands#verum-extract-file-output-dir)** — referencia de indicadores.
- **[Verificación → Exportación de pruebas](/es/docs/verification/proof-export)** — exportación de *certificados de prueba* (en lugar de contenido de programa).
- **[Verificación → Flujo de trabajo de CLI](/es/docs/verification/cli-workflow)** — superficie completa de CLI de verificación.
- **[Lenguaje → Atributos](/es/docs/language/attributes)** — guía de uso de atributos.
