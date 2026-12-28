---
sidebar_position: 7
title: "Tier — ubicación de ejecución"
description: "La primitiva Tier: dónde se ejecuta el código de un cog (Interp, Aot, Gpu, Check, MultiTier). Las incompatibilidades de nivel sin puentes explícitos disparan AP-004."
slug: "/es/docs/architecture-types/primitives/tier"
locale: "es"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier — ubicación de ejecución {#tier-execution-placement}

Un **tier** (nivel de ejecución) en ATS-V es la ubicación de ejecución del
código de un cog: ¿dónde ejecuta realmente el entorno de ejecución el bytecode?
El modelo de ejecución de Verum incluye múltiples niveles que comparten el
bytecode VBC como IR canónica, pero difieren en su compilación y despacho:

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

Cinco variantes:

- **Interp** — Intérprete de Nivel 0. Arranque instantáneo, sin compilación.
- **Aot** — Binario nativo ahead-of-time de Nivel 1 mediante LLVM.
- **Gpu** — Compilación dirigida a GPU mediante el backend de bajada (*lowering*) a GPU.
- **Check** — Únicamente verificación de tipos y análisis estático; no se emite código ejecutable.
- **MultiTier(...)** — Código que apunta simultáneamente a múltiples niveles listados.

Un cog declara su nivel mediante `@arch_module(at_tier: Tier.Aot)`. Las
composiciones de niveles incompatibles y las llamadas entre niveles disparan
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004).

:::note{title="Alineación entre lados"}
La variante de solo verificación se escribe `Tier.Check` tanto en
`core.architecture.types.Tier` como en `verum_kernel::arch::Tier::Check`,
y se analiza mediante `verum_kernel::arch_parse::parse_tier`. Cualquier nombre de variante
no reconocido falla al analizarse con `ArchParseError.UnknownVariant`. Véase
la [prueba de anclaje entre lados](../cross-side-pin.md) para conocer la
disciplina de alineación.
:::

## 1. El panorama de niveles de ejecución {#1-the-execution-tier-landscape}

