---
sidebar_position: 2
title: proof
description: "Paquetes de código portador de pruebas, reflexión de refinamientos, instantáneas de contrato previas al estado, biblioteca estándar de tácticas y declaraciones de puente con el núcleo."
status: partial
status_detail: "core.proof.pcc es estable y core.proof.{reflection, contracts_old, kernel_bridge} cuentan con cobertura parcial bajo el intérprete (reflexibilidad de refinamientos, ContractsSnapshot previa al estado y análisis de obligaciones de marco, y alias portadores K-Refine); core.proof.tactics permanece sin auditar. Los contenedores de pruebas en tiempo de ejecución conservan artefactos y no establecen por sí mismos la aceptación lógica."
locale: "es"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/es/docs/stdlib/proof"
---

# `core.proof` — Infraestructura de pruebas {#core-proof-proof-infrastructure}

`core.proof` se ubica en **Ring 4 (`language-services` en `core/rings.toml`)** y
proporciona la infraestructura de pruebas de la biblioteca estándar de Verum:
paquetes de código portador de pruebas (*Proof-Carrying Code*), reflexión de
refinamientos, análisis de marcos de contratos previos al estado, la biblioteca
estándar de tácticas y declaraciones de puente con el núcleo.

`core.proof` declara sus cinco submódulos sin reexportarlos en la raíz, de modo
que los consumidores montan únicamente la subsuperficie específica que necesitan
(por ejemplo, `mount core.proof.pcc.*;` o `mount core.proof.tactics.*;`).

:::warning{title="Los contenedores y puentes no establecen la aceptación lógica"}
Los contenedores en tiempo de ejecución en `core.proof` conservan artefactos y
metadatos de pruebas; construir un `ProofBundle`, adjuntar `@verify(certified)` o
citar una declaración `kernel_bridge` **no** constituye aceptación lógica. El
verificador portable de pruebas y el elaborador de código fuente con ámbito son
independientes de estos portadores en tiempo de ejecución; consulte el
[perfil de verificación](../verification/knowledge-systems.md).

El modelo `core.verify.kernel_v0` de la biblioteca es igualmente distinto del
núcleo nativo y no debe interpretarse como una implementación verificada ni como
una prueba de solidez del núcleo de producción.
:::

## Cómo elegir un submódulo de pruebas {#choosing-a-proof-submodule}

| Necesidad | Usar | Módulo |
| --- | --- | --- |
| Empaquetar y consultar certificados de prueba SMT direccionados por contenido en módulos VBC | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Reflejar funciones puras de Verum en declaraciones SMT-LIB y axiomas definitorios | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Rastrear instantáneas de contrato previas al estado `old(...)` y calcular obligaciones de marco | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Componer tácticas de prueba estándar (aritméticas, lógicas, estructurales, de reescritura y meta) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| Referenciar alias de precondición K-Refine y tipos de puente con el núcleo `@framework` | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, declaraciones de puente | `core.proof.kernel_bridge` |
| Configurar niveles/certificados de verificación gradual o lógicas modales, lineales y de separación | [`core.verify`](./verify) o [`core.logic`](./logic) | Módulos hermanos de verificación y lógica |

## Inicio rápido {#quick-start}

Ensamble un `ProofBundle` direccionado por contenido mediante `core.proof.pcc` (verificado **stable** bajo el intérprete):

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## Mapa de módulos {#module-map}

| Submódulo | Función | Elementos clave |
|---|---|---|
| `core.proof.pcc` | Paquetes de prueba al estilo de Necula direccionados por contenido | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Reflexión de funciones puras a declaraciones y axiomas SMT-LIB | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Instantáneas de contrato previas al estado `old(...)` y análisis de marcos | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Biblioteca estándar de tácticas (8 submódulos reexportados mediante `mount core.proof.tactics.*;`) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | Alias de precondiciones K-Refine y puentes `@framework` hacia intrínsecos del núcleo | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 puentes estrictos parametrizados, 20 puentes sin argumentos |

---

## Código portador de pruebas — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` representa paquetes de pruebas al estilo de Necula: un módulo
VBC puede transportar certificados para los objetivos SMT que descargó su
compilación, de modo que los consumidores posteriores puedan reverificar las
pruebas sin conexión y sin invocar al compilador completo.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // hash determinista del objetivo SMT-LIB

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // objetivo SMT-LIB renderizado
    public solver: Text,                 // p. ej., "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // término de prueba nativo del solver (base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` y `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Los certificados se almacenan en un `Map<Text, ProofCertificate>` indexado por
