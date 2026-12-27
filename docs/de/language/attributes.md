---
sidebar_position: 18
title: Attribute
description: "Compile-Time-Annotationen @name in Verum: Derives, Speicherlayout, Verifikation, FFI, Optimierung, Tests und bedingte Kompilierung."
locale: "de"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/de/docs/language/attributes"
---

# Attribute {#attributes}

Attribute (geschrieben als `@name` oder `@name(args)`) sind Compile-Time-Annotationen,
die an die unmittelbar folgende Deklaration, den Block, das Feld, die Variante, den
Match-Zweig oder die Schleife angehängt werden. Sie steuern Protokoll-Ableitungen,
Speicherlayout, Verifikationsstrategie, FFI-Bindung, Optimierungshinweise, Tests und
bedingte Kompilierung.

Diese Seite ist der Nutzungsleitfaden. Die vollständige Tabelle pro Attribut sowie
Validierungscodes finden Sie in der
**[Attribut-Referenz](/de/docs/reference/attribute-registry)**.

## Schnellstart {#quick-start}

Kombinieren Sie `@derive(Clone, PartialEq, Eq)`, `@repr(C)` und `@inline(always)`
für einen Typ und eine Hilfsfunktion in einer ausführbaren Datei:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## Syntax {#syntax}

```verum
@derive(Clone, PartialEq)                  // an einem Typ
@verify(thorough)                          // an einer Funktion
@cfg(feature = "gpu")                      // an einem beliebigen Element oder Block
@test                                      // markiert einen Unit-Test
public fn api_entry() { ... }
```

Formen:

- `@name` — einfaches Attribut ohne Argumente.
- `@name(arg1, arg2)` — positionale Argumente.
- `@name(key = value)` oder `@name(key: value)` — benannte Argumente (`=` wird in
  neuem Code bevorzugt; sowohl `=` als auch `:` werden von der Grammatik akzeptiert).

Attribute beziehen sich immer auf das **nachfolgende** Element. Attribute auf
Modulebene (wie `@profile(systems)`, `@no_implicit_prelude` oder `@cfg(...)`) werden
direkt über dem `module`-Header platziert. Verum verwendet einheitlich das Präfix `@`
und kennt keine geklammerte Attributsyntax.

## Häufige Attributfamilien {#common-attribute-families}

### Derives — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

Auf dem regulären Quellcode-Kompilierungspfad expandiert der Compiler:

- `Clone` (mit optionalem `@clone(copy)` auf `Copy`-Feldern), `PartialEq`, `Eq`
  und `Hash` für nominale Records und Summentypen.
- `Ord` und `Default` für nicht-leere Projekt-Records (`PartialOrd` wird von der
  Standardbibliothek automatisch über ihre Blanket-Implementierung für `Ord`
  bereitgestellt).

Das Anfordern eines nicht unterstützten Protokolls in `@derive(...)` gibt die Warnung
`W0507` aus; implementieren Sie dieses Protokoll explizit mit
`implement Proto for T { ... }`. Siehe
**[Abgeleitete Protokollimplementierungen](/de/docs/language/meta/derives)**.

