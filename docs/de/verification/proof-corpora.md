---
sidebar_position: 8
title: Beweiskorpora
description: Wie großskalige Beweiskorpora in Verum strukturiert sind — Aufbau, Stratifizierung, Statusverfolgung und Release-Gate-CI.
locale: "de"
canonicalId: "verification/proof-corpora"
canonicalSha256: "3fa32dfc968163ba"
slug: "/de/docs/verification/proof-corpora"
---

# Beweiskorpora {#proof-corpora}

Verums Verifikationsinfrastruktur — der geschichtete
`@verify(...)`-Dispatch, die `@framework(name, "citation")`-Axiomzuordnung,
der `verum_kernel` im LCF-Stil, `verum audit --framework-axioms`,
`verum audit --proof-honesty` und `verum check-proof` — ist darauf ausgelegt,
**jedes** großskalige Beweiskorpus zu unterstützen.

Diese Seite beschreibt, wie ein Beweiskorpus in Verum aussieht:
sein Cog-Layout, die Art, wie Theoreme nach Vertrauen stratifiziert
werden, die in der CI durchgesetzten Audit-Inventare sowie der
Veröffentlichungsworkflow, der jede vertrauenswürdige Annahme und jedes
Zertifikat wiederabspielbar hält.

## Schnellstart {#quick-start}

Führen Sie eine minimale stratifizierte Korpusdatei aus, die ein Basis-Lemma und ein abgeleitetes Theorem enthält, die gemeinsam verifiziert werden:

```verum
/// Stratified corpus building block: a base lemma reused by a higher-layer corollary.
lemma nonneg_add_one(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 1 >= 1
{
    proof by auto
}

theorem nonneg_add_two(n: Int)
    requires n >= 0 && n < 1_000_000
    ensures n + 2 >= 2
{
    proof by auto
}

fn main() {
    let v = 10;
    assert(v + 2 >= 2);
    print(f"proof-corpora layered lemma ok: {v} + 2 = {v + 2}");
}
```

## Was ein Beweiskorpus ist {#what-a-proof-corpus-is}

Ein Beweiskorpus ist ein externes Projekt — ein Cog in Verums
Paket-Registry —, das:

1. Eine Sammlung von `theorem`-, `lemma`-, `corollary`- und
   `axiom`-Einträgen deklariert, die ein definiertes mathematisches oder
   wissenschaftliches Fachgebiet abdecken.
2. Seine Deklarationen mit `@framework(name, …)`-Tags stratifiziert,
   sodass die vertrauenswürdige Grenze über
   `verum audit --framework-axioms` aufzählbar ist und über
   `verum audit --framework-conflicts` auf gegenseitige Konsistenz geprüft
   wird.
3. Für Release-Gate-Theoreme die Strategie `@verify(certified)` und für
   interne Lemmata niedrigere Strategien (`fast` / `static` / `formal` /
   `proof` / `thorough`) wählt.
4. Native Beweiszertifikate (`verum-native/1`, `.vproof`) über den
   vertrauenswürdigen Kernel (`verum check-proof`) erneut abspielt und
   dabei jede zugelassene Annahme und Quellzuordnung explizit hält.

Ein Korpus ist keine Stdlib-Erweiterung — es ist ein *Konsument*
von Verum. Verums Stdlib stellt die Primitive bereit
(`core.math`, `core.theory_interop`, `core.proof.tactics`,
`core.verify`); Korpora fügen sie zu disziplinspezifischen
Theorembibliotheken zusammen.

## Typischer Aufbau {#typical-layout}

Ein Verum-Beweiskorpus ist ein gewöhnliches Cog mit zusätzlichen
organisatorischen Konventionen:

- eine `Verum.toml` mit einem Forschungsprofil-Manifest
  (Timeouts, `[verify]`-Standardwerte und benannte Profile, zulässiger Satz
  an Framework-Axiomen);
