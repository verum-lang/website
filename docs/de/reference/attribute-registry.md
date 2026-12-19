---
sidebar_position: 4
title: Attribut-Verzeichnis
description: "Verum-Dokumentation: Attribut-Verzeichnis."
locale: "de"
canonicalId: "reference/attribute-registry"
canonicalSha256: "684481ebfec38ec2"
slug: "/de/docs/reference/attribute-registry"
---

# Attribut-Verzeichnis {#attribute-registry}

Alle Standardattribute, geordnet nach Verwendungszweck. Jede Zeile nennt
das Attribut, seine zulässigen Ziele sowie eine einzeilige Semantik.

:::caution{title="Vierundzwanzig dieser Attribute existieren noch nicht"}
Überprüft, indem jedes dokumentierte Attribut dem Compiler übergeben wurde,
eine Datei pro Attribut, zusammen mit `@zzq_control_absent` und `@inline`
als Kontrollen im selben Durchlauf:

    92 dokumentierte Attribute getestet
    24 melden `warning<W0400>: unknown attribute`

Sie fehlen auch in der Standardattribut-Tabelle des Compilers, sodass sie
nirgendwo implementiert sind:

`@access_pattern` `@autopoietic` `@bit_offset` `@branch_probability`
`@cap` `@cpu_dispatch` `@cut_elimination` `@device` `@effect`
`@extract` `@extract_contract` `@extract_witness` `@frequency` `@fuzz`
`@infinity_category` `@lto` `@ludic_design` `@meta_macro` `@no_lto`
`@no_return` `@reduce` `@requires_runtime` `@tactic`
`@vbc_direct_lowering`

Ein unbekanntes Attribut ist eine **Warnung**, kein Fehler, sodass das
Schreiben eines solchen Attributs eine stille Nulloperation ist: Der Code
kompiliert und das Attribut tut nichts. Das ist besonders bei `@cap`
relevant — siehe den Hinweis zu
[Capabilities](/de/docs/stdlib/security/capabilities).

### Attribut-Abdeckung {#attribute-coverage}

