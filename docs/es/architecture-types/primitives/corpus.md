---
sidebar_position: 10
title: "Corpus — primitivas entre cogs"
description: "El lado de corpus de ATS-V: variantes de CorpusInvariant, declaraciones @arch_corpus / @framework, recorredor transitivo de pares (AP-019 / AP-024), citas de marco bridge_corpus + bridge_tier. La primitiva arquitectónica que vive un nivel por encima de Shape por cog."
slug: "/es/docs/architecture-types/primitives/corpus"
locale: "es"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "b31e69b2e5a6a3b0"
---

# Corpus — primitivas entre cogs {#corpus-cross-cog-primitives}

Las ocho primitivas por cog ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
describen la intención arquitectónica de *un único cog*. Algunos
defectos arquitectónicos no son por cog: solo se manifiestan cuando
dos o más cogs se componen. Las **primitivas de corpus** son la
maquinaria para esas comprobaciones entre cogs.

Esta página completa el catálogo de primitivas. Donde las primitivas
por cog responden «¿qué aspecto tiene *este* cog?», las primitivas
de corpus responden «¿qué aspecto tiene *todo el grafo de cogs* en
conjunto?».

## 1. Por qué una primitiva separada {#1-why-a-separate-primitive}

Las comprobaciones de `@arch_module(...)` por cog se disparan
durante la propia compilación del cog: disciplina de capacidades,
integridad de ciclo de vida y el catálogo de 40 patrones de defectos
de un solo cog. Pero un cog no puede, por sí mismo, saber cosas
como:

- Si su cadena `composes_with` forma un ciclo.
- Si el fundamento que reclama es *consistente* con cada cog al que
  alcanza transitivamente.
- Si los privilegios que `requires` son *producibles* por algún cog
  en otro lugar del corpus.
- Si algún cog a tres saltos de distancia degrada el ciclo de vida
  por debajo del rango que este cog reclama.

