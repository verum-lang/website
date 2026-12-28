---
sidebar_position: 7
title: "Tier – Ausführungsplatzierung"
description: "Das Tier-Primitiv: Wo der Code eines Cogs ausgeführt wird (Interp, Aot, Gpu, Check, MultiTier). Tier-Abweichungen ohne explizite Brücken lösen AP-004 aus."
slug: "/de/docs/architecture-types/primitives/tier"
locale: "de"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier – Ausführungsplatzierung {#tier-execution-placement}

Ein **Tier** in ATS-V bezeichnet die Ausführungsplatzierung des Codes
eines Cogs: Wo führt die Laufzeitumgebung den Bytecode tatsächlich aus?
Verums Ausführungsmodell trägt mehrere Ausführungsstufen, die VBC-Bytecode
als kanonische IR teilen, sich aber in Kompilierung und Dispatch
unterscheiden:

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

Fünf Varianten:

- **Interp** – Stufe-0-Interpreter. Sofortiger Start, keine Kompilierung.
- **Aot** – Natives Stufe-1-Ahead-of-Time-Binary über LLVM.
- **Gpu** – GPU-zielgerichtete Kompilierung über das GPU-Lowering-Backend.
- **Check** – Nur Typprüfung und statische Analyse; es wird kein ausführbarer Code emittiert.
- **MultiTier(...)** – Code, der gleichzeitig auf mehrere aufgeführte Stufen abzielt.

Ein Cog deklariert seine Stufe über `@arch_module(at_tier: Tier.Aot)`.
Inkompatible Stufenkompositionen und stufenübergreifende Aufrufe lösen
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004) aus.

:::note{title="Kreuzseitige Angleichung"}
Die reine Prüfvariante wird sowohl in `core.architecture.types.Tier` als
auch in `verum_kernel::arch::Tier::Check` als `Tier.Check` geschrieben und
von `verum_kernel::arch_parse::parse_tier` geparst. Jeder nicht erkannte Variantenname
schlägt beim Parsen mit `ArchParseError.UnknownVariant` fehl. Siehe den
[kreuzseitigen Pin-Test](../cross-side-pin.md) für die
Angleichungsdisziplin.
:::

## 1. Die Landschaft der Ausführungsstufen {#1-the-execution-tier-landscape}