Der obige Durchlauf testete die 92 Attribute auf DIESER Seite. Wiederholt
man ihn über jeden ```verum-Block der Website — 145 Attribute, jeweils
eine Prüfdatei, mit `@zzq_control_nonsense` in jeder Datei, sodass ein
toter Testfall namentlich sichtbar ist statt einer stillen Null — ergeben
sich **77 Warnungen**, von denen 47 in Attributposition geschrieben sind
(die anderen 30 sind Metafunktionsaufrufe wie `@stringify(x)`, die keine
Attribute sind und erwartungsgemäß warnen, wenn sie als solche angewendet
werden). Elf der 47 sind bereits oben genannt; die verbleibenden 36
erscheinen auf Seiten, die dem Leser keine Warnung geben:

`@admissibility_certificate` `@arch_corpus` `@assign_to`
`@bridge_encoding` `@bridge_foundation` `@bridge_tier`
`@context_adaptive_literal` `@corecursive` `@current_location`
`@declarative` `@deterministic` `@display` `@generated_for_shape`
`@grad` `@interpolation_handler` `@lift` `@meta` `@mtac`
`@mtac_decision` `@plan` `@println` `@proc_macro`
`@proc_macro_attribute` `@proc_macro_derive` `@repeat`
`@retracted_as_of` `@runtime` `@serde` `@specialise_for`
`@suffixed_literal` `@suppress` `@tactic_provider` `@tag` `@theorem`
`@traced` `@trigger`

Eine Gruppe in dieser Liste ist kein Satz fehlender Attribute, sondern
entlehntes Vokabular. `@proc_macro`, `@proc_macro_derive`,
`@proc_macro_attribute` und `@declarative` sind Rusts Begriffe für die
Deklaration eines Makros. Verum deklariert eines mit dem **`meta`-Modifizierer**,
und das funktioniert heute bereits:

```verum
meta fn twice(x: Int) -> Int { x + x }      // kompiliert sauber
```

`grammar/verum.ebnf` sagt dies ausdrücklich — „User-defined macros
(declared with `meta`)“ — und kennt überhaupt keine `proc_macro`-Produktion.
Das einzige `proc_macro_*` im Codebaum ist ein **Rust**-Derive-Makro innerhalb
der LLVM-Bindings-Crate.

`@repr` war der eine Testfall, den die Kontrolle als ungetestet markierte:
Auf einer Funktion ist es ein Zielfehler, der noch vor der Prüfung auf
unbekannte Attribute abbricht. Erneut auf einem Typ ausgeführt — wo es
hingehört — schlägt die Kontrolle an und `@repr(C)` warnt vor nichts, es
ist also bekannt. 145 getestet, keines ungetestet geblieben.

Dreizehn weitere waren bis zum selben Tag aus einem anderen Grund unbekannt:
Sie waren registriert, fehlten aber in der eigenen Liste des Parsers, sodass
der Compiler sie als unbekannt bezeichnete, während die Registry sie kannte.
Diese funktionieren nun (`@trusted`, `@linkage`, `@section`, `@ownership`,
`@visibility`, `@weak` und sieben weitere), und `make check-parser-attrs`
verhindert, dass die beiden Listen erneut auseinanderlaufen.
:::

## Derive {#derive}

| Attribut | Ziel | Ergebnis |
| --- | --- | --- |
| `@derive(Clone)` | Nominaler Werttyp | Rekonstruiert den Wert mithilfe der deklarierten Operationen seiner Komponenten. |
| `@clone(copy)` | Benanntes Feld eines Typs, der `Clone` ableitet | Kopiert den gespeicherten Wert exakt. Erfordert `Copy` auf seinem Träger und bewahrt die deklarierte Verfeinerung des Feldes. |
| `@derive(PartialEq)` | Nominaler Werttyp | Erzeugt einen strukturellen Vergleich unter Verwendung der Feldimplementierungen. |
| `@derive(Eq)` | Nominaler Werttyp | Erzeugt strukturellen Vergleich und erfordert `Eq` auf seinen Komponenten. |
| `@derive(Hash)` | Nominaler Werttyp | Hasht Felder und den aktiven Diskriminator für Summentypen. |
| `@derive(Ord)` | Nicht-leerer Projekt-Record | Erzeugt lexikographischen Vergleich. Die Standardbibliothek stellt `PartialOrd` durch ihre Blanket-Implementierung für `Ord` bereit. |
| `@derive(Default)` | Nicht-leerer Projekt-Record | Konstruiert den Record aus den Standardwerten seiner Feldtypen. |

Ein nicht unterstütztes Derive in einem Projekt erzeugt `W0507`. Ein Typ,
der `Copy`, Serialisierung, Anzeige oder einen Builder erfordert, benötigt
eine explizite Implementierung des entsprechenden Contracts. Siehe die
[Derive-Beispiele](/de/docs/language/meta/derives).

## Layout {#layout}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@repr(C)` | type | C-kompatibles Layout, keine Umordnung |
| `@repr(transparent)` | type (ein Feld) | identisches Layout zum inneren Typ |
| `@repr(align(N))` | type | Ausrichtung auf N erzwingen |
| `@repr(packed)` | type | kein Padding zwischen Feldern |
| `@repr(u8)`, `@repr(u16)`, `@repr(u32)`, `@repr(u64)` | Summentyp | Breite des Diskriminators wählen. |

Die [Typlayout-Abfrage](/de/docs/language/type-properties) kann Größe und
Ausrichtung einer Summe mit Daten in jeder Variante für eine einzelne
vorzeichenlose 8-, 16- oder 32-Bit-Darstellung ableiten. Das erste Feld
beginnt an der nächsten 8-Byte-Grenze.

## Verifikation {#verification}

Das `@verify`-Attribut nimmt eine **semantische Strategie** entgegen — der
zugrunde liegende Solver (einzelner Adapter, Portfolio, …) ist ein
Implementierungsdetail, das vom Capability-Router gewählt wird. Strategien
sind auf einer streng monotonen ν-Ordinal-Leiter angeordnet; siehe
**[Verifikation → Graduelle Verifikation](../verification/gradual-verification.md)**
für die vollständige Leiter und ihre operationale Semantik.

Die vollständige durch die Grammatik zugelassene Menge:

