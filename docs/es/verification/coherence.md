---
title: "Coherencia operativa (vista previa de stdlib VVA-6)"
sidebar_position: 20
description: "Documentación de Verum: Coherencia operativa (vista previa de stdlib VVA-6)."
locale: "es"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/es/docs/verification/coherence"
---

# Coherencia operativa (vista previa de stdlib VVA-6, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

El capítulo **VVA-6** de la Parte B de VVA requiere una regla del núcleo que decida
la correspondencia α-cert ⟺ ε-cert (la dualidad AC/OC de MSFS §10 +
Diakrisis 18.T₁ / 18.T₂ / 18.T₃). La regla completa del núcleo está bloqueada por
prepublicación en la capa del núcleo; **M4.E** entrega la superficie del lado de
stdlib en la que se acoplará la regla del núcleo cuando aterrice.

## Escalera de verificación de tres estrategias {#three-strategy-verify-ladder}

Las estrategias `@verify(...)` correspondientes ya están integradas en el
lado de Rust (`verum_ast::attr::VerificationMode`) y ahora se reflejan en
la stdlib de Verum (`core/verify/level.vr::VerificationLevel`):

| Estrategia | ν | Comportamiento |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + aserción simbólica ε. Tiempo polinómico; presupuesto de CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + monitor ε en tiempo de ejecución. Acotado por traza; ≤ 5 min |
| `@verify(coherent)` | ω·2+5 | Comprobación bidireccional α/ε (estricta). Exponencial simple; ≤ 30 min |

Antes de M4.E, `VerificationLevel` en la stdlib solo tenía las 9 estrategias base;
la terna Coherent vivía únicamente en el lado de Rust, generando una
divergencia entre stdlib y Rust. Después de M4.E, ambos lados coinciden en 12 variantes
(Runtime / Static / Fast / Formal / Proof / Thorough / Reliable /
Certified / **CoherentStatic / CoherentRuntime / Coherent** /
Synthesize).

El nuevo predicado `requires_coherence_checker(level)` devuelve `true`
si y solo si el nivel es una de las tres variantes Coherent — usado por la bifurcación
de despacho SMT `verum_smt::coherence` para enrutar hacia el comprobador de
coherencia operativa en lugar del portafolio estándar.

## `core/verify/coherence.vr` — superficie de stdlib {#core-verify-coherence-vr-stdlib-surface}

El módulo incluye:

