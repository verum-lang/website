---
sidebar_position: 6
title: Cúbica y HoTT
description: "Documentación de Verum: Cúbica y HoTT."
locale: "es"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/es/docs/verification/cubical-hott"
---

# Teoría de tipos cúbica y HoTT {#cubical-type-theory-and-hott}

El sistema de tipos de Verum incluye un fragmento **cúbico** — tipos de caminos,
tipos inductivos superiores y univalencia computacional. Esto permite
un razonamiento ecuacional que SMT plano no puede expresar.

:::caution{title="Ejecución de las operaciones de caminos"}

El intérprete de bytecode evalúa un camino reflexivo en cualquiera de los extremos del intervalo.
Para un punto entero, esta función devuelve `54`.

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

Si el punto es en sí mismo una función, llamar al resultado de la aplicación del camino
en el intérprete lanza `callable ownership requires a declared function carrier`.
En el descenso (*lowering*) AOT nativo (`crates/verum_codegen/src/llvm/instruction.rs`),
`CubicalSubOpcode::PathRefl` desciende directamente a IR nativa
(`lower_value_identity`), mientras que `CubicalSubOpcode::PathApp` falla
explícitamente durante el descenso a LLVM con `LlvmLoweringError::unsupported`
en lugar de emitir símbolos de enlazado sin resolver.

El comprobador de código fuente examina los operandos de las expresiones `@builtin_*`,
incluidos los cuerpos de clausuras. Rastrea los préstamos que un resultado puede sacar fuera del
llamador. Por ejemplo, devolver `@builtin_refl(&x)` como referencia a
una variable local `x` es rechazado.

El comprobador de código fuente aún puede aceptar una entrada de tipo `HottPath<Int>(2, 5)`
como un resultado de tipo `HottPath<Int>(5, 2)`. Una prueba de simetría requiere
invertir el camino.
:::

La función `core.math.hott.happly<A: Copy, B>(f, g, p, x)` toma un camino
entre dos funciones y lo aplica en un punto `x` de tipo `A`. Evaluar
el camino puede usar ese punto repetidamente. La restricción `Copy` evita que una
referencia exclusiva sea duplicada a través de los resultados.

Los argumentos de `core.math.cubical.Square<A>` comienzan con las cuatro esquinas
`a00, a01, a10, a11`. El borde superior va de `a00` a `a01`, el inferior
de `a10` a `a11`, el izquierdo de `a00` a `a10` y el derecho de
`a01` a `a11`. El comprobador de código fuente acepta un borde invertido
en esta frontera.

## Inicio rápido {#quick-start}

Construya un camino de reflexividad (`refl(x)`) que atestigüe `HottPath<T>(x, x)`
desde `core.math.hott`:

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## Por qué cúbica {#why-cubical}

La igualdad tradicional es una de dos:
- **Proposicional**: `a == b` es una proposición; las pruebas viven en un
  universo separado.
- **Definicional**: `a ≡ b` si se reducen a la misma forma normal;
  demasiado gruesa.

La **igualdad de caminos** es mejor: `HottPath<A>(a, b)` es un _camino
continuo_ de `a` a `b` en el tipo `A`. Los caminos se componen, se invierten y
transportan valores — y son computacionales, lo que significa que
`transport refl x` realmente se reduce a `x`.

## Tipos de caminos {#path-types}

`core/math/hott.vr` de la stdlib declara el tipo y sus formas de
introducción / eliminación. Estas son las firmas canónicas
— el compilador enlaza cada `@builtin_*` a una
suboperación VBC `CubicalExtended` mediante las ramas
`@builtin_refl` / `@builtin_transport` / `@builtin_sym` /
`@builtin_trans` en
`verum_vbc::codegen::expressions::try_compile_builtin`.

```verum
// Camino en el tipo A de a a b. Conceptualmente una función del
// intervalo [0, 1] a A tal que p(i0) = a y p(i1) = b.
public type HottPath<A>(a: A, b: A) is @builtin_path;

// Reflexividad
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// Inverso (simetría)
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// Concatenación (transitividad)
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

Una declaración `@builtin_path` vincula un tipo portador y dos extremos.
Ambos tipos de extremo deben resolverse a ese portador en el módulo declarante.
Un alias de tipo transparente puede nombrar al portador.

Ambas formas alcanzan sus ramas de generación de código y emiten la
suboperación `CubicalExtended` correspondiente. El comprobador de tipos acepta el espacio de nombres `builtin_`;
el descenso debe preservar la operación seleccionada.

## El intervalo `I` {#the-interval-i}

`core.math.hott` suministra los dos extremos cerrados `i0` e `i1`. La inversión
los intercambia. Meet selecciona el extremo inferior y join selecciona el extremo
superior. Cada una de estas operaciones toma coordenadas de tipo `I`.

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` compara dos extremos y devuelve `Bool`.

