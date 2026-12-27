---
title: "Coherencia operativa (superficie de stdlib VVA-6)"
sidebar_position: 20
description: "Portadores de la biblioteca estándar, veredictos trivalentes de decidibilidad y niveles de verificación para la coherencia operativa alpha-cert / epsilon-cert."
locale: "es"
canonicalId: "verification/coherence"
canonicalSha256: "7f0b2d102a49e4b1"
slug: "/es/docs/verification/coherence"
---

# Coherencia operativa (superficie de stdlib VVA-6) {#operational-coherence-vva-6-stdlib-surface}

El capítulo **VVA-6** de la Parte B de VVA especifica una disciplina de coherencia
operativa que relaciona los α-certificados y los ε-certificados (la dualidad AC/OC
de MSFS §10 y Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Aunque la regla completa de
decisión a nivel del núcleo sigue pendiente, la biblioteca estándar proporciona el
protocolo portador tipado, la representación de testigos de ida y vuelta, el
veredicto trivalente de decidibilidad y la superficie de niveles de verificación
que consumen tanto el código de usuario como el rastreador de auditoría.

## Inicio rápido {#quick-start}

Demuestre una poscondición multicláusula (`result >= a`, `result >= b`, `result >= 0`)
bajo `@verify(formal)` para que el mismo contrato se descargue de forma coherente entre
estrategias de verificación:

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## Estrategias coherentes en la escalera de verificación {#coherent-strategies-on-the-verification-ladder}

Las tres estrategias de coherencia operativa se comparten entre el
AST del compilador (`verum_ast::attr::VerificationMode`) y en la biblioteca
estándar (`core.verify.level.VerificationLevel`):

| Estrategia | ν | Comportamiento |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + aserción simbólica ε. Tiempo polinómico; presupuesto de CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + monitor ε en tiempo de ejecución. Acotado por traza; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | Comprobación bidireccional α/ε (estricta). Exponencial simple; ≤ 30 min |

`core.verify.level.VerificationLevel` expone 12 variantes (`Runtime`, `Static`,
`Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), mientras que el
AST del compilador `verum_ast::attr::VerificationMode` define 13 variantes
(las mismas 12 más `ComplexityTyped` para `@verify(complexity_typed)`).

El predicado `requires_coherence_checker(level)` devuelve `true` si y solo si
`level` es una de las tres variantes Coherent, lo que permite que el despacho de
verificación (`verum_smt::coherence`) enrute las obligaciones de coherencia
operativa por separado del portafolio SMT estándar.

## `core/verify/coherence.vr` — superficie de stdlib {#core-verify-coherence-vr-stdlib-surface}

El módulo `core.verify.coherence` exporta el testigo de ida y vuelta, el
clasificador de veredictos, el protocolo portador bidireccional, las proyecciones
auxiliares y la instancia de referencia de identidad:

```verum
mount core.verify.coherence;

// Testigo constructivo de la identidad de ida y vuelta Diakrisis 108.T
// α → ε(α) → α(ε(α)) ≃ α y dual ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// Clasificador trivalente para la correspondencia α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` también implementa `PartialEq`, `Eq`, `Display` y `Debug`.

### Variantes de `RoundTripWitness` {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — testigo de identidad constructivo trivial
  cuando α-cert y ε-cert coinciden por construcción (por ejemplo, puestas en acto
  `epsilon(α)` autoinducidas).
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — testigo explícito
  que transporta las etiquetas emparejadas de articulación y puesta en acto que
  establecen la equivalencia de ida y vuelta.

### Variantes de `CoherenceVerdict` {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — teorema finitamente axiomatizado; tanto α
  como ε terminan en tiempo exponencial simple según Diakrisis 18.T₂. Este es el
  veredicto esperado para una fila de coherencia lista para producción.
* **`CoherenceVerdict.SemiDecidable { bound }`** — existe un procedimiento de
  semidecisión sin una cota uniforme de terminación (por ejemplo, axiomatizaciones
  de marco que abarcan un cardinal inaccesible como Lurie HTT o Schreiber DCCT).
  `bound` transporta texto de cita que describe la forma del procedimiento de
  semidecisión.
* **`CoherenceVerdict.Undecidable { reason }`** — la correspondencia
  α-cert / ε-cert es indecidible en general (por ejemplo, teoremas MSFS
  conscientes de pilas clasificadoras donde la comprobación de equivalencia gauge
  es co-RE).

`coherence_verdict_is_decidable` devuelve `true` únicamente para
`CoherenceVerdict.Decidable`. `coherence_verdict_tag` genera `"Decidable"`,
`"SemiDecidable"` o `"Undecidable"` para la salida de auditoría estructurada.

### Accesores de `CoherenceCert` {#coherencecert-accessors}

Cada accesor toma prestado el certificado; las referencias a su articulación y
puesta en acto permanecen ligadas a ese préstamo. Tanto los certificados concretos
como los valores prestados `dyn CoherenceCert` admiten clasificación. Las
implementaciones deben mantener puras `round_trip_witness`, `is_round_trip_id` y
`verdict`.

`verify_alpha_epsilon_correspondence` devuelve el veredicto declarado del
certificado, y `cert_is_production_ready` exige tanto un testigo de ida y vuelta
presente (`is_round_trip_id()`) como un veredicto `CoherenceVerdict.Decidable`.

| Accesor | Devuelve | Qué certifica |
|---|---|---|
| `theorem_identifier()` | `Text` | Identificador estable para el teorema certificado (usado por los rastreadores de auditoría para referencias cruzadas) |
| `articulation_witness()` | `&Articulation` | Proyección α-cert del lado AC (marco + cita) |
| `enactment_witness()` | `&Enactment` | Proyección ε-cert del lado DC (α inferido + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | Testigo constructivo de `α(ε(α)) ≃ α` y `ε(α(ε)) ≃ ε`; `Maybe.None` cuando no se establece ningún testigo de ida y vuelta |
| `is_round_trip_id()` | `Bool` | Consulta derivada: `true` sii `round_trip_witness()` es `Maybe.Some(_)` |
| `verdict()` | `CoherenceVerdict` | Clasificación trivalente de decidibilidad |

## Instancia concreta de referencia {#concrete-reference-instance}

`IdentityCoherenceCert` es la instancia lista para usar en el caso de identidad
trivialmente coherente — teoremas cuyo α-cert y ε-cert coinciden (por ejemplo,
teoremas cuyo ε es el `epsilon(α)` autoinducido según VVA §11.3, donde
`α(epsilon(α)) = α` es el viaje de ida y vuelta autoinducido de Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` devuelve `Maybe.Some(RoundTripWitness.Identity)` en
`round_trip_witness()`, `true` en `is_round_trip_id()` y
`CoherenceVerdict.Decidable` en `verdict()`.

## Rastreador de auditoría y frontera de la regla del núcleo {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent` (y `--format json`) escanea las declaraciones del
proyecto en busca de anotaciones `@verify(coherent)`, `@verify(coherent_static)`
y `@verify(coherent_runtime)`. Mientras la regla de correspondencia bidireccional
a nivel del núcleo permanezca pendiente, el rastreador de auditoría lista cada
declaración coincidente con `"status": "Pending"`:

```bash
verum audit --coherent
verum audit --coherent --format json
```

El código de usuario puede construir instancias concretas de `CoherenceCert`
mediante `core.verify.coherence` hoy mismo, y
`verify_alpha_epsilon_correspondence` proporciona la signatura estable en el
sitio de llamada en la que se acoplará la comprobación de correspondencia
recomprobada por el núcleo.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` expone las 12 estrategias de verificación en
orden monótono de ordinales ν:

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

Todos los auxiliares de proyección en `core/verify/level.vr` (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `nu_render`,
`requires_smt`, `allows_runtime_fallback`, `emits_certificate`,
`requires_coherence_checker` e `is_stricter_than`) manejan las 12 variantes:

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

En `emits_certificate`:

* `VerificationLevel.Coherent` devuelve `true` (emite un testigo bidireccional
  `CoherenceCert`).
* `VerificationLevel.CoherentStatic` y `VerificationLevel.CoherentRuntime`
  devuelven `false` (únicamente veredicto SMT simbólico o monitorización
  acotada por traza en tiempo de ejecución).

## Superficies relacionadas {#related-surfaces}

* **[Verificación gradual](./gradual-verification.md)** — escalera completa de
  estrategias de verificación, incluidas las variantes Coherent.
* **[Protocolo de auditoría](../architecture-types/audit-protocol.md)** —
  catálogo de puertas de `verum audit`, incluido `verum audit --coherent`.
* **[Capa dual AC/OC](./actic-dual.md)** — portadores `core.action.*`
  Articulation / Enactment que sustentan el testigo bidireccional.
* **[Coordenada MSFS](./msfs-coord.md)** — proyección `(Framework, ν, τ)` para
  teoremas que llevan niveles de verificación Coherent.
