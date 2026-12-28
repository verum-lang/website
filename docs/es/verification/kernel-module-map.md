---
sidebar_position: 5
title: "Mapa de módulos del núcleo — inventario de la infraestructura confiable"
description: "Cada módulo en el crate verum_kernel, qué hace, qué confianza conlleva y cómo lo consumen las compuertas de auditoría."
slug: "/es/docs/verification/kernel-module-map"
locale: "es"
canonicalId: "verification/kernel-module-map"
canonicalSha256: "e347bf6cf6b98c1a"
---

# Mapa de módulos del núcleo {#kernel-module-map}

El crate `verum_kernel` contiene verificadores de pruebas, maquinaria de inferencia,
registros de metadatos y auditorías de diagnóstico. Pertenecer a este crate no
otorga autoridad de prueba a todos los módulos. Este mapa distingue sus roles; una
revisión de confianza debe seguir la ruta de admisión particular utilizada por un certificado.

Para una descripción general de la arquitectura por capas, consulte
[Núcleo confiable](./trusted-kernel.md). Para las compuertas de auditoría que
consumen estos módulos, consulte
[Protocolo de auditoría](../architecture-types/audit-protocol.md).

---

## Inicio rápido {#quick-start}

Clasifica la frontera de confianza por capas de Verum entre el núcleo irreducible y la capa de auditoría diferencial:

```verum
/// Model Verum's layered trust boundary: minimal core kernel vs differential audit layer.
type TrustLayer is CoreKernel | DifferentialAudit;

fn layer_name(layer: &TrustLayer) -> Text {
    match layer {
        TrustLayer.CoreKernel => "Layer A (irreducible core)",
        TrustLayer.DifferentialAudit => "Layer B (differential audit)",
    }
}

fn main() {
    let a = TrustLayer.CoreKernel;
    assert_eq(layer_name(&a), "Layer A (irreducible core)");
    print(f"kernel-module-map: {layer_name(&a)}");
}
```

## Inspección de un contexto de tipado en Verum {#inspecting-a-typing-context-in-verum}

En la biblioteca estándar, `core.verify.kernel_soundness.judgment.Context` posee una secuencia ordenada de enlaces de nombre y tipo. Cree un contexto vacío con `Context.new()` y extiéndalo con `bind`. Cuando dos enlaces comparten un nombre, `context_lookup` toma prestado el tipo más reciente. Un nombre ausente produce `Maybe.None`. `context_length` cuenta todos los enlaces, incluidos los sombreados. Use `core_term_head` para inspeccionar la forma externa de un término prestado mientras el contexto conserva su carga útil.

## 1. Capa de confianza A — el núcleo irreducible {#1-trust-layer-a-the-irreducible-core}

Lo mínimo en lo que se debe confiar para la solidez:

