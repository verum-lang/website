---
sidebar_position: 7
title: "Tier – Ausführungsplatzierung"
description: "Das Tier-Primitiv: Wo der Code eines Cogs ausgeführt wird (Interp, Aot, Gpu, Check, MultiTier). Tier-Abweichungen ohne explizite Brücken lösen AP-004 aus."
slug: "/de/docs/architecture-types/primitives/tier"
locale: "de"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "2ec516298c0110b1"
---

# Tier – Ausführungsplatzierung {#tier-execution-placement}

Ein **Tier** in ATS-V bezeichnet die Ausführungsplatzierung des Codes
eines Cogs: Wo führt die Laufzeitumgebung den Bytecode tatsächlich aus?
Verums Ausführungsmodell trägt mehrere Ausführungsstufen, die denselben
VBC-Bytecode (Verum Bytecode) teilen, sich aber in Kompilierung und
Dispatch unterscheiden:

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
- **Gpu** – GPU-zielgerichteter Code über MLIR-Lowering.
- **Check** – Nur abstrakte Interpretation; es wird kein Code emittiert.
- **MultiTier(...)** – Code, der gleichzeitig auf mehrere Stufen abzielt.

Ein Cog deklariert seine Stufe über `@arch_module(at_tier: Tier.Aot)`.
Abweichungen ohne explizite Brücke lösen
[`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004) aus.

:::note{title="Umbenennungs-Pin"}
Frühere Entwürfe nannten die reine Typprüfungs-Variante `TierCheck`.
Der kanonische Name lautet jetzt `Check` – passend zur Kernel-seitigen
Variante `verum_kernel::arch::Tier::Check` und zu dem, was der Parser
unter `arch_parse::parse_tier` akzeptiert. Bestehender Quelltext, der
`Tier.TierCheck` deklariert, schlägt mit `UnknownVariant{kind:"Tier",
value:"TierCheck"}` fehl und muss umbenannt werden. Siehe den
[kreuzseitigen Pin-Test](../cross-side-pin.md) für die
Angleichungsdisziplin.
:::

## 1. Die Landschaft der Ausführungsstufen {#1-the-execution-tier-landscape}

Verums Laufzeitumgebung besitzt drei primäre Ausführungspfade, die alle
denselben VBC-Bytecode teilen:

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
 Interp   Aot       Gpu        Check
 (Stufe 0) (Stufe 1) (Stufe 1g) (keine Ausf.)
```

Der Bytecode ist derselbe; der Dispatch unterscheidet sich. Die
Korrektheit ist über alle Pfade hinweg identisch – eine Funktion, die
`42` zurückgibt, gibt unabhängig von der Stufe `42` zurück –, doch
Leistung, Startzeit und Speichereigenschaften unterscheiden sich
erheblich.

## 2. `Tier.Interp` – der Interpreter {#2-tier-interp-the-interpreter}

Der Stufe-0-Interpreter führt VBC-Bytecode direkt aus:

- **Start:** sofort – kein Kompilierungsschritt.
- **Dauerleistung:** ~10–30 % von nativem Code (typischer Interpreter).
- **Anwendungsfälle:** Entwicklungsiteration, REPL, Skripte, Hot-Reload.

Von Cogs, die als `Tier.Interp` deklariert sind, wird *erwartet*, dass
sie über den Interpreter ausgeführt werden. Sie können dennoch unter AOT
kompiliert werden (der Bytecode ist derselbe), aber die architektonische
Absicht des Cogs ist die interpretierte Ausführung.

## 3. `Tier.Aot` – der AOT-Compiler {#3-tier-aot-the-aot-compiler}

Der Stufe-1-Pfad senkt VBC-Bytecode auf LLVM-IR ab und emittiert ein
natives Binary:

- **Start:** LLVM-Kompilierungszeit (Sekunden bis Minuten bei großen
  Projekten); inkrementelle Kompilierung amortisiert dies.
- **Dauerleistung:** Parität mit nativem C (die 1×-Messlatte).
- **Anwendungsfälle:** Produktions-Binaries, langlebige Dienste,
  leistungskritischer Code.

Cogs mit der Deklaration `Tier.Aot` sind der Standard für Produktivcode.
Die AOT-Laufzeit muss den [Vertrag ohne libc](/de/docs/architecture/no-libc-architecture)
einhalten: direkte Syscalls unter Linux/FreeBSD, `libSystem` unter macOS,
`kernel32`/`ntdll` unter Windows und Bare-Metal-Einrichtungen auf
Embedded-Zielen. Die Wahl von `Tier.Aot` beweist keine Konformität:
Laufzeit- und Linker-Lücken bestehen fort, und das erzeugte Artefakt
muss geprüft werden.

## 4. `Tier.Gpu` – GPU-Lowering {#4-tier-gpu-gpu-lowering}

Die GPU-Stufe senkt eine Teilmenge des VBC-Bytecodes auf MLIR für die
GPU-Ausführung ab:

- **Start:** MLIR-Kompilierungszeit.
- **Dauerleistung:** parallel, vektorisiert, GPU-nativ.
- **Anwendungsfälle:** Tensoroperationen, parallele Simulationen,
  kryptographische Primitive, die von Parallelität profitieren.

Die GPU-Stufe unterstützt eine *Teilmenge* der VBC-Opcodes. Cogs mit
`Tier.Gpu` dürfen ausschließlich die unterstützte Teilmenge verwenden;
nicht unterstützte Operationen werden beim GPU-Lowering diagnostiziert.

## 5. `Tier.Check` – nur abstrakte Interpretation {#5-tier-check-abstract-interpretation-only}

Die Check-Stufe führt das Cog durch die abstrakte Interpretation, ohne
Code zu emittieren. Eingesetzt für:

- Spezifikations-Cogs, deren einzige Rolle darin besteht, eine
  Schnittstelle zu dokumentieren.
- Stub-Cogs, die auf ihre Implementierung warten.
- Testgerüste, deren Verhalten statisch geprüft wird.

Ein `Tier.Check`-Cog ist zur Audit-Zeit zulässig, erzeugt jedoch kein
Laufzeitartefakt. Die Komposition mit einem `Tier.Aot`-Cog ohne Brücke
löst `AP-004` aus.

## 6. `Tier.MultiTier([...])` – Mehrstufen-Ziele {#6-tier-multitier-multi-tier-targets}

Ein Cog, das legitimerweise auf mehrere Stufen abzielt – etwa eine
Mathematikbibliothek, die sowohl auf Stufe 0 (für die REPL-Auswertung)
als auch auf Stufe 1 (für die Produktion) genutzt wird –, deklariert
`MultiTier([Tier.Interp, Tier.Aot])`. Der Compiler verifiziert, dass
der Rumpf des Cogs unter jeder aufgeführten Stufe zulässig ist.

Ein Cog mit `MultiTier(...)` darf ohne Brücken-Attribute mit Cogs auf
jeder seiner aufgeführten Stufen komponiert werden.

## 7. Die Stufenmischungs-Prüfung {#7-the-tier-mixing-check}

`AP-004 TierMixing` wird ausgelöst, wenn ein Cog auf Stufe `T1` ein Cog
auf einer (anderen) Stufe `T2` ohne explizites Attribut
`@bridge_tier(...)` aufruft:

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

@arch_module(at_tier: Tier.Interp)
module my_app.repl_helpers;

// In production.vr:
mount my_app.repl_helpers;
fn process(tx: Tx) -> ... {
    repl_helpers.dump(tx)              // <-- AP-004 hier
}
```

Die Diagnose identifiziert die stufenübergreifende Aufrufstelle und
schlägt eine der folgenden Möglichkeiten vor:

1. Den Aufruf entfernen (Produktivcode sollte nicht von REPL-Helfern
   abhängen).
2. Der empfangenden Funktion ein Attribut
   `@bridge_tier(from: Tier.Aot, to: Tier.Interp)` hinzufügen.
3. Das aufgerufene Cog auf `Tier.MultiTier([Tier.Interp, Tier.Aot])`
   hochzustufen.

## 8. Das Attribut `@bridge_tier(...)` {#8-the-bridgetier-attribute}

Wenn ein stufenübergreifender Aufruf beabsichtigt ist, macht das
Brücken-Attribut ihn tragend:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Tx) -> ()
```

Die Brücke:

- Hebt das architektonische Verbot für *genau diese Funktion* auf.
- Fügt an der Aufrufstelle einen Laufzeit-Stufenübergang ein (der
  AOT-Aufrufer ruft den Interpreter für die aufgerufene Funktion auf).
- Fügt der Audit-Chronik einen Leistungsgrenz-Kostenposten hinzu.

Die Audit-Chronik zeichnet jede Stufenbrücke zur Überprüfung auf.

## 9. Wechselwirkung zwischen Tier und CVE-Lifecycle {#9-tier-and-cve-lifecycle-interaction}

Ein `Tier.Check`-Cog kann nicht `Lifecycle.Theorem(...)` deklarieren –
ohne Code-Emission fehlt die E-Achse, und ein Theorem erfordert
E-positiv. Ein solches Cog muss `Lifecycle.Definition` oder
`Lifecycle.Postulate(...)` sein.

Die Prüfung `verum audit --bundle` L4 erzwingt dies:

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

## 10. Orthogonalität von Tier und Foundation {#10-tier-and-foundation-orthogonality}

Tier und [Foundation](./foundation.md) sind orthogonal – jede Kombination
ist zulässig:

| Foundation | Tier | Typische Verwendung |
|------------|------|-------------|
| ZfcTwoInacc | Aot | Produktivcode |
| ZfcTwoInacc | Interp | Entwicklungsskripte |
| Hott | Check | Reine Theorem-Forschung |
| Cic | Aot | Coq-verifizierter Produktivcode |
| Cubical | Interp | Cubical-Evaluator-REPL |

Die Kompatibilitätstabellen für Foundation und Tier sind unabhängig. Ein
Cog bei `(Foundation.Hott, Tier.Aot)` unterliegt den AOT-Extraktionsbeschränkungen
von HoTT (das konstruktive Fragment unterstützt Extraktion). Der
Zero-libc-Vertrag der erzeugten AOT-Laufzeit ist eine zusätzliche
Implementierungs- und Artefaktanforderung; Typprüfung allein beweist
nicht, dass die gelinkte Ausgabe ihn erfüllt.

## 11. Querverweise {#11-cross-references}

- [Stratum-Primitiv](./stratum.md) – das logische Zulässigkeitsstratum,
  das an `AP-006 RegisterMixing` beteiligt ist.
- [Lifecycle-Primitiv](./lifecycle.md) – die CVE-7-Symbol-Taxonomie,
  die mit Tier interagiert.
- [Foundation-Primitiv](./foundation.md) – das zu Tier orthogonale
  metatheoretische Profil.
- [Anti-Pattern AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Architektur → Laufzeitstufen](../../architecture/runtime-tiers.md)
  – implementierungsnahe Details zu jeder Stufe.
- [Architektur → VBC-Bytecode](../../architecture/vbc-bytecode.md)
  – die gemeinsame IR.
