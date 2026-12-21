---
sidebar_position: 5
title: Beweise
description: "Verum-Dokumentation: Beweise."
locale: "de"
canonicalId: "verification/proofs"
canonicalSha256: "f51d4da76e665320"
slug: "/de/docs/verification/proofs"
---

# Beweise {#proofs}

Wenn SMT eine Verpflichtung nicht entlasten kann — weil die Theorie
unentscheidbar ist, die Quantorenstruktur schwierig ist oder die Invariante
Induktion erfordert — schreiben Sie einen **Beweisterm**.

Verums Beweis-DSL ist von Coqs Taktiken und Leans Term-Modus-Beweisen
inspiriert, jedoch direkt in die Sprache integriert.

## Theorem, Lemma, Axiom {#theorem-lemma-axiom}

```verum
theorem reverse_reverse<T>(xs: List<T>): xs.reverse().reverse() == xs {
    proof by induction xs {
        case [] => qed
        case [x, ..rest] => {
            have h: rest.reverse().reverse() == rest by ih;
            calc {
                [x, ..rest].reverse().reverse()
              == { by unfold reverse } (rest.reverse().concat([x])).reverse()
              == { by reverse_append } [x].concat(rest.reverse().reverse())
              == { by h } [x].concat(rest)
              == { by unfold concat } [x, ..rest]
            };
            qed
        }
    }
}
```

- **`theorem`** — ein benannter Beweis, der in der weiteren Verifikation verwendet wird.
- **`lemma`** — ein lokaler Helfer (wie `theorem`, mit geringerer Sichtbarkeit).
- **`axiom`** — eine ungeprüfte Behauptung. Sparsam verwenden.
- **`corollary`** — syntaktischer Zucker für „folgt aus X“.

## Taktiken {#tactics}

Die Produktion `tactic_name` der Grammatik listet diese Namen auf:

### Entscheidungsverfahren {#decision-procedures}

| Taktik | Rolle |
|--------|-------|
| `auto`    | SMT und gängige Entscheidungsverfahren ausprobieren |
| `smt`     | direkt an den Capability-Router delegieren |
| `simp`    | Vereinfachung durch Umschreiben |
| `ring`    | Ring-Axiom-Umschreibung (für Arithmetik) |
| `field`   | Körper-Axiom-Umschreibung |
| `omega`   | lineare Ganzzahl- / rationale Arithmetik |
| `blast`   | aggressive Kongruenzhülle + Umschreibung |
| `trivial` | Entlastung durch Reflexivität / Unmittelbarkeit |

### Beweisstruktur {#proof-structure}

| Taktik | Rolle |
|--------|-------|
| `assumption`    | das Ziel mithilfe einer im Gültigkeitsbereich befindlichen Hypothese schließen |
| `contradiction` | `false` aus der Hypothesenmenge ableiten |
| `induction x`   | strukturelle Induktion über `x` |
| `cases x`       | Fallunterscheidung über `x` |
| `rewrite [= lemma]` | mit einem Lemma umschreiben |
| `unfold name`   | eine Definition entfalten |
| `apply lemma`   | ein benanntes Lemma anwenden |
| `exact term`    | mit dem angegebenen Term schließen |
| `intro` / `intros` | Hypothesen einführen |

### Cubical-/HoTT-spezifisch {#cubical-hott-specific}

| Taktik | Rolle |
|--------|-------|
| `cubical`         | an den Cubical-Normalisierer weiterleiten |
| `category_simp`   | kategorientheoretische Umschreibungen |
| `category_law`    | ein Kategoriegesetz nach Namen anwenden |
| `descent_check`   | eine Descent-artige Eigenschaft verifizieren |

### Kombinatoren {#combinators}

