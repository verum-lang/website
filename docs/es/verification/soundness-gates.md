---
sidebar_position: 30
title: "Puertas de solidez en la validación de pruebas"
description: "Documentación de Verum: Puertas de solidez en la validación de pruebas."
locale: "es"
canonicalId: "verification/soundness-gates"
canonicalSha256: "96312dd90a122c86"
slug: "/es/docs/verification/soundness-gates"
---

# Puertas de solidez en la validación de pruebas {#soundness-gates-in-proof-validation}

El validador de pruebas
(`verum_verification::proof_validator`) se sitúa entre los términos de prueba
suministrados por el usuario y el núcleo. Su cometido es convertir cada ruta
de «confiar en el usuario» en una puerta de verificación explícita que o bien
acepta una prueba por una razón real, o bien la rechaza con un diagnóstico.
Esta página enumera las puertas de solidez que resguardan cada regla de prueba,
qué ocurre cuando salta la puerta y cómo ampliar el conjunto de puertas al
añadir una nueva regla.

:::note{title="Dos capas de puertas distintas"}
Las puertas documentadas aquí son las **puertas de `proof_validator`** —
el comprobador de árboles de prueba de alto nivel que elabora tácticas y
pruebas estructuradas escritas por el usuario en términos comprobables por el núcleo.

Existe una **segunda** capa de puertas de solidez dentro del propio núcleo
confiable (`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` +
`verum_kernel::kernel_registry::KernelV0Kernel`): las cuatro correcciones
DEFECT (completitud η, desbordamiento de universo, `whnf` acotado por
combustible, tipo reclamado es un tipo), la puerta `Neutral::NStuck` de
aplicación (`App`) sobre no-función, y el contrato de acuerdo unánime
impuesto por el
[diferencial de tres núcleos](../architecture/three-kernel-differential.md).
Un fallo en cualquiera de las capas se detecta de forma independiente —
ambas capas juntas implementan la cadena completa de solidez.
:::

La regla arquitectónica en todas las puertas es la misma: **el validador
nunca avanza de estado a partir de un término de prueba a menos que el
término corresponda estructuralmente al objetivo que afirma descargar**.
La similitud sintáctica no es una prueba de propiedad matemática; compartir
forma bajo el operador incorrecto no es igualdad.

## Catálogo de puertas {#catalogue-of-gates}

### `apply` — reglas de inferencia definidas por el usuario {#apply-user-defined-inference-rules}

Ruta: `validate_apply` → `apply_inference_rule` → rama comodín (*catch-all*).

