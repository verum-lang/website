---
sidebar_position: 32
title: verify
description: API de verificación de primera clase para código de usuario — integra la verificación interna del compilador en programas Verum mediante tipos ergonómicos + macros + consultas.
status: regression-only
locale: "es"
canonicalId: "stdlib/verify"
canonicalSha256: "ba29310b6e06fe1d"
slug: "/es/docs/stdlib/verify"
---

# `core.verify` — API de integración de verificación {#core-verify-verification-embedding-api}

`core.verify` es el punto de entrada orientado al usuario para integrar
la verificación en programas Verum. Es el complemento en la biblioteca estándar
de la canalización interna de verificación del compilador (despacho SMT, extracción de pruebas,
reproducción en el núcleo, exportación de certificados).

## Filosofía de diseño {#design-philosophy}

El compilador es dueño de la canalización de verificación; este módulo expone una
API acotada y ergonómica encima para que el código de usuario pueda:

1. **Invocar la verificación a nivel de valor** — `assert_verified!(x > 0)`
   comprueba en tiempo de compilación bajo la semántica de `@verify(proof)`.
2. **Transportar testigos del estado de verificación en los tipos** — las anotaciones
   `Verified<T>` / `Proven<P>` codifican «se ha demostrado que este valor
   satisface P».
3. **Consultar el nivel o la estrategia de verificación actuales** — el código
   de biblioteca que deba comportarse distinto a nivel de prueba frente a tiempo de ejecución
   puede ramificarse según ello.
4. **Adjuntar directivas de verificación en posición de valor** — atributos
   `@verify(strategy)` / `@trigger(pattern)` componibles desde el código de usuario.

## Organización {#layout}

| Archivo | Contenido |
|---|---|
| `mod.vr` | reexportaciones + superficie orientada al usuario |
| `level.vr` | enumeración `VerificationLevel` + predicados conscientes del nivel |
| `attempt.vr` | `ProofAttempt` / `VerificationOutcome` + despacho de políticas y predicados de resultado |
| `certificate.vr` | certificados de prueba (`Certificate`, `SerializedCertificate`) |
| `coherence.vr` | comprobaciones de coherencia de implementaciones (solapamiento, regla de huérfanos) |
| `kernel_v0/` | declaraciones de reglas de arranque y constructores de derivaciones verificadas |
| `kernel_soundness/` | registro de metateoremas — pruebas de solidez de las propias reglas del núcleo |
| `codegen_soundness/` | registro de metateoremas — pruebas de solidez de los pases de generación de código |
| `separation_soundness/` | registro de metateoremas — solidez de la lógica de separación |
| `kernel_self_soundness/` | registro de metateoremas — autosolidez del núcleo |
| `proof_term_examples/` | corpus de términos de prueba canónicos |

## Niveles de verificación {#verification-levels}

```verum
// Doce niveles en una sola escala ordinal, no cuatro. No existe `Off`:
// `Runtime` (ν = 0) es el piso, y aun así comprueba — dinámicamente.
public type VerificationLevel is
    | Runtime          // ν = 0     — comprobación dinámica
    | Static           // ν = 1     — flujo de datos / CBGR / plegado de constantes
    | Fast             // ν = 2     — SMT acotado de un solo solucionador
    | Formal           // ν = ω     — portafolio SMT completo
    | Proof            // ν = ω+1   — prueba por tácticas + recomprobación del núcleo
    | Thorough         // ν = ω·2   — formal + obligaciones de invariante
    | Reliable         // ν = ω·2+1 — thorough + acuerdo entre solucionadores
    | Certified        // ν = ω·2+2 — reliable + exportación de certificados
    | CoherentStatic   // ν = ω·2+3 — certificado α + afirmación ε simbólica
    | CoherentRuntime  // ν = ω·2+4 — certificado α + monitor ε en tiempo de ejecución
    | Coherent         // ν = ω·2+5 — comprobación bidireccional α/ε
    | Synthesize;      // ν ≤ ω·3+1 — búsqueda inversa sobre 𝔐
```

`Refinement` y `Termination` no son niveles: la comprobación de refinamientos
ocurre a partir de `Static` hacia arriba, y las obligaciones de terminación llegan con
`Thorough`.

El nivel se fija en la capa del manifiesto (`[verification].level = "proof"`).
No existe `current_level()` para leerlo de vuelta desde el código de usuario; lo que
ofrece en su lugar `core.verify.level` es un conjunto de predicados sobre un valor
de nivel que se ENTREGA a una biblioteca:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(a: VerificationLevel, b: VerificationLevel) -> Bool;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;   // el ordinal,
public fn nu_finite_offset(level: VerificationLevel) -> Int; // como ω·c + k
public fn nu_render(level: VerificationLevel) -> Text;
```

`allows_runtime_fallback(level)` devuelve `true` para `Runtime` y
`Static`. `Fast`, `Formal`, `Proof` y todas las demás estrategias de prueba o coherentes
exigen una prueba exitosa. `is_stricter_than` compara
rangos ordinales; usa `evaluate_attempt` para decidir qué permite un resultado
de prueba concreto.

## Testigos a nivel de tipo {#type-level-witnesses}

### `Verified<T, P>` {#verified}

```verum
public type Verified<T, P: Predicate<T>> is { value: T };

