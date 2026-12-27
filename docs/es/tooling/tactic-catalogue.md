---
sidebar_position: 11
title: Catálogo de tácticas
description: "Documentación de Verum: Catálogo de tácticas."
locale: "es"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/es/docs/tooling/tactic-catalogue"
---

# `verum tactic` — Catálogo industrial de combinadores de tácticas {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

Esta página es la referencia completa del sistema de tácticas de Verum,
escrita para un desarrollador que nunca antes haya demostrado un teorema.
Partimos de los primeros principios (¿qué *es* una táctica? ¿por qué las
necesitamos?), construimos el modelo mental de la pila de metas y solo
entonces profundizamos en los 15 combinadores canónicos y sus leyes
algebraicas.

Al terminar sabrás:

- Qué es una meta de prueba y cómo la representa Verum.
- Por qué las pruebas se construyen táctica a táctica, con el núcleo
  verificando cada paso.
- Los 15 combinadores canónicos que se componen para formar cualquier prueba
  en Verum.
- Las 12 leyes algebraicas que usa el simplificador de pruebas para canonizar
  expresiones de tácticas.
- Cómo expone el catálogo de forma programática
  `verum tactic list / explain / laws`.

Si ya conoces Coq / Lean / Isabelle, salta directamente a
**[Los 15 combinadores canónicos](#the-15-canonical-combinators)**. Si nunca
has escrito una prueba, empieza aquí.

---

## Inicio rápido {#quick-start}

Descarga dos teoremas de identidad algebraica con `proof by auto` en el mismo
módulo que un `fn main()` ejecutable:

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## ¿Qué es una táctica? {#what-is-a-tactic}

Un **teorema** es una afirmación: «para todo entero `x`, si `x > 0` entonces
`succ(x) > 0`». Una **prueba** es la construcción que justifica esa
afirmación.

En un lenguaje de programación sin soporte de pruebas, la afirmación es solo un
comentario. En Verum, escribes el teorema junto a su prueba, y el **núcleo**
—el corazón pequeño y confiable de Verum— acepta la prueba únicamente si cada
paso de inferencia es válido. Cuando el núcleo la acepta, el teorema pasa a
formar parte del corpus para siempre y ninguna edición futura podrá
socavarlo.

Pero ¿cómo se *construye* la prueba? Podrías escribir a mano todo el término
de prueba: cada vinculación de variable, cada ascenso de universo, cada
invocación a una regla del núcleo. Para un teorema de una línea esto es viable;
para un corpus real resulta imposible de escribir. Un teorema típico de Verum
produce decenas de aplicaciones de reglas del núcleo bajo el capó.

Una **táctica** es una pequeña instrucción que dice «ejecuta este paso de
prueba sobre la meta actual». Ejemplos:

- `intro` — «si la meta es `forall x. P(x)`, introduce `x` y reduce la meta a
  `P(x)`».
- `apply succ_pos` — «el lema `succ_pos` demuestra algo cuya conclusión
  coincide con mi meta; úsalo».
- `auto` — «intenta la automatización estándar: simplificación,
  reflexividad, procedimientos de decisión, etc.».

Escribes las pruebas como **secuencias de tácticas**. El núcleo recorre cada
táctica, verifica su efecto y o bien la acepta (la meta queda descargada) o
bien la rechaza (un error te indica qué falló). Nunca construyes términos del
núcleo directamente: las tácticas lo hacen por ti.

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // introduce x y la hipótesis x > 0
        apply add_pos_pos        // succ(x) = x + 1; ambos sumandos positivos
        auto                     // descarga cualquier meta trivial restante
    };
