---
sidebar_position: 27
title: DSL de pruebas
description: Teoremas, lemas, tácticas y pruebas calculacionales en Verum.
locale: "es"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/es/docs/language/proof-dsl"
---

# El DSL de pruebas {#the-proof-dsl}

El DSL de pruebas de Verum es la superficie a nivel de lenguaje para la
verificación formal más allá de los tipos de refinamiento y las cláusulas
`ensures`. Permite enunciar y demostrar teoremas directamente en el código
fuente, escribir tácticas personalizadas y extraer certificados verificables
por máquina.

Esta página documenta la sintaxis y la semántica de `theorem`, `lemma`,
`axiom`, `corollary`, `tactic`, `calc` y las pruebas estructuradas
(`have`/`show`). Para el catálogo de tácticas, véase
**[reference/tactics](/es/docs/reference/tactics)**. Para saber cómo elige
el motor un backend, véase
**[verification/smt-routing](/es/docs/verification/smt-routing)**.

:::caution{title="El cuerpo de una tactic se analiza sintácticamente, pero no se comprueba"}

La resolución de nombres y la comprobación de tipos no entran en el cuerpo de una
`tactic`. Las mismas dos líneas se rechazan dentro de `fn` y se aceptan
dentro de `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // aceptado, rc=0
    let best: Int = "not an int";                 // aceptado, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Solo se detectan errores sintácticos: el analizador sintáctico sí entra en el
cuerpo. Por lo tanto, un `verum check` limpio sobre un archivo que contiene una
táctica no dice nada sobre a qué hace referencia su cuerpo ni sobre si sus tipos
concuerdan. Lea los cuerpos de esta página como ilustraciones de la forma, y no
espere ayuda del compilador al escribir los suyos.

:::

## Inicio rápido {#quick-start}

Enuncia un `theorem` y un `lemma` descargados automáticamente con
`proof by auto`, junto con una función ejecutable `fn main()` que comprueba
las identidades sobre enteros concretos:

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## Cinco formas de declaración {#five-declaration-forms}

### `theorem` — la forma canónica {#theorem-the-canonical-form}

Un teorema es una proposición con nombre acompañada de una prueba.

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- La lista de parámetros proporciona las variables cuantificadas universalmente.
- `requires` / `ensures` establecen las precondiciones y postcondiciones.
- Si tras una o varias cláusulas `ensures` aparece `: P`, la demostración debe establecer cada postcondición y `P` bajo las mismas hipótesis.
- El cuerpo `proof` es el término de prueba: una expresión de táctica, un
  término explícito o un bloque estructurado.

### `lemma` — resultados auxiliares {#lemma-auxiliary-results}

Sintácticamente idéntico a `theorem`; pensado para auxiliares usados únicamente
dentro de otras pruebas. Los lemas participan en la búsqueda de tácticas
(`auto`, `blast`, `smt`) cuando su nombre está en el ámbito.

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — suposiciones no demostradas {#axiom-unproven-assumptions}

Un `axiom` enuncia una proposición sin prueba. El compilador lo acepta;
la estrategia de verificación **certified** se niega a terminar sobre una prueba
que dependa transitivamente de axiomas (de modo que el uso de axiomas sea visible
y auditado).

El cuerpo de un axioma es su proposición afirmada, cuantificada universalmente
sobre los parámetros. `ensures` es la forma canónica de escribirlo:

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  Y  0 + a == a  Y  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

Semántica:

| Cláusulas presentes             | Proposición afirmada                   |
|---------------------------------|----------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                          |
| `requires R` + `ensures E`      | `R → E`                                |
| `requires R₁, …, Rₖ` (heredado) | `R₁ ∧ … ∧ Rₖ` (tratado como ensures)   |
| Ninguna                         | `true`                                 |

Úselo con moderación: cada axioma es una brecha en el modelo de confianza.

#### Axiomas a nivel de protocolo {#protocol-level-axioms}

Los axiomas pueden residir dentro del cuerpo de un protocolo. Pasan a formar
parte de la **teoría** del protocolo: cada bloque `implement` de ese protocolo
lleva una obligación de prueba para cada axioma, haciendo cumplir la
lectura de teoría de modelos del protocolo:

> Un bloque `implement P for T` **es** un modelo de la teoría `P` sii
> cada axioma de `P` se cumple sobre las operaciones concretas de `T`.

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

Durante la verificación, cada bloque `implement P for T` instancia cada axioma
de `P` sobre las operaciones concretas de `T` y los comprueba con cierre seguro
(*fail-closed*):

- Las cláusulas explícitas `proof <name> by <tactic>;` dentro del bloque
  `implement` deben coincidir con un axioma declarado de `P` (los nombres
  desconocidos se rechazan) y cerrar cada subobjetivo sin `admit`/`sorry` no
  permitidos.
- Los axiomas de protocolo sin una cláusula `proof` explícita se descargan
  automáticamente mediante el backend de verificación (`auto`), refutando con
  un contraejemplo las implementaciones que violen las leyes en lugar de
  aceptarlas silenciosamente.

### `corollary` — consecuencias {#corollary-consequences}

Un corolario enuncia una consecuencia como una proposición o postcondición
explícita. Su prueba usa los mismos mecanismos comprobados que un teorema o
lema; el nombre por sí solo no introduce suposiciones ni dependencia de otra
declaración.

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — estrategias de prueba personalizadas {#tactic-custom-proof-strategies}

Una táctica definida por el usuario compone tácticas existentes en otras nuevas:

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

Las tácticas con nombre pueden aparecer en posiciones `by` en cualquier parte:

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

Las tácticas son **genéricas**, **tipadas** y **estructuradas**. Una sola
declaración de táctica puede:

- abrir variables de tipo — `tactic category_law<C>() { … }`,
  invocada con `category_law<F.Source>()`;
- aceptar parámetros tipados con valores por defecto — `oracle(goal: Prop, confidence: Float = 0.9)`;
- usar `let`, `match`, `if`/`else` y `fail` dentro del cuerpo para
  composición monádica y búsqueda de pruebas dirigida por patrones.

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle no es una metafunción registrada del compilador"}

Cada `@name(...)` en posición de expresión se comprueba frente a la autoridad
única `verum_ast::meta_fn::REGISTRY` antes de la inferencia de tipos. Dado que
`@llm_oracle` no es ni una metafunción registrada del compilador ni una
declaración `meta` en ámbito, llamarla en código comprobado se rechaza de
inmediato con

    error<E0410>: unknown meta-function `@llm_oracle`

en lugar de tiparse como `Unit` o reducirse a `nil` (las llamadas a una
declaración `meta` local no expandida se rechazan de forma similar con
`error<E0441>`). Dentro de un cuerpo de `tactic`, la comprobación de tipos no
entra en el cuerpo (como se señaló anteriormente), por lo que allí solo se aplica
la advertencia `E0410` del analizador sintáctico. En `core/math/tactics.vr`,
`tactic oracle` lleva `@verify(formal)` (no una compuerta de característica
`@cfg`) como táctica plantilla. Lea el bloque anterior como la forma prevista
de una táctica oráculo y no como código ejecutable.
:::

Véase **[reference/tactics — Tácticas definidas por el usuario](/es/docs/reference/tactics#user-defined-tactics)**
para la gramática completa, la tabla de clases de parámetros y la referencia de
combinadores.

## Tres formas de cuerpo de prueba {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

La forma compacta. La expresión de táctica puede ser una sola táctica, una
secuencia (`t1; t2`) o cualquier combinador.

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

Un método estructurado `proof by induction`, `proof by cases` o
`proof by contradiction` es dueño de sus pruebas de rama. Seguir un método así
con más tácticas se rechaza: ninguna táctica posterior puede descartarse.
Coloque la evidencia de cada rama dentro del método. Las tácticas de eliminación
con nombre sin bloque de casos, como `induction path; exact(base)`, siguen
siendo secuencias de tácticas ordinarias; el soporte depende del backend de
pruebas seleccionado.

La sintaxis de prueba se comprueba sin descartar la evidencia proporcionada. La
inducción fuerte y la inducción bien fundada conservan sus identidades de método
distintas; la inducción bien fundada requiere su relación `ordered_by`. El
backend de tácticas heredado rechaza ambos métodos sin evidencia comprobada de
eliminador y de buena fundación; no los sustituye por inducción ordinaria. Los
nombres de método desconocidos se rechazan. También se rechazan
los cuerpos de método o de término anidados usados como pasos de prueba
estructurados individuales, los modificadores `using` y los bloques de
configuración de tácticas no soportados. Use parámetros de teorema tipados
ordinarios para hipótesis con nombre y enuncie explícitamente la conclusión de
un corolario; `verum_fast_parser` rechaza las cláusulas heredadas `given` y
`from` (que solo permanecen en producciones más antiguas de `grammar/verum.ebnf`)
y acepta `proof by cases on <expr> { case ... }`.

Las anotaciones de tipo en enlaces `let` de pruebas estructuradas se conservan
en el árbol sintáctico. La conservación es independiente de la verificación: el
backend de tácticas heredado rechaza definiciones locales, extracción de testigos
existenciales y operaciones de enlace por patrones porque no comprueba su
ámbito, tipado ni buena definición. No debe convertir un valor calculado en
una proposición asumida ni introducir una ecuación sobre un nombre libre
existente. Los [perfiles de prueba en código fuente](../tooling/proof-repl.md)
especifican las formas que producen certificados comprobados.

### `proof = term` {#proof-term}

Un término de prueba: una expresión explícita del tipo de la proposición. Se
usa cuando ya se dispone de un testigo constructivo.

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

Los términos de prueba interoperan con tipos dependientes: el cuerpo es una
expresión ordinaria a nivel de tipos.

### Pruebas estructuradas — `proof { ... }` {#structured-proofs-proof}

Pruebas legibles paso a paso que dan nombre a los hechos intermedios.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` comprueba una proposición intermedia antes de añadirla
  al contexto. Omitir la justificación no concede una hipótesis de inducción.
