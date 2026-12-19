---
sidebar_position: 3
title: "CVE — Sieben Konfigurationen"
description: "Die Wahrheitstabelle über den C/V/E-Achsen, die genau die sieben kanonischen CVE-Symbole erzeugt. Warum keine anderen Zellen auf stabile Status abgebildet werden."
slug: "/de/docs/architecture-types/cve/seven-configurations"
locale: "de"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "37d0d75096a9c753"
---

# CVE — Sieben Konfigurationen {#cve-seven-configurations}

## Dokument-CVE-Selbstanwendung {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Some(ExecutabilitySense.StructuralReadiness),
    self_reference: None,
}
```

`Lifecycle`: `[T]` Theorem des Sieben-Zellen-Abschlusses — der
27-zellige Konfigurationsraum $\mathcal{M}^3$ mit
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ kollabiert
unter der Migrationsabbildung auf genau die sieben produktiven
Konfigurationen aus §1 sowie `[✗]` Zurückgezogen. Konstruktiver
Zeuge: §9 unten zählt alle 27 Zellen mit explizitem
Migrationsziel auf. Verifizierer: Der seitenübergreifende Pin
`pin_seven_configurations_closure_exhaustive` führt die Fallanalyse
zur Build-Zeit erneut aus. Ausführbar: Die Zeugenfunktion
`seven_configurations_closure_witness(c, v, e)` in
`core/architecture/types.vr` liefert die kanonische produktive
Glyphe für jede Eingabezelle.

Die drei Achsen C / V / E nehmen jeweils drei Werte an (vorhanden /
partiell-oder-bedingt / abwesend), was einen 27-zelligen Raum ergibt.
Von diesen 27 Zellen sind in der Praxis nur **sieben produktiv** —
die übrigen sind entweder inkohärent (eine verifizierbare Behauptung ohne
Konstruktor ist degeneriert) oder instabil (eine ausführbare Behauptung
ohne Konstruktor ist operational ein Stub).

Die sieben produktiven Zellen sind die sieben kanonischen
CVE-Konfigurationen. Diese Seite legt die Semantik der Wahrheitstabelle
dar, zeigt, warum die nicht-produktiven Zellen herausgefiltert werden,
und liefert für jede produktive Zelle ein ausgearbeitetes Beispiel.

## 1. Die sieben produktiven Konfigurationen {#1-the-seven-productive-configurations}

| # | C | V | E | Glyphe | Status |
|---|---|---|---|--------|--------|
| 1 | vorhanden | vorhanden | vorhanden | `[T]` | Theorem |
| 2 | vorhanden | trivial | vorhanden | `[D]` | Definition |
| 3 | bedingt | bedingt | bedingt | `[C]` | Bedingt |
| 4 | vorhanden | extern | vorhanden | `[P]` | Postulat |
| 5 | partiell | abwesend | abwesend | `[H]` | Hypothese |
| 6 | abwesend | abwesend | abwesend | `[I]` | Interpretation |
| 7 | n. z. | n. z. | n. z. | `[✗]` | Zurückgezogen |

Jede produktive Zelle beantwortet eine eigenständige *Engineering-Frage*.

## 2. Zelle 1 — C∧V∧E = `[T]` Theorem {#2-cell-1-c-v-e-t-theorem}

**Frage:** *Ist dieses Artefakt tragend?*

Ein `[T]`-Theorem ist der stärkstmögliche Status. Alle drei
Achsen sind positiv: Ein Konstruktor existiert, eine Prüfung existiert,
und das Artefakt reduziert sich auf ausführbaren Code. Artefakte der
Theorem-Klasse dürfen aus jedem Kontext zitiert und auf jedes Ziel
extrahiert werden.

**Ausgearbeitetes Beispiel:** `core.collections.list_reverse` beweist, dass
das Umkehren einer Liste die Länge erhält und die Reihenfolge invertiert,
und die Funktion kompiliert zu einem lauffähigen AOT-Binary, das beide
Eigenschaften erfüllt.

## 3. Zelle 2 — C∧trivial(V)∧E = `[D]` Definition {#3-cell-2-c-trivial-v-e-d-definition}

**Frage:** *Ist dies eine Grenze oder ein Theorem?*

Eine `[D]`-Definition zieht eine Grenze durch Festsetzung. Es gibt kein
Theorem zu beweisen (die V-Achse ist *trivial* — das Artefakt ist seine
eigene Prüfung). Der Konstruktor ist vorhanden (die Definition selbst).
Die E-Achse ist im trivialen Sinne vorhanden (Definitionen reduzieren
sich auf sich selbst).

**Ausgearbeitetes Beispiel:** `type Probability is Float { 0.0 <= self &&
self <= 1.0 };`. Der Verfeinerungstyp legt die Grenze fest; auf dieser
Schicht wird kein Theorem behauptet.

Die „triviale“ Zelle auf der V-Achse unterscheidet Definitionen von
Theoremen. Der Verifizierer einer Definition lautet „die Definition
entspricht ihrer deklarierten Form“ — eine Tautologie. Der Verifizierer
eines Theorems ist ein nicht-triviales Entscheidungsverfahren.

## 4. Zelle 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Bedingt {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**Frage:** *Unter welchen Annahmen gilt das Artefakt?*

Ein `[C]`-Bedingt-Artefakt gehört *relativ zu den aufgeführten Annahmen*
zur `[T]`-Klasse. Außerhalb der Annahmen ist das Artefakt undefiniert.
Innerhalb gilt es als `[T]`-Theorem.

**Ausgearbeitetes Beispiel:** `fn realpath(path: &Text) -> Result<Text,
Error>` ist ein Artefakt der Theorem-Klasse *unter der Bedingung*, dass
das Host-Betriebssystem die POSIX-Semantik von `realpath(3)` erfüllt.
Außerhalb von POSIX ist das Artefakt undefiniert.

Die Audit-Chronik zeichnet die Bedingungen wortwörtlich auf, sodass ein
Auditor, der die Bedingungen extern verifiziert, das Urteil des Cogs
für den spezifischen Geltungsbereich dieses Audits von `[C]` auf `[T]`
anheben kann.

## 5. Zelle 4 — C∧external(V)∧E = `[P]` Postulat {#5-cell-4-c-external-v-e-p-postulate}

**Frage:** *Ist dies intern bewiesen oder extern zitiert?*

Ein `[P]`-Postulat hat positive C- und E-Achsen (ein Konstruktor
existiert, das Artefakt läuft), aber die V-Achse ist *extern* — die
Verifikation wird durch Zitierung an eine vertrauenswürdige externe Basis
delegiert.

**Ausgearbeitetes Beispiel:** Die Kernel-Regel `K-Universe-Ascent` der
vertrauenswürdigen Basis ist ein `[P]`-Postulat, das unter
`@framework(verum_internal_meta, "K-Universe-Ascent")` zitiert wird. Die
Verifikation ist *extern* in dem Sinne, dass die Korrektheit der Regel
aus der Metatheorie übernommen und nicht intern neu hergeleitet wird.

Die Unterscheidung zwischen externem und internem V ist real. Eine
Behauptung, die *intern* durch ein SMT-Zertifikat-Replay verifiziert wird,
ist `[T]`; eine Behauptung, die *extern* durch Zitierung verifiziert
wird, ist `[P]`. Beide erfahren in der Audit-Chronik eine unterschiedliche
Behandlung.

## 6. Zelle 5 — partial(C)∧absent(V)∧absent(E) = `[H]` Hypothese {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**Frage:** *Ist dies Spekulation, Entwurf oder Produktion?*

Eine `[H]`-Hypothese hat nur *partielles* C — das Artefakt ist
*formuliert*, aber nicht realisiert. Die V- und E-Achse sind abwesend.
Eine Hypothese MUSS einen Reifungsplan tragen
([`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)),
oder der Cog löst
[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) aus.