```

Tres tácticas → teorema aceptado por el núcleo. Ni un término de prueba en
bruto a la vista.

---

## El modelo de pila de metas {#the-goal-stack-model}

Cuando el núcleo comienza a verificar una prueba, te presenta una **meta**: el
teorema que intentas demostrar (la cláusula `ensures` combinada con el
contexto local: variables, hipótesis y lemas en ámbito).

Cada táctica hace una de tres cosas:

1. **Cierra la meta** — el núcleo marca la prueba como completa para esta meta.
   No queda trabajo pendiente.
2. **Reemplaza la meta por una más pequeña** — por ejemplo, `intro` sobre
   `P -> Q` reduce la meta a `Q` (trasladando `P` al contexto de hipótesis).
3. **Divide la meta en varias metas** — por ejemplo, `split` sobre `A ∧ B`
   produce dos metas: `A` y `B`. Cada una debe descargarse por separado.

Así, en cualquier momento tu estado de prueba es una **pila de metas
abiertas**. El cuerpo de la prueba debe terminar con la pila vacía. Si una
táctica cierra una de tres metas, te quedan dos; la siguiente táctica opera
sobre la cima de la pila.

Esta es la base de los **combinadores de enfoque** descritos más abajo
(`all_goals`, `index_focus`, `named_focus`, `per_goal_split`): permiten dirigir
la atención a lo largo de la pila de metas abiertas en lugar de limitarse a la
cima.

---

## ¿Qué significa «verificado por el núcleo»? {#what-does-kernel-checked-mean}

Verum sigue el **principio LCF**: solo un núcleo reducido es de confianza para
construir términos de prueba. Toda táctica, por ingeniosa que sea, termina
emitiendo una aplicación de regla del núcleo que este verifica. Si el núcleo
la rechaza, la táctica falla — no existe forma de consolidar una prueba falsa.

Esto significa que:

- Una táctica definida por el usuario con errores puede fallar de forma
  explícita, pero no puede producir un teorema falso.
- Un paso de prueba generado por un LLM (consulta **[Protocolo de tácticas con
  LLM](/es/docs/tooling/llm-tactic)**) vuelve a ser verificado por el núcleo;
  las alucinaciones del LLM no pueden contaminar el corpus.
- Una automatización mal configurada (`auto` devolviendo un término erróneo)
  se detecta en la frontera, no después de consolidar la prueba.

El núcleo es pequeño (un conjunto fijo de reglas de inferencia: 17 reglas de
tipado y conversión en el `proof_checker` nativo portátil, 25 reglas auditadas
expuestas por `verum audit --kernel-rules` y 38 variantes tipadas en
`verum_kernel::proof_tree::KernelRule`; consulta **[Núcleo confiable](/es/docs/verification/trusted-kernel)**).
Todo lo que lees en esta página está **fuera** del núcleo: tácticas,
combinadores, simplificadores, búsqueda de pruebas. Al núcleo no le importa qué
táctica produjo un término; únicamente verifica que el término esté bien
formado. Esta separación es lo que mantiene estrecha la frontera de confianza
de Verum.

---

## ¿Por qué combinadores? {#why-combinators}

Un conjunto pequeño de tácticas resuelve metas individuales, pero necesitas
componerlas: «haz esto y luego aquello»; «intenta esto y, si falla, recurre a
aquello»; «repite esto hasta que la meta deje de cambiar»; «haz esto en cada
meta restante». Esas composiciones son los **combinadores**.

Verum incluye exactamente 15 combinadores canónicos porque cubren cada patrón
de composición sin solapamientos ni vacíos:

| Necesidad | Combinador |
|---|---|
| ejecutar dos tácticas en orden | `seq` (`a ; b`) |
| intentar `a`; si falla, intentar `b` | `orelse` (`a \|\| b`) |
| intentar varias alternativas, quedarse con la primera que funcione | `first_of` (`first { … }`) |
| ejecutar una táctica hasta alcanzar un punto fijo | `repeat` |
| lo mismo, pero acotado por un contador | `repeat_n` |
| intentar una táctica; no hacer nada si falla | `try` |
| comprometerse a cerrar por completo la meta | `solve` |
| una táctica que siempre tiene éxito sin hacer nada | `skip` |
| una táctica que siempre falla | `fail` |
| ejecutar una táctica sobre cada meta abierta | `all_goals` |
| enfocar en la i-ésima meta abierta | `index_focus` |
| enfocar en una meta por etiqueta | `named_focus` |
| repartir ramas uno a uno entre las metas abiertas | `per_goal_split` |
| introducir un hecho intermedio estilo hacia adelante | `have` |
| aplicar un lema con argumentos explícitos | `apply_with` |

Juntos forman un álgebra pequeña y completa. El simplificador de pruebas
utiliza las leyes algebraicas siguientes para canonizar las expresiones de
tácticas antes de que lleguen al núcleo: `skip ; t` pasa a ser `t`,
`(t || u) || v` pasa a ser `t || (u || v)`, y así sucesivamente.

---

## Ejemplo completo paso a paso {#end-to-end-worked-example}

Demostremos un teorema desde cero usando únicamente los combinadores
canónicos.

La afirmación: **para todo entero x, si x es positivo, entonces x + 1 también
es positivo**.

```verum
mount core.proof.tactics.*;          // incorpora las tácticas estándar al ámbito

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // Paso 1: introducir la hipótesis `x > 0` en el contexto local
        // como una hipótesis nombrada `h`.
        intro h

        // Paso 2: reescribir la meta usando aritmética simple.
        // `linarith` es un procedimiento de decisión para aritmética lineal
        // sobre enteros — ve `h : x > 0` y demuestra `x + 1 > 0`.
        linarith
    };
