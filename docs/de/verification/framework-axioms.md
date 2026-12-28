---
sidebar_position: 7
title: Framework-Axiome
description: "Externe mathematische Resultate als vertrauenswürdige Axiome mit expliziter Quellenangabe postulieren und die resultierende Vertrauensgrenze über verum audit --framework-axioms auflisten."
locale: "de"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/de/docs/verification/framework-axioms"
---

# Framework-Axiome {#framework-axioms}

> Manche Theoreme stammen aus der übrigen Mathematik. Verum ermöglicht es,
> sie als Axiome zu postulieren und dabei die Vertrauensgrenze
> **absolut explizit** zu halten — jedes externe Resultat, auf das sich ein Beweis stützt,
> erscheint mit Name und Quellenangabe in `verum audit --framework-axioms` und
> `verum audit --coord`.

## Schnellstart {#quick-start}

Halten Sie Domänenannahmen explizit in `requires`-Klauseln fest, statt sie als ungeprüfte Axiome zu verbergen:

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## Warum Framework-Axiome existieren {#why-framework-axioms-exist}

Nicht jedes Theorem kann oder sollte aus ersten Prinzipien neu bewiesen werden.

- **HTT 6.2.2.7** (Luries *Higher Topos Theory*) besagt, dass die
  ∞-Kategorie der Garben auf einem kleinen ∞-Situs ein ∞-Topos ist. Ein
  mechanisierter Beweis von HTT existiert in keinem Beweisassistenten.
- **Connes 2008 Axiom (vii)** (die Bedingung erster Ordnung im
  Rekonstruktionstheorem von Connes–Chamseddine für Spektraltripel) gehört zu einem
  bekannten 7-Axiome-Paket; auch den umgebenden Rekonstruktionsbeweis hat
  bisher niemand mechanisiert.
- **Petz 1996** klassifiziert monotone Metriken auf Matrixräumen — ebenfalls
  bekannt, aber nicht mechanisiert.

Den Fortschritt zu verweigern, bis jedes solche Resultat aus der nackten
Typentheorie neu bewiesen ist, würde die Formalisierung nicht-trivialer
Physik oder Mathematik unmöglich machen. So zu tun, als wären die Resultate
lokal im Beweis enthalten, würde die Vertrauensgrenze für externe Gutachter unsichtbar machen.

Verums Lösung ist ein typisiertes Attribut: **Deklariere die Abhängigkeit
explizit am Axiom, mit einer nachprüfbaren Quellenangabe.**

## Ein Framework-Axiom deklarieren {#declaring-a-framework-axiom}

Die Syntax ist ein gewöhnliches Attribut an einem `axiom` (oder jedem Theorem,
Lemma bzw. Korollar, das man als transitiv von einem externen Resultat
abhängig kennzeichnen möchte):

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

Zwei Argumente, stets in dieser Reihenfolge:

1. Ein **Framework-Bezeichner** — kurz, maschinenlesbar, `snake_case`.
   Konvention: Entspricht der Datei unter `core/math/frameworks/<name>.vr`,
   in der das vollständige Axiom-Paket des Frameworks liegt. Die Stdlib stellt
   elf kanonische Pakete bereit; die rechte Spalte führt die Anzahl der
   jeweiligen Axiome auf:

   | Bezeichner                | Quelle                                                    | Stdlib-Datei                                         | Axiome |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|-------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7      |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5      |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Theorem 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8      |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4      |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) Kodim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8      |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4      |
   | `diakrisis`               | Diakrisis-Grundlagentheoreme (108.T-α/ε-Dualitätskern)    | `core/math/frameworks/diakrisis.vr`                  | 5      |
   | `diakrisis_acts`          | Diakrisis-Acts-Verzeichnis (Artikulationskalkül-Aktionen) | `core/math/frameworks/diakrisis_acts.vr`             | 16     |
   | `diakrisis_biadjunction`  | Diakrisis-Biadjunktionstheoreme                           | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2      |
   | `diakrisis_extensions`    | Diakrisis-Grundlagenerweiterungen                         | `core/math/frameworks/diakrisis_extensions.vr`       | 4      |
   | `diakrisis_stack_model`   | Diakrisis-Stack-Modell-Theoreme                           | `core/math/frameworks/diakrisis_stack_model.vr`      | 5      |

   Die Stdlib stellt **68 Framework-Axiome über 11 Ein-Datei-Frameworks** unter
   `core/math/frameworks/` bereit (zuzüglich 2 Axiomen in
   `core/math/frameworks/registry.vr`), neben Mehrmodul-Framework-Paketen
   (`owl2_fs/`, `msfs/` und `bounded_arithmetic/`).
   Das Hinzufügen eines neuen Frameworks erfordert lediglich das Ablegen einer
   neuen Datei in `core/math/frameworks/` und deren Referenzierung in Beweisen.
   Die Audit-CLI erkennt sie automatisch; `verum audit --framework-axioms`
   listet das vollständige Inventar auf.

   Jede Stdlib-Datei folgt einer einheitlichen Struktur:

   - ein Träger-Protokoll (z. B. `Site`, `InfinityTopos`, `SpectralTriple`,
     `OperatorMonotoneFunction`, `FunctionGerm`, `Tricategory`), das
     die minimalen algebraischen Daten bezeugt, über die die Axiome sprechen;
   - ein `@framework(name, "citation")`-Axiom pro benanntem Theorem im
     Quellwerk;
   - `requires`- / `ensures`-Klauseln, die die Vorbedingung und die
     Konklusion jedes Theorems tragen, sodass nachgelagerte `apply`-basierte
     Beweise sie tatsächlich verwenden können.

