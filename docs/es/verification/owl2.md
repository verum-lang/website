---
sidebar_position: 21
title: Integración con OWL 2
description: "Documentación de Verum: Integración con OWL 2."
locale: "es"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/es/docs/verification/owl2"
---

# OWL 2 — Semántica directa + Sintaxis de estilo funcional {#owl-2-direct-semantics-functional-style-syntax}

> Verum incluye OWL 2 Direct Semantics como un paquete de axiomas
> de marco de primera clase. La superficie de OWL 2 DL que exponen
> Protégé / HermiT / Pellet / FaCT++ / ELK / Konclude es ciudadana
> de la biblioteca estándar de Verum: cada operador de la
> recomendación W3C OWL 2 Functional Style vive como un axioma con
> nombre `@framework(owl2_fs, "Shkotin 2019. ...")` que
> `verum audit --framework-axioms` enumera bajo el grupo de marco
> `owl2_fs`.

Esta página es la referencia integral de la pila de OWL 2.
Combina el [sistema de axiomas de marco](framework-axioms.md)
(que proporciona la disciplina de frontera de confianza) con la
[proyección de coordenadas MSFS](msfs-coord.md) (que ubica a
OWL 2 en `ν=1, τ=intensional` dentro del retículo de Diakrisis).

---

## Inicio rápido {#quick-start}