```

Dos tácticas. El núcleo las recorre:

- `intro h` — ve `forall x. x > 0 -> x + 1 > 0` (la meta elaborada); introduce
  `x` y vincula `x > 0` como `h`; nueva meta: `x + 1 > 0`.
- `linarith` — ve la meta `x + 1 > 0` con `h : x > 0` en ámbito; ejecuta el
  procedimiento de decisión de aritmética lineal; produce una prueba cerrada;
  la pila de metas queda vacía.

Prueba completa. El núcleo emite el certificado, el hash de clausura queda
registrado (consulta **[Caché incremental](/es/docs/tooling/incremental-cache)**)
y el teorema pasa a formar parte permanente del corpus.

Si escribes una táctica incorrecta —por ejemplo `apply some_nonsense_lemma`—
el núcleo produce un rechazo estructurado que te indica qué paso falló y por
qué. Consulta **[Reparación de pruebas](/es/docs/tooling/proof-repair)** para
conocer el motor de sugerencias estructuradas que convierte esos rechazos en
correcciones accionables.

---

## Los 15 combinadores canónicos {#the-15-canonical-combinators}

El catálogo es la **única fuente de verdad** para el sistema de tácticas de
Verum. El autocompletado del IDE, el generador de documentación, el
simplificador de pruebas y la fijación de formas en CI leen todos de él. El
subcomando `verum tactic` expone el catálogo de forma programática.

### Categorías {#categories}

Los 15 combinadores se agrupan en 5 categorías conceptuales:

| Categoría | Miembros | Función |
|---|---|---|
| **identity** | `skip`, `fail` | Elementos neutros para `seq` / `orelse` (neutralidad algebraica). |
| **composition** | `seq`, `orelse`, `first_of` | Combinan varias tácticas en una sola. |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | Controlan el flujo de evaluación (bucles, fallo suave, guarda de descarga total). |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | Dirigen la atención a lo largo de la pila de metas abiertas. |
| **forward** | `have`, `apply_with` | Encadenamiento hacia adelante al estilo Lean / SSReflect. |

`verum tactic list --category <C>` filtra por categoría; `verum tactic
explain <name>` muestra la documentación completa de un único combinator.

### Identidad {#identity}

#### `skip` {#skip}

Táctica identidad. Siempre tiene éxito y deja el estado de prueba sin
cambios. Elemento neutro de `seq`: `skip ; t ≡ t ≡ t ; skip`.

Nunca escribirías `skip` de forma aislada, pero resulta esencial dentro de
combinadores condicionales:

```verum
if has_hypothesis(h) { intro } else { skip }
```

Si `h` está en ámbito, se ejecuta `intro`; de lo contrario, el condicional se
reduce a una operación nula.

#### `fail` {#fail}

Táctica que siempre falla. Elemento neutro de `orelse`: `fail || t ≡ t`.
Obliga al usuario a proporcionar una rama exitosa en cadenas donde continuar
sin hacer nada sería un error:

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      DEBE cerrar la meta; sin alternativa de respaldo.
```

### Composición {#composition}

#### `seq` (`t1 ; t2`) {#seq-t1-t2}

Composición secuencial: ejecuta `t1` y luego ejecuta `t2` sobre cada submeta
resultante. Es asociativa; el simplificador canoniza asociando a la derecha.

```verum
intro ; split ; auto
```