| Módulo | Rol |
|--------|-----|
| `proof_checker` | Verificador de Π/Σ/Id, inductivos indexados de primer orden y `Let` transparente basado en sustitución (17 reglas): `infer` / `check` bidireccional, manejo de universos, `whnf` acotado por combustible y sustitución que evita la captura. |
| `proof_checker_nbe` | Verificador por normalización mediante evaluación que usa clausuras y cotización indexada por niveles. Consulte [pruebas diferenciales](./two-kernel-architecture.md) para ver las comprobaciones de acuerdo sobre juicios suministrados. |
| `proof_checker_meta` | Operaciones de elevación de universos, incluidas `shift_universes` y `shift_universes_in_context`. Una transformación de términos no establece un teorema de autoconsistencia. |
| `support` | Familia compartida de normalizadores de `CoreTerm` (`normalize` / `normalize_full` / `normalize_with_axioms` / `normalize_with_inductives` sobre un controlador acotado por `NORMALIZE_STEP_LIMIT`), `substitute` con evitación de captura, `definitional_eq` / `definitional_eq_with_axioms` y los validadores de envolvente de fallo seguro `replay_smt_cert` / `replay_smt_cert_with_obligation` (que validan el esquema/hash de la envolvente y devuelven `Err(KernelError::UnsupportedSmtCertificate)`). Las operaciones de cofibración e intervalo residen por separado en `cofibration.rs` e `interval.rs`. |
| `term` | El tipo de datos `CoreTerm`: representación de términos de prueba. 32 constructores que cubren `Var` / `Constructor` / `Universe` / Π / Σ + cúbico (`PathTy` / `Refl` / `PathOver` / `HComp` / `Transport` / `Glue`) + refinamiento + cociente (`Quotient` / `QuotIntro` / `QuotElim`) + inductivo (`Inductive` / `Elim`) + envolvente SMT (`SmtProof`) + axioma de marco + Diakrisis (`EpsilonOf` / `AlphaOf` / `ModalBox` / `ModalDiamond` / `ModalBigAnd` / `Shape` / `Flat` / `Sharp`). |
| `ctx` | Contexto de tipado (`Context`) + atribución de axiomas de marco (`FrameworkId`). Superficie: `extend` / `lookup` / `depth`; cada axioma registrado lleva un `FrameworkId` para que `verum audit --framework-axioms` pueda enumerar el conjunto completo de confianza externa. |
| `errors` | `CheckError` / `KernelError` — la superficie de errores del núcleo. |
| `verdict` | `VerificationVerdict` canónico, incluido `StructuralOnly`. La agregación preserva las obligaciones estructurales; no pueden convertirse en pruebas descargadas mediante la combinación con juicios aceptados no relacionados. |
| `canonical_battery` | La batería canónica de 24 certificados — fuente única de verdad compartida por `verum audit --differential-kernel` (N-núcleos en proceso) y `--differential-lean-checker` (Rust ↔ Lean). Cada `CanonicalCert` lleva su propio `expected_outcome` (sin tabla de búsqueda paralela). |
| `equivalence` | Alfa-equivalencia de sintaxis `CoreTerm` con nombre, comparando nombres ligados por posición del ligador incluido el sombreado léxico mientras preserva la identidad de nombres libres. |
| `antichain` | Canonización compartida (`minimal`) para formas normales de retículos distributivos finitos usadas por las álgebras de intervalos y cofibraciones. |
| `record_telescope` | Operaciones de registros con nombre elaboradas a las reglas Σ ordinarias del núcleo mediante sustitución ordenada y planes de escritura parcial. |

La ruta de admisión nativa portable en `verum_proof` utiliza los verificadores
de sustitución y normalización para un juicio exacto. La certificación de código fuente
agrega el analizador sintáctico y el elaborador con alcance léxico a esa ruta. Otras reglas de `CoreTerm`,
adaptadores de solucionadores y manifiestos de arranque tienen obligaciones de confianza separadas; citar un
verificador nativo no establece la corrección de esos adaptadores.

---

## 2. Capa de confianza B — la capa diferencial y de registro {#2-trust-layer-b-the-differential-and-registry-layer}

| Módulo | Rol |
|--------|-----|
| `differential` | Arnés de pruebas diferenciales del núcleo: ejecuta cada certificado a través de cada núcleo registrado. |
| `differential_fuzz` | Fuzzer de mutación basado en propiedades sobre el registro de núcleos (gramática de mutación de 11 variantes). |
| `kernel_registry` | Trait de registro de N-núcleos `KernelChecker` (`name` + `description` + `verify`) + `KernelV0Kernel` (Algoritmo C) + agregador `verify_all` que produce un `AgreementVerdict`. |

Estos módulos exponen la confianza de *implementación del núcleo* en tiempo de auditoría
(`verum audit --differential-kernel{,-fuzz}`).

---

## 3. Capa de confianza C — el registro de auditoría y la metasolidez {#3-trust-layer-c-the-audit-registry-meta-soundness}

| Módulo | Rol |
|--------|-----|
| `zfc_self_recognition` | El registro de auditoría de 7 reglas `KernelRuleId` + descomposición ZFC + inaccesible por regla. |
| `reflection_tower` | Huellas declaradas y diagnósticos de reflexión finita; `StructuralOnly`, sin descarga de pruebas ([torre de reflexión](./reflection-tower.md)). |
| `reflection` | Primitivas de reflexión de metanivel (codificación de Gödel, reflexión de términos). |
| `godel_coding` | Numeración de Gödel para la manipulación de pruebas de metanivel. |

Estos módulos organizan la metateoría prevista y sus diagnósticos. Una
muestra finita, una huella cardinal declarada o una entrada bibliográfica no es una
prueba del teorema matemático nombrado. En particular, este registro no
establece una forma de eludir los teoremas de incompletitud de Gödel.

---

## 4. Sistema de tipos arquitectónico (ATS-V) {#4-architectural-type-system-ats-v}

