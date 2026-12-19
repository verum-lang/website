---
sidebar_position: 5
title: intrinsics
description: "700+ Compiler-Intrinsics — Arithmetik, Bitoperationen, Gleitkomma, Speicher, atomare Operationen, Tensoren, GPU, Laufzeit, Low-Level."
status: partial
locale: "de"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "8e42afac8db60021"
slug: "/de/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Compiler-Intrinsics {#core-intrinsics-compiler-intrinsics}

Die vom Compiler bereitgestellte Brücke zwischen Verum-Code und CPU-/Laufzeitoperationen.
Höherwertige Stdlib-Module kapseln diese mit sicheren APIs; diese Seite listet die
rohe Oberfläche für Laufzeitautoren, Treiberentwickler und Mikrooptimierungsspezialisten auf.

**~700 öffentliche Intrinsics** in 26 Dateien, nach Kategorien gruppiert.

| Kategorie | Datei | Ungefähre Anzahl |
|---|---|---|
| [Arithmetik](#arithmetic) | `arithmetic.vr` | 100+ |
| [Bitoperationen](#bitwise) | `bitwise.vr` | 40+ |
| [Gleitkomma](#float) | `float.vr` | 100+ |
| [Atomare Operationen](#atomic) | `atomic.vr` | 80+ |
| [Speicher](#memory) | `memory.vr` | 50+ |
| [Typinformationen](#type-info) | `type_info.vr` | 10 |
| [Konvertierung](#conversion) | `conversion.vr` | 40+ |
| [Steuerung](#control) | `control.vr` | 20 |
| [Plattform](#platform) | `platform.vr` | 10 |
| [SIMD](#simd) | `simd.vr` | 10 |
| [Tensor](#tensor) | `tensor.vr` | 70+ |
| [GPU](#gpu) | `gpu.vr` | 50+ |
| [Laufzeit](#runtime) | `runtime/*.vr` | 80+ |
| [Low-Level](#low-level) | `lowlevel/*.vr` | 90+ |

Annotationen, denen Sie begegnen werden:
- `@vbc_direct_lowering` — VBC (Verum Bytecode) besitzt einen dedizierten Opcode.
- `@llvm_only` — nur bei Absenkung nach LLVM verfügbar (nicht im VBC-Interpreter).
- `@requires_runtime` — benötigt eine bestimmte Laufzeitfunktion (Threads usw.).
- `@inline(always)` — der Compiler wird immer inlinen.
- `@target_feature("…")` — erfordert ein bestimmtes CPU-Feature.

---

## Nicht implementierte Intrinsic-Schlüssel {#unimplemented-intrinsic-keys}

Eine mit einem nicht registrierten `@intrinsic`-Schlüssel deklarierte Funktion löst beim Aufruf einen Trap aus.
Beispielsweise erfordert die Ableitung eines öffentlichen Ed25519-Schlüssels `verum.ed25519.keygen`.
Die Diagnose nennt den fehlenden Schlüssel. Die X25519-Skalarmultiplikation besitzt eine
registrierte VBC-Operation.

Die folgenden Familien enthalten noch Operationen ohne registrierte Implementierung.
Die Zahlen beziehen sich auf eindeutige Schlüssel im Quellbaum. Die Zielauswahl kann eine
Deklaration aus einem bestimmten Build ausschließen.

| Familie | Schlüssel | Betroffener Code |
|---|---|---|
| `verum.crypto.*` | 54 | Beschleunigte Digest- und Cipher-Backends |
| `verum.libm_deterministic.*` | 34 | Reproduzierbare Gleitkommaoperationen |
| `verum.quic.*` | 17 | QUIC-Transport |
| `verum.tls.*` | 17 | TLS-Record-Schicht |
| `verum.k8s.*` | 12 | Kubernetes-Client |
| `verum.p256.*` | 10 | NIST P-256 |
| `verum.bpf.*` | 11 | Laden von eBPF-Programmen |
| `verum.spiffe.*` | 11 | SPIFFE-Identität |
| `verum.h3.*` | 10 | HTTP/3-Client und -Server |
| `verum.pq.*` | 9 | Post-Quanten-Signaturen und Schlüsselkapselung |
| `verum.vault.*` | 9 | Vault-Secrets |

Der [Precompiler-Bericht](/de/docs/tooling/cli) identifiziert betroffene Module und
Operationen in einem bestimmten Build. Eine deklarierte API kann beim Aufruf weiterhin fehlschlagen.

## Konformitätsstatus nach Submodul {#conformance-status-by-submodule}

Statusangaben folgen der [Statuskonvention](./status-convention.md); die
detaillierten Befunde je Modul befinden sich in `core-tests/intrinsics/<module>/audit.md`.
„Beide Stufen“ bedeutet, dass die Suite sowohl unter `verum test --interp` ALS AUCH `--aot` besteht.

| Submodul | Status | Stand |
|---|---|---|
| `arithmetic` | ⚠️ teilweise | Für Ganzzahl-Addition, -Subtraktion und -Multiplikation verwenden generische geprüfte (`checked`) und sättigende (`saturating`) Funktionen den deklarierten Wertebereich der Operanden. Andere Operationsfamilien erfordern eine gesonderte Validierung. |
| `bitwise` | ✅ vollständig | Beide Stufen grün (127/127). |
| `float` | ⚠️ teilweise | Interp 85 aktiv; 7 Pins (`roundeven/rint/nearbyint`, `minimum/maximum`, `is_subnormal`/Vorzeichen-Klassifizierung benötigen Opcodes); AOT-libm-Cluster offen (`fneg`/`fms`, `hypot`/`cbrt`/`expm1`/`log1p`/`powi`). |
| `memory` | ⚠️ teilweise | Operationen auf Wertebene und die Rohzeiger-Brücke sind abgedeckt. `memcpy`, `memmove`, `memset`, `memcmp` und `secure_zero` akzeptieren entweder eine Ganzzahl-Adresse oder einen Zeiger, und `ptr_is_aligned_to` ist verfügbar. |
| `atomic` | ⚠️ teilweise | Interp 30/30; AOT 25/30 (`(observed, succeeded)`-Tupel bei Compare-and-Swap unter AOT — ATOMIC-CAS-AOT). |
| `type_info` | teilweise | Typeigenschaften bewahren Deklarationszeugen in beiden Ausführungsstufen. `needs_drop<T>()` liest den deklarierten Destruktionsplan; unvollständige Zeugen werden abgelehnt. |
| `conversion` | ⚠️ teilweise | Endian-Byte-Ergebnisse weisen Darstellungsfehler im Interpreter und unter AOT auf; siehe [Einschränkungen bei der Byte-Konvertierung](#byte-conversion-limitations). Die Float32-Bit-Reinterpretation hat ebenfalls eine AOT-Einschränkung. |
| `control` | ⚠️ teilweise | Beide Stufen 36/36; 1 Pin (generisches `expect<T>`-Ergebnis unter Arithmetik falsch getaggt). |
| `platform` | ✅ vollständig | Beide Stufen grün. |
| `tensor` | ⚠️ teilweise | Die vollständige Oberfläche läuft unter dem Interpreter mit echten CPU-Kerneln, und die Konformitätssuite besteht ohne übersprungene Tests. Das von jedem Tensor-Intrinsic verwendete Wire-Format — `[dst][mode?][arg-registers]` — ist nun eine gemeinsame Autorität für Emitter und Interpreter; ein früheres Audit stellte fest, dass rund dreißig von siebzig Operationen davon abgewichen waren, weshalb die Op-Tabellen auf dieser Seite gegen die Enums verifiziert statt manuell gepflegt werden. **Ahead of time:** Die Kernoperationen (`new`, `fill`, `from_slice`, Elementzugriff, `binop`, `unop`, `matmul`, `reduce`, `reshape`, `transpose`, `softmax`, `clone`) kompilieren zu echtem Code; jede andere Operation löst einen Laufzeitfehler aus, der sich selbst benennt, anstatt zur Link-Zeit fehlzuschlagen. |
| `simd` / `gpu` | ❔ undokumentiert | Keine der beiden Oberflächen ist bisher dokumentiert. `simd` wartet auf die Behebung eines Namensauflösungsdefekts, der die Intrinsic-Suche nichtdeterministisch macht, sowie auf die Bereitstellung der Splat- und Reduce-Operationen; `gpu` wartet auf eine Korrektur seiner Operandenform und auf seine erste Konformitätssuite. Behandeln Sie beide als nicht verfügbar statt als ungetestet. |
| `lowlevel/*` | ⚠️ teilweise | Architektur-Dateien (x86_64/aarch64/kernel/mmio) nur per Audit (privilegiert/`@llvm_only`). Die plattformübergreifende Oberfläche des Umbrella-Moduls (`CpuCapabilities`, `detect_capabilities()`, SIMD-Breitenkonstanten) ist durch die Suite abgedeckt; **CFG-CONST-SELECT-1** gepinnt (`@cfg` auf `const`-Elementen wählt den Fallback-Zweig — `MAX_SIMD_WIDTH` = 128 auf aarch64). |
| `runtime/tier,time,text,mem_raw,cbgr` | ⚠️ teilweise | Vollständige Suiten, Interp grün; siehe Audits für modulbezogene AOT-Restpunkte. |
| `runtime/sync` | ⚠️ teilweise | Interpreter-Kontrollen und gezielte AOT-Prüfungen unter `--exact` decken die deklarierten Referenzstufen- und Mutabilitätssignaturen ab. |
| `runtime/os` | ⚠️ teilweise | Unit + Integration + **Eigenschaftsgesetze** (Round-Trip-Identität über eine UTF-8-Domäne, Seek-Algebra, Lösch-Lebenszyklus) — 9/9 Interp. |
| `runtime/io` | ⚠️ teilweise | Unit + **Engine-Algebra-Eigenschaftsgesetze** (fd-freie Drift-Sonden) — 6/6 Interp. Die Registrierungsoberfläche gehört zu den Netz-Suiten. |
| `runtime/tls` | ⚠️ teilweise | Slot-Algebra und das Verhalten bei fehlenden Slots verfügen über Regressionskontrollen: Das Lesen eines fehlenden Slots liefert einen Nullzeiger. |
| `runtime/scripting` | ⚠️ teilweise | Interpreter-Kontrollen decken Ergebnisklassifizierung, sticky `last_error_kind`, Globals, Sandbox-Fuel und List-Marshaling ab. AOT meldet fehlgeschlagene Ergebnisart 4, da es keinen Compiler-Hook hat. |
| `runtime/async_ops` / `runtime/syscall` | ❔ undokumentiert | Bewusste Ausnahmen nur per Audit: Die Async-Oberfläche ist unter `core-tests/async/intrinsics/` auf Konformität getestet; rohe Syscalls sind eine Portabilitätsfalle (plattformspezifische Nummern). |
| `mod`-Umbrellas | ⚠️ teilweise | Explizite Re-Export-Listen grün gepinnt. **UMBRELLA-REEXPORT-RESOLVE-1**: Wildcard-Re-Exports über geschweifte Umbrella-Mounts lösen pro Lauf NICHTDETERMINISTISCH auf (Map-Walk-Namensindex) — Akzeptanzblöcke in den Suiten hinterlegt. |

Offene übergreifende Fehlerklassen: MEM-PTR-DEREF-TIER0-1,
UMBRELLA-REEXPORT-RESOLVE-1, ARCHIVE-GENERIC-BODY-NIL-1 (eingebackene generische
Rümpfe vs. lokale Zwillinge — behoben durch SERIALIZE-STUB-IDENTITY-1/v20 für die
Arithmetik-Batterie; breiterer Sweep ausstehend), LITERAL-SIZED-ALIAS-COERCE-1
(bloße `Int`-Literale vs. `USize`/`ISize`-Parameter eingebackener freier Funktionen),
CFG-CONST-SELECT-1, INTERP-SWEEP-ISOLATION-1 (threads=16 testübergreifende
Verunreinigung).

---

## Arithmetik {#arithmetic}

Generische Arithmetik über `T: Numeric`. Mehrere Varianten decken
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
checked_rem / checked_neg / checked_shl / checked_shr

// Überlaufmeldend — liefern (Ergebnis, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr

// Umlaufend (Wrapping) — modulare Arithmetik, kein Überlauf
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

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

### Konformitätsstatus — Arithmetik ⚠️ teilweise {#conformance-status-arithmetic-partial}

Suite: `core-tests/intrinsics/arithmetic/`
(Unit + Eigenschaft + Integration + Regression + `audit.md`).
**106 aktive Tests GRÜN unter `--interp`; 42 `@ignore`-Pins.**

**Verifiziert (Interp):** `add` `sub` `mul` `div` `rem` `neg` `abs`
`abs_signed` `signum`; `checked_add/sub/mul/div` (+ `_u64`);
`add_overflow` `sub_overflow` `mul_overflow` **sowie die
`overflowing_add/sub/mul`-Aliase**; `wrapping_add/sub/mul/neg/shl/shr`
(Int) und die breitenspezifischen `wrapping_*_u8/_i8/_u32`;
`saturating_mul/neg/abs` und `saturating_*_u8/_u16/_u32/_i32`;
`ilog2`. Die Arithmetik-Suite prüft außerdem `min`, `max` und `clamp` auf
kleinen Ganzzahlen. Diese generischen freien Funktionen verwenden in ihren Quelldefinitionen
die Gleitkommafunktionen `minnum` und `maxnum`. Für eine exakte Ganzzahlordnung verwenden Sie
die Empfängermethoden `x.min(y)`, `x.max(y)` und `x.clamp(lo, hi)`.

**Arithmetik-Absenkung (Lowering):**

- **Vergleichs-Wrapper `eq/ne/lt/le/gt/ge`** — `emit_intrinsic_direct_opcode`
  hatte keinen Zweig für die DirectOpcodes `EqI/NeI/LtI/LeI/GtI/GeI`, sodass diese
  Bool-zurückgebenden Wrapper auf ein `LoadNil`-Fallback (nil-Stub) zurückfielen. Geben nun
  `CmpI` aus. GRÜN.
- **`overflowing_add/sub/mul`** — fehlende Registry-Aliase hinzugefügt (sie hatten
  keinen Eintrag und wurden stillschweigend auf `nil` abgesenkt). GRÜN.
- **`checked_neg`- / `checked_abs`-Breite** — die generischen Formen geben nun die
  Bytes `width=64, signed=1` aus, die die Handler `CheckedNeg`/`CheckedAbs` des Interpreters
  lesen (korrekt für AOT + direktes `@intrinsic` + frischen Benutzer-Wrapper).
  Unter dem Stdlib-Wrapper noch durch die unten genannte Namenskollision blockiert.

**Auflösung gemounteter Namen:**

- **`checked_neg`/`checked_abs` + `saturating_add/sub/neg/abs` — Kollision bloßer Namen
  BEHOBEN.** Diese lösten auf die nicht gemounteten Überladungen `core.math.checked.*`
  auf (die `CheckedResult`/`nil` zurückgaben) statt auf die
  explizit gemounteten Intrinsics-Versionen, weil die Auflösung Kandidaten nach
  Argumenttyp bewertete und ein typisiertes `Int`-Argument (`Int.MAX`) auf die
  konkrete `Int64`-Signatur passte. Ein explizites `mount X.{name}` besitzt nun den bloßen
  Namen. Die Emission der Breiten-Bytes von `SaturatingNeg`/`SaturatingAbs` wurde ebenfalls behoben
  (aufgedeckt, sobald die Kollision sie nicht mehr verdeckte).

**Offene Defekte (gepinnt mit `@ignore`):**

- **(B) Fehlende Registry-Einträge — `is_power_of_two`, `checked_rem`.** Kein
  `lookup_intrinsic`-Eintrag → archivierter Rumpf ist ein `LoadNil`-Stub.
- **(D) Verschachtelter Aufruf-Dispatch — `mul(a, add(b,c))`.** Das äußere Intrinsic wird
  fälschlicherweise als das innere berechnet (`a + b + c` statt `a·(b+c)`).
- **`ARITH-MISSING-INTRINSICS-1`.** `overflowing_neg/shl/shr`,
  `wrapping_div/rem/abs`, `wrapping_next_power_of_two`, `widening_mul[_signed]`,
  `carrying_add`, `borrowing_sub`, `checked_shl/shr`,
  `checked_next_power_of_two`, `ilog10`, `leading_sign_bits`, `saturating_div`
  haben noch keine Registry-/Dispatch-Implementierung.

Bis (A)–(D) behoben sind, bevorzugen Sie Operatorformen (`==`, `<`, `+`, `*`, …) und die
breitenspezifischen Intrinsics (`saturating_add_u32`, …) gegenüber den generischen freien
Funktionen.

---

## Bitoperationen {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: Int) -> T      shr (arith)  lshr (logisch)  ashr (arith)
rotl<T>(a, n) -> T          rotr<T>(a, n) -> T
fshl<T>(a, b, n) -> T       fshr<T>(a, b, n) -> T       // Funnel-Shift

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

### Konformitätsstatus — Bitoperationen ✅ vollständig {#conformance-status-bitwise-complete}

Suite: `core-tests/intrinsics/bitwise/`
(Unit + Eigenschaft + Integration + Regression + `audit.md`).
**Beide Stufen GRÜN über `verum test`: Interp 127/127, AOT 127/127; 0 `@ignore`.**
Jede öffentliche Funktion wird getestet; Gesetze der Booleschen Algebra (Kommutativität,
Assoziativität, De Morgan, Distributivität, Idempotenz) und Invarianten der Bitmanipulation
(Involutionen, Popcnt-Erhaltung, Rotationsinverse) sind durch die Eigenschaftssuite
abgesichert.

**Bitoperationen-Absenkung** (Registry, Codegen, Interpreter und LLVM):

- **`bitnot` / `lshr` / `ashr` gaben `nil` zurück.** Die Registry enthielt nur die
  semantischen *Wrapper*-Namen (`bitand` …); die maßgeblichen `@intrinsic`-Rumpfnamen
  (`and`/`or`/`xor`/`not`) sowie die logischen/arithmetischen Rechtsverschiebungen waren
  nicht registriert. Nun bilden `and`/`or`/`xor`/`not` → `Band`/`Bor`/`Bxor`/`Bnot`,
  `lshr` → `Ushr`, `ashr` → `Shr` ab; der fehlende `Ushr`-Ausgabezweig wurde ergänzt.
- **`clz_u32`/`ctz_u32` ignorierten die Breite** (`clz_u32(1)` war `63`, nicht `31`).
  Neue breitenkorrekte Inline-Sequenzen.
- **`byte_swap_bits` war nicht registriert.** Neue `bswap ∘ bitreverse`-Inline-Sequenz.

**Stufe 1 (AOT):** Die Bitoperationen-Suite besteht **127/127 unter `verum test --aot`**.
Dies erforderte eine systemische Compiler-Korrektur (`SYSTEMIC-AOT-EAGER-CORE-1`): Das Test-Harness
schreibt seine zusammengeführte Datei innerhalb des `core`-Cogs, und
`load_project_modules` lud das *gesamte* `core`-Crate eager als Projekt
— wodurch unerreichbare Stdlib-Module in die native Codegenerierung gezogen wurden und bei
undefinierten Blattfunktionen abbrachen. Im `Normal`-Build-Modus wird das Stdlib-`core`-Cog nun
ausschließlich aus dem eingebetteten vorkompilierten Archiv bedient und niemals
eager als Projekt kompiliert, was AOT für **jede** `core-tests`-Suite freischaltet.

---

## Gleitkomma {#float}

```verum
// Elementar
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int) -> T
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

infinity<T>() -> T        nan<T>() -> T         epsilon<T>() -> T
min_positive<T>() -> T    max_float<T>() -> T
```

Laufzeitmodell: VBC-Gleitkommazahlen sind IEEE **f64** (`Float32` wird zur Laufzeit auf f64 erweitert);
die generischen Formen sind nativ f64 und `_f32`/`_f64` tragen ihre Breite. Die meisten
Funktionen werden über einen `MathExtended`-Opcode (~2 ns) aufgerufen.

### Konformitätsstatus — Gleitkomma ⚠️ teilweise {#conformance-status-float-partial}

Suite: `core-tests/intrinsics/float/`
(Unit + Eigenschaft + Integration + Regression + `audit.md`).
**Grün unter dem Interpreter (einige mit `@ignore` versehene Pins); der AOT-Pfad weist noch eine Reihe von Fehlschlägen auf.**

**Gelandete Korrekturen:**

- **`trunc` gab seine Eingabe unverändert zurück** — Gleitkomma-`trunc<T>` teilte sich den bloßen
  `@intrinsic("trunc")`-Namen mit Ganzzahl-`conversion.itrunc` (was ein wirkungsloses
  `Mov` bei i64/f64-Breite ist). Gleitkomma-`trunc` wurde auf das dedizierte `trunc_f64`
  (Rundung gegen Null) umgeleitet.
- **`fneg` → `nil` (und `fms` Müllwerte)** — `fneg` hatte keinen Registry-Eintrag; es wurde
  als Alias auf das polymorphe `neg` (`PolyNeg`, gleitkommabewusst) gelegt. Behebt `fneg` + `fms`.
- **`epsilon`/`min_positive`/`max_float` → `nil`** — verwendeten nicht registrierte
  `@intrinsic`-Namen; sind jetzt einfache IEEE-754-Literale.

**Offen — Interp (benötigen neue Opcodes):**

- `FLOAT-ROUNDMODES-1` — `roundeven`/`rint`/`nearbyint` (Rundung auf gerade Zahl bei Gleichstand).
- `FLOAT-MINMAX-1` — `minimum`/`maximum` (IEEE 754-2019, NaN-propagierend).
- `FLOAT-CLASSIFY-1` — `is_subnormal`/`is_sign_negative`/`is_sign_positive`.

**Offen — nur AOT (`FLOAT-AOT-LIBM-1`, Interp grün):** `fneg`/`fms` (der
`PolyNeg`-AOT-Pfad negiert keine Gleitkommazahlen) und die von libm gestützten
`hypot`/`cbrt`/`expm1`/`log1p`/`powi` (AOT-Absenkung).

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

Die generischen Wrapper sind für den Laufzeiteinsatz noch nicht vollständig qualifiziert. Ihre aktuellen VBC-Aliase
wählen selbst für einen schmaleren Typ 64-Bit-Operationen; verwenden Sie für solchen Speicher die expliziten
breitenspezifischen Primitive. Generische Weiterleitungsfunktionen können
ebenfalls mit `E312` abgelehnt werden, während der Prüfer die Herkunft gespeicherter Referenzen nachweist. Diese Einschränkungen liegen im generischen Wrapper-Pfad, unabhängig
von der Abfrage der Zielfähigkeit. Siehe die
[Intrinsic-Dispatch-Implementierung](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### VBC-direkte breitenspezifische Primitive {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/ptr(ptr, order)
atomic_store_u8/u16/u32/u64/i32/ptr(ptr, value, order)
atomic_cas_u32/u64/i32/ptr(ptr, old, new, s, f) -> Result<T, T>
atomic_fetch_add_u32/u64/u16(ptr, delta, order) -> T
atomic_fetch_sub_u32/u64
atomic_fetch_and_u32/u64/u16         atomic_fetch_or_u64      atomic_fetch_xor_u64
atomic_exchange_u32/u64/i32(ptr, new, order) -> T
```

### Int-Größe (Plattform-Zeigerbreite) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

`atomic_cas_*` liefert ein Paar `(observed_value, succeeded)`: Bei Erfolg gilt
`observed == expected` und der neue Wert wird eingesetzt; bei Fehlschlag ist `observed`
der aktuelle Wert und die Zelle bleibt unberührt. Die `ORDERING_*`-Konstanten bilden die
`UInt8`-Stärkestufenleiter (`Relaxed`=0 … `SeqCst`=4), die von den breitentypisierten Intrinsics
verwendet werden; der `MemoryOrder`-ADT ist die typisierte Oberfläche darüber.

### Konformitätsstatus — atomare Operationen ⚠️ teilweise {#conformance-status-atomic-partial}

Suite: `core-tests/intrinsics/atomic/`
(Unit + Eigenschaft + Integration + Regression + `audit.md`).
**Grün unter dem Interpreter; etwa die Hälfte der Suite schlägt unter AOT fehl.**

Ein einthreadiger Konformitätstest sichert die **Wertesemantik** jeder Operation
(Read-Modify-Write-Ergebnis + zurückgegebener vorheriger Wert) über einer aktiven atomaren Zelle ab,
nicht die Thread-übergreifende Ordnung. **Es war keine Korrektur an atomaren Intrinsics nötig** — die vollständige
operative Oberfläche (Load/Store, `fetch_add/sub/and/or/xor`, `exchange`,
Compare-and-Swap, Barrieren) ist unter Interp korrekt.

**Offen — nur AOT (`ATOMIC-AOT-RAWPTR-1`):** Die 14 operativen Tests steuern
atomare Operationen über einen Rohzeiger `List.as_mut_ptr()`; dieser AOT-Rohzeiger-/
`List`-Backing-Pfad schlägt fehl (selbst `store`/`load`), gehört also zur selben Fehlerfamilie wie der
Byte-Array-AOT-Defekt und liegt nicht an den atomaren Operationen. Der `MemoryOrder`-ADT + ORDERING-Konstanten
+ Barrieren bestehen auf beiden Stufen. Thread-übergreifende Ordnungssemantik gehört in
eine Nebenläufigkeits-Suite (hier außerhalb des Umfangs).

---

## Speicher {#memory}

```verum
// Blockoperationen
memmove(dst: *mut Byte, src: *const Byte, n: Int)
memcpy(dst, src, n)
memset(dst, byte: Byte, n)
memcmp(a, b, n) -> Int

// Typisiert
copy<T>(dst: *mut T, src: *const T, count: Int)
copy_nonoverlapping<T>(dst, src, count)           // UB bei Überlappung
swap<T>(a: *mut T, b: *mut T)
replace<T>(ptr: *mut T, value: T) -> T
forget<T>(value: T)                                // Leck, kein Drop
transmute<S, D>(value: S) -> D                    // Bits neu interpretieren

// Zeiger
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: Int)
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
slice_get_unchecked<T>(s: &[T], i: Int) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: Int) -> &mut T
slice_subslice<T>(s: &[T], start, end) -> &[T]
slice_split_at<T>(s: &[T], at: Int) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: Int) -> (&mut [T], &mut [T])

// Rohinitialisierung
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Einzelregister-Operationen aus core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Unsichere Blockoperationen aus core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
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
`zeroed<T>()` direkt `T` zurück. Initialisieren Sie den Speicher von `uninit<T>()`,
bevor Sie ihn lesen oder droppen. Verwenden Sie das Ergebnis von `zeroed<T>()` nur dann als Wert,
wenn das reine Null-Bitmuster für `T` gültig ist.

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
Adresse, der möglicherweise die natürliche Ausrichtung von `T` fehlt. Der Aufrufer benötigt weiterhin
einen aktiven, lesbaren oder beschreibbaren Bereich, der den vollständigen Wert abdeckt. Ein aus dem
Speicher gelesener Wert muss eine für seinen deklarierten Typ gültige Darstellung besitzen.
Rufen Sie `volatile_copy` und `volatile_set` innerhalb eines `unsafe`-Blocks auf. Die Anzahl zählt
in Elementen. Übergeben Sie eine konkrete Ganzzahl der Breite 8, 16, 32 oder 64 Bit, `Float32`,
`Float64`, `Bool` oder `Char`. Ein offener Typparameter oder ein Record derselben
Größe kann den Elementtyp nicht festlegen.

Für eine Anzahl ungleich null stellen Sie ausgerichtete Zeiger und ausreichend beschreibbaren Platz
am Ziel bereit. Ein Kopiervorgang benötigt außerdem initialisierte, lesbare Quellelemente.
Überlappende Bereiche sind erlaubt. Eine Selbstkopie führt dennoch jeden volatilen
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

### Konformitätsstatus — Konvertierung ⚠️ teilweise {#conformance-status-conversion-partial}

Suite: `core-tests/intrinsics/conversion/`
(Unit + Eigenschaft + Integration + Regression + `audit.md`).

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
unreachable() -> !                   // UB-Hinweis
debugtrap()                          // Haltepunkt
nop()                                 // No-Op-Platzhalter
assume(cond: Bool)                    // Optimierer-Hinweis
likely(cond: Bool) -> Bool            // Sprungvorhersage-Hinweis
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T)
prefetch_write<T>(p: *mut T)

panic(msg: Text) -> !
abort() -> !                          // sofort; kein Unwinding
debug_assert(cond, msg)
unreachable_unchecked(msg) -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> Never

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // OS-RNG
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` führt einen synchronen Callback aus und liefert dessen Wert in `Result.Ok`. Wenn es eine Panic abfängt, ist der Fehler ein `IntrinsicPanicInfo`. Rufen Sie `message()` auf, um dessen Text auszuleihen, und `location()`, um eine optionale ausgeliehene `IntrinsicSourceLocation` zu erhalten. Lesen Sie die Stelle mit `file()`, `line()`, `column()` und `offset()`. Der `panic_impl`-Einstieg liefert Datei, Zeile und Spalte und zeichnet einen Offset von null auf. [Panic-Payload-Tests](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Konformitätsstatus — Steuerung ✅ Werte-Oberfläche (beide Stufen) {#conformance-status-control-value-surface-both-tiers}

**Grün sowohl im Interpreter als auch unter AOT** (ein mit `@ignore` versehener Pin), über
`core-tests/intrinsics/control/` (`verum test`).

Die **Sprungvorhersage-Intrinsics** (Branch-Hints) sind semantisch transparent — sie steuern den
Optimierer, müssen aber ihren primären Operanden unverändert zurückgeben: `likely(c)` /
`unlikely(c)` geben `c` zurück, und `expect<T>(v, hint)` gibt `v` zurück (der Hinweis ist
nur beratend).

**Gelandete Korrektur (`CONTROL-EXPECT-NIL`):** `likely` / `unlikely` / `expect` werden alle
auf `@intrinsic("expect", value, hint)` abgesenkt, was **keinen Registry-Eintrag** hatte —
sodass der Name zu `LoadNil` aufgelöst wurde und jeder Branch-Hint-Aufruf `nil` zurückgab.
`expect` wurde mit der Inline-Sequenz für identisches `Mov` des ersten Arguments registriert
(es gibt den Wert zurück und ignoriert den Hinweis-Operanden). Auf beiden Stufen behoben.

Als grün verifiziert: Branch-Hint-Identität (Int / Bool / Text), `nop()` /
`assume(true)` / `debug_assert(true)` als aufrufbare No-Ops, `random_float()` ∈
`[0.0, 1.0)`, `random_u64()` nicht-konstant sowie Hinweise eingebettet in realistischen
Kontrollfluss (eine heiße `likely`-Schleife, ein seltener `unlikely`-Zweig), die
identische Ergebnisse zur Form ohne Hinweise berechnen.

**Bekannter Restpunkt (mit `@ignore` versehen):** Generisches `expect<T>` gibt den Wert mit einer
falsch getaggten (geboxten) Darstellung zurück — korrekt für Vergleich/Ausgabe/Zuweisung, aber
**Arithmetik auf dem Ergebnis liefert Müllwerte** (`acc + expect(i*i, 0)`); die
nicht-generischen `likely` / `unlikely` sind nicht betroffen.

Panic-Payload-Tests decken normale Callback-Ausführung und die Wiederherstellung einer lokalisierten Panic im Interpreter ab, einschließlich der Ausführung aus serialisiertem Bytecode. Die Steuerungs-Konformitätssuite listet die verbleibende Abdeckung für divergierende und Prefetch-Operationen auf. [Steuerungs-Konformitätsaudit](https://github.com/verum-lang/verum/blob/main/core-tests/intrinsics/control/audit.md)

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

Lane-basierte Primitive. Die höherwertige API befindet sich in [`simd`](/de/docs/stdlib/simd).

```verum
simd_extract<V, T>(v: V, lane: Int) -> T
simd_insert<V, T>(v: V, lane: Int, value: T) -> V
simd_shuffle<V, const MASK: [UInt32]>(a: V, b: V) -> V

simd_reduce_add<V, T>(v: V) -> T
simd_reduce_mul<V, T>(v: V) -> T
simd_reduce_min<V, T>(v: V) -> T
simd_reduce_max<V, T>(v: V) -> T

simd_reduce_and<V, T>(v: V) -> T
simd_reduce_or<V, T>(v: V) -> T
simd_reduce_xor<V, T>(v: V) -> T
```

---

## Tensor {#tensor}

Laufzeit-Tensorberechnung über **opake Handles** (`Int` auf der Oberfläche,
bis der dedizierte Handle-Typ bereitsteht). Stützt
`math.tensor` und den Autodiff-Stack. Der Interpreter führt echte
CPU-Kernel aus (`interpreter/tensor.rs`; SVD/QR/eig/einsum/conv2d
enthalten); Stufe 1 senkt auf `verum_tensor_*`-IR-Rümpfe ab.

**Wire-Vertrag.** Jedes Tensor-Intrinsic emittiert
`TensorExtended` mit den Operanden `[dst][mode?][arg-registers…]` — alle
Werte kommen in Registern an, niemals als Inline-Immediates, und der
Operanden-Byte-Umschlag (nicht die Lesezugriffe des Zweigs) rückt den Instruktionsstrom
weiter. Dies ist die einzige Autorität, die von Emitter,
Interpreter-Zweigen und AOT-Absenkung geteilt wird.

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
einschließlich F32- und Ganzzahl-Tensoren.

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
`tensor_cumulative`: 0 sum · 1 prod.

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
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float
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

### Einzelausgabe-Verträge (bis die Mehrfachausgabe-Oberfläche bereitsteht) {#single-output-contracts-until-the-multi-output-surface-lands}

Die `.vr`-Oberfläche liefert EINEN Handle zurück, sodass jede Zerlegung ihren
dokumentierten **Hauptfaktor** zurückgibt: `tensor_qr → Q`,
`tensor_svd → Singulärwerte`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → Eigenwerte`, `tensor_topk → Werte`,
`tensor_split`/`split_at → Liste von Handles`. Die vollständige Mehrfaktor-Oberfläche
wird noch ergänzt.

### Stufen-Vertrag {#tier-contract}

* **Interpreter (Stufe 0)** — vollständige Oberfläche, echte Kernel;
  Konformität: `core-tests/intrinsics/tensor`.
* **AOT (Stufe 1)** — die Kerngruppe (`new`/`fill`/`from_slice`/
  Elementzugriff/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) besitzt echte IR-Rümpfe; jede andere Operation
  senkt derzeit zu einer **lauten Laufzeit-Panic** ab, die die Operation benennt
  (`"<op>: no Tier-1 lowering yet"`), anstatt zu einem
  deklarierten-aber-undefinierten `extern`, sodass eine nicht unterstützte Operation dort fehlschlägt,
  wo Sie sie aufgerufen haben, statt zur Link-Zeit. Achsenbeachtendes Reduce und Softmax
  gehören zu denen, die noch nicht abgesenkt sind.

### Offene Defekte {#open-defects}

| Einschränkung | Was das für Sie bedeutet |
|---|---|
| Broadcasting liefert nichts für eine Zeilen-Kachel gegen eine Matrix | Erweitern Sie den Operanden vor der Operation explizit. |
| `det` und `trace` antworten über den falschen Wertkanal | Ihre Ergebnisse sind nicht verwendbar; berechnen Sie sie stattdessen aus einer Faktorisierung. |
| Reduktion und Softmax ignorieren `axis`, wenn sie ahead of time kompiliert werden | Sie reduzieren über alles. Unter dem Interpreter wird `axis` berücksichtigt. |
| Ein Tensor-Handle trägt keinen Header | Er wird in einem f-String als Rauschen dargestellt, und Tensoren werden nicht freigegeben — eine langlaufende Schleife wächst. |
| Der Elementzugriff ignoriert die Strides einer Ansicht | Lesen Sie über den Basistensor statt über eine Ansicht. |

---

## GPU {#gpu}

Orchestrierungs-Intrinsics, die von `math.gpu` und `@kernel` verwendet werden.

```verum
// Geräteverwaltung
gpu_get_device() -> GpuDevice
gpu_set_device(id: Int)
gpu_device_reset()
gpu_mem_info() -> (free: Int, total: Int)
gpu_can_peer(a, b) -> Bool
gpu_enable_peer(a, b) / gpu_disable_peer(a, b)

// Allokation
gpu_malloc<T>(count: Int) -> GpuBuffer<T>
gpu_malloc_managed<T>(count: Int) -> GpuBuffer<T>
gpu_free(buf)
gpu_pin_memory<T>(host: *mut T, count) / gpu_unpin_memory
gpu_prefetch(buf, device_id)

// Transfers
gpu_memcpy(dst, src, bytes, kind: TransferKind)
gpu_memcpy_async(dst, src, bytes, kind, stream)
gpu_memcpy_h2d / d2h / d2d
gpu_memset / gpu_memset_async

// Streams & Events
gpu_stream_create()                          gpu_stream_create_prio(priority)
gpu_stream_destroy(stream)                   gpu_stream_query(stream) -> Bool
gpu_stream_wait_event(stream, event)
gpu_sync(stream) / gpu_sync_all()

gpu_event_create()                           gpu_event_create_f()
gpu_event_destroy(event)                     gpu_event_record(event, stream)
gpu_event_sync(event)                        gpu_event_query(event) -> Bool
gpu_event_elapsed(start, stop) -> Float

// Kernel-Start
gpu_launch(grid, block, kernel, args)
gpu_launch_coop(grid, block, kernel, args)

// Graph-API (Aufzeichnung + Wiedergabe)
gpu_graph_create() / gpu_graph_destroy
gpu_graph_begin(stream) / gpu_graph_end(stream)
gpu_graph_inst(graph) -> GpuExecutable
gpu_graph_launch(exec, stream)

// Aufzählung
gpu_enumerate_cuda() -> List<GpuDevice>
gpu_enumerate_metal() -> List<GpuDevice>
gpu_enumerate_rocm() / vulkan()

// Profiling
gpu_marker_push(name: Text)
gpu_marker_pop()
```

---

## Laufzeit {#runtime}

Mit `@requires_runtime` annotierte Intrinsics. Siehe [`runtime`](/de/docs/stdlib/runtime)
für konfigurierte Varianten.

### Async (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Dieses Modul deklariert das rohe Laufzeit-ABI. Seine opaken Handles implementieren
`Future` nicht, und eine Deklaration allein begründet keine Backend-Unterstützung.

Die typisierte Einmal-Polling-Funktion ist
`core.async.intrinsics.future_poll_sync<F: Future>(&mut F) -> Maybe<F.Output>`.
Sie ruft die gewählte `Future.poll`-Implementierung einmal mit einem No-Op-Waker auf und
liefert `Some(value)` für `Poll.Ready(value)` sowie `None` für `Poll.Pending`.
Sie treibt keinen Executor an und plant keine späteren Wakeups.

Die rohen Operationen `@intrinsic("future_poll_sync")` und
`@intrinsic("exec_with_recovery")` besitzen keine Implementierung.
Aufrufe dieser Deklarationen werden von der VM abgelehnt; die AOT-Absenkung lehnt
erreichbare nicht unterstützte Deklarationen ab. Weder ein ausstehendes Ergebnis noch eine erfolgreiche
Wiederherstellung darf aus diesen rohen Operationen abgeleitet werden. Verwenden Sie zum Pollen die typisierte
`Future`-Schnittstelle; Wiederherstellungs-APIs erfordern ihre eigene Implementierung und
Validierung.

Weitere rohe Deklarationen umfassen `spawn_with_env`, `executor_spawn`,
`executor_block_on`, `default_executor`, `spawn_supervised` und
`supervisor_set_parent`. Ihre Verträge verwenden die im Modul deklarierten
`Raw*`-Handle-Typen. Siehe [async](/de/docs/stdlib/async) und
[runtime](/de/docs/stdlib/runtime) für die typisierten APIs und ihre Einschränkungen.

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() / tls_frame_pop()

tls_read_ptr<T>(slot) -> *const T        tls_write_ptr<T>(slot, ptr)
tls_read_i32(slot) / tls_write_i32(slot, v)
tls_read_usize(slot) / tls_write_usize(slot, v)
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
unter den typisierten Zeigern von `core/intrinsics/memory.vr`. Adressen sind einfache
Ganzzahlen (erhalten aus `cbgr_allocate` oder FFI); alle Offsets sind BYTES.

```verum
memcpy(dst: Int, src: Int, n: Int) -> Int      // nicht überlappend
memmove(dst: Int, src: Int, n: Int) -> Int     // überlappungssicher
memset(dst: Int, value: Int, n: Int) -> Int    // füllt value % 256
memzero(dst: Int, n: Int) -> Int
memcmp(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0

strlen(s: Int) -> Int                          // bis zum ersten NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Konformität: `core-tests/intrinsics/runtime/mem_raw/` (Überlappungsgesetze in beide
Richtungen, Erst-NUL-strlen, byte-granulare Adressierung, Plattform-Endianness-Gegenprüfung),
ausgeführt über aktiven `cbgr_allocate`-Blöcken auf beiden Stufen.

### Sync (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(uaddr: *mut Int32, expected, timeout) -> Int
futex_wake(uaddr, n) -> Int                futex_wake_one(uaddr) / futex_wake_all(uaddr)

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Validierung — nicht trappend (liefert das Urteil; ChkRef-artige Traps sind
// die Prüfungen an der Dereferenzierungsstelle, nicht diese API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
cbgr_get_generation(ptr: *const Byte) -> UInt32

// Öffentliche Allokationsbrücke — Benutzerzeiger-API über das 32-Byte-
// AllocationHeader-Modell (size@0, align@4, generation@8, epoch@12,
// flags@20). Beide Stufen teilen das Layout: AOT über die verum_cbgr_*-
// Laufzeit, der Interpreter über eine bit-identische Implementierung.
// Ausrichtung wird bis 32 (Zweierpotenz) beachtet; 0 = Fehler.
cbgr_allocate(size: Int, align: Int) -> Int
cbgr_deallocate(user_ptr: Int)            // No-Op bei 0
cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // bewahrt min(old,new)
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
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` und `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | Besessener `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` und `(Char, Int)` für einen Byte-Slice |
| `char_encode_utf8(ch, buf)` | Anzahl der in den veränderlichen Byte-Slice geschriebenen UTF-8-Bytes |


### Ausführungsmodus (`runtime/mode.vr`) {#execution-mode-runtime-mode-vr}

```verum
is_interpreted() -> Bool       // wahr bei Ausführung unter dem VBC-Interpreter
current_mode() -> ExecutionMode  // Interpreter | Aot
get_tier() -> ExecutionTier      // Tier0_Full | Tier1_Epoch |
                                 //   Tier2_Gen | Tier3_Unchecked
```

`ExecutionTier` ist die CBGR-Sicherheitsstufe der *aktuellen Referenz*,
nicht der Ausführungsmodus des Prozesses. Der Ausführungsmodus ist stets einer
von zwei Werten — Verum besitzt keinen JIT.

---

## Low-Level (`@llvm_only`) {#low-level}

Direkte Hardware-Intrinsics. Im VBC-Interpreter **nicht** verfügbar.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| | |
|---|---|
| `detect_capabilities() -> CpuCapabilities` |  |
| `const MAX_SIMD_WIDTH: Int` |  |
| `const PREFERRED_SIMD_WIDTH: Int` |  |


### `lowlevel/x86_64.vr` (nur x86_64) {#lowlevel-x8664-vr-x8664-only}

```verum
type CpuFeatures is { has_sse3, ssse3, sse41, sse42, avx, avx2, avx512f,
                      avx512dq, avx512bw, avx512vl, fma, bmi1, bmi2,
                      popcnt, lzcnt, aes, pclmulqdq, sha, cx16 : Bool };
cpu_features() -> CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<const MASK: UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(a, b, mask)      fmadd_ps_512_mask(a, b, c, mask)
compress_ps_512(a, mask) / expand_ps_512(a, mask)
conflict_d_512(a)

// Bitmanipulation
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Kryptographisch
aesenc / aesenclast / aesdec
pclmulqdq<const IMM>(a, b)
sha256msg1 / sha256rnds2

// Privilegiert
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr3 / write_cr3 / invlpg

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

// Skalarprodukt (Dot-Product)
vdotq_s32(a, b) / vdotq_u32(a, b)

// Kryptographisch
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// LSE-Atomics
ldadd_i64 / swp_i64 / cas_i64

// Systemregister
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0

// Speicherbarrieren
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Cache
dc_cvac / dc_civac / ic_ivau

// Hinweise
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Start-Einstiegspunkte
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Interrupt-Prologe / -Epiloge
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
```

---

## Querverweise {#cross-references}

- **[simd](/de/docs/stdlib/simd)** — höherwertige Wrapper rund um SIMD-Intrinsics.
- **[math](/de/docs/stdlib/math)** — libm-, Tensor- und GPU-Schichten, die auf diesen Intrinsics aufbauen.
- **[mem](/de/docs/stdlib/mem)** — CBGR verwendet die Atom- und Speicher-Intrinsics.
- **[sys](/de/docs/stdlib/sys)** — Syscall-Intrinsics steuern Plattformoperationen.
- **[Sprache → Attribute](/de/docs/language/attributes)** — `@llvm_only`, `@requires_runtime`, `@target_feature`.