Esto ejecuta `intro`, luego sobre cada meta abierta ejecuta `split` y después
sobre cada meta resultante ejecuta `auto`.

#### `orelse` (`t1 || t2`) {#orelse-t1-t2}

Elección: intenta `primary`; si falla, intenta `fallback`. Gana el primer
éxito. Se usa ampliamente en cadenas de despacho:

```verum
ring || nlinarith
```

`ring` es rápido pero solo maneja identidades de anillo; `nlinarith` es más
lento pero más general. Prueba primero `ring`; si falla, recurre a la
alternativa.

#### `first_of` (`first { t1; t2; … }`) {#firstof-first-t1-t2}

Elección por primer éxito sobre una lista. Equivale a `orelse` anidados, pero
se lee mejor a partir de tres alternativas. La forma unitaria colapsa:
`first_of([t]) ≡ t`.

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// También acepta la forma de lista con comas:
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### Control {#control}

#### `repeat` {#repeat}

Repetición no acotada. Se detiene al alcanzar un punto fijo o cuando el cuerpo
falla o no progresa. La terminación está garantizada por el detector de
«meta sin cambios» del gestor de estado de prueba: cualquier táctica que no
haga avanzar el estado detiene el bucle.

```text
repeat { simp ; rewrite_with(assoc) }
```

Esto sigue simplificando y reescribiendo hasta que el término se estabiliza.

#### `repeat_n` (`repeat_n(count, body)`) {#repeatn-repeatn-count-body}

Repetición acotada; ejecuta `body` como máximo `count` veces. Dos atajos
algebraicos que aprovecha el simplificador:

- `repeat_n(0, t) ≡ skip` — cero iteraciones no pueden realizar ningún trabajo,
  así que colapsan.
- `repeat_n(1, t) ≡ t` — una sola iteración es simplemente el cuerpo; la
  sobrecarga del bucle solo es observable a partir de `n ≥ 2`.

#### `try` (`try { t }`) {#try-try-t}

Fallo suave. Ejecuta `body`; si falla, el estado de prueba queda intacto y
`try` sigue teniendo éxito. Se desazucara en `t || skip`.

```verum
try { norm_num } ; auto
```

Ejecuta `norm_num` si aplica; de lo contrario, deja el estado tal cual y
continúa. Útil como prefijo «deseable pero no obligatorio».

#### `solve` (`solve { t }`) {#solve-solve-t}

**Guarda de descarga total.** Ejecuta `body`; si queda alguna meta abierta,
FALLA toda la táctica. Este es el contrato más estricto que puede declarar un
combinador: se compromete a cerrar por completo la meta enfocada.

```verum
solve { intro ; auto }   // se compromete a cerrar la meta por completo
```

Ley algebraica: `solve { skip } ≡ fail` siempre que queden metas no vacías.
Usa `solve` en las hojas de la prueba donde esperas una descarga total: si tu
«automatización» deja una meta abierta por error, `solve` lo saca a la luz en
lugar de permitir que la prueba tenga éxito a medias en silencio.

### Enfoque {#focus}

#### `all_goals` (`all_goals { t }`) {#allgoals-allgoals-t}

Aplica `body` a cada meta abierta de forma independiente. Falla si `body`
falla en cualquier meta. Suele combinarse con tácticas de ramificación:

```verum
split ; all_goals { auto }
```

Después de que `split` produzca dos metas (`A` y `B`), `all_goals { auto }`
ejecuta `auto` sobre cada una.

`all_goals { skip } ≡ skip` — aplicar `skip` a cada meta equivale
operacionalmente a no hacer nada.

#### `index_focus` (`i: t`) {#indexfocus-i-t}

Enfoca en la `i`-ésima meta (indexada desde 1). Ejecuta `body` únicamente
sobre esa meta; las demás metas se preservan para más adelante.

```text
split ; 1: { auto } ; 2: { ring }
```

Después de que `split` produzca dos metas, ejecuta `auto` en la primera y
`ring` en la segunda.

#### `named_focus` (`case label => t`) {#namedfocus-case-label-t}

Enfoca en la meta etiquetada `label`. Las etiquetas de meta provienen de
introducciones `intro_as` / `case`.

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

