---
sidebar_position: 2
title: "CVE — Drei Achsen (C / V / E)"
description: "Konstruktiv / Verifizierbar / Ausführbar: die drei unabhängigen Dimensionen, deren Kombinationen die siebensymbolige CVE-Taxonomie hervorbringen."
slug: "/de/docs/architecture-types/cve/three-axes"
locale: "de"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — Drei Achsen (C / V / E) {#cve-three-axes-c-v-e}

## CVE-Selbstanwendung des Dokuments {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definition (definiert die drei Achsen; kein zu
beweisendes Theorem). Der Unabhängigkeitsnachweis in §4 ist `[T]`
Theorem (für jede Zelle der Wahrheitstabelle existiert ein Zeuge).

Der Rahmen „Konstruktiv / Verifizierbar / Ausführbar“ steht und fällt
mit der **Unabhängigkeit** seiner drei Achsen. Ließe sich eine Achse
aus einer anderen ableiten, würde das Framework auf ein zweidimensionales
Raster kollabieren; die sieben kanonischen Status würden entsprechend
auf vier zusammenfallen. Die Unabhängigkeit ist daher nicht bloß
ästhetisch — sie ist die strukturelle Eigenschaft, die das Framework
tragend macht.

Diese Seite dokumentiert jede Achse präzise, gibt Beispiele über
das gesamte Spektrum (vorhanden/teilweise/abwesend) und weist die
Unabhängigkeit nach, indem sie Artefakte für jede sinnvolle Kombination
vorlegt.

## 1. Achse 1 — Konstruktiv (C) {#1-axis-1-constructive-c}

Eine Aussage ist **konstruktiv**, wenn ein Verfahren existiert, das
einen Zeugen — einen Wert, einen Beweis-Term, ein berechenbares
Objekt — erzeugt, den die Sprache als erstklassige Entität verarbeiten
kann.

### 1.1 Bandbreite der Konstruktivität {#1-1-range-of-constructiveness}

| Modus | Bedeutung | Verum-Oberfläche |
|-------|-----------|------------------|
| **Vorhanden** | Konstruktor realisiert; Zeuge berechenbar. | `fn id<T>(x: T) -> T { x }` — die polymorphe Identität ist ein Konstruktor. |
| **Teilweise** | Konstruktor formuliert; Zeugen-Typ existiert, aber kein Bewohner vorgelegt. | `type Halts is (Program);` (kein Konstruktor) |
| **Abwesend** | Kein Konstruktor, auch nicht teilweise; die Aussage ist rein deskriptiv. | „Dieses Problem ist schwer.“ |

### 1.2 Warum Konstruktivität wichtig ist {#1-2-why-constructiveness-matters}

Ein Theorem, das durch klassische Reductio ad absurdum bewiesen wird,
ohne einen Zeugen vorzulegen, ist *wahr*, aber *nicht konstruktiv*.
Im Verifikationskontext hat diese Unterscheidung reale Konsequenzen:

- Ein konstruktiver Beweis von `∃ x. P(x)` erlaubt es dem Programm,
  den Zeugen zu *verwenden* — ihn zu extrahieren, auszuliefern und
  auszuführen.
- Ein nicht-konstruktiver Beweis teilt dem Programm mit, dass der Zeuge
  existiert, bietet aber keinen Weg, ihn zu gewinnen.

Verums Design aus `verum extract` und Programmextraktion stützt sich auf
Konstruktivität (`verum extract` gibt derzeit zielspezifische Quelltext-Gerüste
— `.vr`, `.ml`, `.lean`, `.v` — aus `@extract`- / `@extract_witness`- /
`@extract_contract`-Attributen aus, statt eine vollständige Extraktion
elaborierter Beweisterme durchzuführen). Ein `[T]`-Theorem mit rein
klassischem Beweisinhalt bleibt metatheoretisch, statt auf ausführbaren Code
zu reduzieren.

