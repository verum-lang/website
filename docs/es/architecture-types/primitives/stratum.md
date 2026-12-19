---
sidebar_position: 8
title: "Stratum — estrato de admisibilidad lógica"
description: "La primitiva MsfsStratum: el perfil de admisibilidad lógica de un cog (LFnd / LCls / LClsTop / LAbs — constructivo / clásico / clásico+reflexión / absoluto). LAbs es inadmisible por AFN-T α."
slug: "/es/docs/architecture-types/primitives/stratum"
locale: "es"
canonicalId: "architecture-types/primitives/stratum"
canonicalSha256: "090e61af192a65d7"
---

# Stratum — estrato de admisibilidad lógica {#stratum-logical-admissibility-stratum}

Un **stratum** (estrato) en ATS-V es el **perfil de admisibilidad lógica** de
un cog: qué principios de razonamiento está autorizado a utilizar su contenido
y bajo qué perfiles de `Foundation` resulta, por tanto, admisible. La primitiva
stratum responde a *«¿cuánto compromiso lógico conlleva este cog?»*

:::info{title="Préstamo de nombres — no es la estratificación MSFS de 𝔐"}
Los nombres de variantes `LFnd` / `LCls` / `LClsTop` / `LAbs` proceden de MSFS
([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)), pero el
estrato de ATS-V mide una **cosa distinta**. En MSFS propiamente dicho, los
estratos clasifican objetos del espacio de módulos `𝔐` **por rol** —`L_Fnd` =
fundamentos ricos (R1)–(R5), `L_Cls` = *clasificadores* (M1)–(M5) (metamarcos
como ∞-cosmos o Fundamentos Univalentes, no «sistemas clásicos»), `L_Cls^⊤` =
clasificadores maximales—, mientras que el estrato de ATS-V gradúa el
*compromiso de razonamiento* de un cog: constructivo → clásico → clásico +
reflexión → absoluto. Ambas escalas solo se tocan en la cima: `LAbs` es
inadmisible aquí *porque* AFN-T demuestra allí que `L_Abs = ∅`. Para la
coordenada MSFS fiel al artículo de un teorema, véase
[Coordenada MSFS](../../verification/msfs-coord.md).
:::

```verum
public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;
```

Cuatro estratos, en orden creciente de compromiso lógico:

| Estrato | Lectura | Admisibilidad |
|---------|---------|---------------|
| **LFnd** | Nivel fundacional — contenido base | siempre admisible |
| **LCls** | Nivel clásico — razonamiento clásico | admisible bajo fundamentos clásicos |
| **LClsTop** | Nivel clásico superior — clásico con reflexión de nivel superior | admisible bajo descargo de torre de reflexión |
| **LAbs** | Nivel absoluto — cuantificación absoluta / reflexiva | **inadmisible** por AFN-T α (Teorema MSFS 5.1) |

## 1. ¿Por qué una estratificación? {#1-why-a-stratification}

La disciplina MSFS aborda un problema bien conocido en los fundamentos de las
matemáticas: a medida que se asciende en fuerza lógico-demostrativa, se
adquieren principios de razonamiento más potentes, pero también un mayor riesgo
de inconsistencia. Una estratificación sólida mantiene el contenido fuerte
*direccionable* (se puede razonar sobre él y transportar resultados entre
estratos) a la vez que impide que el contenido fuerte *contamine* los estratos
más débiles.