| Attribut | Ziele | ν-Ordinal | Semantik |
|-----------|---------|:---------:|-----------|
| `@verify(runtime)`           | fn, type | 0          | nur Laufzeit-Zusicherungsprüfung; kein formaler Beweis |
| `@verify(static)`            | fn, type | 1          | nur statische Verifikation auf Typebene |
| `@verify(fast)`              | fn, type | 2          | auf schnelle Verifikation optimieren (Capability-Router mit reduziertem Timeout); opfert bei schweren Zielen möglicherweise Vollständigkeit |
| `@verify(complexity_typed)`  | fn, type | < ω (n)    | Verifikation in beschränkter Arithmetik (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); Polynomialzeit; CI-Budget ≤ 30 s. Für Kryptoprotokolle, Echtzeit, Embedded |
| `@verify(formal)`            | fn, type | ω          | vollständige SMT-Verifikation mit der Standardstrategie (empfohlener Produktionsstandard) |
| `@verify(proof)`             | fn, type | ω + 1      | benutzerdefinierter Taktikblock; Kernel prüft nach. Dominiert SMT und lässt Induktion zu. Für Theoreme / grundlegende Lemmata |
| `@verify(thorough)`          | fn, type | ω · 2      | maximale Vollständigkeit; Portfolio-Rennen mit erweitertem Timeout; `decreases` / `invariant` / `frame` zwingend |
| `@verify(reliable)`          | fn, type | ω · 2 + 1  | `thorough` + Solver-übergreifende Übereinstimmung: zwei unabhängige Solver-Adapter müssen beide UNSAT liefern; jede Abweichung → UNKNOWN |
| `@verify(certified)`         | fn, type | ω · 2 + 2  | `reliable` + Zertifikat-Materialisierung, Kernel-Nachprüfung, Multiformat-Export — erforderlich für `.verum-cert`-Export (Coq / Lean / Dedukti / Metamath) |
| `@verify(coherent_static)`   | fn, type | ω · 2 + 3  | schwache operationale Kohärenz — α-Zertifikat + symbolische ε-Behauptung; polynomiell in `\|P\|·\|φ\|`; CI ≤ 60 s |
| `@verify(coherent_runtime)`  | fn, type | ω · 2 + 4  | hybride operationale Kohärenz — α-Zertifikat + Laufzeit-ε-Monitor; spurbeschränkt; CI ≤ 5 min |
| `@verify(coherent)`          | fn, type | ω · 2 + 5  | strikte operationale Kohärenz — bidirektionale α/ε-Prüfung; einfach-exponentiell; CI ≤ 30 min. Für sicherheitskritischen Code mit voller operationaler Kohärenz |
| `@verify(synthesize)`        | fn, type | ≤ ω · 3 + 1 | Synthesemodus — einen Term erzeugen, der die Spezifikation erfüllt, statt ihn zu prüfen; Capability-Router delegiert an einen synthesefähigen Adapter (SyGuS-basiert) |
| `@verify(assume)`            | fn, type | —          | Notausstieg — dem Programmierer vertrauen; **es wird keine Verifikation durchgeführt**. Außerhalb der Leiter; nur verwenden, wenn die Pflicht außerhalb der Verifikationspipeline nachgewiesen wurde (manuelle Prüfung, externes Tooling, grundlegendes Axiom). Audit-verfolgt über `verum audit --assumptions` |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | Markiert eine Aussage als vertrauenswürdiges Axiom aus einem externen Framework. `name` ist der Framework-Bezeichner (Bezeichnersyntax); die Zeichenkette ist ein menschenlesbarer Verweis (Paper / URL / Abschnitt). Wird durch `verum audit --framework-axioms` für Supply-Chain-Prüfungen sichtbar gemacht. |

Mehrere Strategien können verkettet werden (`@verify([proof, static, runtime])`),
um eine *Fallback-Kette* der Verifikation auszudrücken — die erste erfolgreiche
Strategie gewinnt; spätere Strategien dienen als Sicherheitsnetz für
Verifikationspflichten, die frühere Strategien nicht einlösen konnten. Ketten
werden von links nach am stärksten vertrauenswürdig notiert; die kernelseitige
Strategieleiter erzwingt strikte Monotonie, sodass `@verify([runtime, proof])`
als fehlgeformte Kette zurückgewiesen wird (der Laufzeit-Fallback kann einen
Beweis niemals verstärken).

## Sicherheit {#safety}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@trusted` | fn | Funktion trotz unsicherer Operationen als verifiziert sicher markieren (audit-verfolgt) |
| `@unsafe_fn` | fn | Funktion als einen `unsafe`-Kontext erfordernd markieren |
| `@must_use` | fn, type, param | warnen, falls der Rückgabewert ungenutzt bleibt |
| `@unreachable` | match-Zweig, expr | dokumentieren, dass dieser Codepfad unerreichbar ist |
| `@deterministic_fp` | fn | bitgenau reproduzierbare Gleitkommasemantik. Fixiert den Rundungsmodus auf Round-to-Nearest-Even; verbietet FMA-Kontraktion (Codegen gibt selbst auf FMA-fähigen Zielen separate Mul+Add-Instruktionen aus); beschränkt libm-Aufrufe auf `core.math.ieee754_deterministic` (von CORE-MATH abgeleitete korrekt gerundete transzendente Funktionen). Standardmäßig Warnung bei nicht-deterministischem Aufrufziel (erleichtert schrittweise Einführung). |
| `@deterministic_fp(strict)` | fn | strikter Modus: Jeder Aufruf einer nicht-`deterministic_fp`-Funktion ist ein Compile-Zeit-Fehler statt einer Warnung. Erforderlich für Konsenspfade, CPTP-Schritt-Lindblad-Dynamik, STARK-Spurerzeugung. |