Cuando `destruct h` produce dos metas con nombre (`left` y `right`), cada
manejador se ejecuta solo en su rama etiquetada.

#### `per_goal_split` (`[t1; t2; t3]`) {#pergoalsplit-t1-t2-t3}

Distribuye ramas entre las metas abiertas una a una. Falla si la cantidad de
metas difiere de la cantidad de ramas — la coincidencia estricta es
intencional: descartar silenciosamente una rama cuando hay menos metas de las
esperadas oculta errores de lógica.

```verum
split ; [ auto ; ring ]
```

La primera rama atiende la primera meta y la segunda rama atiende la segunda.
Si `split` produjo tres metas en lugar de dos, la táctica falla de
inmediato.

### Encadenamiento hacia adelante {#forward}

Los combinadores de estilo hacia adelante introducen hechos intermedios que el
resto de la prueba puede citar por su nombre. Esto contrasta con el
encadenamiento hacia atrás (`intro` / `apply`), que trabaja desde la meta hacia
atrás.

#### `have` (`have h : T := { proof }`) {#have-have-h-t-proof}

Introducción de hipótesis estilo hacia adelante. Demuestra `T` mediante
`proof`, la vincula como `h` y continúa con la meta original.

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

Después de esto, `h` es una hipótesis que puedes citar más adelante en la
prueba. Falla si `proof` no descarga `T` — el nombre vinculado solo entra en
ámbito si tiene éxito.

#### `apply_with` (`apply X with [a, b, …]`) {#applywith-apply-x-with-a-b}

Aplicación de lema con instanciación explícita. Se utiliza cuando la inferencia
de tipos no puede elegir el testigo adecuado. Los argumentos se sustituyen en
las variables de tipo del lema en orden de declaración; una aridad incorrecta
falla de inmediato.

```text
apply add_comm with [a, b]
```

Equivalente en espíritu a `apply add_comm; instantiate(a); instantiate(b)`,
pero en una sola línea.

---

## Las 12 leyes algebraicas {#the-12-algebraic-laws}

El simplificador de pruebas aprovecha estas identidades para canonizar
expresiones de tácticas antes de su evaluación. Comprenderlas resulta útil al
leer o depurar un término de prueba, ya que el simplificador puede haber
reescrito lo que escribiste.

| Ley | Enunciado |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

Cada ley está vinculada a sus combinadores participantes en el esquema JSON de
abajo.

:::note{title="Qué significa «se cumple» para estas leyes"}
Ocho de las doce cuentan con un predicado dedicado
(`check_andthen_left_identity` y afines en
`crates/verum_smt/src/tactic_laws.rs`) que las decide mediante igualdad
estructural de árboles de combinadores; las otras cuatro se ejercitan a través
de `normalize()`. Una suite unitaria las cubre sobre las tácticas primitivas, y
dos de esas pruebas fijan el propio inventario —que `SIMPLIFIER_APPLIES`
contenga exactamente doce entradas y que cada ley del catálogo aparezca en él—
de modo que una ley no pueda quedar silenciosamente como mera documentación.

Se verifican como **identidades de reglas de reescritura sobre el álgebra de
combinadores**, el nivel en el que el simplificador las consume. No están
verificadas por máquina como equivalencias semánticas sobre estados de prueba:
los combinadores de tácticas no tienen hoy un corpus de pruebas en el lado de
Verum, y `core/proof/tactics/` no contiene ningún `theorem`.
:::

---

## Interfaz CLI {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

Imprime cada combinador del catálogo canónico con un resumen de su semántica
en una línea. La salida JSON ofrece un esquema estable:

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

Sin `--category`, `count` es siempre 15. Con `--category <C>`, `count` es la
cardinalidad de esa categoría. Las cinco categorías suman 15.

### `verum tactic explain <name>` {#verum-tactic-explain}

Documentación completa de un único combinador: firma, semántica, ejemplo, las
leyes algebraicas en las que participa (con representación `lhs ≡ rhs` y
justificación) y un `doc_anchor` estable usado por el generador de
documentación.

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

Los nombres desconocidos producen una salida distinta de cero:

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

