---
sidebar_position: 4
title: Attributregister
description: "Vollständige Referenz der Deklarationsattribute von Verum, ihrer gültigen Ziele, Argumente und Validierungsregeln."
locale: "de"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/de/docs/reference/attribute-registry"
---

# Attributregister {#attribute-registry}

Alle Standard-Deklarationsattribute, gegliedert nach Verwendungszweck. Jede Tabelle
führt die Schreibweise des Attributs, seine gültigen Ziele und seine Semantik auf.

Deklarationsattribute werden vom Attributvalidator des Parsers
(`crates/verum_fast_parser/src/attr_validation.rs`) und der Standard-Attributregistry
(`crates/verum_types/src/attr/standard.rs`) validiert. Jedes Attribut in
`standard.rs` wird von `attr_validation.rs` erkannt, zusammen mit
vom Compiler verarbeiteten Spezifikationsattributen und dem Präfix `@builtin_*`.

:::caution{title="Validierungscodes für Attribute und nicht registrierte Namen"}

Der Parser-Validator gibt bei Deklarationsattributen vier Diagnosecodes aus:

| Code | Bedeutung |
|------|-----------|
| `W0400` | Unbekanntes Attribut (wird im Standardmodus als No-op-Warnung akzeptiert). |
| `W0401` | Gültiges Attribut auf einem nicht unterstützten Ziel (z. B. `@inline` auf einem Feld oder `@value` auf einer Funktion). |
| `W0402` | Widersprüchliches Attributpaar an demselben Element (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`) oder ein unbekanntes Attribut, das im strengen Modus (`allow_unknown = false`) abgelehnt wird. |
| `W0403` | Doppeltes, nicht wiederholbares Attribut (`@inline`, `@cold`, `@hot`, `@repr`, `@derive`, `@verify`, `@specialize`, `@align`, `@packed`, `@optimize`, `@test`, `@bench`, `@ignore`, `@profile`, `@feature`). |

Darüber hinaus wird `@repr` an einer Funktion während der Zielvalidierung in der
Pipeline (`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`,
aufgerufen von `phase_type_check`)
ausnahmslos als Kompilierfehler zurückgewiesen.

**Derzeit nicht registrierte Attribute (lösen `W0400` aus):** Die folgenden Namen sind
als Entwurfs- oder nicht unterstützte Annotationen dokumentiert und **nicht** in
`attr_validation.rs` registriert:

- `@cap` — als eingebaute Autorisierungsannotation nicht unterstützt (siehe
  [Capabilities](/de/docs/stdlib/security/capabilities)).
- `@fuzz` — VCS-Fuzz-Harness-Annotation (nicht in der Attributtabelle des Compilers enthalten).
- `@requires_runtime` — nicht registrierter Marker für Laufzeit-Feature-Abhängigkeiten (nicht implementiert; löst `W0400` im Quellcode aus).
- `@tactic` — Beweistaktiken werden über Taktiksyntax statt über ein Attribut deklariert.
- `@vbc_direct_lowering` — interner Lowering-Marker, kein registriertes Quellcode-Attribut.

**Verum-Namenskonventionen:** Verum deklariert Makros mit `meta fn`,
`meta name(...) { ... }`, `@derive_macro("Name")`, `@tagged_literal("tag")`
und `@interpolation_handler("name")` — die allesamt registriert sind. Verwenden Sie die
kanonischen Schreibweisen `@noreturn`, `@offset(N)` und `@ignore`.

:::

## Schnellstart {#quick-start}

Kombinieren Sie `@derive(Clone, PartialEq, Eq)`, `@repr(C)` und `@inline(always)` auf
einem Record und einer Hilfsfunktion, die vom Attributregister geprüft werden:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## Derive {#derive}

| Attribut | Ziel | Ergebnis |
| --- | --- | --- |
| `@derive(Clone)` | Nominaler Werttyp | Rekonstruiert den Wert mithilfe der deklarierten Operationen seiner Komponenten. |
| `@clone(copy)` | Benanntes Feld eines Typs, der `Clone` ableitet | Kopiert den gespeicherten Wert exakt. Erfordert `Copy` auf dem Träger und erhält die deklarierte Verfeinerung des Feldes. |
| `@derive(PartialEq)` | Nominaler Werttyp | Generiert einen strukturellen Vergleich mithilfe der Feldimplementierungen. |
| `@derive(Eq)` | Nominaler Werttyp | Generiert einen strukturellen Vergleich und erfordert `Eq` für die Komponenten. |
| `@derive(Hash)` | Nominaler Werttyp | Hasht die Felder sowie bei Summentypen den aktiven Diskriminator. |
| `@derive(Ord)` | Nicht-leerer Projekt-Record | Generiert einen lexikografischen Vergleich. Die Standardbibliothek stellt `PartialOrd` über ihre Blanket-Implementierung für `Ord` bereit. |
| `@derive(Default)` | Nicht-leerer Projekt-Record | Konstruiert den Record aus den Standardwerten seiner Feldtypen. |

Ein nicht unterstütztes Derive in einem Projekt erzeugt `W0507`. Ein Typ, der `Copy`,
Serialisierung, Darstellung (`Display`) oder einen Builder benötigt, erfordert eine explizite
Implementierung des entsprechenden Vertrags, sofern er nicht über einen im Tool registrierten
Derive-Generator erstellt wird. Siehe
[abgeleitete Protokollimplementierungen](/de/docs/language/meta/derives).

## Layout {#layout}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@repr(C)` | type | C-kompatibles Layout, keine Umordnung von Feldern |
| `@repr(transparent)` | type (ein Feld) | identisches Layout zum inneren Feld |
| `@repr(align(N))` | type | erzwingt Ausrichtung auf `N` Bytes |
| `@repr(packed)` | type | kein Padding zwischen Feldern |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | sum type | wählt die Breite des Diskriminators (vorzeichenbehaftete `Int8`..`Int64`, `Byte`, `USize`/`ISize` sowie kleingeschriebene Aliase wie `u8`..`u64` werden ebenfalls akzeptiert) |
| `@align(N)` | type, field | erzwingt Ausrichtung auf `N` Bytes |
| `@packed` | type | entfernt Padding zwischen Feldern (im Konflikt mit `@bitfield`) |
| `@bitfield` | type | deklariert einen gepackten Bitfield-Container (im Konflikt mit `@repr` und `@packed`) |
| `@bits(N)` | field | gibt die Bitbreite `N` für ein Feld in einem `@bitfield`-Typ an |
| `@offset(N)` | field | gibt den expliziten Bit-Offset `N` in einem spärlich besetzten `@bitfield`-Layout an |
| `@endian(big \| little \| native)` | type, field | gibt die Byte-Reihenfolge für Mehrbyte-Bitfields und die Serialisierung an |
| `@register_block` | type | markiert einen speicherabgebildeten Hardware-Registerblock |
| `@used` | static, const | verhindert die Eliminierung von totem Code für das Symbol |

Die [Typ-Layout-Abfrage](/de/docs/language/type-properties) kann Größe und
Ausrichtung eines Summentyps mit Daten in jeder Variante für eine einzelne
vorzeichenlose 8-, 16- oder 32-Bit-Darstellung ableiten. Das erste Feld beginnt
an der nächsten Acht-Byte-Grenze.

## Verifikation {#verification}

Das Attribut `@verify` erwartet eine **semantische Strategie** — der zugrunde liegende
Solver (Einzeladapter, Portfolio, …) ist ein Implementierungsdetail, das vom
Capability-Router gewählt wird. Strategien sind auf einer streng monotonen
ν-Ordinal-Leiter angeordnet; siehe
**[Verifikation → Graduelle Verifikation](../verification/gradual-verification.md)**
für die vollständige Leiter und ihre operationelle Semantik.

Die vollständige von der Grammatik zugelassene Menge:

| Attribut | Ziele | ν-Ordinal | Semantik |
|----------|-------|:---------:|----------|
| `@verify(runtime)` | fn, type | 0 | nur Laufzeit-Assertion-Prüfung; kein formaler Beweis |
| `@verify(static)` | fn, type | 1 | nur statische Prüfung auf Typebene |
| `@verify(fast)` | fn, type | 2 | Optimierung auf schnelle Verifikation (Capability-Router mit reduziertem Timeout); kann bei schwierigen Zielen auf Vollständigkeit verzichten |
| `@verify(complexity_typed)` | fn, type | < ω (n) | Verifikation mit beschränkter Arithmetik (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); polynomielle Laufzeit; CI-Budget ≤ 30 s. Für Krypto-Protokolle, Echtzeit und Embedded |
| `@verify(formal)` | fn, type | ω | vollständige SMT-Verifikation mit der Standardstrategie (empfohlener Produktionsstandard) |
| `@verify(proof)` | fn, type | ω + 1 | benutzerdefinierter Taktikblock; Kernel prüft nach. Dominiert SMT und lässt Induktion zu. Für Theoreme / grundlegende Lemmata |
| `@verify(thorough)` | fn, type | ω · 2 | maximale Vollständigkeit; Portfolio-Rennen mit erweitertem Timeout; verpflichtendes `decreases` / `invariant` / `frame` |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + Solver-übergreifende Übereinstimmung: zwei unabhängige Solver-Adapter müssen beide UNSAT liefern; jede Abweichung → UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + Zertifikatmaterialisierung, Nachprüfung durch den Kernel, Export in mehrere Formate — erforderlich für `.verum-cert`-Export (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | schwache operationelle Kohärenz — α-Zertifikat + symbolische ε-Aussage; polynomiell in `\|P\|·\|φ\|`; CI ≤ 60 s |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | hybride operationelle Kohärenz — α-Zertifikat + Laufzeit-ε-Monitor; Spur-beschränkt; CI ≤ 5 min |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | strenge operationelle Kohärenz — bidirektionale α/ε-Prüfung; einfach-exponentiell; CI ≤ 30 min. Für sicherheitskritischen Code mit voller operationeller Kohärenz |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | Synthesemodus — erzeugt einen Term, der die Spezifikation erfüllt, statt ihn nur zu prüfen; Capability-Router delegiert an einen synthesefähigen Adapter (SyGuS-basiert) |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | markiert eine Aussage als vertrauenswürdiges Axiom aus einem externen Framework. Aufgeführt über `verum audit --framework-axioms`. |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | Zitat für eine Übersetzungsbrücke zwischen Frameworks. |

Mehrere Strategien lassen sich verketten (`@verify([proof, static, runtime])`), um
eine Verifikations-*Fallback-Kette* auszudrücken — die erste erfolgreiche Strategie gewinnt;
nachfolgende Strategien dienen als Sicherheitsnetz für Verpflichtungen, die frühere Strategien
nicht einlösen konnten. Ketten werden von links nach am stärksten vertrauenswürdig geschrieben;
die Kernel-seitige Strategieleiter erzwingt strikte Monotonie, sodass `@verify([runtime, proof])`
als fehlgeformte Kette abgelehnt wird.

## Sicherheit {#safety}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@trusted` | fn | markiert eine Funktion trotz unsicherer Operationen als verifiziert-sicher (audit-erfasst) |
| `@unsafe_fn` | fn | markiert eine Funktion als einen `unsafe`-Kontext erfordernd |
| `@must_use` / `@must_use("msg")` | fn, type | warnt, wenn der Rückgabewert ungenutzt bleibt |
| `@must_consume` | type | Alias für `type linear` — Wert muss genau einmal konsumiert werden |
| `@must_handle` | type | Fehler-/Ergebnistyp, den Aufrufer behandeln müssen |
| `@noescape` | param | beschränkt eine verwaltete Parameter-Ausleihe auf den synchronen Aufruf |
| `@unreachable` | match arm, expr | dokumentiert, dass dieser Codepfad unerreichbar ist |
| `@pure` | fn | Attribut-Alias, das Seiteneffektfreiheit zusichert (bevorzugen Sie den Modifikator `pure fn`) |
| `@deterministic_fp` | fn | bitgenau reproduzierbare Gleitkomma-Semantik. Legt den Rundungsmodus auf Round-to-Nearest-Even fest; verbietet FMA-Kontraktion; beschränkt `libm`-Aufrufe auf `core.math.ieee754_deterministic`. Standardmäßig Warnung bei nicht-deterministischem Aufrufziel. |
| `@deterministic_fp(strict)` | fn | strenger Modus: Jeder Aufruf eines nicht-deterministischen Gleitkomma-Ziels ist ein Kompilierfehler statt einer Warnung. |
| `@constant_time` | fn | markiert einen kryptografischen Codepfad als konstantzeitig |

Hinweis: Der Status als reine Funktion verwendet kanonisch den Schlüsselwort-Modifikator
**`pure fn`** in der Funktionssignatur (zur Kompilierzeit ohne Laufzeit-Overhead durch
`verum_types::computational_properties` verfolgt) statt `@pure`. Siehe
**[Sprache → Attribute](/de/docs/language/attributes)**.

## Programmextraktion {#program-extraction}

`@extract*`-Attribute markieren konstruktive Beweise und Theoreme für die
**Programmextraktion** durch `verum extract`: Die ausgegebene Datei enthält
den *rechnerischen Gehalt* der Funktion in der gewählten Zielsprache.
Dies unterscheidet sich von `verum export`, das *Beweiszertifikate* für die
Nachprüfung durch einen externen Beweiser ausgibt.

### Argumentgrammatik {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

Das Schlüsselwortargument `realize=` verkürzt den Pfad zur Rumpfsynthese —
der Emitter erzeugt einen schlanken Wrapper, der an die benannte native
Funktion delegiert. Dadurch bleibt die verifizierte Oberflächensignatur erhalten,
während das extrahierte Gerüst an ein handgeschriebenes Laufzeit-Primitiv
(Krypto-Stub, Intrinsic-Wrapper, fremder Syscall) gebunden wird.

### Attributtabelle {#attribute-table}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@extract` | fn, theorem, lemma, corollary | als ausführbares Programm im Standardziel (`verum`) extrahieren. |
| `@extract(<target>)` | dito | nach `verum` \| `ocaml` \| `lean` \| `coq` extrahieren. |
| `@extract(realize="fn")` | dito | die verifizierte Oberfläche an die native Funktion `fn` binden, statt zu synthetisieren. Standardziel = `verum`. |
| `@extract(<target>, realize="fn")` | dito | explizites Ziel + native Bindung kombiniert. |
| `@extract_witness` | theorem | nur den Existenzzeugen aus einem konstruktiven Existenzbeweis ausgeben; die Beweisverpflichtung wird in der Verum-Verifikationsleiter eingelöst und nicht erneut ausgegeben. |
| `@extract_witness(<target>)` | theorem | dito mit explizitem Ziel. |
| `@extract_witness(realize="fn")` | theorem | Zeugenbindung an eine native Funktion. |
| `@extract_witness(<target>, realize="fn")` | theorem | vollständige Kombination. |
| `@extract_contract` | Verfeinerungstypisierte fn | die Verfeinerung als Laufzeit-Vertragsprüfung im extrahierten Code erhalten. |
| `@extract_contract(<target>)` | dito | mit explizitem Ziel. |
| `@extract_contract(realize="fn")` | dito | Vertrags-Wrapper, gebunden an ein natives Primitiv. |
| `@extract_contract(<target>, realize="fn")` | dito | vollständige Kombination. |

Eine einzelne Deklaration kann mehrere `@extract*`-Attribute tragen —
jedes erzeugt eine eigene Datei im Verzeichnis seines Ziels.

### Ausgabepfade {#output-paths}

`verum extract` schreibt eine Datei pro (Deklaration, Ziel)-Paar:

| Ziel | Pfad | Erneut prüfbar mit |
|------|------|--------------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Überschreiben Sie das übergeordnete Verzeichnis mit `verum extract --output <dir>`.

### Beispiele {#examples}

```verum
// Standardmäßige Verum-Extraktion — erneut prüfbar mit `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// OCaml-Extraktion mit vollständigem Funktionsrumpf.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Reine Zeugen-Extraktion (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// Vertragserhaltende Extraktion über eine FFI-Grenze hinweg.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Verifizierte Spezifikation an einen Laufzeit-Intrinsic-Wrapper binden.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Coq-Ziel und native Bindung kombiniert.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Bereitstellung einer verifizierten Definition für mehrere Ziele.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Für den vollständigen Leitfaden — Abdeckungsmatrix, Audit-Protokoll, typische Fallstricke und
Integration in die Build-Pipeline — siehe
**[Verifikation → Programmextraktion](/de/docs/verification/program-extraction)**.

Projektweite Standardwerte und modulweise Überschreibungen stehen im Abschnitt `[verify]`
der `verum.toml` — siehe
**[Referenz → verum.toml](/de/docs/reference/verum-toml#verify-formal-verification)**.

## FFI und Plattform {#ffi-and-platform}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@extern("C")` | fn, extern block | C-Bindung (Linkage) |
| `@extern("C", calling_convention = "X")` | fn | Aufrufkonvention überschreiben |
| `@export` / `@export("C")` | fn | Symbol für FFI exportieren |
| `@import(from = "lib", name = "sym")` | fn | externes Symbol importieren |
| `@link(name = "lib", kind = static \| dylib)` | module | eine externe Bibliothek linken |
| `@calling_convention(C \| stdcall \| ...)` | fn | Funktions-Aufrufkonvention festlegen |
| `@no_mangle` | fn, static | Symbolnamen für das Linken beibehalten |
| `@link_name("name")` | fn | Linker-Symbolnamen überschreiben |
| `@link_section("name")` | fn | Symbol in einer benannten ELF- / Mach-O- / PE-Sektion platzieren |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | ffi item | Eigentumsübergang an der Grenze |
| `@ownership(borrow)` / `@ownership(shared)` | ffi item | entliehenes oder geteiltes Eigentum über die Grenze hinweg |
| `@console` | `fn main` | Windows-PE `/SUBSYSTEM:CONSOLE` (Standard; außerhalb von Windows ignoriert) |
| `@gui` | `fn main` | Windows-PE `/SUBSYSTEM:WINDOWS` (kein Konsolenfenster; außerhalb von Windows ignoriert) |

## Ziel, Dispatch und Nebenläufigkeit {#target-dispatch-and-concurrency}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@device(cpu)` | fn | auf der CPU ausführen (Standard) |
| `@device(gpu)` | fn | über das GPU-Lowering leiten |
| `@kernel` | fn | als GPU-Kernel mit Kernel-Start-Semantik markieren |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | automatische Differentiation aktivieren (experimentell) |
| `@thread_local` | static, const | Thread-lokaler Speicher |
| `@lock_level(level = N)` | type | Sperrreihenfolgen-Stufe zur Deadlock-Vermeidung deklarieren |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | Laufzeit-Deadlock-Erkennung aktivieren |
| `@naked` | fn | Funktionsprolog und -epilog weglassen (nur für Assembly-Trampoline) |
| `@interrupt` | fn | als Interrupt-Handler markieren |
| `@intrinsic("name")` | fn | Deklaration an ein vom Compiler bereitgestelltes VBC-Intrinsic binden |

## Optimierung {#optimisation}

### Inlining {#inlining}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@inline` | fn | Inlining vorschlagen (Compiler entscheidet — äquivalent zu `@inline(suggest)`) |
| `@inline(always)` | fn | Inlining an jeder Aufrufstelle erzwingen |
| `@inline(never)` | fn | Inlining verbieten (für kalte Fehlerpfade) |
| `@inline(release)` | fn | nur in Release-Builds inlinen; wird in Debug-Builds als `suggest` behandelt |
| `@hot` | fn | als heißen Pfad markieren; Optimierung / Layout dorthin gewichten (im Konflikt mit `@cold`) |
| `@cold` | fn | als kalten Pfad markieren; weggewichten (im Konflikt mit `@hot` und `@inline`) |
| `@likely` | expr, match arm | Sprungvorhersage-Hinweis — voraussichtlich genommen (im Konflikt mit `@unlikely`) |
| `@unlikely` | expr, match arm | Sprungvorhersage-Hinweis — voraussichtlich nicht genommen (im Konflikt mit `@likely`) |

### Schleifen & Vektorisierung {#loops-vectorisation}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@unroll(N)` | loop | Schleife um `N` Iterationen abrollen (im Konflikt mit `@no_unroll`) |
| `@unroll(full)` | loop | Schleife vollständig abrollen |
| `@no_unroll` | loop | Schleifenabrollung verhindern (im Konflikt mit `@unroll`) |
| `@vectorize` | loop, fn | automatische Vektorisierung aktivieren (Standard — äquivalent zu `@vectorize(auto)`) |
| `@vectorize(force)` | loop, fn | Vektorisierung erzwingen; Diagnose ausgeben, wenn die Schleife nicht vektorisiert werden kann |
| `@vectorize(width: N)` | loop, fn | optionaler Hinweis auf die SIMD-Breite (z. B. 4, 8, 16); orthogonal zum Modus |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | SIMD-Vektorisierungs-Alias für `@vectorize` |
| `@no_vectorize` | loop, fn | Vektorisierung vollständig deaktivieren (im Konflikt mit `@vectorize`) |
| `@no_alias` | loop, fn, param | zusichern, dass Zeiger nicht aliasieren |
| `@ivdep` | loop | zusichern, dass keine Datenabhängigkeiten zwischen Iterationen bestehen |
| `@parallel` | loop | für parallele Schleifenausführung markieren |
| `@reduce(op)` | loop | einen Reduktionsoperator deklarieren (`add`, `multiply`, `min`, `max`, `bitand`, `bitor`, `bitxor`, `and`, `or` oder die entsprechenden Operatortokens) |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | Cache-Prefetch-Hinweis; `locality` liegt zwischen 0 und 3 (0 = Streaming; 3 = hohe zeitliche Lokalität) |
| `@assume(expr)` | stmt, expr | ein Optimierungs-Annahmeprädikat bereitstellen |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | Zugriffsmuster für Layout- / Prefetch-Optimierungen deklarieren |

### Codegenerierung {#code-generation}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | Optimierungsstufe überschreiben |
| `@multiversion` | fn | mehrere Versionen für CPU-Feature-Dispatch erzeugen |
| `@cpu_dispatch(features)` | fn | Dispatch-Tabelle pro Ziel-Feature |
| `@target_cpu("name")` | fn, module | auf eine bestimmte CPU abzielen (z. B. `"native"`, `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | bestimmte CPU-Features aktivieren oder deaktivieren |
| `@black_box` | expr | Optimierungsbarriere, die Constant Folding über einen Benchmark-Wert verhindert |
| `@optimize_barrier` | stmt | Umordnung durch den Compiler über eine Anweisung hinweg verhindern |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | Auswertung / Faltung / Propagation zur Kompilierzeit erzwingen |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | bitgenau reproduzierbare Gleitkomma-Semantik — siehe [Sicherheit](#safety) |

### LTO & Linkage {#lto-linkage}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@no_lto` | fn, module | von der Link-Time-Optimierung ausschließen |
| `@lto(always)` | fn, module | LTO auch in Debug-Builds erzwingen |
| `@lto(thin)` | fn, module | Thin LTO für diese Einheit verwenden |
| `@visibility(hidden \| default \| protected)` | fn | Symbolsichtbarkeit |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | feingranulare Linkage (`weak` / `linkonce*` / `common` führen Duplikate zusammen) |
| `@weak` | fn | Kurzform für `@linkage(weak)` |
| `@noreturn` | fn | Funktion kehrt niemals zurück (löst Panic aus, bricht ab oder läuft in einer Endlosschleife) |
| `@section("name")` | fn | Symbol in einer benannten Linker-Sektion platzieren |

### PGO (profilgestützte Optimierung) und Modulsteuerung {#pgo-profile-guided-optimisation-and-module-control}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@profile(application \| systems \| research)` | module | das Sprachprofil des Moduls deklarieren |
| `@feature(enable: ["..."])` | module | Opt-in-Sprachfeatures für das Modul aktivieren |
| `@no_implicit_prelude` | module | implizite Prelude-Importe deaktivieren |
| `@frequency(N)` | fn | manuell angegebene erwartete Aufrufe pro Sekunde, wenn keine PGO-Daten vorliegen |
| `@branch_probability(P)` | expr, match arm | manuell angegebene Verzweigungswahrscheinlichkeit (`0.0`–`1.0`) |

### Stufendisziplin {#tier-discipline}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | Funktion kann nicht im VBC-Interpreter der Stufe 0 ausgeführt werden; `--tier=interpret` weist Aufrufe zurück, die sie erreichen |
| `@vbc_direct_lowering` | fn (intrinsic) | nicht registrierter interner Marker (kein benutzerseitiges Attribut; löst `W0400` im Quellcode aus) |
| `@requires_runtime` | fn | nicht registrierter Marker (nicht implementiert; löst `W0400` im Quellcode aus) |

## Testen {#testing}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@test` | fn (ohne Arg.) | als Unit-Test registrieren; bestanden genau dann, wenn die Funktion ohne Panic zurückkehrt |
| `@property` | fn (typisierte Param.) | eigenschaftsbasierter Test — der Testrahmen speist zufällige Eingaben ein (Standard 256) und schrumpft bei Fehlschlag. Siehe **[Tooling → Eigenschaftsbasiertes Testen](/de/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | Iterationsanzahl pro Eigenschaft überschreiben (positive Ganzzahl). |
| `@property(seed = 0x…)` | fn | einen einzelnen deterministischen Seed für CI oder Reproduktion festlegen. |
| `@test_case(args…)` | fn (positionale Param.) | einen Test parametrisieren. Mehrfaches Angeben des Attributs expandiert zu separaten Testfällen, die `Int`-, `Bool`-, `Text`- und `Float`-Literale akzeptieren. |
| `@ignore` / `@ignore("reason")` | fn | in normalen Läufen überspringen; mit `--include-ignored` oder `--ignored` wieder einschalten. |
| `@should_panic` / `@should_panic(expected = "...")` | fn | Test besteht nur, wenn er eine Panic auslöst (optional mit Prüfung auf die Teilzeichenkette der Nachricht). |
| `@bench` / `@bench(group)` | fn | als Benchmark registrieren — siehe **[Tooling → Benchmarking](/de/docs/tooling/testing#benchmarking)**. |
| `@fuzz` | fn | VCS-Fuzz-Harness-Marker (im Parser-Validator nicht registriert; löst `W0400` aus). |

## Bedingte Kompilierung {#conditional-compilation}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@cfg(feature = "X")` | beliebig | einbinden, wenn Feature `X` aktiviert ist |
| `@cfg(target_os = "X")` | beliebig | Zielbetriebssystem-Wächter (`"linux"`, `"macos"`, `"windows"`, …) |
| `@cfg(target_arch = "X")` | beliebig | Zielarchitektur-Wächter (`"x86_64"`, `"aarch64"`, …) |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | beliebig | Wächter für Debug- oder Test-Builds |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | beliebig | boolesche Prädikat-Kombinatoren |

## Parameter, Serialisierung und Validierung {#parameters-serialization-and-validation}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@unused` | param, field, item | Warnungen über ungenutzte Elemente unterdrücken |
| `@must_use` | fn, type | warnen, wenn das Ergebnis verworfen wird |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | Validierungseinschränkungen |
| `@range(min = X, max = Y)` | field | numerische Bereichseinschränkung |
| `@length(min = N, max = N, exact = N)` | field | Längenbeschränkung für Text oder Sammlungen |
| `@pattern("regex")` | field | Einschränkung durch regulären Ausdruck |
| `@custom(validator_path)` | type, field | benutzerdefinierte Validatorfunktion |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | Serialisierung anpassen |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | Deserialisierung anpassen |
| `@skip_serialize` | field | Feld von der Serialisierung ausschließen |
| `@skip_deserialize` | field | Feld von der Deserialisierung ausschließen |
| `@rename(name = "...")` | field, variant | alternativer serialisierter Name |
| `@flatten` | field | verschachtelte Felder bei der Serialisierung einbetten |
| `@default` / `@default(expr)` | field, variant | Standardwert, wenn bei der Deserialisierung fehlend |
| `@flag("-x")` / `@positional` | field | `ShellRender`-Kommandozeilenargument-Marker |

## Metasystem-Registrierung {#meta-system-registration}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@derive_macro("Name")` | `meta fn` | einen benutzerdefinierten Derive-Makro-Handler registrieren |
| `@tagged_literal("tag")` | `meta fn` | einen Handler für getaggte Literale zur Kompilierzeit registrieren (`tag#"..."`) |
| `@interpolation_handler("name")` | `meta fn` | einen sicheren String-Interpolations-Handler registrieren (`name"..."`) |
| `@const_eval` | fn | Auswertung zur Kompilierzeit erzwingen |
| `@llvm_only` | fn | kann nicht im VBC-Interpreter ausgeführt werden |

## Dokumentation {#documentation}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@doc("...")` | beliebig (wiederholbar) | Dokumentationskommentar (`///` wird zu `@doc` entsuckert) |
| `@deprecated(since = "...", use = "...", reason = "...")` | beliebig | Element als veraltet markieren |
| `@experimental` | beliebig | API als experimentell / instabil markieren |
| `@todo` / `@todo("...")` | beliebig (wiederholbar) | unvollständige Implementierung markieren |

## Protokolle und Sonstiges {#protocols-and-miscellaneous}

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@std` / `@std(Group)` | fn | automatische Bereitstellung von Standardkontexten |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | Spezialisierung von Protokollimplementierungen |
| `@marker` | protocol | Protokoll als Marker-Protokoll kennzeichnen (keine Methoden) |
| `@auto` | protocol | Protokoll automatisch für qualifizierende Typen implementieren |
| `@sealed` | protocol, type | externe Implementierungen oder Erweiterungen verhindern |
| `@prototype` | fn, module | gelockerte Typinferenz für schnelles Prototyping aktivieren |
| `@internal` | beliebig | nur intern (von der generierten Dokumentation ausgeschlossen) |
| `@universe_poly` | fn, type | Deklaration als universumpolymorph markieren |
| `@sync_cleanup` | type | synchrone Bereinigungssemantik |
| `@cap(name = "X", domain = "Y")` | fn | nicht registriert / nicht als eingebaute Autorisierungsannotation unterstützt; siehe [Capability-Einschränkungen](/de/docs/stdlib/security/capabilities). |

## Lint-Unterdrückung / -Hochstufung {#lint-suppression-promotion}

Schweregrad-Überschreibungen direkt im Quellcode für `verum lint`. Das erste Argument ist
der Regelname (entsprechend den Schlüsseln in `[lint.severity]`); `reason = "..."` ist
optional und wird empfohlen.

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@allow("rule", reason = "...")` | beliebig (wiederholbar) | Diagnosen der genannten Regel innerhalb des Quellcode-Bereichs des Elements unterdrücken |
| `@deny("rule")` | beliebig (wiederholbar) | die genannte Regel innerhalb des Quellcode-Bereichs des Elements auf **Fehler** hochstufen |
| `@warn("rule")` | beliebig (wiederholbar) | die genannte Regel auf **Warnung** setzen |

Beispiele:

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

Bei Überlappung gewinnt die spezifischste (kleinste Quellcode-Spanne) Unterdrückung;
Attribute im Quellcode haben stets Vorrang vor `[lint.severity]` und CLI-Flags.
Siehe **[Referenz → Lint-Konfiguration → Rangfolgestapel](/de/docs/reference/lint-configuration#precedence-stack)**.

## Informative Diakrisis-Attribute {#diakrisis-advisory-attributes}

Diese Attribute annotieren Funktionen, Theoreme und Typen entlang der grundlegenden
Diakrisis-Achsen. Sie sind *informativ* — der Compiler akzeptiert sie ohne hartcodierten
Dispatch, und das semantische Parsing befindet sich in `core/meta/diakrisis_attrs.vr`,
sodass nachgelagerte Werkzeuge (Audit, IDE, Verifikationsleitern) sie auslesen können.

Beachten Sie, dass `@effect(<kind>)` hier ein informativer Diakrisis-Klassifikator ist — er
ist getrennt von den inferierten **Berechnungseigenschaften** von Verum (`Pure`, `IO`,
`Async`, `Fallible`, `Mutates`) und den Laufzeit-**Kontexten** (`using [...]`).

| Attribut | Ziele | Semantik |
|----------|-------|----------|
| `@effect(<kind>)` | fn, theorem | Informativer Diakrisis-Klassifikator. Arten: `pure` \| `io` \| `state` \| `async` \| `exception` (Alias `exn`) \| `nondet` (Alias `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | (∞,∞)-kategoriale Stufe: Ganzzahl \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | ε-Fixpunktkoordinate + Budget für Approximation endlicher Tiefe. |
| `@ludic_design` | type, value | markiert einen Wert als Ludik-Design (träg ausgewerteter Beweisbaum). |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | Schrittschranke für die Schnittelimination (Standard 1000). |

Beispiele:

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### Informative Attribute auslesen {#reading-advisory-attributes}

Lesen Sie den Namen und die Quellcode-Spanne über `Attribute.name()` und `Attribute.span()` aus.
`first_arg()` und `get_arg(index)` leihen Argumente in Quellcode-Reihenfolge aus. Ein fehlendes
Argument, ein negativer Index oder ein Index hinter dem Ende gibt `Maybe.None` zurück.
`AttributeArg.is_named()` unterscheidet benannte Argumente von positionalen.
`has_name(name)`, `as_ident()`, `as_string()` und `as_int()` prüfen den
Namen und die Wertart des Arguments.

`get_named_arg(name)` leiht das erste passende Argument aus. `named_args()` und
`positional_args()` behalten die Quellcode-Reihenfolge bei, einschließlich Duplikaten. `as_key_values()`
gibt besessene Namen und ausgeliehene Werte zurück; `into_key_values()` konsumiert das
Attribut, um besessene Schlüssel-Wert-Paare zu liefern. Beide behalten doppelte Namen bei und
lassen positionale Einträge weg.

`as_ident_list()` kopiert Bezeichnerwerte aus positionalen und benannten Argumenten
in Quellcode-Reihenfolge und überspringt String-Literale sowie Zahlen.

Die informativen Parser in `core.meta.diakrisis_attrs` (`parse_effect_attr`,
`parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design`,
`parse_cut_elimination`) bewahren die übergebene Quellcode-Spanne. Beispielsweise liefert ein
an `parse_effect_attr` übergebener Bezeichner `ExN` den Wert
`DiakrisisEffectKind.Exception`, während ein String-Literal mit derselben Schreibweise
`Maybe.None` ergibt. Lesen Sie validierte Werte mit `kind()`, `level()`,
`epsilon()` und `depth()` oder `bound()` aus.

## Benutzerdefinierte Attribute {#custom-attributes}

Benutzerdefinierte Kompilierzeit-Handler werden mit `meta fn` geschrieben und über
`@derive_macro("Name")`, `@tagged_literal("tag")` oder
`@interpolation_handler("name")` registriert (siehe
**[Sprache → Metaprogrammierung](/de/docs/language/meta/overview)**). Informative
Klassifikatoren lassen sich außerdem direkt aus `Attribute`-Werten mithilfe von
`core.meta.attribute` parsen, genau wie es `core.meta.diakrisis_attrs` tut.

## Siehe auch {#see-also}

- **[Sprache → Attribute](/de/docs/language/attributes)** —
  anwendungsorientierter Leitfaden.
- **[Sprache → Metaprogrammierung](/de/docs/language/meta/overview)** —
  Metafunktionen und Handler schreiben.
- **[Referenz → Metafunktionen](/de/docs/reference/meta-functions)** —
  `@name(...)`-Funktionen in Ausdrucksposition.
- **[Referenz → Grammatik](/de/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** —
  Grammatikproduktionen für Attribute.