Hinweis: Der Status als reine Funktion verwendet die Schlüsselwortform
**`pure fn`** in der Funktionssignatur (geprüft durch
`verum_types::computational_properties` als 0-ns-Compile-Zeit-Eigenschaft),
kein Attribut. Siehe
**[Sprache → Attribute](/de/docs/language/attributes)** für die kanonische
Syntax.

## Programmextraktion {#program-extraction}

`@extract*`-Attribute markieren konstruktive Beweise und Theoreme für die
**Programmextraktion** durch `verum extract`: Die ausgegebene Datei enthält
den *berechenbaren Gehalt* der Funktion in der gewählten Zielsprache.
Dies unterscheidet sich von `verum export`, das *Beweiszertifikate* zur
Nachprüfung durch einen externen Beweiser ausgibt.

### Argumentgrammatik {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

Das Schlüsselwortargument `realize=` verkürzt den Pfad der Rumpfsynthese —
der Emitter erzeugt einen dünnen Wrapper, der an die benannte native
Funktion delegiert. Dadurch bleibt die verifizierte Oberflächensignatur
erhalten, während das extrahierte Gerüst an ein handgeschriebenes
Laufzeitprimitiv (Krypto-Stub, Intrinsic-Wrapper, fremder Syscall) gebunden
wird.

### Attributtabelle {#attribute-table}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@extract` | fn, theorem, lemma, corollary | als ausführbares Programm im Standardziel (`verum`) extrahieren. |
| `@extract(<target>)` | gleich | nach `verum` \| `ocaml` \| `lean` \| `coq` extrahieren. |
| `@extract(realize="fn")` | gleich | die verifizierte Oberfläche an die native Funktion `fn` binden statt zu synthetisieren. Standardziel = `verum`. |
| `@extract(<target>, realize="fn")` | gleich | explizites Ziel + native Bindung kombiniert. |
| `@extract_witness` | theorem | nur den existenziellen Zeugen aus einem konstruktiven Existenzbeweis ausgeben; die Beweispflicht wird in der Verum-Verifikationsleiter eingelöst und nicht erneut ausgegeben. |
| `@extract_witness(<target>)` | theorem | gleich, mit explizitem Ziel. |
| `@extract_witness(realize="fn")` | theorem | Zeugenbindung an eine native Funktion. |
| `@extract_witness(<target>, realize="fn")` | theorem | vollständige Kombination. |
| `@extract_contract` | verfeinerungstypisierte fn | die Verfeinerung als Laufzeit-Vertragsprüfung im extrahierten Code bewahren. |
| `@extract_contract(<target>)` | gleich | mit explizitem Ziel. |
| `@extract_contract(realize="fn")` | gleich | Vertrags-Wrapper gebunden an ein natives Primitiv. |
| `@extract_contract(<target>, realize="fn")` | gleich | vollständige Kombination. |

Eine einzelne Deklaration kann mehrere `@extract*`-Attribute tragen —
jedes einzelne schreibt eine eigene Datei in das Verzeichnis seines Ziels.

### Ausgabepfade {#output-paths}

`verum extract` schreibt eine Datei pro Paar aus (Deklaration, Ziel):

| Ziel | Pfad | Nachprüfbar durch |
|--------|------|-----------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

Überschreiben Sie das übergeordnete Verzeichnis mit `verum extract --output <dir>`.

### Beispiele {#examples}

```verum
// Standard-Verum-Extraktion — nachprüfbar durch `verum check`.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// OCaml-Extraktion mit vollständigem Rumpf.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// Reine Zeugenextraktion (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    where (Int { result * result <= n })
{ ... }

// Vertragserhaltende Extraktion über eine FFI-Grenze hinweg.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// Verifizierte Spezifikation an einen Laufzeit-Intrinsic-Wrapper binden.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Coq-Ziel + native Bindung kombiniert.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// Multi-Ziel-Bereitstellung einer verifizierten Definition.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

Für den vollständigen Leitfaden — Abdeckungsmatrix, Audit-Spur, typische
Fallstricke, Build-Pipeline-Integration — siehe
**[Verifikation → Programmextraktion](/de/docs/verification/program-extraction)**.

Projektweite Standardwerte und modulweise Überschreibungen stehen im Abschnitt
`[verify]` von `verum.toml` — siehe **[Referenz → verum.toml](/de/docs/reference/verum-toml#verify-formal-verification)**.

## FFI {#ffi}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@extern("C")` | fn, extern-Block | C-Linkage |
| `@extern("C", calling_convention = "X")` | fn | Aufrufkonvention überschreiben |
| `@ownership(transfer_to = "caller" \| "callee")` | ffi-Element | Eigentumsübertragung an der Grenze |
| `@ownership(borrow = [...])` | ffi-Element | Parameter werden ausgeliehen, nicht übertragen |

