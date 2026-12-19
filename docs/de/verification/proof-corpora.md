---
sidebar_position: 8
title: Beweiskorpora
description: Wie großskalige Beweiskorpora in Verum strukturiert sind — Aufbau, Stratifizierung, Statusverfolgung und Release-Gate-CI.
locale: "de"
canonicalId: "verification/proof-corpora"
canonicalSha256: "a11516a24f50859d"
slug: "/de/docs/verification/proof-corpora"
---

# Beweiskorpora {#proof-corpora}

Verums Verifikationsinfrastruktur — der geschichtete
`@verify(...)`-Dispatch, die `@framework(name, "citation")`-Axiomzuordnung,
der `verum_kernel` im LCF-Stil,
`verum audit --framework-axioms` und `verum export
--to {dedukti, coq, lean, metamath}` — ist darauf ausgelegt,
**jedes** großskalige Beweiskorpus zu unterstützen.

Diese Seite beschreibt, wie ein Beweiskorpus in Verum aussieht:
sein Cog-Layout, die Art, wie Theoreme nach Vertrauen stratifiziert
werden, die von der CI-Gate erzwungene Statusverfolgungskarte sowie
der Veröffentlichungsworkflow, der ein Korpus in ein
werkzeugübergreifend verifizierbares Artefakt verwandelt.

## Was ein Beweiskorpus ist {#what-a-proof-corpus-is}

Ein Beweiskorpus ist ein externes Projekt — ein Cog in Verums
Paket-Registry —, das:

1. Eine Sammlung von Theoremen, Lemmata und Korollaren
   deklariert, die ein definiertes mathematisches oder
   wissenschaftliches Fachgebiet abdecken.
2. Seine Theoreme mit `@framework(name, …)`-Tags stratifiziert,
   sodass die vertrauenswürdige Grenze über
   `verum audit --framework-axioms` aufzählbar ist.
3. Für Release-Gate-Theoreme die Strategie `@verify(certified)`
   und für interne Lemmata niedrigere Strategien (Fast /
   Static / Formal / Thorough) wählt.
4. Vom Kernel erneut abgespielte Zertifikate ausgibt, die sich
   gegen mindestens einen externen Beweisassistenten (Lean /
   Coq / Dedukti / Metamath) gegenprüfen lassen.

Ein Korpus ist keine Stdlib-Erweiterung — es ist ein *Konsument*
von Verum. Verums Stdlib stellt die Primitive bereit
(`core.math`, `core.theory_interop`, `core.proof.tactics`,
`core.verify`); Korpora fügen sie zu disziplinspezifischen
Theorembibliotheken zusammen.

## Typischer Aufbau {#typical-layout}

Ein Verum-Beweiskorpus ist ein gewöhnliches Cog mit zusätzlichen
organisatorischen Konventionen:

- eine `verum.toml` mit einem Forschungsprofil-Manifest
  (Timeouts, `@verify`-Standardwerte, zulässiger Satz an
  Framework-Axiomen);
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
- ein `tests/`-Baum mit Regressions- und numerischen
  Referenz-Gegenprüfungen;
- ein `certificates/`-Baum mit Unterverzeichnissen `coq/`,
  `lean/`, `dedukti/` und `metamath/`, befüllt durch
  `verum export --to {coq, lean, dedukti, metamath}`;
- eine automatisch neu generierte Statuskarte `theorem_index.md`
  — jedes Theorem mit seinem Rigor-Tag und seinen
  Framework-Axiom-Abhängigkeiten.

Jedes Korpus, das diesem Aufbau folgt, qualifiziert sich für die
unten beschriebene Release-Gate-CI-Behandlung.

## Stratifizierung {#stratification}

Korpora, die strengen Kern und framework-abhängige Inhalte mischen,
stratifizieren Theoreme in vier Stufen:

| Stratum                       | Beschreibung |
|-------------------------------|--------------|
| **Strenger Kern**             | Aus ersten Prinzipien innerhalb von Verums abhängiger / Verfeinerungs- / kubischer Typentheorie beweisbar. Die höchste Strenge-Stufe; keine `@framework`-Tags am Theorem selbst. |
| **Framework-abhängig**        | Stützt sich auf postulierte Ergebnisse aus externen mathematischen Frameworks (z. B. Lurie HTT, Schreiber DCCT, Connes-Rekonstruktion, Petz-Klassifikation, Arnold–Mather-Katastrophe, Baez–Dolan-Kohärenz). Jede solche Abhängigkeit wird über `@framework(name, "citation")` deklariert. |
| **Stratifiziert / interpretativ** | Inhalte gemischter Strenge — teils streng, teils interpretativ; für spätere Formalisierung vorgemerkt. |
| **Sonstiges**                 | Historische Hinweise, Korollare, definitorische Entfaltungen. |

