---
sidebar_position: 7
title: "Tier — ubicación de ejecución"
description: "La primitiva Tier: dónde se ejecuta el código de un cog (Interp, Aot, Gpu, Check, MultiTier). Las incompatibilidades de nivel sin puentes explícitos disparan AP-004."
slug: "/es/docs/architecture-types/primitives/tier"
locale: "es"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "2ec516298c0110b1"
---

# Tier — ubicación de ejecución {#tier-execution-placement}

Un **tier** (nivel de ejecución) en ATS-V es la ubicación de ejecución del
código de un cog: ¿dónde ejecuta realmente el entorno de ejecución el bytecode?
El modelo de ejecución de Verum incluye múltiples niveles que comparten el
mismo bytecode VBC (Verum Bytecode), pero difieren en su compilación y
despacho:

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
- **Gpu** — Código dirigido a GPU mediante bajada (*lowering*) a MLIR.
- **Check** — Únicamente interpretación abstracta; no se emite código.
- **MultiTier(...)** — Código que apunta simultáneamente a múltiples niveles.

Un cog declara su nivel mediante `@arch_module(at_tier: Tier.Aot)`. Las
incompatibilidades sin un puente explícito disparan
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004).

:::note{title="Anclaje de cambio de nombre"}
Los borradores anteriores denominaban `TierCheck` a la variante de solo
verificación de tipos. El nombre canónico es ahora `Check`, en consonancia con
`verum_kernel::arch::Tier::Check` en el núcleo y con lo que acepta el analizador
en `arch_parse::parse_tier`. El código fuente existente que declare
`Tier.TierCheck` fallará con `UnknownVariant{kind:"Tier", value:"TierCheck"}` y
debe renombrarse. Véase la
[prueba de anclaje entre lados](../cross-side-pin.md) para conocer la
disciplina de alineación.
:::

## 1. El panorama de niveles de ejecución {#1-the-execution-tier-landscape}

El entorno de ejecución de Verum cuenta con tres rutas de ejecución principales
que comparten el mismo bytecode VBC (Verum Bytecode):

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
 Interp   Aot       Gpu        Check
 (nivel 0) (nivel 1) (nivel 1g) (sin ejec.)
```

El bytecode es el mismo; el despacho difiere. La corrección es idéntica en
todas las rutas —una función que devuelve `42` devuelve `42` con independencia
del nivel—, pero el rendimiento, el tiempo de arranque y las características de
memoria varían sustancialmente.

## 2. `Tier.Interp` — el intérprete {#2-tier-interp-the-interpreter}

El intérprete de Nivel 0 ejecuta el bytecode VBC directamente:

- **Arranque:** instantáneo, sin paso de compilación.
- **Velocidad en estado estacionario:** ~10-30 % del código nativo (intérprete
  típico).
- **Casos de uso:** iteración de desarrollo, REPL, scripts, recarga en
  caliente.

Se *espera* que los cogs declarados como `Tier.Interp` se ejerciten a través
del intérprete. Pueden compilarse también bajo AOT (el bytecode es el mismo),
pero la intención arquitectónica del cog es la ejecución interpretada.

## 3. `Tier.Aot` — el compilador AOT {#3-tier-aot-the-aot-compiler}

La ruta de Nivel 1 baja el bytecode VBC a LLVM IR y emite un binario nativo:

- **Arranque:** tiempo de compilación de LLVM (segundos a minutos en proyectos
  grandes); la compilación incremental amortiza esto.
- **Velocidad en estado estacionario:** paridad con C nativo (el listón 1×).
- **Casos de uso:** binarios de producción, servicios de larga duración, código
  sensible al rendimiento.

Los cogs declarados como `Tier.Aot` son el valor por defecto para código de
producción. El entorno de ejecución AOT debe obedecer el
[contrato sin libc](/es/docs/architecture/no-libc-architecture): llamadas al
sistema directas en Linux/FreeBSD, libSystem en macOS, kernel32/ntdll en
Windows e instalaciones bare-metal en destinos embebidos. Seleccionar `Tier.Aot`
no demuestra conformidad: persisten brechas en el entorno de ejecución y en el
enlazador, y el artefacto resultante requiere inspección.

## 4. `Tier.Gpu` — bajada a GPU {#4-tier-gpu-gpu-lowering}

El nivel GPU baja un subconjunto del bytecode VBC a MLIR para su ejecución en
GPU:

- **Arranque:** tiempo de compilación de MLIR.
- **Estado estacionario:** paralelo, vectorizado, nativo de GPU.
- **Casos de uso:** operaciones tensoriales, simulaciones paralelas, primitivas
  criptográficas que se benefician del paralelismo.

El nivel GPU admite un *subconjunto* de códigos de operación VBC. Los cogs
declarados como `Tier.Gpu` deben utilizar únicamente el subconjunto soportado;
las operaciones no soportadas se diagnostican en el momento de la bajada a GPU.

## 5. `Tier.Check` — solo interpretación abstracta {#5-tier-check-abstract-interpretation-only}

El nivel `Check` pasa el cog por interpretación abstracta sin emitir código.
Se utiliza para:

- Cogs de especificación cuya única función es documentar una interfaz.
- Cogs provisionales (*stubs*) a la espera de implementación.
- Andamiaje de pruebas cuyo comportamiento se comprueba estáticamente.

Un cog `Tier.Check` es admisible en tiempo de auditoría, pero no produce un
artefacto en tiempo de ejecución. Componerlo con un cog `Tier.Aot` sin un puente
dispara `AP-004`.

## 6. `Tier.MultiTier([...])` — destinos multinivel {#6-tier-multitier-multi-tier-targets}

Un cog que legítimamente apunta a múltiples niveles —por ejemplo, una
biblioteca matemática usada tanto en Nivel 0 (para evaluación en el REPL) como
en Nivel 1 (para producción)— declara `MultiTier([Tier.Interp, Tier.Aot])`. El
compilador verifica que el cuerpo del cog sea admisible en cada nivel listado.

Un cog con `MultiTier(...)` puede componerse con cogs en cualquiera de sus
niveles listados sin atributos de puente.

## 7. La comprobación de mezcla de niveles {#7-the-tier-mixing-check}

`AP-004 TierMixing` se dispara cuando un cog en el nivel T1 llama a un cog en
el nivel T2 (distinto) sin un atributo `@bridge_tier(...)` explícito:

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

@arch_module(at_tier: Tier.Interp)
module my_app.repl_helpers;

// En production.vr:
mount my_app.repl_helpers;
fn process(tx: Tx) -> ... {
    repl_helpers.dump(tx)              // <-- aquí se dispara AP-004
}
```

