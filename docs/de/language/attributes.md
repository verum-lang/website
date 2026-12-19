---
sidebar_position: 18
title: Attribute
description: "Verum-Dokumentation: Attribute."
locale: "de"
canonicalId: "language/attributes"
canonicalSha256: "021c9356efed2a3c"
slug: "/de/docs/language/attributes"
---

# Attribute {#attributes}

Attribute (geschrieben als `@name` oder `@name(args)`) sind Annotationen, die zur Kompilierzeit verarbeitet werden. Sie decken Derives, FFI, Verifikation, Optimierungshinweise, Tests, bedingte Kompilierung und benutzerdefinierte Makros ab.

Diese Seite bietet einen Überblick. Die vollständige Liste finden Sie im **[Attributregister](/de/docs/reference/attribute-registry)**.

## Syntax {#syntax}

```verum
@derive(Clone)                             // auf einem Typ
@verify(thorough)                         // auf einer Funktion
@cfg(feature = "gpu")                      // auf jedem Element
@test                                      // markiert einen Test
pub fn api_entry() { ... }
```

Formen:
- `@name` — ohne Argumente.
- `@name(args)` — mit Argumenten.
- `@name[tokens]` — Token-Baum-Form.
- `@name{block}` — mit geschweiften Klammern begrenztes Format.

Attribute heften sich an das **nachfolgende** Element. Innere Attribute (die sich an das umschließende Element heften) verwenden `#!` — in Verum selten.

## Häufige Attributfamilien {#common-attribute-families}

### Derives — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, Debug, Eq, Hash, Serialize, Deserialize)
type Config is { ... }
```

Jedes Derive ist ein prozedurales Makro unter `core.derives`.

### Layout — `@repr` {#layout-repr}

```verum
@repr(C)           type CStruct   is { ... };   // C-kompatibles Layout
@repr(transparent) type Wrapper   is (Inner);   // transparent bei einzelnem Feld
@repr(align(16))   type Aligned   is { ... };   // Ausrichtung erzwingen
@repr(packed)      type Packed    is { ... };   // kein Padding
```

### Verifikation — `@verify` {#verification-verify}

```verum
@verify(runtime)      // nur Zusicherungen (Assertions)
@verify(static)       // Datenfluss + CBGR (Standard)
@verify(formal)       // formale Verifikation (empfohlen)
@verify(fast)         // kurzes Timeout; kann bei schweren Zielen aufgeben
@verify(thorough)     // mehrere Strategien parallel im Wettlauf
@verify(certified)    // kreuzvalidiert + exportierbares Beweiszertifikat
@verify(synthesize)   // einen Term aus der Spezifikation synthetisieren
```

Die Strategie steuert, **welche Art von Garantie** Sie wünschen; das Solver-Subsystem wählt über den Capability-Router **welches Backend** die Verpflichtung erfüllt (einzelner Adapter oder Portfolio).

**Strategiesemantik:**

| Strategie | SMT? | Timeout-Multiplikator | Kreuzvalidierung | Zert.-Export | Wann verwenden |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | entf. | — | — | Entwicklung / Debug, Laufzeitkosten akzeptabel. |
| `static` | — | entf. | — | — | nur strukturelle / CBGR-Prüfungen. |
| `formal` | ✓ | 1× | — | — | Standard für Verfeinerungsverpflichtungen. |
| `fast` | ✓ | 0,3× | — | — | IDE / während der Eingabe, partielle Abdeckung akzeptabel. |
| `thorough` | ✓ | 2× | Portfolio | — | Release-Builds, kein Zeitdruck. |
| `certified` | ✓ | 3× | Portfolio + Kernel-Replay | ✓ | Auslieferung von Beweisen als Artefakte. |
| `synthesize` | ✓ | 5× | — | — | Funktionsrümpfe aus Spezifikationen ableiten. |

Solver-seitige Stellschrauben (Timeouts, Speichergrenzen, Quantorenstrategie, Caching usw.) stehen im Manifest unter `[verify.solver]` sowie im Betriebshandbuch unter **[Verifikation → Solver-Tuning](/de/docs/verification/solver-tuning)**.

Der Capability-Router (Theorieklasse → Backend) ist unter **[Verifikation → SMT-Routing](/de/docs/verification/smt-routing)** dokumentiert.

**Vorrangregeln** (höchste → niedrigste Priorität, wenn mehrere Quellen eine Verifikationsrichtlinie setzen):

1. CLI-Flag (`verum verify --strategy thorough`).
2. `[verify.profiles.<name>]`, falls `--verify-profile <name>` gesetzt ist.
3. `[verify.modules."<path>"]` für Funktionen in diesem Modul-Unterbaum.
4. `@verify(<strategy>)`-Attribut an der Funktion.
5. `[verify].default_strategy` auf oberster Ebene.
6. Eingebauter Standard (`formal`).

**Funktionsspezifische Überschreibung:**

```verum
@verify(certified)
@verify(timeout = 60_000)         // Timeout-Multiplikator pro Strategie überschreiben
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... formaler Beweisrumpf ...
}
```

Die phasenbezogene `VerificationConfig.mode` (gesetzt in `[verify]`) dient als Fallback für **un**annotierte Funktionen:

| `[verify].mode` | Wirkung auf `fn` ohne `@verify` |
|---|---|
| `runtime` | SMT vollständig überspringen (entspricht `@verify(runtime)`) |
| `auto` | mit SMT fortfahren (Standard, äquivalent zu `formal`) |
| `proof` | (reserviert — zukünftiges Kernel-Replay-Routing) |

### Determinismus — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // Warnung bei nicht-deterministischem Aufrufziel (Standard)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // Fehler bei nicht-deterministischem Aufrufziel
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` ist ein **tragender Vertrag für Gleitkommadeterminismus**. Er legt die Funktion über jede konforme Implementierung hinweg auf bitgenau reproduzierbare Gleitkommasemantik fest:

1. **Rundungsmodus** — Round-to-nearest-even. Der Rumpf darf keinen `with_rounding(...)`-Scope öffnen.
2. **Keine FMA-Kontraktion** — die Codegenerierung erzeugt selbst auf Hardware mit nativem FMA getrennte `mul + add`. Zwei Rundungen, nicht eine.
3. **`libm`-Einschränkung** — Aufrufe in die Laufzeit-`libm` sind auf die kanonische Teilmenge [`core.math.ieee754_deterministic`](/de/docs/stdlib/math) beschränkt (von CORE-MATH abgeleitete korrekt gerundete transzendente Funktionen). System-`libm` (bei der sich glibc und macOS-`libm` bei `sin/cos/exp/log` im letzten Bit unterscheiden) wird per Diagnose gemeldet.

Die Eigenschaft *propagiert*: Ein `@deterministic_fp`-Rumpf, der eine nicht-deterministische Gleitkommafunktion aufruft, löst an der Aufrufstelle eine Diagnose aus — als **Warnung** bei Standardstrenge (erleichtert die schrittweise Einführung) und als **harter Fehler** unter `(strict)` (der Konsens- / Kernel-Pfad).

#### Warum dies existiert und nicht `@pure` {#why-this-exists-not-pure}

`@pure` (und das Schlüsselwort `pure fn`) sichert Freiheit von Seiteneffekten zu — die orthogonale Eigenschaft `Pure` in der Menge `verum_types::computational_properties`. Gleitkommadeterminismus ist eine *andere* Eigenschaft: Eine Funktion kann `Pure`, aber nicht-deterministisch sein (nutzt FMA, glibc-`sin`), oder nicht-`Pure`, aber deterministisch (loggt, verwendet aber nur die deterministische `libm`-Teilmenge). Zwei Attribute, zwei Achsen.

#### Wann man es verwendet {#when-to-use-it}