Cada una de estas es una propiedad emergente de todo el grafo de
composición. ATS-V las gestiona con una anotación separada,
`@arch_corpus(...)`, adjuntada en el `mod.vr` raíz del cog del
binario o biblioteca de nivel superior. La superficie del lado de
Verum reside en
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
la implementación del lado del núcleo reside en
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Los cuatro invariantes canónicos de corpus {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

El tamaño del elenco está fijado en exactamente **4**. Añadir un
quinto requiere el RFC ATS-V-008 + incremento de enum en el lado del
núcleo + actualización de pruebas de pin (véase
[pin entre lados](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

La clausura transitiva de las aristas `composes_with` es un DAG.
Esto es por corpus en lugar de por cog porque la detección de ciclos
requiere el grafo completo: la declaración local de un cog A de que
se compone con B no contiene información sobre si B (o la clausura
transitiva de B) alcanza a A.

El núcleo calcula las SCC del grafo de composición y reporta un
`CorpusViolation` por cada SCC de tamaño ≥ 2. Cada violación lista
el ciclo completo en `affected_cogs`.

**Nota**: el defecto por cog AP-003 `DependencyCycle` se dispara
cuando los pares *directos* de un único cog forman un ciclo (a → b →
a, ambas aristas visibles desde la declaración de a). Este
invariante de corpus detecta el caso multisalto (a → b → c → a)
donde ninguna declaración de un solo cog ve el anillo completo.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Para cada par de cogs `(A, B)` conectados por una arista
`composes_with`:

- Si `A.foundation == B.foundation`, el par es consistente
  trivialmente.
- Si `A.foundation ≠ B.foundation`, el par debe tener una
  declaración explícita `@framework(bridge_corpus, "A → B", ...)` en
  algún lugar del corpus que nombre un funtor que preserve los
  valores de verdad de los predicados de refinamiento.

Sin el puente, el corpus *no* es un universo de pruebas coherente:
los refinamientos válidos en el fundamento de `A` pueden evaluarse
sin sentido en el de `B`. El defecto de un solo cog AP-005
`FoundationDrift` detecta las aristas directas; el invariante de
corpus detecta el caso transitivo a través del recorredor de pares
(§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Ningún cog del corpus puede declarar `stratum = LAbs`. `LAbs` es la
frontera absoluta del espacio de módulos de Fundación Modular
Estratificada — un estrato reservado para la propia frontera
AFN-T α, nunca reclamable por un cog productivo. El defecto por cog
AP-011 `AbsoluteBoundaryAttempt` detecta la declaración local; este
invariante de corpus es su espejo de red de seguridad en la puerta de
corpus, asegurando que ninguna refactorización futura pueda
introducir uno sin disparar ambas alarmas.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Para cada cog `A` del corpus, cada entrada de `A.requires` debe
satisfacer al menos una de las siguientes condiciones:

- Algún otro cog `B` expone la capacidad correspondiente
  (`B.exposes` la contiene).
- La capacidad está registrada como `transfers_privilege: true` en
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (el registro de clausura AT-1 — actualmente 7 entradas canónicas:
  `logger`, `metrics`, `tracing`, `config_read`, `config_admin`,
  `supervisor_spawn`, `kernel_intrinsic`).

Sin clausura, el corpus tiene *requires insatisfechos* — un cog pide
algo que nadie le da, lo que significa que ninguna ejecución
satisfará realmente las precondiciones de `A` en tiempo de
ejecución. La comprobación de clausura AT-1 por cog solo ve los
`requires` propios de A; el invariante de corpus verifica el lado
productor entre cogs.

## 3. Los tipos de diagnóstico estructurados {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

`CorpusReport` es el resultado agregado. Una lista `violations`
vacía significa que el corpus superó todos los invariantes; la puerta
de auditoría trata `corpus_report_is_load_bearing(r) == true` como
la luz verde para promocionar una compilación de lanzamiento.

La única función auxiliar:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

es lo que `verum audit --gate` comprueba antes de permitir un
despliegue en producción.

## 4. La anotación — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Donde `@arch_module(...)` anota un único cog, `@arch_corpus(...)`
anota la *raíz* de un binario o biblioteca multicog. La anotación va
en la declaración de punto de entrada `module ...;` en la parte
superior del `mod.vr` raíz del cog:

```verum
@arch_corpus(
    bridge_tier:   [],                   // lista de BridgeTier — véase §6
    bridge_corpus: ["app → external_oidc"],   // puentes de fundamento
    invariants:    [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Cuando se omite, el núcleo aplica el elenco canónico completo de 4
invariantes a cada cog del corpus — este es el valor predeterminado
recomendado. Enumerar los invariantes explícitamente solo tiene
sentido cuando el corpus *excluye* deliberadamente uno (por ejemplo,
un corpus de exploración temprana que aún no ha convergido hacia la
consistencia de fundamentos); el paquete de auditoría registra la
exclusión y la presenta como una advertencia explícita.

## 5. Recorredor transitivo de pares (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Dos de los 40 antipatrones requieren análisis de corpus
**multisalto**: solo se disparan cuando una cadena de longitud ≥ 2
alcanza un cog que viola el predicado, no en pares directos (esos
están cubiertos por AP-005 / AP-009 de un solo salto).

| Antipatrón | Predicado (profundidad ≥ 2) | Resolutor |
|---|---|---|
| AP-019 `FoundationDowngrade` | `self.foundation > terminal.foundation` a lo largo de la cadena | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `self.lifecycle.rank > terminal.lifecycle.rank` a lo largo de la cadena | `resolve_transitive_lifecycle_regressions` |

La primitiva compartida de teoría de grafos reside en
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
como un recorredor primero en profundidad (DFS):

El recorredor expone un único punto de entrada
`for_each_transitive_peer`. Entradas:

| Parámetro | Rol |
|-----------|-----|
| `registry`| El registro completo de cogs, indexado por nombre. |
| `start`   | El cog inicial. |
| `visit`   | Una función callback invocada una vez por cada par alcanzable. |

El recorredor utiliza una profundidad transitiva máxima fija de `32`,
que coincide con la cota de profundidad del corpus de auditoría
documentada en otra parte de esta sección.

El recorredor emite `PeerVisit { path, shape }` para cada cog
alcanzable a profundidad `≥ 1`, donde `path` registra la cadena
completa. Los resolutores por antipatrón consumen el flujo de
visitas y aplican su propio predicado, filtrando por
`path.len() ≥ 3` (= profundidad ≥ 2 entre inicio y terminal, ya que
`path` incluye ambos extremos).

### 5.1 Por qué un recorredor compartido {#5-1-why-a-shared-walker}

Antes del recorredor, cada antipatrón transitivo habría
reimplementado DFS con su propia prevención de ciclos y cota de
profundidad. Eso creaba tres problemas:

- **Coste cuadrático** — N antipatrones transitivos recorren el
  mismo grafo N veces.
- **Riesgo de deriva** — distintos recorredores podrían discrepar
  sobre la semántica de ciclos o los límites de profundidad.
- **Brechas de solidez** — las reimplementaciones podrían omitir
  casos límite que el recorredor canónico sí maneja.

Distribuir la primitiva una sola vez significa que cada futuro
antipatrón transitivo (p. ej., AP-018 `CompositionPathDeception`,
planificado, profundidad ≥ 2) se compone contra
`for_each_transitive_peer` en lugar de implementar el suyo propio.

### 5.2 Prevención de ciclos {#5-2-cycle-prevention}

Los grafos `composes_with` DEBERÍAN ser acíclicos (AP-003 exige
ciclos directos; el invariante de corpus `NoCircularDependencies`
exige ciclos transitivos). Pero el recorredor aun así se defiende
contra ciclos en caso de que AP-003 no se haya disparado todavía o
el registro esté a mitad de población. Cada nombre de cog visitado
se añade a un `BTreeSet<&str>`; revisitar corta el recorrido.

### 5.3 Cota de profundidad {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` — un grafo de cogs de 32 saltos de
profundidad es patológico o está a mitad de carga. La cota evita
desbordamientos de pila ante entradas adversarias; los corpus
legítimos tienen profundidad `≪ 32` (típico: profundidad 4-8 para
bibliotecas medianas, profundidad 1-3 para aplicaciones). Cuando el
recorredor trunca en la cota de profundidad, el truncamiento se
notifica en el flujo de visitas para que los invocadores puedan
marcarlo (normalmente como advertencia).

## 6. Puentes entre fundamentos — `@framework(...)` {#6-cross-foundation-bridges-framework}

Cuando un corpus necesita genuinamente mezclar fundamentos (p. ej.,
una aplicación escrita contra `Foundation.ZfcTwoInacc` que delega
una primitiva criptográfica a un cog escrito contra
`Foundation.Cic`), el puente se declara mediante el atributo
`@framework(...)`. Tres variantes:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard")
@framework(bridge_tier,   "Aot → Interp via thin-wrapper FFI")
@framework(ats_v,         "<cita descriptiva para descarga AT>")
```

| Variante | Descarga | Notas |
|---|---|---|
| `bridge_corpus` | `FoundationConsistency` para la arista nombrada | Nombra el funtor; el núcleo no comprueba la corrección del funtor — solo comprueba que la cita existe |
| `bridge_tier`   | Composición entre niveles (Aot ↔ Interp ↔ Gpu) | Distinto del puente de Foundation — mismo fundamento, distinto entorno de ejecución |
| `ats_v`         | El propio axioma de descarga de núcleo AT-N del cog | Texto opaco — el auditor lo lee |

El núcleo registra la cita pero no verifica matemáticamente el
puente — esa responsabilidad reside en el auditor (o en un
artefacto de prueba dedicado en
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/)).
La anotación es un *marcador de compromiso*: el autor del corpus se
ha comprometido con un puente específico, y el paquete de auditoría
registra qué puentes se declararon y qué funtores los descargan.

## 7. Disciplina por cog que cierra el corpus {#7-per-cog-discipline-that-closes-the-corpus}

Varias anotaciones ATS-V por cog son portantes para las
comprobaciones de corpus aunque declaren hechos por cog:

| Declaración por cog | Clausura de corpus que la consume |
|---|---|
| `composes_with: [...]` | Arista del grafo `NoCircularDependencies` |
| `foundation: F` | Comprobación por pares `FoundationConsistency` |
| `stratum: S` | Filtro `NoLAbsClaim` (debe rechazar `LAbs`) |
| `requires: [...]` / `exposes: [...]` | Emparejamiento productor/consumidor `CapabilityClosure` |
| `lifecycle: L` | Análisis de cadena de regresión transitiva AP-024 |

Esta es la «palanca» de ATS-V: cada afirmación por cog alimenta
directamente a un invariante a nivel de corpus. Ningún cog necesita
conocer el corpus — el comprobador de corpus deriva todo del
registro `Shape` por cog.

## 8. Composición con @arch_module {#8-composition-with-archmodule}

Un cog que participa en un corpus multicog declara su intención por
cog mediante `@arch_module(...)`; la raíz del corpus declara la
disciplina entre cogs mediante `@arch_corpus(...)`. Ambos se
componen *por agregación*, no por herencia:

```verum
// por cog (cada cog del corpus tiene una)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Theorem("v0.1"),
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// raíz de corpus (exactamente una por binario/biblioteca)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Cuando el núcleo ejecuta `arch_phase_one_with(...)`, recorre cada
`@arch_module(...)` para construir un `Shape` por cog y luego
ejecuta los invariantes de corpus sobre el registro completo. Un
fallo en cualquiera de las fases produce un `ArchitecturalDefect`
estructurado con código RFC estable (por cog: `ATS-V-AP-NNN`;
corpus: `ATS-V-CORPUS-<nombre>`).

## 9. Integración con el paquete de auditoría {#9-audit-bundle-integration}

Tanto las comprobaciones por cog como las comprobaciones por corpus
alimentan al agregador `verum audit --bundle`. El JSON del paquete
incluye:

- Por cog: cada `ArchitecturalDefect` producido por AP-001..AP-040
- Por corpus: cada `CorpusViolation` de los cuatro invariantes
  canónicos
- Resúmenes de elenco: distribución de ciclo de vida, frecuencia de
  AP, grafo de citas de marco
- Pruebas de descarga: el veredicto de cada axioma `kernel_arch_*`
  por cog y global

La parte a nivel de corpus del paquete es lo que inspecciona la
puerta de auditoría al promocionar un lanzamiento. Un
`CorpusReport.violations` vacío es el predicado portante — véase la
función auxiliar de la §3.

## 10. Autoaplicación — el corpus se tipa a sí mismo {#10-self-application-the-corpus-types-itself}

El propio cog `core.architecture.corpus` declara
`@arch_module(foundation: ZfcTwoInacc, stratum: LFnd, lifecycle:
Theorem("v0.1"))`. El corpus que incluye el comprobador de corpus es
comprobado por el comprobador de corpus. Esta es la disciplina de
[autoaplicación](../self-application.md): ATS-V tipa su propia
implementación mediante la misma maquinaria que ofrece al código de
usuario. Los cuatro invariantes canónicos se aplican tanto a
`core.architecture.corpus` como a cualquier cog de usuario:

- **NoCircularDependencies** — `core.architecture.corpus` no se
  compone con nada que lo reimporte transitivamente.
- **FoundationConsistency** — cada par transitivo de
  `core.architecture.corpus` es `ZfcTwoInacc`.
- **NoLAbsClaim** — `core.architecture.corpus` declara `LFnd`, no
  `LAbs`.
- **CapabilityClosure** — `core.architecture.corpus` no requiere
  ningún privilegio más allá de la intrínseca estándar de descarga
  de núcleo.

Esta clausura es lo que hace confiable el lado de corpus de ATS-V:
el verificador del verificador es el mismo que el verificador.

## 11. Referencias cruzadas {#11-cross-reference}

- [Resumen del catálogo de antipatrones](../anti-patterns/overview.md)
- [Ontología de capacidades — clausura AT-1](../primitives/capability.md)
- [Pruebas de pin entre lados](../cross-side-pin.md)
- [Superficie de operacionalización](../operationalisation.md)
- [Autoaplicación](../self-application.md)
- [Modelado de amenazas adversarias](../red-team.md)