### 1.3 Konstruktivität vs. Beweisrelevanz {#1-3-constructiveness-vs-proof-relevance}

Konstruktivität ist *nicht* dasselbe wie die Propositions-as-Types-Disziplin
der Beweisrelevanz. Ein aussagerelevanter Beweis kann dennoch klassisch
sein (indem er intern LEM verwendet); ein konstruktiver Beweis kann
aussageirrelevant sein (aufgebaut in `Prop` statt in `Set`/`Type`).

Verum führt beide Unterscheidungen unabhängig voneinander:

- Konstruktivität liegt auf der C-Achse.
- Beweisrelevanz liegt in der Universumsebenen-Disziplin (`Type vs Prop`).

Beide Achsen interagieren bei der Extraktion: Konstruktive und
relevante Beweise werden sauber extrahiert; nicht-konstruktive und
irrelevante Beweise werden überhaupt nicht extrahiert. Siehe
[Verifikation → Programmextraktion](../../verification/program-extraction.md)
für die vollständige Extraktionsmatrix.

## 2. Achse 2 — Verifizierbar (V) {#2-axis-2-verifiable-v}

Eine Aussage ist **verifizierbar**, wenn ein effektives Verfahren — ein
Typprüfer, ein Kernel, ein Beweiszertifikat-Replay, ein
Entscheidungsverfahren — existiert, das zu einem vorgelegten
Zeugen-Kandidaten entscheidet, ob dieser die Aussage erfüllt.

### 2.1 Bandbreite der Verifizierbarkeit {#2-1-range-of-verifiability}

| Modus | Bedeutung | Verum-Oberfläche |
|-------|-----------|------------------|
| **Vorhanden** | Algorithmische Prüfung, beschränkte Zeit. | `Int { self > 0 }` — die automatisierte Verifikations-Engine entscheidet Instanzen. |
| **Bedingt** | Nur unter ausdrücklich genannten Annahmen effektiv. | „Halten auf terminierenden Eingaben“ — bedingte Prüfung. |
| **Extern** | Prüfung an eine vertrauenswürdige externe Basis delegiert. | `[P]` Postulat unter Zitierung eines publizierten Theorems. |
| **Abwesend** | Keine Prüfung, auch nicht teilweise. | Eine ohne Verfahren behauptete Aussage. |

### 2.2 Verifizierbarkeit ist das Audit-Substrat {#2-2-verifiability-is-the-audit-substrate}

Verifizierbarkeit ist entscheidend, weil das *Audit* einer Aussage davon
abhängt, den Verifizierer erneut auszuführen. Eine Aussage, die
konstruktiv, aber nicht verifizierbar ist, ist *nützlich* (der Zeuge
existiert), aber *nicht auditierbar* — kein Dritter kann sie bestätigen,
ohne den Zeugen neu herzuleiten.

Deshalb erfordert Verums Status `[T]` Theorem sowohl C als auch V:
Das Theorem muss konstruktiv beweisbar sein *und* der Beweis muss durch
ein Verfahren erneut prüfbar sein — typischerweise durch den
vertrauenswürdigen Kernel, der ein Beweiszertifikat erneut abspielt.

### 2.3 Die Verifizierer-Hierarchie {#2-3-the-verifier-hierarchy}

Verums `VerifyStrategy`-Leiter in `core.architecture.types` (neun
strikt geordnete Strategien; siehe
[Verifikation → Graduelle Verifikation](../../verification/gradual-verification.md)
für die vollständige `@verify(...)`-Grammatikleiter) ist genau eine
Hierarchie von V:

- `runtime` — Verifizierbarkeit bedeutet „die Zusicherung läuft zur
  Laufzeit“; schwächstes V.
- `static` — Prüfungen auf Datenflussebene; nur auf Typebene.
- `fast` — beschränkte automatisierte Entladung.
- `formal` — vollständige automatisierte Entladung; das typische V für
  ausgelieferten Code.