| Módulo | Rol |
|--------|-----|
| `arch` | Seis primitivas arquitectónicas de nivel superior — `Capability` / `Boundary` / `Lifecycle` / `Foundation` / `Tier` / `Shape` (las relaciones de composición viven en `arch_composition`, la clasificación por estratos MSFS en `MsfsStratum`). |
| `arch_parse` | Analizador de `@arch_module(...)` argumentos nombrados → `Shape`. |
| `arch_phase` | La fase de comprobación de tipos arquitectónicos conectada en la tubería del compilador. |
| `arch_anti_pattern` | El catálogo de 46 antipatrones (`ATS-V-AP-001`..`ATS-V-AP-046`) con códigos de error estables que cubren arquitectura estructural, MTAC, higiene de articulación y honestidad de pruebas. |
| `arch_composition` | Álgebra de composición `Shape ⊗ Shape`. |
| `arch_corpus` | Invariantes del corpus entre cogs (detección de ciclos, regresión transitiva del ciclo de vida). |
| `arch_mtac` | Primitivas del Cálculo Arquitectónico Modal-Temporal (Decision / Observer / ModalAssertion / TimePoint / ArchProposition). |
| `arch_probe` | Sondas ejecutables de contraejemplo — una sonda falsable `Shape` + `DiagnosticContext` por cada código del catálogo de antipatrones. |
| `arch_rows` | Álgebra de filas de capacidades orientada a la inferencia (retículo sin tope `⊤`, producto de procedencia, composición `carry(T)` y comprobaciones de flujo de dominio). |
| `arch_counterfactual` | Motor de razonamiento contrafáctico + extracción de métricas. |
| `arch_adjunction` | Analizador de adjunciones para refactorización (4 adjunciones canónicas). |
| `arch_yoneda` | Verificador de equivalencia de Yoneda según la especificación ATS-V §20.7. |
| `arch_capability_inference` | Ontología de capacidades — resolutor de llamada a primitiva → `Capability` que alimenta `PhaseInputs.inferred_used_capabilities` (AP-001 CapabilityEscalation). |
| `arch_transitive` | Recorrido transitivo del grafo de pares para comprobaciones ATS-V multisalto (AP-019 FoundationDowngrade, etc.). |

Para la documentación de la superficie, consulte
[Arquitectura como tipos](../architecture-types/index.md).

---

## 5. Objetivos de verificación y despachadores {#5-verification-goals-dispatchers}

| Módulo | Rol |
|--------|-----|
| `verification_goal` | Tipo unificado `VerificationGoal` — la superficie única de verificación que cubre contratos de funciones, proposiciones de teoremas y predicados de tipos de refinamiento. |
| `separation_logic` | Primitivas de lógica de separación conscientes del montículo — la superficie de verificación para programas con estado ([lógica de separación](./separation-logic.md)). |
| `cert` | Envoltorio no confiable del solucionador `SmtCertificate` (versionado por esquema, portando bytes de traza opacos y un hash de obligación). `replay_smt_cert` valida los metadatos de la envolvente y rechaza todas las envolventes reconocidas con `KernelError::UnsupportedSmtCertificate` porque las trazas opacas del solucionador carecen de reconstrucción de pruebas comprobada; los solucionadores automatizados no salen de la TCB por este envoltorio. |
| `intrinsic_dispatch` | Despacho de diagnósticos intrínsecos. Los indicadores calculados y las citas producen evidencia estructural; no demuestran el teorema nombrado por una anotación. |
| `inductive` | Registro de tipos inductivos + verificador de positividad estricta (`K-Pos`). |
| `infer` | Maquinaria de inferencia de tipos para la superficie más amplia del núcleo. |

---

## 6. Infraestructura categórica y cúbica {#6-categorical-and-cubical-infrastructure}

Una parte sustancial del núcleo incluye primitivas ∞-categóricas y cúbicas
utilizadas por los corpus de pruebas. Cada módulo corresponde a una estructura
matemática nombrada:

| Módulo | Estructura matemática |
|--------|-----------------------|
| `adjoint_functor` | Teorema del Funtor Adjunto (HTT 5.5.2.9 / AFT Especial) — regla algorítmica del núcleo V0 que construye pares adjuntos L ⊣ R a partir de condiciones de conjunto solución. |
| `cartesian_fibration` | Fibraciones cartesianas / coCartesianas (HTT 3.1) + Enderezamiento / Desenderezamiento (HTT 3.2.0.1) — reglas algorítmicas del núcleo. |
| `cofibration` | Cálculo cúbico de cofibraciones — subsunción de intervalos y álgebra de fórmulas de caras. |
| `factorisation` | Sistemas de factorización en (∞,1)-categorías — regla algorítmica del núcleo V0 (HTT 5.2.8). |
| `grothendieck` | ∞-construcción de Grothendieck (HTT 5.1.4) — regla algorítmica del núcleo. |
| `infinity_category` | Infraestructura nativa del núcleo (∞,n)-categórica. |
| `infinity_topos` | Infraestructura de (∞,1)-topos — regla algorítmica del núcleo (Lurie HTT 6.1). |
| `interval` | Álgebra libre de intervalos de De Morgan (`IntervalLiteral` / `IntervalExpr`), distinta de las cofibraciones de extremos y los términos de universos fibrantes. |
| `limits_colimits` | Límites y colímites en (∞,1)-categorías — regla algorítmica del núcleo (HTT 1.2.13 + HTT 5.5.3 + HTT 4.4). |
| `pronk_fractions` | Bicategoría de fracciones de Pronk (Pronk 1996, *Compositio Mathematica* 102.3). |
| `reflective_subcategory` | Subcategorías reflexivas (HTT 5.2.7) — regla algorítmica del núcleo. |
| `total_glue` (`total_glue.rs` + `total_glue/equivalence.rs`, `total_glue/partial.rs`, `total_glue/partial/substitution.rs`) | Reglas derivadas estrictas de `Glue` sobre una cara total o cubierta parcial finita (`GlueCover`), incluida la proyección especializada de campos `Equiv<T, A>` y la sustitución de intervalo de una sola coordenada. |
| `truncation` | n-truncamiento τ_{≤n} para (∞,1)-categorías — regla algorítmica del núcleo V0 (HTT 5.5.6). |
| `universe_ascent` | Regla del núcleo de coherencia categórica `K-Universe-Ascent` + `UniverseTier` — verifica que las aplicaciones del metaclasificador `M_stack(α)` asciendan sólidamente en la jerarquía de universos. |
| `whitehead` | Criterio de Whitehead para (∞,n)-equivalencia — regla algorítmica del núcleo V0 (HTT 1.2.4.3 generalizado). |
| `yoneda` | Incrustación de Yoneda + ∞-extensiones de Kan — reglas algorítmicas del núcleo. |

Estos módulos citan la literatura matemática publicada; su
contenido se admite bajo marcadores `@framework(...)` visibles para
la [auditoría de axiomas de marco](./framework-axioms.md).

---

## 7. Adaptadores de solidez {#7-soundness-adapters}

| Módulo | Rol |
|--------|-----|
| `axiom` | Constructor `CoreTerm::Axiom` — la única ruta desde una cita externa hacia un término verificable por el núcleo. |
| `framework_citation` | `@framework(name, "...")` → capa de datos `FrameworkCitation` + recopilador de manifiesto. |
| `accessibility` | Adámek-Rosický 1.26 — cierre algorítmico de colímites λ-filtrados de categorías κ-accesibles (el segundo pivote portante de MSFS después de la construcción de Grothendieck HTT 5.1.4; desbloquea MSFS §6.1 parte β Paso 4 y la construcción del Lema 10.3 (ι, r) basada en AR-AFT). |
| `foundation_profile` | El enumerado `FoundationProfile` — 10 variantes que abarcan la familia ZFC (`Zfc`, `ZfcOneInaccessible`, `ZfcTwoInaccessibles`, `ZfcThreeInaccessibles`), la familia MLTT (`Mltt`, `MlttUip`, `PredicativeMltt`), `Hott`, `Cubical` y `Cic`. Impulsa la clasificación de fundamentos por corpus + filtrado de auditoría. |
| `foreign_system` | El enumerado `ForeignSystem` — fuente única de verdad para los 7 sistemas de pruebas externos a los que Verum exporta / frente a los que reverifica (`Coq`, `Lean4`, `Mizar`, `Isabelle`, `Agda`, `Dedukti`, `Metamath`). |
| `diakrisis_bridge` | Registra resultados puente asumidos explícitamente en un `BridgeAudit` para los consumidores de los ayudantes de ida y vuelta y coherencia. |
| `eps_mu` | Comprueba condiciones sobre los términos de articulación y promulgación suministrados. El testigo general τ sigue siendo una suposición puente. Por lo tanto, el inventario de esquemas omite la regla de tipado general `K_Eps_Mu`. |
| `depth` | Testigos de profundidad de iteración M para la familia de refinamientos — tanto `m_depth` (de valor finito, Diakrisis T-2f*, utilizado por el `K-Refine` base) como `m_depth_omega` (de valor ordinal mediante prefijo en forma normal de Cantor por debajo de ε₀, Teorema 136.T de estratificación transfinita, utilizado por `K-Refine-omega`). |