**Ausgearbeitetes Beispiel:** Ein Forschungs-Cog `my_app.experimental.zk_proof`
formuliert ein künftiges Zero-Knowledge-Proof-Feature, hat aber keine
Implementierung, keine Tests und keinen Beweis. Der Cog ist `[H]
Hypothesis(High)` mit einem `@plan(target: "v0.5", ...)`.

## 7. Zelle 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Interpretation {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**Frage:** *Ist dies mehr als bloße Prosa?*

Bei einer `[I]`-Interpretation sind *alle drei Achsen abwesend*. Sie ist
rein deskriptive Prosa — niedergeschrieben, aber nicht realisiert oder
extrahiert.

`[I]`-Interpretationen sind **ausschließlich übergangsweise** zulässig.
Reife Korpora enthalten null `[I]`-Einträge; im Modus `strict: true`
löst die Deklaration eines Cogs als `[I]`
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) aus.

**Warum der Status überhaupt existiert:** Während der Exploration werden
einige Artefakte niedergeschrieben, bevor eines von C/V/E realisiert ist.
Die Benennung des Status als `[I]` statt „todo“ oder „draft“ erzwingt
einen expliziten Übergang statt stillen Verfalls.

## 8. Zelle 7 — n. z. = `[✗]` Zurückgezogen {#8-cell-7-n-a-retracted}