public fn verified_value<T, P: Predicate<T>>(v: &Verified<T, P>) -> &T;
public fn try_verify<T, P: Predicate<T>>(v: T) -> Maybe<Verified<T, P>>;
```

`Verified<Int, IsPositive>` codifica «un `Int` demostrado `> 0`». El
testigo se construye mediante `try_verify`, que despacha al
backend SMT bajo `@verify(proof)`. Los programas que consumen
argumentos `Verified<...>` pueden OMITIR comprobaciones redundantes en tiempo de ejecución porque
el tipo da fe de la propiedad.

### `Proven<P: Proposition>` {#proven}

```verum
public type Proven<P: Proposition> is { };

public fn proof_term<P: Proposition>(p: &Proven<P>) -> ProofTerm;
public fn replay<P: Proposition>(p: &Proven<P>) -> Result<(), KernelError>;
```

`Proven<P>` es un testigo fantasma de que `P` tiene una prueba. El término
de prueba subyacente se almacena en la caché de certificados; `proof_term` lo recupera
para su composición posterior; `replay` lo vuelve a comprobar frente al
núcleo confiable sin volver a invocar al solucionador SMT.

## API de intentos de verificación {#verification-attempt-api}

```verum
// Lo que encontró el PROBADOR:
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

// Lo que debe hacer el COMPILADOR al respecto. No es genérico ni un informe
// de la prueba — es la decisión.
public type VerificationOutcome is
    | ElideCheck                    // demostrado; eliminar la comprobación en tiempo de ejecución
    | EmitRuntimeCheck              // no demostrado; mantener la comprobación
    | FallbackWithWarning(Text)     // no demostrado; mantenerla e informar
    | HardFail(Text);               // no demostrado, y el nivel lo prohíbe

public fn evaluate_attempt(level: VerificationLevel, attempt: ProofAttempt)
    -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

Estos tipos y funciones están disponibles mediante `core.verify` y
`core.verify.attempt`. `ProofAttempt` registra el resultado del probador;
`evaluate_attempt` asigna ese resultado y el nivel proporcionado a un desenlace.

| Nivel | `Proven` | `Failed(reason)` | `Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning(…)` |
| Todas las demás estrategias, incluidos `Fast` y modos coherentes | `ElideCheck` | `HardFail(reason)` | `HardFail(…)` |

Una prueba fallida conserva la razón proporcionada. Una prueba no intentada recibe
un diagnóstico que explica que no se realizó ningún intento del solucionador. Esta función
de política no invoca un solucionador ni verifica una prueba; quien llama proporciona el
resultado del intento.

## Coherencia {#coherence}

```verum
public fn check_overlap(impl_a: ImplId, impl_b: ImplId)
    -> Result<(), CoherenceError>;
public fn check_orphan(impl_id: ImplId) -> Result<(), CoherenceError>;
```

Estas funciones reflejan la aplicación de coherencia del compilador y se exponen
para herramientas (reglas de lint, integración con IDE) que necesitan consultar
los mismos registros.

## Caché de certificados {#certificate-cache}

```verum
public type Certificate is {
    proposition: Proposition,
    proof_term:  ProofTerm,
    strategy:    VerifyStrategy,
    metadata:    CertificateMetadata,
};

public fn save_certificate(c: &Certificate, path: &Text)
    -> Result<(), CertificateError>;
public fn load_certificate(path: &Text)
    -> Result<Certificate, CertificateError>;
```

Los certificados se direccionan por contenido mediante el hash de su término de prueba y
se serializan para archivado / reproducción entre máquinas. `load_certificate +
Proven::replay` es la forma canónica de volver a verificar una prueba en
tiempo de despliegue sin volver a ejecutar el solucionador SMT.

## Estado {#status}

| Archivo | Estado | Notas |
|---|---|---|
| `mod.vr` | **undocumented** | reexportaciones — aún sin suite de conformidad |
| `level.vr` | **regression-only** | predicados conscientes del nivel — [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) |
| `attempt.vr` | **undocumented** | `attempt_verify` estable; auxiliares de reintento por definir — aún sin suite de conformidad |
| `certificate.vr` | **undocumented** | guardado/carga completos + direccionamiento por contenido — aún sin suite de conformidad |
| `coherence.vr` | **unverified** | comprobación de solapamiento + huérfanos — [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) |
| `kernel_v0/` | **unverified** | modelo de reglas de arranque con derivaciones opacas — [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) |
| `kernel_soundness/` | **unverified** | registro de metateoremas (todas las pruebas de solidez registradas) — [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) |
| `codegen_soundness/` | **undocumented** | registro de metateoremas — aún sin suite de conformidad |
| `separation_soundness/` | **undocumented** | registro de metateoremas — aún sin suite de conformidad |
| `kernel_self_soundness/` | **undocumented** | pruebas de autosolidez — aún sin suite de conformidad |
| `proof_term_examples/` | **undocumented** | corpus canónico — aún sin suite de conformidad |

## Referencia del lado del compilador {#compiler-side-reference}

`core.verify` expone tipos ergonómicos + macros sobre la canalización de
verificación del compilador. La canalización en sí está implementada en:

  * `crates/verum_smt/` — despacho de verificación formal independiente del solucionador
  * `crates/verum_kernel/` — núcleo confiable mínimo para reproducción de pruebas
  * `crates/verum_verification/` — generación de VC, orquestación del núcleo
  * `crates/verum_compiler/src/phases/verification_phase.rs` — integración en la canalización

Consulta `docs/verification/` para ver la especificación; `core.verify` es la
proyección visible en biblioteca y tiempo de ejecución de esa canalización.