2. Eine **Quellenangabe** — ein frei formulierbares Zeichenkettenliteral. So präzise,
   dass ein Prüfer das genaue Resultat auffinden kann: Abschnittsnummer,
   Theoremnummer, Axiomname, Seitenverweis. Jedes mit der Stdlib ausgelieferte Axiom
   folgt dem Muster `"<short-ref> (<short-description>)"`, z. B.
   `"HTT 6.2.2.7"`, `"DCCT §3.9 (cohesive hexagon)"`, `"Connes 2008
   axiom (vii) — Poincaré duality"`.

Das Attribut ist grammatikkonform über die generische Attributproduktion
`identifier , [ '(' , attribute_args , ')' ]` (siehe die
[Grammatikreferenz – Sichtbarkeit und Attribute](../reference/grammar-ebnf.md#2-2-visibility-and-attributes))
und wird durch `verum_ast::attr::FrameworkAttr` typisiert. Ein fehlerhaftes
`@framework(...)` (falsche Argumentanzahl, Nicht-Zeichenketten-Quellenangabe) ist ein
meldepflichtiger Benutzerfehler, keine stillschweigende Akzeptanz.

## Die Vertrauensgrenze auflisten {#enumerating-the-trusted-boundary}

Vor der Annahme eines Beweiskorpus zur Veröffentlichung, Prüfung oder
Weiterverwendung möchte jeder Gutachter die genaue Menge der externen Resultate sehen,
von denen der Korpus abhängt. Verum gibt diese Menge auf Abruf aus:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- Das Werkzeug durchläuft jede `.vr`-Datei unterhalb des Projektwurzelverzeichnisses
  und überspringt dabei `target/`, versteckte Verzeichnisse und `node_modules/`.
- Markierungen an `axiom`-, `theorem`-, `lemma`- und `corollary`-Deklarationen
  werden alle eingesammelt.
- Sowohl `Item.attributes` als auch `{Theorem,Axiom}Decl.attributes` werden
  durchlaufen, sodass die Platzierung des Attributs (außerhalb des Schlüsselworts
  oder innerhalb der Deklaration) die Sichtbarkeit nicht beeinflusst.
- Fehlerhafte `@framework(...)`-Attribute führen zu einem Exit-Code ungleich null,
  sodass die CI auf „keine versteckten Axiome“ prüfen kann:

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## Export- und Zertifikatsgrenzen {#export-and-certificate-boundaries}

`verum export` schaltet derzeit nur zwei Ziele frei: `--to typed-ir`
(versionierter typisierter AST) und `--to owl2-fs` (OWL 2 Functional-Style
Syntax). Fremde Beweisziele (`coq`, `lean`, `dedukti`, `agda` und `metamath`)
werden fail-closed mit Exit-Code `106` abgelehnt, bevor Ausgaben geschrieben
werden, und `isabelle` ist kein erkanntes CLI-Ziel. Siehe
[Beweisexport](./proof-export.md) für die genaue Ablehnungsrichtlinie und die
Zulassungskriterien.

Beim Export einer OWL-2-Ontologie mit
`verum export --to owl2-fs --with-provenance` zeichnet die begleitende
Sidecar-Datei `<output>.provenance.json` für jede Deklaration
`framework_name` und `framework_citation` als Zurechnungsmetadaten auf (nicht
als erneut geprüfte Beweiszertifikate). Im minimalen nativen
Zertifikatskalkül (`.vproof` / `verum-native/1`) gibt es keinen
Framework-Axiom-Konstruktor — jede angenommene Prämisse muss explizit im
geschlossenen Urteil angegeben oder unter einem separaten Profil geprüft
werden.

## Stratifizierte Theorem-Markierungen {#stratified-theorem-tags}

Für Korpora, die zwischen *strengen* (*rigorous*),
*framework-bedingten* (*framework-conditional*) und *stratifizierten* (*stratified*)
Theoremen unterscheiden, gilt folgender Arbeitsablauf:

1. Ein strenger Kern-Satz (Rigorous-Core-Theorem) trägt selbst kein `@framework`
   und hängt ausschließlich von Axiomen ab, die mit `@framework` markiert sind.
   Der Beweis ist so stark wie die zitierten Resultate.
2. Ein framework-bedingtes Theorem trägt seine eigene `@framework`-Markierung,
   sodass Konsumenten sofort erkennen, dass es unter der Bedingung X gilt.
3. Ein stratifiziertes Theorem listet jede relevante Markierung auf, und die
   Audit-Ausgabe macht die Stratifizierung zu einem einfachen `grep`.

Die Konvention: Die Vertrauensbasis jedes Theorems ist für jeden Gutachter
innerhalb von Sekunden sichtbar, und die Herkunft geht niemals verloren.

## Zusammenspiel mit dem vertrauenswürdigen Kernel {#interaction-with-the-trusted-kernel}

Im nativen Named-Term-Checker löst `infer` ein `CoreTerm::Axiom` anhand
des Namens in der übergebenen `AxiomRegistry` auf. Eine erfolgreiche Suche
liefert den in der Registry gespeicherten Typ zurück. Ein unbekannter Name
schlägt fehl. Wenn sowohl das aktuelle Theorem als auch das registrierte Axiom
Koordinaten besitzen, wendet der Checker zusätzlich die Koordinaten-Richtlinie an.
Die Autorisierung für diese Verwendung stammt aus der registrierten Deklaration.
Eine Quellenangabe dokumentiert die Herkunft einer Annahme.
[Prüf-APIs](../architecture/verification-pipeline.md#checking-apis)

## Das IOU-Axiom-Register — Vertrauenserweiterung für Kernel-Regeln {#the-iou-axiom-registry-kernel-rule-trust-extension}

Mit `@framework` markierte Benutzerdeklarationen erfassen Annahmen, die ein
Beweis trifft. Das Kernel-Regel-Inventar beschreibt, welche Inferenzregeln über
ein abstraktes Schema verfügen und welche Verpflichtungen für diese Regeln
noch offen sind. Der Exporter liest `canonical_rules()` in `verum_kernel::soundness`.

| Status | Was das Inventar erfasst |
|---|---|
| `Proved` | Eine lokale Regelschema-Herleitung über der exportierten Typisierungsrelation. |
| `UnverifiedFrameworkReference` | Eine Upstream-Referenz mit `lemma_path`, `framework` und `citation`. Ihre Anwendbarkeit auf die Implementierung bleibt offen. |
| `Admitted` | Eine explizit ungelöste Regelverpflichtung samt Begründung. Der Exporter lässt das Theorem aus. Das benannte IOU-Inventar ist über `iou_axiom_specs()` abrufbar. |
| `Unsupported` | Eine ausführbare Ablehnung oder eine Inferenz ohne native Regel. |
| `ModelUnavailable` | Ein natives Urteil, dessen erforderlicher Nachweis im Export fehlt. |

Beispielsweise verfügen die sieben abhängigen Funktions- und Paar-Regeln mit
Referenzen über Konstruktorbeweise in den Lean- und Coq-Modellen. Die Anwendung
eines solchen Konstruktors beweist das deklarierte Schema. Das Importieren und
Instanziieren des zitierten Upstream-Resultats für den konkreten Checker wäre ein
separater Beweis. `K_FwAx` selbst hat den Status `ModelUnavailable`, da dem Export
die maßgebliche Registry-Suche und die Koordinaten-Richtlinie des nativen Checkers
fehlen.

### Das Audit `--trust-extension-report` {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json` listet die
Regelklassifikationen, Referenzen und Begründungen auf. Die 38 Einträge umfassen
21 als `Proved` klassifizierte Regeln, sieben unverifizierte Referenzen, fünf
nicht unterstützte Regeln und fünf native Urteile außerhalb des Modells. Sowohl
die explizite `Admitted`-Anzahl als auch die benannte IOU-Liste sind null. Diese
beiden Zähler decken nur die expliziten Annahmen ab, die über diesen Mechanismus
registriert wurden. Das externe Replay hat je nach Backend eine unterschiedliche
Abdeckung. [Verifikation durch externe Beweiser](../architecture/external-prover-verification.md)

## Ausgearbeitetes Beispiel — Brücke zwischen zwei Beweissystemen {#worked-example-bridging-two-proof-systems}

```verum
// Datei: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// Ein Grothendieck-Situs im Sinne von HTT.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// Das Axiom HTT 6.2.2.7 — das Hauptergebnis.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// Ein Theorem, das das Axiom verwendet. Es ist selbst nicht mit
/// @framework markiert — es ist in Verum streng *modulo* des registrierten
/// Axioms, und die transitive Abhängigkeit ist sichtbar für
/// `verum audit --framework-axioms`.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

`verum audit --framework-axioms` gibt für diese Datei aus:

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— genau die Information über die Vertrauensgrenze, die ein externer Gutachter
benötigt, bevor er `bures_topology_is_topos` als gültiges Resultat akzeptiert.

## Siehe auch {#see-also}

- **[Graduelle Verifikation](/de/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — der Abschnitt, der das Attribut im Kontext des
  13-Strategien-Spektrums einführt.
- **[Architektur → Vertrauenswürdiger Kernel](/de/docs/architecture/verification-pipeline#trusted-kernel)**
  — wie `AxiomRegistry::register` in die LCF-Prüfschleife eingreift.
- **[Verträge](/de/docs/verification/contracts)** — `requires`- /
  `ensures`-Syntax, die von Axiom-Deklarationen verwendet wird.
- **[Beweise](/de/docs/verification/proofs)** — Anwendung von Axiomen in
  Taktikskripten über `apply`.
