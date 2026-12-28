---
sidebar_position: 10
title: Catálogo de tácticas
description: "Cada táctica integrada — firmas, semántica y cuándo recurrir a cada una."
locale: "es"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/es/docs/reference/tactics"
---

# Catálogo de tácticas {#tactic-catalogue}

Las tácticas son los verbos del DSL de pruebas de Verum. Una táctica transforma un estado
de prueba — cero o más metas abiertas, cada una con un contexto de hipótesis —
en un nuevo estado de prueba. Un `proof by T` tiene éxito cuando `T` lleva el
estado de prueba a cero metas.

Esta página es la referencia de todas las tácticas **integradas**. Para la sintaxis
del DSL, véase [DSL de pruebas](/es/docs/language/proof-dsl).

Gramática:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## Inicio rápido {#quick-start}

Descargue identidades aritméticas automáticamente usando `proof by auto` dentro
de declaraciones `theorem` junto con una función ejecutable `fn main()`:

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## Tácticas triviales {#trivial-tactics}

### `trivial` {#trivial}

Resuelve metas que son definicionalmente verdaderas: `true`, `0 <= 0`,
`forall x: Unit. x == ()` e igualdades reflexivas simples.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

Cierra una meta si es **exactamente** una de las hipótesis actuales.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

Cierra cualquier meta si las hipótesis incluyen una contradicción lógica
(p. ej., `h: False`, o `a > b` junto con `a <= b`).

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## Tácticas de introducción {#introduction-tactics}

### `intro` {#intro}

Introduce una variable o hipótesis desde la meta:

- `forall x: T. P(x)` → `P(x)` con `x: T` en contexto.
- `P -> Q` → la meta pasa a ser `Q` con `h: P` en contexto.

```text
// Meta: forall n: Int. n == n
proof {
    intro n;
    // Ahora: n: Int, meta: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

Repite `intro` hasta que la meta ya no sea un `forall` ni una
implicación. Un movimiento inicial habitual.

### `exact(term)` {#exact-term}

Proporciona el término de prueba exacto — se usa cuando el invocador tiene un testigo.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

Aplica un lema o hipótesis. Empareja la meta con la conclusión del
lema; las premisas restantes pasan a ser nuevas submetas. El backend de tácticas
sustituye los mismos argumentos inferidos en la conclusión y en cada premisa.
Solo pueden inferirse parámetros de lema declarados; los nombres de funciones y predicados
permanecen fijos. Los argumentos explícitos conservan su estructura de expresión y deben
coincidir con la aridad declarada. No pueden reemplazarse por valores inferidos diferentes
para hacer encajar una meta. Los cuantificadores existenciales no son parámetros de lema
instanciables universalmente.

```text
// Meta: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## Tácticas de simplificación {#simplification-tactics}

### `simp` {#simp}

Simplificador basado en reescritura. Aplica el conjunto integrado de lemas de
simplificación y las igualdades en alcance hasta alcanzar un punto fijo.

```text
proof by simp
```

`simp` es lo primero que conviene probar para identidades algebraicas, contenedores
triviales y lemas de la biblioteca estándar.

Verum no tiene sintaxis de llamada con argumentos nombrados; para suministrar
lemas adicionales a la simplificación, use `simp_with([lemma1, lemma2])`. El backend
de tácticas rechaza `simp at hypothesis` hasta que pueda comprobar la
transformación de esa hipótesis en particular; no sustituye el despliegue ni la
simplificación de la meta por la operación solicitada.

### `unfold(name)` {#unfold-name}

Expande una definición un paso. Útil cuando `simp` se niega por
opacidad:

```text
proof {
    unfold is_sorted;          // expande el predicado
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

Reescribe la meta de izquierda a derecha mediante la igualdad dada (`rewrite` o su
alias corto `rw`). Para la reescritura de derecha a izquierda (inversa), coloque `<`
antes del término de igualdad (`rewrite < eq`). Una cláusula opcional `at hyp` apunta
a una hipótesis donde lo soporte el backend de pruebas:

```text
proof {
    rewrite add_comm(a, b);    // reemplaza `a + b` por `b + a`
    rewrite < add_zero(a);     // sentido inverso
    simp
}
```

## Tácticas aritméticas {#arithmetic-tactics}

### `omega` {#omega}

Procedimiento de decisión para **aritmética de Presburger** — aritmética lineal
entera con +, −, multiplicación por constante, <, ≤, =, ≠ y cuantificadores.

Resuelve:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

**No** resuelve metas no lineales (`a * b == b * a` puede fallar,
`a * a >= 0` falla). Use `ring` para esas.

### `ring` {#ring}

Decide igualdades en anillos conmutativos — identidades polinomiales en
`Int`, `Float`, `Rational` y anillos definidos por el usuario.

```verum
proof by ring          // para (a + b)² = a² + 2ab + b²
```

### `field` {#field}

Como `ring`, pero sobre cuerpos — permite la división entre distinto de cero. Requiere
hipótesis de que los denominadores son distintos de cero.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## Tácticas estructurales {#structural-tactics}

### `induction(target)` {#induction-target}

El backend heredado de tácticas admite inducción sobre enteros con signo. Crea
obligaciones en cero, en `k + 1` para `k` no negativo y en `k - 1` para
`k` no positivo. Las precondiciones del teorema se sustituyen en cada objetivo;
no se conceden en un predecesor no relacionado.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

Cada obligación generada necesita una rama. Las pruebas escritas en ramas se verifican
independientemente de si la meta original es automáticamente decidible o no. Un `have` debe
demostrarse a partir del contexto generado real; no puede inventar una hipótesis de
inducción. Los patrones de constructor nombrados, la inducción estructural general, la inducción
fuerte y la inducción bien fundada requieren eliminadores tipados verificados que
este backend aún no proporciona, y son explícitamente rechazados.

### `cases(target)` {#cases-target}

Una táctica nombrada puede dividir un parámetro booleano o una hipótesis disyuntiva.
Los casos estructurados usan patrones literales sin vinculaciones o predicados explícitos.
Deben demostrar cobertura de guardas y establecer la conclusión original en
cada rama. Los patrones de vinculación y de constructor requieren evidencia tipada de
correspondencia por separado.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

Búsqueda estructural intensiva — intenta `intro`s, `cases`, `simp`,
`assumption` y un conjunto acotado de aplicaciones de lemas. Ideal cuando
`auto` no es lo bastante potente pero la meta sigue siendo proposicional o
simplemente cuantificada.

## Automatización {#automation}

### `auto` {#auto}

El caballo de batalla. Compone `intros`, `simp`, `assumption`, `omega` y una
búsqueda acotada sobre los lemas en alcance. Es el valor por defecto cuando una función
`@verify(formal)` no especifica ninguna táctica.

`auto` no toma **ningún parámetro** — `tactic auto() { auto }`. No existe ningún
ajuste `depth`, `lemmas` ni `timeout` que pasar, y no existe en absoluto ninguna forma de llamada
con argumentos nombrados en el lenguaje: `arg_list` en `grammar/verum.ebnf` es
una lista de expresiones, por lo que `auto(depth = 8)` analiza `depth = 8` como una
asignación y falla con `unbound variable: depth`.

La forma en que la biblioteca varía una táctica es mediante una **táctica separada**, no mediante
un paquete de opciones — `simp()` junto a `simp_with(lemmas)`, `intro()` junto a
`intro_as(name)`, `destruct(var)` junto a `destruct_as(...)`. Para incorporar
lemas adicionales a una búsqueda, nómbrenlos:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

Entrega la meta a la capa SMT — un único adaptador o un portafolio,
seleccionado por el enrutador. Véase
[verification/smt-routing](/es/docs/verification/smt-routing).

```text
proof by smt
```

`smt` tampoco toma parámetros — `tactic smt() { smt }`. El backend,
la lógica y el tiempo límite son decisión del enrutador, no un argumento de llamada; véase
[verification/smt-routing](/es/docs/verification/smt-routing) para saber qué
lo dirige.

## Teoría de tipos cúbica {#cubical-type-theory}

### `cubical` {#cubical}

Resuelve igualdades mediante razonamiento cúbico: `transport`, `hcomp` y
leyes de coherencia en la teoría de tipos cúbica. Requerida para pruebas que involucran
caminos `HottPath<T>(a, b)`.

Véase [verification/cubical-hott](/es/docs/verification/cubical-hott).

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## Teoría de categorías {#category-theory}

### `category_simp` {#categorysimp}

Simplifica diagramas conmutativos e identidades categóricas. Conoce
`id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, leyes de funtores, leyes de mónadas
y leyes de adjunciones.

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

