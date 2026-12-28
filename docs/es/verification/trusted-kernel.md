---
sidebar_position: 4
title: "Núcleo confiable"
description: "Documentación de Verum: Núcleo confiable."
locale: "es"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/es/docs/verification/trusted-kernel"
---

# El núcleo confiable {#the-trusted-kernel}

Verum cuenta con un pequeño comprobador de términos de prueba y una infraestructura de
verificación más amplia en el mismo crate. Esta página describe el cálculo mínimo de
certificados y los mecanismos de auditoría a su alrededor. Un certificado aceptado
establece el juicio formal comprobado por ese punto de entrada, sujeto a su
implementación y entorno de ejecución.

| Superficie | Rol |
|---|---|
| `proof_checker` | Comprobación directa de certificados cerrados de tipos dependientes e inducción ordinaria |
| `proof_checker_nbe` | Algoritmo alternativo de conversión y comprobación para el mismo fragmento |
| `kernel_v0` y `KernelRuleId` | Descripciones de arranque (*bootstrap*), manifiestos de reglas y requisitos de metateoría declarados |

La [frontera arquitectónica](../architecture/trusted-kernel.md) distingue
estas superficies del cálculo más amplio `CoreTerm` y de las atestaciones SMT. El
[perfil de sistemas de conocimiento](./knowledge-systems.md) describe su admisión y
uso reproducibles en Noesis.

---

## Inicio rápido {#quick-start}