- `src/` aufgeteilt in geschichtete Unterverzeichnisse, von den
  Grundlagen hin zu zunehmend stratifiziertem Inhalt.
  Typische Schichtnamen physikalischer / kategorialer Korpora:
    - **foundations** — die atomaren Typen, Invarianten und
      Bilanzgleichungen des Korpus;
    - **combinatorial** — enumerative oder endliche Strukturen,
      die die analytische Schicht untermauern;
    - **analytical** — Exponenten, Asymptotik, Konvergenz
      (Banach oder stärker);
    - **statistical** — Entropie, Metrik, informationstheoretische
      Inhalte;
    - **categorical** — Grothendieck-Situs, kohäsive Modalitäten,
      ∞-Topos-Abschluss (framework-abhängig);
    - **hott** — Selbstreferenz im Stil des Lawvere-Fixpunkts,
      pfadwertige Theoreme, HoTT-spezifisches Identitätsschließen;
    - **core_theorems** — zentrale Ergebnisse, um die herum das
      Korpus organisiert ist;
    - **fundamental_closures** — die durch das Release-Gate
      abgesicherten Haupttheoreme, die Konsumenten nachgelagert
      zitieren;
- ein `tests/`-Baum mit Regressionstests, numerischen
  Referenz-Gegenprüfungen und Negativkontrollen, die verifizieren, dass
  veränderte Schlussfolgerungen abgelehnt werden;
- ein `certificates/`-Baum mit nativen `.vproof`-Zertifikaten, die durch
  `verum check-proof` geprüft werden (plus etwaige Exporte als typisierte
  IR oder OWL-2-Ontologie aus `verum export --to typed-ir` bzw.
  `verum export --to owl2-fs`);
- maschinell erzeugte Audit-Berichte aus `verum audit` und
  `verum verify --ladder --ladder-format json`.

Jedes Korpus, das diesem Aufbau folgt, qualifiziert sich für die
unten beschriebene Release-Gate-CI-Behandlung.

## Stratifizierung {#stratification}

Korpora, die strengen Kern und framework-abhängige Inhalte mischen,
stratifizieren Theoreme in vier Stufen:

| Stratum | Beschreibung |
|---|---|
| **Strenger Kern** | Aus ersten Prinzipien innerhalb von Verums abhängiger / Verfeinerungs- / kubischer Typentheorie beweisbar. Die höchste Strenge-Stufe; keine `@framework`-Tags am Theorem selbst. |
| **Framework-abhängig** | Stützt sich auf postulierte Ergebnisse aus externen mathematischen Frameworks (z. B. Lurie HTT, Schreiber DCCT, Connes-Rekonstruktion, Petz-Klassifikation, Arnold–Mather-Katastrophe, Baez–Dolan-Kohärenz). Jede solche Abhängigkeit wird über `@framework(name, "citation")` deklariert. |
| **Stratifiziert / interpretativ** | Inhalte gemischter Strenge — teils streng, teils interpretativ; klar vom zertifizierten Kern getrennt. |
| **Sonstiges** | Historische Hinweise, Korollare, definitorische Entfaltungen. |

Die `@framework`-Marker machen die Schichten maschinenprüfbar:
`verum audit --framework-axioms` zählt jede framework-abhängige
Deklaration im Korpus mitsamt ihren Zitaten auf, und
`verum audit --framework-conflicts` lehnt inkompatible
Grundlagenkombinationen ab (etwa UIP gepaart mit Univalenz).

## Warum jedes Verum-Feature für ein Korpus zählt {#why-every-verum-feature-matters-for-a-corpus}