Verums Laufzeitpfade teilen VBC-Bytecode als kanonische
Zwischendarstellung:

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (canonical IR)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (Stufe 0) (Stufe 1) (GPU)      (keine Ausf.)
```

Die Bytecode-Darstellung wird gemeinsam genutzt, während sich Dispatch,
Startlatenz und Laufzeiteigenschaften je nach Backend unterscheiden. Siehe
[Laufzeitstufen und Profile](../../architecture/runtime-tiers.md) für
aktuelle Ausführungsgrenzen der Backends und bekannte Paritätslücken
zwischen Interpreter und AOT.

## 2. `Tier.Interp` – der Interpreter {#2-tier-interp-the-interpreter}

Der Stufe-0-Interpreter führt VBC-Bytecode direkt aus:

- **Start:** sofort, ohne LLVM-Kompilierungsschritt.
- **Dauerleistung:** Interpreter-Durchsatz, geeignet für interaktive Arbeit.
- **Anwendungsfälle:** Entwicklungsiteration, REPL, Skripte und schnelle
  Feedback-Schleifen.

Cogs, die als `Tier.Interp` deklariert sind, weisen die interpretierte
Ausführung als ihre architektonische Platzierung aus.

## 3. `Tier.Aot` – der AOT-Compiler {#3-tier-aot-the-aot-compiler}

Der Stufe-1-Pfad senkt VBC-Bytecode auf LLVM-IR ab und emittiert ein
natives Binary:

- **Start:** Ahead-of-Time-Kompilierung mit LLVM, amortisiert durch
  inkrementelle Builds.
- **Dauerleistung:** Paritätsziel mit nativem C (die 1×-Messlatte).
- **Anwendungsfälle:** Produktions-Binaries, langlebige Dienste und
  leistungskritischer Code.

Nicht annotierte Cogs verwenden standardmäßig
`Tier.MultiTier([Tier.Interp, Tier.Aot])` (entsprechend
`shape_default_for_unannotated()`), während Produktionsmodule, die niemals
auf interpretierte Ausführung zurückfallen dürfen, `Tier.Aot` explizit
festlegen. Die AOT-Laufzeit muss den
[Vertrag ohne libc](/de/docs/architecture/no-libc-architecture) einhalten:
direkte Syscalls unter Linux/FreeBSD, `libSystem` unter macOS,
`kernel32`/`ntdll` unter Windows und Bare-Metal-Einrichtungen auf
Embedded-Zielen. Die Wahl von `Tier.Aot` beweist für sich genommen keine
Konformität: Laufzeit- und Linker-Lücken bestehen fort, und das erzeugte
Artefakt muss geprüft werden.

## 4. `Tier.Gpu` – GPU-Lowering {#4-tier-gpu-gpu-lowering}

Die GPU-Stufe bezeichnet die GPU-zielgerichtete Kompilierung und
Ausführung:

- **Start:** Kompilierungszeit des GPU-Backends.
- **Dauerleistung:** parallele, vektorisierte, GPU-native Ausführung.
- **Anwendungsfälle:** Tensoroperationen, parallele Simulationen und
  datenparallele Arbeitslasten.

Die GPU-Stufe unterstützt eine Teilmenge der VBC-Operationen. Im
Stufe-0-Interpreter fungieren `GpuSubOpcode::Launch` und
`GpuSubOpcode::LaunchCooperative` als CPU-Fallback-Stubs, die `0`
zurückgeben, `GpuSubOpcode::LaunchMultiDevice` führt einen
CPU-Thread-Simulator aus und unbekannte GPU-Sub-Opcodes geben
`NotImplemented` zurück; native GPU-Arbeitslasten werden über den
AOT-/GPU-Backend-Pfad kompiliert (`verum run --aot --gpu` oder
`verum build`).

## 5. `Tier.Check` – nur abstrakte Interpretation {#5-tier-check-abstract-interpretation-only}

Die Check-Stufe prüft das Cog statisch, ohne ausführbaren Code zu
emittieren. Eingesetzt für:

- Spezifikations-Cogs, deren Rolle darin besteht, eine Schnittstelle oder
  Theorie zu dokumentieren.
- Stub-Cogs, die auf ihre Laufzeitimplementierung warten.
- Statisches Verifikationsgerüst, das zur Laufzeit nie ausgeführt wird.

Ein `Tier.Check`-Cog ist zur Prüf- und Audit-Zeit zulässig, erzeugt jedoch
kein Laufzeitartefakt. Da `tier_compatible_with(Tier.Check, other)` für
jede ausführbare Stufe (`Interp`, `Aot`, `Gpu`) `false` zurückgibt, löst
die Komposition eines `Tier.Check`-Cogs mit einem ausführbaren Cog
`AP-004` aus.

## 6. `Tier.MultiTier([...])` – Mehrstufen-Ziele {#6-tier-multitier-multi-tier-targets}

Ein Cog, das legitimerweise auf mehrere Stufen abzielt – etwa eine
Mathematikbibliothek, die sowohl auf Stufe 0 (für die REPL-Auswertung)
als auch auf Stufe 1 (für die Produktion) genutzt wird –, deklariert
`Tier.MultiTier([Tier.Interp, Tier.Aot])`.

Unter `tier_compatible_with` (und im Kernel
`verum_kernel::arch::Tier::compatible_with`)
komponiert ein `MultiTier`-Cog direkt mit jedem Cog, dessen Stufe in
seiner zulässigen Liste vorkommt, ohne `AP-004` auszulösen. Wenn zwei
`MultiTier`-Shapes unter `A ⊗ B` komponieren, werden ihre zulässigen
Stufenlisten geschnitten.

## 7. Die Stufenmischungs-Prüfung {#7-the-tier-mixing-check}

`AP-004 TierMixing` (`ATS-V-AP-004`) wird ausgelöst, wenn ein Cog auf
Stufe `T1` von einem Cog auf einer inkompatiblen Stufe `T2` abhängt oder
mit ihm komponiert (das heißt `!tier_compatible_with(T1, T2)`):

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // löst AP-004 aus, wenn repl_helpers Tier.Interp ist
}
```

Wenn `AP-004` ausgelöst wird, beheben Sie die Abweichung durch:

1. Entfernen der stufenübergreifenden Abhängigkeit (Produktivcode sollte
   nicht von reinen Interpreter-Helfern abhängen).
2. Hochstufen des aufgerufenen Cogs auf
   `Tier.MultiTier([Tier.Interp, Tier.Aot])`, wenn beide Stufen
   tatsächlich unterstützt werden.
3. Dokumentieren einer expliziten Brückengrenze mit `@bridge_tier(...)`
   (siehe §8 unten zur aktuellen Compiler-Verdrahtung).