## Transporte {#transport}

El transporte mueve un valor a lo largo de un camino a nivel de tipos:

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

Propiedad clave: `transport(refl(A), x) ≡ x` se reduce definicionalmente.
El transporte a lo largo de un camino no reflexivo realiza el cálculo codificado en
el camino — para caminos de univalencia, esta es la función de equivalencia.

## Tipos inductivos superiores {#higher-inductive-types}

Los HIT permiten constructores de caminos:

```verum
// Círculo: un punto y un lazo no trivial.
type Circle is
    | Base
    | Loop() = Base..Base;

// Intervalo: dos extremos y un camino entre ellos.
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// Truncamiento proposicional: dos elementos cualesquiera son iguales por camino.
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

La coincidencia de patrones sobre un HIT debe manejar tanto constructores de valor como
de camino; el compilador comprueba la coherencia.

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## Univalencia computacional {#computational-univalence}

El axioma de univalencia dice: _la equivalencia de tipos implica igualdad de tipos_.
El normalizador cúbico de Verum implementa esto computacionalmente.
`ua` se declara como un axioma de Verum en `core/math/hott.vr`:

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

Como `ua` se declara en `core/math/hott.vr` sin un atributo `@framework(...)`,
no es reportado por `verum audit --framework-axioms` (que enumera declaraciones
anotadas con `@framework`). Con una equivalencia concreta, el transporte a lo
largo de `ua(e)` se reduce según las reglas del normalizador cúbico
(implementadas en `verum_smt/src/cubical_tactic.rs`):

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

El núcleo nombrado implementa `Transport` ordinario sobre reflexividad y
reducción reflexiva de `PathOver` en
`crates/verum_kernel/src/support.rs::normalize_core`. Estas reglas no
establecen las obligaciones completas de fibración de Kan.

Los términos nombrados en bruto `CoreTerm::HComp` y `CoreTerm::Glue` se rechazan
con un error `UnsupportedCubical`. Su sintaxis se conserva para diagnósticos,
pero ni el tipado ni la normalización interpretan nombres de variables como
evidencia de cara ni asignan reglas generales a términos arbitrarios
`CoreTerm::HComp` o `CoreTerm::Glue`. Un esquema de regla exportado abstracto o
una entrada de catálogo no establece la aceptación por parte del núcleo
nombrado.

El álgebra de caras en `crates/verum_kernel/src/cofibration.rs` suministra uniones
finitas canónicas, intersecciones, implicación y restricción a extremos. Sus formas
normales inmutables eliminan contradicciones, cláusulas duplicadas y cláusulas absorbidas.
El analizador sintáctico de verificación desciende hacia esta álgebra compartida solo después de comprobar
todas las dimensiones mencionadas contra un alcance explícito, incluidas dimensiones
cuyas apariciones desaparecen durante la simplificación. Esto comprueba la fórmula de
cara; no descarga las obligaciones restantes del término cúbico.
En particular, `(i = 0) ∨ (i = 1)` no es todo el intervalo.

`crates/verum_kernel/src/interval.rs` proporciona un álgebra de intervalo de De Morgan
separada: extremos, dimensiones, intersección (meet), unión (join), involución y sustitución.
Sus expresiones canónicas preservan `i ∧ ~i ≠ 0` y `i ∨ ~i ≠ 1`; tratar los
intervalos como valores booleanos invalidaría el razonamiento cúbico. La proyección de
extremos proyecta una expresión de intervalo en el álgebra de caras compartida.
`Context::extend_dimension` y `Context::check_interval` comprueban un espacio de
nombres de dimensiones separado en `crates/verum_kernel/src/ctx.rs`.
`Context::assume_face` añade suposiciones de cara con alcance; `entails_face`
comprueba cobertura e `intervals_equal` comprueba la igualdad de intervalos bajo
cada disyunto de la suposición. Las dimensiones libres conservan toda su
estructura de De Morgan: coincidir únicamente en sus extremos es insuficiente.
Los errores de alcance se rechazan incluso bajo suposiciones contradictorias. La
sustitución general de intervalos sobre caras conmuta con la proyección de
extremos.

De forma independiente de `CoreTerm::Glue` en bruto,
`crates/verum_kernel/src/total_glue.rs` proporciona **reglas derivadas de pegado
estricto** sobre el fragmento acotado `Pi`/`Sigma`/`Path` (como máximo 256 nodos
AST y profundidad de anidación 16 por entrada, registro de axiomas vacío y
niveles de universo cerrados coincidentes):

- **Cara total (`GlueIndex` / `TotalGlue`):** `GlueIndex::introduce` comprueba
  un isomorfismo estricto (`f : T → A`, `g : A → T`, sección definicional,
  retracción y coherencia triangular) en una cara implicada dentro de un
  `Context` no contradictorio, devolviendo un testigo de grafo `Sigma`
  comprobado cuyos `TotalGlue::unglue` y `GlueIndex::unglue_function` se
  reproducen mediante juicios ordinarios `Pi`/`Sigma`/`Path`.
  `GlueIndex::unglue_from_equivalence` valida cada campo de una
  `GlueEquivalence` especializada (`forward`, `backward`, `fwd`, `bwd` y la
  `proof` anidada `GlueHalfAdjoint`) frente a caminos definicionales estrictos
  antes de derivar `T → A`.
- **Cobertura parcial finita (`GlueCover` / `PartialGlue`):**
  `GlueCover::introduce` comprueba un portador global y una base con un sistema
  finito de paredes que cubre una cara con alcance (como máximo 8 cláusulas en
  total y 16 literales por cláusula), verifica la cobertura exacta de paredes y
  el acuerdo por pares en solapamientos sobre fibras, ambas aplicaciones y
  puntos en toda intersección no vacía de paredes, y admite proyección global
  (`project`), restricción a una sola pared (`restrict`), reindexación de
  intervalo (`reindex`), abstracción de parámetros (`unglue_function`) e
  instanciación de términos (`instantiate`) con caminos reproducibles
  `GlueAgreement`.

Las expresiones de intervalo no son términos ordinarios en un universo fibrante.
Estas reglas derivadas de pegado estricto cubren únicamente isomorfismos
estrictos en el fragmento acotado `Pi`/`Sigma`/`Path`; no proporcionan ligadores
generales de caminos cúbicos, composición general de Kan `HComp`, equivalencias
dependientes arbitrarias ni reglas de tipado y reducción para `CoreTerm::Glue`
en bruto o valores de tiempo de ejecución VBC.

El término nombrado `Transport(p, x)` requiere `p : Path(Type(u), A, B)`
y `x : A`, y devuelve un término de `B`. Se reduce a `x` solo cuando `p`
normaliza a `Refl(A)`. Los caminos neutrales permanecen explícitos. Los nombres locales tales como
`i1`, `true` o `1` no conllevan autoridad computacional. El término nombrado
serializado usa la etiqueta `Transport` con campos `path` y `value`; las cargas útiles heredadas
`Transp` con un argumento de regularidad son rechazadas.

Esta operación no implementa el `transp` cúbico generalizado. Esa operación
requiere un intervalo tipado y un juicio de constancia en la cara especificada,
como se describe en las [reglas de transporte de Cubical Agda](https://agda.readthedocs.io/en/latest/language/cubical.html#transport).
El núcleo nombrado no proporciona ese juicio. Su regla de reflexividad
pertenece a la eliminación de identidad ordinaria y no debe presentarse como
la igualdad definicional de Cubical Agda.

Para `PathOver(M, p, x, y)`, el núcleo nombrado requiere evidencia
`p : Path(B, a, b)`, una familia `M : B → U` y extremos
`x : M(a)` e `y : M(b)`. Una anotación de tipo camino no puede sustituir a la
evidencia de camino. `PathOver(M, Refl(a), x, y)` se reduce al camino
homogéneo `Path(M(a), x, y)`. Los extremos coincidentes de un lazo por lo demás neutral
no autorizan esta reducción. Este es el caso reflexivo de caminos
dependientes descrito en [A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf).
La eliminación inductiva superior sigue rechazada hasta que se compruebe su evidencia
de coherencia de caminos; consulta [limitaciones actuales](/es/docs/architecture/verification-pipeline#current-limitations).

## Inventario de Cubical Agda {#cubical-agda-inventory}

El archivo exportado `verification/external/agda/KernelSoundness.agda` describe
la sintaxis y enumera nombres de reglas soportadas y omisiones. El modo cúbico de Agda
puede comprobar estas declaraciones. El artefacto no contiene ninguna derivación de
transporte, composición ni pegado para el comprobador de Verum. El comprobador nativo
rechaza `HComp` y `Glue` donde se requeriría evidencia de frontera.
La reproducción desde CLI ejecuta Lean, Coq e Isabelle. [Verificación con demostradores externos](/es/docs/architecture/external-prover-verification)

Aplicaciones:
- **Tipos cociente**: expresar `Q = A / R` como un HIT, demostrar la propiedad
  universal y usarla computacionalmente.
- **Codificaciones de propiedades computacionales**: mónadas libres y manejadores como
  equivalencias entre fragmentos de programa.
- **Formalización matemática**: grupos, anillos, categorías donde
  «equivalente» e «igual» no deben divergir.

## Borrado de pruebas {#proof-erasure}

La maquinaria cúbica se **borra** durante la generación de código VBC
(`verum_compiler::phases::proof_erasure`). Los caminos, transportes y casos de
camino de HIT se compilan a operaciones de identidad / paso directo. Tu código se ejecuta a
máxima velocidad; los tipos son una herramienta en tiempo de compilación.

## `Equiv<A, B>` {#equiv}

Una equivalencia es una función `A → B` emparejada con una inversa bilateral
más el paquete completo de coherencia HoTT. `core/math/hott.vr` de la stdlib
declara el tipo como:

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

El registro almacena cuatro valores de función pura separados. Dentro de `core.math.hott`,
`(e.forward)(a)` aplica la función almacenada en `e.forward` a `a`.
Un módulo importador no puede leer estos campos privados. El campo `proof`
transporta el testigo cuasi-inverso `IsEquiv<A, B>`.

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* Coherencia HoTT — las dos formas de mostrar
                   f(g(f(a))) = f(a) coinciden */
};
```

