---
sidebar_position: 14
title: Programmextraktion
description: Curry-Howard-Anhebung konstruktiver Beweise in ausführbaren Code (Verum / OCaml / Lean / Coq), mit nativen Bindungs-Wrappern über realize=.
locale: "de"
canonicalId: "verification/program-extraction"
canonicalSha256: "2464196067b288f7"
slug: "/de/docs/verification/program-extraction"
---

# Programmextraktion {#program-extraction}

`verum extract` durchläuft jeden Marker `@extract` / `@extract_witness` /
`@extract_contract` in Ihrem Projekt und gibt den
**Berechnungsinhalt** jeder markierten Deklaration als ausführbaren
Zielsprachencode aus. Es ist das operationelle Gegenstück zu
`verum export` (das `typed-ir` und `owl2-fs` exportiert, während
Zertifikatformate externer Beweisassistenten mit Exit-Code `106`
abgelehnt werden; siehe [Beweisexport](./proof-export.md)).

## Schnellstart {#quick-start}

Extrahieren Sie ausführbaren Code direkt aus einer formal verifizierten reinen
Funktion, deren Beweisverpflichtungen zur Laufzeit getilgt werden:

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. Theoretische Grundlage — die Curry-Howard-Korrespondenz {#1-theoretical-underpinning-the-curry-howard-correspondence}

Die grundlegende Identifikation von *Beweisen* mit *Programmen* in
der Typentheorie ist der Grund, weshalb Extraktion sinnvoll ist:

```text
                  Logikseite                     Berechnungsseite
      ----------------------------       ------------------------------
      Aussage             A              Typ                       A
      Beweis von A        a : A          Term vom Typ A            a : A
      Implikation         A → B          Funktionstyp              A → B
      Konjunktion         A ∧ B          Produkttyp                A × B
      Disjunktion         A ∨ B          Summentyp                 A + B
      Allquantor          ∀ x:A. P(x)    Abhängige Funktion   Π x:A. P(x)
      Existenzquantor     ∃ x:A. P(x)    Abhängiges Paar      Σ x:A. P(x)
      Negation            ¬A             Funktion nach ⊥      A → Empty
      Gleichheit (HoTT)   a = b          Pfadtyp              Path<A>(a,b)
      Verfeinerung        {x:A | P(x)}   Sigma über Bool      Σ x:A. P(x)
```

Ein Beweis von `∀x. ∃y. P(x, y)` ist daher eine Funktion, die für
jedes `x` sowohl ein `y` als auch einen Beleg dafür liefert, dass
`P(x, y)` gilt. Der *Berechnungsinhalt* ist die Funktion `λ x → y`
selbst; alles Übrige ist Evidenz für den Verifier.

`verum extract` kennzeichnet die Extraktionsart im ausgegebenen
Kopfkommentar (`@extract` / `@extract_witness` / `@extract_contract`)
und gibt ein Gerüst für das gewählte Ziel aus. (Im aktuellen Emitter
verwenden alle drei Marker dasselbe `emit_scaffold`-Körper-Lowering
und synthetisieren weder Laufzeitvertrags-Assertions für
`@extract_contract` noch extrahieren sie einen Beweiskörper für
`@extract_witness`.)

### Warum das in der Praxis wichtig ist {#why-this-matters-in-practice}

- Code, der in die Produktion geht, wurde *bereits* in Verums Verifier
  als korrekt bewiesen. Extraktion ist kein separater Beweisschritt —
  sie ist die Projektion des verifizierten Terms auf eine ausführbare
  Oberfläche.
- Der extrahierte Code hängt zur Laufzeit nicht von Verum ab; Sie
  können ihn in jede Umgebung ausliefern, die OCaml / Lean / Coq
  kompiliert oder Verum direkt ausführt.
- Die Fehlerfläche schrumpft auf *den Lowerer*, den *Zielcompiler*
  und die *Laufzeit* — nichts davon gehört zur Beweis-TCB.

## 2. Die drei Extraktionsmodi {#2-the-three-extraction-modes}

| Marker | Was ausgegeben wird | Typischer Einsatz |
|--------|---------------------|-------------------|
| `@extract` | Deklarationskörper (abgesenkter reiner Kern oder Gerüst) | konkrete Algorithmen mit verifizierten Vor-/Nachbedingungen |
| `@extract_witness` | Aussagenausdruck der Deklaration (im Header als `@extract_witness` markiert) | konstruktive Existenzspezifikationen |
| `@extract_contract` | Deklarationskörper, im Header als `@extract_contract` markiert (Synthese von Laufzeitvertrags-Assertions wird noch nicht ausgegeben) | Grenzdeklarationen, die zur Vertragserhaltung markiert sind |

Jeder Marker akzeptiert:

- Ein optionales positionales **Ziel**: `verum` (Standard), `ocaml`,
  `lean` oder `coq`.
- Ein optionales Schlüsselwort **`realize="<fn_name>"`**, das an eine
  handgeschriebene native Funktion delegiert, statt den Körper zu
  synthetisieren.

Eine einzelne Deklaration kann mehrere `@extract`-Marker tragen;
alle Ziele schreiben in ein einziges flaches Ausgabeverzeichnis
(`extracted/<decl>.<ext>`).

### 2.1 `@extract` — Extraktion des vollständigen Körpers {#2-1-extract-full-body-extraction}

Verwenden Sie dies, wenn die Funktion oder das Theorem einen
bedeutsamen Berechnungsinhalt hat, den Sie als ausführbaren Code
benötigen:

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

Nach `verum extract` gibt `extracted/factorial.vr` das Verum-Zielgerüst
aus. Für Nicht-Verum-Ziele (`ocaml`, `lean`, `coq`) gibt `emit_scaffold`
derzeit nullstellige Unit-Gerüste aus (`let factorial () = …`,
`def factorial : Unit := …`, `Definition factorial := … .`), ohne
Parameterlisten oder Rückgabetypen abzusenken, sodass parametrisierte
Deklarationen vor dem Kompilieren unter `dune`, `lake` oder `coqc` eine
manuelle Verdrahtung der Parameter erfordern.

### 2.2 `@extract_witness` — Nur-Zeugen-Extraktion {#2-2-extractwitness-witness-only-extraction}

Verwenden Sie dies, um konstruktive Theoreme für die Zeugenextraktion zu
markieren. Im aktuellen Emitter senkt `collect_extract_requests` den
`proposition`-Ausdruck des Theorems in ein mit `@extract_witness`
markiertes nullstelliges Gerüst ab, statt einen ausführbaren Zeugen aus
dem `proof`-Körper zu synthetisieren:

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

### 2.3 `@extract_contract` — vertragserhaltende Extraktion {#2-3-extractcontract-contract-preserving-extraction}

Markiert eine Deklaration, deren Verfeinerung an einer FFI- oder
schwächer typisierten Grenze geprüft werden soll:

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

Im aktuellen Emitter (`emit_scaffold`) erfasst `@extract_contract` die
Markerart im Dateikopfkommentar und gibt dasselbe abgesenkte
Körpergerüst wie `@extract` aus — eine automatische Injektion von
Laufzeit-Assertions wird noch nicht erzeugt.

## 3. Ziele und Konventionen je Zielsystem {#3-targets-and-per-target-conventions}

| Ziel | Endung | Kommentar | Blocksyntax | Modulform |
|------|--------|-----------|-------------|-----------|
| `verum` | `.vr` | `//` | `{ … }` | erneute Prüfung mit `verum check` |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

Ausgabepfade sind standardmäßig `<project>/extracted/<decl-name>.<ext>`;
überschreibbar mit `--output <dir>`.

### 3.1 Abdeckungsmatrix {#3-1-coverage-matrix}

Die OCaml- / Lean- / Coq-Lowerer haben *bauartbedingt eine
Teilabdeckung* — sie übersetzen den rein funktionalen Kern idiomatisch
und weichen für Formen außerhalb ihres Vokabulars auf ein
Metadaten-Kommentargerüst aus. Das Ziel `verum` ist strukturell
(Signatur + Körper wortgetreu) und deckt alles ab, was `verum check`
akzeptiert.

| Konstrukt | Verum | OCaml | Lean 4 | Coq |
|-----------|:-----:|:-----:|:------:|:---:|
| Literale (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| Variablen / Pfade | ✓ | ✓ (gemangelt) | ✓ | ✓ |
| Binäre Operationen (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| Vergleiche (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| Bitweise (&, \|, ^, <<, >>) | ✓ | `land` / `lor` / usw. | `&&&` / `\|\|\|` | ✗ (nur Präfix) |
| Logisch && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| Konkatenation `++` | ✓ | `@` | `++` | `++` |
| Unär `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| Funktionsaufrufe | ✓ | ✓ | ✓ | ✓ |
| Methodenaufrufe `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| Feldzugriff `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| Pipeline `\|>` | ✓ | ✓ (nativ) | ✓ (nativ) | `(f x)` (Umschreibung) |
| Tupel `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| Tupel-Index `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| Index `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (Standardwert nötig) |
| Null-Koaleszenz `a ?? b` | ✓ | Match auf `Option` | Match auf `some` | Match auf `Some` |
| Match-Ausdrücke | ✓ | ✓ | ✓ | ✓ |
| Closures `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Match-Arm-Guards | ✓ | ✗ | ✗ | ✗ |
| Closures mit `async` / `move` / Kontext | ✓ | ✗ | ✗ | ✗ |
| Generische Methoden mit `<T>` | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| Mutation, async, await | ✓ | ✗ | ✗ | ✗ |
| Record-Muster / Slice / Range | ✓ | ✗ | ✗ | ✗ |

Wird eine Teilform nicht unterstützt, gibt der Lowerer `None` zurück
und der Emitter fällt auf einen Metadaten-Kommentar zurück, der den
ursprünglichen Verum-Quelltext zur manuellen Übersetzung enthält:

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

Dies hält die Datei strukturell wohlgeformt (kompiliert als Stub),
ohne stillschweigend falschen Code auszugeben.

### 3.2 Bezeichner-Mangling {#3-2-identifier-mangling}

OCaml hat strengere Bezeichnerregeln als Verum:

- Verum-Bezeichner sind alphanumerisch + Unterstrich — in OCaml
  bereits gültig.
- Verum-Namen, die mit einer Ziffer beginnen, erhalten das Präfix `_`
  (z. B. `1foo` → `_1foo`).
- Nicht-alphanumerische Zeichen in benutzerdefinierten Namen werden
  auf `_` abgebildet (z. B. `plus.comm` → `plus_comm`).
- Top-Level-OCaml-Bindungsnamen (`mangle_ocaml_ident`) stellen Namen mit
  einem führenden ASCII-Großbuchstaben `_` voran und wandeln den
  Anfangsbuchstaben in Kleinbuchstaben um (z. B. `Foo` → `_foo`),
  während `ocaml_lower::mangle_ident` auf Ausdrucksebene großgeschriebene
  Variantenkonstruktoren beibehält.

Die Lean- und Coq-Emitter mangeln Bezeichner nicht.

### 3.3 String-Escaping {#3-3-string-escaping}

Die Anführungs- und Escape-Konventionen jedes Zielsystems werden
eingehalten:

| Ziel | `"` | `\` | Zeilenumbruch | Nicht-ASCII |
|------|-----|-----|---------------|-------------|
| OCaml | `\"` | `\\` | `\n` | Durchreichung (UTF-8) |
| Lean | `\"` | `\\` | `\n` | Durchreichung (UTF-8) |
| Coq | `""` | Durchreichung | Durchreichung | Durchreichung |

## 4. Die `realize="<fn_name>"`-Direktive {#4-the-realize-directive}

`realize=` kürzt den Pfad der Körpersynthese ab: Statt den Beweisterm
abzusenken, erzeugt der Emitter einen dünnen Wrapper, der an die
benannte native Funktion delegiert. Die verifizierte
Oberflächensignatur bleibt erhalten; der Körper wird zu einem
einzigen Delegationsaufruf.

Dies ist das kanonische Muster, um eine verifizierte Spezifikation
an ein Laufzeit-Intrinsic, einen fremden Syscall-Wrapper oder ein
handgeschriebenes SIMD-/Assembler-Primitiv zu binden — ohne an der
Grenze die beweisgeprüften Typen zu verlieren.

### 4.1 Wann sie verwendet wird {#4-1-when-to-use-it}

- Der Beweis erfasst den *Vertrag* eines Primitivs, das bereits in
  einer anderen Laufzeit existiert (libc, OpenSSL, ein
  Hardware-Intrinsic).
- Der Verum-Körper ist ein Platzhalter oder Pseudocode, der nicht
  der vorgesehene Laufzeitpfad ist.
- Sie möchten, dass der Verifier an der Aufrufstelle eine
  Verfeinerung erzwingt, die eigentliche Berechnung aber eine
  handoptimierte Implementierung trifft.

### 4.2 Wrapper-Formen je Zielsystem {#4-2-per-target-wrapper-shapes}

| Ziel | Wrapper |
|------|---------|
| Verum | `@extracted public fn name(...) { native_fn() }` |
| OCaml | `let name () = native_fn ()` |
| Lean | `def name : Unit := native_fn ()` |
| Coq | `Definition name := native_fn tt.` |

### 4.3 Praxisbeispiel — native `realize`-Bindung {#4-3-worked-example-x25519-binding}

```verum
// Illustrative `@extract(ocaml, realize = ...)`-Bindung für einen X25519-
// Skalarmultiplikations-Wrapper (in der Stdlib bindet `core/security/ecc/x25519.vr`
// direkt über `@intrinsic("verum.x25519.scalar_mult")` statt über `@extract`).
// Die explizite Angabe von `ocaml` wählt die `.ml`-Ausgabe; ohne Angabe
// ist das Ziel standardmäßig `verum` (`.vr`).

@extract(ocaml, realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // Der Körper ist ein Platzhalter — die realize-Bindung übernimmt
    // zur Extraktionszeit. Der Verifier typprüft dennoch die
    // Oberfläche, sodass Aufrufer die beweisgeprüfte Signatur erhalten,
    // ohne für die Referenzportierung in Verum zu zahlen.
    ...
}
```

Nach `verum extract` lautet die OCaml-Ausgabe:

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(ocaml)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

Sie können ein explizites Ziel mit `realize=` kombinieren:

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 Mehrere Zielsysteme, eine Bindung {#4-4-multiple-targets-one-binding}

Stapeln Sie `@extract`-Marker, um eine einzelne `realize`-Bindung
auf mehrere Zielfamilien aufzufächern:

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. CLI-Workflow — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| Argument | Bedeutung |
|----------|-----------|
| (keine Args) | jede `.vr`-Datei unter dem Manifest-Verzeichnis durchlaufen |
| `<file.vr>` | nur die benannte Datei scannen |
| `--output <dir>` | nach `<dir>/` schreiben (Standard `extracted/`) |

Exit-Codes:

- `0` — vollständig durchgelaufen (auch wenn keine Marker gefunden wurden
  oder einzelne nicht parsbare Dateien als `skipped` gezählt werden).
- ungleich null — E/A-Fehler oder ein harter CLI-Argumentfehler.

`discover_vr_files` durchläuft den Projektbaum über `walkdir::WalkDir`
(in Dateisystemreihenfolge, nicht sortiert) und schreibt eine Datei je
extrahierter Deklaration nach `<output>/<decl>.<ext>`.

## 6. Audit-Spur und vertrauenswürdige Grenze {#6-audit-trail-and-trusted-boundary}

Jede ausgegebene Datei trägt einen Header, der angibt:

1. Die Extraktionsart (`@extract` / `@extract_witness` /
   `@extract_contract`).
2. Das Ziel.
3. Die `.vr`-Quelldatei, aus der die Deklaration stammt.
4. Ob eine `realize=`-Bindung aktiv ist, sowie den Namen der
   gebundenen nativen Funktion.
5. Ob das Körper-Lowering erfolgreich war oder auf das
   Metadaten-Kommentargerüst zurückgefallen ist.

Diese fünf Zeilen sind stabil, maschinenlesbar und für nachgelagerte
Auditoren leicht mit `grep` durchsuchbar:

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

`realize`-Bindungen sind Teil der vertrauenswürdigen Grenze — der
Verifier hat die *Oberfläche* bewiesen, nicht die native
Implementierung. Verfolgen Sie sie explizit in Ihrem
Supply-Chain-Audit.

## 7. Vergleich — extract vs. export {#7-comparison-extract-vs-export}

| Achse | `verum extract` | `verum export` |
|-------|-----------------|----------------|
| Ausgabe | ausführbarer Code / Gerüste | versionierte typisierte IR (`typed-ir`) oder OWL-2-Functional-Syntax-Ontologie (`owl2-fs`) |
| Standardziel | Verum (erneut prüfbar) | keines (`--to` muss übergeben werden) |
| Unterstützte Ziele | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs` (Formate externer Beweisassistenten `dedukti`, `coq`, `lean`, `agda`, `metamath` werden vor dem Schreiben mit Exit-Code `106` abgelehnt) |
| Treiber je Dekl. | typisierte `@extract*`-Attribute | einzelne geprüfte Datei (`typed-ir`) oder projektweite `@owl2_*`-Attribute (`owl2-fs`) |
| Standard-Ausgabepfad | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) oder `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| `realize=`-Unterstützung | ja | nein |

Verwenden Sie `verum extract`, wenn Sie **ausführbaren Code** aus verifizierten
Deklarationen ableiten möchten. Verwenden Sie `verum export --to typed-ir` oder
`--to owl2-fs` für typisierte AST- oder OWL-2-Ontologie-Artefakte; für
geprüfte native Beweiszertifikate (`verum-native/1` / `.vproof`) siehe
[Beweisexport](./proof-export.md) und
[Natives Beweis-Replay](../tooling/native-proof-replay.md).

## 8. Häufige Muster und Rezepte {#8-common-patterns-and-recipes}

### 8.1 Mehrziel-Extraktion {#8-1-multi-target-extraction}

Geben Sie dieselbe verifizierte Definition in mehrere Zielsprachen aus,
indem Sie `@extract`-Marker stapeln:

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

CI-Pipeline (nach Verdrahtung der Parametersignaturen in etwaige Nicht-Verum-Unit-Gerüste):

```bash
verum extract --output build/extracted
verum check build/extracted/safe_div.vr
```

### 8.2 FFI-Exporte mit `@extract_contract` markieren {#82-refinement-preserving-ffi-export}

Markieren Sie Grenzdeklarationen mit `@extract_contract`, damit
nachgelagerte Reviews und Werkzeuge erkennen, dass die Verfeinerung
vertragstragend ist (wobei zu beachten ist, dass der aktuelle
`emit_scaffold` `@extract_contract` im Kopfkommentar erfasst, ohne
bisher Laufzeit-Assertions zu synthetisieren):

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

### 8.3 Verifizierte Spezifikation, handoptimierte Implementierung {#8-3-verified-spec-hand-tuned-implementation}

Verknüpfen Sie eine verifizierte Oberfläche mit einer handoptimierten
Routine, ohne die beweisgeprüfte Signatur zu verlieren:

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // Der Verum-Körper beweist die Nachbedingung; die realize-
    // Bindung leitet Laufzeitaufrufe an das SIMD-Primitiv weiter.
    ...
}
```

### 8.4 Selektive Extraktion {#8-4-selective-extraction}

Nur eine einzelne Datei durchlaufen:

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

Nützlich für enge innere CI-Schleifen, in denen der vollständige
Projektdurchlauf zu aufwendig ist.

## 9. Häufige Fallstricke {#9-common-pitfalls}

- **Lowerer-Fallback ist kein Fehlschlag.** Ein
  Metadaten-Kommentargerüst in OCaml-/Lean-/Coq-Ausgabe bedeutet,
  dass das Konstrukt die Teilabdeckungs-Untermenge verlassen hat; der
  verifizierte Verum-Quelltext bleibt im Kommentar erhalten. Übersetzen
  Sie manuell oder bleiben Sie beim Verum-Ziel.
- **`realize=` überspringt das Körper-Lowering vollständig.** Wenn Sie
  `realize="..."` setzen, wird der Körper bedingungslos durch den
  Delegations-Wrapper ersetzt — der Lowerer wird nie aufgerufen.
  Nutzen Sie dies, wenn Sie die Bindung ausdrücklich *wollen*.
- **Zielsyntax ist pro Ziel idiomatisch, nicht wörtliches Verum.**
  `Eq` wird in OCaml zu `=`, in Lean zu `==` (entscheidbare
  Laufzeitgleichheit) und in Coq zu `=?` (mathcomp-Bool-Gleichheit)
  abgesenkt. Lesen Sie die Abdeckungstabelle in §3.1, bevor Sie sich
  auf eine bestimmte Oberfläche verlassen.
- **Gemangelte Bezeichner (nur OCaml).** Die Top-Level-OCaml-Ausgabe
  mangelt `plus.comm` zu `plus_comm` und ein führendes Großbuchstaben-`Foo`
  zu `_foo`. Die Lean- und Coq-Emitter übernehmen Verum-Bezeichnernamen
  wörtlich ohne Mangling.
- **Bei Match-Guards wird abgebrochen.** Ein `match`-Arm mit einem
  `when`-Guard liefert vom Lowerer `None` zurück (kontrollierter
  Fallback). Strukturieren Sie als verschachteltes `if` im Körper um,
  damit der Teil-Lowerer es verarbeiten kann.

## 10. Siehe auch {#10-see-also}

- **[Referenz → Attributregister](/de/docs/reference/attribute-registry#program-extraction)** — vollständige Attributtabelle.
- **[Referenz → CLI-Befehle](/de/docs/reference/cli-commands#verum-extract-file-output-dir)** — Flag-Referenz.
- **[Verifikation → Beweisexport](/de/docs/verification/proof-export)** — Export von *Beweiszertifikaten* (statt Programminhalt).
- **[Verifikation → CLI-Workflow](/de/docs/verification/cli-workflow)** — vollständige Verifikations-CLI-Oberfläche.
- **[Sprache → Attribute](/de/docs/language/attributes)** — Anwendungsleitfaden für Attribute.