## 8. Das Attribut `@bridge_tier(...)` {#8-the-bridgetier-attribute}

Wenn eine stufenübergreifende Grenze beabsichtigt ist, erkennt Verum das
typisierte Attribut `@bridge_tier(from: ..., to: ...)`:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

Der Attribut-Parser (`verum_kernel::arch_parse::parse_bridge_tier`)
validiert beide erforderlichen benannten Argumente (`from` und `to`) gegen
`Tier` und erzeugt einen `verum_kernel::arch::BridgeTier`-Wert (derzeit
in Kernel-Unit-Tests geprüft, noch ohne Aufrufer im Compiler oder CLI).

:::caution{title="Aktuelle Einschränkung"}
`parse_bridge_tier` ist noch nicht in den Compiler- oder CLI-Treiber
verdrahtet, der Compiler synthetisiert an der Aufrufstelle nicht
automatisch einen Laufzeit-Übergangsthunk von AOT zum Interpreter, und
`check_tier_mixing` prüft `verum_kernel::arch::Tier::compatible_with`
über deklarierte Modul-Shapes und aufgelöste Peer-`callee_tiers`, ohne
`@bridge_tier(...)` heranzuziehen. Für Code, der zwischen Interpreter- und
nativen Builds geteilt wird, sollte
`Tier.MultiTier([Tier.Interp, Tier.Aot])` bevorzugt werden.
:::

## 9. Wechselwirkung zwischen Tier und CVE-Lifecycle {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` emittiert keinen ausführbaren Code, während
`Lifecycle.Theorem(...)` sich zu vollständigem CVE+-Abschluss über alle
drei Achsen verpflichtet – Konstruktiv (`C`), Verifizierbar (`V`) und
Ausführbar (`E`).

Zwei unabhängige Prüfungen erzwingen diese Grenze:

- **`AP-004 TierMixing`:** `Tier.Check` ist mit `Tier.Interp`, `Tier.Aot`
  und `Tier.Gpu` inkompatibel, was verhindert, dass ein reines
  Prüf-Spezifikationsmodul stillschweigend in eine ausführbare Komposition
  eingeht.
- **`AP-010 CveIncomplete` (`check_theorem_cve_required_v`):** Jedes Cog,
  das `Lifecycle.Theorem(...)` deklariert, muss unabhängig vom
  `strict`-Flag alle drei CVE-Achsen (`constructive`,
  `verifiable_strategy` und `executable`) angeben.

Ein reines Prüf-Spezifikationsmodul ohne ausführbares Artefakt verwendet
daher `Lifecycle.Definition` oder `Lifecycle.Postulate(...)`:

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Orthogonalität von Tier und Foundation {#10-tier-and-foundation-orthogonality}

Tier und [Foundation](./foundation.md) sind orthogonal – jede Kombination
ist zulässig:

| Foundation | Tier | Typische Verwendung |
|------------|------|---------------------|
| ZfcTwoInacc | Aot | Produktivcode |
| ZfcTwoInacc | Interp | Entwicklungsskripte |
| Hott | Check | Reine Theorem-Forschung |
| Cic | Aot | Verifizierter Produktivcode |
| Cubical | Interp | Cubical-Evaluator-REPL |

Die Kompatibilitätstabellen für Foundation und Tier sind unabhängig. Ein
Cog bei `(Foundation.Hott, Tier.Aot)` unterliegt den
AOT-Extraktionsbeschränkungen von HoTT (das konstruktive Fragment
unterstützt Extraktion). Der Vertrag ohne libc der erzeugten AOT-Laufzeit
ist eine zusätzliche Implementierungs- und Artefaktanforderung; Typprüfung
allein beweist nicht, dass die gelinkte Ausgabe ihn erfüllt.

## 11. Querverweise {#11-cross-references}

- [Stratum-Primitiv](./stratum.md) – das logische Zulässigkeitsstratum,
  das durch `AP-011 AbsoluteBoundaryAttempt` (und
  `CorpusInvariant.NoLAbsClaim`) durchgesetzt wird.
- [Lifecycle-Primitiv](./lifecycle.md) – die CVE-7-Symbol-Taxonomie,
  die mit Tier interagiert.
- [Foundation-Primitiv](./foundation.md) – das zu Tier orthogonale
  metatheoretische Profil.
- [Anti-Pattern AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Architektur → Laufzeitstufen](../../architecture/runtime-tiers.md)
  – implementierungsnahe Details zu jeder Stufe.
- [Architektur → VBC-Bytecode](../../architecture/vbc-bytecode.md)
  – die gemeinsame IR.