Declarada en `core.math.tactics` como `tactic category_law<C: Category>()`
(sin parámetro de valor). Se despacha automáticamente sobre la meta
categórica — aplicando leyes de identidad, asociatividad y de funtor/mónada
sin tomar un argumento con el nombre de la ley.

### `descent_check` {#descentcheck}

Verifica que una construcción sobre una categoría de recubrimientos sea coherente — se usa
en contextos de verificación de teoría de haces y teoría de esquemas.


## Combinadores {#combinators}

### `;`  (secuenciación) {#sequencing}

Ejecuta tácticas en orden. Modismo habitual:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

Si `t` falla (deja las metas sin cambios o produce error), ejecuta `t2` en su lugar.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

Forma abreviada de `try { t } else { trivial }` — nunca falla, incluso si `t`
no hizo nada.

### `repeat { t }` y `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` aplica `t` hasta que deje de progresar
(`TacticExpr::Repeat(Heap<TacticExpr>)`). La forma acotada
`repeat(n) { t }` está reservada en `grammar/verum.ebnf` y aún no es
aceptada por `verum_fast_parser` ni por el evaluador de tácticas.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

Prueba cada `t_i` en orden; el primero que tiene éxito gana. Si todos
fallan, `first` falla.

```text
proof by first {
    omega ;         // económico, a menudo funciona
    ring ;
    smt             // último recurso pesado
}
```

### `all_goals { t }` {#allgoals-t}

Aplica `t` a cada submeta generada por la táctica anterior:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

La forma no indexada implementada aplica `t` a la meta activa. La selección
indexada sobre una pila de metas explícita no está soportada por esta superficie de
tácticas; no dependa de `focus(i)` para seleccionar una rama. Use cuerpos de casos
explícitos verificados cuando las ramas necesiten evidencia diferente.

## Tácticas definidas por el usuario {#user-defined-tactics}

:::caution{title="Un cuerpo tactic se analiza sintácticamente pero no se verifica"}

La resolución de nombres y la verificación de tipos no entran en un
cuerpo `tactic`. Las mismas dos líneas se rechazan dentro de `fn` y se aceptan
dentro de `tactic`:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

Solo se detectan daños sintácticos — el analizador sintáctico sí entra en el cuerpo. Por ello, un
`verum check` limpio sobre un archivo que contiene una táctica no dice nada acerca de
a qué hace referencia el cuerpo de la táctica ni de si sus tipos coinciden. Lea los
cuerpos de esta página como ilustraciones de la forma, y no espere ayuda del
compilador al escribir los suyos propios.

:::

`tactic name<generics>(params) { body }` declara una táctica que
compone tácticas integradas y definidas por el usuario. Las tácticas son polimórficas,
tipadas y estructuradas — pueden recibir parámetros tipados con valores por defecto,
variables de tipo abiertas y construir su búsqueda de pruebas con `let`, `match`,
`if` y `fail` además de los combinadores habituales.

### Forma mínima {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### Tácticas genéricas {#generic-tactics}

Las tácticas pueden parametrizarse por tipos — esencial para escribir una vez y
aplicar en cada modelo de una teoría:

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

Los argumentos de tipo se pasan entre paréntesis angulares en los sitios de llamada:
`category_law<C>()`, `functor_law<F.Source>()`.

### Parámetros tipados {#typed-parameters}