Las 12 leyes algebraicas canónicas como lista estructurada. Toda ley
referenciada desde una entrada de combinador DEBE aparecer en este inventario:
el catálogo es la única fuente de verdad tanto para el generador de
documentación como para el simplificador de pruebas.

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## Árbol de montaje de la biblioteca estándar {#standard-library-mount-tree}

La biblioteca estándar de Verum incluye ocho módulos temáticos específicos
bajo `core.proof.tactics`. Cada módulo exporta declaraciones `tactic` que
envuelven los combinadores canónicos en nombres específicos de dominio:

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

Un montaje glob incorpora toda la biblioteca al ámbito:

```verum
mount core.proof.tactics.*;
```

Para cada táctica envuelta, el combinador subyacente está documentado en esta
página; para los propios envoltorios, consulta la referencia por módulo en
**[Referencia → tácticas](/es/docs/reference/tactics)**.

---

## Composición de tus propios combinadores {#composing-your-own-combinators}

Las tácticas definidas por el usuario y declaradas con `tactic` son de primera
clase: pueden aceptar otras tácticas como argumentos y llamar a cualquier
combinador del catálogo:

```verum
// Atajo específico de dominio: intentar ring, luego linarith y después auto.
tactic algebra_try() {
    first { ring; linarith; auto }
}

// Variante de auto que resuelve o falla.
tactic auto_solve() {
    solve { auto }
}

// Aplicar un lema con hasta dos argumentos inferidos.
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

El simplificador aplica las 12 leyes algebraicas a toda expresión de táctica
antes de ejecutarla, de modo que `algebra_try() ; skip` colapsa
automáticamente a simplemente `algebra_try()`.

---

## Uso en CI {#ci-usage}

Fijar la forma del catálogo es la puerta estándar en CI:

```bash
# Bloquea cualquier commit futuro que añada o elimine un combinador sin
# actualizar el resto de la cadena de herramientas.
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

Esto detecta una clase de errores en la que una interfaz de tácticas evoluciona
sin que el simplificador o las tuberías de documentación se actualicen en
consonancia.

---

## Resumen del modelo mental {#mental-model-summary}

- Una **táctica** es una pequeña instrucción para un paso de prueba.
- Un **cuerpo de prueba** es una secuencia de tácticas que recorre la pila de
  metas abiertas hasta vaciarla.
- El **núcleo** verifica cada paso; las tácticas fuera del núcleo no pueden
  construir teoremas falsos.
- Un **combinador** compone tácticas: secuenciación, elección, iteración,
  enfoque y encadenamiento hacia adelante.
- Verum incluye 15 combinadores canónicos y 12 leyes algebraicas, todos
  expuestos mediante `verum tactic`.
- El catálogo es la única fuente de verdad: el IDE, la documentación, el
  simplificador y la CI leen todos de él.

---

## Referencias cruzadas {#cross-references}

- **[Verificación → DSL de tácticas](/es/docs/verification/tactic-dsl)** —
  sintaxis superficial y semántica a nivel de macro para *escribir* tácticas
  personalizadas.
- **[Verificación → pruebas](/es/docs/verification/proofs)** — la gramática
  del cuerpo de prueba y cómo se relacionan las tácticas con el núcleo.
- **[Referencia → tácticas](/es/docs/reference/tactics)** — referencia
  completa por táctica para cada `tactic` en `core.proof.tactics.*`.
- **[Generador automático de artículos](/es/docs/tooling/auto-paper)** — usa
  el campo `doc_anchor` para hipervínculos estables entre formatos.
- **[Redacción de pruebas](/es/docs/tooling/proof-drafting)** — cuando te
  quedas atascado en una meta, consulta al motor de sugerencias qué táctica
  aplicar a continuación.
- **[Reparación de pruebas](/es/docs/tooling/proof-repair)** — cuando el núcleo
  rechaza una táctica, pide al motor de reparación correcciones estructuradas
  ordenadas.
- **[Protocolo de tácticas con LLM](/es/docs/tooling/llm-tactic)** — el bucle
  de fallo cerrado estilo LCF que permite a los LLM proponer tácticas sin
  comprometer la frontera de confianza del núcleo.
- **[Caché incremental](/es/docs/tooling/incremental-cache)** — una vez
  aceptada una prueba, su hash de clausura se almacena en caché para que las
  ejecuciones posteriores omitan la reverificación del núcleo.