### Layout — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // C-kompatibles Layout
@repr(transparent) type Wrapper is (Int);                   // identisches Layout zum inneren Typ
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // erzwingt 16-Byte-Ausrichtung
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // entfernt Padding zwischen Feldern

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` ist **nur auf Typen** gültig (niemals auf Funktionen). `@bitfield` kann nicht
mit `@repr` oder `@packed` kombiniert werden.

### Verifikation — `@verify` {#verification-verify}

```verum
@verify(runtime)           // nur Laufzeit-Zusicherungen
@verify(static)            // statische Prüfungen auf Typebene und CBGR-Prüfungen
@verify(formal)            // vollständige SMT-Verifikation (empfohlener Produktionsstandard)
@verify(fast)              // kurzes Timeout; kann bei schwierigen Zielen aufgeben
@verify(proof)             // benutzerdefinierter Taktik-Beweis, vom Kernel nachgeprüft
@verify(thorough)          // Portfolio-Rennen mit erweitertem Timeout + Terminierungsprüfungen
@verify(reliable)          // thorough + einstimmige Übereinstimmung zweier Solver
@verify(certified)         // reliable + vom Kernel nachgeprüftes exportierbares Beweiszertifikat
@verify(synthesize)        // synthetisiert einen Term aus der Spezifikation
@verify(complexity_typed)  // Polynomialzeit-Verifikation mit beschränkter Arithmetik
@verify(coherent_static)   // statische Prüfungen auf operationale Kohärenz
@verify(coherent_runtime)  // coherent_static + Ausgabe eines Laufzeitmonitors
@verify(coherent)          // vollständige bidirektionale statische + Laufzeit-Kohärenzverifikation
```

Die Strategie steuert, **welche Art von Garantie** Sie wünschen; das Solver-Subsystem
wählt über den Capability-Router, **welches Backend** die Verifikationspflicht einlöst.

**Strategiesemantik:**

| Strategie | SMT? | Timeout-Multiplikator | Kreuzvalidierung | Zertifikatsexport | Einsatzbereich |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | n. z. | — | — | Entwicklung / Debugging, Laufzeitkosten akzeptabel |
| `static` | — | n. z. | — | — | rein strukturelle / CBGR-Prüfungen |
| `formal` | ✓ | 1× | — | — | Standard für Verfeinerungspflichten |
| `proof` | ✓ / Taktik | 1× | Kernel-Nachprüfung | — | benutzerdefinierte Taktikbeweise |
| `fast` | ✓ | 0,3× | — | — | IDE / während der Eingabe, partielle Abdeckung akzeptabel |
| `thorough` | ✓ | 2× | Portfolio | — | Release-Builds, verpflichtende Invarianten & Terminierung |
| `reliable` | ✓ | 2× | Übereinstimmung zweier Solver | — | Code mit hohen Sicherheitsanforderungen, der Solver-Übereinstimmung erfordert |
| `certified` | ✓ | 3× | Portfolio + Kernel-Replay | ✓ | Auslieferung exportierbarer Beweiszertifikate |
| `synthesize` | ✓ | 5× | — | — | Ableitung von Funktionsrümpfen aus Spezifikationen |
| `complexity_typed` | ✓ | beschränkt | — | — | Polynomialzeit-Fragmente mit beschränkter Arithmetik |
| `coherent_static` | ✓ | 1× | — | — | Prüfungen auf operationale Kohärenz zur Compile-Zeit |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` plus Ausgabe eines Laufzeitmonitors |
| `coherent` | ✓ | 2× | bidirektional | — | vollständige statische + Laufzeit-Kohärenzvalidierung |

Solver-seitige Einstellungen (Timeouts, Speicherlimits, Quantorenstrategie, Caching)
befinden sich in `verum.toml` unter `[verify.solver]` — siehe
**[Verifikation → Solver-Abstimmung](/de/docs/verification/solver-tuning)** und
**[Verifikation → SMT-Routing](/de/docs/verification/smt-routing)**.

**Rangfolge** (höchste → niedrigste):

1. CLI-Flag (`verum verify --mode thorough` oder `-m thorough`).
2. `[verify.profiles.<name>]`, falls `--verify-profile <name>` gesetzt ist.
3. `@verify(<strategy>)`-Attribut am Element.
4. `[verify].default_strategy` auf oberster Ebene.
5. Eingebauter Standard (`formal`).

:::note{title="Modulbezogene Manifest-Überschreibungen"}
`[verify.modules."<path>"]` wird vom `verum.toml`-Manifestparser als
reservierter zukunftsgerichteter Abschnitt akzeptiert, jedoch ist die
modulbezogene Zuweisung noch nicht in die Verifikationspipeline verdrahtet.
Verwenden Sie für aktive Überschreibungen `@verify(...)`-Attribute auf
Elementebene oder benannte Profile `[verify.profiles.<name>]` mit
`--verify-profile`.
:::

