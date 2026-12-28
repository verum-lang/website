---
sidebar_position: 6
title: "kernel_v0 — metateoría de arranque de Verum"
description: "Descripciones de reglas de arranque del lado de Verum, su manifiesto y la frontera entre la política de auditoría y un verificador ejecutable autoalojado."
slug: "/es/docs/verification/kernel-v0"
locale: "es"
canonicalId: "verification/kernel-v0"
canonicalSha256: "978379269049e3f3"
---

# `kernel_v0` — metateoría de arranque de Verum {#kernelv0-verum-s-bootstrap-meta-theory}

`kernel_v0` es el espejo en **lenguaje Verum** del
verificador de términos de prueba de la base confiable de la implementación anfitriona. Vive
en `core/verify/kernel_v0/` e incluye una descripción de reglas de 10 reglas
auditable manualmente que utilizan el manifiesto de arranque y sus auditorías. Su
existencia no establece todas las demás reglas del núcleo ni una implementación
de verificación autoalojada.

El objetivo arquitectónico es un verificador ejecutable en Verum con una cadena
de arranque verificable. La ranura de registro actual es un envoltorio en Rust: llama
al verificador directo y luego inspecciona los manifiestos de reglas y la política. El autoalojamiento
requiere una implementación adicional y un argumento de confianza en la compilación.

Para la arquitectura por capas de tres niveles de reglas, consulte
[Núcleo confiable](./trusted-kernel.md). Para las pruebas diferenciales
de tres núcleos — incluido `kernel_v0` como la tercera
ranura algorítmica — consulte
[Arquitectura de tres núcleos](./two-kernel-architecture.md).

## Inicio rápido {#quick-start}

Verifica un lema mínimo de preservación del orden comprobado limpiamente bajo la frontera de confianza del núcleo:

```verum
/// Minimal kernel-level equality witness discharged cleanly by the verifier.
theorem add_one_preserves_order(a: Int, b: Int)
    requires a <= b && a >= -10000 && b <= 10000
    ensures a + 1 <= b + 1
{
    proof by auto
}

fn main() {
    assert(4 + 1 <= 9 + 1);
    print("kernel-v0 order preservation verified");
}
```

## 1. El panorama arquitectónico {#1-the-architectural-picture}

```text
Descripciones de reglas en Verum → manifiesto de arranque y citas
                                           ↓
.vproof → Certificate::verify directo → comprobaciones de manifiesto/política
                                           ↓
                          veredicto de la ranura de registro kernel_v0
```

El manifiesto clasifica las reglas como descargadas estructuralmente, atribuidas a un
marco o portadoras de una obligación pendiente. Una lista vacía de IOU pendientes
es una propiedad de esa clasificación. No significa que cada resultado citado
haya sido reproducido como una prueba local ni que la solidez de la implementación
se derive de la lista.

## 2. Las 10 reglas mínimas {#2-the-10-minimal-rules}

| Regla | Archivo | Estado | Descripción |
|-------|---------|--------|-------------|
| K-Var | `rules/k_var.vr` | Proved | Búsqueda de variable en el contexto: `Γ, x:A ⊢ x : A` |
| K-Univ | `rules/k_univ.vr` | Proved | `Universe(l) : Universe(succ l)` — estratificación de universos, polimórfica sobre expresiones de nivel (`Concrete`/`Var`/`Succ`/`Max`) |
| K-Pi-Form | `rules/k_pi_form.vr` | DischargedByFramework (mathlib4) | Formación de tipo Π: `(A:U(n)) → (B:U(m))` en `U(max(n,m))` |
| K-Lam-Intro | `rules/k_lam_intro.vr` | DischargedByFramework (mathlib4) | Introducción de λ: el tipo del cuerpo bajo el ligador da un tipo Π |
| K-App-Elim | `rules/k_app_elim.vr` | DischargedByFramework (mathlib4) | Eliminación de aplicación + sustitución |
| K-Beta | `rules/k_beta.vr` | DischargedByFramework (mathlib4) | La reducción β `(λx.M) N ⤳ M[N/x]` preserva el tipo |
| K-Eta | `rules/k_eta.vr` | DischargedByFramework (lean4_stdlib) | Equivalencia η `λx.(f x) ≡ f` cuando `x ∉ FV(f)` |
| K-Sub | `rules/k_sub.vr` | DischargedByFramework (mathlib4) | Subtipado (acumulatividad de universos) |
| K-FwAx | `rules/k_fwax.vr` | Proved | Admisión de axiomas consciente del fundamento (solo Prop) |
| K-Pos | `rules/k_pos.vr` | Proved | Comprobación de positividad (Berardi 1998 — no positivo ⇒ ⊥) |

