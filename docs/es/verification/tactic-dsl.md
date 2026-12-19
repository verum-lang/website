---
sidebar_position: 6
title: "DSL de tácticas"
description: "Documentación de Verum: DSL de tácticas."
locale: "es"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/es/docs/verification/tactic-dsl"
---

# DSL de tácticas {#tactic-dsl}

> Una táctica es un pequeño programa que toma un objetivo de prueba y produce
> un término de núcleo — o cero o más objetivos más pequeños. El DSL de
> tácticas de Verum es de primera clase y reflexivo: las tácticas se escriben
> en el propio Verum (como `@tactic meta fn`), ven los objetivos como datos
> introspectables y emiten valores `CoreTerm` que el núcleo valida.

Las tácticas integradas descritas en [Pruebas](./proofs.md) son solo el
núcleo del DSL; todo lo que un usuario puede escribir, la biblioteca estándar
puede escribirlo. Esta página está dirigida a autores de tácticas
personalizadas — desarrolladores de bibliotecas, integradores de marcos de
trabajo y cualquiera que necesite un patrón de prueba que no figure en el
conjunto estándar.

:::note
El DSL de tácticas es componible en múltiples granularidades: expresiones de
tácticas superficiales (`auto; simp`), declaraciones `@tactic` para tácticas
nombradas reutilizables y `@tactic meta fn` para tácticas metaprogramadas
que inspeccionan y manipulan la forma del objetivo. El viaje de ida y vuelta
`quote`/`unquote` se aplica estructuralmente para términos proposicionales y
de primer orden; una cita más rica para términos dependientes (`Π`/`Σ`/`Path`)
es la extensión natural.
:::

---

## 1. El modelo de ejecución {#1-the-execution-model}

Una táctica se ejecuta en la **etapa 1** — etapa de metaprogramación. Se
ejecuta durante la fase de búsqueda de pruebas de `verum verify`, después
de que el comprobador de tipos haya elaborado el enunciado del teorema y
antes de que el núcleo valide el término de prueba.

```mermaid
flowchart LR
    A[Enunciado del teorema<br/>AST elaborado] --> B[Orquestador de búsqueda de pruebas]
    B --> C[Entorno de ejecución del DSL de tácticas]
    C --> D{Salida de la táctica}
    D -->|un subobjetivo| B
    D -->|varios subobjetivos| B
    D -->|cerrado| E[Valor CoreTerm]
    E --> F[Validación del núcleo]
    F --> G[Teorema admitido]
```

El entorno de ejecución de tácticas proporciona a cada táctica:

- **Objetivo.** La obligación de prueba actual: una `Proposition` más una
  lista de suposiciones `Hypothesis`.
- **Contexto.** Información de ámbito — parámetros de tipo en ámbito,
  predicados reflejados disponibles, axiomas de marco enumerables.
- **Caché.** Una tabla de memorización para subobjetivos demostrados
  previamente (acotada a esta búsqueda de pruebas).

La táctica devuelve uno de cuatro resultados:

| Resultado | Semántica |
|-----------|-----------|
| `Closed(ct)` | La táctica encontró una prueba. `ct` es un `CoreTerm` que valida el núcleo. |
| `Subgoals(g)` | La táctica descompuso el objetivo en cero o más subobjetivos. |
| `Unknown` | La táctica no aplica a este objetivo. Prueba la siguiente. |
| `Failed(r)` | La táctica aplica pero no puede avanzar. `r` es un diagnóstico. |

---