`MsfsStratum` de Verum convierte la estratificación en un elemento de primera
clase. El estrato de un cog se declara y es fundamental en
[`AP-007 StratumAdmissibility`](../anti-patterns/classical.md#ap-007).

## 2. Los cuatro estratos en detalle {#2-the-four-strata-in-detail}

### 2.1 `LFnd` — fundacional {#2-1-lfnd-foundational}

El nivel base. El contenido aquí:

- Utiliza únicamente razonamiento constructivo.
- Evita principios clásicos (LEM, AC).
- Es admisible bajo cualquier perfil de `Foundation`.

Es el estrato por defecto para el código de aplicación. La mayoría de los cogs
sin declaración explícita de estrato toman `LFnd` por defecto.

### 2.2 `LCls` — clásico {#2-2-lcls-classical}

El nivel clásico. El contenido aquí:

- Puede utilizar principios clásicos (LEM, AC).
- Es admisible bajo fundamentos que admiten esos principios (`ZfcTwoInacc`,
  `Cic`).
- *No* es admisible bajo fundamentos puramente constructivos (`Hott`, `Cubical`).

Un cog en `LCls` que interactúe con un cog de fundamento `Hott` requiere un
puente de razonamiento explícito.

### 2.3 `LClsTop` — clásico con reflexión de nivel superior {#2-3-lclstop-classical-with-top-level-reflection}

El nivel clásico superior añade reflexión de nivel superior: la capacidad de
razonar sobre el propio predicado de verdad de la metateoría en el nivel
superior. El contenido aquí:

- Utiliza principios clásicos más reflexión.
- Es admisible bajo fundamentos cuya metateoría satisface REF^k para el k
  requerido (véase [torre de reflexión](../../verification/reflection-tower.md)).

`LClsTop` es el estrato más fuerte admisible sin arriesgarse a anomalías de
cuantificación absoluta.

### 2.4 `LAbs` — absoluto {#2-4-labs-absolute}

El nivel absoluto. El contenido aquí:

- Utiliza cuantificación absoluta / reflexiva.
- Es **inadmisible** por AFN-T α (Teorema MSFS 5.1).
- Declarar un cog en `LAbs` dispara una comprobación de admisibilidad de
  estrato; la comprobación exige una certificación explícita de extensión por
  forzamiento (*forcing extension*).

En la práctica, ningún código de producción reside en `LAbs`. La variante existe
en el sistema de tipos para *evitar* escaladas accidentales: un cog que necesite
mencionar contenido `LAbs` debe hacerlo mediante un certificado de
admisibilidad explícito, no por herencia silenciosa.

## 3. La comprobación de admisibilidad de estrato {#3-the-stratum-admissibility-check}

`AP-007 StratumAdmissibility` se dispara cuando un cog que no es `LAbs`
menciona contenido del estrato `LAbs` sin un certificado de admisibilidad:

```verum
@arch_module(stratum: MsfsStratum.LFnd)
module my_app.production;

mount core.meta.absolute_reflective;     // <-- nombre ilustrativo;
                                         //     contenido del estrato LAbs

// Se dispara AP-007: un cog LFnd menciona contenido LAbs.
```

El diagnóstico sugiere una de estas opciones:

1. Mover el contenido a un cog `LAbs` con un atributo explícito
   `@admissibility_certificate(...)` que documente el argumento de extensión
   por forzamiento.
2. Eliminar el contenido (el código de producción normalmente no necesita
   reflexión absoluta).
3. Sustituir por contenido `LClsTop` bajo descargo de reflexión explícito.

## 4. El atributo `@admissibility_certificate(...)` {#4-the-admissibilitycertificate-attribute}

Cuando el contenido `LAbs` es genuinamente necesario —típicamente en corpus de
pruebas avanzados—, el certificado de admisibilidad hace explícita la
admisión:

```verum
@arch_module(stratum: MsfsStratum.LAbs)
@admissibility_certificate(
    method:    "forcing extension",
    citation:  "Shoenfield 1971 — absoluteness of forcing",
    condition: "ground model is L (the constructible hierarchy)",
)
module my_app.advanced.absolute_proof;
```

El certificado:

- Levanta la prohibición de inadmisibilidad AFN-T α para este cog específico.
- Añade la cita al inventario de axiomas de marco.
- Pasa a ser fundamental en la crónica de auditoría del proyecto: la solidez
  del proyecto descansa en el teorema de absolutidad citado.

## 5. La auditoría de coordenadas MSFS {#5-the-msfs-coordinate-audit}

`verum audit --bundle` recorre cada cog anotado y verifica la *coordenada*: el
par `(Foundation, Stratum)`. La coordenada debe ser admisible bajo el
`Lifecycle` declarado por el cog:

| Foundation | Stratum | Lifecycle admisible |
|------------|---------|---------------------|
| ZfcTwoInacc | LFnd | cualquiera |
| ZfcTwoInacc | LCls | Definition / Conditional / Theorem (con LEM/AC citado) |
| ZfcTwoInacc | LClsTop | Postulate / Conditional |
| ZfcTwoInacc | LAbs | Postulate (con certificado de admisibilidad) |
| Hott | LFnd | cualquiera |
| Hott | LCls | Conditional (LEM admitido como complemento clásico) |
| Hott | LClsTop | Postulate |
| Hott | LAbs | Postulate (con certificado de admisibilidad) |

Las coordenadas fuera de esta tabla disparan
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
cuando el cog reclama pertenencia a `LAbs`, o
[`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026)
cuando el cuerpo emplea constructos de un fundamento distinto al declarado.

## 6. Stratum y el patrón de mezcla de registros {#6-stratum-and-the-register-mixing-pattern}

Una interacción sutil: el antipatrón `AP-006 RegisterMixing` verifica que un
mismo cuerpo de prueba no mezcle dos *registros* MSFS (α-directo,
ε-indirecto, clásico, constructivo) sin una táctica explícita de puente de
registro. Los registros son más *finos* que los estratos: un único estrato
admite múltiples registros.

La relación:

| Stratum | Registros admisibles |
|---------|----------------------|
| LFnd | α-constructivo, ε-constructivo |
| LCls | α-clásico, ε-clásico, además de los registros de LFnd |
| LClsTop | todos los registros |
| LAbs | todos los registros, más el registro absoluto |

Un cog cuyo estrato admite múltiples registros tiene permiso para usarlos, pero
mezclarlos dentro de un mismo cuerpo de prueba sigue requiriendo la táctica de
puente de registro.

## 7. Comportamiento del estrato por defecto {#7-default-stratum-behaviour}

Los cogs sin declaración explícita de estrato toman `LFnd` por defecto. Este es
el valor por defecto *más restrictivo*: el cog no puede mencionar contenido
clásico sin antes:

1. Declarar un estrato superior mediante `@arch_module(stratum: ...)`, o
2. Importar contenido clásico a través de un puente.

Este valor por defecto hace que los cogs `LFnd` sean seguros por construcción.

## 8. Ejemplo práctico — proyecto multiestrato {#8-worked-example-multi-stratum-project}

```verum
// Estrato LFnd: código de producción, totalmente constructivo
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
)
module my_app.production.payment;

// Estrato LCls: contenido clásico usado en teoremas clásicos bien conocidos
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Conditional(["LEM admitted at this stratum"]),
)
module my_app.classical.continuum_proof;

