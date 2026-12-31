---
sidebar_position: 5
title: intrinsics
description: "Compiler-Intrinsics — Arithmetik, Bitoperationen, Gleitkomma, Speicher, atomare Operationen, Tensoren, GPU, Laufzeit und Low-Level-Hardwareoperationen."
status: partial
status_detail: "Interpreter- und native Konformitätsabdeckung umfasst arithmetic-, bitwise-, conversion-, float-, memory-, atomic-, control-, type_info-, simd-, tensor- und gpu-Intrinsics, mit dokumentierten Tier-1-AOT-Lücken pro Submodul in INVENTORY.md."
locale: "de"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/de/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Compiler-Intrinsics {#core-intrinsics-compiler-intrinsics}

Die vom Compiler bereitgestellte Brücke zwischen Verum-Code und CPU-/Laufzeitoperationen.
Höherwertige Stdlib-Module kapseln diese mit sicheren APIs; diese Seite listet die
rohe Oberfläche für Laufzeitautoren, Treiberentwickler und Mikrooptimierungsspezialisten auf.

## High-Level-Stdlib-APIs bevorzugen {#prefer-high-level-apis}

Der Großteil des Anwendungscodes sollte die sicheren High-Level-Wrapper einbinden, statt `core.intrinsics.*` direkt aufzurufen:

| Intrinsic-Bereich | Stattdessen dieses High-Level-Modul verwenden |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | Eigene Methoden auf `Int`, `Float`, `UInt*`, `Int*` in [`core.base`](./base) |
| `float` (elementare Trigonometrie, exp, sqrt, Rundung) | [`core.math`](./math) |
| `atomic` (Loads, Stores, CAS, Barrieren) | `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` in [`core.sync`](./sync) |
| `memory` (Allokation, Kopie, uninit) | `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` in [`core.base`](./base) und [`core.mem`](./mem) |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd), `core.math.tensor` und [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) und [`core.runtime`](./runtime) |

## Eine Intrinsic-Gruppe wählen {#choosing-an-intrinsic-group}

Verwenden Sie diese Entscheidungstabelle, wenn Sie Low-Level-Primitive für Laufzeit, Allokator oder Kernel implementieren, die sich nicht über höherwertige Standardbibliotheks-Wrapper ausdrücken lassen:

| Aufgabe | Intrinsic-Submodul | Ring | Hinweise |
| --- | --- | --- | --- |
| Geprüfte, umlaufende, sättigende oder erweiternde Ganzzahlarithmetik | `core.intrinsics.arithmetic` | Ring 0 | Breitengenaue Primitive als Grundlage der eigenen `Int`/`UInt*`-Operationen |
| Shifts, Rotationen, Funnel-Shifts, `clz`/`ctz`/`popcnt`, Byte-Swaps | `core.intrinsics.bitwise` | Ring 0 | Deterministisch über Tier 0 und Tier 1 hinweg |
| IEEE-754-Rundung, FMA/FMS, Klassifizierung, Bit-Neuinterpretation | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | Für portable skalare Mathematik `core.math` bevorzugen |
| Lockfreie Loads, Stores, CAS, RMW-Operationen, Speicher-/Compiler-Barrieren | `core.intrinsics.atomic` | Ring 0 | `core.sync` bevorzugen (`AtomicInt`, `AtomicBool`, `AtomicPtr`) |
| Rohzeiger-Kopien, `uninit`/`zeroed`, volatile Blöcke, rohe Slice-Operationen | `core.intrinsics.memory` | Ring 0 | Layout-Zeugen bewahren; sichere Wrapper in `core.mem` bevorzugen |
| Compilezeit-Typlayout (`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | Deklarationsgebundene Layout-Eigenschaften |
| Sprungvorhersage-Hinweise, Traps, `catch_unwind`, Zielmetadaten, `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | OS-RNG und Unwind-Grenzen |
| Vektor-Lanes, opake Tensor-Operationen sowie GPU-Geräte-/Stream-Kernel | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | `core.simd` und `core.math.tensor` bevorzugen |
| Direkte Laufzeit-ABI-Hooks (Async, CBGR, Rohspeicher, Sync, TLS, Scripting) | `core.intrinsics.runtime.*` | Ring 0 | Interne Laufzeitgrenze; `core.async`/`core.runtime`/`core.sys` verwenden |
| Architekturspezifische Register, CPU-Features, Kernel- und MMIO-Operationen | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64` und `kernel` sind `@llvm_only`; `mmio` läuft auf beiden Stufen |

## Schnellstart {#quick-start}

Rufen Sie geprüfte Arithmetik, breitengenaue Bitzählung und deklarationsgebundene Typ-Layouteigenschaften direkt auf:

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### Ring-Schichtung: Ring 0 vs. Ring 1 {#ring-layering-ring-0-vs-ring-1}

| Teilbaum | Ring | Begründung |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Ring 0 (`primitive`, kohäsiv)** | Zentrale vom Compiler erkannte Primitive in gegenseitiger Abhängigkeit mit `core.base` (`Maybe`, `Result`) und `core.types`. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Ring 1 (`platform`, kohäsiv)** | Die Hardware-Feature-Abfrage (`lowlevel.aarch64`) liest `core.sys.linux.auxv`, und `core.sys` baut direkt auf diesen Intrinsics auf. |

| Kategorie | Modul / Dateien | Rolle |
|---|---|---|
| [Arithmetik](#arithmetic) | `arithmetic.vr` | Geprüfte, umlaufende, sättigende, überlaufmeldende und erweiternde Ganzzahl-/numerische Arithmetik |
| [Bitoperationen](#bitwise) | `bitwise.vr` | Bitmanipulation, Shifts, Rotationen, Funnel-Shifts, Population-/Null-Zählung, Byte-/Bit-Swaps |
| [Gleitkomma](#float) | `float.vr` | Elementare Mathematik, Rundung, FMA/FMS, IEEE-754-Klassifizierung und Bit-Neuinterpretation |
| [Atomare Operationen](#atomic) | `atomic.vr` | Generische und breitentypisierte atomare Loads, Stores, CAS, RMW-Operationen sowie Speicher-/Compiler-Barrieren |
| [Speicher](#memory) | `memory.vr` | Block-/typisierte Kopien, Rohzeiger, Slices, `uninit`/`zeroed`, `list_storage_move`, volatile Blöcke |
| [Typinformationen](#type-info) | `type_info.vr` | Compilezeit-Layouteigenschaften (`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [Konvertierung](#conversion) | `conversion.vr` | Numerische Casts, `bitcast`, Endian-Byte-Konvertierungen, IEEE-754-Bit-Codecs |
| [Steuerung](#control) | `control.vr` | Sprungvorhersage-Hinweise (`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, OS-RNG |
| [Plattform](#platform) | `platform.vr` | Zielabfragen (`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | Lane-basiertes Splat, Extract/Insert, Shuffle, Arithmetik, Reduktionen, Masken |
| [Tensor](#tensor) | `tensor.vr` | Tensor-Erzeugung über opake Handles, Form, lineare Algebra, Reduktionen, Faltungen, Normalisierung |
| [GPU](#gpu) | `gpu.vr` | Geräteverwaltung, Allokation, Transfers, Streams, Events, Graph-Aufzeichnung, Kernel-Start |
| [Laufzeit](#runtime) | `runtime/*.vr` | Laufzeit-ABI für Async-Ops, CBGR, I/O-Engine, Rohspeicher, OS-Syscalls, Scripting, Sync, Text, Tier, Zeit, TLS |
| [Low-Level](#low-level) | `lowlevel/*.vr` | Ring-1-architekturspezifische Hardware-Intrinsics (`x86_64`, `aarch64`, `kernel`, `mmio`) |

Annotationen, denen Sie bei Intrinsic-Deklarationen begegnen werden:
- `@intrinsic("…")` — bindet eine Deklaration an einen registrierten VBC-Intrinsic-Schlüssel.
- `@llvm_only` — nur bei Absenkung nach LLVM verfügbar (nicht im VBC-Interpreter).
- `@inline(always)` — der Compiler wird immer inlinen.
- `@target_feature(enable = "…")` — erfordert ein bestimmtes Ziel-CPU-Feature.

---

## Nicht registrierte Intrinsic-Schlüssel {#unimplemented-intrinsic-keys}

Eine mit einem nicht registrierten `@intrinsic`-Schlüssel deklarierte Funktion
schlägt sicher geschlossen fehl (fail-closed): Beim Kompilieren von
Benutzercode warnt der Compiler vor dem unbekannten Schlüssel, und der Aufruf
löst zur Laufzeit einen Trap aus, der den fehlenden Schlüssel nennt, statt
einen Platzhalterwert zurückzugeben.

Alle in `core/` deklarierten Intrinsic-Schlüssel im Namensraum `verum.*`
(`verum.io.write_stderr`, `verum.process.exit` und `verum.x25519.scalar_mult`)
sind in der VBC-Registry registriert; es verbleiben null unimplementierte
`verum.*`-Schlüssel in der Standardbibliothek. Kryptografische Primitive
(SHA-2, SHA-3/SHAKE, BLAKE3, Ed25519, NIST P-256 sowie Post-Quanten-Verfahren),
TLS 1.3, QUIC, HTTP/3, deterministische IEEE-754-Gleitkommaoperationen
(`core.math.ieee754_deterministic`), SPIFFE-Identität, Kubernetes sowie die
Secret-Store-Clients (`core.security.secrets`) sind in reinem Verum auf Basis
registrierter VBC-Primitive implementiert, nicht als unimplementierte
Host-Intrinsics.

Sprach- und Standardbibliotheks-Primitive werden direkt als registrierte
VBC-Intrinsics implementiert und vom Interpreter sowie dem nativen
LLVM-Backend abgesenkt, ohne projektseitig verfasste C/C++-Shims. Zielauswahl
und Stufenbeschränkungen gelten (beispielsweise stehen
`@llvm_only`-Hardware-Intrinsics im VBC-Interpreter nicht zur Verfügung). Die
[CLI-Werkzeuge](/de/docs/tooling/cli) geben zielspezifische
Intrinsic-Diagnosen für den jeweiligen Build aus.

## Konformitätsstatus nach Submodul {#conformance-status-by-submodule}

Statusangaben folgen der [Statuskonvention](./status-convention.md), mit
Konformitätssuiten unter `core-tests/intrinsics/<module>/`.

| Submodul | Status | Konformitätssuite & Hinweise |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — generische geprüfte (`checked`) und sättigende (`saturating`) Ganzzahloperationen beachten deklarierte Operandenbreiten; andere Operationsfamilien erfordern eine gesonderte Validierung. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — grundlegende Shifts, Rotationen, Bitzählungen und Swaps sind abgedeckt; Teilmengen-Regressionen bleiben erfasst. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — elementare Mathematik, Rundung (`roundeven`/`rint`/`nearbyint` über `RoundEvenF64`), Extrema (`minimum`/`maximum`) und Klassifizierungshelfer sind auf beiden Stufen abgedeckt; polymorphe Gleitkommanegation (`fneg`/`fms`) bleibt in der AOT-Absenkung eingeschränkt. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — Operationen auf Wertebene und Rohzeiger-Brücke; `uninit<T>()` und `zeroed<T>()` bewahren deklarierte Speicherlayout-Metadaten (`InitMemory`) über generische Instanziierung auf beiden Stufen hinweg. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — die Interpreter-Suite prüft Load/Store/RMW/CAS/Barrieren; AOT-Behandlung von `(observed, succeeded)`-Tupeln bei Compare-and-Swap sowie `List`-gestützter Rohzeiger-Speicher bleiben teilweise. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — Typeigenschaften bewahren Deklarationszeugen in beiden Stufen; `needs_drop<T>()` liest den deklarierten Destruktionsplan und lehnt unvollständige Zeugen ab. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — siehe [Einschränkungen bei der Byte-Konvertierung](#byte-conversion-limitations); Float32-Bit-Neuinterpretation hat ebenfalls eine AOT-Einschränkung. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — Sprungvorhersagen, No-Ops und OS-Zufallshelfer bestehen im Interpreter; `catch_unwind`-Panic-Payload-Wiederherstellung und generisches `expect<T>`-Entpacken in der Arithmetik bleiben eingeschränkt. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — Zielmetadaten, atomare Fähigkeiten, CPU-Feature-Abfragen, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — der Interpreter führt vollständige CPU-Kernel aus; AOT senkt die Kerngruppe ab und trapt explizit bei nicht unterstützten Operationen. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` senkt derzeit auf einspurigen skalaren Fallback ab; `gpu` fehlt eine vollständige Backend-Konformität. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` funktioniert auf beiden Stufen; `x86_64`, `aarch64` und `kernel` sind privilegiert/`@llvm_only` und im Interpreter nicht verfügbar. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — Laufzeitbrücken-Suiten für Stufenabfragen, Uhren, Rohspeicher, CBGR, Futex/Spinlock/Fences/WaitGroup und TLS-Slots bestehen im Interpreter. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — die Low-Level-Laufzeitbrücke für UTF-8 und Textkodierung besteht Unit-/Property-Suiten im Interpreter; ausgewählte Integrationspfade bleiben teilweise. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — Low-Level-Intrinsic-Brücken für I/O-Engine und OS-Syscalls bleiben unverifiziert. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — der Interpreter deckt Ergebnisklassifizierung, `last_error_kind`, Globals, Sandbox-Fuel und `List`-Marshaling ab; AOT ohne Compiler-Hook meldet Fehlerart `4`. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — rohe ABI-Deklarationen; bevorzugen Sie typisierte Wrapper in `core.async` und `core.sys`. |
| `mod`-Umbrellas | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — bevorzugen Sie explizite Re-Export-Listen gegenüber Wildcard-Brace-Mounts. |

Offene übergreifende Einschränkungen: Rohzeiger-Dereferenzierung unter
Tier-0-Prüfungen, nichtdeterministische Auflösung von Wildcard-Umbrella-Mounts,
ausgewählte vorkompilierte generische Intrinsic-Rümpfe außerhalb der
Arithmetik-Suite, Konvertierung bloßer `Int`-Literale in `USize`/`ISize`-Parameter
vorkompilierter freier Funktionen, Fallback-Zweigwahl von `@cfg` auf
`const`-Elementen sowie Zustandsisolation zwischen Tests bei stark
nebenläufigen Interpreter-Testläufen.

---

## Arithmetik {#arithmetic}

Generische Arithmetik über unbeschränktem `<T>` oder `<T: Integer>`. Mehrere Varianten decken
geprüfte (`checked`), umlaufende (`wrapping`), sättigende (`saturating`) und überlaufmeldende (`overflowing`) Semantik ab.

Bei Ganzzahl-Argumenten desselben Typs liefern `checked_add`, `checked_sub`
und `checked_mul` `None`, falls das exakte Ergebnis außerhalb des Wertebereichs dieses
Typs liegt. Die entsprechenden `saturating_add`, `saturating_sub` und
`saturating_mul` begrenzen das Ergebnis auf die nächstgelegene Schranke. Beispielsweise
ergibt die Addition von 250 und 10 als `UInt8` `None` bei geprüfter Addition und
255 bei sättigender Addition. Mit `Int64`-Operanden liefern dieselben Aufrufe
`Some(260)` und 260.

```verum
// Basisoperationen
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Geprüft — liefern Maybe<T>; None bei Überlauf
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// Überlaufmeldend — liefern (Ergebnis, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// Umlaufend (Wrapping) — modulare Arithmetik, kein Überlauf
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// Sättigend (Saturating) — Begrenzung auf T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// Vergleich
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Breite Arithmetik
widening_mul<T: Integer>(a, b) -> (T, T)          // low, high
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Hilfsfunktionen
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` liefert die untere und obere Hälfte des vorzeichenlosen Produkts bei der
deklarierten Ganzzahlbreite. `widening_mul_signed` interpretiert beide Operanden als
vorzeichenbehaftete Zweierkomplementwerte dieser Breite. `carrying_add` und
`borrowing_sub` liefern einen vorzeichenlosen Übertrag (Carry) bzw. ein Borrow bei derselben Breite, auch
wenn die Argumente einen vorzeichenbehafteten Typ haben. Beispielsweise erzeugt die Multiplikation zweier
`255_u8`-Werte `(1_u8, 254_u8)`. Die Wortoperationen akzeptieren primitive
Ganzzahlen und deren transparente Aliase über `core.base.protocols.Integer`.
Die Konvertierung eines `UInt128`-Werts mit `as T` verwendet Breite und Vorzeichenbehaftung des Zieltyps,
wenn `T: Integer` gilt. Beispielsweise wird `254_u128` zu `-2_i8` für `Int8` und `254_u8` für `UInt8`.
Benutzerdefinierte Records können Arithmetik über Operator-Protokolle wie `Mul` bereitstellen.

Breitenspezifische Varianten (z. B. `wrapping_add_u32`, `saturating_mul_u8`)
werden bereitgestellt, um generische Instanziierung in heißen Pfaden zu vermeiden.

### Panic-Bedingungen bei den Trapping-Formen {#panic-conditions-on-the-trapping-forms}

Die nicht mit `checked` / `wrapping` / `saturating` gekennzeichneten Operationen
lösen bei den unten genannten Eingaben eine Panic aus. Verwenden Sie die `checked_*`-Familie, um
ohne Panic fortzufahren.

| Op | Löst Panic aus bei (vorzeichenbehaftetem Integer T) | Gleitkommaverhalten |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | Überlauf / Unterlauf | IEEE 754 — sättigt auf `±inf` |
| `div` | `b == 0`; **außerdem** `T.MIN / -1` (mathematisches Ergebnis nicht darstellbar) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (mathematisches Ergebnis `\|T.MIN\|` nicht darstellbar) | kehrt Vorzeichen um / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (das Paar `T.MIN / -1` läuft um, statt eine Panic auszulösen) | n/a |

`signum` ist total: liefert `-1` / `0` / `1` für Ganzzahlen; für Gleitkomma-NaN
liefert es NaN. `add` / `sub` / `mul` auf vorzeichenlosem T sind die
gewöhnlichen modularen Operationen auf Bitbreiten und lösen bei
Überlauf niemals eine Panic aus.

### Konformitätsstatus — Arithmetik (teilweise) {#conformance-status-arithmetic-partial}

Suite: `core-tests/intrinsics/arithmetic/`.

**Abgedeckt unter `--interp`:** `add`, `sub`, `mul`, `div`, `rem`, `neg`, `abs`,
`abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(sowie `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow` und
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) sowie breitenspezifische `wrapping_*_u8`/`_i8`/`_u32`;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` und `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`;
Vergleichs-Wrapper (`eq`/`ne`/`lt`/`le`/`gt`/`ge`); sowie Ganzzahl-Hilfsfunktionen
(`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Operationen ohne
dedizierte VBC-Opcodes (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
sind direkt als reine Verum-Rümpfe in `core/intrinsics/arithmetic.vr`
implementiert. Explizite `mount X.{name}`-Deklarationen binden den gemounteten
Intrinsic-Namen direkt ohne Kollision mit nicht gemounteten Überladungen. Die generischen freien Funktionen `min`, `max` und `clamp` werden über die
generischen Vergleichs-Intrinsics (`le` / `ge`) für eine exakte Ordnung über
Ganzzahl- und Gleitkommatypen hinweg abgesenkt (entsprechend `x.min(y)`,
`x.max(y)` und `x.clamp(lo, hi)`).

**Bekannte Einschränkung:**

- **Verschachtelter Aufruf-Dispatch:** verschachtelte generische
  Intrinsic-Aufrufe wie `mul(a, add(b, c))` können den äußeren Aufruf falsch
  dispatchen. Bevorzugen Sie in verschachtelten generischen Ausdrücken
  Operatorformen (`==`, `<`, `+`, `*`, …) und breitenspezifische Intrinsics
  (`saturating_add_u32`, …).

---

## Bitoperationen {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (arith)  lshr (logisch)  ashr (arith)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // Funnel-Shift

clz<T>(a) -> Int            // führende Nullen zählen
ctz<T>(a) -> Int            // abschließende Nullen zählen
popcnt<T>(a) -> Int         // Population Count
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Größenspezifische Varianten: `clz_u32`, `ctz_u64`, `popcnt_u64` usw.

Alle generischen Formen arbeiten mit **64-Bit-Breite** (VBC-Integer-Werte sind zur
Laufzeit i64 — dasselbe Modell wie [Arithmetik](#arithmetic)). Die `_u32`-Zählvarianten
sind breitenkorrekt: `clz_u32` subtrahiert den 32-Bit-Träger-Versatz
(`clz64(x) - 32`) und `ctz_u32` setzt ein Wächter-Bit (`ctz64(x | 1<<32)`), sodass ein
vollständig genulltes Wort `32` statt `64` ergibt.

`byte_swap_bits` kehrt die Bitreihenfolge *innerhalb* jedes Bytes um (Byte-Positionen
unverändert) — die Identität `byte_swap_bits = bswap ∘ bitreverse`. `ashr`
erweitert das Vorzeichen; `lshr` füllt mit Nullen auf; das bloße `shr` ist arithmetisch.

### Konformitätsstatus — Bitoperationen (teilweise) {#conformance-status-bitwise-complete}

Suite: `core-tests/intrinsics/bitwise/`. Sowohl `verum test --interp` als auch
`verum test --aot` prüfen die öffentliche Bitoperationen-Oberfläche,
einschließlich der Gesetze der Booleschen Algebra (Kommutativität,
Assoziativität, De Morgan, Distributivität, Idempotenz), Invarianten der
Bitmanipulation (Involutionen, Popcnt-Erhaltung, Rotationsinverse),
breitenkorrekter `clz_u32`/`ctz_u32`, logischer und arithmetischer
Rechtsverschiebungen (`lshr`/`ashr`) sowie `byte_swap_bits`. Ausgewählte
Regressionen bleiben im Konformitätsinventar erfasst.

Im normalen AOT-Build-Modus wird das Standardbibliothek-`core`-Cog aus dem
eingebetteten vorkompilierten Archiv bedient, sodass die native Codegenerierung
nur erreichbare Funktionen kompiliert.

---

## Gleitkomma {#float}

```verum
// Elementar
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// Rundung
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Verschmolzen (Fused)
fma<T>(a, b, c) -> T       // einfach gerundetes a*b+c
fms<T>(a, b, c) -> T       // a*b-c

// Vorzeichen / Betrag
copysign<T>(mag, sign) -> T
minnum / maxnum            // NaN-Behandlung nach IEEE 754
minimum / maximum          // vorzeichenbehaftetes-Null-bewusst
fmod / remquo              fabs / fneg

// Trigonometrie
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Hyperbolisch
sinh / cosh / tanh / asinh / acosh / atanh

// Klassifizierung
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

Für `Float32` und `Float64` berechnet `exp10(x)` zehn hoch `x`. Beide
vorzeichenbehafteten Nullen ergeben eins. Minus Unendlich ergibt positives Null und plus
Unendlich ergibt plus Unendlich.

`remquo(x, y)` liefert den IEEE-Rest und ein `Int`. Es rundet den
Quotienten auf die nächste ganze Zahl, wobei Gleichstände zur geraden ganzen Zahl aufgelöst werden.
Das Ganzzahlergebnis behält die unteren sieben Bits des Quotientenbetrags
mit dem Vorzeichen des Quotienten. Ein Nullrest behält das Vorzeichen von `x`.
Eine NaN-Eingabe, ein unendlicher Dividend oder ein Null-Divisor ergibt `(NaN, 0)`. Bei einem
endlichen Dividenden und unendlichem Divisor ist das Ergebnis `(x, 0)`.

### IEEE-754-Bitoperationen {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

Laufzeitmodell: VBC-Gleitkommazahlen sind IEEE **f64** (`Float32` wird zur Laufzeit auf f64 erweitert);
die generischen Formen sind nativ f64 und `_f32`/`_f64` tragen ihre Breite. Die meisten
Funktionen werden über einen `MathExtended`-Opcode (~2 ns) aufgerufen.

### Konformitätsstatus — Gleitkomma (teilweise) {#conformance-status-float-partial}

Suite: `core-tests/intrinsics/float/`. Beide Stufen registrieren und senken
elementare Mathematik, Rundung auf die nächste gerade Zahl bei Gleichstand
(`roundeven`, `rint`, `nearbyint` über `MathSubOpcode::RoundEvenF64`),
`trunc` (über `trunc_f64`), Extrema (`minimum`, `maximum`),
Klassifikationsprädikate (`is_subnormal`, `is_sign_negative`,
`is_sign_positive`), `expm1`, `log1p`, `hypot`, `cbrt`, `powi` sowie
IEEE-754-Konstanten (`epsilon`, `min_positive`, `max_float`) ab.

**Bekannte Einschränkung — nur AOT (Interpreter besteht):** polymorphe
Gleitkommanegation (`fneg`/`fms`) negiert in der AOT-Absenkung keine
Gleitkommazahlen.

---

## Atomare Operationen {#atomic}

`MemoryOrder` besitzt fünf Varianten: `Relaxed`, `Acquire`, `Release`, `AcqRel`
und `SeqCst`. Jede Operation nimmt eine explizite Speicherordnung entgegen.

| Operation | Generische Schranke | Speicher und Ergebnis |
|---|---|---|
| `atomic_load` | `T: Atomic` | Liest `&T`, liefert `T` |
| `atomic_store` | `T: Atomic` | Schreibt einen Wert in `&mut T` |
| `atomic_xchg` | `T: Atomic` | Tauscht über `&mut T`, liefert den alten Wert |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | Vergleicht und tauscht über `&mut T`, liefert `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | Aktualisiert über `&mut T`, liefert den alten Wert |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | Verwendet vorzeichenbehafteten Vergleich und liefert den alten Wert |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | Verwendet vorzeichenlosen Vergleich und liefert den alten Wert |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Führt eine bitweise Aktualisierung durch und liefert den alten Wert |

Compare-and-Exchange nimmt getrennte Erfolgs- und Fehlschlags-Speicherordnungen entgegen. Die schwache
Variante (`weak`) kann sporadisch fehlschlagen. `atomic_fence(order)` und `compiler_fence(order)`
stellen Speicherbarrieren ohne Speicheroperand bereit.

`Atomic` und `Integer` sind unabhängige Fähigkeiten: Ganzzahlarithmetik umfasst
128-Bit-Werte, während die standardmäßigen atomaren Implementierungen Skalarbreiten
bis 64 Bit abdecken. `target_has_atomic<T>()` prüft die Unterstützung für das gewählte Ziel;
eine Protokollimplementierung allein begründet weder Zielunterstützung noch Lock-Freiheit.

Die 11 generischen RMW-Operationen (`atomic_xchg`, `atomic_add`, `atomic_sub`,
`atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`,
`atomic_min`, `atomic_umax`, `atomic_umin`) besitzen direkte breitenerhaltende
Registry-Einträge (`DeclaredAtomicRmw`); `atomic_load`, `atomic_store`,
`atomic_cmpxchg` und `atomic_cmpxchg_weak` verweisen weiterhin als Aliase auf
64-Bit-VBC-Operationen, verwenden Sie daher für schmaleren Speicher die expliziten
breitenspezifischen Primitive. Generische Weiterleitungsfunktionen können
ebenfalls mit `E312` abgelehnt werden, während der Prüfer die Herkunft
gespeicherter Referenzen nachweist. Diese Einschränkungen liegen im generischen
Wrapper-Pfad, unabhängig von der Abfrage der Zielfähigkeit. Siehe die
[Intrinsic-Dispatch-Implementierung](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### VBC-direkte breitenspezifische Primitive {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Int-Größe (Plattform-Zeigerbreite) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

Jedes `atomic_cas_*`-Intrinsic liefert `(T, Bool)` — `(observed_value, succeeded)`:
Bei Erfolg gilt `observed == expected` und `desired` wird eingesetzt
(`succeeded == true`); bei Fehlschlag ist `observed` der aktuelle Zellenwert und
die Zelle bleibt unberührt (`succeeded == false`). Die `ORDERING_*`-Konstanten
bilden die `UInt8`-Stärkestufenleiter (`Relaxed` = `0` … `SeqCst` = `4`), die von
den breitentypisierten Intrinsics verwendet werden; der `MemoryOrder`-ADT ist die
typisierte Oberfläche darüber.

### Konformitätsstatus — atomare Operationen (teilweise) {#conformance-status-atomic-partial}

Suite: `core-tests/intrinsics/atomic/`. Einthreadige Konformitätstests prüfen
die Wertesemantik (Read-Modify-Write-Ergebnis und zurückgegebener vorheriger
Wert) für `load`/`store`, `fetch_add`/`sub`/`and`/`or`/`xor`, `exchange`,
Compare-and-Swap und Barrieren unter dem Interpreter. Atomare Lade-, Speicher-,
Compare-Exchange- und RMW-Operationen funktionieren zudem über Aufrufgrenzen
hinweg einheitlich sowohl auf freigelegten lokalen Skalarregistern als auch auf
Datensatzfeldern auf Ebene 0 und Ebene 1, während inkompatible Träger (Header
verwalteter Heap-Objekte, abweichende Skalarbreiten, zurückgezogene Adressen
freigelegter Register, nicht-ganzzahlige Operanden und Schreibvorgänge über
Nur-Lese-Ausleihen) vor dem Speicherzugriff sauber abgewiesen werden.

**Bekannte Einschränkungen — nur AOT:** Operative Tests, die atomare Operationen über einen von
`List.as_mut_ptr()` bezogenen Rohzeiger ausführen, schlagen unter AOT fehl
(einschließlich einfachem `store` und `load`); Ursache ist der AOT-Speicherpfad
für `List`-gestützte Rohzeiger, nicht die atomaren Instruktionen selbst. Der
Typ `MemoryOrder`, die `ORDERING_*`-Konstanten und Barrieren bestehen auf
beiden Stufen. Thread-übergreifende Ordnungssemantik gehört in eine
Nebenläufigkeits-Suite (hier außerhalb des Umfangs).

---

## Speicher {#memory}

```verum
// Blockoperationen
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// Typisiert
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // UB bei Überlappung
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // Leck, kein Drop
transmute<S, D>(value: S) -> D                    // Bits neu interpretieren

// Zeiger
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// Slice (unsicher)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// Rohinitialisierung
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Einzelregister-Operationen aus core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Unsichere Block- & Listen-Speicheroperationen aus core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// Geschwister-Helfer: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Referenzkonvertierung
ptr_to_ref<T>(p: *const T) -> &T                   // UB wenn null
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

Ein roher Slice über `*const Byte` liest zusammenhängende Bytes beginnend an der angegebenen
Adresse. Um Bytes direkt vor Ort zu schreiben, übergeben Sie einen `*mut Byte` an
`slice_from_raw_parts_mut`. Die Länge zählt Elemente. Wenn der Eigentümer eine
`List<Byte>` ist, verwenden Sie deren Methode `as_slice()` oder `as_mut_slice()`, damit die Ansicht
das Speicherlayout der Liste beibehält.

`list_storage_move` verschiebt `count` Elementslots innerhalb einer exklusiv
ausgeliehenen Liste und gibt `()` zurück. Beide Bereiche müssen innerhalb der
Kapazität der Liste liegen und dürfen sich überlappen. Die Operation lässt die Länge unverändert und
führt keine Element-Klone oder -Drops aus. Der Aufrufer muss verfolgen, welche Slots
initialisiert bleiben, und sicherstellen, dass jeder aktive Wert genau einmal gedroppt wird. Das Verschieben einer
Referenz zwischen Slots bewahrt ihre ursprüngliche Lebensdauer.

Direkte `@intrinsic("replace", slot, replacement)`-Aufrufe folgen demselben
geprüften Slot-Schreibvertrag wie `core.base.memory.replace`: Der Typechecker
prüft die Stelligkeit, verlangt eine exklusive veränderliche Slot-Referenz,
prüft die Typisierung des Ersatzwerts, setzt Aufrufausleihen und affine
Verbrauchsregeln durch, lehnt Escapes geprüfter Referenzen ab, bewahrt die
Herkunftsverfolgung der alten Nutzlast am zurückgegebenen Wert und behält die
Schreibherkunft gespeicherter Ausleihen im Zielslot bei.

### Initialisierung nachverfolgen {#tracking-initialization}

Verwenden Sie `Maybe<T>`, wenn Sie prüfen müssen, ob ein Slot einen Wert enthält.
`is_some()` prüft die Variante, ohne den Rohspeicher zu lesen. `replace(value)`
speichert `Some(value)` und liefert die vorherige Option zurück. `take()` liefert die
aktuelle Option und hinterlässt `None`. Null ist eine gültige Nutzlast.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

In `core.intrinsics.memory` geben die unsicheren Funktionen `uninit<T>()` und
`zeroed<T>()` direkt `T` zurück und bewahren das deklarierte Speicherlayout
von `T` (`InitMemory`) über generische Instanziierung auf beiden
Ausführungsstufen hinweg. Initialisieren Sie den Speicher von `uninit<T>()`,
bevor Sie ihn lesen oder droppen. Verwenden Sie das Ergebnis von `zeroed<T>()`
nur dann als Wert, wenn das reine Null-Bitmuster für `T` gültig ist.

Für manuelle Initialisierung kapselt `core.base.memory.MaybeUninit<T>` ein
einzelnes `T` ohne Initialisierungs-Tag. Verfolgen Sie erfolgreiche Schreibvorgänge selbst,
einschließlich Schreibvorgängen über `as_mut_ptr()`. Rufen Sie `assume_init()`,
`assume_init_ref()` oder `assume_init_mut()` erst auf, nachdem feststeht, dass der
Slot ein gültiges `T` enthält. Eine rohe Referenz kann diese Tatsache nicht begründen.

Das `write(value)` des Wrappers überschreibt den Slot, ohne die alte
Nutzlast zu droppen. Das Droppen des Wrappers überspringt ebenfalls den Destruktor der Nutzlast. Bevor Sie
den Speicher wiederverwenden oder freigeben, verschieben Sie jeden aktiven Wert heraus oder droppen ihn genau einmal.

### Rohspeicher und Ausrichtung {#raw-memory-and-alignment}

Verwenden Sie `ptr_is_aligned<T>`, um die Adresse gegen `T.alignment` zu prüfen. Diese
Prüfung liest den Wert nicht und weist nicht nach, dass die Adresse gültig/aktiv ist.
Verwenden Sie `ptr_read_unaligned<T>` oder `ptr_write_unaligned<T>` für einen Wert an einer
Adresse, der möglicherweise die natürliche Ausrichtung von `T` fehlt. Der Aufrufer benötigt
einen aktiven, lesbaren oder beschreibbaren Bereich, der den vollständigen Wert abdeckt. Ein aus dem
Speicher gelesener Wert muss eine für seinen deklarierten Typ gültige Darstellung besitzen.
Rufen Sie `volatile_copy` und `volatile_set` innerhalb eines `unsafe`-Blocks auf. Die Anzahl zählt
in Elementen. Übergeben Sie eine konkrete Ganzzahl der Breite 8, 16, 32 oder 64 Bit, `Float32`,
`Float64`, `Bool` oder `Char`. Ein offener Typparameter oder ein Record derselben
Größe kann den Elementtyp nicht festlegen.

Für eine Anzahl ungleich null stellen Sie ausgerichtete Zeiger und ausreichend beschreibbaren Platz
am Ziel bereit. Ein Kopiervorgang benötigt außerdem initialisierte, lesbare Quellelemente.
Überlappende Bereiche sind erlaubt. Eine Selbstkopie führt jeden volatilen
Lese- und Schreibzugriff aus. Eine Anzahl von null erlaubt Nullzeiger. Flüchtiger Zugriff bietet
keine Atomarität oder Synchronisation.

Ein Rohschreibzugriff überträgt das Eigentum an seinem Argument und überspringt den Destruktor
des vorherigen Inhalts. Geben Sie einen vorherigen Eigentümer zuerst frei. Nachdem Sie einen
affinen Wert zurückgelesen haben, verbrauchen Sie diesen Eigentümer einmal und behandeln die alten Bytes als
uninitialisiert. Ein Record mit mehreren Feldern belegt vollständige Verum-Wertslots.
Für ein externes Wire-Format lesen Sie einzelne Skalarfelder und berücksichtigen
die Byte-Reihenfolge explizit.

---

## Typinformationen {#type-info}

Verwenden Sie Typeigenschaften für Speicherlayout und Identität. Sie bewahren exakte
Typargumente über generische Aufrufe und gespeicherten Bytecode hinweg.

| Eigenschaft | Ergebnis | Bedeutung |
|----------|--------|---------|
| `T.size` | `Int` | Deklarierte Speichergröße in Bytes |
| `T.alignment` | `Int` | Erforderliche Speicherausrichtung |
| `T.stride` | `Int` | Ausgerichteter Array-Element-Schritt (Stride) |
| `T.bits` | `Int` | Deklarierte Speichergröße in Bits |
| `T.id` | `UInt64` | Geprüfte Identität innerhalb eines gelinkten Programms |
| `T.name` | `Text` | Diagnosename des vollständigen Typs |

Größen stammen aus der aufgelösten Deklaration, einschließlich Aliasen und generischen
Argumenten. Die Schreibweise eines Typs legt sein Layout nicht fest. Fehlende Layout-Metadaten
sind ein Fehler; sie erzeugen keine standardmäßige Maschinenwortgröße.

`T.id` identifiziert den vollständigen aufgelösten Typ innerhalb eines gelinkten Programms.
Aliase teilen ihre Identität mit ihren Zielen; nominale Deklarationen und generische
Argumente bleiben unterschiedlich. Die Implementierung prüft den vollständigen Schlüssel, bevor sie
einen kompakten Bezeichner akzeptiert. Fehlende Zeugen oder eine Kollision erzeugen einen
Fehler. Diese Zahlen sind keine persistenten Schema- oder buildübergreifenden Bezeichner.
Siehe [Typeigenschaften](/de/docs/language/type-properties#names-and-identifiers).

`T.name` löst Aliase auf und schließt nominale Eigentümer und generische Argumente ein.
Es ist Diagnosetext, kein eindeutiger Schlüssel und keine Berechtigung für einen Wert-Cast.
Aufrufbare Typen, deren vollständiger Berechnungsvertrag für VBC nicht verfügbar ist,
sowie unaufgelöste Projektionen werden abgelehnt, statt einen gelöschten Namen zu erhalten.

`core.intrinsics.type_info` exportiert zwei zusätzliche Abfragen:

- `needs_drop<T>() -> Bool` meldet, ob der tatsächliche von der Deklaration gehaltene
  Destruktionsplan eine Bereinigung durchführt. Fehlende Feld- oder Destruktor-Nachweise sind
  ein Fehler. Ein Record im Eigentum erfordert Bereinigung, selbst wenn seine Felder Skalare sind.
- `min_align() -> USize` ermittelt die minimale primitive Ausrichtung aus dem
  deklarierten Byte-Layout.


---

## Konvertierung {#conversion}

```verum
// Ganzzahl ↔ Gleitkomma
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Präzision
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Bit-Neuinterpretation
unsafe fn bitcast<S, D>(x: S) -> D   // numerische Skalare gleicher Breite

// Byte-Layouts
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// Breitenspezifisch: Int-Ein-/Ausgabe, mit Arrays aus 2, 4 oder 8 Bytes
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Endianness
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Hilfsfunktionen
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Verwenden Sie `bitcast` innerhalb eines `unsafe`-Blocks, um die Bits einer
Ganzzahl oder eines IEEE-Gleitkommawerts neu zu interpretieren. Beide Typargumente müssen auf
numerische Skalare gleicher Bitbreite aufgelöst werden. Eine Referenz, ein Record oder ein Handle kann
nicht allein deshalb als numerischer Skalar dienen, weil sein Speicher dieselbe Größe hat.

Für die festen IEEE-Paare verwenden Sie `f32_to_bits`, `f32_from_bits`, `f64_to_bits`
und `f64_from_bits`. Der Interpreter lehnt binary64-NaN-Muster ab, die
mit seinen Wert-Tags kollidieren würden. Auf Little-Endian-Zielen bewahren `to_le`
und `from_le` die Byte-Reihenfolge, und `to_be` und `from_be` kehren sie um.

### Konformitätsstatus — Konvertierung (teilweise) {#conformance-status-conversion-partial}

Suite: `core-tests/intrinsics/conversion/`.

Die Unterstützung der Byte-Konvertierung hängt von der gewählten numerischen Deklaration und dem
Ausführungs-Backend ab. Die Deklarationen in
[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
legen Ergebnisformen fest; der gewählte Producer bestimmt ebenfalls deren Speicherung.

### Einschränkungen bei der Byte-Konvertierung {#byte-conversion-limitations}

Gewöhnliche Interpreter-Prüfungen auf macOS arm64 verifizieren jedes Ausgabebyte für
diese Formen:

| Aufruf und Ergebnisbindung | Interpreter |
|---|---|
| `UInt64.to_be_bytes()`, abgeleiteter Ergebnistyp | Erwartete Bytes bestehen, einschließlich indizierter Lesezugriffe in einer Schleife. |
| `UInt64.to_be_bytes()` oder `UInt64.to_le_bytes()`, explizites `[Byte; 8]`-Ergebnis | Erwartete Bytes bestehen. |
| Typisiertes `[Byte; 8]`-Literal | Erwartete Bytes bestehen. |
| `UInt16.to_be_bytes()` mit `[Byte; 2]`, oder `UInt32.to_be_bytes()` mit `[Byte; 4]` | Erwartete Bytes bestehen. |

Die AOT-Validierung bleibt getrennt. Fokussierte LLVM-/JIT-Kontrollen decken ausgewählte
numerische Rümpfe und Array-Aufrufergebnis-Speicherung ab, belegen aber keine vollständigen
AOT-Programme, umgekehrte Konvertierungen oder beliebige Verwendung über Funktionsgrenzen hinweg.
Native Konsumenten mit unbewiesener Speicherung behalten die
[dokumentierten Kompilierungsablehnungen](/de/docs/architecture/codegen#storage-of-array-call-results) bei.

Byte-Arrays fester Größe besitzen kein einheitliches Speicherlayout. Ausgewählte
Funktionen mit identischen Array-Signaturen können gepackte oder List-gestützte
Werte zurückgeben. Das Binden eines Ergebnisses an `[Byte; N]` kopiert es selbst nicht in einen
zusammenhängenden Byte-Puffer. Weder ein deklarierter Rückgabetyp noch eine bestandene Elementprüfung
begründet einen sicheren Roh-Bytezeiger für FFI. Folgen Sie dem
[Byte-Buffer-Vertrag](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
für den tatsächlichen Producer und Konsumenten auf dem Ziel-Backend.

[`Sha256.digest`](/de/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
liefert über den gewöhnlichen Interpreter ebenfalls den erwarteten Digest für eine Known-Answer-Eingabe,
einschließlich der internen Big-Endian-Längenkonvertierung. Andere Hashes
und native Digest-Ausführung benötigen ihre eigene Validierung.

Die Float32-Bit-Neuinterpretation hat eine separate AOT-Einschränkung:
`f32_to_bits` und `f32_from_bits` können `0` statt des erwarteten Bitmusters
zurückgeben.

---

## Steuerung {#control}

```verum
trap() -> !                         // Abbruch — "sollte nicht ausgeführt werden"
unsafe fn unreachable() -> !         // UB-Hinweis
debugtrap()                          // Haltepunkt
nop()                                 // No-Op-Platzhalter
unsafe fn assume(cond: Bool)          // Optimierer-Hinweis
likely(cond: Bool) -> Bool            // Sprungvorhersage-Hinweis
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // sofort; kein Unwinding
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // OS-RNG
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` führt einen synchronen Callback aus und liefert dessen Wert in `Result.Ok`. Wenn es eine Panic abfängt, ist der Fehler ein `IntrinsicPanicInfo`. Rufen Sie `message()` auf, um dessen Text auszuleihen, und `location()`, um eine optionale ausgeliehene `IntrinsicSourceLocation` zu erhalten. Lesen Sie die Stelle mit `file()`, `line()`, `column()` und `offset()`. Der `panic_impl`-Einstieg liefert Datei, Zeile und Spalte und zeichnet einen Offset von null auf. [Panic-Payload-Tests](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Konformitätsstatus — Steuerung (unverifiziert) {#conformance-status-control-value-surface-both-tiers}

Suite: `core-tests/intrinsics/control/` (`verum test --interp` und `--aot`).

Die **Sprungvorhersage-Intrinsics** (Branch-Hints) sind semantisch transparent — sie steuern den
Optimierer, während sie ihren primären Operanden unverändert zurückgeben: `likely(c)` /
`unlikely(c)` geben `c` zurück, und `expect<T>(v, hint)` gibt `v` zurück (der Hinweis ist
nur beratend).

`likely`, `unlikely` und `expect` werden über das registrierte Intrinsic
`expect` abgesenkt, das sein erstes Argument unverändert zurückgibt und den
Hinweis-Operanden auf beiden Ausführungsstufen als unverbindlich behandelt.

Abgedeckte Operationen umfassen Branch-Hint-Identität (`Int` / `Bool` / `Text`),
`nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈ `[0.0, 1.0)`,
`random_u64()` sowie Hinweise im Kontrollfluss.

**Bekannte Einschränkung:** Generisches `expect<T>` kann eine geboxte
Wertdarstellung zurückgeben, deren arithmetische Verwendung
(`acc + expect(i * i, 0)`) ein fehlerhaftes Ergebnis liefert; die
nicht-generischen Hinweise `likely` und `unlikely` sind nicht betroffen.

Panic-Payload-Tests decken normale Callback-Ausführung und die Wiederherstellung
einer lokalisierten Panic im Interpreter ab, einschließlich der Ausführung aus
serialisiertem Bytecode. Die Abdeckung für divergierende und Prefetch-Operationen
bleibt partiell.

---

## Plattform {#platform}

Die Ziel- und Build-Modus-Konstanten verwenden die gewählte Kompilierungskonfiguration.
`is_debug()` folgt ihrem Debug-Assertions-Flag; `is_release()` ist sein Komplement.
Diese Abfragen beschreiben das Zielsystem, nicht die Maschine, auf der der Compiler läuft.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // kompakte Codierung, siehe platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // Pause- / Yield-Instruktion
```

Auf x86_64 liest `rdtscp()` den Time-Stamp-Counter und `IA32_TSC_AUX`
zusammen aus. Das Betriebssystem wählt den Hilfswert. Er kann eine
andere Bedeutung als eine Prozessor-ID haben. Die Ausführung erfordert die Berechtigung zur Nutzung von
CPUID und zum Lesen des Zählers und schlägt auf einer CPU ohne RDTSCP fehl. Diese Operation
stellt keine vollständige Speicherbarriere oder Kern-übergreifende Synchronisation bereit.

`target_has_atomic<T>()` meldet Unterstützung für atomare Speicherung für einen deklarierten Ganzzahl-,
Booleschen oder Zeigertyp, einschließlich Aliasen. Es kombiniert das Atombreiten-Limit des
gewählten Backends mit den von VBC implementierten Breiten. Gleiche Größe macht einen
Record nicht atomar; unaufgelöste Typargumente werden abgelehnt. Generischer Bytecode behält
den Typzeugen und wertet ihn gegen das Ausführungsziel aus.

`target_has_feature(feature: Text)` prüft den gewählten CPU-Feature-Katalog nach
exaktem Namen. Deaktivierte und unbekannte Namen liefern `false`; nicht verfügbare Ziel-Metadaten
sind ein Fehler. CPU- und Feature-Optionen steuern sowohl Abfragen als auch die native
Codegenerierung. Ungültige CPU-Namen und Feature-Umschalter werden abgelehnt.

Unterstützung für atomare Speicherung folgt dem Ausführungsmodell des Ziels; sie verspricht kein
Shared-Memory-Threading. Beispielsweise kann WebAssembly atomare Speicheroperationen
in seinem Single-Thread-Modell ohne das CPU-Feature `atomics` unterstützen. Verwenden Sie
die Feature-Abfrage, wenn diese Unterscheidung wichtig ist. Diese Funktionen erweitern nicht
die unterstützten `@cfg`-Prädikate. Eigenständige VBC-Einbetter müssen Zielfähigkeiten
explizit bereitstellen; fehlende Fähigkeiten werden niemals zu einer geratenen Antwort.

---

## SIMD {#simd}

Lane-basierte Primitive (`core/intrinsics/simd.vr`). Die höherwertige API befindet sich in
[`simd`](/de/docs/stdlib/simd).

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Horizontale Reduktionen
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Elementweise Arithmetik
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// Vergleiche und maskierte Auswahl
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Bitweise Operationen und Shifts
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Tensor {#tensor}

Laufzeit-Tensorberechnung über **opake Handles** (`Int` auf der Oberfläche).
Stützt `math.tensor` und den Autodiff-Stack. Der Interpreter führt CPU-Kernel
aus (`crates/verum_vbc/src/interpreter/tensor.rs`; SVD/QR/eig/einsum/conv2d
enthalten); Stufe 1 senkt direkt nach LLVM-IR ohne C/C++-Shims ab.

**Wire-Vertrag und Sub-Opcode-Codierung.** Jedes Tensor-Intrinsic emittiert
`Opcode::TensorExtended` (`0xFC`) mit den Operanden `[dst][mode?][arg-registers…]` —
alle Werte kommen in Registern an, niemals als Inline-Immediates, und der
Operanden-Byte-Umschlag (nicht die Lesezugriffe des Zweigs) rückt den
Instruktionsstrom weiter. Dies ist die einzige Autorität, die von Emitter,
Interpreter-Zweigen und AOT-Absenkung geteilt wird. Innerhalb von
`TensorSubOpcode`:

- `TensorSubOpcode::BatchNorm` ist der Sub-Opcode **`0xB9`** zugewiesen.
- Das Sub-Opcode-Byte **`0xFF`** ist dauerhaft als
  `TENSOR_EXT_ESCAPE_SUB_OP` für erweiterte `TensorExtSubOpcode`-Escape-Umschläge
  (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`) reserviert.
  `TensorSubOpcode::from_byte(0xFF)` ist dauerhaft `None`, sodass
  `BatchNorm`-Operanden nicht mit Escape-Umschlägen kollidieren können.

### Element-Dtypes (`DTYPE_*`-Konstanten) {#element-dtypes-dtype-constants}

Übergeben Sie diese an `tensor_new` / `tensor_fill` / `tensor_from_slice` /
`tensor_cast` — sie spiegeln die Laufzeit-`DType`-Byte-Codierung wider:

| Konstante | Id | | Konstante | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Lesezugriffe (`tensor_get_scalar → Float`) und Schreibzugriffe (`tensor_set_scalar`,
Fills, `from_slice`-Kopien) sind in beiden Richtungen **Dtype-konvertierend**,
einschließlich F32- und Ganzzahl-Tensoren. Die native Tensor-Allokation,
Slice-Initialisierung und Freigabe (`verum_tensor_free`) berechnen die
Bytegröße des Datenpuffers aus dem im Tensor-Header gespeicherten `u8`-`dtype`
(`16` Bytes pro Element für `DTYPE_COMPLEX128`, `8` Bytes pro Element für
skalare Dtypes), sodass Allokations- und Freigabebreiten stets übereinstimmen.

### Opcode-Tabellen {#op-code-tables}

| `tensor_unop` op | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod ·
6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (Bool-Tensor).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** ·
5 var (axis &lt; 0 reduziert alle).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

Die Byte-Werte werden durch `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp` und `CompareOp` in den VBC-Instruktionsdefinitionen festgelegt.

### Oberfläche nach Gruppen {#surface-by-group}

```verum
// Erstellung                      // Fabriken
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Form (Shape)                    // Indizierung
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // Liste von Handles
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // Liste von Handles
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Elementweise                    // Lineare Algebra
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// Reduktionen                     // Normalisierung
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // pro Lane
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // stabiles LSE
tensor_argmax(t, axis)  // → I64-Index-TENSOR (axis<0 ⇒ flach global)
tensor_topk(t, k, axis) // → VALUES-Tensor, absteigend sortiert
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Faltungen (Valid-Padding, Stride 1)
tensor_conv(input, kernel)     // 1-D-Operanden automatisch auf NCHW gewrappt
tensor_conv2d(input, kernel)   // NCHW-Eingabe, OIHW-Kernel

// Erweitert
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Einzelausgabe-Verträge {#single-output-contracts}

Die `.vr`-Oberfläche liefert EINEN Handle zurück, sodass jede Zerlegung ihren
dokumentierten **Hauptfaktor** zurückgibt: `tensor_qr → Q`,
`tensor_svd → Singulärwerte`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → Eigenwerte`, `tensor_topk → Werte`,
`tensor_split → Handle` (liefert ein Handle auf die Split-Liste). Mehrfaktor-Rückgabetupel werden
über diese rohe Handle-Oberfläche nicht bereitgestellt; verwenden Sie
Zerlegungen aus `core.math.linalg`, wenn alle Faktoren benötigt werden.

### Stufen-Vertrag {#tier-contract}

* **Interpreter (Stufe 0)** — vollständige Oberfläche, CPU-Kernel;
  Konformität: `core-tests/intrinsics/tensor`.
* **AOT (Stufe 1)** — die Kerngruppe (`new`/`fill`/`from_slice`/
  Elementzugriff/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) wird in native IR-Rümpfe abgesenkt; jede
  andere Operation wird in einen Laufzeit-Trap abgesenkt, der die nicht
  unterstützte Operation benennt, statt in ein undefiniertes `extern`, sodass
  eine nicht unterstützte Operation an der Aufrufstelle statt zur Link-Zeit
  fehlschlägt. Achsenbeachtendes Reduce und Softmax gehören zu den Operationen
  ohne Stufe-1-Absenkung.

### Bekannte Einschränkungen {#open-defects}

| Einschränkung | Was das für Sie bedeutet |
|---|---|
| Broadcasting liefert nichts für eine Zeilen-Kachel gegen eine Matrix | Erweitern Sie den Operanden vor der Operation explizit. |
| `det` und `trace` antworten über den falschen Wertkanal | Ihre Ergebnisse sind nicht verwendbar; berechnen Sie sie stattdessen aus einer Faktorisierung. |
| Reduktion und Softmax ignorieren `axis`, wenn sie ahead of time kompiliert werden | Sie reduzieren über alles. Unter dem Interpreter wird `axis` berücksichtigt. |
| Tensoren fehlt automatische Freigabe und `Display`-Formatierung | Native Tensoren speichern interne `dtype`-/Form-Header-Metadaten für Allokation und `verum_tensor_free`, werden aber in langlaufenden Schleifen nicht automatisch freigegeben und in f-Strings als rohe Handles ausgegeben. |
| Der Elementzugriff ignoriert die Strides einer Ansicht | Lesen Sie über den Basistensor statt über eine Ansicht. |

---

## GPU {#gpu}

Low-Level-Orchestrierungs-Intrinsics (`core/intrinsics/gpu.vr`), die von `math.gpu` und `@kernel` verwendet werden. Jede Funktion auf dieser rohen Ebene ist nicht-generisch und tauscht opake `Int`-Handles/Statuscodes aus:

```verum
// Geräteverwaltung
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// Allokation
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// Transfers
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// Streams & Events
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// Kernel-Start (6 Argumente: kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// Graph-API (Aufzeichnung + Wiedergabe)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// Aufzählung
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// Profiling
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## Laufzeit {#runtime}

Intrinsics der Laufzeitschicht unter `core/intrinsics/runtime/`, die aktive Laufzeitfunktionen stützen. Siehe [`runtime`](/de/docs/stdlib/runtime)
für konfigurierte Varianten.

### Async (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Dieses Modul deklariert das rohe Laufzeit-ABI. Seine opaken Handles implementieren
`Future` nicht, und eine Deklaration allein begründet keine Backend-Unterstützung.

Die typisierte Einmal-Polling-Funktion ist
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`.
Sie ruft die gewählte `Future.poll`-Implementierung einmal mit dem
`&mut Context` des Aufrufers auf und liefert `Some(value)` für
`Poll.Ready(value)` sowie `None` für `Poll.Pending`. Ein wartendes Future
kann den übergebenen Waker für spätere Benachrichtigung klonen, und ein
bereiter Wert bewahrt jede vom Future oder Kontext bereitgestellte
Referenzlebensdauer. Sie treibt keinen Executor an.

Die rohen Operationen `@intrinsic("future_poll_sync")` und
`@intrinsic("exec_with_recovery")` besitzen keine Implementierung.
Aufrufe dieser Deklarationen werden von der VM abgelehnt; die AOT-Absenkung lehnt
erreichbare nicht unterstützte Deklarationen ab. Weder ein ausstehendes Ergebnis noch eine erfolgreiche
Wiederherstellung darf aus diesen rohen Operationen abgeleitet werden. Verwenden Sie zum Pollen die typisierte
`Future`-Schnittstelle; Wiederherstellungs-APIs erfordern ihre eigene Implementierung und
Validierung.

Weitere rohe Deklarationen, die aus `core.intrinsics` re-exportiert werden, umfassen
`spawn_with_env`, `executor_spawn`, `executor_block_on`, `default_executor`,
`default_io_driver`, `global_allocator`, `middleware_chain_empty`,
`single_thread_block_on`, `async_sleep_ms`, `async_sleep_ns`,
`spawn_supervised`, `supervisor_log_escalation` und `supervisor_set_parent`,
zusammen mit `RecoveryError` (re-exportiert aus `RawRecoveryError`) und den opaken
Handle-Wrappern `RawJoinHandleOpaque`, `RawExecutorHandle`, `RawFutureHandle`,
`RawSupervisorHandleOpaque`, `RawChildSpecOpaque`, `RawExecutionEnvOpaque`,
`RawRecoveryContextOpaque`, `RawCircuitBreakerOpaque`, `RawIODriverHandle`,
`RawMiddlewareChainOpaque` und `RawSingleThreadExecutorOpaque`. Siehe
[async](/de/docs/stdlib/async) und [runtime](/de/docs/stdlib/runtime) für die
typisierten APIs und ihre Einschränkungen.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### Syscalls (`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Zeit (`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` fragt den Ausführungs-Host zur Laufzeit ab. Die AOT-Absenkung liefert
eine Implementierung für Linux und macOS; nicht unterstützte Ziele werden abgelehnt.
Ein Fehlschlag der Betriebssystemabfrage wird als Fehler gemeldet, statt eine
Prozessoranzahl zu erfinden.

### Rohspeicher (`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

Rohadress-Speicheroperationen (`Int`-Zeiger) — die byte-granulare Schicht
unter den typisierten Zeigern von `core/intrinsics/memory.vr`. Adressen sind
einfache Ganzzahlen (erhalten aus `cbgr_allocate` oder FFI); alle Offsets sind
in Bytes angegeben.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // nicht überlappend (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // überlappungssicher (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // füllt value % 256 (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // Wrapper über memset_addr(dst, 0, n)
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // bis zum ersten NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Das Suffix `_addr` an `memcpy_addr`, `memmove_addr`, `memset_addr` und
`memcmp_addr` unterscheidet diese `Int`-Adressfunktionen von den
Typzeiger-Deklarationen `memcpy`, `memmove`, `memset` und `memcmp` in
`core.intrinsics.memory`.

### OS-Syscalls (`runtime/os.vr`) {#os-syscalls-runtime-os-vr}

Zentralisierte Kernel-Grenz-Intrinsics zur Unterstützung von `core.sys`,
`core.io`, `core.net` und `core.base.panic`. Deklarationen bewahren die
`__*_raw`-Namenskonvention; Stufe 0 verteilt über die VBC-Laufzeit-Handler,
während Stufe 1 zieltripel-spezifisches LLVM-IR emittiert (`syscall`/`svc #0`
unter Linux, `libSystem` unter macOS, `kernel32`/`ntdll` unter Windows).

| Gruppe | Funktionen |
|---|---|
| **Datei-E/A** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **Reaktor-Timeout-E/A** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (Status: `>0` Fortschritt, `0` leer/keine, `-1` EOF, `-2` Timeout, `-3` Reaktorfehler, `-4` E/A-Fehler) |
| **Zeit & Rohallokation** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **Prozess & Umgebung** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **Kontext, Defer & Sync** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **Stderr & Exit** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### I/O-Engine und Sockets (`runtime/io.vr`) {#i-o-engine-and-sockets-runtime-io-vr}

Low-Level-Bereitschaftsmultiplexer und Socket-Option-Intrinsics als Basis für
`core.io.engine` (`epoll` unter Linux, `kqueue` unter macOS, IOCP + WinSock
unter Windows):

```verum
// Bereitschaftsmultiplexer
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Socket-Optionen
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// Engine-vermittelte asynchrone Socket-E/A
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### Eingebettetes Scripting (`runtime/scripting.vr`) {#embedded-scripting-runtime-scripting-vr}

Host-zu-Skript-VBC-Interpreter-Bindungen unterhalb der ergonomischen
[`core.script`](/de/docs/stdlib/script)-API. Anwendungscode sollte
`core.script` bevorzugen; verwenden Sie diese Intrinsics nur beim Bau
eigener Host-Bindungen. Die Quellkompilierung erfordert einen installierten
Compiler-Hook (verfügbar in CLI und REPL); gestrippte AOT-Binaries ohne
Compiler-Hook melden Fehlerart `4` (`compiler-unavailable`).

| Gruppe | Typen / Funktionen |
|---|---|
| **Opake Handles** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **Engine & Sandbox** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **Auswertung & gelinkte Sitzungen** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` keins, `1` Kompilierfehler, `2` Laufzeitfehler, `3` Einstieg nicht gefunden, `4` Compiler nicht verfügbar, `5` intern) |
| **Ergebnis-Inspektion** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` opak), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **Collection-Marshaling** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **Globals & Callbacks** | Host-seitig: `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. Skript-seitig: `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **Geteilte Welten** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### Sync (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// Rohe WaitGroup-Primitive:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Validierung — nicht trappend (liefert das Urteil; ChkRef-artige Traps sind
// die Prüfungen an der Dereferenzierungsstelle, nicht diese API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// Öffentliche Allokationsbrücke — Benutzerzeiger-API über das 32-Byte-
// AllocationHeader-Modell (size@0, align@4, generation@8, epoch@12,
// flags@20). Beide Stufen teilen das Layout: AOT über die verum_cbgr_*-
// Laufzeit, der Interpreter über eine bit-identische Implementierung.
// Ausrichtung wird bis 32 (Zweierpotenz) beachtet; 0 = Fehler.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // No-Op bei 0
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // bewahrt min(old,new)

// Zusätzliche Laufzeit-Lebenszyklus- & Prüfprimitive:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### Text (`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

Die Kopie besitzt ihre UTF-8-Bytes und bewahrt eingebettete NULs. Die Länge zählt Bytes. Beide Operationen akzeptieren ausgeliehenen Text, einschließlich zur Laufzeit erzeugter Werte.

| Operation | Ergebnis |
| --- | --- |
| `text_capacity(&Text)` | Nutzbare Speicherkapazität in Bytes |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | Rohbyte-Ansicht und Lebenszyklus-Helfer für besessenen Speicher |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` und `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | Besessener `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` und `(Char, Int)` für einen Byte-Slice |
| `char_encode_utf8(ch, buf)` | Anzahl der in den veränderlichen Byte-Slice geschriebenen UTF-8-Bytes |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Prädikate zur Unicode-Zeichenklassifizierung (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | Groß-/Kleinschreibungs-Abbildung, Debug-Escaping und Abfrage der allgemeinen Unicode-Kategorie |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | Laufzeit-Panic- und Debug-Assertion-Hooks für Textnachrichten |


### Ausführungsstufe (`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // wahr im VBC-Interpreter (Stufe 0); falsch unter AOT
get_tier() -> UInt8             // 0 = VBC-Interpreter, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // Hinweis zur Stufen-Hochstufung
```

`get_tier()` meldet die VBC-/AOT-Ausführungsstufe (`0` für den VBC-Interpreter,
`3` für LLVM AOT); Verum kompiliert ohne JIT für den VBC-Interpreter oder
natives AOT. CBGR-Referenzsicherheitsstufen (`ExecutionTier`) sind ein
separater, in `core.runtime.env` definierter Typ.

---

## Low-Level (Ring 1, `@llvm_only`) {#low-level}

`core.intrinsics.lowlevel` liegt in **Ring 1 (`platform`)** statt in Ring 0,
da die Hardwareerkennung mit `core.sys` zusammenarbeitet (beispielsweise
untersucht `lowlevel.aarch64` das Modul `core.sys.linux.auxv`).
Architekturspezifische Intrinsics in `x86_64`, `aarch64` und `kernel` sind
`@llvm_only` und stehen im VBC-Interpreter nicht zur Verfügung; volatile
Registerprimitive in `lowlevel.mmio` werden auf beiden Stufen unterstützt.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| Element | Signatur / Typ | Beschreibung |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | Portable Momentaufnahme der CPU-Fähigkeiten des Ziels. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | Maximale SIMD-Registerbreite des Ziels in Bits. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | Bevorzugte SIMD-Registerbreite des Ziels in Bits. |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

Volatile Speicherzugriffe auf Memory-Mapped-I/O-Register und Speicherbarrieren,
gemeinsam genutzt von Bare-Metal-Treibern (`core.sys.mmio`) und
Low-Level-Synchronisation. Sowohl der Interpreter als auch natives AOT
emittieren volatile Zugriffe in Registerbreite (Zeiger müssen auf aktiven,
natürlich ausgerichteten Speicher zeigen).

```verum
// Volatile Register-Lade- und -Speicheroperationen
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// Speicherbarrieren (BarrierKind wird von core.sys.mmio re-exportiert)
public type BarrierKind is
    | Compiler    // Verhindert nur Umordnung durch den Compiler
    | Acquire     // Lade-Barriere
    | Release     // Speicher-Barriere
    | AcqRel      // Acquire + Release
    | SeqCst;     // Vollständige sequenzielle Konsistenz

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // Data Synchronization Barrier

@intrinsic("isb")
public fn isb();   // Instruction Synchronization Barrier
```

Auf gehosteten Zielen (Interpreter und AOT) ist `barrier(kind)` derzeit ein
No-Op-Wrapper, während `volatile_load_acquire` / `volatile_store_release` und
die atomaren Intrinsics explizite Ordnungssemantik tragen; Kernel- und
Embedded-Builds kombinieren `volatile_*` mit `dsb()` und `isb()`.


### `lowlevel/x86_64.vr` (nur x86_64) {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// Bitmanipulation
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Kryptographisch
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// Privilegiert & Kernel-Steuerung
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// Timing / Serialisierung
rdtsc / rdtscp / mfence / lfence / sfence / pause

// Port-I/O
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (nur aarch64) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// Jedes Fähigkeitsfeld trägt das Präfix `has_`, einschließlich der hier
// zuvor abgekürzten; `sve_width` ist das einzige UInt32.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // der portable Alias
cpu_features() -> Aarch64CpuFeatures

// NEON-Gleitkomma
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON-Ganzzahl
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Skalarprodukt (akkumulierend: acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// Kryptographisch
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// LSE-Atomics
ldadd_i64 / swp_i64 / cas_i64

// Systemregister & Ausnahmen
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// Speicherbarrieren
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Cache & TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// Hinweise
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Start-Einstiegspunkte
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Interrupt-Prologe / -Epiloge & Interrupt-Steuerung
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## Querverweise {#cross-references}

- **[simd](/de/docs/stdlib/simd)** — höherwertige Wrapper rund um SIMD-Intrinsics.
- **[math](/de/docs/stdlib/math)** — libm-, Tensor- und GPU-Schichten, die auf diesen Intrinsics aufbauen.
- **[mem](/de/docs/stdlib/mem)** — CBGR verwendet die Atom- und Speicher-Intrinsics.
- **[sys](/de/docs/stdlib/sys)** — Syscall-Intrinsics steuern Plattformoperationen.
- **[Sprache → Attribute](/de/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
