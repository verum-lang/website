---
sidebar_position: 2
title: proof
description: "Proof-Carrying-Code-Bündel, Verfeinerungsreflektion, Pre-State-Kontrakt-Schnappschüsse, Standard-Taktikbibliothek und Kernel-Brücken-Deklarationen."
status: partial
status_detail: "Unter dem Interpreter ist core.proof.pcc stabil und core.proof.{reflection, contracts_old, kernel_bridge} verfügen über eine partielle Abdeckung (Verfeinerungsreflektierbarkeit, Pre-State-ContractsSnapshot und Rahmenverpflichtungsanalyse sowie K-Refine-Trägeraliase); core.proof.tactics bleibt ungeprüft. Laufzeit-Beweiscontainer bewahren Artefakte auf und begründen selbst keine logische Akzeptanz."
locale: "de"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/de/docs/stdlib/proof"
---

# `core.proof` — Beweisinfrastruktur {#core-proof-proof-infrastructure}

`core.proof` liegt in **Ring 4 (`language-services` in `core/rings.toml`)** und
stellt Verums Standardbibliotheks-Beweisinfrastruktur bereit:
Proof-Carrying-Code-Bündel, Verfeinerungsreflektion, Pre-State-Kontrakt-Rahmenanalyse,
die Standard-Taktikbibliothek und Kernel-Brücken-Deklarationen.

`core.proof` deklariert seine fünf Untermodule, ohne sie auf Wurzelebene zu
re-exportieren, sodass Konsumenten nur die jeweils benötigte Teiloberfläche
einbinden (beispielsweise `mount core.proof.pcc.*;` oder
`mount core.proof.tactics.*;`).

:::warning{title="Container und Brücken begründen keine logische Akzeptanz"}
Laufzeitcontainer in `core.proof` bewahren Beweisartefakte und Metadaten auf;
das Konstruieren eines `ProofBundle`, das Anbringen von `@verify(certified)`
oder das Zitieren einer `kernel_bridge`-Deklaration stellt **keine** logische
Akzeptanz dar. Der portable Beweisprüfer und der bereichsgebundene
Quell-Elaborator sind von diesen Laufzeitträgern getrennt; siehe das
[Verifikationsprofil](../verification/knowledge-systems.md).

Das Modell `core.verify.kernel_v0` der Bibliothek unterscheidet sich ebenfalls
vom nativen Prüfer und darf nicht als verifizierte Implementierung oder als
Korrektheitsbeweis des Produktiv-Kernels interpretiert werden.
:::

## Ein Beweis-Untermodul wählen {#choosing-a-proof-submodule}

| Bedarf | Verwenden | Modul |
| --- | --- | --- |
| Inhaltsadressierte SMT-Beweiszertifikate in VBC-Modulen bündeln und nachschlagen | `ProofBundle`, `ProofCertificate`, `GoalHash`, `empty_bundle`, `bundle_add` | `core.proof.pcc` |
| Reine Verum-Funktionen in SMT-LIB-Deklarationen und definierende Axiome reflektieren | `ReflectedFunction`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` | `core.proof.reflection` |
| Pre-State-Kontrakt-Schnappschüsse mit `old(...)` verfolgen und Rahmenverpflichtungen berechnen | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `compute_frame_obligations` | `core.proof.contracts_old` |
| Standard-Beweistaktiken (Arithmetik, Logik, Struktur, Umschreibung, Meta) zusammensetzen | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` | `core.proof.tactics` |
| K-Refine-Vorbedingungsaliase und `@framework`-Kernel-Brückentypen referenzieren | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, Brückendeklarationen | `core.proof.kernel_bridge` |
| Stufenweise Verifikationsstufen/-zertifikate oder Modal-/Linear-/Separationslogiken konfigurieren | [`core.verify`](./verify) oder [`core.logic`](./logic) | Geschwistermodule für Verifikation & Logik |

## Schnellstart {#quick-start}

Stellen Sie ein inhaltsadressiertes `ProofBundle` mit `core.proof.pcc` zusammen (unter dem Interpreter als **stable** verifiziert):

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## Modulübersicht {#module-map}