## 2. Escribir una táctica {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // introspeccionar; emitir Subgoals o Closed
}
```

`meta fn` marca la función como un metaprograma de etapa 1. `@tactic` la
registra en el orquestador de búsqueda de pruebas para que pase a ser
accesible por nombre en `proof by my_tactic`.

### 2.1 Introspección del objetivo {#2-1-goal-introspection}

Un `Goal` tiene tres descriptores de acceso:

```verum
// Fuente: `core/math/tactics.vr`.
public type Goal is {
    /// La proposición por demostrar.
    proposition: TacticProp,
    /// Hipótesis locales en ámbito, indexadas por nombre.
    hypotheses:  List<Hypothesis>,
    /// Una sugerencia de visualización opcional usada por el modo interactivo.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="Este bloque no coincidía con la biblioteca, en ningún campo"}
Decía `prop: Proposition`, `hyps: List<Hypothesis>` y
`scope: ScopeInfo`. Los nombres declarados son `proposition`, `hypotheses`
y `label`; el tipo declarado es `TacticProp` (un newtype sobre `Int`,
no la suma rica `Proposition` descrita abajo); y **`ScopeInfo` no está
declarado en ningún lugar** — ni en `core/` ni en esta página — por lo
que un lector que copiara el bloque tenía un campo que hacía referencia a
un tipo inexistente. `Hypothesis` tiene asimismo dos campos (`name`,
`hyp`), no tres, y no existe `HypSource`.

La suma `Proposition` mostrada en el siguiente bloque es un BOCETO DE
DISEÑO de una vista de proposición más rica, no el tipo que `Goal`
transporta actualmente. Léelo como la forma hacia la que avanza el DSL;
`TacticProp` es lo que recibe hoy una táctica.
:::

`Proposition` es una vista discriminada sobre `CoreTerm`:

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // igualdad proposicional
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // vía de escape
```

`@quote` eleva una expresión de Verum a un `CoreTerm`:

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` construye un `CoreTerm` que representa `expr` con las
interpolaciones `?{…}` sustituidas. `prop_eq` es un auxiliar de la
biblioteca estándar para la igualdad estructural sobre `Proposition`.

### 2.2 Emisión de subobjetivos {#2-2-subgoal-emission}

Las tácticas estructurales descomponen el objetivo:

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

La lista de subobjetivos la consume el orquestador; cada subobjetivo se
demuestra después mediante el resto del guion de tácticas.

### 2.3 Composición {#2-3-composition}

Las tácticas se componen mediante combinadores:

```verum
// Prueba cada táctica por turno; el primer éxito gana.
proof by first(refl_if_identical, split_conjunction, smt)

// Aplica la primera, luego aplica la segunda a cada subobjetivo resultante.
proof by split_conjunction; auto

// Aplica hasta que no haya más progreso.
proof by repeat(split_conjunction)

// Aplica como máximo N veces.
proof by repeat(n: 5, simp)
```

Los combinadores son en sí mismos tácticas. El conjunto integrado
(véase [Pruebas](./proofs.md) §«Combinators») puede ampliarse.

### 2.4 Reescritura {#2-4-rewriting}

Una táctica de reescritura aplica un lema como una reescritura de izquierda
a derecha:

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Busca el enunciado del lema.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Espera que sea una igualdad l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Encuentra apariciones de lhs en el objetivo; reemplaza con rhs.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // nada que reescribir
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

La táctica integrada `rewrite` de Verum es una especialización de este
patrón; las variantes definidas por el usuario (una dirección, profundidad
limitada, condicional) siguen la misma receta.

---

## 3. Combinadores de tácticas: el álgebra {#3-tactic-combinators-the-algebra}

El orquestador trata las tácticas como valores de tipo `Tactic` con una
pequeña álgebra:

```text
Tactic ::= atomic        -- any @tactic meta fn
        |  Tactic ; Tactic     -- sequence
        |  Tactic | Tactic     -- choice (first success wins)
        |  repeat(Tactic)
        |  try(Tactic)         -- never fails; Unknown on Failed
        |  all(Tactic)         -- apply to every subgoal
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → try second
        |  fail(msg: Text)     -- never succeeds
```

Se cumplen doce leyes semánticas. Se enumeran una sola vez en
[el catálogo de tácticas](/es/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
que se genera a partir de `crates/verum_smt/src/tactic_laws.rs` — la única
fuente de verdad de la que leen el simplificador, el CLI `verum tactic laws`
y `verum_verification::tactic_combinator`.

Dos puntos que importan al leer una táctica aquí:

- El elemento identidad es **`skip`**, no `ok`. `skip` es la repetición de
  0 iteraciones de la simplificación identidad.
- La composición secuencial y `orelse` forman cada una un monoide: `;` con
  identidad `skip`, `||` con identidad `fail`. Eso es lo que permite al
  orquestador extraer prefijos comunes y aplanar cadenas de alternancia.

`tactic_laws::normalize()` es una reescritura de punto fijo que aplica cada
ley en `SIMPLIFIER_APPLIES`, y cada táctica de usuario se normaliza a través
de ella en tiempo de compilación — de modo que lo que se ejecuta es la forma
canónica, no lo que escribiste.

---

## 4. Tácticas de la biblioteca estándar {#4-stdlib-tactics}

La biblioteca estándar incluye varias familias de tácticas. Todas están en
`core.proof.tactics`:

| Familia | Archivo | Propósito |
|---------|---------|-----------|
| `basic` | `basic.vr` | `refl`, `assumption`, `intro`, `split`, `left`, `right`. |
| `decision` | `decision.vr` | `auto`, `smt`, `omega`, `ring`, `field`, `simp`, `blast`. |
| `structural` | `structural.vr` | `exists`, `witness`, `case`, `induction`. |
| `cubical` | `cubical.vr` | `transport`, `path`, `glue`, `hcomp`. |
| `combinators` | `combinators.vr` | `first`, `repeat`, `try`, `all`, `fail`, `orelse`. |
| `scaffolding` | `scaffolding.vr` | `have`, `show`, `suffices`, `let`, `obtain`, `calc`. |
| `unfolding` | `unfolding.vr` | `rewrite`, `unfold`, `reduce`. |

Cada archivo es revisable de forma independiente. Las tácticas escritas por
el usuario residen en cogs de usuario; las tácticas que merecen convertirse
en «el estándar» pasan por el proceso RFC de la biblioteca estándar.

---

## 5. Tácticas conscientes de axiomas de marco {#5-framework-axiom-aware-tactics}

Una táctica puede citar un axioma `@framework` como su paso de cierre:

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Emite el teorema de Baez-Dolan como un axioma afirmado.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

El atributo `@framework` en una táctica es **heredado** por cada teorema
que la táctica cierra — es decir, cualquier teorema que termine con
`proof by g2_symmetry` lleva la dependencia de marco `baez_dolan` en su
certificado. `verum audit --framework-axioms --cone <mod>` lo recoge
automáticamente.

Consulta [Axiomas de marco](./framework-axioms.md) para el modelo de
confianza.

---

## 6. Diagnósticos {#6-diagnostics}

### 6.1 Diagnóstico de fallo de táctica {#6-1-tactic-failure-diagnostic}

Cuando `Failed(reason)` se propaga hasta arriba, el error de compilación
incluye la táctica que falló y su objetivo residual:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

Las «tácticas siguientes sugeridas» son heurísticas de
`tactic_heuristics.rs`; no garantizan cerrar el objetivo — son puntos de
partida para la persona.

### 6.2 Telemetría {#6-2-telemetry}

`verum smt-stats --tactics` desglosa el uso por táctica:

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

Resulta útil para decidir qué tácticas merecen esfuerzo de optimización o
para detectar cuándo el uso de una nueva táctica indica una adopción
generalizada.

---

## 7. Ampliación del orquestador {#7-extending-the-orchestrator}

Para los casos excepcionales en los que una sola `@tactic meta fn` no basta
(p. ej. una búsqueda coordinada multipaso que necesita retroceso), puedes
registrar un **proveedor de tácticas** — una metafunción de etapa 1 que
registra múltiples tácticas en tiempo de compilación:

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

El proveedor se ejecuta durante la fase de inicialización de la búsqueda de
pruebas y sus registros son visibles para los guiones de tácticas
posteriores. Consulta [Metaprogramación → etapas](../language/meta/staging.md)
para la semántica de etapas.

---

## 8. Prueba de tácticas {#8-testing-tactics}

Las tácticas son comprobables como cualquier otro código Verum:

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

Las pruebas de tácticas se ejecutan en la etapa 1 (metaejecución) mediante
`verum test --meta`; no producen binarios en tiempo de ejecución.

---

## 9. Antipatrones {#9-anti-patterns}

Cinco patrones que conviene evitar al redactar tácticas.

:::caution{title="Ningún linter los señala hoy"}
Nada en `verum_smt` ni en `verum_verification` inspecciona un árbol de
tácticas buscando estas formas, y `W501` no figura en ningún registro de
códigos de error. Cada aparición de esa cadena en el compilador es un
comentario de documentación en un único archivo, y nombra la advertencia de
respaldo por fallo suave — un diagnóstico completamente distinto:

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — los tres son ///
```
Lee la lista como guía de autoría, no como algo que el compilador vaya a
detectar por ti.
:::

1. **`repeat` sin acotar y sin comprobación de progreso** — `repeat(smt)`
   puede entrar en bucle infinito en objetivos desconocidos. Acota siempre
   con `repeat(n: 10, smt)` o usa `try(repeat(smt))`.
2. **Táctica que depende de nombres absolutos de hipótesis** — los usuarios
   renombran las hipótesis; la táctica falla silenciosamente. Usa
   `hyps.find(|h| h.ty == expected_ty)` en su lugar.
3. **Efectos secundarios desde `@tactic meta fn`** — las metafunciones deben
   ser puras por definición; cualquier E/S o mutación es una violación de
   etapas. El comprobador de etapas rechaza cuerpos de tácticas impuros.
4. **Táctica sin diagnóstico en `Failed`** — incluye siempre una cadena con
   el motivo; «failed» a secas no aporta ayuda.
5. **Atributo `@framework` sin cita** — una cita vacía significa que la
   frontera de confianza no es enumerable; `verum audit` señala esto como
   una regresión.

---

## 10. Primitivas de metaprogramación {#10-meta-programming-primitives}

Tres variantes de expresiones de tácticas de metaprogramación forman la base
en tiempo de compilación para la generación de guiones de prueba al estilo
Ltac2:

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

No existe atajo con comilla invertida: `` `(auto; simp) `` no es un token que
el analizador léxico reconozca, y `quote { … }` es la forma que define la
gramática y usa `core/` en 105 archivos.

`Quote(t)` devuelve un valor de primera clase que representa `t` *sin*
ejecutarlo. El manejador puede pasarse como argumento a una táctica definida
por el usuario, componerse con otros manejadores o invocarse más tarde
mediante `Unquote`. Al compilar, el nodo `Quote` compila a un combinador
`skip_strategy()` — los efectos secundarios de la táctica interna no se
disparan hasta que se ejecuta un `Unquote` coincidente.

Contrato semántico: `Quote(t)` es inerte respecto a `t`. El solucionador no
observa los efectos de `t` hasta `Unquote`.

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` empalma la táctica interna en el contexto de prueba actual
y la ejecuta. El invariante de ida y vuelta `Unquote(Quote(t)) ≡ t` se
impone estructuralmente — `compile_tactic` hace concordancia de patrones
sobre `Unquote(Quote(_))` y elimina el envoltorio intermedio, produciendo
una salida de capa de combinadores idéntica a compilar `t` directamente.

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` captura una instantánea de la expresión del objetivo actual
y devuelve un manejador que las metatácticas pueden desestructurar,
inspeccionar o pasar a otra metatáctica. Las tácticas posteriores que
modifican el objetivo no actualizan retroactivamente la instantánea — es un
valor, no una vista.

---

## 11. Leyes algebraicas y normalización {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` proporciona las leyes algebraicas que obedece cada
combinador + un simplificador de punto fijo `normalize()` que pasa por
`compile_tactic` en la ruta crítica. Cada táctica compilada está en forma
canónica cuando llega al ejecutor.

### 11.1 Las leyes {#11-1-the-laws}

| Ley | Enunciado |
|-----|-----------|
| L1 identidad por la izquierda de `AndThen` | `skip ; t ≡ t` |
| L2 identidad por la derecha de `AndThen` | `t ; skip ≡ t` |
| L3 asociatividad de `AndThen` | `(a;b);c ≡ a;(b;c)` (forma canónica: asociada a la derecha) |
| L4 identidad por la izquierda de `OrElse` | `fail \| t ≡ t` |
| L5 identidad por la derecha de `OrElse` | `t \| fail ≡ t` |
| L7 despliegue cero de `Repeat` | `Repeat(t, 0) ≡ skip` |
| L8 despliegue uno de `Repeat` | `Repeat(t, 1) ≡ t` |
| L9 idempotencia de `OrElse` (`Single`) | `Single(k) \| Single(k) ≡ Single(k)` |

**No** aplicada: `t ; t ≡ t`. Los efectos secundarios en la traza del
solucionador pueden diferir en cada invocación, por lo que la idempotencia
de `AndThen` no es segura. L9 aplica solo a hojas `Single`, donde la
segunda invocación nunca puede ejecutarse en la práctica (`OrElse` hace
cortocircuito al tener éxito).

### 11.2 Por qué importa la normalización {#11-2-why-normalization-matters}

Una táctica escrita por el usuario `Seq(GoalIntro, body)` compila antes del
parche a `AndThen(skip, body)` y el ejecutor despacha un paso `skip` sin
efecto antes de `body`. Con `normalize` conectado, toda salida compilada
queda asociada a la derecha con las identidades `skip`/`fail` eliminadas —
la forma que ve el ejecutor es la forma que escribió el usuario.

### 11.3 Elementos identidad {#11-3-identity-elements}

  * `skip()` — `Repeat` de cero iteraciones de `Simplify` (tiene éxito, sin efecto)
  * `fail()` — `Single(Custom("fail"))` (falla siempre)

`skip` y `fail` tienen formas deliberadamente distintas porque son los
elementos absorbentes de monoides *diferentes* (`AndThen` frente a
`OrElse`, respectivamente).

---

## 12. Organización de la biblioteca de tácticas estándar {#12-stdlib-tactic-library-layout}

La biblioteca estándar de tácticas se organiza en siete archivos
específicos por tema bajo `core.proof.tactics`:

| Archivo | Tácticas | Cantidad |
|---------|----------|----------|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Total: 51 tácticas declaradas. `mount core.proof.tactics.*` importa toda
la biblioteca; `mount core.proof.tactics.arithmetic.*` específico por tema
es idiomático cuando solo quieres un subconjunto.

---

## 13. Registro de paquetes de tácticas {#13-tactic-package-registry}

El registro de paquetes de tácticas a nivel de cog vincula los nombres de
tácticas en la capa de dependencias en lugar de la capa intrínseca. Cuatro
clases de consumidores:

  1. **stdlib** (ámbito `Stdlib`) — `core.proof.tactics.*`
  2. **proyecto de usuario** (ámbito `Project`) — declaraciones `@tactic`
     locales
  3. **cogs importados** (ámbito `ImportedCog`) — paquetes de tácticas de
     terceros
  4. **CLI verify** — búsqueda de nombres para cada referencia del DSL

### 13.1 Sombreado {#13-1-shadowing}

Orden de búsqueda:

```
Project > ImportedCog (registration order) > Stdlib
```

La primera coincidencia gana. Una táctica local del proyecto siempre
sombrea a la de la biblioteca estándar o a un cog importado con el mismo
nombre. El sombreado es explícito, no accidental — dos cogs importados que
definen ambos `auto` no compiten; gana de forma determinista el cog
registrado primero.

### 13.2 Registro duplicado {#13-2-duplicate-registration}

Registrar el mismo `(package, name)` dos veces falla con
`E701 duplicate_tactic_registration`. Registrar un paquete bajo dos
ámbitos distintos (p. ej. una vez como `Project`, otra como `Stdlib`) falla
con `E702 package_scope_conflict` — normalmente un error de fusión del
manifiesto.

---

## 14. Puntos de extensión {#14-extension-points}

- **Paquetes de tácticas mediante manifiestos de cog**: `cog add @math/ring-proofs`
  conecta automáticamente un paquete de tácticas importado en el ámbito
  `ImportedCog`.
- **Síntesis de tácticas guiada por SyGuS**: la estrategia `synthesize` se
  extiende desde la síntesis de cuerpos de funciones hasta proponer
  composiciones completas de tácticas.
- **`Quote`/`unquote` para tipos dependientes**: la cita actual soporta
  proposiciones y términos de primer orden; una cita más rica para
  términos `Π` / `Σ` / `Path` es la extensión natural.
- **Perfilado de tácticas**: gráfico de llamas (*flamegraph*) por táctica
  a partir de una ejecución de prueba, que identifica qué tácticas dominan
  el tiempo de búsqueda de pruebas.

---

## 11. Véase también {#11-see-also}

- [Pruebas](./proofs.md) — la referencia de tácticas integradas.
- [Núcleo confiable](./trusted-kernel.md) — lo que produce en última
  instancia cada táctica.
- [Axiomas de marco](./framework-axioms.md) — el sistema de etiquetas de
  confianza que heredan las tácticas.
- [Metaprogramación](../language/meta/overview.md) — el modelo de
  ejecución de etapa 1 que ejecuta las tácticas.
- [Referencia → tácticas](../reference/tactics.md) — referencia sintáctica
  para bloques `proof by …`.