Die `@framework`-Marker machen die Schichten maschinenprüfbar:
`verum audit --framework-axioms` zählt jedes framework-abhängige
Theorem im Korpus mitsamt seinen Zitaten auf.

## Warum jedes Verum-Feature für ein Korpus zählt {#why-every-verum-feature-matters-for-a-corpus}

| Verum-Feature           | Einsatzort im Korpus |
|-------------------------|----------------------|
| **Verfeinerungstypen**  | `type FiniteDim is Dimension { self == 7 };` fixiert eine Domänenbedingung auf Typebene — SMT entlädt die Kompatibilität an jeder Aufrufstelle ohne Laufzeitprüfungen. |
| **Abhängige Σ / Π**     | Längengebundene Arrays (z. B. von Kraus-Operatoren); Π-Typen für Turmkonstruktionen; Σ-Typen für Spektraltripel-Daten. |
| **Kubische HoTT**       | Pfadwertige Theoreme (`Path<A>(ρ*, φ(ρ*))` ist berechenbar, nicht axiomatisch). Meta-Argumente zu harten Problemen (Gödel-Lawvere-Positivität) erfordern Pfadtypen. |
| **`@framework(...)`**   | Jedes Zitat aus Lurie / Schreiber / Connes / Petz / Arnold–Mather / Baez–Dolan ist ein typisiertes Attribut. `verum audit --framework-axioms` zählt die exakte Menge auf. |
| **`verum verify`**      | Entlädt Verfeinerungs- und `ensures`-Verpflichtungen über den SMT-Fähigkeitsrouter. Gegenbeispiele erscheinen automatisch in der Diagnose, wenn ein Schritt fehlschlägt. |
| **`verum export`**      | Gibt Lean- / Coq- / Dedukti- / Metamath-Zertifikate aus, wobei jeder Framework-Axiom-Marker inline als Kommentar mitgeführt wird — externe Gutachter können den Beweis unter ihrer eigenen Axiomatisierung erneut abspielen. |
| **`verum audit`**       | Der Release-Gate-Auditor. Listet die vollständige Menge der Framework-Axiome auf, die von einem über die öffentliche API des Korpus erreichbaren Theorem verwendet werden. |

## Statusverfolgung {#status-tracking}

Eine Mechanisierungs-Statuskarte unter `docs/theorem_index.md`
(heute nicht generiert — die Datei existiert nicht) wird automatisch
von einem durch `verum audit` gestützten Skript neu erzeugt und
verfolgt pro Theorem:

- Strenge-Stufe (eines der vier obigen Strata);
- `@framework`-Abhängigkeiten (falls vorhanden);
- Verifikationsstrategie, unter der es schließt
  (`fast` / `static` / `formal` / `thorough` / `certified`);
- Exportstatus pro Zielbeweiser.

Die Release-Gate-CI bricht den Build ab, wenn ein
*Strenger-Kern*-Theorem auf `@verify(fast)` oder darunter
zurückfällt, und warnt, wenn ein *framework-abhängiges* Theorem ein
Framework-Tag verliert (was darauf hinweist, dass der Beweis
versehentlich von etwas außerhalb seines deklarierten Frameworks
abhängt).

## Release-Gate-CI-Integration {#release-gate-ci-integration}

Eine typische CI-Pipeline für ein Beweiskorpus in Verum führt
vier Gates aus:

1. **Parsen + Typprüfung** — `verum check --strict`. Schlägt bei
   jedem Typfehler fehl.
2. **Vollständige Verifikation** — `verum verify --mode proof
   --strategy certified`. Schlägt bei jeder unbewiesenen
   Verpflichtung oder Abweichung beim Beweis-Replay im Kernel fehl.
3. **Framework-Axiom-Audit** — `verum audit
   --framework-axioms --format json`. Die Ausgabe wird mit einer
   eingecheckten Baseline verglichen; die CI schlägt fehl, wenn die
   Axiommenge unbemerkt driftet.