Los parámetros aceptan tanto las formas clásicas de *kind* (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`) como cualquier tipo concreto. Se
proporciona un valor por defecto opcional mediante `= expr`:

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle no es una meta-función registrada"}

`@llm_oracle` no está registrada en `verum_ast::meta_fn::REGISTRY`. En
posición de expresión ordinaria, invocar una `@name(...)` desconocida se rechaza
con `error<E0410>: unknown meta-function`. Dentro del cuerpo de una `tactic` (como
`core/math/tactics.vr`, que utiliza `TacticProp`), el cuerpo se analiza sintácticamente
sin verificación de tipos. Lea el bloque anterior como la forma prevista de una táctica
de oráculo; la tabla de tipos de parámetros siguiente no se ve afectada.
:::

| Tipo de parámetro | Significado                                                 |
|-------------------|-------------------------------------------------------------|
| `Expr`            | Cualquier expresión — vinculada tal cual, sustituida en el cuerpo |
| `Type`            | Una expresión de tipo                                       |
| `Tactic`          | Una táctica de orden superior (una táctica que recibe tácticas) |
| `Hypothesis`      | Un identificador simple que hace referencia a una hipótesis en alcance |
| `Int`             | Un literal entero                                           |
| `Prop`            | Una proposición de primera clase                            |
| *cualquier tipo*  | Parámetro tipado arbitrario — `Float`, `List<T>`, `Maybe<U>`, … |

### Cuerpos de tácticas estructurados {#structured-tactic-bodies}

Los cuerpos de tácticas no son solo secuencias de combinadores — pueden encadenar
estado local y ramificarse según valores:

- `let name: T = expr;` — vinculación local, análoga al `let x ← …` monádico
  de Lean. El valor vinculado queda disponible para el resto de la secuencia de
  tácticas.
- `match scrutinee { P => tactic, … }` — ramificación dirigida por patrones;
  cada rama es una expresión táctica completa.
- `if cond { t1 } else { t2 }` — ejecución condicional de tácticas.
- `fail("reason")` — aborta esta rama de prueba con un diagnóstico; alimenta
  a los combinadores `try`/`first` circundantes para su recuperación.

### Gramática {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## Guía rápida: cuándo recurrir a cada una {#cheat-sheet-when-to-reach-for-which}

| Tipo de meta                                    | Primer intento  | Respaldo                            |
|-------------------------------------------------|-----------------|-------------------------------------|
| Igualdad trivial                                | `trivial`       | —                                   |
| `H ⊢ H`                                         | `assumption`    | —                                   |
| Aritmética lineal entera                        | `omega`         | `smt`                               |
| Identidad polinomial                            | `ring`          | `field`, `smt`                      |
| Inducción sobre enteros con signo               | `induction`     | `auto` en cada obligación generada  |
| Análisis de casos de un solo paso               | `cases`         | `blast`                             |
| Reescribir mediante un lema conocido            | `rewrite`       | `simp_with([...])`                 |
| Expandir una definición nombrada                | `unfold`        | `simp`                              |
| Desconocida — teoría SMT general                | `smt`           | `auto`                              |
| Camino cúbico / HoTT                            | `cubical`       | —                                   |
| Ley de categoría / funtor / mónada              | `category_simp` | `category_law`                      |
| «Tengo un testigo»                              | `exact`         | `apply`                             |
| «Eliminar cuantificadores universales e implicaciones» | `intros` | `auto`                              |
| No se sabe — dejar que el motor lo intente      | `auto`          | `smt`, `blast`                      |

## Véase también {#see-also}

- **[DSL de pruebas](/es/docs/language/proof-dsl)** — declaraciones de
  `theorem`/`lemma`/`axiom`, `calc`, pruebas estructuradas.
- **[verification/smt-routing](/es/docs/verification/smt-routing)** — cómo
  `smt` elige entre un único adaptador y un portafolio.
- **[verification/cubical-hott](/es/docs/verification/cubical-hott)** —
  la táctica `cubical` en profundidad.
- **[cookbook/calc-proofs](/es/docs/cookbook/calc-proofs)** — ejemplos de
  cadenas `calc`.