El manifiesto de arranque de diez reglas utiliza su propio `DischargeStatus`.
Clasifica cuatro reglas como descargadas estructuralmente y seis como
`DischargedByFramework`. Esa etiqueta registra una cita. El inventario separado
de esquemas de reglas del núcleo utiliza `UnverifiedFrameworkReference` para
citas no verificadas y rastrea explícitamente los juicios de modelo faltantes.
[Axiomas de marco](./framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

La compuerta de auditoría `verum audit --kernel-v0-roster` recorre el
manifiesto y confirma que cada regla tiene su archivo `.vr`
correspondiente. La deriva entre el manifiesto y el sistema de archivos es un fallo de compilación.

## 3. Base de confianza — lo que lee el auditor {#3-trust-base-what-the-auditor-reads}

La base confiable es lo suficientemente pequeña como para que un auditor la lea de principio
a fin:

| Componente | Contribución de confianza |
|---|---|
| módulo `proof_checker` | verificador CoC extendido (Π/Σ/Id, inductivos indexados de primer orden y definiciones locales transparentes con polimorfismo de universos) — 17 reglas, `infer` + `check` bidireccionales |
| fuente Verum `kernel_v0/` | espejo de 10 reglas auditable manualmente; un archivo por regla más lemas de solidez |
| Verificador de manifiesto | comprobación estructural de tipos + limpieza de auditoría del manifiesto + huella de metasolidez + despacho estricto de intrínsecos por regla |

Las descripciones del lado de Verum hacen que los juicios y las obligaciones sean inspeccionables en
el lenguaje. Una afirmación completa de autoalojamiento necesita además la ejecución
del verificador, la preservación a través de su compilador y una cadena explícita
de confianza de arranque. Cambiar el lenguaje de implementación por sí solo no descarga
esas obligaciones.

## 4. El rol en el núcleo diferencial {#4-the-differential-kernel-role}

`kernel_v0` es la **tercera ranura** en
`verum audit --differential-kernel`:

| Ranura | Implementación | Estado |
|--------|----------------|--------|
| 1 | `proof_checker` (Algoritmo A — bidireccional + WHNF) | activo |
| 2 | `proof_checker_nbe` (Algoritmo B — NbE) | activo |
| 3 | `KernelV0Kernel` (Algoritmo C — verificador dirigido por manifiesto que consume el manifiesto fuente en Verum `kernel_v0/`) | activo |

El invariante de la compuerta diferencial se fortalece: cada certificado
se compara entre las ranuras de registro seleccionadas. La tercera ranura depende
de la primera; los desacuerdos requieren la inspección tanto de la comprobación de términos
como de los resultados de la política.

## 5. La disposición de archivos {#5-the-file-layout}

```text
core/verify/kernel_v0/
├── README.md                 ← descripción general de la arquitectura
├── mod.vr                    ← agregador de módulos
├── core_term.vr              ← inductivo CoreTerm (espejo de proof_checker::Term)
├── context.vr                ← Context (pila de tipos indexada por de Bruijn)
├── judgment.vr               ← juicio Γ ⊢ t : T (buen tipado)
├── soundness.vr              ← lema de solidez de nivel superior
├── rules/
│   ├── k_var.vr              ← K-Var
│   ├── k_univ.vr             ← K-Univ
│   ├── k_pi_form.vr          ← K-Pi-Form
│   ├── k_lam_intro.vr        ← K-Lam-Intro
│   ├── k_app_elim.vr         ← K-App-Elim
│   ├── k_beta.vr             ← K-Beta
│   ├── k_eta.vr              ← K-Eta
│   ├── k_sub.vr              ← K-Sub
│   ├── k_fwax.vr             ← K-FwAx
│   └── k_pos.vr              ← K-Pos
└── lemmas/
    ├── README.md             ← resumen de lemas
    ├── mod.vr                ← agregador de lemas
    ├── beta.vr               ← β-confluencia (lema de Newman)
    ├── eta.vr                ← η-confluencia
    ├── sub.vr                ← reflexividad/transitividad del subtipado
    ├── subst.vr              ← lema de sustitución
    └── cartesian.vr          ← cierre cartesiano de contextos
```

Cada archivo es código fuente de Verum legible manualmente.

## 6. Verbosidad por regla — ejemplo práctico de `K-Var` {#6-per-rule-verbosity-k-var-worked-example}

Un archivo representativo (`rules/k_var.vr`) incluye:

- El juicio: `Γ ⊢ Var(n) : Γ[n]` para un contexto bien formado.
- La codificación en Verum `introduce_var` (definida en `judgment.vr` y
  reexportada por `rules/k_var.vr`), que devuelve `Maybe<Derivation>` — una
  derivación de variable cuando la búsqueda tiene éxito, y `None` en caso contrario.
- El teorema aritmético de solidez de límites de índice `k_var_sound`
  (`requires i < depth ensures 0 <= depth - 1 - i && depth - 1 - i < depth`),
  anotado con `@verify(formal)` y `@kernel_discharge("kernel_var_strict")`
  y descargado mediante `proof by auto;`.

Cada uno de los 10 archivos de reglas tiene la misma estructura: juicio +
codificación + lema + descarga o admisión. Los auditores leen el archivo
de principio a fin sin dependencias externas.

## 7. Lectura de la lista de arranque {#7-reading-the-bootstrap-roster}

`verum audit --kernel-v0-roster --format json` enumera para cada entrada del manifiesto
el nombre de la regla, el símbolo del lema, el archivo fuente y el estado de arranque. Las filas clasificadas
como `discharged_by_framework` también incluyen la ruta del lema local, el identificador
del marco y la cita ascendente. La auditoría contrasta la lista contra los
archivos fuente. Comprobar la prueba citada y su correspondencia con la
regla de arranque requiere evidencia separada.

## 8. Por qué un espejo separado del lado de Verum {#8-why-a-separate-verum-side-mirror}

El espejo expone los juicios previstos, sus dependencias y su
presentación a nivel de código fuente. Respalda comprobaciones de deriva del manifiesto y proporciona
una interfaz para un eventual verificador ejecutable en Verum.

La compuerta diferencial existente compara los algoritmos directo y NbE;
su ranura de arranque añade comprobaciones sobre el manifiesto del espejo mientras reutiliza el
veredicto directo. Esta es una infraestructura de auditoría útil con una frontera clara,
no una evidencia de que ya se esté ejecutando una segunda implementación en Verum.

## 9. Referencias cruzadas {#9-cross-references}

- [Núcleo confiable](./trusted-kernel.md) — la arquitectura de reglas
  en tres capas.
- [Arquitectura de tres núcleos](./two-kernel-architecture.md) —
  la capa diferencial donde `kernel_v0` está registrado como la
  tercera ranura algorítmica (Algoritmo C).
- [Torre de reflexión](./reflection-tower.md) — la capa de metasolidez
  por encima de los núcleos.
- [Compuertas de solidez](./soundness-gates.md) — la formalización
  a nivel de predicados.
- [Protocolo de auditoría](../architecture-types/audit-protocol.md) —
  las compuertas `--kernel-v0-roster` y `--soundness-iou`.