Las rutas de ejecución de Verum comparten el bytecode VBC como representación
intermedia canónica:

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (IR canónica)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (nivel 0) (nivel 1) (GPU)      (sin ejec.)
```

La representación en bytecode es compartida, mientras que el despacho, la
latencia de arranque y las características en tiempo de ejecución difieren
según el backend. Véase
[Niveles y perfiles de ejecución](../../architecture/runtime-tiers.md) para
conocer las fronteras de ejecución actuales de los backends y las brechas
conocidas de paridad entre el intérprete y AOT.

## 2. `Tier.Interp` — el intérprete {#2-tier-interp-the-interpreter}

El intérprete de Nivel 0 ejecuta el bytecode VBC directamente:

- **Arranque:** inmediato, sin un paso de compilación con LLVM.
- **Velocidad en estado estacionario:** rendimiento de intérprete, adecuado para
  trabajo interactivo.
- **Casos de uso:** iteración de desarrollo, REPL, scripts y ciclos rápidos de
  retroalimentación.

Los cogs declarados como `Tier.Interp` comunican la ejecución interpretada como
su ubicación arquitectónica.

## 3. `Tier.Aot` — el compilador AOT {#3-tier-aot-the-aot-compiler}

La ruta de Nivel 1 baja el bytecode VBC a LLVM IR y emite un binario nativo:

- **Arranque:** compilación ahead-of-time con LLVM, amortizada mediante
  compilaciones incrementales.
- **Velocidad en estado estacionario:** objetivo de paridad con C nativo
  (el listón 1×).
- **Casos de uso:** binarios de producción, servicios de larga duración y código
  sensible al rendimiento.

Los cogs sin anotación usan por defecto `Tier.MultiTier([Tier.Interp, Tier.Aot])`
(en correspondencia con `shape_default_for_unannotated()`), mientras que los
módulos de producción que nunca deben recurrir a la ejecución interpretada fijan
`Tier.Aot` explícitamente. El entorno de ejecución AOT debe obedecer el
[contrato sin libc](/es/docs/architecture/no-libc-architecture): llamadas al
sistema directas en Linux/FreeBSD, `libSystem` en macOS, `kernel32`/`ntdll` en
Windows e instalaciones bare-metal en destinos embebidos. Seleccionar `Tier.Aot`
no demuestra conformidad por sí solo: persisten brechas en el entorno de
ejecución y en el enlazador, y el artefacto resultante requiere inspección.

## 4. `Tier.Gpu` — bajada a GPU {#4-tier-gpu-gpu-lowering}

El nivel GPU designa la compilación y ejecución dirigidas a GPU:

- **Arranque:** tiempo de compilación del backend de GPU.
- **Estado estacionario:** ejecución paralela, vectorizada y nativa de GPU.
- **Casos de uso:** operaciones tensoriales, simulaciones paralelas y cargas de
  trabajo paralelas de datos.

El nivel GPU admite un subconjunto de operaciones VBC. En el intérprete de
Nivel 0, `GpuSubOpcode::Launch` y `GpuSubOpcode::LaunchCooperative` actúan como
*stubs* de respaldo en CPU que devuelven `0`, `GpuSubOpcode::LaunchMultiDevice`
ejecuta un simulador de hilos en CPU y los sub-códigos de operación GPU
desconocidos devuelven `NotImplemented`; las cargas de trabajo nativas de GPU se
compilan a través de la ruta del backend AOT/GPU (`verum run --aot --gpu` o
`verum build`).

## 5. `Tier.Check` — solo interpretación abstracta {#5-tier-check-abstract-interpretation-only}

El nivel `Check` comprueba el cog estáticamente sin emitir código ejecutable.
Se utiliza para:

- Cogs de especificación cuya función es documentar una interfaz o teoría.
- Cogs provisionales (*stubs*) a la espera de implementación en tiempo de ejecución.
- Andamiaje de verificación estática que nunca se ejecuta en tiempo de ejecución.

Un cog `Tier.Check` es admisible en tiempo de verificación y auditoría, pero no
produce ningún artefacto en tiempo de ejecución. Debido a que
`tier_compatible_with(Tier.Check, other)` devuelve `false` para todo nivel
ejecutable (`Interp`, `Aot`, `Gpu`), componer un cog `Tier.Check` con un cog
ejecutable dispara `AP-004`.

## 6. `Tier.MultiTier([...])` — destinos multinivel {#6-tier-multitier-multi-tier-targets}

Un cog que legítimamente apunta a múltiples niveles —por ejemplo, una
biblioteca matemática usada tanto en Nivel 0 (para evaluación en el REPL) como
en Nivel 1 (para producción)— declara `Tier.MultiTier([Tier.Interp, Tier.Aot])`.

Bajo `tier_compatible_with` (y `verum_kernel::arch::Tier::compatible_with` en el núcleo), un cog
`MultiTier` se compone directamente con cualquier cog cuyo nivel aparezca en su
lista permitida sin disparar `AP-004`. Cuando dos formas `MultiTier` se componen
bajo `A ⊗ B`, sus listas de niveles permitidos se intersecan.

## 7. La comprobación de mezcla de niveles {#7-the-tier-mixing-check}

`AP-004 TierMixing` (`ATS-V-AP-004`) se dispara cuando un cog en el nivel `T1`
depende de o se compone con un cog en un nivel incompatible `T2` (es decir,
`!tier_compatible_with(T1, T2)`):

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // dispara AP-004 cuando repl_helpers es Tier.Interp
}
```

Cuando se dispara `AP-004`, resuelve la incompatibilidad mediante:

1. Eliminar la dependencia entre niveles (el código de producción no debería
   depender de utilidades exclusivas del intérprete).
2. Promover el cog llamado a `Tier.MultiTier([Tier.Interp, Tier.Aot])` cuando
   ambos niveles estén genuinamente soportados.
3. Documentar una frontera de puente explícita con `@bridge_tier(...)`
   (consulta la §8 más abajo sobre el cableado actual del compilador).

## 8. El atributo `@bridge_tier(...)` {#8-the-bridgetier-attribute}