El diagnóstico identifica el punto de llamada entre niveles y sugiere una de
estas opciones:

1. Eliminar la llamada (el código de producción no debería depender de
   utilidades del REPL).
2. Añadir un atributo `@bridge_tier(from: Tier.Aot, to: Tier.Interp)` a la
   función receptora.
3. Promover el cog llamado a `Tier.MultiTier([Tier.Interp, Tier.Aot])`.

## 8. El atributo `@bridge_tier(...)` {#8-the-bridgetier-attribute}

Cuando una llamada entre niveles es intencional, el atributo de puente la hace
explícita y auditable:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Tx) -> ()
```

El puente:

- Levanta la prohibición arquitectónica para *esta función específica*.
- Inserta una transición de nivel en tiempo de ejecución en el punto de llamada
  (el invocador AOT invoca al intérprete para la función llamada).
- Añade un coste de frontera de rendimiento a la crónica de auditoría.

La crónica de auditoría registra cada puente de nivel para su revisión.

## 9. Interacción entre Tier y CVE Lifecycle {#9-tier-and-cve-lifecycle-interaction}

Un cog `Tier.Check` no puede declarar `Lifecycle.Theorem(...)`: sin emisión de
código, el eje E está ausente, y un `Theorem` requiere positividad en E. Un cog
así debe ser `Lifecycle.Definition` o `Lifecycle.Postulate(...)`.

La comprobación L4 de `verum audit --bundle` hace cumplir esto:

```text
warning[ATS-V-LIFECYCLE-TIER-MISMATCH]: lifecycle exceeds tier strength
  --> src/spec_only.vr:1:1
   |
 1 | @arch_module(
 2 |     at_tier:  Tier.Check,
 3 |     lifecycle: Lifecycle.Theorem("v1.0"),
 4 | )
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ Theorem requires
   |                                          executable code,
   |                                          but tier is Check.
   |
help: change lifecycle to Definition or Postulate, or
      change tier to Interp / Aot / Gpu.
```

## 10. Ortogonalidad entre Tier y Foundation {#10-tier-and-foundation-orthogonality}

`Tier` y [`Foundation`](./foundation.md) son ortogonales: cualquier combinación
es admisible:

| Foundation | Tier | Uso habitual |
|------------|------|--------------|
| ZfcTwoInacc | Aot | Código de producción |
| ZfcTwoInacc | Interp | Scripts de desarrollo |
| Hott | Check | Investigación solo de teoremas |
| Cic | Aot | Código de producción verificado en Coq |
| Cubical | Interp | REPL con evaluador cúbico |

Las tablas de compatibilidad para `Foundation` y `Tier` son independientes. Un
cog en `(Foundation.Hott, Tier.Aot)` está sujeto a las restricciones de
extracción AOT de HoTT (el fragmento constructivo admite extracción). El
contrato sin libc del entorno de ejecución AOT generado es un requisito
adicional de implementación y de artefacto; la verificación de tipos por sí sola
no demuestra que la salida enlazada lo cumpla.

## 11. Referencias cruzadas {#11-cross-references}

- [Primitiva Stratum](./stratum.md) — el estrato de admisibilidad lógica que
  participa en `AP-006 RegisterMixing`.
- [Primitiva Lifecycle](./lifecycle.md) — la taxonomía de 7 símbolos CVE que
  interactúa con `Tier`.
- [Primitiva Foundation](./foundation.md) — el perfil metateórico ortogonal a
  `Tier`.
- [Antipatrón AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Arquitectura → niveles de ejecución](../../architecture/runtime-tiers.md)
  — detalles a nivel de implementación de cada nivel.
- [Arquitectura → bytecode VBC](../../architecture/vbc-bytecode.md)
  — la IR compartida.