**Frage:** *Was wurde versucht und verworfen?*

Ein `[✗]` Zurückgezogen ist keine CVE-Konfiguration; es ist die
*Negation* des Konfigurationsraums. Das Artefakt wurde bewusst
zurückgezogen — widerlegt, als veraltet markiert oder aus dem
Geltungsbereich entfernt. Der Datensatz bleibt als *Negativbeispiel* in
der Audit-Chronik erhalten.

Das Zitieren eines `[✗]`-Cogs ist
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033).

**Ausgearbeitetes Beispiel:** Ein Cog, der veraltete DES-Verschlüsselung
implementiert, wird mit der Begründung „schwaches Primitiv — durch NIST SP
800-131A abgekündigt“ und dem Ersatz `my_app.crypto.aes256_gcm`
zurückgezogen.

## 9. Abschlusstheorem — erschöpfende Fallanalyse {#closure-theorem}

> **Theorem (CVE-Sieben-Zellen-Abschluss).** Es bezeichne
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ die Modi je Achse
> (positiv, partiell, abwesend). Der Konfigurationsraum $\mathcal{M}^3$
> besitzt 27 Zellen. Jede Zelle migriert eindeutig auf eine der sieben
> produktiven Konfigurationen aus §1 sowie auf eine achte Sonder-Glyphe
> `[✗]` Zurückgezogen, die außerhalb von $\mathcal{M}^3$ liegt, da sie ein
> Meta-Zustand ist (bewusste Rücknahme).

Der Beweis erfolgt durch erschöpfende Fallanalyse auf $\mathcal{M}^3$.
Fallmodi:
- $\checkmark$ — Achse positiv (Konstruktor vorhanden, Verifizierer
  vorhanden, ausführbar);
- $\blacklozenge$ — Achse partiell (formulierter Zeuge, bedingte
  Verifikation, externe Delegation oder trivial-per-Definition);
- $\times$ — Achse abwesend.