el resumen del hash del objetivo, lo que proporciona búsqueda **O(1) amortizado**
(`bundle_lookup`) y consultas de tamaño en **O(1)** (`bundle_size`). Las
estadísticas acumuladas residen en `b.metadata`:

- `empty_bundle` inicializa `certificate_count` y `total_duration_ms` en `0`.
- `bundle_add` es idempotente ante colisiones de hash de objetivo: reemplazar un
  resumen existente actualiza `total_duration_ms` según la diferencia de
  duración sin contar doblemente `certificate_count`.
- `bundle_remove` elimina una entrada obsoleta y decrementa ambos contadores
  cuando el resumen está presente (devolviendo el paquete sin cambios en caso
  contrario).
- `bundle_clear` descarta todos los certificados y reinicia ambos contadores
  preservando `compiler_version` y `source_path`.

`GoalHash` y `ProofCertificate` implementan `PartialEq`, `Eq`, `Display` y
`Debug`; `GoalHash` también implementa `Hash` y `Clone`. Para combinar dos
paquetes, pliegue `bundle_add` sobre las entradas del mapa `certificates` del
segundo paquete.

### Ejemplo {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### Incrustación en VBC {#embedding-into-vbc}

`verum_vbc` serializa un `ProofBundle` en la sección `proof_certificates` del
archivo VBC cuando `@verify(certified)` está activo. Un consumidor puede confiar
en el certificado según su política de despliegue, reverificarlo sin conexión
pasando `cert.goal_text` y `cert.proof_object` al verificador, o rechazar los
archivos con paquetes ausentes o inválidos.

---

## Reflexión de refinamientos — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` expone el modelo de datos y el renderizador SMT-LIB que
permite que predicados de usuario puros, totales y cerrados aparezcan como
axiomas definitorios en el solver SMT en lugar de permanecer como símbolos no
interpretados.

### `ReflectedFunction` y guardas de inyección SMT-LIB {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Debido a que los axiomas reflejados entran en cada consulta posterior al solver,
la construcción aplica una validación estricta según SMT-LIB v2.6 para evitar la
inyección de cláusulas:

- `parameters.len()` debe ser igual a `parameter_sorts.len()`.
- `name` y cada nombre de parámetro deben satisfacer `is_smtlib_simple_symbol`
  (letra ASCII no vacía o puntuación de símbolo simple de SMT-LIB v2.6 seguida
  de los mismos caracteres más dígitos; los símbolos entrecomillados `|...|` se
  rechazan intencionadamente).
