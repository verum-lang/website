---
sidebar_position: 6
title: "Foundation — perfil metateórico"
description: "La primitiva Foundation: ZFC-2-inacc, HoTT, Cubical, CIC, MLTT, EFF, custom — cada cog declara el perfil fundacional sobre el que descansa su corpus de pruebas."
slug: "/es/docs/architecture-types/primitives/foundation"
locale: "es"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "5322644ce211488a"
---

# Foundation — perfil metateórico {#foundation-meta-theoretic-profile}

Un **fundamento** (`Foundation`) en ATS-V es el perfil metateórico
sobre el que descansa el corpus de pruebas de un cog. La maquinaria
de verificación de Verum admite múltiples fundamentos, y no todo par
es automáticamente compatible: componer dos cogs cuyos fundamentos
se contradicen sin un puente-funtor explícito dispara
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005).

La primitiva `Foundation` responde a *«¿bajo qué universo
matemático vive el corpus de pruebas de este cog?»* y es enumerable
mediante `verum audit --framework-axioms`.

## 1. La variante Foundation {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (nombre, cita)
```

Seis perfiles canónicos más una vía de escape personalizada.

| Foundation | Lectura | Uso típico |
|------------|---------|------------|
| **ZfcTwoInacc** | Teoría de conjuntos de Zermelo-Fraenkel + 2 cardinales fuertemente inaccesibles | El valor predeterminado. Las reglas del núcleo de Verum son sólidas bajo este perfil. |
| **Hott** | Teoría de Tipos Homotópica (Fundamentos Univalentes) | Tipos inductivos superiores, equivalencias como igualdad. |
| **Cubical** | Teoría de Tipos Cúbica | Interpretación computacional de los tipos de camino de HoTT. |
| **Cic** | Cálculo de Construcciones Inductivas | El fundamento de Coq. |
| **Mltt** | Teoría de Tipos de Martin-Löf | El núcleo intuicionista de la teoría de tipos dependientes. |
| **Eff** | Teoría de tipos con efectos (*effectful*) | Fundamento orientado a teoría de tipos con efectos. |
| **CustomFoundation(name, citation)** | Específico del proyecto | Cuando los seis canónicos no capturan el requisito. |

## 2. El valor predeterminado — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Cuando `@arch_module(...)` no especifica un fundamento, el
compilador toma por defecto `Foundation.ZfcTwoInacc`. Este es el
fundamento bajo el cual:

- Las reglas del núcleo de Verum están demostradas sólidas.
- La jerarquía de universos del núcleo de base confiable es
  interpretable.
- El nivel REF^2 de la torre de reflexión se descarga.

Un proyecto que no declara ningún fundamento vive por lo tanto en
ZFC + 2-inacc. La mayor parte del código de producción permanece
aquí.

## 3. Tabla de compatibilidad de fundamentos {#3-foundation-compatibility-table}

Verum reconoce un conjunto reducido de pares de fundamentos como
compatibles sin un puente explícito:

| Desde | Hacia | Cita |
|-------|-------|------|
| `Cic` | `ZfcTwoInacc` | Interpretación estándar en teoría de conjuntos |
| `Mltt` | `ZfcTwoInacc` | Aczel 1978 |
| `Hott` | `Cubical` | Cohen, Coquand, Huber, Mörtberg 2018 |
| `Cubical` | `Hott` | (igual — bidireccional) |

Todos los demás pares requieren un atributo explícito
`@bridge_foundation(...)` que cite el teorema de interpretación
pertinente.

## 4. El atributo `@bridge_foundation(...)` {#4-the-bridgefoundation-attribute}

Cuando dos cogs en fundamentos incompatibles necesitan componerse,
el cog puente declara el puente explícitamente:

```verum
@bridge_foundation(
    from:     Foundation.Hott,
    to:       Foundation.ZfcTwoInacc,
    citation: "Voevodsky 2014 — simplicial set model of UF",
)
public fn lift_research_to_production(...) -> ...
```

El puente:

- Levanta la prohibición arquitectónica (`AP-005 FoundationDrift`
  deja de dispararse para composiciones a través de este puente).
- Añade la cita al inventario de axiomas de marco del proyecto
  (`verum audit --framework-axioms` lo informa).
- Se vuelve portante — la solidez del proyecto descansa ahora en
  el teorema de interpretación citado.

## 5. Por qué importan los fundamentos — consecuencias de solidez {#5-why-foundations-matter-soundness-consequences}

Una pregunta ingenua: *«¿por qué no admitir simplemente todos los
fundamentos universalmente?»* Dos razones:

### 5.1 Distintos fundamentos tienen distintos teoremas {#5-1-different-foundations-have-different-theorems}

El axioma de univalencia de Voevodsky es un teorema de HoTT pero
*no* es admisible en MLTT simple. Un cog cuya prueba depende de la
univalencia no puede componerse con solidez con un cog que rechaza
la univalencia — a menos que exista un puente que haga demostrable
el resultado citado en el fundamento receptor.

La primitiva `Foundation` impide la composición silenciosa que de
otro modo permitiría que un teorema exclusivo de HoTT fluyera hacia
un corpus de pruebas fundamentado en MLTT.

### 5.2 Distintos fundamentos tienen distintas jerarquías de *universos* {#5-2-different-foundations-have-different-universe-hierarchies}

ZFC + 2-inacc proporciona una secuencia de universos
`U_0 ⊆ U_1 ⊆ U_2` modelada por los cardinales inaccesibles. CIC
tiene su propia jerarquía de universos que *no* es directamente
interpretable en ZFC simple. Mezclar tipos de universo entre
fundamentos sin un puente produce comprobaciones de nivel de
universo silenciosamente erróneas.

La comprobación en tiempo de compilación de la primitiva
`Foundation` protege contra esta deriva.

## 6. La integración con `verum audit --framework-axioms` {#6-the-verum-audit-framework-axioms-integration}

La declaración `Foundation` de cada cog es enumerada por la
auditoría de axiomas de marco. La salida se agrupa por fundamento:

```text
$ verum audit --framework-axioms