- `show prop by ...` comprueba una proposición enunciada; la prueba envolvente
  también debe cerrar su propia conclusión.
- Una táctica desnuda se comprueba contra el objetivo activo real. Un fallo es
  un error, incluso cuando otra táctica pudiera demostrar el teorema.
- `obtain` se analiza sintácticamente, y el backend heredado lo rechaza porque la
  introducción de testigos con ámbito no está comprobada.

### Cobertura de casos y obligaciones de inducción {#case-coverage-and-induction-obligations}

Los casos con guarda primero demuestran que sus guardas cubren el contexto
original y luego comprueban la conclusión original bajo cada guarda. Las
guardas de patrón y las guardas `where` se conjuntan. Se permiten guardas
solapadas; la falta de cobertura no.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

Para el backend de tácticas heredado, la inducción sobre enteros usa tres
obligaciones: cero, un paso sucesor no negativo y un paso predecesor no
positivo. Para un teorema `H(n) → P(n)`, la hipótesis de paso es `H(n) → P(n)`;
la precondición se comprueba en el objetivo real del paso. Esto cubre todo el
dominio matemático de los enteros, incluidos los valores negativos. No establece
correspondencia con aritmética de máquina de ancho fijo.

Las obligaciones de inducción generadas aceptan ramas comodín en orden. Los
patrones de constructor con nombre requieren evidencia de correspondencia tipada
y son rechazados por este backend. Véase [la referencia de tácticas](/es/docs/reference/tactics#induction-target)
para un ejemplo completo. El backend heredado informa descarga por táctica/SMT,
no un certificado de núcleo nativo reproducido. Los perfiles de prueba en
código fuente conservan sus fragmentos soportados por separado y sus requisitos
de reproducción independiente.

## Pruebas calculacionales — `calc` {#calculational-proofs-calc}

Cadena de relaciones, cada una justificada, útil para la manipulación algebraica:

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

La relación puede ser cualquiera de `==`, `!=`, `<`, `<=`, `>`, `>=`. La
justificación de cada paso alimenta la táctica o el lema indicado.

## Combinadores de tácticas {#tactic-combinators}

La gramática de tácticas admite cinco combinadores que permiten construir
estrategias más amplias:

| Combinador                           | Significado                                                           |
|--------------------------------------|-----------------------------------------------------------------------|
| `t1 ; t2`                            | Aplicar `t1`, luego `t2` sobre los objetivos restantes.               |
| `try { t } else { t2 }`              | Ejecutar `t`; en caso de fallo, recurrir a `t2`.                      |
| `try { t }`                          | Ejecutar `t`; en caso de fallo, no hacer nada.                        |
| `repeat { t }`                       | Aplicar `t` hasta que falle, o `repeat(n) { t }` para forma acotada.  |
| `first { t1 ; t2 ; t3 }`             | Aplicar la primera `t*` que tenga éxito.                              |
| `all_goals { t }`                    | Aplicar `t` a todos los objetivos abiertos.                           |
| `focus(i) { t }`                     | Aplicar `t` únicamente al *i*-ésimo objetivo abierto.                 |

Ejemplo:

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## Catálogo de tácticas integradas {#built-in-tactic-catalogue}

Un resumen conciso — véase [reference/tactics](/es/docs/reference/tactics)
para signaturas y contraejemplos.

| Grupo          | Tácticas                                                                |
|----------------|-------------------------------------------------------------------------|
| Triviales      | `trivial`, `assumption`, `contradiction`                                |
| Introducción   | `intro`, `intros`, `exact`, `apply`                                     |
| Simplificación | `simp`, `unfold`, `rewrite`                                             |
| Aritmética     | `omega` (Presburger), `ring` (anillos conmutativos), `field`            |
| Estructurales  | `induction`, `cases`, `blast`                                           |
| Automatización | `auto`, `smt`                                                           |
| Cúbicas        | `cubical`                                                               |
| Categorías     | `category_simp`, `category_law`, `descent_check`                        |

`auto` es el caballo de batalla: compone `simp`, `assumption` y una
búsqueda acotada sobre hipótesis y lemas en el ámbito.

`smt` despacha al motor SMT con el backend que gane en el
**enrutador de capacidades** — véase
[verification/smt-routing](/es/docs/verification/smt-routing).

## Interacción con `@verify` {#interaction-with-verify}

Una función con `@verify(formal)` y una cláusula `ensures` equivale
a generar un teorema anónimo en la frontera de la función:

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

es, para el verificador, lo mismo que:

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

Cuando `@verify(formal)` falla, puede descender a la forma explícita `theorem`,
escribir una prueba estructurada y diagnosticar por qué `auto` no pudo cerrar
el objetivo.

### Ubicación de `@verify` en teoremas {#verify-placement-on-theorems}

Además de la ubicación como atributo de declaración antes de `theorem`, un
atributo también puede situarse **entre la lista de parámetros y las cláusulas
de contrato**: esta es la grafía que usa la biblioteca estándar de HoTT / ∞-topos:

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

Este ejemplo proviene del interior del módulo de convolución de Day. Su
contrato comprueba que intercambiar los prehazes preserva el identificador
de la categoría base almacenado.

El analizador sintáctico adjunta los atributos `@attr(args)` en posición
intermedia a la lista de atributos de la declaración junto con los atributos
iniciales, de modo que la admisión de verificación respeta el régimen
solicitado de manera idéntica en ambas ubicaciones
(`formal | certified | runtime`).

## Cuantificadores {#quantifiers}

Las expresiones cuantificadoras pueden aparecer en cualquier lugar donde se
espere una expresión: en especificaciones, refinamientos y argumentos de táctica.

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

Son enunciados descargados por el solucionador. Una premisa existencial aporta
únicamente sus restricciones declaradas: la existencia de un testigo no negativo
no implica la existencia de un testigo por debajo de una cota superior arbitraria.
Los cuantificadores tipados o con guarda tampoco pueden borrarse cuando un backend
instancia un lema.

Véase [Cuantificadores](/es/docs/language/quantifiers) para la gramática completa.

## Límites de confianza y certificados {#trust-boundaries-and-certificates}

Una anotación de verificación solicita un modo; no es evidencia de que una prueba
haya sido comprobada. La descarga mediante solucionador, la comprobación nativa
de pruebas, la traducción externa y la correspondencia con el código ejecutable
tienen límites de confianza distintos.

Los [perfiles nativos en código fuente](/es/docs/tooling/native-proof-replay)
comprueban los juicios de código fuente soportados usando ambos algoritmos de
comprobación nativos. El perfil lógico preserva los tipos dependientes y las
pruebas de identidad; el perfil de funciones finitas conecta cuerpos de función
soportados, llamadas auxiliares y contratos. Cada perfil tiene límites de
admisión explícitos. La sintaxis no soportada y los recursos agotados no cuentan
como enunciados demostrados. La reproducción independiente en Lean ofrece una
comprobación separada de los certificados soportados, no una prueba de todo el
compilador en Rust.

El exportador del proyecto rechaza objetivos de prueba externos porque no
conserva enunciados de código fuente completos y tipados. No existe ningún
atajo de certificado soportado mediante `verum check --export-proofs`. Los
componentes de renderizado conservados preservan los argumentos explícitos
soportados y rechazan los cuerpos de prueba cuyas proposiciones, enlaces o
instanciaciones genéricas no pueden traducir. Un respaldo alternativo o un
andamiaje inacabado no constituye un certificado. Véase
[Exportación de pruebas](/es/docs/verification/proof-export) para el significado
de los artefactos y las condiciones requeridas para los objetivos de prueba
externos.

## Véase también {#see-also}

- **[reference/tactics](/es/docs/reference/tactics)** — catálogo de tácticas.
- **[verification/gradual-verification](/es/docs/verification/gradual-verification)** — la escalera completa.
- **[verification/smt-routing](/es/docs/verification/smt-routing)** — cómo se eligen los adaptadores de solucionador.
- **[verification/proofs](/es/docs/verification/proofs)** — un tutorial práctico.
- **[verification/cubical-hott](/es/docs/verification/cubical-hott)** — tácticas
  cúbicas y tipos de camino.
- **[language/quantifiers](/es/docs/language/quantifiers)** — `forall`, `exists`.