### 7a. El submódulo `soundness/` {#7a-the-soundness-submodule}

El submódulo `soundness/` contiene emisores de modelos de reglas para asistentes
de pruebas externos. Estos están separados de la certificación nativa de código fuente. Un
modelo generado puede asumir sus propias reglas de tipado, postular un resultado o demostrar una afirmación
sobre una representación simplificada; la aceptación por un demostrador externo por sí sola
no establece la solidez de la implementación de Verum ni la correspondencia
con un teorema del corpus original. Los módulos incluyen:

| Módulo | Rol |
|--------|-----|
| `soundness::mod` | Posee el inventario canónico de estado de reglas, las suposiciones IOU registradas y las comprobaciones de deriva. Registra rechazos nativos y juicios de modelo faltantes por separado. |
| `soundness::lean` | Emite los esquemas abstractos `Typing` soportados y sus pruebas de constructores en Lean. |
| `soundness::coq` | Emite los esquemas abstractos `Typing` soportados y sus pruebas de constructores en Coq. |
| `soundness::isabelle` | Emite una prueba para el fragmento estructural que cubre variables, universos, funciones dependientes y pares dependientes. |
| `soundness::agda` | Emite un inventario de reglas en Cubical Agda. El artefacto registra citas y omisiones y no suministra pruebas de tipado. |
| `soundness::discharge_status` | Define el `DischargeStatus` separado que utilizan los manifiestos de arranque y de atestación de generación de código. |
| `soundness::kernel_v0_manifest` | La tabla de verificador del manifiesto `kernel_v0` (10 reglas de arranque: K-Var/K-Univ/K-Pi-Form/…). |
| `soundness::apply_graph` | Recorredor de resolución de dependencias. Informa `dependencies_resolved` por separado de `proof_status` y `unverified_theorems`; no comprueba los tipos de las aplicaciones de pruebas. |
| `soundness::corpus_export` | Serializador de corpus por fundamento. |
| `soundness::expr_translate` + `soundness::proof_body_translate` | Traductores de AST → expresión / guion de tácticas por fundamento. |