// Estrato LClsTop: clásico con reflexión de nivel superior
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LClsTop,
    lifecycle:  Lifecycle.Postulate("Pohlers 2009 · iterated reflection"),
)
module my_app.advanced.reflection_proofs;
```

La auditoría recorre el corpus e informa del estrato de cada cog:

```
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; M cross-cog violations.

  Cog                     Foundation      Stratum   Modality
  ──────────────────────  ──────────────  ────────  ────────
  …
```

Una fila por cog, con una columna `Stratum`; no existe `--filter` ni resumen de
distribución; cuente la columna si desea uno.

Que el grueso de los cogs esté en `LFnd` es el estado saludable. Ascender en la
jerarquía de estratos es aceptable, pero debe ser deliberado.

## 9. Referencias cruzadas {#9-cross-references}

- [Primitiva Foundation](./foundation.md) — el perfil metateórico que
  interactúa con Stratum.
- [Primitiva Lifecycle](./lifecycle.md) — la taxonomía de 7 símbolos CVE
  acotada por la fuerza del estrato.
- [Antipatrón AP-006 RegisterMixing](../anti-patterns/classical.md#ap-006).
- [Antipatrón AP-007 StratumAdmissibility](../anti-patterns/classical.md#ap-007).
- [Antipatrón AP-011 AbsoluteBoundaryAttempt](../anti-patterns/articulation.md#ap-011) — la comprobación canónica de admisibilidad de estrato.
- [Antipatrón AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026) — alineación entre el cuerpo y el fundamento declarado.
- [Verificación → coordenadas MSFS](../../verification/msfs-coord.md)
  — la maquinaria operativa de coordenadas MSFS.
- [Verificación → torre de reflexión](../../verification/reflection-tower.md)
  — la escalera de descargo.