La rama comodín pasa por `lookup_registered_rule`, que lee
`self.inference_rules` poblado mediante
`register_inference_rule(name, premises, conclusion)`. **No hay respaldo**
hacia «confiar en el usuario» cuando el nombre de la regla es desconocido:
la puerta devuelve
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`
con una sugerencia que apunta a `register_inference_rule` como solución.

La comprobación de aridad ocurre en la misma puerta: el usuario debe
suministrar exactamente el número de premisas que declara el esquema de la
regla; de lo contrario, `"rule '<name>' expects N premises, got M"`.

### `forall_elim` / `exists_intro` — reglas de cuantificadores {#forallelim-existsintro-quantifier-rules}

Ruta: `apply_inference_rule` → ramas `"forall_elim" | "univ_elim"` y
`"exists_intro" | "exist_intro"`.

La puerta `forall_elim` exige que `premises[0]` sea sintácticamente
`ExprKind::Forall { .. }`. La puerta `exists_intro` exige que la conclusión
esperada sea sintácticamente `ExprKind::Exists { .. }`. Sin estas puertas,
ambas reglas aceptaban cualquier premisa + cualquier resultado esperado,
reproduciendo la fuga de solidez de la rama comodín.

La concordancia completa de orden superior (verificar que `expected = body[x := t]`
para algún `t`) se sigue por separado; las puertas de forma actuales detectan
el mal uso habitual de aplicar estas reglas a términos no cuantificados.

### `Hypothesis { id, formula }` — referenciar una hipótesis {#hypothesis-id-formula-referencing-a-hypothesis}

Ruta: `validate_hypothesis`.

Se disparan tres puertas:

1. **Cordura**: `formula == expected` (la fórmula del usuario coincide con
   la afirmación).
2. **Referencia**: `h{id}` está en ámbito.
3. **Contenido**: la hipótesis en `h{id}` lleva realmente `formula` como su
   proposición. Sin esta puerta, una hipótesis `h0 : P` podría ser
   reetiquetada por el usuario como prueba de `Q` siempre que `Q == expected`
   sintácticamente.

El desajuste en (3) devuelve
`ValidationError::PropositionMismatch { expected, actual }`.

### `Rewrite { hypothesis, ... }` — sustitución mediante igualdad {#rewrite-hypothesis-substitution-via-equality}

Ruta: `try_rewrite` (proof_search) y `try_rewrite_at`.

La hipótesis nombrada se resuelve mediante `find_hypothesis_index`.
La hipótesis resuelta debe ser estructuralmente `Binary { op: Eq, .. }`;
de lo contrario la puerta devuelve
`"rewrite: hypothesis '<name>' is not an equality"`. No hay respaldo que
busque la primera igualdad ignorando el nombre — se respeta la elección
de hipótesis del usuario, incluido el diagnóstico cuando esa elección es
errónea.

El recorrido recursivo `try_rewrite_once` cubre la forma completa de
`ExprKind` — `Call`, `MethodCall`, `Field`, `TupleIndex`, `Index`, `Tuple`,
`Array`, `Cast`, `Pipeline`, `NullCoalesce`, `Try` — de modo que la
concordancia de subtérminos alcanza dentro de llamadas a funciones y
literales estructurados, no solo árboles aritméticos o booleanos.

### `Exact { term }` — descarga por exhibición {#exact-term-discharging-by-exhibition}

Ruta: `apply_exact` (tactic_evaluation).

Descarga el objetivo solo cuando el término cumple una de estas condiciones:

1. Un `Path` cuyo nombre se resuelve a una hipótesis cuya proposición es
   estructuralmente igual al objetivo — la forma canónica `exact h`.
2. La propia expresión del objetivo, por igualdad estructural (cubre el
   literal `true ⊢ true`, igualdades reflexivas y la reexposición literal
   del objetivo).

Cualquier otra cosa devuelve `TacticError::Failed` indicando la forma del
término de prueba y el objetivo que no logró descargar.

### `Commutativity { left, right }` — ecuación algebraica {#commutativity-left-right-algebraic-equation}

Ruta: `validate_commutativity` → `is_commutative_pair`.

El operador debe figurar en una lista blanca de operadores matemáticamente
conmutativos: `Add`, `Mul`, `And`, `Or`, `Eq`, `Ne`, `BitAnd`, `BitOr`,
`BitXor`. Cualquier otro (notablemente `Sub`, `Div`, `Imply`, `Lt`, `Le`,
`Gt`, `Ge`, `Concat`, `Shl`, `Shr`, `In`) devuelve `false` en el comparador
estructural incluso cuando los operandos están intercambiados
sintácticamente. Sin esta puerta, se aceptaban pruebas de «conmutatividad»
de `5 - 3 = 3 - 5`.

La rama `Call` de `is_commutative_pair` devuelve `false` de forma
incondicional — el validador no asume que las funciones arbitrarias definidas
por el usuario sean conmutativas. Registrar funciones conmutativas
específicas es una extensión futura.

### `QuickExplain { unsat_core, explanation }` — conclusión de núcleo insatisfacible {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

Ruta: `validate_quick_explain`.

Semántica de `QuickExplain`: la conjunción de `unsat_core` es
insatisfacible, por lo que la regla concluye `False`. La conclusión es el
literal `false` independientemente del tamaño del núcleo. Antes de la
corrección, solo la rama de núcleo vacío comprobaba `expected == False`;
la rama no vacía continuaba hasta una aceptación incondicional, por lo que
un usuario podía suministrar cualquier lista de núcleo insatisfacible y
afirmar proposiciones arbitrarias.

Tras la corrección, la puerta es uniforme: `expr_eq(make_false(), expected)`
tanto para núcleos vacíos como no vacíos. Un desajuste devuelve un
diagnóstico que indica el tamaño del núcleo y lo que afirmó el usuario.

La solidez completa del núcleo insatisfacible — volver a comprobar la
conjunción con SMT para confirmar que realmente es insatisfacible — se sigue
por separado.

### `ApplyDef { def_proof, original, name }` — despliegue de definición {#applydef-defproof-original-name-definition-unfolding}

Ruta: `validate_apply_def`.

La semántica de la regla es «desplegar la definición `name` en `original`
para obtener `expected`». La puerta exige que `def_proof.conclusion()` sea
un `Binary { op: Eq, .. }` — la forma de una igualdad definicional
`name == body`. Sin esta puerta, un usuario podía emparejar cualquier prueba
de `expected` con afirmaciones arbitrarias de `original`/`name`; antes de
la corrección, `def_proof` podía concluir cualquier cosa mientras igualara a
`expected`.

La solidez completa de `apply-def` — verificar que
`expected = original[name := body]` — requiere maquinaria de sustitución y
se sigue por separado. La puerta de forma detecta el mal uso más habitual:
un `def_proof` que ni siquiera es una igualdad definicional.

### `SkHack { formula, skolemized }` — forma de premisa de Skolemización {#skhack-formula-skolemized-skolemization-premise-shape}

Ruta: `validate_sk_hack`.

La Skolemización es la transformación `∃x. P(x) → P(f(free_vars))`.
La puerta exige que `formula.kind` sea `ExprKind::Exists { .. }` — de lo
contrario `SkHack` se está aplicando a una fórmula no existencial y la regla
no puede dispararse de forma sólida. Antes de la corrección, el parámetro
`formula` estaba ligado a `_` y se ignoraba por completo, de modo que un
usuario podía Skolemizar cualquier término (el literal `true`, una
expresión aritmética, cualquier cosa) siempre que `skolemized == expected`
coincidiera sintácticamente.

La solidez completa de la Skolemización — verificar que
`skolemized = body[x := f(free_vars)]` para algún `f` fresco — requiere
sustitución de orden superior y se sigue por separado. La puerta de forma
cubre el mal uso más habitual: aplicar `SkHack` a una fórmula que no es
existencial en absoluto.

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — reescrituras de cuantificadores {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

Ruta: `validate_pull_quantifier`, `validate_push_quantifier`,
`validate_elim_unused_vars`.

Cada regla tiene un prerrequisito estructural sobre su fórmula de entrada:

- **Pull**: `(∀x.P) ∧ Q → ∀x.(P ∧ Q)` exige que la entrada sea un
  `Binary { left, right, .. }` donde al menos un operando es un cuantificador.
  De lo contrario no hay nada que extraer hacia fuera.
- **Push**: `∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)` exige un cuantificador cuyo
  cuerpo sea un `Binary { .. }`. De lo contrario no hay estructura interna
  hacia la que empujar el cuantificador.
- **ElimUnusedVars**: `∀x.P → P` (cuando x ∉ FV(P)) exige que la entrada
  sea un cuantificador. Las fórmulas no cuantificadas no tienen nada que
  eliminar.

Antes de la corrección, los tres validadores tenían su parámetro `_formula`
ligado a `_` y lo ignoraban por completo; solo se comprobaba
`result == expected`. Un usuario podía aplicar cualquiera de estas
«reescrituras» a un literal `true` y la regla pasaba. Tras la corrección,
cada regla rechaza las entradas con forma incompatible mediante un
diagnóstico que nombra la fórmula que falló la comprobación de forma. Las
comprobaciones completas de variables libres y frescura se siguen por separado.

### `IffOEq { iff_proof, left, right }` — bicondicional a igualdad orientada {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

Ruta: `validate_iff_oeq`.

Después de validar `iff_proof` internamente y comprobar la forma de la
afirmación `(left = right) == expected`, la puerta verifica que
`iff_proof.conclusion()` sea estructuralmente `Binary { op: Iff | Eq,
left: l, right: r }` donde `l == left` y `r == right`. Sin esta puerta, un
usuario podía emparejar una prueba de equivalencia de `P <=> Q` con una
afirmación `A = B` para `A`, `B` no relacionados — antes de la corrección
se aceptaba el desajuste porque la prueba de equivalencia validaba
internamente y `(A = B) == expected` coincidía.

La simetría NO se infiere silenciosamente: `B <=> A` no satisface una
afirmación de `A = B` aunque la igualdad sea conmutativa, porque la puerta
comprueba la forma estructural en lugar de la equivalencia semántica — la
simetría explícita debe provenir de un paso de prueba separado.

### `Distributivity { formula }` — ecuación algebraica {#distributivity-formula-algebraic-equation}

Ruta: `validate_distributivity` → `is_distributivity_shape`.

La fórmula debe coincidir estructuralmente con una de las formas canónicas
de distributividad para uno de los pares de operadores reconocidos
`(outer, inner)`:

| Externo (`Outer`) | Interno (`Inner`) | Dominio |
|-------------------|-------------------|---------|
| `Mul` | `Add` | aritmético |
| `And` | `Or` | lógico |
| `Or` | `And` | lógico, dual |
| `BitAnd` | `BitOr` | bit a bit |
| `BitOr` | `BitAnd` | bit a bit, dual |

Se comprueban ambas direcciones: distributividad por la izquierda
`a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)` y distributividad por
la derecha `(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)`. La
comparación de subexpresiones utiliza `expr_eq`, de modo que funcionan
subexpresiones arbitrarias — la regla es estructural, no literal. Una
fórmula como `BoolLit(true)` no coincide con ninguna forma y es rechazada.

### Condiciones de reglas de reescritura — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

Ruta: `validate_rewrite_rule_application` → para cada
`rule.conditions[i]`: `discharge_rewrite_condition`.

Una reescritura condicional (p. ej. `safe_div(a, b) → a / b` que requiere
`b ≠ 0`) solo es sólida cuando cada condición instanciada se cumple. La
puerta acepta exactamente cuatro formas:

1. El literal `true`.
2. Igualdad reflexiva `x == x`.
3. La condición coincide con un axioma registrado.
4. La condición coincide con una hipótesis actualmente en ámbito.

Cualquier otra cosa devuelve
`ValidationError::RewriteError { "unverified condition" }` nombrando la
condición. No hay aceptación silenciosa — sin una de estas concordancias
estructurales, la reescritura se rechaza con una sugerencia de solución
que apunta a `register_axiom` / `add_hypothesis`.

### `recheck_with_smt` — traducción de hipótesis {#recheckwithsmt-translating-hypotheses}

Ruta: `recheck_with_smt`.

Cada hipótesis en ámbito se traduce a una expresión SMT mediante el traductor
compartido y se afirma en el solucionador. Las hipótesis que no se traducen
limpiamente se omiten (conservador sólido — opera sin esa suposición en lugar
de afirmar una verdad vacua). Antes de la corrección, el bucle ligaba una
nueva constante `Bool::new_const(name)` y afirmaba **eso**, descartando por
completo la proposición de la hipótesis. El solucionador veía cada hipótesis
como `h0 := true` sin importar su contenido; las recomprobaciones que debían
haber encontrado contraejemplos pasaban en silencio.

### `recheck_with_smt` — seguimiento de géneros para variables libres {#recheckwithsmt-sort-tracking-for-free-variables}

Ruta: `interpolation::quantifier_eliminate`.

Recorre el AST de la fórmula mediante
`collect_typed_variables_from_bool` para recopilar el género real de cada
variable (`Int`, `Bool`, `Real`, `Bool`, …). La construcción de variables
ligadas utiliza `Dynamic::fresh_const(name, &sort)` para que el
cuantificador existencial ligue las mismas constantes SMT que aparecen libres
en el cuerpo. Antes de la corrección, todas las variables tomaban `Bool` por
defecto, lo que dejaba la táctica QE operando sobre un cuantificador vacuo
(SMT distingue las constantes por nombre Y género, así que `Bool::new_const("x")`
no liga a una `Int::new_const("x")` libre).

## Contexto de hipótesis {#hypothesis-context}

`HypothesisContext::iter_propositions` recorre cada hipótesis en cada
ámbito, ofreciendo al código de comprobación de solidez una vía O(n) para
reconocer que una proposición objetivo está asumida actualmente sin importar
a qué nombre fue ligada. Lo utilizan `discharge_rewrite_condition` y puertas
ad hoc que necesitan reconocer una condición instanciada como ya presente en
el contexto.

## Hipótesis tipadas como Bool {#bool-typed-hypotheses}

El motor de búsqueda de pruebas mantiene un registro poblado externamente
`bool_typed_hypotheses: HashSet<Text>`. Quien llama registra una hipótesis
como `Bool` mediante `register_bool_hypothesis(name)`. Cuando el flujo
`cases_on h` encuentra una hipótesis con forma `Path` cuyo nombre está en
este conjunto, divide en dos subobjetivos: uno con `hyp == true` y otro con
`hyp == false` como hipótesis derivadas (no literales booleanos desnudos —
las igualdades conectan la rama elegida de vuelta con la variable analizada).

El motor arranca con el registro vacío: no hay heurísticas fijas del tipo
«este nombre parece un Bool». La condición de `Bool` proviene del contexto de
tipado de quien llama.

## Metadatos de tipos variante {#variant-type-metadata}

Un único registro, `variant_map: HashMap<TypeName, Vec<CtorName>>` poblado
mediante `register_variant_type(type_name, ctors)`, dirige múltiples puertas:

- **Análisis de casos por constructor** (`try_cases_on`): un `Call` cuya
  cabeza está en alguna variante registrada produce un subobjetivo por cada
  constructor registrado de esa variante.
- **Inferencia de tipo de variable** (`infer_variable_type`): recorre el
  objetivo y las hipótesis buscando formas `var == Ctor(...)`, consulta
  `Ctor` en `variant_map` y devuelve el tipo padre. Sin heurísticas de
  nombres, sin recurrir por defecto a «Nat».
- **Búsqueda de constructores para inducción** (`get_type_constructors`):
  lee los nombres de constructores del registro; los metadatos de argumentos
  recursivos proceden del registro paralelo `variant_recursive_args` poblado
  mediante `register_variant_recursion`.

El motor de pruebas no contiene conocimiento fijo de nombres de tipos de la
biblioteca estándar. Toda decisión consciente de tipos variante fluye a
través de los registros.

## Lectura de un diagnóstico de solidez {#reading-a-soundness-diagnostic}

Cuando salta una puerta, el diagnóstico contiene información suficiente para
localizar el paso de prueba infractor y su solución. Formas típicas:

- `unknown inference rule '<name>'. Register it via ProofValidator::register_inference_rule before referencing it in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' — register it as an axiom or introduce it as a hypothesis before rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical distributivity shape`
- `induction: type '<name>' is not registered. Call ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the variant type via register_variant_type, or attach the type to a hypothesis like '<var> == SomeCtor(...)'.`