Cuando una frontera entre niveles es intencional, Verum reconoce el atributo
tipado `@bridge_tier(from: ..., to: ...)`:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

El analizador de atributos (`verum_kernel::arch_parse::parse_bridge_tier`)
valida ambos argumentos nombrados obligatorios (`from` y `to`) contra `Tier` y
produce un valor `verum_kernel::arch::BridgeTier` (actualmente ejercitado en
pruebas unitarias del núcleo, sin llamadores en el compilador ni en la CLI
todavía).

:::caution{title="Limitación actual"}
`parse_bridge_tier` aún no está cableado en el compilador ni en el controlador
de la CLI, el compilador no sintetiza automáticamente un *thunk* de transición
en tiempo de ejecución de AOT a intérprete en el punto de llamada, y
`check_tier_mixing` comprueba `verum_kernel::arch::Tier::compatible_with` sobre
las formas de módulo declaradas y los `callee_tiers` resueltos de los pares sin
consultar `@bridge_tier(...)`. Para código compartido entre el intérprete y
compilaciones nativas, prefiere `Tier.MultiTier([Tier.Interp, Tier.Aot])`.
:::

## 9. Interacción entre Tier y CVE Lifecycle {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` no emite código ejecutable, mientras que `Lifecycle.Theorem(...)`
compromete al cierre CVE+ completo en los tres ejes — Constructivo (`C`),
Verificable (`V`) y Ejecutable (`E`).

Dos comprobaciones independientes hacen cumplir esta frontera:

- **`AP-004 TierMixing`:** `Tier.Check` es incompatible con `Tier.Interp`,
  `Tier.Aot` y `Tier.Gpu`, lo que impide que un módulo de especificación de solo
  verificación entre silenciosamente en una composición ejecutable.
- **`AP-010 CveIncomplete` (`check_theorem_cve_required_v`):** todo cog que
  declare `Lifecycle.Theorem(...)` debe suministrar los tres ejes CVE
  (`constructive`, `verifiable_strategy` y `executable`) con independencia del
  indicador `strict`.

Por tanto, un módulo de especificación de solo verificación sin artefacto
ejecutable utiliza `Lifecycle.Definition` o `Lifecycle.Postulate(...)`:

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Ortogonalidad entre Tier y Foundation {#10-tier-and-foundation-orthogonality}

`Tier` y [`Foundation`](./foundation.md) son ortogonales: cualquier combinación
es admisible:

| Foundation | Tier | Uso habitual |
|------------|------|--------------|
| ZfcTwoInacc | Aot | Código de producción |
| ZfcTwoInacc | Interp | Scripts de desarrollo |
| Hott | Check | Investigación solo de teoremas |
| Cic | Aot | Código de producción verificado |
| Cubical | Interp | REPL con evaluador cúbico |

Las tablas de compatibilidad para `Foundation` y `Tier` son independientes. Un
cog en `(Foundation.Hott, Tier.Aot)` está sujeto a las restricciones de
extracción AOT de HoTT (el fragmento constructivo admite extracción). El
contrato sin libc del entorno de ejecución AOT generado es un requisito
adicional de implementación y de artefacto; la verificación de tipos por sí sola
no demuestra que la salida enlazada lo cumpla.

## 11. Referencias cruzadas {#11-cross-references}

- [Primitiva Stratum](./stratum.md) — el estrato de admisibilidad lógica
  exigido por `AP-011 AbsoluteBoundaryAttempt` (y
  `CorpusInvariant.NoLAbsClaim`).
- [Primitiva Lifecycle](./lifecycle.md) — la taxonomía de 7 símbolos CVE que
  interactúa con `Tier`.
- [Primitiva Foundation](./foundation.md) — el perfil metateórico ortogonal a
  `Tier`.
- [Antipatrón AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Arquitectura → niveles de ejecución](../../architecture/runtime-tiers.md)
  — detalles a nivel de implementación de cada nivel.
- [Arquitectura → bytecode VBC](../../architecture/vbc-bytecode.md)
  — la IR compartida.