4. **Werkzeugübergreifender Export-Roundtrip** — `verum export --to
   lean`, danach Aufruf von `lean` auf der exportierten Datei. Läuft
   wöchentlich auf einer dedizierten Matrix; Fehlschläge werden
   gemeldet, blockieren aber nicht.

Die gesamte Sequenz läuft auf einem Standard-GitHub-Actions-Runner
für Korpora mit bis zu ~300 Theoremen in unter 30 Minuten durch;
größere Korpora benötigen einen verteilten Verifikations-Cache
(`--distributed-cache`), um innerhalb eines einstündigen CI-Budgets
zu bleiben.

## Veröffentlichung und erneute Prüfung {#publication-and-re-check}

Ein Korpus wird in drei Artefakten ausgeliefert:

1. **Der Verum-Quelltext** (das Cog selbst). Jeder mit einer
   Verum-Toolchain kann die Verifikation erneut ausführen und
   dasselbe `sat/unsat/verified`-Urteil erwarten.
2. **Die exportierten Zertifikate** (der `certificates/`-Baum).
   Jeder mit dem Kernel des Zielbeweisers kann die Aussagenmenge
   erneut prüfen, ohne Verum auszuführen.
3. **Der Audit-Bericht** (aus `verum audit
   --framework-axioms --format json`). Jeder Leser sieht die
   vollständige vertrauenswürdige Grenze auf einen Blick.

Diese Kombination macht die Aussagen des Korpus auf drei
unabhängigen Ebenen prüfbar: Verums Kernel, dem Kernel jedes
Zielbeweisers und der von Menschen überprüfbaren Axiomaufzählung.

## Beförderungsfortschritt: `@axiom` → `@theorem` {#promotion-progress-axiom-theorem}

Die zentrale Kennzahl eines Korpus ist, wie viel davon aus
*ehrlichen `@theorem`*-Deklarationen mit vom Kernel erneut geprüften
strukturierten Beweiskörpern besteht gegenüber noch verbliebenen
`() -> Bool ensures true`-Platzhaltern. `verum audit --proof-honesty`
klassifiziert jedes öffentliche Theorem bzw. Axiom in eine von fünf
Arten und gibt Summen pro Zeile und nach Herkunftslinie in
`audit-reports/proof-honesty.json` aus.

Das Beförderungsmuster, das ein tautologisches `@axiom` in ein
zeugenparametrisiertes `@theorem` überführt, lautet:

1. **Das natürliche Trägerprotokoll finden**, *worüber* das Axiom
   spricht — das `verum-msfs-corpus` wendet dies auf
   `&LAbsCandidate`, `&DualLAbsCandidate`, `&DiakrisisPrimitive`,
   `&SSMembership`, `&StrictInclusionWitness` und `&OpenQuestion`
   an.
2. **Die Axiom-Signatur stärken**, sodass sie `(p: &Carrier) -> Bool
   [requires <prereq>] ensures p.<accessor>()` annimmt.
3. **Nachgelagerte Theoreme befördern** zu `@theorem` mit
   strukturierten Beweiskörpern: `proof { apply <ax_n>(p); apply <ax_m>(p); }`.
   Die Prüfspur des Kernel-Replays verfolgt jedes zitierte Axiom an
   jeder Aufrufstelle.

Siehe **[Proof-honesty-Audit](./proof-honesty.md)** für den
Audit-Walker, die Klassifikationssemantik, das JSON-Schema und das
vollständige Inventar an Trägerprotokollen unter `core.math.*`.

## Siehe auch {#see-also}

- **[Vertrauenswürdiger Kernel](./trusted-kernel.md)** — der LCF-Kern,
  den die Theoreme jedes Korpus durchlaufen.
- **[Framework-Axiome](./framework-axioms.md)** — wie
  `@framework(name, "citation")` die Stratifizierung sichtbar macht.
- **[Beweisexport](./proof-export.md)** — Zertifikatsformate je
  Zielsystem und Roundtrip-Verifikation.
- **[Proof-honesty-Audit](./proof-honesty.md)** — `verum
  audit --proof-honesty`-Walker sowie `core.math.*`-Trägerprotokolle
  für `@axiom` → `@theorem`-Beförderungen.
- **[CLI-Workflow](./cli-workflow.md)** — Befehlsreferenz für
  `verum audit`, `verum verify` und `verum export`.