Ejecute un lema de punto medio acotado y su función ejecutable correspondiente a través de la canalización de obligaciones de prueba:

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. Por qué LCF y por qué tan pequeño {#1-why-lcf-and-why-so-small}

La vía de términos de prueba sigue el principio de comprobador confiable pequeño, también
central en los sistemas de estilo LCF y los asistentes de pruebas modernos. La construcción de
pruebas puede ser compleja; la aceptación queda determinada por reglas de comprobación explícitas.

1. Un cálculo fijo especifica los términos, los juicios y las reglas de conversión.
2. Las tácticas u otros productores proponen términos en ese cálculo.
3. El comprobador valida cada término frente a su tipo completo declarado.

El argumento condicional es preciso: si estas reglas de comprobación son sólidas (*sound*)
y su implementación y ejecución las preservan, un término aceptado
establece su juicio formal bajo los supuestos declarados. Este argumento
no certifica una traducción de código fuente ni sustituye un testigo de solucionador por una
derivación nativa. Las vías más amplias de SMT y de registro tienen dependencias de confianza
adicionales, descritas en la [referencia de frontera del núcleo](../architecture/trusted-kernel.md).

El comprobador mínimo soporta deliberadamente un lenguaje más pequeño que el
compilador general. Esto hace que su contrato sea más fácil de inspeccionar, pero no
establece una ventaja de tamaño o solidez sobre otros asistentes de pruebas.
Los términos de refinamiento, cúbicos, modales y de axiomas SMT no pasan a ser admisibles
por el mero hecho de que sus implementaciones compartan el crate `verum_kernel`.

---

## 2. Capa A — `kernel_v0` (arranque en el lado de Verum, 10 reglas) {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0` es el espejo en **lenguaje Verum** del comprobador de base
confiable. Reside en `core/verify/kernel_v0/` y distribuye:

- Un manifiesto canónico de 10 reglas (un archivo `.vr` por regla bajo
  `rules/`).
- Lemas de solidez bajo `lemmas/` (un archivo por lema estructural
  derivado: `beta.vr`, `eta.vr`, `sub.vr`, `subst.vr`, `cartesian.vr`).
- Formas de juicio por regla en `judgment.vr` (en el nivel superior junto con
  `context.vr` y `core_term.vr`).

Las diez reglas:

| Archivo | Regla | Qué hace |
|------|------|--------------|
| `rules/k_var.vr` | `K-Var` | Consulta de variable `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | Formación de universo `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Formación de tipo Π `Γ ⊢ A : U`, `Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | Introducción de abstracción λ |
| `rules/k_app_elim.vr` | `K-App-Elim` | Eliminación de aplicación |
| `rules/k_sub.vr` | `K-Sub` | Cumulatividad de universos |
| `rules/k_beta.vr` | `K-Beta` | Conversión β `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | Equivalencia η `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | Positividad estricta (Berardi 1998) |
| `rules/k_fwax.vr` | `K-FwAx` | Admisión de axiomas de marco |

El modelo fuente expone términos sin procesar del lenguaje objeto a través de `core_term`.
El módulo `judgment` posee las cargas privadas de `Derivation`. Las funciones de
regla comprueban los contextos y los tipos de sus premisas antes de
construir un resultado. Utilice `extend_context` con una derivación cuyo
término sea un tipo. La consulta de variable eleva el tipo del ligador almacenado al
contexto actual. La introducción de universo devuelve `None` cuando el siguiente
nivel de universo supera `Int.MAX`. La aplicación sustituye el argumento
por el ligador en el codominio y rechaza un índice no representable. La conversión reproduce pasos testigo dirigidos frente al tipo
portado por la derivación original.

`term_of` y `type_of` devuelven valores opcionales. Un testigo de positividad
describe una declaración de constructor y no tiene ni término ni tipo.
Un axioma adelantado (*forward axiom*) tiene un tipo declarado y requiere una autorización sellada
y ligada al contexto. La biblioteca fuente no tiene ningún emisor público para tales
autorizaciones. El comprobador nativo de pruebas y la auditoría del manifiesto aportan
evidencia separada de la comprobación de tipos de estos módulos fuente.

La puerta de auditoría `verum audit --kernel-v0-roster` recorre el
manifiesto y confirma que cada regla tiene su archivo `.vr` correspondiente.
La discrepancia entre el manifiesto y el sistema de archivos es un error de compilación.

`kernel_v0` está escrito intencionadamente en código fuente Verum, no en
el lenguaje de implementación anfitrión. El
manifiesto redactado bajo `core/verify/kernel_v0/` es consumido por
`KernelV0Kernel` — la ranura de envoltura respaldada por manifiesto en la
[puerta diferencial de núcleos](./two-kernel-architecture.md). La
ranura fija la comprobación estructural de tipos, la limpieza de auditoría del manifiesto,
la huella de metasolidez y el despacho estricto de intrínsecos por regla;
revisiones futuras pueden además compilar el propio manifiesto en Verum
para convertirlo en un comprobador autoalojado.

---

## 3. Capa B — `proof_checker` (la base confiable) {#3-layer-b-proofchecker-the-trusted-base}

La base confiable reside en el módulo `proof_checker` e
implementa un Cálculo de Construcciones extendido: funciones
dependientes (Π), pares dependientes (Σ) y tipos de identidad intensionales
(Id), tipos inductivos de primer orden y definiciones locales transparentes, con
expresiones de nivel polimórficas en universos.

Las reglas de comprobación son:

| # | Regla | Signatura (informal) |
|---|------|---------------------|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | Los dominios de índice y los campos de constructor están bien formados; los campos residen dentro del universo declarado; los índices recursivos y de resultado se comprueban frente al telescopio de índices |
| 15 | T-Construct | El constructor pertenece a la declaración completa; sus argumentos se comprueban frente a campos dependientes y determinan los índices de resultado |
| 16 | T-Induct | El motivo abarca todos los índices y el valor indexado; cada rama se comprueba frente a su telescopio generado, incluidas las hipótesis indexadas recursivamente |
| 17 | T-Let | Comprueba el valor y luego comprueba el cuerpo con esa definición transparente en alcance |

La igualdad definicional (T-Conv) comprueba `α + β + η + level-eq + ι`,
donde `ι` es la regla β de la inducción de caminos `J(_, h, refl) → h` y
la proyección β `fst(a, _) → a` / `snd(_, b) → b`. La inducción ordinaria se reduce
en un constructor, insertando llamadas recursivas solo en los campos recursivos declarados.
Una definición local se despliega mediante sustitución segura frente a captura. La regla η de pares dependientes
identifica `(fst(p), snd(p))` con `p` en su tipo común comprobado; no
identifica componentes intercambiadas ni duplicadas.

El lenguaje `Term` porta estas variantes:

| Variante | Porta | Rol |
|---|---|---|
| `Var(i)` | índice de de Bruijn `i` | consulta de variable ligada |
| `Universe(l)` | expresión de nivel `l` | un universo; vive en `Universe(succ l)` |
| `Pi(A, B)` | dominio + codominio | tipo función dependiente `Π x:A. B` |
| `Lam(A, b)` | cuerpo anotado con tipo | abstracción λ tipada |
| `App(f, x)` | función + argumento | aplicación |
| `Sigma(A, B)` | dominio + codominio | tipo par dependiente `Σ x:A. B` |
| `Pair(a, b)` | ambas componentes | constructor de par `(a, b)` |
| `Fst(p)` | el par | primera proyección |
| `Snd(p)` | el par | segunda proyección |
| `Id { ty, lhs, rhs }` | portador + extremos | tipo identidad `Id(A, a, b)` |
| `Refl(value)` | el valor | prueba de reflexividad `refl a` |
| `J { motive, base, scrutinee }` | predicado + caso base + camino | transporte de igualdad dependiente del extremo |
| `IdElim { motive, base, scrutinee }` | motivo dependiente del camino + caso base + camino | inducción de identidad basada (`motive(b, scrutinee)`) |
| `Data { name, level, indices, constructors }` | declaración completa y telescopio de índices | identidad de tipo de dato indexado |
| `Construct { data, constructor, args }` | declaración + índice de constructor + campos | aplicación de constructor propio |
| `Induct { scrutinee, motive, cases }` | valor + familia resultado + ramas | inducción dependiente ordinaria |
| `Let { value, body }` | valor comprobado + cuerpo que liga el índice cero | definición local transparente |

La identidad del tipo de dato incluye la declaración completa, no solo su nombre.
Un campo de constructor es `Value(type)`, `Dependent(type)`, `Recursive` o
`RecursiveAt(indices)`.
Los tipos `Value` utilizan el contexto circundante; los tipos `Dependent` ven además
un ligador por cada campo precedente, con el campo más reciente en el índice cero.
`Recursive` denota la misma declaración no indexada; `RecursiveAt` aplica la
familia envolvente a los índices en el contexto de campos precedentes. Cada constructor
suministra también sus índices de resultado en el contexto de todos sus campos. Los dominios de índice
pueden depender de índices anteriores. La construcción comprueba cada argumento y deriva
el resultado a partir de esos índices; no confía en un índice de resultado declarado.
Todos los tipos de campo deben estar
bien formados dentro del universo de la declaración. Las ramas ligan cada campo en
orden de declaración, seguido inmediatamente de su hipótesis de inducción cuando el
campo es recursivo. Los campos dependientes posteriores se refieren a valores de campo, no a las
hipótesis insertadas. Esta representación
comprueba la positividad por construcción y no admite alias de nombres adelantados.

Las definiciones locales transparentes conservan sus tipos comprobados. Reutilizar una definición
comprueba la conversión frente a ese tipo antes de considerar su cuerpo; las familias de
pares dependientes esperadas pueden seguir requiriendo comprobar la introducción original.
El comprobador por sustitución mantiene las definiciones acíclicas y sus tipos compartidos en
su marco de ligadores original. La reducción a forma normal débil en cabeza (*weak-head reduction*) despliega una definición solo cuando
su valor es necesario; la conversión rastrea cada ligador de telescopio adicional. Esto
evita expandir bibliotecas de pruebas enteras en cada uso, preservando el alcance léxico
y el presupuesto de reducción existente. El comprobador por normalización
captura solo las ranuras de entorno referenciadas, preservando los ligadores de telescopio locales.
La inferencia de lambda comprueba cada dominio en orden y normaliza la signatura dependiente
final una sola vez, evitando la normalización repetida en cada ligador circundante.

La admisión nativa acota el tamaño de entrada, los nodos lógicos y la profundidad de ligadores por separado
del anidamiento físico en JSON. El trabajador aislado también aplica presupuestos de CPU y tiempo de reloj
real, así como un umbral de terminación por memoria. Exceder cualquier presupuesto de recursos es un
rechazo no concluyente, nunca una prueba aceptada ni un contraejemplo.

### 3.0 Polimorfismo de universos — expresiones Level {#3-0-universe-polymorphism-level-expressions}

Los universos no son una escalera plana de 32 bits; el portador es una
expresión `Level` estructurada que soporta esquemas polimórficos en
universos. Un nivel tiene las siguientes formas:

- **`Concrete(n)`** — un nivel cerrado `Type@n` para algún natural `n`.
- **`Var(u)`** — una variable de nivel `Type@u`, utilizada por esquemas
  polimórficos.
- **`Succ(l)`** — el sucesor `l + 1`.
- **`Max(a, b)`** — el supremo `max(a, b)` de dos niveles.
- **`Offset(l, n)`** — suma exacta `l + n`, almacenada de forma compacta en lugar de
  asignar un nodo sucesor por unidad.

La igualdad sobre niveles utiliza normalización algebraica de sucesores y máximos.
Las expresiones cerradas cuyos valores caben en el portador concreto pueden reducirse a un
nivel `Concrete`. Un sucesor más allá de ese portador debe conservar su estructura
simbólica exacta; saturarlo al nivel concreto mayor identificaría
universos distintos. Los comprobadores directo y NbE comparten esta álgebra de
niveles, por lo que la comparación entre ellos por sí sola no puede detectar todo defecto en ella.
El comprobador de referencia independiente en Lean también decodifica y normaliza expresiones
`Offset` compactas. Sus controles de reproducción cubren desplazamientos grandes y anidados,
factorización de prefijos comunes, desbordamiento concreto y cotas de nivel alteradas. Ambos
decodificadores de transmisión rechazan campos enteros fuera de rango y objetos constructores
ambiguos. La representación compacta evita trabajo proporcional al desplazamiento numérico;
la igualdad sigue siendo conservadora para expresiones simbólicamente distintas.

La inferencia de universos concretos puede seguir rechazando un sucesor que no pueda ser
representado por su API acotada. La normalización simbólica exacta no
establece completitud para niveles arbitrariamente grandes ni elimina los límites de
recursos. El decodificador acepta niveles numéricos heredados y las formas
estructuradas soportadas. Un consumidor que no implemente `Offset` debe rechazar
ese constructor; no debe reinterpretarlo como un nivel concreto saturado.
Las identidades del comprobador y del formato de certificado pertenecen al perfil de verificación.

Un esquema polimórfico `λ(A : Type@u). λ(x : A). x` pasa la comprobación de tipos en
`Π(A : Type@u). Π(_ : A). A` para toda variable de nivel `u` —
el núcleo nunca necesita instanciar `u`.

Un `Concrete(MAX)` saturado al máximo no tiene sucesor concreto representable,
de modo que `Universe(Concrete(MAX))` se rechaza con `UniverseOverflow` en lugar
de desbordarse a `Universe(Concrete(0))`, preservando la estratificación estricta
de universos.

El núcleo expone una API bidireccional: `infer` sintetiza un
tipo para un término en un contexto; `check` verifica que un término tiene
un tipo dado. Juntas implementan la disciplina completa de comprobación de tipos
de las diecisiete reglas.

### 3.1 Qué NO hace esta capa {#3-1-what-this-layer-does-not-do}

Una restricción de alcance deliberada. La base confiable NO:

- Comprueba tipos de refinamiento (`Int { p }` requiere SMT — manejado
  por la infraestructura más amplia, no por la base confiable).
- Decide proposiciones arbitrarias ni igualdad más allá de las reglas de conversión implementadas.
- Comprueba primitivos cúbicos (HComp / Transp / Glue) — estos se
  superponen por encima de la base confiable mediante el conjunto de reglas del núcleo más amplio.
- Inspecciona axiomas citados con `@framework` (son hojas que maneja la
  auditoría del grafo de aplicación).
- Tipos de datos mutuamente recursivos, ni campos recursivos anidados o con valor de función.
  Los tipos de datos de primer orden y las familias indexadas, incluidos los vectores indexados por longitud,
  se soportan directamente.
  Un axioma de `kernel_v0` no extiende `proof_checker::Term`.

La concesión es deliberada. Un núcleo más amplio admite más programas
directamente; un núcleo más estrecho reduce la *superficie que un revisor debe
auditar*. Verum equilibra la concesión incluyendo Π / Σ /
Id e inducción estructural de primer orden. Las operaciones cúbicas, los refinamientos y
las signaturas de tipos de datos más ricas permanecen separados de este fragmento portable de
certificados. Ni un manifiesto de reglas ni una etiqueta de auditoría suplen la evidencia faltante.

### 3.1a Construcciones derivadas en la base confiable {#3-1a-derived-constructions-in-the-trusted-base}

Con Π / Σ / Id todos comprobables por el núcleo, lo siguiente es derivable
sin añadir más reglas:

- **Conjunción** como `Σ x:A. B` (Σ no dependiente)
- **Existencial** como `Σ x:A. P x` (Σ dependiente)
- **Simetría** de la igualdad: `J(λx. Id(A, x, a), refl_a, p)` tiene
  tipo `Id(A, b, a)` dado `p : Id(A, a, b)`
- **Transitividad** como `J` anidado
- **Transporte** a lo largo de un camino: `J(λx. P x, h, p)` lleva
  `h : P a` a un valor de tipo `P b`
- **Congruencia** de `f`: motivo `λx. Id(B, f(a), f(x))` descargado
  por `J` en `refl_(f(a))`

Estas derivaciones quedan comprobadas por el núcleo una vez que el usuario las nombra; la
base confiable no necesita reconocerlas sintácticamente.

La extensionalidad funcional es una base separada y seleccionada explícitamente. El
[perfil `verum-native-funext/1`](/es/docs/tooling/native-proof-replay#function-extensionality)
comprueba una prueba universal punto a punto antes de construir la igualdad de funciones
dependientes. El perfil intensional predeterminado y `Certificate::verify` rechazan
esa regla adicional. Su término de prueba permanece opaco; no introduce reflexión
de igualdad ni irrelevancia de pruebas.

### 3.2 El ciclo de vida de `Certificate` en esta capa {#3-2-the-certificate-lifecycle-at-this-layer}

Un `Certificate` es el testigo estructurado que consume la base
confiable — un par `(term, claimed_type)` donde `term` es el
término de prueba y `claimed_type` es el tipo que se afirma que habita
el término.

`verum check-proof file.vproof` invoca `Certificate::verify` sobre un
certificado JSON cerrado. Su campo `metadata` es diagnóstico, no una fuente de axiomas
adicionales. `verum audit --proof-term-library` ejercita la colección de
certificados incorporada en el repositorio, incluidos los controles de rechazo.

La elaboración desde código fuente es una interfaz más estrecha. `from_theorem_decl` rechaza
parámetros genéricos/de valor y cláusulas `requires`; `from_fn_decl` y
`from_refined_type` rechazan sus formas fuente. Esto deja disponibles la construcción
explícita de metas formales y la comprobación de términos de prueba sin afirmar una
traducción fiel del AST. Véase la [frontera del código fuente a la meta](./knowledge-systems.md#source-to-goal-boundary).

`verum audit --kernel-recheck` es una vía distinta: explora los módulos del
proyecto e invoca la fachada más amplia `KernelRecheck` para comprobaciones seleccionadas
de refinamiento, universo y coherencia. No es una afirmación de que
cada teorema de esos módulos haya sido traducido a este cálculo mínimo.
Inspeccione los archivos omitidos y el comprobador real nombrado en cada informe.

---

## 4. Capa C — Registro de auditoría `KernelRuleId` (7 reglas) {#4-layer-c-kernelruleid-audit-registry-7-rules}

La tercera capa *no* es un comprobador — es un **registro de auditoría**
para enumerar la huella de metasolidez. Reside en el
módulo `zfc_self_recognition`. Siete reglas canónicas portan una
descomposición explícita en ZFC + inaccesibles:

| Etiqueta | Propósito |
|---|---|
| `K-Refine` | comprensión estricta en profundidad |
| `K-Univ` | consistencia de universos |
| `K-Pos` | positividad estricta (Berardi 1998) |
| `K-Norm` | normalización fuerte |
| `K-FwAx` | admisión de axiomas de marco (solo Prop) |
| `K-Adj-Unit` | identidad unidad de α ⊣ ε (Diakrisis 108.T) |
| `K-Adj-Counit` | identidad counidad de α ⊣ ε |

El método `required_meta_theory()` de cada regla devuelve sus axiomas de ZFC
declarados (de entre los 9 en `ZfcAxiom::full_list()`) más los
inaccesibles (de `InaccessibleLevel = { Kappa1, Kappa2 }`) en los que
se apoya la regla:

| Regla | Axiomas de ZFC | Inaccesibles | Cita |
|------|-----------|---------------|----------|
| K-Refine | Separación, Reemplazo, Fundación | — | Estratificación en profundidad sobre comprensión (Yanofsky 2003) |
| K-Univ | Reemplazo, Pares, Unión, Conjunto potencia | κ_1 + κ_2 | Modelo de universo de Grothendieck: κ_1 ⇒ Type_1, κ_2 ⇒ Type_2 (anfitrión para clasificador ∞-cat) |
| K-Pos | Fundación, Separación | — | Berardi 1998: recursión no positiva ⇒ ⊥; la prueba de bloqueo usa ∈-inducción (Fundación) |
| K-Norm | Fundación, Reemplazo, Separación | κ_1 | Huber 2019 + condición lateral K-FwAx; el modelo SN transfinito vive en U_κ_1 |
| K-FwAx | Pares, Unión, Separación | — | Admisión solo en Prop; Pares+Unión construyen el conjunto de axiomas, Separación filtra el tipo del cuerpo |
| K-Adj-Unit | Reemplazo, Pares, Unión | κ_1 | Unidad de α ⊣ ε (Diakrisis 108.T); adjunción (∞,1)-categórica modelada en U_κ_1 |
| K-Adj-Counit | Reemplazo, Pares, Unión | κ_1 | Counidad de α ⊣ ε (Diakrisis 108.T); misma forma de adjunción que Unit |

Tomando la unión de las siete reglas, el núcleo utiliza
**6 de los 9 axiomas de ZFC** — Pares, Unión, Separación,
Reemplazo, Fundación y Conjunto potencia — más **2 cardinales fuertemente inaccesibles**
(κ_1 y κ_2). Extensionalidad, Infinito y Elección
no son utilizados por ninguna regla actual del núcleo. La unión de las siete reglas es,
por tanto, un subconjunto estricto de la base canónica «ZFC + 2 inaccesibles»,
que es lo que hace que el veredicto de metasolidez
(véase [§4.1](#4-1-the-kernel-meta-soundness-predicate)) pueda sostenerse.

### 4.1 El predicado de metacorrección del núcleo {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition` expone un predicado `kernel_meta_soundness_holds()`
que recorre el `required_meta_theory()` de cada regla del núcleo
y confirma que cada requisito está **acotado por** ZFC + 2 inaccesibles
(inclusión de conjuntos, no igualdad). La base completa de nueve axiomas + dos inaccesibles
es el margen al que se compromete el núcleo; la huella real de seis axiomas
+ dos inaccesibles es lo que informa el acumulador de auditoría.

Esta es una comprobación de política sobre la tabla de requisitos declarada. No
deriva normalización, consistencia ni solidez semántica a partir de dicha tabla.
La implementación la usa como condición base de auditoría para la etapa
`REF^0` de la [torre de reflexión](./reflection-tower.md). La capa
[MSFS Teorema 9.6 / 8.2 / 5.1](./reflection-tower.md)
la extiende a las etapas superiores.

---

## 5. La capa diferencial multinúcleo {#5-the-multi-kernel-differential-layer}

La Capa B tiene un algoritmo alternativo en `proof_checker_nbe` y una
envoltura respaldada por manifiesto en `KernelV0Kernel`. Esta última llama primero a
`Certificate::verify`, y luego comprueba las declaraciones de arranque y la política.
Por lo tanto, comparte el veredicto sobre términos del comprobador directo y no es una
tercera implementación independiente de sustitución ni de conversión.
Las implementaciones directa y NbE también comparten las representaciones de `Term`, `Level` y
de error; la independencia es algorítmica y tiene un alcance declarado.

La capa diferencial está documentada en detalle en
[Arquitectura de tres núcleos](./two-kernel-architecture.md). De un
vistazo:

- `verum audit --differential-kernel` — ejecuta la batería de certificados
  canónicos (`verum_kernel::canonical_battery::canonical_battery()`,
  construida a partir de entradas `CanonicalCert::accept` / `CanonicalCert::reject`)
  a través de los tres núcleos.
- `verum audit --differential-kernel-fuzz` — encadena de 1 a 3 mutaciones
  por iteración sobre un repertorio de semillas de fuzzing (los certificados de ruta
  aceptada de la batería canónica + una semilla más profunda del combinador K; véase
  `verum_kernel::differential_fuzz::seed_certificates`), reduce
  automáticamente cualquier discrepancia a un caso mínimo de fallo mediante eliminación
  voraz de 1 elemento y expone la instrumentación de cobertura por mutación, por semilla y
  por longitud de cadena. Véase
  [fuzzing por propiedades](../architecture/property-fuzz.md).
- `verum audit --differential-lean-checker` — la misma batería canónica
  a través del núcleo en Rust y de un ejecutable ReferenceChecker en Lean; se aserta
  acuerdo veredicto por veredicto.
- Se registra una ranura *sintética siempre-acepta* como ancla de actividad:
  la prueba diferencial es no vacua porque la ranura sintética
  *debe* discrepar con los núcleos reales en los certificados rechazados.

El acuerdo es una evidencia útil de regresión en el fragmento probado. No
excluye defectos compartidos ni establece completitud sobre todas las entradas.

---

## 6. El patrón de registro de núcleos {#6-the-kernel-registry-pattern}

Las tres capas de reglas + la capa diferencial + el futuro núcleo
autoalojado de Verum cooperan mediante un **registro de núcleos**
(módulo `kernel_registry`). El registro expone un rasgo uniforme
`KernelChecker` (`name()` + `description()` +
`verify(cert) -> Result<(), CheckError>`) para que la canalización de auditoría
pueda consultar a cada núcleo registrado sin importar cuál sea.

Los veredictos por núcleo son `Result<(), CheckError>` (aceptar = `Ok`,
rechazar = `Err` con un `CheckError` tipado). La puerta diferencial llama a
`KernelRegistry::verify_all(cert)`, que devuelve
`MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`,
donde `AgreementVerdict` tiene cuatro variantes: `Unanimous` (todos los
núcleos aceptaron), `UnanimousReject` (todos los núcleos rechazaron),
`Disagreement { accepting, rejecting }` (los núcleos discreparon) o
`Incomplete` (no hay una decisión unánime completa).
La discrepancia es una señal de investigación. Puede exponer un error de
implementación, un desajuste de políticas o límites de completitud distintos; el informe debe
preservar el motivo en lugar de fusionar toda no aceptación en falsedad.

Añadir un nuevo núcleo es, por tanto, aditivo — la canalización de auditoría
no necesita cambiar cuando (por ejemplo) el núcleo autoalojado de Verum
pase a ser ejecutable; solo cambia el registro en el catálogo.

---

## 7. La capa de axiomas de marco {#7-the-framework-axiom-layer}

Las declaraciones de axiomas de marco asocian supuestos con fuentes. El
comando `verum audit --framework-axioms` explora las declaraciones del proyecto e
informa su atribución de marco. Su cobertura es la entrada explorada;
la cobertura completa de dependencias transitivas debe comprobarse por separado.

Una cita puede identificar un teorema en otro corpus, pero no proporciona por sí
misma la prueba formal de ese teorema ni una interpretación en el cálculo de
Verum. Los consumidores deben conservar tanto la cita como el tipo de evidencia.
El lenguaje mínimo de certificados no tiene constructor de axioma de marco;
los supuestos deben ser explícitos en su enunciado formal o utilizar otro perfil.

---

## 8. La capa de atestación de generación de código {#8-the-codegen-attestation-layer}

Una prueba sobre un programa a nivel de fuente y una prueba de que su binario compilado
preserva el mismo comportamiento son obligaciones diferentes.
`codegen_attestation` registra las pasadas del compilador y sus invariantes de simulación
declarados. Su `DischargeStatus` distingue entre prueba estructural,
atribución de marco, una obligación pendiente nombrada y ausencia de atestación.

Una referencia a CompCert o Vellvm no instancia sus resultados para la
implementación de Verum. Una afirmación completada de preservación necesita la semántica real
de fuente y destino, la transformación implementada y un teorema de simulación
comprobado que las conecte. La política de auditoría puede aceptar un estado citado;
los consumidores de sistemas de conocimiento deben mantenerlo distinto de una prueba reproducida localmente.

---

## 9. Resumen de la delegación de confianza {#9-the-trust-delegation-summary}

Un certificado mínimo cerrado se comprueba frente al cálculo implementado,
su decodificador y su entorno de ejecución. Su enunciado formal debe también coincidir
con la afirmación prevista. Estas son las dependencias de esa ruta particular;
los resultados de clasificación MSFS y las bibliografías de marcos no se convierten en
premisas de prueba adicionales por el mero hecho de aparecer en otra parte del crate.

Las rutas de verificación más amplias conservan sus propios supuestos registrados y
dependencias de solucionador/traducción. El requisito es la procedencia explícita,
no una etiqueta universal de «verificado» compartida por todas las rutas. Véase el
[perfil de integración con Noesis](./knowledge-systems.md) para el contrato de
recibos correspondiente.

---

## 10. Referencias cruzadas {#10-cross-references}

- [Arquitectura de tres núcleos](./two-kernel-architecture.md) — la
  capa diferencial que ejecuta la Capa B frente a `proof_checker_nbe`.
- [Torre de reflexión](./reflection-tower.md) — la capa de
  metasolidez fundamentada en MSFS por encima de la Capa C.
- [Axiomas de marco](./framework-axioms.md) — el inventario de
  citas.
- [Puertas de solidez](./soundness-gates.md) — la formalización a nivel
  de predicado de cada puerta de auditoría.
- [Protocolo de auditoría](../architecture-types/audit-protocol.md) — el
  catálogo completo de auditoría de 52 puertas (más los modificadores
  `--no-coord` y `--docker`; 28 implementaciones integradas del rasgo
  `AuditGate` registradas en `AuditGateRegistry::with_builtin_gates`).
- [Arquitectura → núcleo confiable](../architecture/trusted-kernel.md)
  — las fronteras diferenciadas de cálculo, solucionador y supuestos.
- [Arquitectura → integración SMT](../architecture/smt-integration.md)
  — puntos de integración para sustituir backends.