| Pfad | Empfehlung |
|---|---|
| Berechnung von Konsens-Block-Hash / State-Root | `@deterministic_fp(strict)` |
| CPTP- / Lindblad-Schritt auf Holon-Dichtematrizen | `@deterministic_fp(strict)` |
| STARK- / Halo2-Trace-Polynomgenerierung | `@deterministic_fp(strict)` |
| Numerischer Kernel mit reproduzierbaren Builds | `@deterministic_fp(strict)` |
| Performance-kritisches UI-Rendering, heiße Simulationsschleifen | unannotiert lassen (System-`libm` + FMA willkommen) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(...) -> ...;
```

### Optimierung — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { ... }

@cold
fn error_path() { ... }

@vectorize(lanes = 8)
fn sum(xs: &[Float]) -> Float { ... }

@unroll(factor = 4)
fn process(xs: &[Int]) { for x in xs { ... } }
```

### Testen — `@test`, `@bench` {#testing-test-bench}

```verum
@test
fn foo_works() { ... }

@test(property)
fn sort_is_idempotent(xs: List<Int>) { ... }

@bench
fn throughput_bench(c: &mut Criterion) { ... }
```

### Bedingte Kompilierung — `@cfg` {#conditional-compilation-cfg}

Gestapelte Bedingungen an einer Deklaration müssen allesamt erfüllt sein. Eine Bedingung an einer Variante eines Summentyps steuert, ob diese Variante existiert. Eine Bedingung an einem benannten Nutzlastfeld steuert, welche Felder Konstruktoren und Mustern zur Verfügung stehen.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

Unter macOS hat `Data` ein Feld und `Darwin` ist verfügbar. Unter Windows hat `Data` zusätzlich `extra`, und unter AArch64 ist `ArmWindows` verfügbar.

`@cfg` ist nicht auf Deklarationen beschränkt. Es steuert auch einen **Anweisungsblock**, eine **Methode innerhalb eines `implement`-Blocks** und kann als **`Bool`-Wert** gelesen werden:

```verum
fn tune() {
    // Anweisungsblock: Ausgeschlossene Blöcke werden weder kompiliert NOCH
    // typgeprüft und dürfen daher plattformspezifische Namen referenzieren.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Wertposition: der eigene Wahrheitswert des Prädikats.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Ein mit `@cfg` versehener Block ist eine **Anweisung**, und genau dort lassen sich die beiden Rollen leicht verwechseln. Eine Anweisung liefert keinen Wert, daher kann eine Kette von `@cfg`-Blöcken nicht das Ergebnis einer Funktion sein — die Funktion läuft bis zum Ende durch und liefert `Unit`:

```verum
// FALSCH — der Rumpf besteht aus zwei Anweisungen, sodass `pick` Unit zurückgibt und
// der deklarierte Typ nie erfüllt wird. Die Diagnose erscheint an der
// Signatur, nicht an einem der Blöcke.
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Formulieren Sie es mit `return`, wodurch die plattformspezifische Struktur erhalten bleibt:

```verum
fn pick() -> Text {
    @cfg(target_os = "windows")      { return ";"; }
    @cfg(not(target_os = "windows")) { return ":"; }
}
```