## Ziel & Dispatch {#target-dispatch}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@device(cpu)` | fn | auf CPU ausführen (Standard, meist implizit) |
| `@device(gpu)` | fn | durch MLIR-GPU-Pipeline leiten — löst `VbcToMlirGpuLowering` in Phase 7 aus |
| `@kernel` | fn | als GPU-Kernel markieren (impliziert `@device(gpu)`) mit Kernel-Launch-Semantik |
| `@differentiable` | fn | VJP-Begleitfunktion in Phase 4a Autodiff synthetisieren |
| `@thread_local` | static | thread-lokale Speicherung |
| `@naked` | fn | kein Prolog / Epilog (nur Assembly-Trampoline) |
| `@intrinsic("name")` | fn | vom Compiler bereitgestelltes Primitiv (Vorwärtsdeklaration) |

## Optimierung {#optimisation}

### Inlining {#inlining}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@inline`            | fn | Inlining vorschlagen (Compiler entscheidet — äquivalent zu `@inline(suggest)`) |
| `@inline(always)`    | fn | Inlining an jeder Aufrufstelle erzwingen |
| `@inline(never)`     | fn | Inlining verbieten (z. B. für kalte Fehlerpfade) |
| `@inline(release)`   | fn | nur in Release-Builds inlinen; wird in Debug-Builds als `suggest` behandelt |
| `@hot`               | fn | als heißen Pfad markieren; Optimierung / Layout darauf ausrichten |
| `@cold`              | fn | als kalten Pfad markieren; wegoptimieren |
| `@likely`            | branch | Sprungvorhersage-Hinweis — voraussichtlich genommen |
| `@unlikely`          | branch | Sprungvorhersage-Hinweis — voraussichtlich nicht genommen |

### Schleifen & Vektorisierung {#loops-vectorisation}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@unroll`             | loop | die nackte Form fordert vollständiges Abrollen an — äquivalent zu `@unroll(full)` |
| `@unroll(N)`          | loop | exakt `N` Iterationen abrollen |
| `@unroll(full)`       | loop | die Schleife vollständig abrollen |
| `@no_unroll`          | loop | Schleifenabrollung verhindern |
| `@vectorize`          | loop | Auto-Vektorisierung aktivieren (Standard — äquivalent zu `@vectorize(auto)`) |
| `@vectorize(force)`   | loop | Vektorisierung erzwingen; Diagnose ausgeben, falls die Schleife nicht vektorisiert werden kann |
| `@simd(prefer)`       | loop | Vektorisierung versuchen, auf skalar zurückfallen, falls unsicher |
| `@simd(never)` / `@no_vectorize` | loop | Vektorisierung vollständig deaktivieren |
| `@vectorize(width: N)` | loop | optionaler Breitenhinweis (z. B. 4, 8, 16); orthogonal zum Modus |
| `@no_alias`           | loop | zusichern, dass Zeiger im Schleifenrumpf kein Aliasing aufweisen |
| `@ivdep`              | loop | zusichern, dass keine Datenabhängigkeiten zwischen Iterationen bestehen (Hinweis im Intel-Stil) |
| `@parallel`           | loop | für Auto-Parallelisierung markieren |
| `@reduce(op)`         | loop | einen Reduktionsoperator deklarieren (`add` / `multiply` / `min` / `max` / `bitand` / `bitor` / `bitxor` / `and` / `or`; die Operatorform `+` / `*` / `&` / `|` / `^` / `&&` / `||` wird auf dieselbe Variante geparst) |
| `@prefetch(read \| write, locality: N)` | expr | Cache-Prefetch-Hinweis; `locality` ist 0–3 (0 = Streaming / keine zeitliche Lokalität; 3 = hohe zeitliche Lokalität) |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | Zugriffsmuster für Layout- / Prefetch-Optimierungen deklarieren |

