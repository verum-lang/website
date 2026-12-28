---
sidebar_position: 6
title: "DSL de tácticas"
description: "Documentación de Verum: DSL de tácticas."
locale: "es"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/es/docs/verification/tactic-dsl"
---

# DSL de tácticas {#tactic-dsl}

> Una táctica es un pequeño programa estratégico de prueba que transforma o
> cierra un objetivo de demostración. El DSL de tácticas de Verum está
> integrado directamente en la gramática mediante la palabra clave `tactic`,
> se compone mediante una capa de combinadores algebraicos y ofrece una
> biblioteca estándar de 56 tácticas distribuidas en ocho módulos temáticos
> bajo `core.proof.tactics`.

Las tácticas integradas descritas en [Pruebas](./proofs.md) constituyen las
primitivas del DSL; las bibliotecas de usuario y la biblioteca estándar
construyen estrategias de nivel superior sobre exactamente la misma superficie.
Esta página cubre las declaraciones `tactic` personalizadas, los tipos del
estado de prueba, el álgebra de combinadores, las primitivas de
metaprogramación y la estructura de la biblioteca estándar.

:::note{title="Formas superficiales y frontera de confianza"}
Las tácticas personalizadas se declaran con la palabra clave `tactic`
(`tactic name(...) { ... }`), no como atributos. Todas las tácticas —integradas,
de la biblioteca estándar y definidas por el usuario— residen fuera de la base
de cómputo confiable de Verum: cualquier término de prueba que construya una
táctica es recomprobado por `verum_kernel`, y las tácticas respaldadas por SMT
siguen sujetas a la frontera de confianza del solucionador (`replay_smt_cert`
devuelve `Err(KernelError.UnsupportedSmtCertificate)` en lugar de admitir
trazas opacas del solucionador como derivaciones del núcleo).
:::

---

## Inicio rápido — tácticas personalizadas y teoremas verificados {#quick-start}

Declara combinadores de tácticas reutilizables con la palabra clave `tactic` junto a
teoremas `@verify(formal)` descargados mediante tácticas integradas (`auto`,
`omega`, `cases`, `refl`, `apply`):

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

Ejecuta `verum verify` para comprobar los tipos de la declaración de táctica y descargar
el teorema a través del solucionador y del núcleo de pruebas:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="Límite actual de expansión de tácticas"}
Las declaraciones `tactic` definidas por el usuario se analizan sintácticamente, se
comprueban en tipos y se compilan mediante `compile_tactic` / `tactic_laws::normalize()`.
El despacho directo de búsqueda de pruebas para tácticas personalizadas con nombre desde
`proof by custom_tactic()` aún está en proceso de integración en `verum verify`; utilice
tácticas integradas (`auto`, `omega`, `cases`, `refl`, `apply`) para descargar
obligaciones de extremo a extremo hoy.
:::

---

### Ejemplo de táctica ejecutable {#runnable-tactic-example}