- `return_sort` y cada tipo (*sort*) de parámetro deben satisfacer
  `is_smtlib_sort_safe` (no vacío, como máximo 256 bytes, paréntesis
  equilibrados y sin `;`, `|`, `"`, `\`, DEL ni bytes de control C0 distintos
  de espacio y tabulador).
- `reflected_fn` entra en pánico ante una violación; `try_reflected_fn` devuelve
  `Maybe.None` para entradas no confiables o deserializadas.

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Una función supera la compuerta de solidez si y solo si se cumplen las tres
condiciones: pura (sin propiedades computacionales `Mutates` / `IO` / `Async` /
`Fallible`), demostrablemente total y cerrada (haciendo referencia únicamente a
sus parámetros y a símbolos ya reflejados). `ReflectabilityVerdict` implementa
`PartialEq`, `Eq`, `Display` y `Debug`.

### Representación en SMT-LIB {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` emite `(declare-fun NAME (S1 ... Sn) S)`.
- `to_smtlib_axiom` emite
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`, o
  `(assert (= (NAME) BODY))` para funciones nularias — manteniéndose dentro de
  fragmentos de primer orden sin requerir `define-fun-rec`.

### Ejemplo {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## Instantáneas de contrato previas al estado — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` proporciona las estructuras de datos de la biblioteca
estándar y el verificador de análisis de marcos para poscondiciones que comparan
el estado posterior a la ejecución con el estado previo a la ejecución mediante
`old(expr)` (como en Eiffel, JML, Dafny y SPARK).

:::note{title="Por qué el módulo se llama contracts_old"}
El sufijo `_old` hace referencia al **operador de instantánea previa al estado
`old(expr)`** en las poscondiciones de funciones — **no** es un marcador de
obsolescencia. Este módulo está vigente y es fundamental para funciones mutantes
cuyas cláusulas `ensures` hacen referencia a valores previos a la llamada.
:::

### Tipos y operaciones {#types-and-operations}

Las instantáneas están respaldadas por `Map<Text, Text>` y las poscondiciones/marcos
por `Set<Text>`, de modo que las búsquedas y comprobaciones de pertenencia se
ejecutan en tiempo **O(1) amortizado** y el análisis de marcos se ejecuta en
tiempo **O(|old_refs| + |modifies|)**.

| Tipo | Constructores y funciones | Semántica |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Mapa previo al estado indexado por nombre de ubicación; la última escritura prevalece; `Maybe.None` (sin rastreo) es distinto de `Maybe.Some("")` (cadena vacía rastreada) |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | Referencia abstracta a una ubicación capturada por `old(...)` |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | Rastrea las ubicaciones leídas mediante `old(...)` y las ubicaciones restringidas en el estado posterior |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Declara el conjunto de ubicaciones que una función tiene permitido modificar |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | Informa `locations_to_snapshot`, `unconstrained_modifications` (modificadas en el marco pero nunca referenciadas mediante `old(...)`) y `redundant_old_refs` (referenciadas mediante `old(...)` fuera del marco, por lo tanto tautológicamente iguales al estado posterior) |

### Ejemplo: comprobación de obligaciones de marco para un contrato mutante {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Modela: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // Añadir una ubicación modificada sin restricción hace aflorar una advertencia
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Biblioteca estándar de tácticas — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` organiza las tácticas de prueba integradas de Verum en ocho
submódulos temáticos y los reexporta todos públicamente, de modo que un único
`mount core.proof.tactics.*;` incorpora la biblioteca completa al ámbito. Las
definiciones locales de tácticas del proyecto sombreadan a los cogs importados,
que a su vez sombreadan a la biblioteca estándar.

### 1. Básicas (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

Cerradores estructurales sin SMT que se prueban primero en las escaleras de descarga:

| Táctica | Comportamiento |
|---|---|
| `refl()` | Cierra reflexividad sintáctica (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`); no simplifica |
| `assumption()` | Cierra el objetivo usando la hipótesis local coincidente declarada más recientemente |
| `trivial()` | Ejecuta `first { refl; assumption; simp }` |
| `exact(term: Expr)` | Cierra el objetivo con un término de prueba suministrado explícitamente y comprobado estructuralmente por el núcleo |
| `by_axiom(name: Text)` | Busca y aplica un axioma registrado por nombre, preservando su atribución de marco para auditorías |

### 2. Aritmética (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

Ordene los intentos aritméticos en bloques `first { ... }` del más económico
(`norm_num` / `omega`) al más costoso (`nlinarith`):