- `proof` — Kernel-geprüfter Taktikbeweis.
- `thorough` / `reliable` / `certified` / `synthesize` — schrittweise
  stärkeres V (wobei `certified` die Zertifikatsmaterialisierung und
  erneute Kernel-Prüfung hinzufügt).

Das *stärkste V* einer Aussage ist die stärkste Strategie, die sie
zulässt. Verum meldet die stärkste für jedes Artefakt verzeichnete
Strategie — eine Aussage, die `formal` zulässt, wird als solche erfasst
und nicht stillschweigend auf `runtime` herabgestuft.

## 3. Achse 3 — Ausführbar (E) {#3-axis-3-executable-e}

Eine Aussage ist **ausführbar**, wenn der Konstruktor auf lauffähigen
Maschinencode — Bytecode, nativen Code, GPU-Kernel — reduziert, ohne
die Eigenschaft zu verlieren, welche die Aussage behauptet.

### 3.0 Die drei Bedeutungen von Ausführbarkeit {#three-senses}

Der Begriff „ausführbar“ trägt im allgemeinen Sprachgebrauch mehrere
operational unterschiedliche Bedeutungen. Sie zu vermengen ist eine
typische Quelle unklarer Urteile, die den tatsächlichen Zustand eines
Artefakts verschleiern. Die CVE-E-Achse stützt sich auf **eine** dieser
Bedeutungen und muss sie von ihren Nachbarn abgrenzen. Verums
Enum `ExecutabilitySense`
(`core.architecture.types.ExecutabilitySense`)
stellt alle drei bereit; der Soundness-Pin
`executability_sense_canonical_unique`
(`core/architecture/types.vr`)
erzwingt, dass genau eine davon (`StructuralReadiness`) CVE-E verankert.