Ejecute un archivo autónomo cuyo teorema queda cerrado mediante la táctica integrada `auto` junto con un `main` ejecutable:

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. El modelo de ejecución {#1-the-execution-model}

Una táctica se ejecuta durante la fase de búsqueda de pruebas de
`verum verify`, después de que el comprobador de tipos haya elaborado el
enunciado del teorema y antes de la validación del término de prueba.

```mermaid
flowchart LR
    A[Enunciado del teorema<br/>AST elaborado] --> B[Analizador de tácticas<br/>TacticExpr]
    B --> C[compile_tactic +<br/>tactic_laws::normalize]
    C --> D[Ejecutor de<br/>TacticCombinator]
    D -->|subobjetivos| D
    D -->|término de prueba| E[Validación del núcleo]
    E --> F[Teorema comprobado]
```

Las expresiones de táctica superficiales (`grammar/verum.ebnf` `tactic_expr`)
se analizan en `verum_ast::decl::TacticExpr` (distinta de la representación
interna `verum_smt::user_tactic::TacticExpr`), se compilan en árboles
`TacticCombinator` mediante `compile_tactic` y se normalizan a través de
`verum_smt::tactic_laws::normalize()` antes de su ejecución.

En el nivel de la biblioteca estándar de Verum (`core.math.tactics`), la
ejecución de tácticas se modela mediante `ProofState` y `TacticResult`:

| Variante | Semántica |
|---|---|
| `TacticResult.Success { remaining_goals }` | La táctica tuvo éxito; una lista `remaining_goals` vacía cierra la prueba, mientras que las entradas no vacías representan subobjetivos abiertos. |
| `TacticResult.Failure { reason }` | La táctica no pudo cerrar ni hacer avanzar el objetivo; `reason` contiene el texto de diagnóstico. |

---

## 2. Escribir una táctica {#2-writing-a-tactic}

### 2.1 Gramática de declaración {#2-1-declaration-grammar}

Las tácticas personalizadas se declaran con la palabra clave `tactic`
(`tactic_decl` en `grammar/verum.ebnf`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // enlaces let, if/else, match, fail(...) y expresiones de táctica
}
```

Los parámetros aceptan tanto categorías del DSL de tácticas (`Expr`, `Type`,
`Tactic`, `Hypothesis`, `Int`, `Prop`) como tipos concretos arbitrarios de
Verum (como `Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>`), con valores
predeterminados opcionales.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

Las tácticas polimórficas parametrizadas pueden restringir parámetros de tipo y
componer otras tácticas con nombre:

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

Dentro del bloque de prueba de un teorema, invoca las tácticas personalizadas
por su nombre (con argumentos de tipo opcionales y paréntesis):

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 Tipos de estado de prueba y objetivo (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

La biblioteca estándar expone el modelo de datos del estado de prueba en
`core/math/tactics.vr`:

```verum
// Fuente: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

Las funciones auxiliares en `core.math.tactics` manipulan `ProofState`
directamente:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — construye un
  estado de prueba inicial a partir de proposiciones de nivel superior.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult`
  — aplica una función de táctica que transforma el estado.
- `all_solved(state: ProofState) -> Bool` — devuelve `true` cuando
  `state.goals` está vacía.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState`
  — antepone una hipótesis local al objetivo enfocado.
- `close_goal(state: ProofState) -> ProofState` — descarta el objetivo
  enfocado tras su descarga.

### 2.3 Flujo de control dentro de bloques de tácticas {#2-3-control-flow-inside-tactic-blocks}

Los cuerpos de bloques de tácticas (`tactic_stmt` en `grammar/verum.ebnf`)
admiten enlaces locales `let`, cadenas `if`/`else`, despacho con `match` y
salidas explícitas `fail(expr)`:

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle no es una metafunción registrada"}
`@llm_oracle` no está registrada en `verum_ast::meta_fn::REGISTRY`. En posición
de expresión ordinaria, llamar a una `@name(...)` desconocida se rechaza con
`error<E0410>: unknown meta-function`. Dentro de un cuerpo `tactic`, el cuerpo
se analiza sin comprobación de metafunciones en posición de expresión; lea el
bloque anterior como la forma prevista de una táctica de oráculo más que como
un oráculo ejecutable en tiempo de ejecución.
:::

### 2.4 Composición y combinadores {#2-4-composition-and-combinators}

Las tácticas se componen con los combinadores de bloque y de lista definidos
por `grammar/verum.ebnf` (`tactic_expr`):

```verum
// Intenta alternativas en orden; el primer éxito gana (la forma de bloque usa `;`).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// La forma de lista usa `,` entre corchetes.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// Composición secuencial: aplica primero `split`, luego `auto` a los subobjetivos.
tactic split_and_close() {
    split; auto
}

// Intenta con respaldo explícito.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// Repite hasta punto fijo (`repeat(n)` está reservado en grammar/verum.ebnf
// y aún no es aceptado por verum_fast_parser).
tactic simplify_loop() {
    repeat { simp }
}

// Aplica a cada objetivo abierto restante, o enfoca el objetivo activo (`focus(n)`
// está reservado en grammar/verum.ebnf y aún no es aceptado por verum_fast_parser).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. Combinadores de tácticas: el álgebra {#3-tactic-combinators-the-algebra}

Internamente, `compile_tactic` desciende las expresiones de táctica
superficiales a árboles `TacticCombinator` (`Single`, `AndThen`, `OrElse`,
`Repeat`, `TryFor`, `WithParams`, `IfThenElse`, `ParOr`).

Doce leyes semánticas rigen estos combinadores. La lista completa reside en
[el catálogo de tácticas](/es/docs/tooling/tactic-catalogue#the-12-algebraic-laws),
respaldada por `crates/verum_smt/src/tactic_laws.rs` — la fuente única de
verdad leída por el simplificador, la CLI `verum tactic laws` y
`verum_verification::tactic_combinator`.

Dos identidades algebraicas son especialmente importantes:

- El elemento identidad para la composición secuencial (`;`) es **`skip`**
  (una repetición de cero iteraciones de `Simplify`: tiene éxito sin efecto).
- El elemento identidad para la alternancia (`|`) es **`fail`**
  (`Single(Custom("fail"))`: siempre falla).

La composición secuencial `(; , skip)` y la alternancia `(| , fail)` forman
cada una un monoide, lo que permite la normalización canónica sin alterar la
semántica de la prueba.

---

## 4. Leyes algebraicas y normalización {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` es un simplificador de punto fijo
invocado sobre cada salida `Ok` de `compile_tactic`. Para cuando una táctica
compilada llega al ejecutor, la asociación por la derecha y la eliminación de
identidades ya se han ejecutado.

### 4.1 Leyes de reescritura principales {#4-1-core-rewrite-laws}

| Ley | Enunciado |
|---|---|
| L1 Identidad izquierda de AndThen | `skip ; t ≡ t` |
| L2 Identidad derecha de AndThen | `t ; skip ≡ t` |
| L3 Asociatividad de AndThen | `(a ; b) ; c ≡ a ; (b ; c)` (forma canónica asociada a la derecha) |
| L4 Identidad izquierda de OrElse | `fail \| t ≡ t` |
| L5 Identidad derecha de OrElse | `t \| fail ≡ t` |
| L6 Asociatividad de OrElse | `(a \| b) \| c ≡ a \| (b \| c)` (forma canónica asociada a la derecha) |
| L7 Despliegue cero de Repeat | `Repeat(t, 0) ≡ skip` |
| L8 Despliegue uno de Repeat | `Repeat(t, 1) ≡ t` |
| L9 Idempotencia de OrElse (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

**No** se simplifica: `t ; t ≡ t`. Los efectos secundarios de trazado del
solucionador y los contadores de estadísticas pueden diferir entre
invocaciones repetidas, por lo que la idempotencia de AndThen se omite
deliberadamente. L9 se aplica únicamente a tácticas hoja `Single`, donde el
cortocircuito garantiza que la segunda rama nunca se ejecute si la primera
tiene éxito.

### 4.2 Por qué importa la normalización {#4-2-why-normalization-matters}

Los nodos de metaprogramación como `Quote` y `GoalIntro` se compilan a pasos
`skip` en la capa de combinadores. Ejecutar `normalize()` dentro de
`compile_tactic` elimina los envoltorios redundantes `AndThen(skip, body)` y
produce árboles de combinadores canónicos deterministas, de modo que tácticas
estructuralmente equivalentes resulten iguales entre paquetes.

---

## 5. Primitivas de metaprogramación {#5-meta-programming-primitives}

Cuatro metatácticas de la biblioteca estándar residen en
`core/proof/tactics/meta.vr` y se asignan a las variantes `Quote`, `Unquote` y
`GoalIntro` de `verum_smt::user_tactic::TacticExpr`:

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` captura una expresión de táctica como un valor de primera clase
sin ejecutarla. (No existe abreviatura con comillas invertidas en el analizador
léxico; `quote { ... }` es la forma gramatical). Al compilar, `Quote(t)`
desciende a `skip()` — los efectos de la táctica interna no se disparan hasta
que un `unquote` coincidente la ejecuta.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` empalma una táctica citada en el contexto de prueba actual y
la ejecuta. El invariante de ida y vuelta `Unquote(Quote(t)) ≡ t` se impone
estructuralmente mediante `compile_tactic`, que elimina directamente los
envoltorios redundantes quote/unquote.

### 5.3 `goal_intro` y `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` toma una instantánea del objetivo de prueba actual en un
manejador local que puede inspeccionarse o pasarse a tácticas auxiliares;
`hypotheses_intro` toma una instantánea de la lista de hipótesis locales. Las
tácticas posteriores que transformen el estado de prueba no mutan
retroactivamente una instantánea anterior.

---

## 6. Pruebas y tácticas conscientes de axiomas de marco {#6-framework-axiom-aware-tactics}

Coloca los atributos `@framework(id, "citation")` en declaraciones `axiom`,
`theorem`, `lemma` o `corollary` (`verum_fast_parser` actualmente descarta
atributos externos en elementos `tactic`, y `verum audit --framework-axioms`
inspecciona declaraciones `Theorem`, `Lemma`, `Corollary` y `Axiom`):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

El identificador de marco en `@framework(id, "citation")` es un identificador
sin comillas (no un literal de cadena). Para inspeccionar cada cita de marco
en el proyecto y rastrear qué teoremas dependen de un axioma dado, ejecuta:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

Consulta [Axiomas de marco](./framework-axioms.md) para el modelo de confianza
y las reglas de citación.

---

## 7. Diagnósticos y perfilado {#7-diagnostics-and-profiling}

### 7.1 Diagnósticos de fallo de tácticas {#7-1-tactic-failure-diagnostics}

Cuando una táctica no logra cerrar un objetivo, el verificador informa el paso
de táctica que falló junto con el objetivo residual y las hipótesis en ámbito:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 Perfilado del tiempo de verificación {#7-2-profiling-verification-time}

Usa `--profile-obligation` para inspeccionar el tiempo de verificación por
obligación (incluidas las pruebas de teoremas y comprobaciones de contratos) y
`verum smt-stats` para las estadísticas agregadas del solucionador y por
teoría:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. Empaquetado modular de tácticas {#8-modular-tactic-packaging}

Para compartir una familia de tácticas específicas de dominio entre módulos o
cogs, declara elementos `tactic` parametrizados en un módulo dedicado y
reexpórtalos con `public mount`:

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

Los módulos aguas abajo montan toda la familia con
`mount my_cog.ring_tactics.*;`, igual que `core.proof.tactics` reexporta sus
ocho submódulos.

---

## 9. Pruebas de tácticas {#9-testing-tactics}

Prueba las funciones auxiliares del estado de prueba con funciones `@test`
estándar y ejercita las declaraciones `tactic` personalizadas sobre
declaraciones `theorem` representativas:

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

Ejecuta pruebas unitarias con `verum test` (filtrando con `--filter`) y
verifica los teoremas descargados por tácticas con `verum verify`:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. Guías de autoría {#10-authoring-guidelines}

Mantén las tácticas personalizadas predecibles y mantenibles siguiendo cinco
reglas prácticas:

1. **Protege los bucles `repeat`.** Un `repeat { smt }` sin cota puede quedar
   girando sobre objetivos indecidibles; prefiere pasos de simplificación que
   terminen o envuelve pasos falibles en `try { ... } else { ... }` (ten en
   cuenta que `repeat(n)` acotado está reservado en EBNF y aún no se analiza).
2. **Evita nombres de hipótesis frágiles.** Los usuarios renombran enlaces
   locales; prefiere tácticas que busquen por forma de proposición
   (`assumption`, `contradiction`, `rewrite`) en lugar de fijar nombres de
   variables locales.
3. **Mantén las tácticas puras.** Las tácticas se ejecutan durante la
   elaboración y búsqueda de pruebas; no dependas de E/S externa ni de estado
   mutable oculto.
4. **Proporciona motivos de fallo claros.** Al llamar a `fail(...)`, incluye el
   requisito previo faltante o la forma de objetivo no soportada para que quien
   llama pueda actuar según el diagnóstico.
5. **Cita siempre los axiomas de marco.** Cada marcador
   `@framework(id, "citation")` debe llevar una cadena de cita no vacía; los
   marcadores mal formados hacen fallar `verum audit --framework-axioms`.

---

## 11. Distribución de la biblioteca estándar de tácticas {#11-stdlib-tactic-library-layout}

La biblioteca estándar de tácticas (`core/proof/tactics/`) se organiza en
**ocho** archivos temáticos que declaran **56** tácticas (todas reexportadas
públicamente por `core/proof/tactics/mod.vr`):

| Archivo | Tácticas | Cantidad |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

Total: **56 tácticas declaradas** en **8 archivos**.
`mount core.proof.tactics.*;` pone toda la biblioteca en ámbito; las
importaciones específicas por tema como `mount core.proof.tactics.arithmetic.*;`
son idiomáticas cuando solo se necesita una familia.

Las tácticas algebraicas, categóricas y de HoTT específicas de dominio
(`ring_law`, `field_law`, `group_law`, `lattice_law`, `category_law`,
`category_simp`, `functor_law`, `cubical`, `descent_check`, `topos_simp`,
`homotopy`, `oracle`, `norm_num`, `decide`, `assumption`, `contradiction`)
residen adicionalmente en `core.math.tactics`.

---

## 12. Registro de paquetes de tácticas {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` vincula los nombres de
tácticas en la capa de dependencias de cogs en lugar de hacerlo como
intrínsecos codificados del compilador. Da servicio a cuatro ámbitos de
consumidor:

1. **Stdlib (ámbito `Stdlib`)** — `core.proof.tactics.*`.
2. **Proyecto de usuario (ámbito `Project`)** — declaraciones `tactic`
   locales en los archivos `.vr` del proyecto actual.
3. **Cogs importados (ámbito `ImportedCog`)** — paquetes de tácticas de
   terceros añadidos al manifiesto del proyecto (p. ej. mediante
   `verum deps add <package>`).
4. **CLI del verificador** — resolución de nombres para referencias a tácticas
   en guiones de prueba.

### 12.1 Sombreado {#12-1-shadowing}

La búsqueda recorre los ámbitos en un orden determinista de precedencia:

```text
Project > ImportedCog (orden de registro) > Stdlib
```

Gana la primera coincidencia. Una táctica local del proyecto sombrea a una
táctica de un cog importado o de la biblioteca estándar con el mismo nombre y,
entre cogs importados, gana de forma determinista el paquete registrado antes.

### 12.2 Registro duplicado y conflictos de ámbito {#12-2-duplicate-registration-and-scope-conflicts}

Registrar el mismo par `(package, name)` dos veces devuelve
`E701 duplicate_tactic_registration`. Registrar un paquete bajo dos ámbitos
distintos (por ejemplo, una vez como `Project` y otra como `Stdlib`) devuelve
`E702 package_scope_conflict`.

---

## 13. Véase también {#13-see-also}

- [Pruebas](./proofs.md) — tácticas integradas y sintaxis de pruebas estructuradas.
- [Herramientas → Catálogo de tácticas](../tooling/tactic-catalogue.md) — las
  12 leyes algebraicas de combinadores y los subcomandos CLI `verum tactic`.
- [Núcleo confiable](./trusted-kernel.md) — las reglas del núcleo que
  comprueban los términos de prueba nativos.
- [Axiomas de marco](./framework-axioms.md) — citas explícitas de confianza
  auditadas en un corpus.
- [Referencia → tácticas](../reference/tactics.md) — referencia sintáctica
  para los bloques `proof by …`.