| Táctica | Fragmento |
|---|---|
| `norm_num()` | Normalización de literales constantes (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Aritmética lineal entera sin cuantificadores (LIA) sobre `Int` con escalado constante |
| `linarith()` | Aritmética lineal real/racional (LRA) sobre `Float` / `Real` |
| `nlinarith()` | Aritmética polinómica no lineal sobre enteros y reales |
| `ring()` | Normalización polinómica de anillos conmutativos (más rápida que SMT no lineal para identidades puras de anillo) |
| `field()` | Normalización de cuerpos que admite división; emite condiciones laterales `denominator != 0` |

### 3. Lógicas (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| Táctica | Comportamiento |
|---|---|
| `intro()` / `intro_as(name: Text)` | Introduce un antecedente de implicación (`P -> Q`) o un ligador universal (`forall x: T. P(x)`) |
| `split()` | Divide un objetivo conjuntivo `P && Q` en subobjetivos `P` y `Q` |
| `left()` / `right()` | Se compromete con la rama izquierda o derecha de un objetivo disyuntivo `P \|\| Q` |
| `witness(term: Expr)` | Suministra un testigo `t` para un objetivo existencial `exists x: T. P(x)` |
| `auto()` | Caballo de batalla predeterminado: `trivial` → `simp` → `intro` → conectivos estructurales → respaldo `smt` |
| `smt()` | Despacho al solver SMT enrutado por capacidad |
| `blast()` | Búsqueda en paralelo en portafolio a través de múltiples tácticas (gana el primer éxito) |
| `by_contradiction()` | Demostración clásica por contradicción (niega el objetivo y deriva `False`) |

### 4. Estructurales (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Consume los principios de inducción y análisis de casos derivados para tipos
suma inductivos de Verum (`type T is A | B(...)`):

| Táctica | Comportamiento |
|---|---|
| `induction(var: Hypothesis)` | Inducción estructural sobre `var`, abriendo un subobjetivo por constructor con hipótesis de inducción para posiciones recursivas |
| `induction_on(measure: Expr)` | Inducción bien fundada sobre una medida decreciente `m: T -> Nat` |
| `destruct(var: Hypothesis)` | División de casos no inductiva sobre las variantes de `var` con nombres nuevos de carga útil |
| `destruct_as(var: Hypothesis, names: List<Text>)` | División de casos nombrando explícitamente cada carga útil de constructor |
| `case(prop: Expr)` | División clásica de casos sobre una proposición (`P` y `¬P`) |
| `cases(var: Hypothesis)` | Abreviatura para `destruct` seguido de cerrar cada rama con `trivial` / `auto` |

### 5. Reescritura (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| Táctica | Comportamiento |
|---|---|
| `simp()` | Normaliza con el conjunto activo de simplificación hasta alcanzar punto fijo |
| `simp_with(lemmas: List<Expr>)` | Ejecuta el simplificador restringido a una lista explícita de lemas |
| `rewrite(eq: Expr)` | Reescribe apariciones de `a` en `b` dado `eq: a == b` |
| `rewrite_reverse(eq: Expr)` | Reescribe apariciones de `b` en `a` dado `eq: a == b` |
| `unfold(name: Text)` / `fold(name: Text)` | Expande o vuelve a plegar una definición anotada con `@logic` |
| `change(new_goal: Expr)` | Reemplaza el objetivo por una expresión definicionalmente igual |
| `symm()` | Invierte `a == b` a `b == a` |
| `trans(mid: Expr)` | Divide `a == c` en `a == mid` y `mid == c` |
| `congr()` | Congruencia sobre símbolos de cabeza coincidentes (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Combinadores (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| Táctica | Semántica superficial / programática |
|---|---|
| `skip()` / `fail()` | Identidades monoidales: `skip` tiene éxito sin cambiar el estado; `fail` siempre falla |
| `seq(first: Tactic, then: Tactic)` | Composición secuencial (`first; then`) ejecutando `then` sobre cada subobjetivo producido por `first` |
| `orelse(primary: Tactic, fallback: Tactic)` | Prueba `primary`; ante un fallo ejecuta `fallback` (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | `try { body }` de mejor esfuerzo (equivalente a `body \| skip`) |
| `repeat_n(count: Int, body: Tactic)` | Repetición acotada hasta `count` pasos (se detiene si falla o si el objetivo no cambia) |
| `repeat_until_done(body: Tactic)` | Repetición no acotada que se detiene automáticamente cuando el objetivo deja de cambiar |
| `first_of(alternatives: List<Tactic>)` | Prueba alternativas en orden y conserva el primer éxito |
| `all_goals(body: Tactic)` | Aplica `body` de forma independiente a cada subobjetivo abierto; falla si falla algún subobjetivo |
| `focus(index: Int, body: Tactic)` | Restringe la ejecución al `index`-ésimo subobjetivo |
| `case_focus(label: Text, body: Tactic)` | Enfoca un subobjetivo con nombre introducido por `intro_as` o `case` |
| `per_goal_split(branches: List<Tactic>)` | Distribuye `branches` uno a uno entre los subobjetivos abiertos (falla si los conteos no coinciden) |
| `solve(body: Tactic)` | Guarda de descarga total: ejecuta `body` y falla si queda algún objetivo abierto |

Leyes algebraicas de combinadores aplicadas por el simplificador de tácticas:

- `skip ; t ≡ t` y `t ; skip ≡ t` (identidad izquierda/derecha para secuenciación)
- `(t ; u) ; v ≡ t ; (u ; v)` (asociatividad)
- `fail | t ≡ t` y `t | fail ≡ t` (identidad izquierda/derecha para alternancia)
- `repeat_n(0, t) ≡ skip` y `repeat_n(1, t) ≡ t`
- `solve { skip } ≡ fail` siempre que queden objetivos abiertos

### 7. Razonamiento hacia adelante (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| Táctica | Comportamiento |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | Demuestra un hecho intermedio `ty` mediante `proof` y lo enlaza como `name` en el contexto de hipótesis local |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Aplica un lema con argumentos explícitos de instanciación de tipos/términos en orden de declaración |

### 8. Metaprimitivas de tácticas (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| Táctica | Comportamiento |
|---|---|
| `quote(body: Tactic)` | Difiere una expresión de táctica como un manejador manipulable |
| `unquote(handle: Tactic)` | Ejecuta un manejador de táctica citado (satisface la ley estructural de ida y vuelta `unquote(quote(t)) ≡ t`) |
| `goal_intro()` | Captura una instantánea por valor inmutable de la expresión de objetivo actual para despacho basado en forma |
| `hypotheses_intro()` | Captura una instantánea por valor de la lista actual de hipótesis locales |

### Ejemplo: combinación de encadenamiento hacia adelante y guardas de descarga {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## Puente con el núcleo — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` expone declaraciones de axiomas `@framework`
emparejadas con despachadores algorítmicos del núcleo en `crates/verum_kernel/`
(inspeccionables mediante `verum audit --kernel-intrinsics` y
`verum audit --kernel-discharged-axioms`).

:::warning{title="Frontera de confianza"}
Cada declaración en `core.proof.kernel_bridge` es un axioma `@framework`, no un
cuerpo de prueba independiente en Verum. Citar un axioma puente registra la
dependencia respecto al módulo correspondiente del núcleo en Rust en el grafo de
auditoría; no construye un modelo semántico concreto ni descarga premisas de
teoremas independientes.
:::

### Alias de precondiciones K-Refine {#k-refine-precondition-aliases}

Cuatro alias de tipos de refinamiento elevan las precondiciones del despachador
del núcleo directamente a los tipos de los argumentos para que las llamadas
inválidas fallen en tiempo de construcción de tipos bajo la regla `K-Refine` del
núcleo antes de alcanzar el despachador:

| Alias | Definición | Función |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Tamaños de diagrama no vacíos, conteos de fibras y conteos de niveles de testigo |
| `NonNegInt` | `Int{>= 0}` | Niveles ordinales no negativos, índices de truncamiento e índices de universo |
| `CatLevelGte1` | `Int{>= 1}` | Niveles de $(\infty, 1)$-categoría o superiores (p. ej. rectificación, factorización epi-mono) |
| `True` | `Bool{== true}` | Testigos booleanos de precondición obligatorios (axiomas de Giraud, Pronk BF1–BF5, condiciones SAFT) |

### Puentes parametrizados estrictos {#strict-parameterised-bridges}

| Axioma | Parámetros | Rutina subyacente del núcleo |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | Regla del núcleo `identity_is_equivalence` |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### Puentes con el núcleo sin argumentos {#zero-argument-kernel-bridges}

| Familia | Axiomas |
|---|---|
| Yoneda y extensiones de Kan | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Fibraciones y rectificación | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Adjunciones y subcategorías reflexivas | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Equivalencias, límites y truncamiento | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Factorización, fracciones y topos | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Fundamentos, tácticas y compuertas de auditoría | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## Estado de conformidad {#conformance-status}

| Submódulo | Estado | Suite de conformidad y notas |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — `GoalHash`, `ProofCertificate`, `ProofBundle` añadir/buscar/eliminar/limpiar/idempotencia |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` e `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — `ContractsSnapshot` previa al estado (`None` frente a `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame` y `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | Ocho submódulos estándar de tácticas |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — alias portadores K-Refine (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); los axiomas `@framework` de puente con el núcleo van por separado |

## Véase también {#see-also}

- **[Verificación → reflexión de refinamientos](/es/docs/verification/refinement-reflection)** — guía de usuario para la reflexión con `@logic`.
- **[Verificación → pruebas](/es/docs/verification/proofs)** — sintaxis de teoremas y lemas que producen certificados de prueba.
- **[Verificación → DSL de tácticas](/es/docs/verification/tactic-dsl)** — escritura de tácticas y combinadores personalizados.
- **[Verificación → contratos](/es/docs/verification/contracts)** — poscondiciones `requires`, `ensures` y `old(...)`.
- **[Verificación → núcleo de confianza](/es/docs/verification/trusted-kernel)** — arquitectura del verificador nativo de pruebas.
- **[Arquitectura → integración SMT](/es/docs/architecture/smt-integration)** — cómo consume el solver los axiomas reflejados y los certificados.
- **[Arquitectura → bytecode VBC](/es/docs/architecture/vbc-bytecode)** — la sección `proof_certificates` de un archivo VBC.
- **[Stdlib → verify](/es/docs/stdlib/verify)** — niveles de verificación, política de intentos, certificados e inventarios de solidez.
- **[Stdlib → meta](/es/docs/stdlib/meta)** — `core.meta.tactic` y metaprogramación en tiempo de compilación.