| Verum-Feature | Einsatzort im Korpus |
|---|---|
| **Verfeinerungstypen** | `type FiniteDim is Dimension { self == 7 };` fixiert eine Domänenbedingung auf Typebene — die Verifikations-Engine entlädt die Kompatibilität an jeder Aufrufstelle ohne Laufzeitprüfungen. |
| **Abhängige Σ / Π** | Längengebundene Arrays (z. B. von Kraus-Operatoren); Π-Typen für Turmkonstruktionen; Σ-Typen für Spektraltripel-Daten. |
| **Kubische HoTT** | Pfadwertige Theoreme (`Path<A>(ρ*, φ(ρ*))` ist berechenbar, nicht axiomatisch). Meta-Argumente zu harten Problemen (Gödel-Lawvere-Positivität) erfordern Pfadtypen. |
| **`@framework(...)`** | Jedes Zitat aus Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan ist ein typisiertes Attribut. `verum audit --framework-axioms` zählt die exakte Menge auf. |
| **`verum verify`** | Entlädt Verfeinerungs- und `ensures`-Verpflichtungen über den Verifikations-Fähigkeitsrouter und wertet `@verify(...)`-Annotationen über die 13-Strategien-Leiter (`--ladder`) aus. Gegenbeispiele erscheinen automatisch in der Diagnose, wenn ein Schritt fehlschlägt. |
| **`verum check-proof`** | Spielt abgeschlossene `.vproof`-Zertifikate über `verum_kernel` erneut ab, einschließlich Universe-Lift-Metaprüfungen (`--meta-mode`). |
| **`verum export`** | Gibt versionierte typisierte IR (`--to typed-ir`) und Ontologien in OWL-2-Functional-Syntax (`--to owl2-fs`) aus. Fremde Beweisziele (`coq`, `lean`, `dedukti`, `agda`, `metamath`) werden abgelehnt, bis eine exakte aussagenerhaltende Beweisübersetzung freigeschaltet ist; siehe **[Beweisexport](./proof-export.md)**. |
| **`verum audit`** | Der Release-Gate-Auditor. Zählt Framework-Axiome auf (`--framework-axioms`), erkennt Grundlagenkonflikte (`--framework-conflicts`), prüft syntaktische Beweiskörperformen (`--proof-honesty`) und prüft die Monotonie der `@verify(...)`-Leiter (`--verify-ladder`). |

## Statusverfolgung {#status-tracking}

Korpora verfolgen den Theoremstatus direkt anhand maschinenlesbarer
CLI-Ausgaben statt über handgepflegte Tabellen:

- `verum audit --framework-axioms --format json` — jede
  `@framework`-Abhängigkeit samt Zitat;
- `verum audit --proof-honesty --format json` — syntaktische
  Klassifikation jedes Top-Level-`axiom`, `theorem`, `lemma` und
  `corollary` (einschließlich Parse- und Quelldiagnosen);
- `verum verify --ladder --ladder-format json` — Dispatch-Urteile pro
  Deklaration für `@verify(strategy)` über die Verifikationsleiter.

Ein CI-Skript des Korpus vergleicht diese JSON-Berichte mit eingecheckten
Baselines, sodass Regressionen — etwa wenn ein Theorem des strengen Kerns
auf eine gröbere `@verify(...)`-Strategie zurückfällt, eine stille neue
`@framework`-Abhängigkeit hinzukommt oder ein unerwartetes `axiom` bzw.
`admit` auftaucht — den Build explizit fehlschlagen lassen.

## Release-Gate-CI-Integration {#release-gate-ci-integration}

Eine typische CI-Pipeline für ein Beweiskorpus in Verum führt
vier Gates aus:

1. **Parsen + Typprüfung** — `verum check`. Schlägt bei jedem Parse- oder
   Typfehler fehl.
2. **Vollständige Verifikation** — `verum verify --mode proof` (und
   `verum verify --ladder --ladder-format json`, um die pro Deklaration
   deklarierte `@verify(...)`-Strategie durchzusetzen). Schlägt bei jeder
   unbewiesenen Verpflichtung oder jedem Verifikationsfehler fehl.
3. **Framework-Axiom- und Konflikt-Audit** —
   `verum audit --framework-axioms --format json` und
   `verum audit --framework-conflicts`. Die Ausgabe wird mit einer
   eingecheckten Baseline verglichen; die CI schlägt fehl, wenn die
   vertrauenswürdige Axiommenge driftet oder ein inkompatibles
   Grundlagenpaar einführt.
4. **Beweisaufrichtigkeits-Inventar + Zertifikats-Replay** —
   `verum audit --proof-honesty --format json` zum Markieren fehlender
   Beweiskörper, Zulassungen (`admit`) oder gehaltloser Verträge, gepaart
   mit `verum check-proof` auf den eingecheckten `.vproof`-Zertifikaten
   des Korpus sowie Negativkontroll-Tests, die bestätigen, dass veränderte
   Schlussfolgerungen abgelehnt werden.

Große Korpora können den Closure-Hash-Cache pro Theorem
(`verum verify --closure-cache`) oder einen gemeinsamen verteilten
Verifikations-Cache (`verum verify --distributed-cache <URL>`) aktivieren,
um verifizierte Ergebnisse über CI-Läufe hinweg wiederzuverwenden.

## Veröffentlichung und erneute Prüfung {#publication-and-re-check}