oder ziehen Sie das Prädikat in einen Ausdruck vor und behalten Sie einen einzigen Ausgang, wenn sich die Plattformen nur in einem Wert unterscheiden:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}
```

Bevorzugen Sie die zweite Form, wenn die Zweige Werte sind, und die erste, wenn sie Prozeduren sind — ein Rumpf aus `@asm`- oder Syscall-Anweisungen ist bereits ein Anweisungsblock und benötigt für das Gating nichts weiter.

Die `return`-Form beantwortet zudem die Frage, die sie aufwirft: was auf einem Ziel geschieht, das kein Zweig benennt. Nichts erzwingt Vollständigkeit der Zweige; geben Sie der Funktion daher einen einfachen Endausdruck als allgemeinen Fall und lassen Sie die `@cfg`-Zweige die Ausnahmen sein:

```verum
fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }

    // Jedes andere Ziel — dies ist der Funktionswert, wenn kein Zweig lief.
    4096
}
```

Eine so geschriebene Funktion ist konstruktionsbedingt total: Das Hinzufügen einer vierten Plattform kann sie nicht stillschweigend in einen `Unit`-zurückgebenden Stumpf verwandeln, weil der Endausdruck immer vorhanden ist. Greifen Sie darauf zurück, wann immer ein sinnvoller Standardwert existiert — und wo keiner existiert, sollte das Fehlen laut auffallen und nicht ein Rumpf sein, der nach dem letzten Zweig still endet.

```verum
implement UnixStream {
    // Ein Rumpf pro Plattform unter demselben Namen — das ist das Idiom,
    // kein Workaround. Für ein gegebenes Ziel überlebt genau einer.
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Ein ausgeschlossener Rumpf wird **verworfen**, nicht bloß zur Laufzeit übersprungen: Er wird niemals typgeprüft und darf daher Importe und Intrinsics verwenden, die nur auf seinem eigenen Ziel existieren — genau das macht das Idiom plattformspezifischer Methoden überhaupt praktikabel. Umgekehrt muss ein Name, den ein Block benötigt, genauso gegatet sein wie der Block selbst; ein nur für eine Plattform gegateter Import, der ungeschützt verwendet wird, führt auf jeder anderen zu einem Fehler.

### Serialisierungshelfer {#serialisation-helpers}

```verum
@derive(Serialize, Deserialize)
type Message is {
    @serialize(rename = "user_id", skip_if_null)
    id: Maybe<Int>,
    payload: Bytes,
};
```

### Validierung {#validation}

```verum
type User is {
    @validate(min = 1, max = 120)
    age: Int,
    @validate(matches = rx#"^[a-z0-9]+$")
    username: Text,
};
```

### Dokumentation {#documentation}

`///`-Kommentare sind syntaktischer Zucker für `@doc("...")`. Hängen Sie Dokumentationszeichenketten explizit über `@doc("...")` an, wenn Sie Dokumentation programmatisch erzeugen.

### Programmextraktion {#program-extraction}

```verum
// Einen konstruktiven Beweis als ausführbaren Code extrahieren (Standardziel Verum).
@extract
public fn double(n: Int) -> Int { n + n }

// Nach Lean 4 extrahieren.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Eine verifizierte Spezifikation an ein Laufzeit-Intrinsic binden, ohne die
// beweisgeprüfte Oberflächensignatur zu verlieren.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Siehe **[Verifikation → Programmextraktion](/de/docs/verification/program-extraction)** für die vollständige Anleitung und **[Referenz → Attributregister](/de/docs/reference/attribute-registry#program-extraction)** für die Tabelle nach Attributen.

## Attributziele {#attribute-targets}

Jedes Attribut deklariert, an welchen syntaktischen Positionen es auftreten darf — so lautet die Entwurfsabsicht, und aktuell gilt dies laut Test nicht durchgängig. `@repr(C)` direkt auf einer Funktion (`@repr(C) fn f() {}`) wurde sowohl mit `verum check` als auch mit `verum verify` geprüft: Keines der beiden lehnte es ab, beide meldeten die Funktion als bewiesen/sauber. **Das Transkript, das hier stand, wurde entfernt statt korrigiert** — die Prüfung von Attributzielen weist `@repr(C)` auf einer Funktion derzeit nicht ab, sodass ein Transkript mit einem „Kompilierfehler“ falsch darstellen würde, was tatsächlich geschieht. Ob dies bei anderen falsch platzierten Attributen durchgesetzt wird, ist ungetestet.

Siehe **[Attributregister](/de/docs/reference/attribute-registry)** für die vollständige Liste der Ziele und Semantiken.

## Benutzerdefinierte Attribute {#custom-attributes}

Benutzerdefinierte Attribute sind prozedurale Makros (siehe **[Metaprogrammierung](/de/docs/language/meta/overview)**):

```verum
@meta_macro
meta fn benchmark(f: quote) -> quote {
    quote {
        ${f}
        @test
        fn ${f.name}_bench() {
            let start = Time.now();
            ${f.name}();
            print(f"${f.name} took {start.elapsed()}");
        }
    }
}

@benchmark
fn hot_path() { ... }
```

## Stapelung {#stacking}

Mehrere Attribute stapeln sich von oben nach unten:

```verum
@cfg(feature = "gpu")
@derive(Debug, Clone)
@verify(thorough)
pub fn gpu_entry() { ... }
```

Der Compiler wendet sie in der deklarierten Reihenfolge an.