Modela una lista explícita de axiomas de subsunción TBox y comprueba la pertenencia directa a la jerarquía de clases en Verum ejecutable:

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. ¿Por qué OWL 2 en Verum? {#1-why-owl-2-in-verum}

OWL 2 es el estándar del W3C para la ingeniería de ontologías —la
columna vertebral formal de SNOMED-CT (medicina), Gene Ontology
(biología), DBpedia (conocimiento enciclopédico), SUMO / Cyc
(razonamiento de sentido común de propósito general), DOLCE / BFO
(filosofía del ser) y FIBO (regulación financiera). Todo grafo de
conocimiento convencional es nativo en OWL 2 o cuenta con una
exportación a OWL 2.

Importar un corpus OWL 2 a un verificador tipado sin Verum obliga
a elegir entre *una traducción artesanal* (con pérdida) y *un
razonador DL de caja negra sin conexión formal con el núcleo
tipado* (inverificable). La pila de Verum cierra ambas brechas:

- **Traducción fiel** — cada derivación de W3C OWL 2 DS es una
  derivación en Verum, mediante la codificación directa línea por
  línea de las Tablas 1–10 de
  [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol).
- **Frontera de confianza** — la huella de dependencias de OWL 2
  de cualquier corpus se enumera bajo `owl2_fs` mediante
  `verum audit --framework-axioms`, al igual que para cualquier
  otro marco de Verum.
- **Coordenada MSFS** — los teoremas de OWL 2 aterrizan en
  `(owl2_fs, ν=1, τ=intensional)` dentro del retículo de
  Diakrisis; la composición entre marcos (p. ej., pruebas de
  subsunción médica de SNOMED-CT que invocan infraestructura
  ∞-categórica de Lurie HTT) está a una sola llamada a
  `core.theory_interop.translate` de distancia.

Se sostienen simultáneamente dos afirmaciones de correspondencia
complementarias:

| Afirmación | Dirección | Cómo se establece |
|---|---|---|
| **Traducción fiel** | toda derivación OWL 2 DS ⇒ derivación en Verum | la codificación literal de Shkotin (tenga en cuenta que `bridge_round_trip_property` en `core/theory_interop/bridges/mod.vr` es un `public axiom` postulado, no un teorema demostrado) |
| **Equivalencia de Morita** | OWL 2 DS ↔ OWL 2 codificado en Verum en *ambas* direcciones | par unificado de puentes de Morita `(owl2_to_htt, htt_to_owl2)` |

La traducción fiel es lo que la mayoría de los consumidores
necesita: todo hecho OWL 2 demostrado en Verum es un hecho en
OWL 2. La equivalencia de Morita eleva la afirmación a *«el OWL 2
de Verum **es** OWL 2 salvo equivalencia categórica»* a través de
la infraestructura unificada de pares de Morita en
`core.theory_interop.bridges`: el puente directo
(`owl2_to_htt.vr`) se empareja con el puente inverso
(`htt_to_owl2.vr`), 31 marcadores en cada dirección, registrados
como `MORITA_PAIR_OWL2_HTT` y auditados mediante el único axioma
genérico `bridge_round_trip_property` que comparte todo par de
Morita.

---

## 2. Alcance: semántica directa, no semántica basada en RDF {#2-scope-direct-semantics-not-rdf-based-semantics}

El W3C publica dos semánticas para OWL 2:

- **OWL 2 Direct Semantics (DS)** — la semántica basada en teoría
  de modelos que emplea todo razonador convencional (HermiT,
  Pellet, FaCT++, ELK, Konclude). DS es un fragmento decidible de
  la lógica descriptiva SROIQ con perfiles de complejidad
  conocidos por perfil del W3C (EL: P, QL: NL, RL: P, DL completo:
  2NEXPTIME).
- **OWL 2 RDF-Based Semantics (RBS)** — semántica basada en grafos
  sobre tripletas RDF. Indecidible; utilizada principalmente para
  interoperabilidad con SPARQL.

Verum apunta **únicamente a DS**. Tres razones:

- DS ofrece decidibilidad, en concordancia con la escalera de
  verificación de Verum que espera una complejidad predecible por
  estrategia.
- Las tripletas RBS no se asignan limpiamente a la estructura
  tipada de refinamiento de Verum sin una capa de modelado de
  grafos que duplicaría `core.collections.Map<Text, Set<Text>>`.
- Shkotin 2019 —el puente formal que Verum importa— formaliza
  únicamente DS; RBS no posee una formalización equivalente dentro
  del núcleo.

Un consumidor que necesite RBS (p. ej., interoperabilidad con
SPARQL) construiría en capas un paquete separado
`core.math.frameworks.owl2_rbs` sobre DS; la codificación aquí
presentada no lo impide, simplemente mantiene ambas semánticas
detrás de puntos de entrada de módulo distintos.

---

## 3. Arquitectura en tres capas {#3-three-layer-architecture}

La integración de OWL 2 se descompone en tres capas limpias, cada
una asignada a un espacio arquitectónico existente de Verum.
OWL 2 se **eleva hacia superficies existentes** en lugar de
introducir nueva infraestructura.

| Capa | Módulo | Rol |
|---|---|---|
| **L1 — Marco semántico** | `core.math.frameworks.owl2_fs` | 65 axiomas confiables `@framework(owl2_fs, ...)` (64 operadores W3C OWL 2 FS que cubren las Tablas 1–10 de Shkotin más `count_o_spec`) y la primitiva cuantificadora de cantidad `count_o` |
| **L2 — Atributos de vocabulario** | siete atributos tipados `Owl2*Attr` | preservan el vocabulario de OWL 2 en el código fuente para un ida y vuelta idéntico byte a byte con razonadores externos |
| **L3 — Obligaciones de verificación** | declaraciones `theorem` + escalera `@verify(...)` | subsunción, clasificación y consistencia despachadas según la tabla canónica de enrutamiento |

### 3.1 Capa 1: paquete de marco semántico {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` incluye cada operador de la
recomendación W3C OWL 2 FS como un axioma con nombre:

| Submódulo | Shkotin §X.Y / Tabla | Operadores |
|---|---|---|
| `types` | §Notation | Individual (género `o`), Literal (género `d`), axioma `count_o_spec` (1) |
| `count` | §21.5 | función `count_o` + diagnóstico `E_OWL2_UNBOUNDED_COUNT` |
| `object_property` | §2.2.1 Tabla 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Tabla 3 | `DataIntersectionOf`, `DataUnionOf`, `DataComplementOf`, `DataOneOf`, `DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Tabla 4 | `ObjectIntersectionOf`, `ObjectUnionOf`, `ObjectComplementOf`, `ObjectOneOf`; 8 restricciones de propiedad de objeto; 9 restricciones de propiedad de datos; 4 restricciones de rango negativo (25) |
| `class_axiom` | §2.3.1 Tabla 5 | `SubClassOf`, `EquivalentClasses`, `DisjointClasses`, `DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Tabla 6 | jerarquía + cadena (3) + equivalencia/disyunción (2) + dominio/rango (2) + 7 indicadores característicos = 14 |
| `data_property_axiom` | §2.3.3 Tabla 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Tabla 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Tabla 9 | `HasKey` con restricción NAMED (1) |
| `assertion` | §2.3.6 Tabla 10 | Same / Different + 4 ABox + 2 ABox negativos (7) |

Cada axioma es un **marcador de frontera de confianza**:

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

El cuerpo del axioma es una disciplina de citas: `verum audit
--framework-axioms` enumera la huella `owl2_fs` de cualquier corpus
junto con la cita en la tabla de Shkotin de cada axioma (y `--format json`
emite el informe JSON estructurado para filtrar por nombre de marco).
La crónica de auditoría registra exactamente de qué operadores de OWL 2
depende un corpus; no hay dependencias ocultas.

### 3.2 Capa 2: familia de atributos tipados (`Owl2*Attr`) {#3-2-layer-2-typed-attribute-family-owl2attr}

Siete atributos tipados preservan el vocabulario de OWL 2 en el
código fuente para que `verum export --to owl2-fs` realice un ida
y vuelta limpio hacia Protégé / HermiT / Pellet:

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| Atributo | Propósito | Condiciones de rechazo |
|---|---|---|
| `@owl2_class` | Marcar un tipo como una Clase OWL 2 (OWA según W3C §5.6 — no se admite argumento `semantics`) | se rechaza cualquier argumento |
| `@owl2_subclass_of(C)` | Relación de subclase | cantidad incorrecta de argumentos |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | Disyunción | lista vacía |
| `@owl2_characteristic(F)` | Uno de siete indicadores | indicador desconocido (p. ej., `Idempotent`) |
| `@owl2_property(domain, range, …)` | Propiedad de objeto/datos | falta domain o range; clave de argumento con nombre desconocida |
| `@owl2_equivalent_class(C)` | Equivalencia | cantidad incorrecta de argumentos |
| `@owl2_has_key(p, …)` | Restricción de clave (NAMED) | lista vacía |

Todo analizador de atributos **rechaza** errores tipográficos en
lugar de descartarlos silenciosamente:
`@owl2_property(domian = Person, ...)` (error tipográfico en
`domain`) devuelve `Maybe.None` desde el analizador de atributos.
La pasada de elaboración expone el `None` como un diagnóstico en
tiempo de análisis sintáctico. Esto no es negociable: aceptar
silenciosamente un error tipográfico dejaría compilar una ontología
defectuosa.

### 3.3 Capa 3: obligaciones de verificación {#3-3-layer-3-verification-obligations}

La escalera `@verify` asigna las tareas de razonamiento de OWL 2
a la estrategia adecuada:

| Tarea de OWL 2 | Estrategia | Ordinal ν | Justificación |
|---|---|---|---|
| Consistencia de una ontología | `@verify(formal)` | ω | Satisfacibilidad SMT sobre el refinamiento conjunto |
| Clasificación (EL/QL/RL) | `@verify(fast)` | 2 | Perfil en tiempo polinómico; tiempo límite SMT acotado |
| Clasificación (DL completo) | `@verify(thorough)` | ω·2 | 2NEXPTIME; despacho por portafolio |
| Subsunción `C ⊑ D` | `@verify(formal)` | ω | Obligación SMT de objetivo cerrado |
| Comprobación de instancia `a : C` | `@verify(fast)` en ejecución / `@verify(formal)` en compilación | varía | Comprobación ordinaria de refinamiento |
| HasKey con restricción NAMED | `@verify(proof)` | ω + 1 | Caso de razonador DL según Shkotin §2.3.5 |
| Alineación de ontologías | `@verify(reliable)` | ω·2 + 1 | requiere acuerdo entre múltiples backends |
| Coherencia de federación (Noesis) | `@verify(certified)` | ω·2 + 2 | materialización de certificado + exportación |

Esto fija la semántica de despacho para que el código del usuario
tenga un destino estable.

---

## 4. Supuesto de mundo abierto: la única semántica {#4-open-world-assumption-the-only-semantics}

OWL 2 Direct Semantics es de **mundo abierto** por definición
(W3C OWL 2 Direct Semantics §5.6): una interpretación `I` es un
modelo si y solo si satisface cada axioma enunciado; *no* está
obligada a exigir completitud sobre hechos no enunciados.

El marco `owl2_fs` es **exclusivamente OWA**:

- `@owl2_class` **no** admite el argumento `semantics`. El
  atributo porta únicamente el marcador; cualquier argumento
  `semantics = ...` es un error de análisis sintáctico.
- `@owl2_property` tampoco admite ningún indicador de semántica.
- El JSON de auditoría (`verum audit --owl2-classify --format json`)
  **no** emite ningún campo `"semantics"` por clase.

### 4.1 Dónde reside el razonamiento de mundo cerrado en su lugar {#4-1-where-closed-world-reasoning-lives-instead}

El razonamiento de mundo cerrado sobre un dominio finito y con
nombre es una capacidad normal de Verum —pero reside en la capa
de **tipo de refinamiento / valor**, no en la capa de atributos de
OWL 2:

- **Tipo de refinamiento con testigo finito.** Un usuario puede
  declarar
  `type FinitePerson is List<Person> { is_canonical_universe(self) }`
  y enrutar las consultas OWA a través del refinamiento de ese
  tipo. El cierre es explícito, atestiguado y auditable.
- **`count_o` + `assert_finite_domain`.** El módulo
  `core.math.frameworks.owl2_fs.count` lleva un testigo explícito
  de dominio finito (`List<Individual>`) para cada consulta de
  cardinalidad. La comprensión HOL `|{y : I | P(y)}|` está bien
  definida si y solo si se suministra el testigo; la ausencia del
  testigo lanza `E_OWL2_UNBOUNDED_COUNT` en lugar de cerrar el
  mundo silenciosamente.

Ambas superficies preservan la postura OWA de OWL 2 en la capa de
atributos mientras admiten el razonamiento de dominio cerrado allí
donde el usuario afirma explícitamente un universo finito.

### 4.2 Por qué esta postura es fundamental {#4-2-why-this-stance-is-load-bearing}

Tres razones independientes fijan juntas la postura
exclusivamente OWA:

1. **Conformidad con la especificación.** Una afirmación
   `@verify(certified)` exige que la interpretación del teorema
   coincida con el marco semántico citado. Cualquier valor
   predeterminado CWA rompería esto: una prueba en el lado de
   Verum de `subClassOf(C, D)` admitida bajo CWA no se transfiere
   a un veredicto de Pellet/HermiT, porque Pellet/HermiT ejecutan
   OWA. Falla la identidad de ida y vuelta.
2. **Crónica de solidez.** `verum audit --owl2-classify` informa
   inferencias. Una presentación con CWA por defecto etiquetaría
   como correctas inferencias que no son transferibles a ningún
   razonador externo de OWL 2 —una falsedad mecánica expuesta a
   través de la crónica de auditoría.
3. **Separación arquitectónica.** Un indicador de semántica por
   atributo competiría con la maquinaria existente de tipos de
   refinamiento de Verum para el mismo razonamiento de dominio
   cerrado. Mantenerlos separados alinea la capa con su único rol:
   un frontend fiel de OWL 2 DS.

---

## 5. El cuantificador de cantidad `count_o` {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 introduce un cuantificador de cantidad `#y:o P(y)` —el
número de individuos OWL 2 que satisfacen P. Verum lo incluye en
`core.math.frameworks.owl2_fs.count`:

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

El marco elige la corrección constructiva (el usuario suministra
el dominio cerrado) frente a la decidibilidad de caja negra:

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count es total — el dominio es finito por construcción.
```

Para consultas no acotadas (sin testigo explícito de dominio), su
compañera `count_o_unbounded` devuelve `Maybe<Int>`:

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

La rama `Maybe.None` puede promoverse automáticamente: cuando una
llamada a `count_o_unbounded` aparece dentro de un tipo de
refinamiento que lleva una cota explícita de cardinalidad, el
verificador despacha hacia la búsqueda de modelos finitos (Finite
Model Finding) en lugar de devolver `Maybe.None`.

### 5.1 Despacho mediante búsqueda de modelos finitos: `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

Cuando se llama a `count_o_unbounded` con `Maybe.None` *dentro de
un tipo de refinamiento que porta una cota explícita de
cardinalidad* —la forma canónica es
`{ x : Int | x ≤ K ∧ x = count_o(_, P) }`— el verificador despacha
hacia la búsqueda de modelos finitos a través de un despachador
dedicado en la capa SMT.

El despachador construye una consulta `CountOQuery` que porta:

| Campo | Significado |
|---|---|
| `individual_sort` | nombre del género (sort) no interpretado (típicamente `Individual`) |
| `predicate_body` | cuerpo SMT-LIB del predicado `pred(y)` |
| `predicate_var` | nombre de variable de parámetro (típicamente `y`) |
| `bound` | cota de cardinalidad — una de `LessEq` / `Equal` / `GreaterEq` / `Range` |
| `timeout_ms` | tiempo límite del solucionador |

Traduce la consulta a una consulta de búsqueda de modelos finitos
sobre un género `Individual` no interpretado con cardinalidad ≤ K:

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

El backend SMT enumera las interpretaciones que satisfacen la
fórmula; el despachador extrae el conteo de la definición de
`pred_o` del modelo (cuenta las disyunciones `(= y @Individual_<n>)`;
maneja las abreviaturas `true` / `false`; acota al tamaño de
dominio descubierto).

El resultado se clasifica en cuatro desenlaces ortogonales:

| Desenlace | Significado |
|---|---|
| `Decided { count, model_smtlib, elapsed_ms }` | Se encontró una interpretación finita; `count` es vinculante. |
| `BoundExceeded { bound, elapsed_ms }` | Ningún modelo satisface la cota de cardinalidad — la afirmación del tipo de refinamiento es estructuralmente falsa; se promueve a error duro. |
| `Unsupported { reason }` | El backend FMF no está disponible, o el predicado está fuera de la codificación de FMF. El llamador recurre a la semántica `Maybe.None`. |
| `Timeout { elapsed_ms }` | La llamada a FMF agotó su presupuesto de tiempo. |

Integración con el enrutador de capacidades: un indicador en las
características del objetivo señala «requiere búsqueda de modelos
finitos», enrutando la consulta a un backend cuyo perfil de
capacidades cubra FMF. El despachador reutiliza cada pieza
existente de la infraestructura SMT: el tipo de consulta FMF y
`find_finite_model` para la llamada real al solucionador, el error
estándar «backend not linked» para el respaldo en modo stub y el
enrutador de capacidades existente para el enrutamiento.

### 5.2 Reconocedor + prepasada del verificador {#5-2-recognizer-verifier-pre-pass}

El despachador está conectado al verificador de tipos de
refinamiento mediante un reconocedor puro que recorre el AST. Cada
predicado de refinamiento que fluye por el verificador se
inspecciona primero en busca de la forma conjuntiva canónica (una
comparación de cardinalidad sobre la variable de refinamiento + una
llamada `count_o_unbounded(_, |y| pred(y))`). Cuando coincide, el
reconocedor traduce el cuerpo de la clausura mediante el traductor
existente de expresiones a SMT-LIB y construye un `CountOQuery`;
el veredicto del despachador se asigna al resultado de la
verificación:

| Resultado del reconocedor / despachador | Acción de `verify_refinement` |
|---|---|
| El patrón coincide → `Decided { count, … }` | Devuelve `Ok(ProofResult)` con nota de prueba `count_o_fmf: count=N`. |
| El patrón coincide → `BoundExceeded` | Devuelve `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`. |
| El patrón coincide → `Unsupported` / `Timeout` | Continúa por la ruta SMT estándar (puramente aditivo — nunca bloquea el flujo existente). |
| El patrón no coincide | Continúa por la ruta SMT estándar. |

`@verify(runtime)` omite por completo la prepasada (preservando la
semántica de «sin SMT, solo comprobaciones en tiempo de
ejecución»).

La matriz de patrones del reconocedor admite:

- Cláusulas de cota sobre la variable de refinamiento en cualquiera
  de las formas de comparación `it ≤ K`, `it < K`, `it ≥ K`,
  `it > K`, `it = K`. Las cotas `Lt` / `Gt` se normalizan a
  `LessEq(K-1)` / `GreaterEq(K+1)`.
- Cualquier orden de argumentos: tanto `it ≤ K` como `K ≥ it` son
  reconocidos.
- Tanto rutas de llamada sin cualificar (`count_o_unbounded(...)`
  tras `mount core.math.frameworks.owl2_fs.count`) como totalmente
  cualificadas
  (`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`).
- Conjunciones anidadas — `(it ≤ K ∧ B) ∧ count_call`.

Los rechazos se clasifican para telemetría: `NotCountOPredicate`
(sin llamada a `count_o_unbounded`), `NoBoundClause` (sin
comparación que ligue la variable de refinamiento),
`UnsupportedClosure` (el segundo argumento no es una clausura de
un único identificador) o `UnsupportedPredicateBody` (el cuerpo no
puede traducirse a SMT-LIB).

La cota de cardinalidad es una afirmación a nivel de tipo de
refinamiento de Verum, distinta de cualquier indicador CWA a nivel
de OWL (que el marco no admite según
[§4](#4-open-world-assumption-the-only-semantics)). OWL 2 Direct
Semantics sigue siendo de mundo abierto.

---

## 6. Ejemplo práctico: una ontología pequeña {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// Jerarquía de clases: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// Disyunción: un Salad no es ni Pizza ni IceCream.
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// Propiedad de objeto simétrica + transitiva.
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// Propiedad de datos funcional.
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: un Citizen se identifica por (ssn, birth_date).
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// Equivalencia.
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// Comprobación de subsunción.
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

El compilador:

1. Instala cada axioma `@framework(owl2_fs, ...)` referenciado
   por los atributos tipados.
2. Emite las obligaciones de subsunción / disyunción / indicador
   característico según la escalera de verificación.
3. Enruta cada obligación al backend SMT apropiado.
4. Registra el conjunto de axiomas de marco en el recibo de
   compilación para `verum audit --framework-axioms` y
   `verum audit --coord`.

---

## 7. Semántica de auditoría de grafos: `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` es una auditoría **consciente del
grafo**, no una enumeración plana de marcadores. Recorre cada
`Owl2*Attr` en el proyecto, construye el grafo de clasificación
canónico de OWL 2, ejecuta cuatro algoritmos de teoría de grafos
sobre él y finaliza con un código de salida distinto de cero ante
cualquier condición de insatisfacibilidad DL.

El tipo de grafo es el `Owl2Graph` canónico —una única fuente de
verdad compartida con el exportador de sintaxis funcional OWL 2
([§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)).
Ambos consumidores analizan el proyecto una sola vez y leen el mismo
grafo canónico.

### 7.1 Construcción del grafo {#7-1-graph-construction}

`Owl2Graph` es un registro plano de cuatro componentes:

| Campo | Contiene |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — cada clase / propiedad declarada |
| `subclass_edges` | `Set<(Text, Text)>` — relaciones directas de subclase |
| `equivalence_pairs` | `Set<(Text, Text)>` — pares de equivalencia simetrizados |
| `disjoint_pairs` | `Set<(Text, Text)>` — pares de disyunción simetrizados |

Los pares de equivalencia y los pares de disyunción se almacenan
**simetrizados**: cuando el usuario escribe
`@owl2_disjoint_with([Pizza, IceCream])` en `Salad`, el grafo
almacena tanto `(Salad, Pizza)` como `(Pizza, Salad)`. Esto
mantiene a los recorredores de clausura insensibles a la
orientación.

Cada entidad es una Clase o una Propiedad. La fusión de múltiples
atributos está integrada: cuando una sola declaración lleva
`@owl2_class` *y* `@owl2_subclass_of` *y* `@owl2_disjoint_with`
*y* `@owl2_has_key`, los cuatro alimentan el mismo registro
`Owl2Entity` sin sobrescribir metadatos previos. De manera similar,
los atributos de propiedad fusionan indicadores característicos de
un bloque solo de indicadores `@owl2_characteristic` en un bloque
`@owl2_property` más rico sobre la misma `fn`.

### 7.2 Clausura de subclases {#7-2-subclass-closure}

`subclass_closure()` calcula el conjunto de ancestros
**reflexivo-transitivo** de cada clase mediante punto fijo
iterativo —el retículo de posibles conjuntos de ancestros es finito
(acotado superiormente por el cuadrado de la cantidad de
entidades), de modo que la terminación está garantizada.

Cada pasada propaga un nivel más profundo; el punto fijo se
alcanza tras como máximo `depth(graph)` iteraciones. Para la
ontología canónica Pizza (~200 clases, profundidad ~5) la clausura
converge en microsegundos.

### 7.3 Detección de ciclos {#7-3-cycle-detection}

Toda clase C con `C ⊑* C` (transitivamente) es insatisfacible en
DL. `detect_cycles` recorre las aristas de subclase y marca ambas
mitades de cada ciclo:

- Los autobucles directos (`@owl2_subclass_of(self)`) se detectan
  mediante igualdad simple sobre los extremos de la arista.
- Los ciclos transitivos se detectan a través de la clausura: si
  `parent` está en la clausura de ancestros de `child` y `child`
  está en la de `parent`, ambos se añaden al conjunto cíclico.

Tanto `child` como `parent` se añaden cuando se detecta un ciclo
transitivo, para que el usuario vea el anillo completo en lugar de
una sola arista. La longitud del anillo queda implícita en la
clausura: cada miembro del ciclo obtiene el mismo conjunto de
clausura.

### 7.4 Partición de equivalencia {#7-4-equivalence-partition}

Las equivalencias en OWL 2 son por pares; el objeto matemático
canónico es la *partición en clases de equivalencia*.
`equivalence_partition` la calcula mediante union-find:

1. Inicializar `parent[c] = c` para cada clase mencionada en un
   par de equivalencia.
2. Para cada `(a, b)` en `equivalence_pairs`, unir ambas raíces.
3. Agrupar por raíz final; emitir grupos de tamaño ≥ 2.

La salida es `List<Set<Text>>` —cada conjunto es una clase de
equivalencia. El exportador OWL 2 FS aguas abajo usa esta
proyección para emitir exactamente un axioma
`EquivalentClasses(...)` por partición, en lugar de una arista
redundante por pares por cada declaración.

### 7.5 Detección de conflictos de disyunción/subclase {#7-5-disjoint-subclass-conflict-detection}

La inconsistencia canónica de DL: una clase C declarada *disjunta
de* D Y donde C también es una *subclase de* D (directa o
transitivamente). Una ontología así no tiene modelo.

`detect_disjoint_violations` devuelve cada par infractor —tanto
las formas de disyunción consigo misma como las de conflicto de
subclase salen a la luz. Se comprueban ambas direcciones (la
disyunción es simétrica); cada violación aparece exactamente una
vez.

### 7.6 Política de inconsistencias {#7-6-inconsistency-policy}

`audit --owl2-classify` propaga ciclos y violaciones de disyunción
como **código de salida distinto de cero**. La CLI es estricta:
cualquier inconsistencia hace fallar la compilación. Los paneles de
CI que consumen la salida JSON ven los mismos arreglos `cycles[]` y
`disjoint_violations[]`, de modo que los paneles pueden hacer
fallar los PR que introduzcan defectos ontológicos sin volver a
ejecutar la auditoría por sí mismos.

---

## 8. Exportación a sintaxis funcional de OWL 2: `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` recorre el mismo `Owl2Graph` compartido
con la auditoría
([§7](#7-graph-audit-semantics-verum-audit-owl2-classify)) y emite
un archivo `.ofn` compatible con Pellet / HermiT / Protégé /
FaCT++ / ELK / Konclude según la Recomendación W3C OWL 2
Functional-Style Syntax (Segunda edición, 11 de diciembre de 2012).

### 8.1 Estructura de salida {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

El IRI base se deriva del campo `name = "..."` en `Verum.toml`
(típicamente bajo `[cog]`, recurriendo a `"verum-export"` como
respaldo) — `http://verum-lang.org/ontology/<cog-name>`. Una declaración
de prefijo `:` asocia el espacio de nombres local a esa base IRI,
de modo que todas las referencias a nombres locales en el cuerpo
(`:Animal`, `:knows`) se resuelven correctamente sin repetir el IRI
por cada axioma.

### 8.2 Determinismo a nivel de bytes {#8-2-byte-determinism}

Toda colección que contribuye al cuerpo se ordena
alfabéticamente. El mismo proyecto produce los mismos bytes entre
ejecuciones, sistemas de archivos y plataformas —lo que convierte
la exportación en un artefacto apto para CI. De manera predeterminada,
`verum export --to owl2-fs` escribe en `certificates/owl2-fs/export.ofn`;
pasa `-o <PATH>` para seleccionar una ruta de archivo explícita:

```bash
verum export --to owl2-fs -o old.ofn
# ... editar declaraciones de la ontología ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

Esto produce un diff mínimo que destaca exactamente el cambio del
usuario.

El paso de desimetrización en la emisión de `DisjointClasses`
merece una nota: el grafo almacena tanto `(Pizza, IceCream)` como
`(IceCream, Pizza)` simetrizados; el exportador conserva únicamente
el orden lexicográfico mínimo (`(IceCream, Pizza)` dado que
`IceCream < Pizza`), de modo que la salida tiene exactamente un
axioma `DisjointClasses(...)` por par declarado, no dos.

### 8.3 Mapeo por atributo {#8-3-per-attribute-mapping}

| Atributo de Verum | Axioma de OWL 2 FS |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + axioma por indicador |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | `EquivalentClasses(...)` por partición |
| `@owl2_disjoint_with([...])` | `DisjointClasses(...)` por par, en orden lexicográfico mínimo |
| `@owl2_characteristic(F)` | `<F>ObjectProperty(:Name)` por indicador |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

Los indicadores característicos se asignan directamente a sus
nombres canónicos de axioma del W3C: `Symmetric` →
`SymmetricObjectProperty`, `Transitive` →
`TransitiveObjectProperty`, `Functional` →
`FunctionalObjectProperty`, etc. (siete en total según la Tabla 6
de Shkotin).

### 8.4 Ida y vuelta con herramientas externas {#8-4-round-trip-with-external-tools}

El par `verum export --to owl2-fs` /
`verum import --from owl2-fs <file.ofn>` realiza un ida y vuelta a través de
todo razonador OWL 2 convencional. El contrato para la identidad de
ida y vuelta: un `foaf.owl` compatible con Pellet consumido
mediante `verum import` y reexportado mediante `verum export`
produce una salida idéntica byte a byte a la entrada. `verum audit --round-trip`
audita los marcadores de ida y vuelta a nivel de corpus junto con las
comprobaciones de exportación/importación de OWL 2 del proyecto.

---

## 9. Flujo de trabajo de CLI {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # Huella de OWL 2 (bajo owl2_fs)
verum audit --coord                                    # Proyección de coordenada MSFS
verum audit --owl2-classify                            # Clasificación consciente del grafo (§7)
verum audit --hygiene                                  # Higiene de articulación
verum audit --epsilon                                  # Distribución ε Actic (incl. ε_classify)
verum audit --hygiene-strict                           # Higiene de enlace (CI)
verum verify --mode proof                              # Subsunción / clasificación
verum export --to owl2-fs                              # Emisor OWL 2 FS (§8)
verum import --from owl2-fs ontology.ofn               # Importador OWL 2 FS
```

`verum audit --epsilon` reconoce `ε_classify` como la octava
primitiva Actic: una función decorada con
`@enact(epsilon: "ε_classify")` se clasifica como trabajo de
clasificación de ontologías y aparece en su propio segmento de la
distribución ε. Véase
[Biblioteca estándar dual OC/DC](actic-dual.md#2-the-eight-ε-primitives)
para la tabla completa de primitivas.

`verum audit --coord` proyecta cada teorema de `owl2_fs` a su
coordenada MSFS `(owl2_fs, ν=1, τ=intensional)` —el fragmento
decidible SROIQ DL. Véase [Coordenada MSFS](msfs-coord.md) para la
aritmética completa del retículo.

---

## 10. Composición entre marcos {#10-cross-framework-composition}

Un puente canónico `owl2_fs → lurie_htt` lleva hechos de OWL 2 al
mundo ∞-topos / categórico mediante la familia de axiomas
`@framework_translate`:

| Operador OWL 2 | Imagen en HTT |
|---|---|
| Class | Prehaz sobre la categoría discreta de individuos (HTT 1.2.1) |
| ObjectProperty | Funtor entre prehaces de clases |
| SubClassOf | Monomorfismo en el topos de prehaces |
| EquivalentClasses | Isomorfismo |
| ObjectPropertyChain | Composición de funtores |
| HasKey | Condición de prehaz representable (HTT 5.1) |

El mismo patrón de puente se extiende al resto del paquete
fundacional estándar de seis marcos (`baez_dolan`,
`schreiber_dcct`, `connes_reconstruction`, `petz_classification`):
cada nuevo puente aporta sus axiomas `@framework_translate` y un
corpus de OWL 2 pasa a ser interpretable en el marco destino.

### Emparejamiento de Morita — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

El puente directo `owl2_to_htt.vr` se empareja con
`htt_to_owl2.vr` (31 marcadores en cada dirección). El par está
registrado como `MORITA_PAIR_OWL2_HTT` en
`core/theory_interop/bridges/mod.vr` y es consumido por el **único
axioma unificado** `bridge_round_trip_property` que respalda cada
par de Morita que incluye Verum. No existe un clasificador de
fidelidad por puente ni un módulo de ida y vuelta por puente: la
enumeración canónica `TranslationVerdict` de
`core.theory_interop.coord` (`Morita | Strong | Moderate | Weak |
Untranslatable`) clasifica cada par de puentes de manera uniforme.
Añadir un nuevo par de Morita es una entrada en
`registered_morita_pairs()` más los dos archivos direccionales de
marcadores de traducción —sin código repetitivo.

---

## 11. Garantías operativas {#11-operational-guarantees}

La pila de OWL 2 ofrece los siguientes contratos observables:

1. **Exportación canónica determinista.** `verum export --to owl2-fs`
   emite OWL 2 Functional-Style Syntax ordenada y determinista a nivel
   de bytes con comentarios de cabecera de Verum,
   `Prefix(:=<http://verum-lang.org/ontology/<name>#>)`, declaraciones
   `ObjectProperty` y axiomas `HasKey(:C (:p) ())` normalizados
   (normalizando archivos OWL externos en lugar de reproducir archivos
   de entrada arbitrarios byte a byte).
2. **Comprobaciones de clasificación a nivel de grafo.** `verum audit --owl2-classify`
   calcula la clausura reflexivo-transitiva de `SubClassOf`, las particiones
   de equivalencia (union-find), la detección de ciclos de subclases y la
   detección de inconsistencias de disyunción/subclase directamente sobre
   `Owl2Graph` (es un clasificador rápido de grafos más que un razonador
   DL/EL completo como HermiT para expresiones de clase complejas o cadenas
   de roles).
3. **Completitud de la crónica de auditoría.**
   `verum audit --framework-axioms` (con `--format json` para filtrado
   automático por `owl2_fs`) enumera cada operador de OWL 2 utilizado
   con su cita de tabla/fila en Shkotin 2019. (`verum audit --round-trip`
   audita por separado las citas de dualidad AC/OC de Diakrisis en lugar
   de la exportación/importación de OWL 2.)
4. **No interferencia entre marcos.** Un corpus de Verum que
   mezcla teoremas `@framework(lurie_htt, …)` con ontologías
   `@framework(owl2_fs, …)` compila y verifica limpiamente.
5. **Traducción entre teorías.**
   `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   (3 argumentos: origen, destino y mapeo parcial explícito `List<(Int, Int)>`)
   produce `Maybe<TranslationResult>`.

---

## 12. Lecturas adicionales {#12-further-reading}

- [Axiomas de marco](framework-axioms.md) — el sistema
  `@framework(name, citation)` que produce la frontera de
  confianza que habita OWL 2.
- [Coordenada MSFS](msfs-coord.md) — la proyección en el retículo
  que ubica a OWL 2 en `ν=1, τ=intensional`.
- [Higiene de articulación](articulation-hygiene.md) — la higiene
  de superficie que interactúa con expresiones de clase
  autorreferenciales en OWL 2.
- [Núcleo confiable](trusted-kernel.md) — las reglas del núcleo
  (`K-FwAx`, `K-Refine`) que consumen axiomas de OWL 2.
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from
  HOL point of view* — el puente formal entre OWL 2 Direct
  Semantics y la lógica de orden superior que sigue la codificación
  de este módulo.
- Recomendación W3C OWL 2 Direct Semantics (Segunda edición), 11
  de diciembre de 2012. <https://www.w3.org/TR/owl2-semantics/>
- Recomendación W3C OWL 2 Functional-Style Syntax (Segunda
  edición). <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Segunda edición).
  <https://www.w3.org/TR/owl2-primer/>