Ein Korpus wird in drei Artefakten ausgeliefert:

1. **Der Verum-Quelltext** (das Cog selbst). Jeder mit einer
   Verum-Toolchain kann `verum check` und `verum verify` erneut ausführen
   und die exakten Verifikationsurteile reproduzieren.
2. **Die nativen Beweiszertifikate** (der `certificates/`-Baum aus
   `.vproof`- / `verum-native/1`-Artefakten). Gutachter können sie über
   `verum check-proof` (einschließlich `--meta-mode`) erneut abspielen und
   etwaige begleitende `typed-ir`- oder `owl2-fs`-Exporte gegenprüfen.
3. **Die Audit-Berichte** (aus `verum audit --framework-axioms
   --format json` und `verum audit --proof-honesty --format json`).
   Jeder Leser sieht die vollständige vertrauenswürdige Grenze und das
   Deklarationsinventar auf einen Blick.

Diese Kombination hält jede Aussage über die Verum-Verifikationspipeline,
den vertrauenswürdigen Kernel-Prüfer und das von Menschen prüfbare
Axiominventar hinweg nachprüfbar.

## Beförderungsfortschritt: `axiom` → `theorem` {#promotion-progress-axiom-theorem}

`verum audit --proof-honesty` liefert ein **rein syntaktisches** Inventar
(`schema_version: 3`, `evidence: "syntax-only"`, `kernel_replayed: false`),
das jedes Top-Level-`axiom`, `theorem`, `lemma` und `corollary` in neun
Arten klassifiziert (`axiom-placeholder`, `theorem-admitted`,
`theorem-vacuous`, `theorem-no-proof-body`, `theorem-trivial-true`,
`theorem-axiom-only`, `theorem-single-application`, `theorem-single-step`,
`theorem-multi-step`) und Klartext oder JSON (`--format json`) auf stdout
ausgibt. Da es Syntax untersucht statt Zertifikate erneut abzuspielen,
nutzen Sie es zur Organisation von Reviews und nicht als Beweisautorität.

Die Beförderung eines postulierten `axiom` zu einem echten `theorem`
erfordert:

1. **Die mathematische Aussage vollständig formulieren** — Quantoren,
   Geltungsbereich und explizite Annahmen bewahren, statt sie auf ein
   gehaltloses `ensures true` oder eine boolesche Accessor-Prüfung zu
   reduzieren.
2. **Die formalen Träger und Relationen definieren** — die Terme des
   Theorems mit echten Invarianten an die unter `core.math.*`
   ausgelieferten Schnittstellen (oder an die eigenen Grundlagenmodule des
   Korpus) anbinden.
3. **Einen geprüften Beweisterm genau dieser Aussage konstruieren** — jede
   verbleibende Prämisse in der Signatur des Theorems sichtbar halten und
   den Beweis ohne stille Zulassungen entladen.
4. **Mit Zertifikats-Replay und Negativkontrollen verifizieren** — das
   Zertifikat über den Kernel erneut abspielen und bestätigen, dass
   wesentlich veränderte Schlussfolgerungen oder abgeschwächte Prämissen
   abgelehnt werden.

Siehe **[Beweisaufrichtigkeits-Audit](./proof-honesty.md)** für den
Audit-Walker, alle neun Klassifikationsarten, das v3-JSON-Schema und die
Grenze zwischen syntaktischen Inventaren und Zertifikats-Replay.

## Siehe auch {#see-also}

- **[Vertrauenswürdiger Kernel](./trusted-kernel.md)** — der LCF-Kern,
  den die Zertifikate jedes Korpus durchlaufen.
- **[Framework-Axiome](./framework-axioms.md)** — wie
  `@framework(name, "citation")` die Stratifizierung sichtbar macht.
- **[Beweisexport](./proof-export.md)** — zugelassene Exportziele, native
  Zertifikatsformate und Bedingungen für den Export in fremde Beweiser.
- **[Beweisaufrichtigkeits-Audit](./proof-honesty.md)** —
  `verum audit --proof-honesty`-Walker, Neun-Arten-Klassifikation und
  Disziplin für `axiom` → `theorem`-Beförderungen.
- **[CLI-Workflow](./cli-workflow.md)** — Befehlsreferenz für
  `verum audit`, `verum verify`, `verum check-proof` und `verum export`.