`@verify` ist nicht wiederholbar (`W0403`, wenn es zweimal auf demselben Element
gestapelt wird). Verketten Sie Fallback-Strategien in einem einzigen Attribut
(`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... formaler Beweisrumpf ...
}
```

Die projektweite Fallback-Verifikation wird in `verum.toml` über
`[verify].default_strategy` (für die Verifikationspipeline) und
`[profile.<name>].verification` (für Build-Profile) konfiguriert:

```toml
[verify]
default_strategy = "formal"       # beliebige der 13 Grammatik-Strategien

[profile.release]
verification = "certified"        # beliebige Strategie oder "none" (Kleinschreibung, ohne Unterstriche)
```

| Einstellung | Standard | Zulässige Werte |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | Beliebige der 13 Grammatik-Strategien (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` oder eine beliebige Verifikationsstufe in Kleinschreibung (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Determinismus — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // Warnung bei nicht-deterministischem Aufrufziel (Standard)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // Fehler bei nicht-deterministischem Aufrufziel
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` ist ein **tragender FP-Determinismus-Vertrag**, der die Funktion
auf bitgenau reproduzierbare Gleitkommasemantik festlegt:

1. **Rundungsmodus** — Round-to-nearest-even; der Rumpf darf keinen
   `with_rounding(...)`-Gültigkeitsbereich öffnen.
2. **Keine FMA-Kontraktion** — die Codegenerierung erzeugt auch auf Hardware mit
   nativem FMA getrennte `mul`- und `add`-Instruktionen.
3. **Einschränkung der Mathematikbibliothek** — transzendente Aufrufe sind auf die
   kanonische Teilmenge [`core.math.ieee754_deterministic`](/de/docs/stdlib/math)
   beschränkt. Aufrufe von `libm`-Funktionen der Plattform werden beanstandet.

Die Eigenschaft pflanzt sich fort: Der Aufruf einer nicht-FP-deterministischen
Funktion erzeugt unter `@deterministic_fp` eine Warnung und unter
`@deterministic_fp(strict)` einen harten Fehler.

#### Warum dies von `pure fn` getrennt ist {#why-this-is-separate-from-pure-fn}

`pure fn` (und sein Alias `@pure`) deklariert die Compile-Time-Berechnungseigenschaft
`Pure` (keine Seiteneffekte, null Laufzeitkosten). FP-Determinismus ist eine davon
unabhängige Achse: Eine Funktion kann rein (`Pure`) und dennoch hardwareabhängig sein
(wenn sie FMA oder Plattform-`libm` nutzt) oder unrein und dennoch FP-deterministisch
(wenn sie loggt, aber Gleitkommaoperationen auf die deterministische Teilmenge
beschränkt).

| Pfad | Empfehlung |
|---|---|
| Berechnung von Konsens-Block-Hashes / State-Roots | `@deterministic_fp(strict)` |
| CPTP- / Lindblad-Schritt auf Holon-Dichtematrizen | `@deterministic_fp(strict)` |
| Erzeugung von STARK- / Halo2-Trace-Polynomen | `@deterministic_fp(strict)` |
| Numerischer Kernel für reproduzierbare Builds | `@deterministic_fp(strict)` |
| Leistungskritisches UI-Rendering, heiße Simulationsschleifen | unannotiert lassen (FMA + native Mathematik erlaubt) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Optimierung — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` akzeptiert `@vectorize`, `@vectorize(force)` oder
  `@vectorize(width: N)` an Schleifen oder Funktionen.
- `@unroll(N)` und `@unroll(full)` gelten für **Schleifen** (`@no_unroll` deaktiviert
  das Ausrollen).
- Widersprüchliche Paare (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` +
  `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`) geben
  `W0402` aus.

### Tests — `@test`, `@property`, `@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### Bedingte Kompilierung — `@cfg` {#conditional-compilation-cfg}

Gestapelte Bedingungen an einer Deklaration müssen alle erfüllt sein. Eine Bedingung
an einem Summentyp-Zweig steuert, ob dieser Zweig existiert. Eine Bedingung an einem
benannten Payload-Feld steuert, welche Felder für Konstruktoren und Muster verfügbar sind.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

Unter macOS hat `Data` ein Feld und `Darwin` ist verfügbar. Unter Windows besitzt
`Data` zusätzlich `extra`, und auf AArch64 steht `ArmWindows` zur Verfügung.

`@cfg` ist nicht auf Deklarationen beschränkt. Es steuert auch einen **Block aus
Anweisungen**, eine **Methode innerhalb eines `implement`-Blocks** und kann als
**`Bool`-Wert** gelesen werden:

```verum
fn tune() {
    // Anweisungsblock: Ausgeschlossene Blöcke werden weder kompiliert NOCH
    // typgeprüft, sodass sie plattformspezifische Namen referenzieren dürfen.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Wertposition: der Wahrheitswert des Prädikats selbst.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Ein bedingter Block ist eine **Anweisung** und liefert keinen Wert; daher kann eine
Kette von `@cfg`-Blöcken kein Abschlussausdruck (Tail-Expression) einer Funktion sein:

```verum
// FALSCH — der Rumpf besteht aus zwei Anweisungen, daher liefert `pick` Unit:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Verwenden Sie explizite `return`-Anweisungen (mit einem Fallback-Abschlussausdruck für
nicht aufgeführte Plattformen) oder heben Sie das Prädikat in einen `if`-Ausdruck,
wenn die Zweige Werte liefern:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