| Bedeutung | Operationale Bedeutung | Kanonisch für CVE-E? |
|-----------|------------------------|----------------------|
| **`StructuralReadiness`** | Das Artefakt lässt eine arbeitsfähige Repräsentation zu, die in jeder Umgebung der deklarierten Klasse einsetzbar ist. Einsatzbereitschaft als **Eigenschaft des Artefakts**, nicht die Tatsache aktueller Ausführung. | Ja — DAS IST der Inhalt der E-Achse. |
| **`CurrentExecution`** | Das Artefakt läuft in diesem Moment in Produktion: Das Programm wird produktiv ausgeführt, das Gesetz wird vor Gericht angewendet, das Modell bedient Anfragen. | Stärker; kennzeichnet volle L0-Reife (`[T]` Theorem im Sinne von [Sieben Symbole](./seven-symbols.md)), ist aber NICHT die E-Achse. |
| **`PostFactumChronicle`** | Angesammelte Historie vergangener Ausführung: Ausführungsprotokolle, die historische Spur des Artefakts. | Material für die Antifragilitäts-Chronik (siehe [Übersicht §1.2 Erosionen](./overview.md#three-erosions) und [Chronik der Architekturrevisionen](./architectural-revisions.md)), NICHT die E-Achse. |

**Typische Vermengungen.** *„Das Artefakt ist ausführbar, weil es einmal
ausgeführt wurde“* (die dritte Bedeutung verdrängt die erste); *„das
Artefakt ist ausführbar, weil es gerade jetzt läuft“* (die zweite
verdrängt die erste, obwohl der aktuelle Betrieb keine strukturelle
Einsatzbereitschaft für eine Neuauslieferung implizieren muss); *„das
Artefakt ist ausführbar, weil es im Prinzip ausgeführt werden könnte“* —
ohne Bestätigung der strukturellen Einsatzbereitschaft — ist inhaltsleere
Rhetorik.

Das CVE-Audit der Achse E prüft stets die **erste** Bedeutung: Durch
die Beschreibung des Artefakts ist es möglich, eine arbeitsfähige
Repräsentation in einer geeigneten Umgebung ohne Rückgriff auf externe,
nicht verifizierbare Ressourcen zu konstruieren oder auszuliefern. Das
bedeutet „arbeitsfähige Repräsentation“ in der kanonischen Formulierung.

Die Kanonizität ist tragend: Ein `[T]`-Theorem erfordert **strukturelle
Einsatzbereitschaft**, nicht „läuft derzeit“ oder „lief in der
Vergangenheit“. Vergangene Ausführung als Beleg für E anzuführen, ist der
typische Einstiegspunkt für die Registerkollision
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) —
ein Audit, das „ausführbar“ liest, obwohl das Artefakt nicht erneut
auslieferbar ist.

Die Verum-Hilfsfunktion `executability_sense_is_canonical_e` (als Spiegel
der Kernel-Methode `verum_kernel::arch::ExecutabilitySense::is_canonical_e`) bestätigt, dass
unter ihren drei Konstruktoren nur `StructuralReadiness` kanonisch-E ist:

| Konstruktor              | `is_canonical_e()` |
|--------------------------|:------------------:|
| `StructuralReadiness`    | `true`             |
| `CurrentExecution`       | `false`            |
| `PostFactumChronicle`    | `false`            |

```verum
// Verum-Seite — die Bedeutung explizit deklarieren, wenn es darauf ankommt
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 Bandbreite der Ausführbarkeit {#3-1-range-of-executability}

| Modus | Bedeutung | Verum-Oberfläche |
|-------|-----------|------------------|
| **Vorhanden** | Konstruktor wird in ein lauffähiges Artefakt extrahiert, das mit nativer Geschwindigkeit läuft (Paritätsziel). | Eine `@verify(formal)`-Funktion mit `@extract(verum)`. |
| **Trivial** | Ausführbarkeit steht nicht zur Debatte; die Aussage ist eine Definition oder Grenze. | `type X is …;`-Deklaration. |
| **Abwesend** | Konstruktor existiert in der Metatheorie, reduziert aber nicht auf lauffähigen Code. | Viele Theoreme der klassischen Mathematik, deren Beweise AC verwenden. |

### 3.2 Ausführbarkeit bringt Verifikation in die Praxis {#3-2-executability-lands-verification}

Ausführbarkeit sorgt dafür, dass Verifikation *in der Produktion ankommt*.
Ein Beweiszertifikat, das nicht auf ausführbaren Code reduziert, verbleibt
auf ewig im Beweiskorpus, beeinflusst aber niemals das laufende Programm.
Verum bevorzugt konsequent C-, V- und E-positive Beweise, weil dies
diejenigen sind, die ausgeliefert werden.

Deshalb ist Verums [Programmextraktions-Pipeline](../../verification/program-extraction.md)
auch ein erstklassiges Subsystem und keine Nebenfunktion: Die Extraktion ist
darauf ausgelegt, die E-Achse operational zu machen (wobei `verum extract`
derzeit zielspezifische `.vr`-, `.ml`-, `.lean`- und `.v`-Quelltext-Gerüste
aus `@extract`-Attributen ausgibt, während eine vollständige Absenkung
elaborierter Beweisterme getrennt bleibt).

### 3.3 Ausführbarkeit vs. Effizienz {#3-3-executability-vs-efficiency}

Ausführbarkeit ist binär (läuft das Programm? ja/nein). Effizienz ist
orthogonal — ein langsames Programm ist dennoch E-positiv. Verum
verfolgt Leistung als separates Anliegen über die Gates unter
[Verifikation → Leistung](../../verification/performance.md).

## 4. Nachweis der Unabhängigkeit {#4-demonstrating-the-independence}

Die Unabhängigkeit der drei Achsen lässt sich demonstrieren, indem für
jede interessante Kombination Artefakte vorgelegt werden.

| C | V | E | Glyphe | Praxisbeispiel |
|---|---|---|--------|----------------|
| vorhanden | vorhanden | vorhanden | `[T]` Theorem | Eine `@verify(certified)`-Funktion mit Extraktion. |
| vorhanden | trivial | vorhanden | `[D]` Definition | `type DatabaseUrl is Text { … };`. |
| bed. | bed. | bed. | `[C]` Conditional | Ein Kernel-Ergebnis, das nur auf POSIX-Hosts gilt. |
| vorhanden | extern | vorhanden | `[P]` Postulat | Untere Schranke nach Joux 2009, zitiert, aber nicht internalisiert. |
| teilweise | abwesend | abwesend | `[H]` Hypothese | Eine unbewiesene Entwurfsidee mit einem `@plan(...)`-Attribut. |
| abwesend | abwesend | abwesend | `[I]` Interpretation | Reiner Prosa-Platzhalter, der auf seine Realisierung wartet. |
| vorhanden | vorhanden | abwesend | (selten) | Papier-und-Bleistift-Beweis im Korpus ohne Extraktion. |
| abwesend | vorhanden | vorhanden | (selten) | Eine berechenbare Prüfung ohne Zeugen — z. B. eine Laufzeit-Zusicherung. |
| vorhanden | abwesend | vorhanden | (selten) | Code, der läuft, aber keine Spezifikation hat — typisches „TODO: später beweisen“. |

Die mit „(selten)“ markierten Zeilen sind real, aber ungewöhnlich. Die
sieben kanonischen Glyphen decken die *üblichen* produktiven
Kombinationen ab; seltene Kombinationen kommen in der Praxis vor,
wandern aber typischerweise im Laufe des Projektlebenszyklus in eine
der kanonischen sieben.

Der einfache Unabhängigkeitstest: *Man lege zwei Artefakte vor, die auf
zwei Achsen übereinstimmen und auf der dritten voneinander abweichen.*
Alle drei Achsen lassen dies zu, also sind alle drei unabhängig.

## 5. Querverweise {#5-cross-references}

Jeder Querverweis trägt einen kursiv gesetzten **Relationsmarker**:
*Rahmen* (die kanonische Aussage, die diese Seite spezialisiert),
*Spezialisierung* (ein spezifischerer Fall des Inhalts dieser Seite),
*Verfeinerung* (fügt Details hinzu, ohne den Umfang zu ändern),
*Instanziierung* (konkrete Anwendung des Inhalts dieser Seite),
*Operationalisierung* (mechanisiert den Inhalt dieser Seite) oder
*Pin* (seitenübergreifender Invariantentest).

- *Rahmen:* [CVE-Übersicht](./overview.md) — das universelle
  CVE-Architekturgesetz, einschließlich
  [Offenlegung des kognitiven Substrats](./overview.md#substrate-disclosure)
  und [Grenze der formalen Verankerung](./overview.md#anchoring-disclosure).
- *Spezialisierung:* [Sieben Konfigurationen](./seven-configurations.md)
  — Wahrheitstabelle über C/V/E, die sieben produktive Zellen ergibt.
- *Spezialisierung:* [Sieben kanonische Symbole](./seven-symbols.md)
  — Glyphentaxonomie aus den C/V/E-Achsen.
- *Verfeinerung:* [Sieben Schichten](./seven-layers.md) — die geschichtete
  Anwendung derselben drei Achsen.
- *Verfeinerung:* [Artikulationshygiene](./articulation-hygiene.md)
  — CVE-L6-Selbstanwendung + Anti-Patterns des CVE-AH-Bands.
- *Rahmen:* [Chronik der Architekturrevisionen](./architectural-revisions.md)
  — L4-Chronik, welche die Entwicklung der Achsen selbst steuert.
- *Operationalisierung:* [Lifecycle-Primitiv](../primitives/lifecycle.md)
  — das ATS-V-Primitiv, das die sieben Glyphen trägt.
- *Operationalisierung:* [Audit-Protokoll](../audit-protocol.md)
  — Terminierung durch deklarierten `Purpose`
  (siehe [Übersicht §4.3](./overview.md#purpose-disclosure)).