```
try { T } [else { T' }]      // T versuchen, bei Fehlschlag auf T' zurückfallen
repeat [(n)] { T }           // T bis zu n-mal (oder bis zum Fixpunkt) anwenden
first { T1; T2; ... }        // Alternativen der Reihe nach versuchen, beim ersten Erfolg anhalten
all_goals { T }              // T auf jedes verbleibende Ziel anwenden
focus(n) { T }               // T nur auf Ziel Nummer n anwenden
```

### Schlüsselwörter für strukturierte Beweise {#structured-proof-keywords}

```
have   h : T by ...          // lokale Annahme mit Beweis einführen
show   goal                  // zusichern, was wir beweisen
suffices T by ...            // auf den Nachweis von T reduzieren
obtain (a, b) by ex          // eine Existenzaussage destrukturieren
qed                          // das aktuelle Ziel schließen (terminal)
```

Benutzerdefinierte Taktiken erweitern diese Menge über `@tactic meta fn`
(siehe **Erweiterbarkeit von Taktiken** unten).

## `calc` — Gleichungsbasiertes Schließen {#calc-equational-reasoning}

```verum
theorem sum_first_n(n: Int { self >= 0 }): sum(0..=n) == n * (n+1) / 2 {
    proof by induction n {
        case 0 => qed
        case k + 1 => {
            calc {
                sum(0..=k+1)
              == { by unfold sum } sum(0..=k) + (k+1)
              == { by ih } k*(k+1)/2 + (k+1)
              == { by ring } (k+1)*(k+2)/2
            };
            qed
        }
    }
}
```

## Maschinelle Überprüfung {#machine-checking}

Jeder Beweisterm — ob von Hand geschrieben, von einer Taktik erzeugt oder aus
einem SMT-Zertifikat generiert — erreicht **`verum_kernel`**, den
vertrauenswürdigen Prüfer im LCF-Stil. Der Kernel prüft den Beweisterm erneut gegen
seinen deklarierten Typ mittels einer Typisierungsregel pro
`CoreTerm`-Konstruktor — Var / Universe / Pi / Lam / App / Sigma / Pair / Fst /
Snd / PathTy / Refl / PathOver / HComp / Transport / Glue / Refine / Quotient /
QuotIntro / QuotElim / Inductive / Elim / Axiom sowie der Operatoren
Diakrisis ε/α + modal + kohäsiv (∫ ⊣ ♭ ⊣ ♯). Die vollständige Regeltaxonomie
zählt 38 benannte Kernel-Regeln auf (`KernelRule` in
`proof_tree.rs::full_list()`); die vollständige Liste sowie die genauen
Prüfgrenzen finden Sie unter [vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)
(benannte `HComp`- und `Glue`-Terme liefern derzeit `UnsupportedCubical`, und
`replay_smt_cert` prüft Zertifikatsumschlag und Verpflichtungs-Hash, bevor
`KernelError::UnsupportedSmtCertificate` zurückgegeben wird, solange keine
geprüfte Regel-für-Regel-Rekonstruktion verfügbar ist). Das portable Replay
geschlossener Beweise (`verum-native/1` und das explizit gewählte
`verum-native-funext/1`) läuft über die dualen Substitutions- und NbE-Prüfer in
`verum_proof`, und exakte Top-Level-Theoreme (einschließlich rein
Meta-parametrisierter abhängiger Rang-2-Gesetzeshypothesen
`fn<i: meta X>() -> E(...)`, die über `law(j)` instanziiert werden) werden über
`verum_source_proof` elaboriert.

Deshalb liegen Taktiken *außerhalb* von Verums Trusted Computing Base — eine
fehlerhafte Taktik scheitert entweder beim Konstruieren eines Beweisterms oder
baut einen schlecht typisierten Term, den der Kernel zurückweist; sie kann kein
falsches Theorem am Gate vorbeischmuggeln.

