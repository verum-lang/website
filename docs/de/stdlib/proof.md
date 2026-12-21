---
sidebar_position: 2
title: proof
description: "Proof-Carrying-Code-Bündel und Verfeinerungsreflektion — jeder öffentliche Typ."
status: regression-only
locale: "de"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/de/docs/stdlib/proof"
---

# `core.proof` — Beweisinfrastruktur {#core-proof-proof-infrastructure}

Laufzeitunterstützung für die Speicherung von Beweisbündeln, Verfeinerungsreflektion,
Taktik-Kombinatoren und die Brücke zum Beweis-Kernel. Diese Container bewahren
Artefakte auf; das Erzeugen eines Bündels oder das Anbringen von `@verify(certified)`
stellt keine logische Akzeptanz dar. Der portable Checker und der bereichsgebundene
Quell-Elaborator sind von diesen Laufzeitträgern getrennt; siehe das
[Verifikationsprofil](../verification/knowledge-systems.md).

Das ältere Modell `core.verify.kernel_v0` der Bibliothek ist ebenfalls vom nativen
Checker zu unterscheiden. Seine unfertigen Substitutions-/Reduktionsroutinen dürfen nicht
als verifizierte Implementierung oder als Korrektheitsbeweis des Produktiv-Kernels interpretiert werden.

| Datei | Inhalt |
|---|---|
| `pcc.vr` | `GoalHash`, `ProofCertificate`, `ProofBundle`, `BundleMetadata`, Bündel-Operationen |
| `reflection.vr` | `ReflectedFunction`, `ReflectabilityVerdict`, SMT-LIB-Validierung und -Ausgabe |
| `kernel_bridge.vr` | Primitive zur Übersetzung von Beweistermen zwischen AST und Kernel |
| `tactics/` | Taktik-Kombinatoren, Standard-Taktiken und Registrierung eigener Taktiken |
| `contracts_old.vr` | Kontrakt-Hilfsfunktionen für `old(...)`-Schnappschüsse |

---

## Proof-Carrying Code — `pcc.vr` {#proof-carrying-code-pcc-vr}

Das Beweisbündel im Necula-Stil: Ein VBC-Modul kann Zertifikate für die
SMT-Ziele mitführen, die seine Kompilierung entladen hat, sodass nachgelagerte
Konsumenten die Beweise erneut verifizieren können, ohne den gesamten Compiler aufzurufen.

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SHA-256 des SMT-LIB-Ziels

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // gerendertes SMT-LIB-Ziel
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // solver-nativer Beweisterm (base64)
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

Laufende Statistiken sind direkt am Bündel über
`b.metadata.certificate_count` und `b.metadata.total_duration_ms` verfügbar:
`empty_bundle` initialisiert beide auf null, `bundle_add` aktualisiert sie bei
Goal-Hash-Kollisionen idempotent (ersetzt den früheren Eintrag und passt
`total_duration_ms` um die Differenz an, ohne `certificate_count` doppelt zu
zählen), `bundle_remove` dekrementiert beide Werte bei vorhandenem Digest, und
`bundle_clear` leert alle Einträge unter Beibehaltung von `compiler_version`
und `source_path`. `GoalHash` und `ProofCertificate` implementieren `PartialEq`,
`Eq`, `Display` und `Debug` (`GoalHash` zudem `Hash` und `Clone`). Um zwei
Bündel zu kombinieren, falten Sie `bundle_add` über die Einträge der
`certificates`-Map des zweiten Bündels.

### Beispiel {#example}

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### Einbettung in VBC {#embedding-into-vbc}

`verum_vbc` serialisiert ein `ProofBundle` in den Abschnitt
`proof_certificates` des VBC-Archivs, wenn `@verify(certified)` aktiv ist.
Ein Konsument kann:

- dem Zertifikat **vertrauen** und die Verifikation überspringen;
- offline **erneut verifizieren**, indem `cert.goal_text` + `cert.proof_object`
  zurück in den benannten `solver` eingespeist werden;
- **ablehnen**, wenn das Bündel fehlt oder ungültig ist.

---

## Verfeinerungsreflektion — `reflection.vr` {#refinement-reflection-reflection-vr}

Ermöglicht es, dass benutzerdefinierte reine Prädikate als Definitionen im
SMT-Solver erscheinen. Das **Korrektheits-Gate** erzwingt, dass nur reine,
abgeschlossene Funktionen mit einem einzelnen Ausdruck reflektierbar sind —
der Rest wird vom Compiler uninterpretiert gelassen.

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

`try_reflected_fn` prüft die übereinstimmende Länge von Parametern und Sorten
und lehnt unsichere SMT-LIB-Bezeichner oder -Sorten ab (gibt bei nicht
vertrauenswürdiger Eingabe `Maybe.None` zurück, statt zu panicken).

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

Eine Funktion ist genau dann reflektierbar, wenn alle drei Bedingungen gelten. Typische
Fehlergründe: Aufrufe von E/A, nicht-strukturelle Rekursion ohne
Terminierungsmaß, freie Variablen aus der Umgebung erfasst.

### SMT-LIB-Ausgabe {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` emittiert `(declare-fun NAME (S₁ … Sₙ) S)` — eine
  uninterpretierte Funktionsdeklaration.
- `to_smtlib_axiom` emittiert `(assert (forall ((x₁ S₁) … (xₙ Sₙ))
  (= (NAME x₁ … xₙ) BODY)))` — oder `(assert (= (NAME) BODY))` für
  nullstellige Funktionen. Eine allquantifizierte Gleichung statt einer
  rekursiven Definition, sodass der Solver in Fragmenten erster Stufe
  bleibt, ohne `define-fun-rec`-Unterstützung zu benötigen.

### Beispiel {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// Compiler erzeugt äquivalente ReflectedFunction:
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// Die Axiom-Form ist das, was der Solver sieht:
let ax = to_smtlib_axiom(r);
```

Nun ist `Sorted<Int> is List<Int> { is_sorted(self) }` ein nutzbarer
Verfeinerungstyp, mit `is_sorted` als benanntem Prädikat, das der SMT-Solver
bei Bedarf entfalten kann.

---

## Querverweise {#cross-references}

- **[Verifikation → Verfeinerungsreflektion](/de/docs/verification/refinement-reflection)** — Benutzeroberfläche.
- **[Verifikation → Beweise](/de/docs/verification/proofs)** — Theorem-/Lemma-DSL, die diese Zertifikate erzeugt.
- **[Architektur → SMT-Integration](/de/docs/architecture/smt-integration)** — wie der Solver diese Typen verarbeitet.
- **[Architektur → VBC-Bytecode](/de/docs/architecture/vbc-bytecode)** — der Abschnitt `proof_certificates` eines VBC-Archivs.