Innerhalb von `implement`-Blöcken können plattformspezifische Methodendefinitionen
direkt mit `@cfg` gesteuert werden:

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Ein ausgeschlossener Rumpf wird vor der Typprüfung verworfen, sodass er Importe und
Intrinsics verwenden darf, die spezifisch für sein Ziel sind. Jeder Import, der nur von
einem bedingten Block benötigt wird, sollte das passende `@cfg(...)` tragen.

### Serialisierungshilfen {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Validierung {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Dokumentation {#documentation}

`///`-Kommentare werden zu `@doc("...")` entsuckert. Fügen Sie `@doc("...")` explizit
hinzu, wenn Sie Dokumentation programmatisch erzeugen.

### Programmextraktion {#program-extraction}

```verum
// Konstruktiven Beweis als ausführbaren Code extrahieren (Standardziel Verum).
@extract
public fn double(n: Int) -> Int { n + n }

// Nach Lean 4 extrahieren.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Eine verifizierte Spezifikation an ein Laufzeit-Intrinsic binden, ohne
// die beweisgeprüfte Oberflächensignatur zu verlieren.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Siehe **[Verifikation → Programmextraktion](/de/docs/verification/program-extraction)**
und **[Referenz → Attribut-Referenz](/de/docs/reference/attribute-registry#program-extraction)**.

## Attributziele {#attribute-targets}

Jedes registrierte Attribut legt fest, welche AST-Ziele es annotieren darf
(Funktionen, Typen, Felder, Varianten, `implement`-Blöcke, Protokolle, Module,
Schleifen, Anweisungen, Ausdrücke, Parameter oder Statiken).

Der Compiler erzwingt Zielregeln direkt:

- Die Anwendung von `@repr(...)` auf eine Funktion wird bei `verum check`,
  `verum verify` und `verum run` **ausnahmslos zurückgewiesen**:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Andere Zielkonflikte erzeugen `W0401` (`@name is not valid on <target>`),
  unbekannte Attributnamen erzeugen `W0400` (oder `W0402` im strengen
  Validierungsmodus), Konflikte erzeugen `W0402` und doppelte, nicht wiederholbare
  Attribute erzeugen `W0403`.

Siehe **[Attribut-Referenz](/de/docs/reference/attribute-registry)** für die
zulässigen Ziele jedes Attributs.

## Benutzerdefinierte Attribute {#custom-attributes}

Compile-Time-Handler werden als `meta fn`-Deklarationen unter Verwendung der
Standard-Meta-Kontexte (`AstAccess`, `TypeInfo`, `CompileDiag`, `Hygiene`) geschrieben
und mit `@derive_macro("Name")`, `@tagged_literal("tag")` oder
`@interpolation_handler("name")` registriert. Hinweis-Attribute lassen sich auch
direkt über `core.meta.attribute.Attribute` untersuchen.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // `content` zur Kompilierungszeit validieren und Token über `quote { ... }` ausgeben.
    quote { Bytes.from_hex($content) }
}
```

Siehe **[Metaprogrammierung](/de/docs/language/meta/overview)** und
**[Die vier Makroarten](/de/docs/language/meta/macro-kinds)** für das vollständige
Registrierungs- und Expansionsmodell.

## Stapelung {#stacking}

Mehrere Attribute werden von oben nach unten auf einer Deklaration gestapelt:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

Der Compiler validiert jedes Attribut im Stapel gegen das Zielelement und prüft auf
Konflikte sowie nicht wiederholbare Duplikate.
