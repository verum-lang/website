---
sidebar_position: 1
title: "CVE — Konstruktiv / Verifizierbar / Ausführbar"
description: "Der universelle Korrektheitsrahmen, den Verum auf jede Aussage anwendet: auf Typen, Theoreme, Architekturformen und Beweise gleichermaßen."
slug: "/de/docs/architecture-types/cve"
locale: "de"
canonicalId: "architecture-types/cve/overview"
canonicalSha256: "17b08082fb368598"
---

# CVE — Konstruktiv / Verifizierbar / Ausführbar {#cve-constructive-verifiable-executable}

## CVE-Selbstanwendung des Dokuments {#document-cve-declarations}

Diese Seite ist selbst ein CVE-L0-Artefakt, das der Disziplin
unterliegt, die es dokumentiert. Gemäß [§4.3 Audit-Terminierung](#purpose-disclosure)
deklariert diese Seite ihren Zweck und ihre Schwellenwerte explizit, damit ihr
eigenes Audit terminiert:

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "canonical statement of the CVE architectural law",
        k_min: CveThresholdK.FullWitness,        // every concept defined explicitly
        v_min: CveThresholdV.NamedCertification, // passes the website build and validation gates
        e_min: CveThresholdE.StructurallyReady,  // page is read-deployable on the website
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[P]` Postulat des architektonischen CVE-Gesetzes
(diese Seite **formuliert** das Gesetz; das Gesetz wird von
nachgelagerten Seiten **angewendet** und durch das
[CVE-AH-Band](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) operationalisiert).

CVE — **C**onstructive / **V**erifiable / **E**xecutable (Konstruktiv / Verifizierbar / Ausführbar) — ist
der universelle Korrektheitsrahmen, den Verum auf jede
Aussage anwendet, die das System tragen kann. Es ist kein Verum-spezifisches
Feature; es ist eine *Metadisziplin*, welche die Sprache importiert,
rekursiv auf sich selbst anwendet und nutzt, um die Vertrauensgrenze
jedes Artefakts in einer einzigen, maschinenlesbaren Form abzubilden.

Die zugrunde liegende Intuition lautet: Über jede Behauptung, die es wert ist, aufgestellt zu werden,
lohnt es sich, drei Fragen zu stellen.

1. **Gibt es einen Konstruktor?** — Gibt es ein Verfahren, das
   eine Instanz des Behaupteten erzeugt (einen Zeugen, einen
   Beweisterm, einen Wert)?
2. **Gibt es eine Prüfung?** — Gibt es ein effektives Verfahren, das
   bei gegebenem Kandidaten entscheidet, ob er tatsächlich eine Instanz ist?
3. **Ist es ausführbar?** — Reduziert sich der Konstruktor auf lauffähigen
   Maschinencode, oder bleibt er ein reines Papierartefakt?

Die drei Fragen bilden orthogonale Achsen. Unterschiedliche Kombinationen
ergeben qualitativ verschiedene Status, die durch die
[sieben kanonischen CVE-Symbole](./seven-symbols.md) erfasst werden.

## 1. Warum ein universeller Rahmen? {#1-why-a-universal-frame}

Entwicklungsteams verwenden im Alltag oft Ad-hoc-Terminologie — „das ist ein
Entwurf“, „das verifizieren wir später“, „es funktioniert, ist aber nicht bewiesen“,
„das ist ein Stub“ — ohne eine präzise Abbildung von Prosa auf einen
maschinenprüfbaren Status. Die Kosten dieser Unschärfe summieren sich:

- Eine „Entwurfs“-Funktion kann aus Produktionscode aufgerufen werden, ohne dass
  jemand die Abhängigkeitskette bemerkt.
- Ein „Stub“-Theorem kann zur Grundlage einer Audit-Behauptung werden, ohne dass
  jemand erkennt, dass sich das Audit auf eine zirkuläre Referenz reduziert.
- Ein als „veraltet“ markierter Typ kann über eine „verifizierte“ Grenze hinweg referenziert werden,
  ohne eine offensichtliche Diagnose auszulösen — der Verifizierer sieht den
  Typ, übersieht die Veraltung und signiert die Behauptung.

CVE beseitigt diese Unschärfe, indem es jedem Artefakt einen einzigen
kanonischen Status aus einem endlichen, erschöpfenden Vokabular zuweist. Es
gibt kein „halbwegs verifiziert“ oder „fast ein Theorem“. Jedes Artefakt befindet sich
in genau einer CVE-Konfiguration, die durch genau eine CVE-Glyphe
sichtbar gemacht wird, und diese Glyphe ist Teil der nach außen
beobachtbaren Schnittstelle des Artefakts.

### 1.1 Knowledge Engineering als Gegenstand {#knowledge-engineering}

CVE adressiert eine Klasse von Artefakten, die breiter ist als jede einzelne
Disziplin: mathematische Theorien und Theoreme, physikalische Modelle
und Vorhersagen, Softwaresysteme und Spezifikationen, neuronale
Netze und ihr Training, Rechtsakte und deren Anwendung,
Standards und Protokolle, Kurse und Lehrpläne, Organisationsstrukturen
sowie **jedes andere Artefakt, in dem Wissen zur Nutzung
ausgedrückt wird**. Die Klasse ist offen: Sobald neue Disziplinen
entstehen — programmierbares Recht, maschinenprüfbare Wissenschaft, autonome
Agenten-Ökosysteme, Infrastrukturen für zivilisatorische Langlebigkeit —
erfordert jede davon dieselbe architektonische Disziplin. CVE ist das
universelle Architekturgesetz, das über all diese Bereiche hinweg anwendbar ist.

### 1.2 Die drei Erosionen, die ein Wissenssystem überstehen muss {#three-erosions}

Jedes Wissenssystem auf Ebene CVE-L5 (Korpus-Ebene), dessen deklarierter
Zweck eine Lebensdauer über eine Generation hinaus umfasst, erfährt
drei Klassen von Erosion. Der CVE-Rahmen auf Ebene CVE-L4 schützt
gegen alle drei gleichzeitig, wenn er von CVE-L0 bis
CVE-L6 durchgängig angewendet wird:

1. **Lexikalische Erosion.** Begriffe verschieben ihre Bedeutung. Was zum
   Zeitpunkt der Autorschaft präzise klingt, wird Jahrzehnte später mehrdeutig,
   vieldeutig oder unanwendbar. Dies betrifft
   mathematische Theoreme (Wandel metamathematischer Konventionen),
   Rechtsakte (Entwicklung der Rechtsdogmatik),
   Softwareschnittstellen (Versionsinkompatibilitäten) und wissenschaftliche
   Modelle (Paradigmenwechsel).

2. **Instrumentelle Erosion.** Verifikationssysteme, Berechnungsmodelle,
   Messinstrumente und Programmiersprachen
   lösen einander ab. Ein Beweis in einem System erfordert bei einem Wechsel der
   Toolchain eine Neuherleitung. Ein für ein Format kompiliertes Programm
   muss portiert werden; eine mit einem Instrument gewonnene Messung
   muss in der nächsten Generation neu kalibriert werden. Ein
   an konkrete Implementierungen gebundenes Wissenssystem entfernt sich
   von seiner Ausführungsumgebung.

3. **Register-Erosion.** Ohne explizites Kriterium verschwimmt die
   Grenze zwischen formaler Behauptung, methodologischem Prinzip,
   deskriptiver Beobachtung und rhetorischer Geste. Das
   Wissenssystem füllt sich mit Behauptungen, deren Status
   ununterscheidbar ist: Was ist prüfbar, was wird auf Treu und Glauben angenommen,
   was ist ausführbar, was ist bloße rhetorische Begleitung?

Der Drei-Achsen-Abschluss von CVE — konstruktiver Zeuge (schützt vor
unbegründeten Behauptungen), verifizierbare Prüfung (schützt vor
undurchsichtigen Behauptungen), ausführbare Repräsentation (schützt vor
rein verbalen Behauptungen) — wehrt alle drei Erosionen
gleichzeitig ab. Jeder CVE-geschlossene CVE-L5-Korpus übersteht
Generationen von Werkzeugwechseln; jeder nicht CVE-geschlossene CVE-L5-Korpus
wird durch Erosion in einem Maße aufgelöst, das den fehlenden
Achsen proportional ist.

### 1.3 Das Prinzip in einem Satz {#cve-principle}

Jedes Wissensartefakt $A$ — Theorem, theoretisches Modell,
Programm, Gesetz, Protokoll, Architektur eines neuronalen Netzes, Simulation,
Spezifikation, Bildungsprogramm, Organisationsstruktur
— muss gleichzeitig drei Achsen erfüllen:

1. **Konstruktivität (C).** $A$ besitzt einen expliziten konstruktiven
   Zeugen: ein konkretes Objekt, das $A$ realisiert, oder ein formales
   Verfahren, das ein solches Objekt erzeugt.
2. **Verifizierbarkeit (V).** $A$ besitzt eine formale Prüfung seiner
   deklarierten Eigenschaften, die mechanisch ausführbar ist — sei es ein Beweis
   in einem Verifikationssystem, eine Testbatterie mit ausgewiesener
   Abdeckung, formale Vertragskonformität oder das Durchlaufen eines
   festgelegten Zertifizierungsprotokolls.
3. **Ausführbarkeit (E).** $A$ besitzt eine funktionsfähige Repräsentation im
   Sinne einer **strukturellen Ausführungsbereitschaft**: ein
   Programm, das in einer geeigneten Umgebung bereitstellbar ist; ein Funktor,
   der zwischen Kategorien wirkt; ein Protokoll, das zwischen
   Parteien einsetzbar ist; eine Instruktion für einen Ausführenden; ein Gesetz mit einem
   Anwendungsverfahren; ein trainiertes Modell, das bereit ist,
   Eingaben entgegenzunehmen; ein Simulationsszenario. Bereitschaft als Eigenschaft
   des Artefakts, unterschieden von der Tatsache gegenwärtiger Ausführung
   und von der nachträglichen Chronik vergangener Ausführung — siehe die
   [drei Bedeutungen von E](./three-axes.md#three-senses).

Die Verletzung einer beliebigen Achse **relativ zum deklarierten
Zweck des Artefakts** (siehe [Audit-Terminierung](#purpose-disclosure))
qualifiziert $A$ als mangelhaft und löst eine von drei Maßnahmen aus:
Ergänzung der fehlenden Komponente, Herabstufung des Status,
Löschung. CVE ist **architektonisch**, nicht fachspezifisch:
Es wird nicht aus einer einzelnen Domäne abgeleitet, sondern als
Konstruktionsgesetz **gewählt**. Die Rechtfertigung ist
operational — konsequent angewendet, schützt CVE jedes
Wissenssystem vor den drei Erosionen aus §1.2, sichert die
Kompatibilität mit der Evolution von Toolchains und unterstützt die
Langlebigkeit.

CVE ist **ein** mögliches Architekturgesetz des Knowledge Engineering,
nicht das einzig denkbare. Alternative
Dreiteilungen sind vorstellbar und können unter anderen Zielen
rational sein. Der Vorteil von CVE liegt im operationalen Abschluss über
drei Achsen, die so gewählt sind, dass sie den gesamten Zyklus von der
Artefaktkonstruktion über seine Verifikation bis hin zu seiner
ausführbaren Nutzung abdecken. CVE anzunehmen bedeutet, es wegen dieser
Eigenschaften anzunehmen, nicht als Dogma. Die Offenlegung des kognitiven Substrats
(siehe §4.1 unten) ist Teil dieser operationalen Redlichkeit.

## 2. Die drei Achsen im Detail {#2-the-three-axes-in-detail}

### 2.1 Konstruktiv (C) {#2-1-constructive-c}

Eine Behauptung ist **konstruktiv**, wenn es ein Verfahren gibt, das
eine Instanz erzeugt — einen Wert, einen Beweisterm, einen Zeugen —, den das System
als erstklassiges Objekt manipulieren kann.

| Modus | Bedeutung | Beispiel |
|---|---|---|
| **Vorhanden** | Ein Konstruktor ist in der Sprache realisiert; der Zeuge ist berechenbar. | `fn id<T>(x: T) -> T { x }` — ein Konstruktor für die polymorphe Identität. |
| **Partiell** | Ein Konstruktor ist *formuliert*, aber nicht realisiert; der Zeugentyp existiert, aber es wird kein Element angegeben. | `type Halts is (Program);` deklariert ohne konstruktiven Zeugenerzeuger. |
| **Abwesend** | Kein Konstruktor, nicht einmal partiell; die Behauptung ist rein deskriptiv. | „X ist ein schweres Problem.“ |

Konstruktivität ist kein binärer Wert; sie ist der Anspruch, jemandem eine
Instanz *überreichen zu können*. Ein Theorem, das durch klassischen Widerspruchsbeweis
ohne Konstruktion eines Zeugen bewiesen wurde, ist *weniger* konstruktiv als eines,
das durch Angabe des Zeugen bewiesen wurde — auch wenn beide gleichermaßen wahr sind.

### 2.2 Verifizierbar (V) {#2-2-verifiable-v}

Eine Behauptung ist **verifizierbar**, wenn es ein effektives Verfahren
(Entscheidungsverfahren, Typprüfer, Kernel-Nachprüfer oder
Beweiszertifikat-Replay) gibt, das bei gegebenem Kandidaten-Zeugen
entscheidet, ob dieser die Behauptung erfüllt.

| Modus | Bedeutung | Beispiel |
|---|---|---|
| **Vorhanden** | Das System führt eine algorithmische Prüfung durch, die in beschränkter Zeit läuft. | Verfeinerungstyp `Int { self > 0 }` — die formale Verifikations-Engine entscheidet über Instanzen. |
| **Bedingt** | Die Prüfung ist nur unter ausdrücklich genannten Annahmen effektiv. | „Halten auf terminierenden Eingaben“ — nur prüfbar, wenn Terminierung vorausgesetzt wird. |
| **Abwesend** | Keine Prüfung, nicht einmal partiell; die Behauptung wird ohne Verfahren aufgestellt. | Ein aus einem externen Korpus zitiertes `[P]`-Postulat (internes V abwesend, extern delegiert). |

Verifizierbarkeit ist das *Audit-Substrat*. Eine Behauptung, die konstruktiv,
aber nicht verifizierbar ist, kann dennoch nützlich sein (der Zeuge existiert), aber
kein Dritter kann sie bestätigen, ohne den Zeugen von Grund auf
neu herzuleiten.

### 2.3 Ausführbar (E) {#2-3-executable-e}

Eine Behauptung ist **ausführbar**, wenn sich der Konstruktor auf lauffähigen
Code auf einer Zielmaschine reduziert — Bytecode, nativen Code, GPU-Kernel —, ohne
die Eigenschaft zu verlieren, welche die Behauptung zusichert.

| Modus | Bedeutung | Beispiel |
|---|---|---|
| **Vorhanden** | Der Konstruktor extrahiert in ein lauffähiges Programm oder eine Binärdatei mit nativer Geschwindigkeit (die Paritätsmesslatte). | Eine `@verify(formal)`-Funktion mit `@extract(verum)`. |
| **Trivial** | Ausführbarkeit steht nicht zur Debatte; die Behauptung ist eine Definition oder eine Grenzmarkierung. | Eine Deklaration `type X is …;`. |
| **Abwesend** | Der Konstruktor existiert in der Metatheorie, reduziert sich aber nicht auf lauffähigen Code. | Viele Theoreme der klassischen Mathematik, deren Beweise AC verwenden. |

Ausführbarkeit ist das, was Verifikation in der Produktion *wirksam werden* lässt.
Verum bevorzugt konsequent C-, V- und E-positive Beweise, weil
dies diejenigen sind, die produktiven Code liefern; rein klassisches Schließen ist
zulässig, wird aber entsprechend markiert.

## 3. Die Orthogonalität der drei Achsen {#3-the-orthogonality-of-the-three-axes}

Die drei Achsen sind *unabhängig*. Jede Kombination aus vorhanden /
abwesend über die drei Achsen hinweg ist ein sinnvoller Status, und die
[sieben kanonischen CVE-Symbole](./seven-symbols.md) decken genau die
Kombinationen ab, die in der Praxis auftreten. Einige illustrative Zellen:

| C | V | E | Glyphe | Statusname |
|---|---|---|---|---|
| vorhanden | vorhanden | vorhanden | `[T]` | **Theorem** — vollständiger Abschluss; die stärkste Behauptung, die Verum aufstellen kann. |
| vorhanden | trivial | vorhanden | `[D]` | **Definition** — eine durch Festsetzung gezogene Grenze; nichts zu beweisen. |
| bed. | bed. | bed. | `[C]` | **Bedingt** — unter den aufgeführten Hypothesen bewiesen. |
| vorhanden | ext. | vorhanden | `[P]` | **Postulat** — über externe Referenzierung akzeptiert. |
| partiell | abwesend | abwesend | `[H]` | **Hypothese** — spekulativ, mit einem Reifungsplan. |
| abwesend | abwesend | abwesend | `[I]` | **Interpretation** — rein deskriptiv; Übergangsstatus. |
| n. z. | n. z. | n. z. | `[✗]` | **Zurückgezogen** — widerrufen, zu Dokumentationszwecken aufbewahrt. |

Die vollständige Tabelle mit der Interpretation jeder Zelle befindet sich in
[Sieben Konfigurationen](./seven-configurations.md).

## 4. CVE gilt rekursiv — für sich selbst {#4-cve-applies-recursively-to-itself}

CVE ist *selbstanwendbar*. Das CVE-Rahmenwerk ist selbst eine Aussage,
über die das Rahmenwerk dieselben drei Fragen stellt:

- Ist das Rahmenwerk **konstruktiv**? Ja — die sieben Symbole sind
  als Varianten eines Verum-Typs `type Lifecycle is …` realisiert; die
  Konfigurationstabelle ist als `seven_configurations_closure_witness` realisiert.
- Ist das Rahmenwerk **verifizierbar**? Ja — das kernelseitige
  Manifest der CVE-Symbole und seitenübergreifende Pin-Tests prüfen
  Variantenparität gegenüber der Verum-Quelloberfläche.
- Ist das Rahmenwerk **ausführbar**? Ja — jedes Audit-Gate, das
  CVE-Status konsumiert, ist ein lauffähiger Unterbefehl von `verum audit`.

Diese Rekursion ist nicht dekorativ. Sie ist die Disziplin der **L6-Artikulationshygiene**:
Ein Rahmen, der sich nicht in seinem eigenen Vokabular artikulieren kann,
ist konstruktionsbedingt schwächer als die
Artefakte, die er zu klassifizieren beansprucht. CVE übersteht die Selbstanwendung.

### 4.1 Offenlegung des kognitiven Substrats {#substrate-disclosure}

CVE operiert unter einem bestimmten kognitiven Modus — dem
**analytisch-dekompositionalen** Substrat. Die CVE-Zerlegung
stützt sich auf eine konkrete Art, ein Wissensartefakt zu lesen: Die
Einheit von $A$ wird in drei unterscheidbare
Projektionen (C, V, E) zerlegt, und seine Reife liest sich als die gleichzeitige
Erfüllung aller drei. Die Operationen sind: Differenzieren
der Projektionen, separates Prüfen jeder einzelnen, Zusammenführen zum
Urteil. Dies ist das arbeitende kognitive Substrat des
Prinzips.

Der analytisch-dekompositionale Modus ist **nicht die einzige** Art,
mit Wissensartefakten zu arbeiten. Es existieren alternative Substrate:
**holistisch-relationale** Modi bewerten ein Artefakt als
nicht zerlegbaren Knoten in einem Netz von Relationen (z. B.
Lebendigkeit eines Handwerksensembles, Reife eines professionellen
Netzwerks, Beständigkeit einer Tradition über mehrgenerationale
Reproduktion); **handlungszentrierte** Modi behandeln die Handlung selbst
als das Artefakt (Handwerksmeisterschaft, Darbietungsdisziplinen);
**traditionsübertragende** Modi verorten die Identität in
mehrgenerationaler Reproduktion.

Operationale Hygiene verlangt vom Rahmenwerk, **seinen eigenen Modus
zu kennen** und sich nicht als universell-neutralen Apparat auszugeben.
CVE subsumiert diese Substrate nicht; es beansprucht lediglich, dass seine
Zerlegung operational produktiv und auf
**jedes Artefakt anwendbar ist, das eine explizite Artikulation zulässt**. Artefakte,
die in einem Modus prinzipieller Nicht-Artikulierbarkeit existieren (die
gelebte Erfahrung eines Meisters, ein eigenwilliger Stil, ein feines
Gespür für die Situation), werden vom CVE-Audit nicht erfasst — das ist eine
explizite Anwendungsgrenze, die
[Unterscheidung zwischen CVE-Zone und Außerhalb-der-CVE-Zone](#cve-zone).

Alternative Substrate bleiben unter expliziter Grenzmarkierung
mit CVE kompatibel: Wo ihre Gegenstände die
artikulierbare Kontur schneiden, gilt CVE; darüber hinaus gelten ihre eigenen
Reifekriterien. Kompatibilität, kein Zugeständnis.

| Substrat | Operationaler Modus | Wann die CVE-Zone gilt |
|---|---|---|
| **`AnalyticDecompositional`** | Das Artefakt zerfällt in K/V/E-Projektionen, jede wird separat bewertet, das Urteil wird zusammengesetzt. | Standard für `@arch_module(...)`; das kanonische CVE-Substrat. |
| **`HolisticRelational`** | Das Artefakt wird als nicht zerlegbarer Knoten in einem Netz von Relationen bewertet. | Lebendige Tradition, Reife professioneller Netzwerke, historisches Ensemble — CVE erfasst nur die *übertragbare artikulierbare Kontur*. |
| **`ActionCentric`** | Die Handlung IST das Artefakt (Handwerksmeisterschaft, Darbietungsdisziplinen). | CVE erfasst das Protokoll + messbare Marker; nicht artikulierbare Meisterschaft liegt außerhalb der CVE-Zone. |
| **`TraditionTransmitting`** | Die Identität des Artefakts liegt in der mehrgenerationalen Reproduktion. | CVE erfasst die artikulierbaren Invarianten der Überlieferungslinie. |

Das Verum-seitige Enum `CognitiveSubstrate`
(`core/architecture/types.vr::CognitiveSubstrate`) stellt alle vier bereit. In
`[T]`-Cogs im strikten Modus löst das Weglassen einer expliziten Substrat-Deklaration
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) aus:
operational ununterscheidbar von einem leeren Universalitätsanspruch.

#### CVE-Zone vs. Außerhalb-der-CVE-Zone {#cve-zone}

CVE erfasst die **übertragbare artikulierbare Kontur** jedes
Artefakts — den Teil, der einen Wechsel des Ausführenden ohne
Identitätsverlust übersteht. Es gibt Aspekte der Meisterschaft, die nicht
durch Instruktion übertragbar sind und nur durch individuelle
Arbeit entstehen: die Ästhetik eines Handwerkers, eine originelle Lösung in einer neuartigen
Situation, eine unverwechselbare Handschrift. Diese sind **keine** äußere
Schale um einen formalisierbaren Kern und **kein**
außerformales Wesen der Praxis — sie sind ein **eigenständiger
Gegenstand**, mit dem CVE konstruktionsbedingt nicht arbeitet, genau wie
bei jedem nicht regelhaft-individuellen Phänomen. Ihre Präsenz ist
legitim; sie fallen schlicht nicht in die CVE-Zone der
übertragbaren Kontur und unterliegen nicht dem CVE-Audit. Eine reife
Praxis **weiß genau**, was an ihr übertragen wird
(CVE-Zone) und was in individueller meisterlicher Arbeit entsteht (außerhalb der
CVE-Zone), und vermengt die Register nicht.

Die CVE-Kritik an *naiven* handlungszentrierten oder traditionszentrierten
Modi richtet sich gegen unadressierte L6-Registerverletzungen: Berufungen auf
„die individuelle Intuition des Meisters“, „unübertragbare
Erfahrung“, „Qualitäten, die nur Eingeweihten zugänglich sind“ —
diese verletzen die C-Achse (kein übertragbares Verfahren) und die V-Achse
(kein prüfbares Kriterium). Eine reife handlungszentrierte Praxis
beseitigt diese Berufungen durch explizite Protokolle, messbare
Marker und Zertifizierungsverfahren. Das macht die
Praxis nicht weniger „tief“ — es macht sie **verifizierbar übertragbar**.

### 4.2 Grenze der formalen Verankerung {#anchoring-disclosure}

> **Abschnittsdeklarationen.** `FormalAnchoring`:
> `CurryHowardLawvere` — dieser Abschnitt IST die kanonische
> Formulierung der CHL-Verankerung. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` Definition (die CHL-Verankerung
> wird hier definiert; kein zu beweisendes Theorem).

In der Tradition der mathematischen Grundlagenforschung besitzt der Drei-Achsen-Abschluss
von CVE eine ausgearbeitete **formale Verankerung** — die
**Curry-Howard-Lawvere-Triade** (CHL):

| CVE-Achse | Register | Formale Entsprechung |
|---|---|---|
| **C** — Konstruktivität | Typentheorie | Programme als Terme (BHK-Interpretation: eine Aussage ist ein Typ, ein Beweis ist ein Term) |
| **V** — Verifizierbarkeit | Formale Logik | Aussagen als Typen (Curry-Howard) |
| **E** — Ausführbarkeit | Kategorientheorie | Funktoren als Transformationen (Lawveres kategoriale Semantik) |

**Curry-Howard-Korrespondenz** (CVE-L4): Es existiert eine
Bijektion $\Phi : \mathrm{Proof}(P) \xrightarrow{\sim} \mathrm{Term}(P)$
zwischen Beweisen der natürlichen Deduktion einer Aussage $P$ und Termen
vom Typ $P$ im einfach getypten Lambda-Kalkül, und entsprechend für
reichere Typentheorien. In abhängig getypten Systemen (Idris,
Lean 4, Agda, Coq) ist diese Korrespondenz operational:
Typprüfung implementiert formale Verifikation über diese
Bijektion.

**Lawveres kategoriale Semantik** (CVE-L4): Für jedes logische
System $\mathcal{L}$ gibt es eine Kategorie $\mathsf{Syn}(\mathcal{L})$,
in der Herleitbarkeit $\Gamma \vdash \varphi$ der
Existenz von Morphismen $\Gamma \to \varphi$ entspricht. Ein Funktor
$F : \mathsf{Syn}(\mathcal{L}_1) \to \mathsf{Syn}(\mathcal{L}_2)$
transportiert Herleitungen kanonisch zwischen Systemen.

**Univalente Grundlagen (Woevodski)** (CVE-L4): In der Homotopie-Typentheorie
identifiziert das Univalenzaxiom $(A \simeq B) \simeq (A = B)$
äquivalente Typen mit gleichen Typen. Unter dieser
Identifikation werden Aussagen, Beweise und Programme zu
drei Projektionen eines Objekts; die strukturelle Kompatibilität der
drei CVE-Register wird durch die Univalenz garantiert.

CHL ist die **namensgebende und am weitesten entwickelte** Verankerung. Sie ist
**nicht** die einzig gültige. Andere Domänen haben ihre eigenen
Drei-Register in unterschiedlichen Formalisierungsstadien. Das Verum-Enum
`FormalAnchoring` macht dies explizit:

| Verankerung | Drei-Register | Formalisierungsstadium |
|---|---|---|
| **`CurryHowardLawvere`** | Logik ↔ Typen ↔ Kategorien | Am weitesten entwickelt; kanonisch für Mathematik/Software Engineering |
| **`AutomataTheory`** | Grammatiken ↔ Automaten ↔ Sprachen | Ausgereift, formalisierbar |
| **`ControlTheory`** | Zustandsgleichungen ↔ Übertragungsfunktionen ↔ Realisierungen | In klassischen Kontexten ausgereift |
| **`DistributedProtocols`** | Spezifikationen ↔ Ausführungsmodelle ↔ beobachtbare Spuren | Aktive Forschung |
| **`FunctionalSystems`** | Afferente Synthese ↔ Handlungsprogramm ↔ Ergebnisakzeptor | Verhaltensbiologie, kognitive Physiologie |
| **`InstitutionalDesign`** | Normative Struktur ↔ Entscheidungsverfahren ↔ stabilisierte Praktiken | Soziale Institutionen |
| **`CustomAnchoring(name)`** | benutzerregistriert | Offener Katalog |

CHL ist der Namensgeber, **nicht** die einzig gültige Verankerung. CVE gilt
in zwei Regimen: **methodologisches CVE** (vor formaler Verankerung in
einer Domäne) und **verankert-formales CVE** (danach). Ein `[T]`-Theorem-Cog
unter einer Nicht-CHL-Fundierung (`CustomFoundation`) ohne deklariertes
`FormalAnchoring` (`core/architecture/types.vr::FormalAnchoring`)
löst [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
aus (`Error` im strikten Modus, sonst `Warning`; Prädikat
`check_anchoring_overextension` in
`crates/verum_kernel/src/arch_anti_pattern.rs`):
Das Artefakt erbt stillschweigend eine CHL-Semantik, die es nicht erfüllt.

Die formale Verankerung behauptet **nicht**, CVE gelte nur dort, wo
CHL direkt ableitbar ist. Das CVE-Prinzip gilt **vor**
und **nach** der Etablierung einer vollständigen formalen Verankerung in einer
Domäne. *Davor* — als methodologische Disziplin mit
domänenspezifischen C/V/E-Kriterien. *Danach* — als formales Theorem
über den dreifachen Abschluss, mit Toolchain-Invarianz-Garantien
analog zur Yoneda-Invarianz in der Kategorientheorie.
Die Unterscheidung beider Regime ist wesentlich: Das CHL-Paradigma
darf nicht auf Domänen extrapoliert werden, in denen die
entsprechende Formalisierung noch nicht aufgebaut wurde.

### 4.3 Audit-Terminierung durch deklarierten Zweck (Purpose) {#purpose-disclosure}

Ein naives CVE-Audit besitzt kein eingebautes Terminierungskriterium: Jede
Prüfung kann eine Verfeinerung zutage fördern, und das Audit driftet in
endloses Feinschleifen ab. Die Entscheidungsregel (ergänzen / herabstufen /
löschen; siehe [seven-configurations §10](./seven-configurations.md#deciding-rule))
beantwortet *was mit einem mangelhaften Artefakt zu tun ist*, aber nicht *wann
das Audit abgeschlossen ist*. Ohne explizites Terminierungskriterium
läuft das Audit endlos in der Schleife — jede Prüfung findet eine
Verfeinerung, das Artefakt „verbessert“ sich, schließt aber niemals als
reif ab, und Audit-Ressourcen verbrennen in dauerndem Nachpolieren. Dies
ist eine Form stillen Verfalls: Das Audit scheint zu arbeiten,
terminiert aber nie.

Das Audit schließt relativ zum **deklarierten Zweck** jedes
Artefakts ab: der Rolle, für die es gebaut wird, mit expliziten
Schwellenwerten auf jeder der drei Achsen. Die Deklaration wird
**vor** Arbeitsbeginn festgelegt:

- welches **Niveau der Achse C** genügt (vollständiger konstruktiver
  Zeuge / Konstruktionsschema mit typisierten Parametern /
  Referenzimplementierung in einer beschränkten Domäne);
- welche **Tiefe der Achse V** erforderlich ist (vollständige formale
  Verifikation / Typprüfung plus Testbatterie mit ausgewiesener
  Abdeckung / Bestehen einer benannten Zertifizierung);
- welche **Form der Achse E** erreicht werden muss (strukturelle
  Bereitschaft für den Einsatz in jeder Umgebung der deklarierten
  Klasse / Bereitschaft in einer spezifischen Umgebung / funktorielle
  Repräsentation in einer Kategorie).

Der Verum-seitige Record `Purpose` und die Schwellenwert-Enums
(`CveThresholdK`, `CveThresholdV`, `CveThresholdE`) in
`core/architecture/types.vr` (gespiegelt in
`crates/verum_kernel/src/arch.rs`) zählen die Stufen pro Achse auf:

```verum
public type Purpose is {
    role: Text,
    k_min: CveThresholdK,  // FullWitness | TypedSchema | ReferenceImplBounded
    v_min: CveThresholdV,  // FullFormalProof | TypecheckPlusTests | NamedCertification
    e_min: CveThresholdE,  // StructurallyReady | DeployedInOneEnv | FunctorialOnly
};
```

Wenn die Konfiguration die Schwellenwerte erfüllt, schließt das Audit —
**es wird keine weitere Maßnahme ergriffen**, das Artefakt ist für seine
deklarierte Rolle korrekt. Ohne deklarierten Zweck löst
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
(Prädikat `check_boundless_audit` in
`crates/verum_kernel/src/arch_anti_pattern.rs`) mit Schweregrad `Error`
bei jedem Cog mit `strict: true` aus: Das Audit wird zur endlosen Dauerkritik
statt zu einem terminierenden Verfahren.

Terminierung durch deklarierten Zweck ist keine Abschwächung der
Strenge — sie ist die tragende Unterscheidung zwischen **zielgerichtetem
Audit** und **endlosem Feinschleifen**, das für Turing-vollständige
Systeme durch den Satz von Rice und für trainierte Modelle
durch die natürliche Opazität hochdimensionaler Gewichte ausgeschlossen ist.

#### Vier Funktionen jeder Audit-Runde {#four-functions-of-every-audit-round}

Jede vollständige Audit-Runde führt vier operational unterschiedliche
Funktionen aus:

1. **Differenzieren** — bestimmen, auf welcher Achse das Artefakt
   geschlossen ist und auf welcher nicht.
2. **Zielsteuern** — die beobachtete Konfiguration mit den
   deklarierten Schwellenwerten vergleichen.
3. **Übersetzen** — beobachtete Mängel in eine der
   drei Entscheidungsmaßnahmen umwandeln:
   [ergänzen, herabstufen, löschen](./seven-configurations.md#deciding-rule).
4. **Terminieren** — auf Basis des Vergleichs „Audit abgeschlossen“ oder
   „eine weitere Runde erforderlich“ ausgeben.

Die ersten drei arbeiten in jeder Runde; die vierte bestimmt,
ob es eine nächste Runde gibt. Ohne explizite Terminierungsfunktion
laufen die ersten drei im Leerlauf. Ein CVE-Audit, das nicht
zu „abgeschlossen“ oder „unvollständig, folgende Maßnahme ist
erforderlich“ gelangt, ist kein Audit, sondern **endlose Dauerkritik**.

#### Die vierte Entscheidung — unverändert bewahren {#the-fourth-resolution-preserve-unchanged}

Die Entscheidungsregel (gespiegelt in
[seven-configurations](./seven-configurations.md#deciding-rule))
wendet die drei Maßnahmen an, wenn die Konfiguration die deklarierten
Schwellenwerte **nicht erreicht**. Wenn die Konfiguration sie **erreicht**,
greift keine der drei Maßnahmen: Das Artefakt wird
in seiner aktuellen Form bewahrt, und das Audit schließt. Diese
vierte Entscheidung — **Bewahrung ohne Änderung** — ist das
normale Ergebnis eines erfolgreichen Audits; sie wird nicht als
separate Maßnahme aufgeführt, weil sie die *Nicht-Anwendung* der
drei ist, keine vierte Alternative.

### 4.4 Stabilität unter Werkzeug-Evolution {#tool-stability}

CVE überdauert Generationen von Werkzeugwechseln durch drei
ineinandergreifende Schutzmechanismen:

1. **Werkzeug-Invarianz pro Achse.**
   - **Achse C** ist an kein bestimmtes konstruktives
     Paradigma gebunden. BHK, Martin-Löf-Typentheorie, kubische Typentheorie,
     jedes künftige konstruktive Paradigma — alle erfüllen
     die Forderung nach einem expliziten konstruktiven Zeugen.
   - **Achse V** ist an kein bestimmtes Verifikationssystem
     gebunden. Lean, Coq, Agda, Isabelle, Test-Frameworks,
     Zertifizierungsverfahren oder ihre Nachfolger liefern alle
     mechanische Prüfbarkeit.
   - **Achse E** ist an kein bestimmtes Berechnungsmodell
     gebunden. Turing-Maschine, Lambda-Kalkül, monadisch
     strukturierte Programme, homotopische Berechnung, neuronale
     Architekturen, einsetzbare Protokolle, Gesetze — jedes
     liefert eine ausführbare Repräsentation in seiner Domäne.

   Wenn sich die Toolchain ändert, **verankert sich CVE neu** auf den neuen
   Instrumenten. Das architektonische Prinzip ist nicht an
   konkrete Implementierungen gebunden.

2. **Yoneda-Invarianz universeller Definitionen.** Konzepte, die
   über universelle Eigenschaften definiert sind, transportieren kanonisch
   zwischen Kategorien — dies ist der zweite Schutzmechanismus. Das Umbenennen
   des kategorialen Apparats verliert nicht die Bedeutung
   universeller Charakterisierungen.

3. **Stratifizierungs-Metasicherung.** Auf Ebene CVE-L1 (Metasprache)
   stratifiziert sich jeder Raum formaler Systeme, der reich genug ist, um
   primitiv-rekursive Arithmetik zu kodieren, nach Formalisierungsstärke:
   effektive Systeme, Grundlagen hinreichender
   Vollständigkeit, Klassifikatoren, maximale Klassifikatoren, eine hypothetische
   absolute Klasse. Bestehende
   No-Go-Theoreme (Gödel, Tarski, Lawvere und deren
   Verallgemeinerungen) zeigen: Die obere absolute Klasse ist leer.
   Diese Schichten-Invarianz übersteht Wechsel konkreter
   Formalismen — nur das System innerhalb einer Schicht ändert sich.

Die Gesamtwirkung der drei Schutzmechanismen ist, dass ein Korpus, der
CVE-geschlossen aufgebaut wurde, Generationen von Toolchain-Wechseln
ohne Inhaltsverlust übersteht. Ein **nicht** CVE-geschlossen aufgebauter Korpus
übersteht die instrumentelle Evolution nicht; ein CVE-geschlossen aufgebauter
hingegen schon. Dies ist der tragende Grund, CVE als
architektonisches Prinzip zu wählen.

## 5. CVE und die sieben Schichten {#5-cve-and-the-seven-layers}

CVE ist geschichtet. Dieselben drei Fragen liefern unterschiedliche Antworten,
je nachdem, ob sie auf der *Objekt*-Ebene, der *Meta*-Ebene oder der
*Meta-Meta*-Ebene gestellt werden. Verum verwendet eine siebenschichtige Stratifizierung:

| Schicht | Gegenstand | Beispielhafte Fragestellung |
|---|---|---|
| **L0** | Das Objekt — Code, Wert, Theoremaussage | „Ist `add(2, 3) = 5` C-V-E?“ |
| **L1** | Der Beweis — der Beweisterm oder das Zertifikat | „Ist der Beweis von `add(2, 3) = 5` C-V-E?“ |
| **L2** | Die Beweismethode — die Taktik / Strategie / Verifikations-Engine | „Ist die verwendete *Taktik* C-V-E?“ |
| **L3** | Die Grundlage der Beweismethode — die Metatheorie | „Ist ZFC + 2-inacc C-V-E?“ |
| **L4** | Die architektonische Form, die den Beweis trägt | „Ist das `Shape` des Cogs C-V-E?“ |
| **L5** | Die Kommunikation des Beweises an einen Leser | „Ist der Audit-Bericht C-V-E?“ |
| **L6** | Der Rahmen selbst — CVE angewendet auf CVE | „Ist CVE C-V-E?“ |

Jedes Audit-Gate zielt auf eine bestimmte Schicht, und `verum audit --bundle`
zeichnet aktuelle Gate-Ausführungsergebnisse unter einer frischen Lauf-ID auf
(`l4_load_bearing: false`, `proof_status: "no_bound_proof_evidence"`). Das
Entladen einer Verpflichtung auf einer gegebenen Schicht erfordert die exakten
Belege für diese Schicht, statt sie aus einer Bundle-Zusammenfassung abzuleiten.

Die vollständige Diskussion findet sich in [Sieben Schichten](./seven-layers.md). Eine
begleitende Erörterung der **L6-Registerverbote** — der
spezifischen antiphilosophischen Fallen, die L6 untersagt — steht in
[Artikulationshygiene](./articulation-hygiene.md).

## 6. Warum dies beim Code-Review wichtig ist {#6-why-this-matters-in-code-review}

Angenommen, Sie prüfen einen PR. Der PR fügt eine Funktion hinzu, die
in ein Modul aufruft, das mit `Lifecycle.Hypothesis(ConfidenceLevel.High)` markiert ist. Die prüfende Person
stellt die drei CVE-Fragen:

- C: Hat die Hypothese einen Konstruktor? — normalerweise nein, das macht
  sie ja gerade zu einer Hypothese.
- V: Gibt es eine Prüfung? — normalerweise nein.
- E: Wird sie ausgeführt? — normalerweise nein.

Der PR zitiert somit `[H]` aus einem Kontext heraus, von dem der Funktionstyp
behauptet, er sei mindestens `[C]`.
[`AP-009 LifecycleRegression`](../anti-patterns/classical.md#ap-009) von ATS-V
erkennt dieses Muster statisch und weist den Build zurück. Die prüfende Person
muss sich nicht *merken*, dass `Hypothesis` im Lebenszyklus-Poset unter
`Conditional` liegt; die Architekturphase übernimmt das automatisch.

Dies ist der praktische Nutzen von CVE: Jede Code-Review-Frage,
die zuvor informelles Erfahrungswissen erforderte, wird zu einer stabilen RFC-Diagnose
mit einem einzigen kanonischen Namen.

## 7. CVE ist nicht Verum-spezifisch {#7-cve-is-not-verum-specific}

Die drei Achsen C / V / E sind eine *Metadisziplin*. Sie gelten für:

- **Mathematik** — ein konstruktiver Beweis eines klassischen Theorems
  ist C-positiv; ein nicht-konstruktiver Existenzbeweis ist C-abwesend.
- **Software Engineering** — ein „TODO“-Kommentar ist C-abwesend /
  V-abwesend / E-abwesend (kanonisch `[I]`); ein Property-Test, der
  1000 zufällige Eingaben besteht, ist C-partiell / V-partiell / E-positiv.
- **Dokumentation** — ein akzeptiertes Postulat, gestützt auf ein externes
  Zitat, ist C-vorhanden / V-extern / E-vorhanden (kanonisch `[P]`).
- **Architekturdesign** — ein handgezeichnetes Diagramm ist C-partiell /
  V-abwesend / E-abwesend; eine ATS-V-`Shape`-Annotation ist C-positiv /
  V-positiv (der Architekturprüfer ist das Entscheidungsverfahren) /
  E-trivial (Definitionen werden nicht ausgeführt).

Der Beitrag von Verum liegt nicht im Rahmenwerk — das Rahmenwerk ist älter
als Verum —, sondern in der *Mechanisierung* des Rahmenwerks: Der CVE-Status
jedes Artefakts wird vom Compiler berechnet, durch die Werkzeuge
sichtbar gemacht und ist in den Architekturprüfungen tragend.

### 7.1 Abstammungsgrenze {#lineage-boundary}

Verums CVE erbt fünf formale Linien aus der **westlichen
mathematisch-ingenieurwissenschaftlichen Tradition** der Grundlagenforschung und
Systemgestaltung — jener Linie, in der CHL (siehe §4.2 oben) am weitesten entwickelt ist
und Ingenieurdisziplinen das Niveau internationaler
Standards mit explizitem Vertragsdesign erreichen.

| Linie | Abgedeckte Achse | Beitrag |
|---|---|---|
| **Hilbert-Programm** | V | forderte vollständige Verifizierbarkeit der Mathematik durch Reduktion auf ein endliches formales Regelwerk; durch Gödels Unvollständigkeit erschüttert, aber der methodologische Beitrag — explizite Verifikation — wurde zum Standard jedes reifen formalen Systems |
| **Brouwer–Bishop-Konstruktivismus** | C | forderte konstruktive Zeugen für jede Existenzaussage; CVE erbt den Vorrang konstruktiver Bezeugung, verlangt ihn aber nicht exklusiv (klassische Schritte sind unter expliziter Statusmarkierung zulässig) |
| **Curry–Howard-Korrespondenz** | C ↔ V | erstes systematisches Beispiel für einen Zwei-Achsen-Abschluss; Grundlage abhängig getypter Systeme (Idris, Lean 4, Agda) |
| **Lawveres kategoriale Semantik** | V ↔ E | zweite Brücke: Jedes logische System besitzt eine kategoriale Semantik; systematische Nutzung des kategorialen Apparats für ausführbare Repräsentation |
| **Univalente Grundlagen (Woevodski)** | C ↔ V ↔ E | erster systematischer dreifacher Abschluss in der Homotopie-Typentheorie; das Univalenzaxiom garantiert die strukturelle Kompatibilität dreier Register im univalenten Kontext |

CVE erbt außerdem ingenieurwissenschaftliche Programme: **Hoare** (formale
Programmsemantik, Verträge, Invarianten — C und V in der Software);
**Alexanders Mustersprache (Pattern Language)** (proto-formale Realisierung aller
drei Achsen in der Architektur); **Systems Engineering**
(ISO/IEC/IEEE 15288, V-Modell, vertragsbasiertes Design — drei
Achsen auf der Ebene großer Systeme); **kryptographische Sicherheitsbeweise**
(Angreifermodell, formaler Beweis, Implementierungs-Audit —
drei Achsen in der Kryptographie). CVE ist die systematische
Verallgemeinerung all dieser Programme — ein Gesetz, das die
bewährten Praktiken formaler und ingenieurwissenschaftlicher Disziplinen erbt, keine
Doktrin und keine philosophische Position.

Die Wahl der westlichen mathematisch-ingenieurwissenschaftlichen Linie ist **nicht
neutral**: Es ist die Linie, in der CHL in moderner Form auskristallisiert ist
und Ingenieurdisziplinen das Niveau
internationaler Standards mit explizitem Vertragsdesign erreicht haben.
Die Abstammung ist eine *Feststellung gegenwärtiger formaler Reife*,
keine Präferenz.

Parallele Traditionen strenger Wissensarbeit existieren in anderen
kulturell-formalen Kontexten und bleiben offene Forschungsrichtungen:

- **Klassische indische Logik (Nyāya)** — formale Theorie des Schließens
  über fünfgliedrige Syllogistik, systematische Typologie von
  Denkfehlern, die *Pramāṇas* (Kriterien gültiger
  Erkenntnis).
- **Mittelalterliche islamische Methodologie (Kalām, Uṣūl al-fiqh)** —
  systematische Grundlagenarbeit, Hierarchie der Quellen, formalisiertes
  Verfahren zum Abgleich von Präzedenzfällen; reife Statustaxonomie
  parallel zum Sieben-Symbole-Schema.
- **Chinesische Rechtskodifikation** — systematische Gesetzbücher der Tang-/Song-/Ming-/Qing-Zeit
  mit explizitem Anwendungsverfahren, Präzedenzdisziplin
  und integrierten meta-administrativen Protokollen.
- **Buddhistische Begriffsanalyse** — das Mādhyamika-Tetralemma als
  formales Widerlegungsverfahren, Abhidharma-Dharma-Taxonomie,
  Epistemologie nach Dignāga–Dharmakīrti.
- **Antike und hellenistische Syllogistik** — peripatetische /
  stoische Logik, überliefert durch arabische und lateinische Kommentatoren;
  teilweise in die westliche Linie aufgenommen und teilweise
  als parallele Abstammungslinie bewahrt.

Diese Traditionen werden **nicht** als grundlegende Verankerungen zitiert,
weil ihre formalen Entsprechungen zu den K/V/E-Achsen
eigenständige systematische Arbeit erfordern, die in dieser
Dokumentation noch nicht abgeschlossen ist. Solche Entsprechungen herauszuarbeiten
ist eine offene Forschungsrichtung; CVE beansprucht keine westliche Exklusivität, und
parallele Verankerungen (gemäß §4.2) sind willkommen, sobald ihre Formalisierung
heranreift.

## 8. Wie man eine CVE-klassifizierte Codebasis liest {#8-how-to-read-a-cve-classified-codebase}

Jedes Verum-Cog deklariert sein `Shape.lifecycle` als eine der
[sieben kanonischen Glyphen](./seven-symbols.md). Ein Blick auf
`@arch_module(lifecycle: …)` verrät Ihnen den CVE-Status des Cogs auf einer
einzigen Schicht (L4 — die architektonische Form). Um das vollständige
Sieben-Schichten-Bild zu erhalten, prüfen Sie jede Verpflichtung und ihre Belege. Der Befehl
`verum audit --bundle` führt konfigurierte Gates aus und zeichnet aktuelle
Ausführungsergebnisse auf. Er erbringt keinen Sieben-Schichten-Beweis: `l4_load_bearing` ist false,
und ältere Gate-Dateien werden nicht als gebundene Belege importiert. Siehe das
[Audit-Protokoll](../audit-protocol.md) und
[Native Replay](../../tooling/native-proof-replay.md).

## 9. CVE in drei Sätzen {#9-cve-in-three-sentences}

Wenn diese Seite zu lang ist, folgt hier der Kern:

> Eine Behauptung ist in dem Maße real, wie sie **konstruktiv** ist
> (jemand kann einen Zeugen vorlegen), **verifizierbar** (ein Verfahren
> entscheidet über den Zeugen) und **ausführbar** (der Zeuge reduziert sich auf
> lauffähigen Code). Jedes Verum-Artefakt trägt einen von sieben
> kanonischen CVE-Status, der als Glyphe sichtbar gemacht wird und in
> den Architekturprüfungen durchgesetzt wird. Der CVE-Rahmen wird rekursiv auf sich selbst angewendet —
> er übersteht die Klassifikation durch sich selbst, was genau die Eigenschaft ist,
> die ihn eher zu einem Fundament als zu einer bloßen Konvention macht.

Für die technischen Mechanismen siehe
[Drei Achsen](./three-axes.md), [Sieben Konfigurationen](./seven-configurations.md),
[Sieben Symbole](./seven-symbols.md), [Sieben Schichten](./seven-layers.md),
[Artikulationshygiene](./articulation-hygiene.md). Wie
CVE an das `Lifecycle`-Primitiv von ATS-V angebunden wird, siehe
[primitives/lifecycle](../primitives/lifecycle.md).