```verum
mount core.verify.coherence;

// Clasificador trivalente para la correspondencia α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### Variantes de `CoherenceVerdict` {#coherenceverdict-variants}

* **`Decidable`** — teorema finitamente axiomatizado; tanto α como ε terminan
  en tiempo exponencial simple según Diakrisis 18.T₂. Este es el
  veredicto que espera `audit-reports/round-trip.json` del corpus para una
  fila «lista para producción».
* **`SemiDecidable { bound }`** — existe un procedimiento de semidecisión, pero
  sin cota uniforme de terminación. Caso habitual: la axiomatización del marco
  abarca un cardinal inaccesible (Lurie HTT, Schreiber DCCT).
  `bound` es un texto de cita que describe la forma del procedimiento de
  semidecisión.
* **`Undecidable { reason }`** — la correspondencia α-cert / ε-cert es
  indecidible en general. Caso habitual: teoremas MSFS conscientes de pilas
  clasificadoras donde el comprobador de equivalencia gauge es co-RE.

### Accesores de `CoherenceCert` {#coherencecert-accessors}

Cada accesor toma prestado el certificado. Las referencias a su articulación y
puesta en acto permanecen ligadas a ese préstamo. Tanto un certificado concreto como un
`dyn CoherenceCert` prestado admiten clasificación. Las implementaciones
deben mantener puras `is_round_trip_id` y `verdict`. La primera función de verificación
devuelve el veredicto declarado por el certificado. La comprobación de preparación
requiere tanto una identidad de ida y vuelta como un veredicto decidible.

| Accesor | Devuelve | Qué certifica |
|---|---|---|
| `theorem_identifier()` | `Text` | Identificador estable para el teorema certificado (usado por los rastreadores de auditoría para referencias cruzadas) |
| `articulation_witness()` | `&Articulation` | Proyección α-cert del lado AC (marco + cita) |
| `enactment_witness()` | `&Enactment` | Proyección ε-cert del lado DC (α inferido + ε) |
| `is_round_trip_id()` | `Bool` | `true` sii `α(ε(α)) ≃ α` Y `ε(α(ε)) ≃ ε` (Diakrisis 16.T₁₀ + 108.T) |
| `verdict()` | `CoherenceVerdict` | Clasificación trivalente de decidibilidad |

## Instancia concreta de referencia {#concrete-reference-instance}

`IdentityCoherenceCert` es la instancia lista para usar en el caso de identidad
trivialmente coherente — teoremas cuyo α-cert y ε-cert son
idénticos (p. ej., teoremas cuyo ε es el `epsilon(α)` autoinducido
según VVA §11.3, donde `α(epsilon(α)) = α` es el viaje de ida y vuelta
autoinducido de Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

La instancia siempre informa `is_round_trip_id() == true` y
`verdict() == Decidable` — las puestas en acto autoinducidas son finitamente
axiomatizadas según Diakrisis 18.T₂.

## Nota arquitectónica — acoplamiento de la regla del núcleo {#architectural-note-kernel-rule-docking}

Antes de M4.E, los marcadores `@verify(coherent)` correspondientes en el corpus
MSFS / Diakrisis se despachaban mediante `verum audit --coherent`, que
informaba `Status::Pending` para cada fila — la superficie de auditoría se publicó
antes que el portador de stdlib. Después de M4.E:

1. El protocolo portador ya está disponible.
2. El código de usuario puede construir instancias concretas.
3. El rastreador de auditoría puede clasificar la decidibilidad adecuadamente cuando
   aterrice la regla del núcleo.

Cuando aterrice la regla completa del núcleo de VVA-6 (dependencia de prepublicación), la
función pura `verify_alpha_epsilon_correspondence` se convertirá en un juicio
recomprobado por el núcleo. Antes de la regla, es la superficie con forma de stdlib contra
la que despacha el rastreador de auditoría; después de la regla, sigue siendo la misma
función, pero con recomprobación del núcleo en cada sitio de llamada.

## `core/verify/level.vr` — `VerificationLevel` extendido {#core-verify-level-vr-extended-verificationlevel}

El tipo enumerado `VerificationLevel` de la stdlib de Verum se amplió de 9 a 12
variantes en M4.E:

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
    | CoherentStatic   // ν = ω·2+3  (NUEVO M4.E)
    | CoherentRuntime  // ν = ω·2+4  (NUEVO M4.E)
    | Coherent         // ν = ω·2+5  (NUEVO M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

Todos los bloques `match` en `level.vr` fueron re-exhaustivados (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`,
`emits_certificate`). El nuevo predicado `requires_coherence_checker`
devuelve `true` para las tres variantes Coherent:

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

También se actualizó `emits_certificate` — `Coherent` ahora devuelve `true`
(emite un `CoherenceCert`); `CoherentStatic` / `CoherentRuntime`
devuelven `false` (únicamente veredicto SMT / acotado por traza).

## Superficies relacionadas {#related-surfaces}

* **[Verificación gradual](./gradual-verification.md)** — referencia completa
  de la escalera de 9 estrategias (ahora ampliada a 12 con las variantes
  Coherent).
* **[`verum audit --coherent`](./actic-dual)** — rastreador de auditoría
  de coherencia operativa (consumidor de `CoherenceCert`).
* **[Capa dual AC/OC](./actic-dual)** — portadores `core.action.*` Articulation
  / Enactment que sustentan el testigo bidireccional.
* **[Coordenada MSFS](./msfs-coord)** — proyección `(Framework, ν, τ)`
  para teoremas que llevan niveles de verificación Coherent.