| Untermodul | Rolle | Zentrale Elemente |
|---|---|---|
| `core.proof.pcc` | Inhaltsadressierte Beweisbündel im Necula-Stil | `GoalHash`, `ProofCertificate`, `BundleMetadata`, `ProofBundle`, `empty_bundle`, `bundle_add`, `bundle_lookup`, `bundle_size`, `bundle_remove`, `bundle_clear` |
| `core.proof.reflection` | Reflektion reiner Funktionen zu SMT-LIB-Deklarationen und -Axiomen | `ReflectedFunction`, `ReflectabilityVerdict`, `reflected_fn`, `try_reflected_fn`, `is_smtlib_simple_symbol`, `is_smtlib_sort_safe`, `is_reflectable`, `to_smtlib_decl`, `to_smtlib_axiom` |
| `core.proof.contracts_old` | Pre-State-`old(...)`-Kontraktschnappschüsse und Rahmenanalyse | `ContractsSnapshot`, `OldExpr`, `Postcondition`, `ContractsFrame`, `FrameAnalysis`, `compute_frame_obligations`, `analysis_is_clean` |
| `core.proof.tactics` | Standard-Taktikbibliothek (8 Untermodule re-exportiert über `mount core.proof.tactics.*;`) | `basic`, `arithmetic`, `logical`, `structural`, `rewrite`, `combinators`, `forward`, `meta` |
| `core.proof.kernel_bridge` | K-Refine-Vorbedingungsaliase und `@framework`-Brücken zu Kernel-Intrinsiken | `StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`, 9 strikte parametrisierte Brücken, 20 nullstellige Brücken |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` repräsentiert Beweisbündel im Necula-Stil: Ein VBC-Modul kann
Zertifikate für die während seiner Kompilierung entladenen SMT-Ziele mitführen,
sodass nachgelagerte Konsumenten Beweise offline neu verifizieren können, ohne
den vollständigen Compiler aufzurufen.

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // deterministischer Hash des SMT-LIB-Ziels

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // gerendertes SMT-LIB-Ziel
    public solver: Text,                 // z. B. "verum-native", "smt", "portfolio", "manual"
    public proof_object: Text,           // solver-nativer Beweisterm (Base64)
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` und `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Zertifikate werden in einer `Map<Text, ProofCertificate>` mit dem
Goal-Hash-Digest als Schlüssel gespeichert, was ein Nachschlagen in **amortisiert
O(1)** (`bundle_lookup`) und Größenabfragen in **O(1)** (`bundle_size`) ergibt.
Laufende Statistiken liegen auf `b.metadata`:

- `empty_bundle` initialisiert `certificate_count` und `total_duration_ms` mit `0`.
- `bundle_add` ist bei Goal-Hash-Kollisionen idempotent: Das Ersetzen eines
  vorhandenen Digests aktualisiert `total_duration_ms` um die Zeitdifferenz,
  ohne `certificate_count` doppelt zu zählen.
- `bundle_remove` entfernt einen veralteten Eintrag und dekrementiert beide
  Zähler, sofern der Digest vorhanden ist (andernfalls wird das Bündel
  unverändert zurückgegeben).
- `bundle_clear` verwirft alle Zertifikate und setzt beide Zähler zurück,
  während `compiler_version` und `source_path` erhalten bleiben.

`GoalHash` und `ProofCertificate` implementieren `PartialEq`, `Eq`, `Display`
und `Debug`; `GoalHash` implementiert außerdem `Hash` und `Clone`. Um zwei
Bündel zusammenzuführen, falten Sie `bundle_add` über die Einträge der
`certificates`-Map des zweiten Bündels.

### Beispiel {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### Einbettung in VBC {#embedding-into-vbc}

`verum_vbc` serialisiert ein `ProofBundle` in den Abschnitt
`proof_certificates` des VBC-Archivs, wenn `@verify(certified)` aktiv ist. Ein
Konsument kann dem Zertifikat gemäß seiner Deployment-Richtlinie vertrauen,
offline erneut verifizieren, indem er `cert.goal_text` und `cert.proof_object` an
den Prüfer übergibt, oder Archive mit fehlenden oder ungültigen Bündeln
abweisen.

---

## Verfeinerungsreflektion — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` stellt das Datenmodell und den SMT-LIB-Renderer
bereit, die es ermöglichen, dass reine, totale, abgeschlossene Benutzerprädikate
als definierende Axiome im SMT-Solver erscheinen, statt uninterpretierte Symbole
zu bleiben.