`@verify(certified)` führt zusätzlich eine Kreuzvalidierung durch eine
orthogonale Verifikationstechnik aus (über `solve_cross_validate` in
`verum_smt::backend_switcher`) und gibt bei Erfolg eine `.verum-cert`-Datei aus,
die den Beweisterm samt seiner Abhängigkeitsliste von Framework-Axiomen trägt.
Siehe **[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)**
für den vollständigen Regelsatz und
**[Framework-Axiome](/de/docs/verification/framework-axioms)** dafür, wie
postulierte Ergebnisse im Zertifikatsumschlag erscheinen.

## Proof-Carrying Bytecode {#proof-carrying-bytecode}

Verums VBC-Format bettet optional Beweiszertifikate neben dem Bytecode ein (über
`verum_smt::proof_carrying_code`). Ein Konsument des Moduls kann:

- die Beweise unabhängig verifizieren (ohne den Compiler erneut auszuführen);
- dem Zertifikat vertrauen und die Verifikation überspringen;
- das Modul ablehnen, wenn das Zertifikat ungültig ist.

Dies ermöglicht die Verteilung verifizierter Bibliotheken, deren Konsumenten
Beweise offline auditieren können.

## Einen Beweis Bottom-up aufbauen {#building-a-proof-bottom-up}

1. Mit `by auto` beginnen und prüfen, wie weit SMT kommt.
2. Falls es fehlschlägt, das Gegenbeispiel untersuchen.
3. Lemmata (`have h: T by ...`) einführen, die das Problem zerlegen.
4. Wo nötig Induktion anwenden.
5. `qed` erreichen.

Typischer Arbeitsablauf erfahrener Nutzer: 60 % der Verpflichtungen sind `by auto`,
30 % sind `by induction X; auto`, 10 % erfordern echte Arbeit.

## Gängige Muster {#common-patterns}

### Strukturelle Induktion über Listen {#structural-induction-on-lists}

```verum
lemma map_length<A, B>(xs: List<A>, f: fn(A) -> B):
    xs.map(f).len() == xs.len()
{
    proof by induction xs {
        case []            => qed
        case [h, ..t]      => { by rewrite ih; auto }
    }
}
```

### Fallunterscheidung auf Summentypen {#case-analysis-on-sum-types}

```verum
lemma roundtrip(x: Maybe<Int>): from_maybe(to_maybe(x)) == x {
    proof by cases x {
        case None    => qed
        case Some(n) => qed
    }
}
```

### Widerspruchsbeweis {#contradiction}

```verum
lemma no_negative_length(xs: List<T>): xs.len() >= 0 {
    proof by contradiction {
        assume xs.len() < 0;
        // ... Absurdität aus der Definition von len() ableiten
        qed
    }
}
```

## Erweiterbarkeit von Taktiken {#tactic-extensibility}

Benutzer können benutzerdefinierte Taktiken über `meta fn` definieren (siehe
**[Metaprogrammierung](/de/docs/language/meta/overview)**):

```verum
@tactic
meta fn my_tactic(goal: quote) -> quote { ... }

theorem foo() -> ... {
    by my_tactic;
}
```

## Siehe auch {#see-also}

- **[Graduelle Verifikation](/de/docs/verification/gradual-verification)**
  — wann man zu Beweisen greift; die zweischichtige Strategie-Zuteilung.
- **[Cubical & HoTT](/de/docs/verification/cubical-hott)** — Beweistechniken
  für Pfadtypen.
- **[Framework-Axiome](/de/docs/verification/framework-axioms)** —
  Postulieren externer Ergebnisse (Lurie HTT, Connes, Petz, …) mit
  expliziten Zitaten, die von `apply` innerhalb von Beweiskörpern konsumiert werden.
- **[Architektur → SMT-Integration](/de/docs/architecture/smt-integration)**
  — wie Taktiken den Solver aufrufen.
- **[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/trusted-kernel)**
  — die LCF-Prüfschleife, die jeden von Taktiken ausgegebenen Beweisterm erneut
  verifiziert; jede der 22 Grammatik-Taktiken liegt außerhalb der TCB, weil allein
  die Prüfung des Kernels das Gate bildet.