### Codegenerierung {#code-generation}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn | globale Optimierungsstufe für diese Funktion überschreiben |
| `@multiversion`         | fn | mehrere Versionen für CPU-Feature-Dispatch erzeugen |
| `@cpu_dispatch(features)` | fn | Dispatch-Tabelle pro Ziel-Feature |
| `@target_cpu("name")`   | fn, module | eine bestimmte Ziel-CPU erzwingen (z. B. `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | bestimmte CPU-Features aktivieren / deaktivieren |
| `@black_box`            | fn, expr | Optimierungsbarriere — verhindert Constant Folding durch den Wert |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | Compile-Zeit-Auswertung / Falten mit Optimierung / aggressive Ausbreitung erzwingen |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | bitgenau reproduzierbare Gleitkommasemantik — siehe [Sicherheit](#safety) |

### LTO & Linkage {#lto-linkage}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@no_lto`              | fn, module | von Link-Time-Optimisation ausschließen |
| `@lto(always)`         | fn, module | LTO auch in Debug-Builds erzwingen |
| `@lto(thin)`           | fn, module | Thin LTO für diese Einheit verwenden |
| `@visibility(hidden \| default \| protected)` | fn, static | Symbolsichtbarkeit |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn, static | feinkörnige Linkage. `weak` / `linkonce*` / `common` erlauben mehrfache Definitionen (vom Linker zusammengeführt); die anderen erfordern eine einzelne Definition. |
| `@weak`                | fn, static | Kurzform für `@linkage(weak)` |
| `@naked`               | fn | keinen Prolog / Epilog ausgeben (Steuerung auf Assembly-Ebene) |
| `@used`                | fn, static | das Symbol behalten, auch wenn es unreferenziert erscheint |
| `@no_return`           | fn | Funktion kehrt niemals zurück (Panik / Abbruch / Endlosschleife) |
| `@link_section("name")` | fn, static | in benannter ELF- / Mach-O- / PE-Sektion platzieren |
| `@no_mangle`           | fn, static | Name-Mangling deaktivieren |
| `@link_name("name")`   | fn, static | Linker-Namen überschreiben |

### PGO (Profilgestützte Optimierung) {#pgo-profile-guided-optimisation}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@profile`                   | fn | für Profiling markieren (Instrumentierungspass sammelt Zähler) |
| `@profile("name")`           | fn | unter einem benannten Bucket profilen (heiße / kalte Berichte trennen) |
| `@frequency(N)`              | fn | manuell angegebene erwartete Aufrufe pro Sekunde; der Optimierer behandelt dies als Orakel, wenn keine PGO-Daten vorliegen |
| `@branch_probability(P)`     | branch | manuell angegebene Wahrscheinlichkeit, dass der Zweig genommen wird (`0.0`–`1.0`) |

### Speicherlayout {#memory-layout}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@align(N)`            | type, field | Ausrichtung auf `N` Bytes erzwingen |
| `@bit_offset(N)` / `@bits(N)` | bitfield | Bitlevel-Platzierung / -Breite |
| `@endian(little \| big)` | type, field | Byte-Reihenfolge für Serialisierung |
| `@section(idx)`        | static | in einem nicht-standardmäßigen Linker-Sektionsindex platzieren |
| `@register_block` / `@register_offset(N)` | type | Memory-Mapped-I/O-Layout |
| `@bitfield`            | type | einen gepackten Bitfield-Record deklarieren |

### Stufendisziplin {#tier-discipline}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@vbc_direct_lowering` | fn (intrinsic) | Intrinsic-Funktion wird direkt auf einen VBC-Opcode ohne regulären Call-Frame abgesenkt. Wird auf Zeit- / CPU- / Sleep-Primitiven in `core/intrinsics/runtime/` verwendet; Benutzer sollten dieses Attribut nicht manuell anwenden. |
| `@llvm_only`           | fn | Funktion kann nicht im VBC-Interpreter (Stufe 0) ausgeführt werden. Der Compiler weist `--tier=interpret`-Läufe zurück, die diese Funktion erreichen. |
| `@requires_runtime`    | fn | deklariert eine spezifische Laufzeitfeature-Abhängigkeit (z. B. Async-Laufzeit, GPU-Dispatch); fehlende Bereitstellung erzeugt eine typisierte Link-Zeit-Diagnose. |

## Testen {#testing}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@test` | fn (ohne Argumente) | als Unit-Test registrieren; bestanden genau dann, wenn Rückkehr ohne Panik erfolgt |
| `@property` | fn (typisierte Parameter) | eigenschaftsbasierter Test — der Harness übergibt N zufällige Eingaben pro Aufruf (Standard 100) und führt bei Fehlschlag integriertes Shrinking durch. Siehe **[Tooling → Property-basiertes Testen](/de/docs/tooling/property-testing)**. |
| `@property(runs = N)` | fn | Iterationsanzahl pro Eigenschaft überschreiben (positive Ganzzahl). |
| `@property(seed = 0x…)` | fn | einen einzelnen deterministischen Seed fixieren — nützlich für CI und das Reproduzieren eines konkreten Fehlschlags. |
| `@test_case(args…)` | fn (positionale Parameter) | einen Test parametrisieren. Wiederholtes Anwenden des Attributs expandiert die Funktion zu `fn_name[0]`, `fn_name[1]`, … Jeder Fall läuft als eigener Testeintrag. Argumente akzeptieren `Int`-, `Bool`-, `Text`- und `Float`-Literale (sowie negierte Formen). |
| `@ignore` / `@ignored` | fn | in normalen Läufen überspringen. Erscheint in `--format pretty` mit `… ignored`. Erneut aktivieren mit `--include-ignored` (alle) oder `--ignored` (nur ignorierte). |
| `@bench` | fn | als Benchmark registrieren — siehe **[Tooling → Benchmarking](/de/docs/tooling/testing#benchmarking)** für die Harness-Flags (`--warm-up-time`, `--measurement-time`, Baselines usw.). |
| `@bench(group)` | fn | den Benchmark einer benannten Gruppe zuordnen (im Bericht angezeigt und in JSON-/CSV-Ausgaben erhalten). |
| `@fuzz` | fn | als Fuzz-Target registrieren (VCS-Fuzz-Infrastruktur — getrennt von PBT). |

## Bedingte Kompilierung {#conditional-compilation}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@cfg(feature = "X")` | beliebig | einbinden, falls Feature X aktiviert ist |
| `@cfg(target_os = "X")` | beliebig | Betriebssystem-Wächter |
| `@cfg(target_arch = "X")` | beliebig | Architektur-Wächter |
| `@cfg(debug_assertions)` | beliebig | nur im Debug-Modus |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | beliebig | verknüpfen |

## Parameter & Felder {#parameters-fields}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@unused` | param | Warnungen über ungenutzte Parameter unterdrücken |
| `@must_use` | fn, type, field | warnen, falls das Ergebnis verworfen wird |
| `@validate(min = X, max = Y)` | field | eine Verfeinerung ableiten |
| `@validate(matches = rx#"...")` | field | Regex-Validierung |
| `@serialize(rename = "...", skip, skip_if_null)` | field | Serialisierungssteuerung |
| `@deserialize(default, alias = "...")` | field | Deserialisierungssteuerung |

## Meta {#meta}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@const expr` | expr | Compile-Zeit-Auswertung erzwingen |
| `@meta_macro` | meta fn | als aufrufbares `@name(...)`-Makro bereitstellen |
| `@tactic` | meta fn | als Beweistaktik bereitstellen |
| `@llvm_only` | fn | kann nicht im VBC-Interpreter laufen |
| `@requires_runtime` | fn | benötigt ein bestimmtes Laufzeitfeature |

## Dokumentation {#documentation}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@doc("...")` | beliebig | Dokumentationskommentar |
| `@doc(hidden)` | beliebig | von generierter Dokumentation ausschließen |
| `@deprecated(since = "...", note = "...")` | beliebig | als veraltet markieren |

## Sonstiges {#miscellaneous}

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@std` | beliebig | Markierung für Standardbibliothek |
| `@internal` | beliebig | nur intern (von `verum doc` ignoriert) |
| `@specialize` | impl | Spezialisierungsinstanz |
| `@universe_poly` | fn, type | Universumspolymorphie aktivieren |
| `@cap(name = "X", domain = "Y")` | fn | Als eingebaute Autorisierungsannotation nicht unterstützt; siehe [Einschränkungen von Capabilities](/de/docs/stdlib/security/capabilities). |

## Unterdrückung / Hochstufung von Lints {#lint-suppression-promotion}

Schweregrad-Überschreibungen im Quellcode für `verum lint`. Das erste
Argument ist der Regelname als **String-Literal** (kebab-case, entspricht
exakt den `[lint.severity]`-Schlüsseln); `reason = "..."` ist derzeit
optional, wird jedoch empfohlen.

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@allow("rule", reason = "...")` | fn, type, theorem/lemma/corollary, axiom, Modulebene | Diagnosen der genannten Regel für alles innerhalb der Quellspanne des Elements unterdrücken |
| `@deny("rule")` | gleich | die Regel für alles innerhalb der Spanne des Elements als **Fehler** erzwingen |
| `@warn("rule")` | gleich | die Regel als **Warnung** erzwingen |

Beispiele:

```verum
@allow("redundant-refinement", reason = "zur Dokumentation beibehalten")
type Always is Int{ true };

@deny("todo-in-code")
public fn release_critical() { … }

@warn("deprecated-syntax")
fn experimental() { … }
```

Bei Überlappung gewinnt die spezifischste (kleinste) Unterdrückung;
Attribute im Quellcode stechen immer `[lint.severity]` und CLI-Flags.
Siehe **[Referenz → Lint-Konfiguration → Präzedenzstapel](/de/docs/reference/lint-configuration#precedence-stack)**.

## Diakrisis-Teil-B-Hinweisattribute {#diakrisis-part-b-advisory-attributes}

Diese Attribute annotieren Funktionen / Theoreme / Typen entlang der
Diakrisis-Grundlagenachsen. Sie sind *beratend* — der Compiler verzweigt
nicht auf ihnen; sie werden von Metafunktionen in
`core/meta/diakrisis_attrs.vr` validiert und nachgelagertem Tooling
(Audit, IDE, zukünftige Verifikationsleitern) ohne Grammatikaufblähung
zur Verfügung gestellt.

| Attribut | Ziele | Semantik |
|-----------|---------|-----------|
| `@effect(<kind>)` | fn, theorem | Klassifikator für Berechnungseffekte. Arten: `pure` \| `io` \| `state` \| `async` \| `exception` (Alias `exn`) \| `nondet` (Alias `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | (∞,∞)-kategoriale Stufe. Stufe: Ganzzahl \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | ε-Fixpunktkoordinate + endliches Näherungstiefenbudget (Theorem 141.T). |
| `@ludic_design` | type, value | markiert einen Wert als Ludik-Design (lazy ausgewerteter Beweisbaum). |
| `@cut_elimination[(bound = <int>)]` | fn, theorem | Schrittschranke für Schnittelimination. Standard 1000. |

Beispiele:

```verum
// Funktion klassifiziert als IO-ausführend.
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

// (∞, 1)-Kategorie-Typmarkierung (Lurie HTT-Stufe).
@infinity_category(omega)
public type Topos is { ... };

// Autopoietische rekursive Berechnung mit Tiefenbegrenzung 32.
@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

// Ludik-Beweisdesign mit Standardschranke für Schnittelimination (1000).
@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

// Explizite untere Schranke für budgetknappe CI.
@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

**Architekturhinweis**: Diese Attribute sind beratende Markierungen, keine
Compiler-Dispatch-Primitive. Sie leben gemäß dem Prinzip *typisierte
Attribute sind dem compiler-internen Dispatch vorbehalten* im Metasystem.
Die Validierung befindet sich in den Metafunktionen `parse_effect_attr`,
`parse_infinity_category`, `parse_autopoietic`, `parse_ludic_design`,
`parse_cut_elimination` (alle in `core/meta/diakrisis_attrs.vr`).

### Beratende Attribute lesen {#reading-advisory-attributes}

Lesen Sie Name und Quellspanne über `Attribute.name()` und `Attribute.span()`.
`first_arg()` und `get_arg(index)` leihen Argumente in Quellreihenfolge aus.
Ein fehlendes Argument, ein negativer Index oder ein Index hinter dem Ende
liefert `Maybe.None`. `AttributeArg.is_named()` unterscheidet benannte
Argumente von positionalen. `has_name(name)`, `as_ident()`, `as_string()`
und `as_int()` prüfen den tatsächlichen Namen und Werttyp des Arguments.

`get_named_arg(name)` leiht das erste passende Argument aus. `named_args()`
und `positional_args()` behalten jeweils die Reihenfolge der passenden
Einträge bei, einschließlich Duplikaten. `as_key_values()` gibt eigene
Namen und ausgeliehene Werte zurück. Um vollständige Schlüssel-Wert-Paare
nach Ablauf des Gültigkeitsbereichs des Attributs zu behalten, konsumieren
Sie es mit `into_key_values()`. Beide Operationen bewahren doppelte Namen
und lassen positionale Einträge aus.

`as_ident_list()` kopiert die Bezeichnerwerte positionaler und benannter
Argumente in Quellreihenfolge. Wiederholte Bezeichner behalten ihre
Positionen. String-Literale und Zahlen werden übersprungen. Die
zurückgegebenen Namen bleiben verfügbar, nachdem das Attribut seinen
Gültigkeitsbereich verlassen hat.

Die beratenden Parser behalten die übergebene Quellspanne bei. Beispielsweise
liefert ein an `parse_effect_attr` übergebener Bezeichner `ExN` die
kanonische Art `DiakrisisEffectKind.Exception`. Ein String-Literal mit
derselben Schreibweise liefert `Maybe.None`. Lesen Sie den validierten Wert
je nach Attribut mit `kind()`, `level()`, `epsilon()` und `depth()` oder
`bound()`.

## Benutzerdefinierte Attribute {#custom-attributes}

Benutzerdefiniert über `@meta_macro` (siehe
**[Sprache → Metaprogrammierung](/de/docs/language/meta/overview)**).

Die obigen Diakrisis-Teil-B-Hinweisattribute sind selbst über dieselbe
Metamakro-Infrastruktur implementiert — Benutzer können eigene
Klassifikatoren in benachbarten Metamodulen hinzufügen, ohne den Compiler
zu verändern.

## Siehe auch {#see-also}

- **[Sprache → Attribute](/de/docs/language/attributes)** —
  Nutzungshandbuch.
- **[Sprache → Metaprogrammierung](/de/docs/language/meta/overview)** —
  eigene Attribute schreiben.
- **[Referenz → Grammatik](/de/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** —
  vollständige Attributklassifikation (compiler-intern vs. Metasystem).