### `ReflectedFunction` und SMT-LIB-Injektionsschutz {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

Da reflektierte Axiome in jede nachgelagerte Solver-Anfrage eingehen, erzwingt
die Konstruktion eine strikte SMT-LIB-v2.6-Validierung, um Klausel-Injektion zu
verhindern:

- `parameters.len()` muss gleich `parameter_sorts.len()` sein.
- `name` und jeder Parametername müssen `is_smtlib_simple_symbol` erfüllen
  (nichtleerer ASCII-Buchstabe oder SMT-LIB-v2.6-Simple-Symbol-Satzzeichen,
  gefolgt von ebensolchen plus Ziffern; in `|...|` gequotete Symbole werden
  absichtlich abgewiesen).
- `return_sort` und jede Parametersorte müssen `is_smtlib_sort_safe` erfüllen
  (nichtleer, höchstens 256 Bytes, ausgeglichene Klammern und frei von `;`, `|`,
  `"`, `\`, DEL sowie C0-Steuerzeichen außer Leerzeichen und Tabulator).
- `reflected_fn` löst bei Verstößen eine Panic aus; `try_reflected_fn` gibt für
  nicht vertrauenswürdige oder deserialisierte Eingaben `Maybe.None` zurück.

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Eine Funktion passiert das Korrektheits-Gate genau dann, wenn alle drei
Bedingungen erfüllt sind: rein (keine Berechnungseigenschaften `Mutates` / `IO` /
`Async` / `Fallible`), beweisbar total und abgeschlossen (verweist nur auf ihre
Parameter und bereits reflektierte Symbole). `ReflectabilityVerdict`
implementiert `PartialEq`, `Eq`, `Display` und `Debug`.

### SMT-LIB-Rendering {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` erzeugt `(declare-fun NAME (S1 ... Sn) S)`.
- `to_smtlib_axiom` erzeugt
  `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))` bzw.
  `(assert (= (NAME) BODY))` für nullstellige Funktionen — und bleibt damit
  innerhalb von Fragmenten erster Stufe, ohne `define-fun-rec` zu benötigen.

### Beispiel {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## Pre-State-Kontrakt-Schnappschüsse — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` stellt die Standardbibliotheks-Datenstrukturen und
den Rahmenanalyse-Prüfer für Nachbedingungen bereit, die den Zustand nach der
Ausführung über `old(expr)` mit dem Zustand vor der Ausführung vergleichen (wie
in Eiffel, JML, Dafny und SPARK).

:::note{title="Warum das Modul contracts_old heißt"}
Das Suffix `_old` bezieht sich auf den **`old(expr)`-Pre-State-Schnappschuss-Operator**
in Funktionsnachbedingungen — es ist **keine** Veraltungsmarkierung
(Deprecation). Dieses Modul ist aktuell und tragend für mutierende Funktionen,
deren `ensures`-Klauseln auf Werte vor dem Aufruf verweisen.
:::

### Typen und Operationen {#types-and-operations}

Schnappschüsse werden durch `Map<Text, Text>` und Nachbedingungen/Rahmen durch
`Set<Text>` gestützt, sodass Nachschlagen und Mitgliedschaftsprüfungen in
**amortisiert O(1)** Zeit und die Rahmenanalyse in **O(|old_refs| + |modifies|)**
Zeit laufen.

| Typ | Konstruktoren & Funktionen | Semantik |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`, `snapshot_record(s, loc, value)`, `snapshot_lookup(&s, loc) -> Maybe<Text>`, `snapshot_size(&s) -> Int` | Pre-State-Map mit Speicherortnamen als Schlüssel; letzter Schreibvorgang gewinnt; `Maybe.None` (nicht verfolgt) unterscheidet sich von `Maybe.Some("")` (verfolgter leerer String) |
| `OldExpr` | `OldExpr { location: Text }`, `old_expr(location: Text) -> OldExpr` | Abstrakte Referenz auf einen durch `old(...)` erfassten Speicherort |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`, `postcondition_empty()`, `postcondition_with_old(p, loc)`, `postcondition_with_post(p, loc)` | Verfolgt über `old(...)` gelesene und im Post-State eingeschränkte Speicherorte |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`, `frame_empty()`, `frame_with(f, loc)`, `frame_contains(&f, loc) -> Bool` | Deklariert die Menge der Speicherorte, die eine Funktion verändern darf |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`, `analysis_is_clean(a: &FrameAnalysis) -> Bool` | Meldet `locations_to_snapshot`, `unconstrained_modifications` (im Rahmen modifiziert, aber nie über `old(...)` referenziert) sowie `redundant_old_refs` (außerhalb des Rahmens über `old(...)` referenziert und daher tautologisch gleich dem Post-State) |

### Beispiel: Rahmenverpflichtungen für einen mutierenden Kontrakt prüfen {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // Modelliert: fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // Das Hinzufügen eines uneingeschränkt modifizierten Orts erzeugt eine Warnung
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## Standard-Taktikbibliothek — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` gliedert Verums eingebaute Beweistaktiken in acht
themenspezifische Untermodule und re-exportiert alle öffentlich, sodass ein
einzelnes `mount core.proof.tactics.*;` die gesamte Bibliothek in den
Gültigkeitsbereich holt. Projektlokale Taktikdefinitionen überdecken importierte
Cogs, die wiederum die Standardbibliothek überdecken.

### 1. Basis (`core.proof.tactics.basic`) {#1-basic-core-proof-tactics-basic}

SMT-freie strukturelle Schließer, die in Entladungsleitern zuerst versucht
werden:

| Taktik | Verhalten |
|---|---|
| `refl()` | Schließt syntaktische Reflexivität (`x == x`, `x <= x`, `x >= x`, `Path<A>(a, a)`); vereinfacht nicht |
| `assumption()` | Schließt das Ziel mittels der zuletzt deklarierten passenden lokalen Hypothese |
| `trivial()` | Führt `first { refl; assumption; simp }` aus |
| `exact(term: Expr)` | Schließt das Ziel mit einem explizit übergebenen Beweisterm, der strukturell vom Kernel geprüft wird |
| `by_axiom(name: Text)` | Schlägt ein registriertes Axiom nach Namen nach und wendet es an, unter Bewahrung seiner Framework-Zuordnung für Audits |

### 2. Arithmetik (`core.proof.tactics.arithmetic`) {#2-arithmetic-core-proof-tactics-arithmetic}

Ordnen Sie Arithmetikversuche in `first { ... }`-Blöcken vom günstigsten
(`norm_num` / `omega`) zum teuersten (`nlinarith`):

| Taktik | Fragment |
|---|---|
| `norm_num()` | Normalisierung konstanter Literale (`2 + 3 == 5`, `3 < 5`) |
| `omega()` | Quantorenfreie lineare Ganzzahlarithmetik (LIA) über `Int` mit Konstantenskalierung |
| `linarith()` | Lineare reelle/rationale Arithmetik (LRA) über `Float` / `Real` |
| `nlinarith()` | Nichtlineare Polynomarithmetik über ganzen und reellen Zahlen |
| `ring()` | Polynomnormalisierung in kommutativen Ringen (schneller als nichtlineares SMT für reine Ringidentitäten) |
| `field()` | Körpernormalisierung mit Division; erzeugt `denominator != 0`-Nebenbedingungen |

### 3. Logik (`core.proof.tactics.logical`) {#3-logical-core-proof-tactics-logical}

| Taktik | Verhalten |
|---|---|
| `intro()` / `intro_as(name: Text)` | Führt das Antezedens einer Implikation (`P -> Q`) oder einen Allquantor (`forall x: T. P(x)`) ein |
| `split()` | Zerlegt ein Konjunktionsziel `P && Q` in die Teilziele `P` und `Q` |
| `left()` / `right()` | Legt sich auf den linken oder rechten Zweig eines Disjunktionsziels `P \|\| Q` fest |
| `witness(term: Expr)` | Liefert einen Zeugen `t` für ein Existenzziel `exists x: T. P(x)` |
| `auto()` | Standard-Arbeitspferd: `trivial` → `simp` → `intro` → strukturelle Junktoren → `smt`-Fallback |
| `smt()` | Fähigkeitsgerouteter SMT-Solver-Dispatch |
| `blast()` | Parallele Portfolio-Suche über mehrere Taktiken (der erste Erfolg gewinnt) |
| `by_contradiction()` | Klassischer Widerspruchsbeweis (negiert das Ziel und leitet `False` her) |

### 4. Strukturell (`core.proof.tactics.structural`) {#4-structural-core-proof-tactics-structural}

Verwendet die Induktions- und Fallunterscheidungsprinzipien, die für Verums
induktive Summentypen (`type T is A | B(...)`) abgeleitet werden:

| Taktik | Verhalten |
|---|---|
| `induction(var: Hypothesis)` | Strukturelle Induktion über `var`; öffnet ein Teilziel je Konstruktor mit Induktionshypothesen für rekursive Positionen |
| `induction_on(measure: Expr)` | Wohlfundierte Induktion über ein abnehmendes Maß `m: T -> Nat` |
| `destruct(var: Hypothesis)` | Nicht-induktive Fallunterscheidung über die Varianten von `var` mit frischen Nutzlastnamen |
| `destruct_as(var: Hypothesis, names: List<Text>)` | Fallunterscheidung mit expliziter Benennung jeder Konstruktor-Nutzlast |
| `case(prop: Expr)` | Klassische Fallunterscheidung über eine Aussage (`P` und `¬P`) |
| `cases(var: Hypothesis)` | Kurzform für `destruct`, gefolgt vom Schließen jedes Zweigs mit `trivial` / `auto` |

### 5. Umschreiben (`core.proof.tactics.rewrite`) {#5-rewrite-core-proof-tactics-rewrite}

| Taktik | Verhalten |
|---|---|
| `simp()` | Normalisiert mit der aktiven Vereinfachungsmenge bis zum Fixpunkt |
| `simp_with(lemmas: List<Expr>)` | Führt den Simplifier beschränkt auf eine explizite Lemma-Liste aus |
| `rewrite(eq: Expr)` | Ersetzt Vorkommen von `a` durch `b` anhand von `eq: a == b` |
| `rewrite_reverse(eq: Expr)` | Ersetzt Vorkommen von `b` durch `a` anhand von `eq: a == b` |
| `unfold(name: Text)` / `fold(name: Text)` | Entfaltet oder faltet eine mit `@logic` annotierte Definition wieder zusammen |
| `change(new_goal: Expr)` | Ersetzt das Ziel durch einen definitional gleichen Ausdruck |
| `symm()` | Dreht `a == b` zu `b == a` um |
| `trans(mid: Expr)` | Teilt `a == c` in `a == mid` und `mid == c` |
| `congr()` | Kongruenz auf übereinstimmenden Kopfsymbolen (`f(x, y) == f(a, b)` → `x == a`, `y == b`) |

### 6. Kombinatoren (`core.proof.tactics.combinators`) {#6-combinators-core-proof-tactics-combinators}

| Taktik | Oberflächen- / programmatische Semantik |
|---|---|
| `skip()` / `fail()` | Monoid-Identitäten: `skip` gelingt ohne Zustandsänderung; `fail` schlägt immer fehl |
| `seq(first: Tactic, then: Tactic)` | Sequenzielle Komposition (`first; then`), die `then` auf jedem von `first` erzeugten Teilziel ausführt |
| `orelse(primary: Tactic, fallback: Tactic)` | Versucht `primary`; führt bei Fehlschlag `fallback` aus (`primary \| fallback`) |
| `try_tactic(body: Tactic)` | Best-Effort `try { body }` (äquivalent zu `body \| skip`) |
| `repeat_n(count: Int, body: Tactic)` | Begrenzte Wiederholung bis zu `count` Schritten (stoppt bei Fehlschlag oder unverändertem Ziel) |
| `repeat_until_done(body: Tactic)` | Unbegrenzte Wiederholung, die automatisch anhält, sobald sich das Ziel nicht mehr ändert |
| `first_of(alternatives: List<Tactic>)` | Probiert Alternativen der Reihe nach aus und behält den ersten Erfolg |
| `all_goals(body: Tactic)` | Wendet `body` unabhängig auf jedes offene Teilziel an; schlägt fehl, wenn ein Teilziel fehlschlägt |
| `focus(index: Int, body: Tactic)` | Beschränkt die Ausführung auf das `index`-te Teilziel |
| `case_focus(label: Text, body: Tactic)` | Fokussiert auf ein benanntes Teilziel, das durch `intro_as` oder `case` eingeführt wurde |
| `per_goal_split(branches: List<Tactic>)` | Verteilt `branches` eins zu eins über offene Teilziele (schlägt bei Anzahlabweichung fehl) |
| `solve(body: Tactic)` | Wächter für vollständige Entladung: führt `body` aus und schlägt fehl, falls ein Ziel offen bleibt |

Algebraische Gesetze der Kombinatoren, die vom Taktik-Simplifier durchgesetzt
werden:

- `skip ; t ≡ t` und `t ; skip ≡ t` (Links-/Rechtsidentität der Sequenzierung)
- `(t ; u) ; v ≡ t ; (u ; v)` (Assoziativität)
- `fail | t ≡ t` und `t | fail ≡ t` (Links-/Rechtsidentität der Alternation)
- `repeat_n(0, t) ≡ skip` und `repeat_n(1, t) ≡ t`
- `solve { skip } ≡ fail`, wann immer Ziele offen bleiben

### 7. Vorwärtsschließen (`core.proof.tactics.forward`) {#7-forward-reasoning-core-proof-tactics-forward}

| Taktik | Verhalten |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | Beweist eine Zwischenaussage `ty` mittels `proof` und bindet sie als `name` im lokalen Hypothesenkontext |
| `apply_with(lemma_name: Text, args: List<Expr>)` | Wendet ein Lemma mit expliziten Typ-/Term-Instanziierungsargumenten in Deklarationsreihenfolge an |

### 8. Taktik-Meta-Primitive (`core.proof.tactics.meta`) {#8-tactic-meta-primitives-core-proof-tactics-meta}

| Taktik | Verhalten |
|---|---|
| `quote(body: Tactic)` | Verzögert einen Taktikausdruck als manipulierbares Handle |
| `unquote(handle: Tactic)` | Führt ein gequotetes Taktik-Handle aus (erfüllt das strukturelle Round-Trip-Gesetz `unquote(quote(t)) ≡ t`) |
| `goal_intro()` | Erfasst einen unveränderlichen Wertschnappschuss des aktuellen Zielausdrucks für formbasierten Dispatch |
| `hypotheses_intro()` | Erfasst einen Wertschnappschuss der aktuellen lokalen Hypothesenliste |

### Beispiel: Vorwärtsverkettung und Entladungs-Guards kombinieren {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## Kernel-Brücke — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` stellt `@framework`-Axiomdeklarationen bereit, die
mit algorithmischen Kernel-Dispatchern in `crates/verum_kernel/` gepaart sind
(inspiziert über `verum audit --kernel-intrinsics` und
`verum audit --kernel-discharged-axioms`).

:::warning{title="Vertrauensgrenze"}
Jede Deklaration in `core.proof.kernel_bridge` ist ein `@framework`-Axiom und
kein eigenständiger Verum-Beweisrumpf. Das Zitieren eines Brückenaxioms zeichnet
die Abhängigkeit vom entsprechenden Rust-Kernel-Modul im Audit-Graphen auf; es
konstruiert kein konkretes semantisches Modell und entlädt keine unabhängigen
Theoremprämissen.
:::

### K-Refine-Vorbedingungsaliase {#k-refine-precondition-aliases}

Vier Verfeinerungstyp-Aliase heben Vorbedingungen des Kernel-Dispatchers
direkt in die Argumenttypen, sodass ungültige Aufrufe bereits zur
Typkonstruktionszeit unter der `K-Refine`-Regel des Kernels fehlschlagen, bevor
sie den Dispatcher erreichen:

| Alias | Definition | Rolle |
|---|---|---|
| `StrictPos` | `Int{> 0}` | Nichtleere Diagrammgrößen, Faseranzahlen und Zähler für Zeugenstufen |
| `NonNegInt` | `Int{>= 0}` | Nichtnegative Ordinalstufen, Trunkierungsindizes und Universumsindizes |
| `CatLevelGte1` | `Int{>= 1}` | $(\infty, 1)$-Kategorie- oder höhere Stufen (z. B. Straightening, Epi-Mono-Faktorisierung) |
| `True` | `Bool{== true}` | Zwingende boolesche Vorbedingungszeugen (Giraud-Axiome, Pronk BF1–BF5, SAFT-Bedingungen) |

### Strikte parametrisierte Brücken {#strict-parameterised-bridges}

| Axiom | Parameter | Zugrunde liegende Kernel-Routine |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | Kernel-Regel `identity_is_equivalence` |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### Nullstellige Kernel-Brücken {#zero-argument-kernel-bridges}

| Familie | Axiome |
|---|---|
| Yoneda & Kan-Erweiterungen | `kernel_yoneda_embedding`, `kernel_kan_extension` |
| Faserungen & Straightening | `kernel_straightening_equivalence`, `kernel_grothendieck_construction` |
| Adjunktionen & reflektive Unterkategorien | `kernel_saft_adjunction`, `kernel_reflective_subcategory_aft` |
| Äquivalenzen, Limites & Trunkierung | `kernel_whitehead_promote`, `kernel_compute_colimit`, `kernel_specialised_limits`, `kernel_truncate_to_level` |
| Faktorisierung, Brüche & Topoi | `kernel_epi_mono_factorisation`, `kernel_n_truncation_factorisation`, `kernel_pronk_bicat_fractions`, `kernel_infinity_topos` |
| Grundlagen, Taktiken & Audit-Gates | `kernel_zfc_self_recognition`, `kernel_godel_coding`, `kernel_tactics_industrial`, `kernel_cross_format_gate`, `kernel_mechanisation_roadmap`, `kernel_msfs_self_contained` |

---

## Konformitätsstatus {#conformance-status}

| Untermodul | Status | Konformitätssuite & Hinweise |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — `GoalHash`, `ProofCertificate`, `ProofBundle` Add/Lookup/Remove/Clear/Idempotenz |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` und `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — Pre-State-`ContractsSnapshot` (`None` vs. `Some("")`), `old_expr`, `Postcondition`, `ContractsFrame` und `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | Acht Standard-Taktik-Untermodule |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — K-Refine-Trägeraliase (`StrictPos`, `NonNegInt`, `CatLevelGte1`, `True`); `@framework`-Kernel-Brückenaxiome sind separat |

## Siehe auch {#see-also}

- **[Verifikation → Verfeinerungsreflektion](/de/docs/verification/refinement-reflection)** — Benutzerhandbuch zur `@logic`-Reflektion.
- **[Verifikation → Beweise](/de/docs/verification/proofs)** — Theorem- und Lemma-Syntax zur Erzeugung von Beweiszertifikaten.
- **[Verifikation → Taktik-DSL](/de/docs/verification/tactic-dsl)** — Schreiben eigener Taktiken und Kombinatoren.
- **[Verifikation → Kontrakte](/de/docs/verification/contracts)** — `requires`-, `ensures`- und `old(...)`-Nachbedingungen.
- **[Verifikation → Vertrauenswürdiger Kernel](/de/docs/verification/trusted-kernel)** — Architektur des nativen Beweisprüfers.
- **[Architektur → SMT-Integration](/de/docs/architecture/smt-integration)** — wie der Solver reflektierte Axiome und Zertifikate konsumiert.
- **[Architektur → VBC-Bytecode](/de/docs/architecture/vbc-bytecode)** — der Abschnitt `proof_certificates` eines VBC-Archivs.
- **[Stdlib → verify](/de/docs/stdlib/verify)** — Verifikationsstufen, Versuchsrichtlinie, Zertifikate und Korrektheitsinventare.
- **[Stdlib → meta](/de/docs/stdlib/meta)** — `core.meta.tactic` und Compilezeit-Metaprogrammierung.