`verum audit --trust-extension-report` clasifica las reglas en
`canonical_rules()` como `Proved`, `UnverifiedFrameworkReference`,
`Admitted`, `Unsupported` o `ModelUnavailable`. La clasificación `Proved`
concierne al esquema de regla abstracto. [Axiomas de marco](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

---

## 8. Atestación de generación de código {#8-codegen-attestation}

| Módulo | Rol |
|--------|-----|
| `codegen_attestation` | Manifiesto de descarga del núcleo por pasada de generación de código (teoremas de simulación al estilo CompCert). |

La compuerta de auditoría `verum audit --codegen-attestation` recorre el
invariante por pasada de cada pasada de generación de código.

---

## 9. Infraestructura de tácticas + pruebas {#9-tactic-proof-infrastructure}

| Módulo | Rol |
|--------|-----|
| `tactic_elaborator` | Elaboración de táctica a término de prueba: conecta cuerpos de prueba de Verum (bloques `proof { ... }`) con valores `Certificate` verificables por el núcleo mediante `CoreTerm`. |
| `tactics_industrial` | Infraestructura de tácticas de nivel industrial — tácticas de producción (`lia` / `decide` / `induction` / `congruence` / `eauto` / …) que cierran subobjetivos mediante procedimientos de decisión o recursión estructural, **no** mediante delegación SMT. |
| `proof_tree` | `KernelProofNode` + base de reproducción de árboles de prueba para consumo de formatos de prueba nativos de Verum, canónicos y ALETHE. |
| `proof_view` | Explorador interactivo del estado de prueba — superficie actual para recorrer paso a paso el árbol de inferencia del núcleo. |
| `mechanisation_roadmap` | Los manifiestos de la hoja de ruta de mecanización HTT + Adámek-Rosický — regla algorítmica del núcleo V0 que fija la trayectoria desde admisiones citadas hasta descargas completamente verificadas por el núcleo. |

---

## 10. Ida y vuelta + formato cruzado {#10-round-trip-cross-format}

| Módulo | Rol |
|--------|-----|
| `round_trip` | Compara términos suministrados mediante operaciones estructurales y de forma canónica. `check_round_trip_v2` registra las suposiciones puente que utiliza. El inventario de esquemas omite la regla de tipado general `K_Round_Trip`. |
| `cross_format_gate` | Compuerta estricta de CI de formato cruzado — matriz de cobertura que rastrea qué pruebas se exportan a qué demostrador, exponiendo brechas a la tubería de auditoría. |

Estos módulos registran comprobaciones de traducción y cobertura. El límite
público de admisión de [exportación de pruebas](./proof-export.md) permanece separado: la
exportación de teoremas externos con pérdida se rechaza en lugar de emitirse como un certificado.

---

## 11. Rendimiento + caché {#11-performance-caching}

| Módulo | Rol |
|--------|-----|
| `normalize_cache` | `NormalizeCache` — memoización DashMap para `support::normalize` / `normalize_with_axioms` / `normalize_with_inductives` indexada por un hash estructural estable; la ruta rápida de `definitional_eq`. |
| `ordinal` | Aritmética ordinal nativa para el núcleo — forma normal de Cantor con extensiones de cardinal grande; consumida por la maquinaria de profundidad modal (`depth::m_depth_omega`) y la torre de reflexión. |

---

## 12. El punto de entrada de la biblioteca {#12-the-library-entry-point}

| Módulo | Rol |
|--------|-----|
| `lib` | El `lib.rs` del crate — reexporta la API pública más código de integración (la constante `KERNEL_RULE_NAMES`, la reexportación de la API pública `KernelProofNode`, el ayudante `record_inference`, etc.). |

---

## 13. Resumen de recuento de módulos {#13-module-count-summary}

```text
Capa A — núcleo irreducible y sintaxis básica : 12 archivos
Capa B — diferencial / registro               :  3 archivos (incl. KernelV0Kernel en kernel_registry.rs)
Capa C — metasolidez                          :  4 archivos
ATS-V                                         : 14 archivos (incl. arch_probe, arch_rows, arch_capability_inference, arch_transitive)
Objetivos de verificación / despachadores     :  6 archivos
Infraestructura categórica y cúbica           : 19 archivos (16 de nivel superior + 3 archivos bajo total_glue/)
Adaptadores de solidez                        : 20 archivos (8 de nivel superior + 12 archivos bajo soundness/)
Atestación de generación de código            :  1 archivo
Tácticas / árbol de pruebas                   :  5 archivos
Ida y vuelta / formato cruzado                :  2 archivos
Rendimiento / caché                           :  2 archivos
Punto de entrada de la biblioteca             :  1 archivo (lib.rs)
                                              ──────────
                                                89 archivos .rs en total
```

El núcleo irreducible de Capa A (`proof_checker.rs` + el controlador de soporte
`support.rs` que cada regla del núcleo consume para la
normalización y la igualdad definicional) es la base confiable legible
por auditores. Todo lo demás cita la Capa A o consume
su salida. `cargo test -p verum_kernel --lib` fija una extensa
suite de pruebas de biblioteca más pruebas de integración contra esta frontera.

---

## 14. Referencias cruzadas {#14-cross-references}

- [Núcleo confiable](./trusted-kernel.md) — la arquitectura de reglas
  en tres capas.
- [Arquitectura de tres núcleos](./two-kernel-architecture.md) — Capa B.
- [Torre de reflexión](./reflection-tower.md) — Capa C.
- [Lógica de separación](./separation-logic.md) — la superficie de usuario
  del módulo `separation_logic`.
- [Axiomas de marco](./framework-axioms.md) — el inventario de citas
  que consume `framework_citation`.
- [Arquitectura como tipos](../architecture-types/index.md) — los módulos
  `arch_*`.
- [Protocolo de auditoría](../architecture-types/audit-protocol.md) —
  las compuertas que consumen todo lo anterior.