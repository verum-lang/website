---
sidebar_position: 32
title: verify
description: "Niveles de verificación gradual, despacho de políticas de intentos de prueba, inspección de envoltorios de certificados, certificados de coherencia AC/OC e inventarios de solidez del núcleo."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} y core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*}, cubriendo las doce variantes de VerificationLevel, el despacho de políticas de ProofAttempt, la validación de CertificateSummary, los certificados de coherencia AC/OC, el esquema abstracto de solidez del núcleo y los términos, derivaciones, reglas de tipado y auxiliares de lemas de descarga del kernel_v0 inicial. Los módulos de axiomas de descarga del núcleo y la paridad con AOT nativo se siguen por separado."
locale: "es"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/es/docs/stdlib/verify"
---

# `core.verify` — Política de verificación, certificados e inventarios de solidez {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` es el complemento en la biblioteca estándar de Ring 4 (`language-services` en `core/rings.toml`) para la canalización de verificación propiedad del compilador de Verum. Se divide claramente en dos superficies:

1. **Superficie de política y certificados orientada al usuario** — reexportada en la raíz paraguas `core.verify.*`:
   - `core.verify.level`: la escalera gradual de verificación de 12 niveles, proyección ordinal y predicados de capacidad.
   - `core.verify.attempt`: despacho de políticas de `ProofAttempt` y `VerificationOutcome` que coincide con la tabla de elisión de comprobaciones del compilador.
   - `core.verify.certificate`: inspección de solo lectura del envoltorio `CertificateSummary` y validación de esquema.
   - `core.verify.coherence`: certificados de coherencia operativa α-cert ⟺ ε-cert (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert`).
2. **Superficie metateórica y de atestación de solidez** — importada explícitamente mediante ruta calificada para mantener despejado el espacio de nombres orientado al usuario:
   - `core.verify.kernel_soundness`: inventario de esquemas de 38 reglas del núcleo abstracto.
   - `core.verify.kernel_v0`: modelo inicial (*bootstrap*) del Cálculo de Construcciones (CoC) y lista de auditoría de 10 reglas.
   - `core.verify.kernel_self_soundness`: axiomas de descarga de la torre de reflexión predicativa.
   - `core.verify.codegen_soundness`: seis axiomas de descarga de simulación de pasadas del compilador.
   - `core.verify.separation_soundness`: axioma de descarga de alineación de la superficie de lógica de separación.

## Cómo elegir un módulo de verificación {#choosing-a-verification-module}

| Necesidad | Usar | Módulo |
| --- | --- | --- |
| Analizar, comparar y representar los 12 niveles de verificación gradual (`Runtime`..`Synthesize`) | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (reexportado en `core.verify`) |
| Evaluar la política de elisión de comprobaciones para un `ProofAttempt` frente a un nivel objetivo | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (reexportado en `core.verify`) |
| Inspeccionar y validar el esquema de los envoltorios de certificados de prueba emitidos | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (reexportado en `core.verify`) |
| Verificar testigos operativos de coherencia α-cert ⟺ ε-cert | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (reexportado en `core.verify`) |
| Auditar listas de reglas del núcleo, términos iniciales (*bootstrap*) del CoC o axiomas de descarga | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Submódulos calificados `core.verify.*` |
| Redactar directamente teoremas formales, términos de prueba o combinadores lógicos | [`core.proof`](./proof) o [`core.logic`](./logic) | Módulos hermanos de métodos formales |

## Mapeo de niveles a atributos y modos de la CLI {#level-attribute-mapping}

| Anotación `@verify(...)` | `core.verify.level.VerificationLevel` | `verum verify --mode` | Garantía |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Solo comprobaciones de aserción en tiempo de ejecución |
| `@verify(static)` | `Static` | `proof` | Descarga sintáctica / de flujo de datos rápida sin SMT pesado |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (por defecto) | Verificación SMT estándar de refinamientos y contratos |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Tiempo de espera extendido, carrera de portafolio, terminación e invariantes |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Obligaciones con validación cruzada + certificados de prueba recomprobados por el núcleo |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | Coherencia operativa AC/OC (α-cert ⟺ ε-cert simbólico/en tiempo de ejecución/bidireccional) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Síntesis de testigos (cota superior modalmente ortogonal) |

:::note{title="Superficie de política y atestación, no un solucionador en tiempo de ejecución"}
El compilador posee la resolución SMT, extracción de pruebas, reproducción en el núcleo y firma de certificados. Las funciones de `core.verify` operan sobre valores puros de política y metadatos entregados al código de biblioteca: llamar a `evaluate_attempt`, `validate_schema` o `verify_alpha_epsilon_correspondence` no invoca ningún solucionador SMT ni falsifica una traza de prueba comprobada por el núcleo.
:::

## Inicio rápido {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## Mapa de módulos {#module-map}

| Submódulo | ¿Reexportado en `core.verify`? | Rol |
|---|---|---|
| `core.verify.level` | Sí | `VerificationLevel` de 12 variantes, proyección ordinal, análisis y predicados de capacidad |
| `core.verify.attempt` | Sí | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt` y predicados de resultado |
| `core.verify.certificate` | Sí | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, búsqueda de metadatos |
| `core.verify.coherence` | Sí | Protocolo de coherencia α-cert ⟺ ε-cert, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | No (importación calificada) | Inventario de 38 reglas `KernelRule`, clasificación `LemmaStatus` y consultas de censo |
| `core.verify.kernel_v0` | No (importación calificada) | Modelo CoC inicial de 5 constructores (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) y `soundness_roster()` |
| `core.verify.kernel_self_soundness` | No (importación calificada) | Axiomas `@kernel_discharge` de la torre de reflexión predicativa |
| `core.verify.codegen_soundness` | No (importación calificada) | Seis axiomas `@kernel_discharge` de simulación de pasadas de generación de código |
| `core.verify.separation_soundness` | No (importación calificada) | Axioma `@kernel_discharge` de alineación entre lógica de separación `.vr` ↔ superficie del núcleo |

---

## Niveles de verificación {#verification-levels}

`core.verify.level` define doce estrategias de descarga ordenadas estrictamente a lo largo de una escalera ordinal numerable $\nu = \omega \cdot c + k$. No existe un nivel `Off`: `Runtime` ($\nu = 0$) es el piso y conserva las comprobaciones dinámicas. `Refinement` y `Termination` no son niveles separados — las comprobaciones de refinamiento comienzan en `Static`, y las obligaciones de terminación/invariante entran en `Thorough`.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — comprobación dinámica
    | Static           // ν = 1     — flujo de datos / CBGR / plegado de constantes
    | Fast             // ν = 2     — SMT acotado de un solo solucionador
    | Formal           // ν = ω     — portafolio completo de SMT
    | Proof            // ν = ω+1   — prueba por tácticas + recomprobación en el núcleo
    | Thorough         // ν = ω·2   — formal + obligaciones de invariantes
    | Reliable         // ν = ω·2+1 — thorough + acuerdo entre múltiples solucionadores
    | Certified        // ν = ω·2+2 — reliable + exportación de certificados
    | CoherentStatic   // ν = ω·2+3 — α-cert + ε-claim simbólico
    | CoherentRuntime  // ν = ω·2+4 — α-cert + ε-monitor en tiempo de ejecución
    | Coherent         // ν = ω·2+5 — comprobación bidireccional α/ε
    | Synthesize;      // ν ≤ ω·3+1 — búsqueda inversa en el espacio de síntesis
```

`VerificationLevel` implementa `PartialEq`, `Eq`, `Clone`, `Copy`, `Display` (renderiza la cadena de anotación canónica) y `Debug` (renderiza el nombre de la variante).

### Escalera ordinal y matriz de capacidades {#ordinal-ladder-and-capability-matrix}

| Variante | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### Funciones de consulta de nivel {#level-query-functions}

Los niveles de verificación de un proyecto se configuran en `Verum.toml` o mediante atributos `@verify(<strategy>)` en lugar de leerse desde un estado global ambiental; `core.verify.level` expone funciones puras sobre un `VerificationLevel` suministrado:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level` distingue mayúsculas y minúsculas y devuelve `Maybe.None` para cadenas no reconocidas.
- `is_stricter_than(a, b)` compara pares ordinales lexicográficamente sobre `(nu_omega_coeff, nu_finite_offset)`.
- `allows_runtime_fallback` devuelve `true` solo para `Runtime` y `Static`; `Fast` y todos los niveles más estrictos requieren una prueba exitosa.

---

## Despacho de intentos de prueba (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` refleja `verum_verification::level` para que las herramientas y las bibliotecas de usuario puedan aplicar exactamente la misma política de elisión de comprobaciones y de fallos que el compilador.

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### Tabla de decisión de políticas {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| Desde `Fast` hasta `Synthesize` (incluidas estrategias coherentes) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` devuelve `true` para `EmitRuntimeCheck` y `FallbackWithWarning(_)`, y `false` para `ElideCheck` y `HardFail(_)`.
- `is_hard_failure` devuelve `true` únicamente para `HardFail(_)`.
- `is_warning` devuelve `true` únicamente para `FallbackWithWarning(_)`.
- Tanto `ProofAttempt` como `VerificationOutcome` implementan `PartialEq`, `Eq`, `Clone` y `Debug`.

---

## Resumen del envoltorio de certificado (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` expone una vista mínima orientada a lectura del envoltorio de certificado SMT del núcleo (`verum_kernel::SmtCertificate`). La construcción de un certificado completo reproducible con bytes de traza de prueba está restringida al núcleo para que el código de usuario no pueda falsificar trazas.

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema` devuelve `true` si y solo si `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX` (se acepta la versión `0` para envoltorios heredados previos al versionado).
- `get_metadata` recorre `cert.metadata` en orden de inserción; si una clave aparece más de una vez, prevalece el primer valor coincidente.
- `metadata_count` devuelve `cert.metadata.len()`.
- `has_metadata` comprueba la pertenencia de una clave por referencia sin consumir `cert`.
- `CertificateSummary` implementa `PartialEq`, `Eq`, `Clone` y `Debug`.
- Para almacenamiento en paquetes direccionado por contenido de objetos de prueba dentro de archivos VBC, consulta [`core.proof.pcc`](/es/docs/stdlib/proof#proof-carrying-code-pcc-vr).

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## Coherencia operativa (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence` define la superficie de testigos de la biblioteca estándar para la **coherencia operativa AC/OC** — comprobando la correspondencia entre un certificado de articulación ($\alpha$-cert, vía `core.action.articulation.Articulation`) y un certificado de promulgación ($\varepsilon$-cert, vía `core.action.enactments.Enactment`) bajo estrategias `@verify(coherent)`.

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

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
```

### Funciones e instancia de referencia {#functions-and-reference-instance}

| Símbolo | Signatura / rol |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `true` solo para `CoherenceVerdict.Decidable` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — devuelve `"Decidable"`, `"SemiDecidable"` o `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — lee el veredicto de decidibilidad del certificado |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `true` sii `cert.is_round_trip_id()` y `coherence_verdict_is_decidable(cert.verdict())` |
| `IdentityCoherenceCert` | Implementación concreta `@derive(Clone)` de `CoherenceCert` para teoremas trivialmente coherentes cuyo $\alpha$-cert y $\varepsilon$-cert coinciden (`round_trip_witness` devuelve `Maybe.Some(RoundTripWitness.Identity)`, `verdict` devuelve `CoherenceVerdict.Decidable`) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` implementa `PartialEq`, `Eq`, `Display` (`"decidable"`, `"semi-decidable (<bound>)"`, `"undecidable: <reason>"`) y `Debug`.

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## Superficie metateórica y de atestación de solidez {#meta-theoretic-and-soundness-attestation-surface}

Los cinco módulos siguientes **no** se exportan en bloque desde `core.verify`. Impórtalos mediante ruta calificada cuando escribas recorredores de auditoría, inspecciones metateóricas o corpus de pruebas que citen fronteras de descarga del núcleo.

### Inventario de solidez de reglas del núcleo (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` refleja los 38 identificadores de regla compartidos con `crates/verum_kernel/` (`KERNEL_RULE_COUNT = 38`) a lo largo de siete fragmentos `RuleCategory` (`CatStructural`, `CatCubical`, `CatRefinement`, `CatQuotient`, `CatInductive`, `CatSmtAxiom`, `CatDiakrisis`).

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### Clasificación honesta por regla {#honest-per-rule-classification}

El inventario distingue deliberadamente entre clasificación de esquema abstracto, juicios de modelo faltantes, rechazos ejecutables y citas a marcos externos:

| Clasificación | Conteo | Reglas | Significado |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | Clasificadas como demostradas en el **esquema abstracto de reglas**; sigue siendo necesaria una prueba de correspondencia para vincular las decisiones del comprobador ejecutable con el modelo |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Comprobaciones ejecutables del núcleo cuyo juicio (desigualdad de profundidad modal, registro de declaraciones, positividad estricta, tipado de ramas, búsqueda autoritativa de axiomas) no puede expresarse en la exportación abstracta |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | **Rechazadas** explícitamente por el núcleo ejecutable (distinto de suposiciones admitidas) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | Conservan referencias previas no verificadas a `mathlib4` o `zfc` enrutadas a través de `core.verify.kernel_v0.lemmas.*` |
| `Admitted` | 0 | (ninguna) | Cero admisiones explícitas en el inventario |

#### API pública {#public-api}

| Módulo / reexportación | Símbolos |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(los campos de registros y variantes son privados)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(los campos de registros y variantes son privados)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Modelo CoC inicial (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` define un lenguaje de términos mínimo del Cálculo de Construcciones de Bruijn de 5 constructores y un modelo de derivación de 10 reglas. Ten en cuenta que los archivos paraguas `mod.vr` bajo `kernel_v0`, `kernel_v0/lemmas`, `kernel_self_soundness`, `codegen_soundness` y `separation_soundness` no reexportan públicamente sus submódulos; monta directamente los submódulos hoja (por ejemplo, `core.verify.kernel_v0.soundness.soundness_roster`). Los campos de `RuleSoundnessRecord` y `LemmaStatus` en `kernel_v0.soundness` son públicos para inspección de auditoría, mientras que los campos de términos, contextos y derivaciones de nivel inferior permanecen privados al módulo (usa los constructores y descriptores de acceso proporcionados):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`, `Lam`, `App`, con constructores `variable`, `universe`, `type_universe`, `product`, `abstraction`, `application`, además de `same_term`, `substitute`, `is_strictly_positive` y `occurs_in`.
- **`Context` y `Judgment`** (`core.verify.kernel_v0.{context, judgment}`): pila de tipos de Bruijn (`empty`, `depth`, `extend_context`, `lookup`, `lookup_shifted`), `ForwardAxiomWitness` y juicio de tipado `Judgment`.
- **`Derivation` y `DefinitionalEquality`**: `Derivation` de 10 casos (`Var`, `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`, `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`, con constructores `reflexivity`, `beta_step`, `eta_step`, `then_step`), `term_of`, `type_of` y constructores de reglas bajo `core.verify.kernel_v0.rules.*`.
- **Lista de auditoría (`core.verify.kernel_v0.soundness.soundness_roster()`)**: devuelve 10 entradas `RuleSoundnessRecord` con `LemmaStatus.{Proved, Admitted, DischargedByFramework}` — 4 reglas (`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`) están marcadas como `Proved`, y 6 reglas (`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`) apuntan a cinco declaraciones de lemas `@framework` en archivos hoja bajo `core.verify.kernel_v0.lemmas.*` (`subst_preserves_typing`, `cartesian_closure_for_pi`, `church_rosser_confluence`, `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Modelo inicial frente a núcleo nativo de producción"}
`core.verify.kernel_v0` es un modelo inicial en el lado de Verum y es **distinto del comprobador nativo de producción** en `crates/verum_kernel/`. Las cinco declaraciones en `core.verify.kernel_v0.lemmas/` son axiomas `@framework` que citan bibliografía externa (`mathlib4` / `zfc`), no pruebas independientes de Verum comprobadas por máquina. No trates `kernel_v0` como una prueba independiente de solidez del comprobador ejecutable.
:::

### Módulos de atestación de solidez (axiomas `@kernel_discharge`) {#soundness-attestation-modules-kerneldischarge-axioms}

Tres submódulos especializados declaran axiomas `@kernel_discharge(...)` emparejados con citas `@framework(...)` para que los corpus de pruebas y los subcomandos de auditoría puedan referenciar explícitamente fronteras metateóricas y del compilador:

| Módulo | Axiomas `@kernel_discharge` declarados | Alcance y nota de confianza |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | Registra la frontera metateórica de la torre de reflexión bajo `ZFC + 2-inacc` (reconociendo explícitamente la incompletitud de Gödel en lugar de afirmar autoconsistencia interna) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | Refleja las seis pasadas del compilador rastreadas por `verum audit --codegen-attestation`; actualmente admitidos con citas a diagramas de simulación publicados en lugar de pruebas de simulación mecanizadas en Verum |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | Atestigua la alineación estructural entre `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) y `crates/verum_kernel/` |

---

## Estado de conformidad {#conformance-status}

| Submódulo | Estado | Suite de conformidad y notas |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Reexportaciones paraguas de submódulos de política y certificados verificados |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 niveles, análisis, proyecciones ordinales, predicados de capacidad |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — despacho de políticas (`evaluate_attempt`), predicados de resultado y `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, búsqueda de metadatos, `has_metadata` y `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — protocolo de coherencia α/ε e `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — esquema abstracto de juicios, niveles del modelo de universos, categorías de reglas, inventario del corpus de teoremas y clasificación `LemmaStatus` (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — sintaxis/sustitución de `CoreTerm`, `Context` de Bruijn, `Derivation`/`DefinitionalEquality`, reglas de tipado ejecutables (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), auxiliares de lemas de descarga (`beta`, `cartesian`, `eta`, `sub`, `subst`) y la lista `soundness_roster()` de 10 reglas |
| `core.verify.kernel_self_soundness` | **undocumented** | Axiomas `@kernel_discharge` de la torre de reflexión |
| `core.verify.codegen_soundness` | **undocumented** | Axiomas `@kernel_discharge` de simulación de pasadas de generación de código |
| `core.verify.separation_soundness` | **undocumented** | Axioma `@kernel_discharge` de alineación de lógica de separación |

## Implementación en el lado del compilador {#compiler-side-implementation}

La canalización de verificación del compilador que respalda estas declaraciones reside en:

- `crates/verum_smt/` — despacho de verificación formal agnóstico del solucionador
- `crates/verum_kernel/` — comprobador de pruebas confiable y verificación de certificados
- `crates/verum_verification/` — generación de condiciones de verificación y proyección de niveles
- `crates/verum_compiler/src/phases/verification_phase.rs` — integración en la canalización del compilador

## Véase también {#see-also}

- **[Verificación → verificación gradual](/es/docs/verification/gradual-verification)** — cómo los niveles `@verify(...)` dirigen la compilación.
- **[Verificación → coherencia](/es/docs/verification/coherence)** — semántica operativa de coherencia α/ε.
- **[Verificación → núcleo confiable](/es/docs/verification/trusted-kernel)** — arquitectura del comprobador nativo de pruebas.
- **[Verificación → núcleo v0](/es/docs/verification/kernel-v0)** — especificación inicial del CoC.
- **[Verificación → atestación de generación de código](/es/docs/verification/codegen-attestation)** — atestación de simulación de pasadas del compilador.
- **[Verificación → torre de reflexión](/es/docs/verification/reflection-tower)** — frontera predicativa de reflexión.
- **[Stdlib → proof](/es/docs/stdlib/proof)** — paquetes de pruebas, reflexión de refinamientos, contratos, tácticas y puentes con el núcleo.
- **[Stdlib → logic](/es/docs/stdlib/logic)** — álgebras modales de Kripke, lineales y de lógica de separación.