Die Migrationsabbildung ist operational: Jede Zelle *fällt* entweder mit
einer produktiven Zelle *zusammen* oder *migriert* dorthin, wenn das
Artefakt gereift wird (gemäß der
[Entscheidungsregel §10](#deciding-rule)).

| # | C | V | E | Migriert nach | Begründung |
|---|---|---|---|---------------|------------|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Theorem | vollständiger Abschluss — fällt mit Zelle 1 aus §1 zusammen |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Bedingt | partielles E hebt unter genannter Umgebung auf E-bedingt an, das Trio liest sich als $\blacklozenge \blacklozenge \blacklozenge$ |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` Bedingt mit E="not extractable" | Papier-und-Bleistift-Beweis; Bedingung vermerkt den fehlenden Extraktor |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[D]` Definition (V trivial) oder `[P]` Postulat (V extern) oder `[C]` Bedingt (V bedingt) | partielles V wird nach der Art der Partialität sortiert — siehe V-partiell-Unterklassifizierung unten |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Bedingt | sowohl V als auch E partiell; die Konjunktion liest sich als bedingter Abschluss |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` Bedingt mit E-Bedingung | auf bedingt herabgestuft; die Bedingungen vermerken den Zustand V-partiell und E-abwesend |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[C]` mit V="TODO: prove" *(nur übergangsweise)* oder Herabstufung zu `[H]` Hypothese mit `@plan(...)` | Code, der läuft, aber keine Spezifikation hat; Übergangszelle, muss zu `[T]` reifen oder herabgestuft werden |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Hypothese | Konstruktor vorhanden, kein V, partielles E — spekulative Implementierung ohne Spezifikation |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Hypothese | Konstruktor ohne V oder E — bloße Formulierung, die kompiliert |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Bedingt | partielles C liest sich als bedingte Konstruktion (typisiertes Schema oder beschränkte Referenzimplementierung) |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Bedingt | alle drei Achsen partiell — kanonisches Bedingt |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Bedingt | partielles C, vorhandenes V, abwesendes E — Beweis ohne Ausführung |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Bedingt | partielles C und V, vorhandenes E — laufender Prototyp |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Bedingt | alle partiell = kanonischer Bedingt-Zustand |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Hypothese | partielles C+V, kein E — das Artefakt ist eine *Wette* mit Reifungsplan |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Hypothese | partielles C, kein V, vorhandenes E — laufender Prototyp ohne Spezifikation, Wette mit Plan |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Hypothese | partielles C, kein V, partielles E — kanonischer Hypothesen-Zustand |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Hypothese | nur partielles C — kanonischer Hypothesen-Zustand, fällt mit Zelle 5 aus §1 zusammen |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Interpretation *(nur übergangsweise)* — muss reifen: C-Zeugen ergänzen oder herabstufen | V und E ohne C ist operational eine Laufzeit-Assertion (`@verify(runtime)`), die keinen Zeugen erzeugt; die Assertion ist eine degenerierte Zelle auf dem Weg zu `[T]` oder zur Entfernung |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *(nur übergangsweise)* | wie Zelle 19, mit schwächerem E — muss reifen oder entfernt werden |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *(nur übergangsweise)* | V allein ist operational leer; übergangsweise |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *(nur übergangsweise)* | E ohne C ist ein Black-Box-Artefakt; muss zu `[H]` (mit C-Plan) reifen oder entfernt werden |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *(nur übergangsweise)* | partielles V und E ohne C — rein deskriptiv |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *(nur übergangsweise)* | partielles V allein — deskriptiv |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *(nur übergangsweise)* | laufender Code ohne Spezifikation oder Zeugen — muss mit `@plan(...)` zu `[H]` reifen |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *(nur übergangsweise)* | partielles E allein — deskriptiv |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Interpretation | leere Zelle — fällt mit Zelle 6 aus §1 zusammen |
| ⊥ | n. z. | n. z. | n. z. | `[✗]` Zurückgezogen | Meta-Zustand außerhalb von $\mathcal{M}^3$: bewusste Rücknahme; Datensatz als Negativbeispiel erhalten |

**V-partiell-Unterklassifizierung (verwendet in Zelle 4):**

| V-partiell-Modus | Migriert nach |
|------------------|---------------|
| `trivial` (Definition durch Festsetzung) | `[D]` Definition (Zelle 2 aus §1) |
| `external` (an eine vertrauenswürdige Zitierung delegiert) | `[P]` Postulat (Zelle 4 aus §1) |
| `conditional` (unter genannten Annahmen) | `[C]` Bedingt (Zelle 3 aus §1) |

**Abschluss (Beweisende).** Jeder Zelle von $\mathcal{M}^3$ wurde ein
eindeutiges produktives Migrationsziel zugewiesen (Spalte „Migriert
nach“). Zellen, die mit produktiven zusammenfallen, sind stabile
Attraktoren (Zellen 1, 3, 5, 9, 14, 17, 18, 27 der Fallanalyse); die
übrigen 19 Zellen sind *übergangsweise*, und die Entscheidungsregel
(§10) treibt sie entweder in eine produktive Zelle (über Aktion A —
Ergänzung) oder in den zurückgezogenen Zustand (über Aktion C —
Löschung). Die sieben Konfigurationen aus §1 sowie `[✗]` sind die
**stabilen Attraktoren** des gesamten Konfigurationsraums. ∎

Der Verum-seitige Abschlusszeuge ist die Funktion
`seven_configurations_closure_witness(c, v, e)`, deklariert in
`core/architecture/types.vr` (liefert die kanonische `Lifecycle`-Glyphe
für jede Eingabezelle), seitenübergreifend gespiegelt in
`crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness`,
pin-getestet durch `pin_seven_configurations_closure_exhaustive` in.

## 10. Die Entscheidungsregel — drei Aktionen {#deciding-rule}

Wenn der CVE-Abschluss **relativ zum deklarierten Zweck des Artefakts
verletzt** ist (siehe
[Audit-Terminierung](./overview.md#purpose-disclosure)), wendet das Audit
eine von drei Entscheidungsaktionen an. Ist der deklarierte Zweck
erfüllt und liegt relativ dazu kein Defekt vor, wird keine Aktion
angewandt — das Artefakt bleibt unverändert erhalten und das Audit
schließt ab (die [vierte Auflösung](./overview.md#purpose-disclosure):
Erhaltung ohne Änderung).

### Aktion A — Ergänzung der fehlenden Komponente {#action-a-replenishment-of-the-missing-component}

Lässt sich die fehlende Komponente in angemessener Zeit erstellen, wird
sie erstellt.

- **Mathematik-Beispiel.** *„Es existiert ein Fixpunkt des Operators
  $\mathcal{T}$“* mit kontrahierendem $\mathcal{T}$ erfüllt Achse V
  (Banachscher Fixpunktsatz), aber nicht Achse C (kein expliziter
  Zeuge). Ergänzen: Das Iterationsverfahren $x_{n+1} = \mathcal{T}(x_n)$
  angeben und Konvergenz beweisen; der Grenzwert ist der konstruktive
  Zeuge, und Achse E folgt automatisch. Konfiguration V → CVE⁺.
- **Software-Engineering-Beispiel.** Eine Spezifikation behauptet eine
  API ohne Referenzimplementierung: Achse C ist verletzt. Ergänzen:
  Eine Referenzimplementierung schreiben und über die Testbatterie
  validieren. Konfiguration V → CVE⁺.
- **Rechtssystem-Beispiel.** Ein Gesetz erklärt ein Recht ohne
  Umsetzungsverfahren: Achse E ist verletzt. Ergänzen: Ein
  Anwendungsverfahren entwickeln und über untergeordnete Rechtsvorschriften
  ratifizieren. Konfiguration CV → CVE⁺.

### Aktion B — Status-Herabstufung {#action-b-status-downgrade}

Ist eine Ergänzung in angemessener Zeit nicht möglich, wird der Status
des Artefakts auf einen Status herabgestuft, der die tatsächliche
Konfiguration widerspiegelt. Eine Hypothese ohne Beweis oder
Gegenbeispiel geht in den Status [H] (oder ihr Domänen-Analogon: ein
Backlog-Eintrag, eine offene wissenschaftliche Frage, ein anhängiger
Gesetzentwurf).

### Aktion C — Löschung {#action-c-deletion}

Führt weder Ergänzung noch Herabstufung zu einem sinnvollen Ergebnis,
wird das Artefakt gelöscht. Der kanonische Fall: Eine metaphysische
Behauptung *„X ist Y“*, ohne die Kategorie anzugeben, in der die
Identifikation stattfindet, und ohne einen formalen Funktor zwischen den
Konzepten, besitzt keine CVE-Konfiguration. Löschen.

### Universelle Entfernung von Aussagen mit unklarem Status {#universal-removal-of-unclear-status-assertions}

Jeder CVE-L5-Korpus, der einen `[T]`-reifen Gesamtstatus beansprucht,
eliminiert Aussagen **ohne definierte CVE-L0-Konfiguration**. Der
Mechanismus spezialisiert sich je nach Domäne: In der mathematischen
Theorie werden CVE-L0-Aussagen mit Status `[I]` vor der kanonischen
Ausgabe entfernt; im Software-Engineering werden *„TODO: figure out“*-Kommentare
vor dem Release bereinigt; in Rechtssystemen werden Normen ohne
definiertes Anwendungsverfahren bei der Kodifizierung entfernt; in
Standards werden vage Formulierungen bei der Finalisierung entfernt. Das
CVE-L5-Reifeprädikat lautet: **Jedes CVE-L0-Artefakt im Korpus besitzt
eine präzise bestimmte CVE-Konfiguration, festgelegt durch einen
expliziten Status aus der
[Sieben-Symbol-Taxonomie](./seven-symbols.md)**.

### Entscheidungsregel in Tabellenform {#solving-rule-in-tabular-form}

Gemäß der [§14.2-Entscheidungstabelle](../audit-protocol.md) des Audit-Protokolls:

| Konfiguration der K₁/V₁/E₁-Antworten | Aktion |
|--------------------------------------|--------|
| Alle drei „ja“ | CVE-abgeschlossen, reifer Status, beibehalten |
| Zwei „ja“ + ein „nein“ oder „partiell“ | Aktion A (ergänzen) oder Aktion B (herabstufen) |
| Ein „ja“ + zwei „nein“ oder „partiell“ | Aktion B (auf Hypothese herabstufen) oder Aktion C (löschen) |
| Alle drei „nein“ | Aktion C (löschen) |

Die Entscheidungsregel ist domänenübergreifend einheitlich; lediglich
die Kriterien für „ja“ / „partiell“ / „nein“ je Achse variieren nach
Domäne.

## 11. Die Wahrheitstabelle ist *geschlossen* {#11-the-truth-table-is-closed}

Das Hinzufügen einer neuen produktiven Konfiguration würde entweder eine
neue Kombination von C/V/E-Modi oder einen neuen Modus auf einer der
Achsen (über vorhanden / partiell / bedingt / extern / abwesend hinaus)
erfordern. Verums Entwurfsrandbedingung besteht darin, dass die sieben
Konfigurationen *geschlossen* sind: Keine neue Variante wird ohne eine
entsprechende Erweiterung der C/V/E-Modi zugelassen.

Diese Abgeschlossenheit ist die *C-Positivität des Rahmens auf L6* —
das CVE-Framework antwortet, auf sich selbst angewendet, „die sieben
kanonischen Konfigurationen sind genau die produktiven Zellen der
Wahrheitstabelle“. Eine neue Konfiguration würde diese Antwort
falsifizieren.

## 12. Querverweise {#12-cross-references}

Relationsmarker gemäß der in
[Drei Achsen §5](./three-axes.md#5-cross-references) eingeführten Konvention:

- *frame:* [CVE-Überblick](./overview.md) — der universelle Rahmen.
- *frame:* [Drei Achsen](./three-axes.md) — die Dimensionen C / V / E,
  deren Wahrheitstabelle diese Seite aufzählt.
- *specialisation:* [Sieben kanonische Symbole](./seven-symbols.md)
  — Glyphenreferenz für die sieben Zellen.
- *refinement:* [Sieben Schichten](./seven-layers.md) — geschichtete
  Anwendung von CVE über dieselben Konfigurationen.
- *refinement:* [Artikulationshygiene](./articulation-hygiene.md)
  — CVE-L6-Registerverbotsdisziplin.
- *operationalisation:* [Lifecycle-Primitiv](../primitives/lifecycle.md)
  — das ATS-V-Primitiv, das die sieben Glyphen trägt.