La construcción dentro de `core.math.hott` suministra las cuatro funciones y
el registro de prueba. Los tipos de los campos permiten suministrar las cuatro funciones
de forma independiente.

## Tácticas para cúbica {#tactics-for-cubical}

La gramática expone tres tácticas específicas para cúbica en su
producción `tactic_name`: `cubical`, `category_simp` y
`category_law`, además del verificador de descenso `descent_check`.

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` despacha hacia el normalizador cúbico
(`verum_smt::cubical_tactic`), que normaliza igualdades `lhs == rhs`
sobre `CubicalNorm` — cubriendo la reducción de caminos (las ocho reglas
anteriores) y la normalización de transporte a lo largo de `refl` / `ua(e)` /
`sym(ua(e))`. La comprobación general de coherencia de casos de caminos en HIT
y las reducciones de `Glue` / `Unglue` no están implementadas en
`verum_smt::cubical_tactic` (las reglas estrictas derivadas de Glue residen
por separado en `verum_kernel::total_glue`).

Consulta `verum_smt/src/cubical_tactic.rs` para el enrutamiento.

## Limitaciones {#limitations}

- **Igualdad decidible** en el fragmento cúbico no es universal;
  algunos objetivos de caminos requieren términos de prueba, no `by auto`.
- **La coincidencia de patrones en HIT** requiere pruebas de coherencia para ramas en
  constructores de caminos — el compilador las emite cuando la obligación es
  sintáctica; en caso contrario se las pide al usuario.
- **Rendimiento**: la reducción cúbica puede ser costosa en tiempo de compilación
  para código fuertemente tipado con cocientes. El almacenamiento en caché lo mitiga.
- **La superficie de stdlib publicada informa `Unit`.** Las declaraciones anteriores
  funcionan cuando las escribes tú mismo — un `type MyPath<A>(a, b)
  is @builtin_path;` local con su constructor `@builtin_refl` compila y
  se ejecuta. Llamar a los ARCHIVADOS no funciona: `mount core.math.hott.{refl};
  let x: Int = refl(7);` responde `expected 'Int', found 'Unit'`, de modo que el
  archivo no conservó el tipo de retorno declarado de `refl`. Todo lo demás en
  esta página — el axioma, el normalizador, las suboperaciones — está presente y
  comprobado.

## Cuándo usar {#when-to-use}

- Formalización de estructuras algebraicas (grupos, monoides, anillos).
- Tipos cociente que deban realmente computar.
- Equivalencias de programas / propiedades computacionales que quieras usar como reescrituras.
- Investigación — aplicaciones de HoTT en tu dominio.

Para la mayor parte del código Verum — CRUD, protocolos, lógica de sistemas — los tipos de
refinamiento y dependientes son suficientes. La cúbica está ahí cuando la necesitas.

## Véase también {#see-also}

- **[Tipos dependientes](/es/docs/language/dependent-types)** — Σ, Π, caminos
  a nivel de superficie; cómo se intercalan con el resto del
  lenguaje.
- **[Pruebas](/es/docs/verification/proofs)** — DSL de tácticas y el
  papel del núcleo al recomprobar cada término de prueba cúbico.
- **[Axiomas de marco](/es/docs/verification/framework-axioms)** —
  postulación de resultados externos afines a HoTT (∞-topos de Lurie HTT,
  coherencia de Baez–Dolan, supercohesión de Schreiber DCCT) cuya
  mecanización queda fuera del alcance.
- **[Arquitectura → Integración SMT](/es/docs/architecture/smt-integration)**
  — despacho de tácticas cúbicas.
- **[Arquitectura → Núcleo confiable](/es/docs/architecture/trusted-kernel)**
  — reglas de caminos soportadas y los límites de aceptación nativa de pruebas.