Cada diagnóstico indica qué falló, por qué y la llamada de API que lo
corrige. El validador nunca emite un «proof failed» genérico — si la táctica
del usuario es incorrecta, sabe exactamente qué puerta saltó.

## Adición de una nueva regla {#adding-a-new-rule}

Al implementar `validate_<new_rule>`:

1. Identifica la **premisa estructural** de la que depende la regla (p. ej.,
   «la fórmula debe ser una igualdad con dos mitades», «la premisa debe estar
   cuantificada»).
2. Implementa esa premisa como un predicado `is_<shape>` separado para poder
   ejercitarlo independientemente en las pruebas.
3. La función validadora llama primero a `is_<shape>(args)`; un desajuste
   devuelve `ValidationError::ValidationFailed` con un diagnóstico que
   nombra la forma real y la forma esperada.
4. **Nunca** devuelvas `Ok(expected.clone())` después de una pasada sin
   efectos (*no-op*). La rama comodín de `apply_inference_rule` fue el origen
   de múltiples fugas de solidez (véanse las suites de regresión
   `inference_rule_soundness.rs` y `commutativity_soundness.rs`) precisamente
   porque tomaba ese atajo.

## Corpus de pruebas de regresión {#regression-test-corpus}

Cada puerta queda fijada por una prueba de regresión que construye un
término de prueba que antes de la corrección habría pasado en silencio y
afirma que tras la corrección es rechazado. El corpus reside en la suite de
pruebas de `verification`:

- `inference_rule_soundness.rs` — reglas desconocidas + aridad + puertas de
  forma de cuantificadores.
- `hypothesis_content_check.rs` — puerta de contenido de hipótesis.
- `rewrite_condition_soundness.rs` — puerta de reescritura condicional.
- `recheck_smt_hypothesis_translation.rs` — contexto de recomprobación SMT.
- `expr_eq_alpha_equivalence.rs` — α-equivalencia en `expr_eq_with_binding`.
- `commutativity_soundness.rs` — lista blanca de operadores conmutativos.
- `exact_tactic_soundness.rs` — verificación estructural de `exact`.
- `vcgen_errdefer_normal_path.rs` — errdefer sin efecto en la ruta normal.
- `iff_oeq_soundness.rs` — vínculo entre `iff_proof` y el par afirmado en
  `IffOEq`.
- `apply_def_soundness.rs` — puerta `def_proof` debe concluir igualdad en
  `ApplyDef`.

En todo el corpus, cada ruta de «por ahora, simplemente confía en el usuario»
documentada en el código fuente tiene al menos una prueba negativa que
ejercita la puerta de solidez.