Framework axiom inventory · 2026-05-02

foundation: ZfcTwoInacc                     (default — implicit)
  cogs: 256
  axioms cited: 17
    - K-Universe-Ascent           (verum_internal_meta)
    - K-Norm                      (verum_internal_meta)
    - separation_logic_alignment  (verum_internal)
    ...

foundation: Hott                            (declared in 8 cogs)
  cogs: 8
  axioms cited: 3
    - voevodsky_univalence_axiom  (HoTT-Book 2.10.3)
    - hott_function_extensionality (HoTT-Book 2.9.3)
    ...

bridge_foundation: Hott → ZfcTwoInacc       (declared in 1 cog)
  citation: "Voevodsky 2014 — simplicial set model of UF"
  cogs using bridge: 8
```

El inventario hace que la frontera de confianza *completa* del
proyecto sea legible por máquina: cada fundamento declarado, cada
puente citado y cada axioma específico de fundamento enumerado.

## 7. Fundamentos personalizados {#7-custom-foundations}

Los proyectos con requisitos fundacionales fuera de los seis
canónicos utilizan `CustomFoundation(name, citation)`:

```verum
@arch_module(
    foundation: Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — λΠ-calculus modulo",
    ),
)
module my_app.lambda_pi_dispatch;
```

Los fundamentos personalizados:

- Llevan una *cita* obligatoriamente — sin una fuente publicada, el
  fundamento no es admisible.
- Son *opacos* para la tabla de compatibilidad — toda composición con
  un fundamento no personalizado requiere un puente explícito.
- Se enumeran por separado en `--framework-axioms`.

## 8. Interacción entre Foundation y Lifecycle de CVE {#8-foundation-and-cve-lifecycle-interaction}

Una interacción sutil: el `Lifecycle` de CVE más fuerte que un cog
puede declarar está acotado por su `Foundation`. En concreto:

- Un cog `[T]` `Theorem` bajo un fundamento canónico es plenamente
  portante.
- Un cog `[T]` `Theorem` bajo un `CustomFoundation` requiere que la
  cita admita el teorema; de lo contrario, el estado más fuerte
  admisible es `[P]` `Postulate`.

Esta cota se exige mediante la comprobación L4 de
`verum audit --bundle`: un cog cuyo `Lifecycle` exceda la fuerza que
su `Foundation` admite se marca como
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023).

## 9. Ejemplo práctico — proyecto multifundamento {#9-worked-example-multi-foundation-project}

Un proyecto intensivo en investigación mezcla producción
fundamentada en ZFC con investigación fundamentada en HoTT:

```verum
// Cog de producción — fundamentado en ZFC
@arch_module(
    lifecycle:  Lifecycle.Theorem("v3.2"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Cog de investigación — fundamentado en HoTT
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Cog puente — interpretación explícita
@arch_module(lifecycle: Lifecycle.Postulate(
    "Voevodsky 2014 · simplicial set model"
))
@bridge_foundation(from: Foundation.Hott, to: Foundation.ZfcTwoInacc,
                   citation: "Voevodsky 2014")
module my_app.bridges.hott_to_zfc;
```

La crónica de auditoría enumera entonces:

- 256 cogs bajo `ZfcTwoInacc`.
- 8 cogs bajo `Hott`.
- 1 puente explícito entre ambos.
- El teorema de interpretación citado (Voevodsky 2014) como axioma
  de marco.

La composición está bien tipada en la capa arquitectónica; el puente
es la suposición portante.

## 10. Referencias cruzadas {#10-cross-references}

- [Primitiva Lifecycle](./lifecycle.md) — la taxonomía CVE de 7
  símbolos que interactúa con Foundation.
- [Shape](./shape.md) — el portador agregado.
- [Antipatrón AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Antipatrón AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Verificación → axiomas de marco](../../verification/framework-axioms.md)
  — la maquinaria completa de inventario.
- [Verificación → torre de reflexión](../../verification/reflection-tower.md)
  — la jerarquía metateórica en la que participa Foundation.
