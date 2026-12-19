---
sidebar_position: 15
title: "Autoaplicación — ATS-V anotado por ATS-V"
description: "ATS-V se tipa a sí mismo. Cada primitiva del sistema de tipos arquitectónicos se declara en un cog de Verum cuyo propio Shape es comprobado por el mismo verificador de tipos arquitectónicos."
slug: "/es/docs/architecture-types/self-application"
locale: "es"
canonicalId: "architecture-types/self-application"
canonicalSha256: "12837c3db477460e"
---

# Autoaplicación — ATS-V anotado por ATS-V {#self-application-ats-v-annotated-by-ats-v}

Una afirmación de solidez en un sistema que clasifica a otros solo es
sostenible cuando *el sistema sobrevive a su propia clasificación*. Un sistema
de tipos que no puede tiparse a sí mismo; un marco de verificación que no puede
verificar su propia corrección; un sistema de tipos arquitectónicos que no puede
anotar sus propias primitivas: cada uno es, por construcción, más débil que los
artefactos que pretende gobernar.

ATS-V es **autoaplicable**. Cada primitiva del sistema de tipos
arquitectónicos —`Capability`, `Boundary`, `Composition`, `Lifecycle`,
`Foundation`, `Tier`, `Stratum`, `Shape`— se declara en un cog de Verum cuyo
propio `Shape` es comprobado por exactamente el mismo verificador de tipos
arquitectónicos.

Esta página documenta la autoaplicación: qué cog declara los tipos de ATS-V,
qué afirma su `Shape` y por qué la autoaplicación es más que estética: es la
*prueba* de que las primitivas de ATS-V son suficientes.

## 1. El cog que declara ATS-V {#1-the-cog-that-declares-ats-v}

Las primitivas de ATS-V residen en `core.architecture.types`. La propia
anotación `@arch_module(...)` del cog es:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v0.1"),
)
module core.architecture.types;

// `Bool`, `Int`, `Maybe`, `List` y `Text` están integrados — no hay
// `core.prelude` desde el cual montarlos, y no se necesita ningún mount.

// =====================================================================
// Las ocho primitivas arquitectónicas — declaradas aquí, comprobadas por ATS-V
// =====================================================================

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is { ... };

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);

// ... las primitivas restantes ...
```

El cog se declara a sí mismo como un `[T]` `Theorem`, fundamento
ZFC + 2-inacc, estrato `LFnd`. El compilador verifica estas afirmaciones frente
al cuerpo, igual que lo haría con cualquier otro cog anotado.

## 2. La disciplina — sin vía de escape privilegiada {#2-the-discipline-no-privileged-escape}

La disciplina crucial: **no existe ninguna vía de escape privilegiada**. El
verificador de tipos arquitectónicos que valida el código de aplicación *también
valida* `core.architecture.types`. Si el sistema de tipos arquitectónicos
rechaza un `Shape`, eso incluye los `Shape` pertenecientes a su propia
implementación.

Tres consecuencias concretas:

1. **El `Lifecycle` `[T]` del cog exige que toda función pública lleve
   `@verify(...)`.** Y así es: las definiciones de tipos son declaraciones de
   clase `Definition` cuyo descargo es trivial.
2. **La declaración `Foundation.ZfcTwoInacc` del cog se comprueba frente a sus
   importaciones.** Solo monta `core.prelude` (que a su vez está fundamentado en
   ZFC), por lo que se respeta la disciplina de fundamentos.
3. **Se comprueba la disciplina `composes_with` del cog.** El cog es montado por
   `core.architecture.checks` y muchos otros cogs; el grafo entre cogs respeta
   el orden de ciclo de vida y la disciplina de capacidades.

## 3. Por qué la autoaplicación es más que estética {#3-why-self-application-is-more-than-aesthetics}

Una primitiva que el propio ATS-V necesita pero no puede expresar en su propia
superficie es, por construcción, una primitiva que *no pertenece* al conjunto
canónico. La autoaplicación es la *prueba* de que las primitivas son
suficientes.

Tres pruebas de ejemplo:

### 3.1 Prueba: ¿puede ATS-V expresar su propio carácter fundacional? {#3-1-test-can-ats-v-express-its-own-foundational-character}

El cog declara `Foundation.ZfcTwoInacc` y `MsfsStratum.LFnd`. Estas primitivas
bastan: no se necesita ninguna extensión a las variantes de `Foundation` o
`MsfsStratum` para tipar el cog. ✓

### 3.2 Prueba: ¿puede ATS-V expresar su propia disciplina de capacidades? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

El cog tiene `exposes` vacío y `requires` vacío: proporciona únicamente
definiciones de tipos y no *hace* nada. El `[]` (lista vacía) de la primitiva
`Capability` basta para este caso. ✓

### 3.3 Prueba: ¿puede ATS-V expresar sus propias reglas de composición? {#3-3-test-can-ats-v-express-its-own-composition-rules}

El cog monta `core.prelude` y es montado por muchos cogs aguas abajo. La
primitiva `composes_with` (con sus reglas de conservación de capacidades y
ciclo de vida) basta para tipar el grafo de importaciones del cog. ✓

Si cualquiera de estas pruebas *fallara* —si el cog no pudiera tiparse mediante
sus propias primitivas—, eso indicaría la falta de una primitiva. Las
primitivas de Verum han evolucionado con el tiempo precisamente gracias a este
tipo de pruebas; las ocho actuales constituyen el *conjunto mínimo suficiente*.

## 4. La recursión fundamentada por Lifecycle.Theorem {#4-the-recursion-grounded-by-lifecycle-theorem}

Un posible antipatrón: una regresión infinita en la que la corrección del
sistema de tipos dependa de su propia corrección. La autoaplicación sin anclaje
sería circular: la afirmación `Lifecycle.Theorem` del cog depende de la solidez
del sistema de tipos arquitectónicos, que es justamente lo que el cog está
definiendo.

La recursión queda *fundamentada* por dos factores:

1. **El `Lifecycle` es `Theorem("v0.1")`**: una versión *específica*. Las
   versiones futuras podrán ser `Theorem("v0.2")`, etc., pero la solidez de la
   versión actual no depende de versiones futuras.
2. **La base confiable es independiente.** Las primitivas de ATS-V se definen
   en Verum, pero el *verificador* está implementado en Rust en
   `verum_kernel::arch`. La implementación en Rust es auditable de forma
   independiente; las primitivas del lado Verum son un *espejo* cuya
   alineación queda fijada por pruebas del lado del núcleo.

La recursión es, por tanto, una recursión de *certificación* (el cog certifica
su propio `Shape`), pero no de *arranque autorreferencial* (el verificador no
se ejecuta en el mismo código Verum que está comprobando).

## 5. La perspectiva CVE de siete capas {#5-the-cve-seven-layer-perspective}

La autoaplicación es una pregunta CVE-L6: *¿es C-V-E el marco cuando se aplica
a sí mismo?* Véase
[CVE — higiene de articulación](./cve/articulation-hygiene.md) para la
disciplina L6 de prohibición de registros.

La autoaplicación de ATS-V responde afirmativamente a L6:

- **C:** las primitivas se realizan como tipos Verum — ✓.
- **V:** el cog es verificado en tipos por el sistema de tipos arquitectónicos — ✓.
- **E:** las definiciones de tipos se extraen de forma trivial — ✓.

Los tres ejes en L6. El marco sobrevive a la autoaplicación.

## 6. El registro en la crónica de auditoría {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` incluye `core.architecture.types` en su inventario.
La entrada del cog:

```json
{
  "cog":         "core.architecture.types",
  "lifecycle":   { "variant": "Theorem", "since": "v0.1", "rank": 6 },
  "foundation":  "ZfcTwoInacc",
  "stratum":     "LFnd",
  "at_tier":     "Aot",
  "exposes":     [],
  "requires":    [],
  "composes_with": [],   // valor por defecto permisivo
  "self_attesting": true
}
```

El campo `self_attesting: true` es informativo: marca los cogs que contribuyen
a la propia implementación de ATS-V. Los auditores inspeccionan estos cogs con
especial cuidado porque sus `Shape` son fundamentales para el resto de la
auditoría.

## 7. El espejo del lado del núcleo {#7-the-kernel-side-mirror}

El `core.architecture.types` del lado Verum tiene un espejo en el lado del
núcleo en el módulo `arch` del núcleo confiable. Ambos se mantienen
sincronizados mediante el conjunto de pruebas del núcleo: cada variante añadida
en un lado tiene su variante correspondiente en el otro.

Este espejo es en sí mismo un artefacto arquitectónico. El lado del núcleo es
la *base confiable* (el núcleo que ejecuta las comprobaciones); el lado Verum es
la *superficie de autoaplicación* (las definiciones de tipos que examina el
núcleo). La divergencia entre ambos se manifiesta como un fallo en el conjunto
de pruebas del núcleo.

La disciplina se ha mantenido sin divergencias a lo largo de múltiples
revisiones. Las nuevas primitivas —cuando ATS-V creció de seis primitivas a
ocho— se añadieron a ambos lados de manera síncrona, con el conjunto de pruebas
imponiendo la paridad.

## 8. El cierre final {#8-the-final-closure}

La autoaplicación cierra el marco. ATS-V dice: *todo cog declara su `Shape`;
el `Shape` se comprueba; los defectos afloran como diagnósticos con código RFC*.
El marco se incluye a sí mismo en «todo cog» —y sobrevive a la comprobación.

El cierre es lo que hace a ATS-V apto como fundamento y no como una mera
convención. Un marco exento de su propia disciplina es, por construcción, más
débil que su propia disciplina. ATS-V no está exento.

## 9. Referencias cruzadas {#9-cross-references}

- [Vista general de Arquitectura-como-Tipos](./index.md) — el marco aplicado al
  código de usuario.
- [Las ocho primitivas arquitectónicas](./primitives/overview.md) — el conjunto
  canónico que pone a prueba la autoaplicación.
- [CVE — higiene de articulación](./cve/articulation-hygiene.md) — la
  disciplina L6 de prohibición de registros que satisface la autoaplicación.
- [Protocolo de auditoría](./audit-protocol.md) — la crónica de auditoría que
  registra la autocertificación.
