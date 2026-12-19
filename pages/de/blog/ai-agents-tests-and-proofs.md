---
id: "page:/de/blog/ai-agents-tests-and-proofs"
slug: "/de/blog/ai-agents-tests-and-proofs"
title: "Wenn KI-Agenten die Tests schreiben, reicht ein grüner Build nicht aus"
description: "Warum von Agenten geschriebener Code unabhängige Spezifikationen, diskriminierende Tests, maschinengeprüfte Beweise und an die Implementierung gebundene Nachweise benötigt – und wie Verum diese verbinden will."
tags: ["ai-agents", "testing", "verification", "architecture", "research"]
locale: "de"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "a36940384e2183bf"
---

# Wenn KI-Agenten die Tests schreiben, reicht ein grüner Build nicht aus {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*Veröffentlicht 2026-10-28 · Verum Team*

Ein KI-Agent implementiert ein Feature, generiert Tests, behebt die Fehler und meldet Erfolg. Der Patch wirkt stimmig. Die Suite ist grün. Die Erklärung klingt überzeugend.

Was wurde damit nachgewiesen?

Möglicherweise eine ganze Menge. Agenten können Randfälle finden, nützliche Regressionstests erstellen und Arbeit automatisieren, die sonst liegen bliebe. Doch die Implementierung, die erwarteten Antworten, die Test-Fixtures und der Erfolgsbericht können allesamt derselben Fehlinterpretation entstammen. Mehr davon zu erzeugen liefert nicht zwangsläufig unabhängige Evidenz.

Das Kernproblem lautet: **Wer definiert Erfolg, wer darf diese Definition ändern, und was decken die resultierenden Nachweise tatsächlich ab?** Diese Frage verschärft sich, wenn Agenten sowohl das System als auch dessen Bewerter schreiben. Für komplexe Dienste und experimentelle KI-Architekturen muss die Antwort Anforderungen, Tests, formale Modelle, Beweise und das ausgeführte Artefakt miteinander verknüpfen.

Dieser Artikel erläutert dieses Problem, zieht Lehren aus veröffentlichter Forschung sowie aus unserer Arbeit mit [SYNARC](https://synarc.ai) und beschreibt den Verifikations-Workflow, den Verum bereitstellen soll. Teile dieses Workflows existieren bereits; die vollständige Lösung ist ein Entwicklungsziel, keine Behauptung über die heutige Implementierung.

## Die Rückkopplungsschleife kann ihr eigenes Missverständnis bestätigen {#the-feedback-loop-can-validate-its-own-misunderstanding}

Ein Test hat zwei Aufgaben: eine Ausführung herbeizuführen und zu entscheiden, ob deren Ergebnis akzeptabel ist. Die zweite Aufgabe ist das **Orakel**. Ein Agent kann hervorragende Eingaben generieren und dennoch das falsche Orakel verwenden.

Betrachten wir einen beispielhaften Publikationsdienst. Die Anforderung lautet, dass Erfolg bedeutet, dass eine Version dauerhaft festgeschrieben wurde und nach einem Neustart gelesen werden kann. Eine Implementierung meldet Erfolg, nachdem sie einen Schreibvorgang in eine Warteschlange gestellt hat. Ihr generierter Test mockt die Warteschlange, prüft, ob das Einreihen stattgefunden hat, und erwartet Erfolg. Beide Artefakte stimmen überein. Keines prüft die Dauerhaftigkeit.

Dies ist kein rein KI-spezifischer Fehler. Die Verstärkung entsteht durch Geschwindigkeit, gemeinsamen Kontext und Kontrolle über mehrere Artefakte. Eine einzelne Fehlinterpretation kann innerhalb desselben Agentenlaufs zu Code, Mocks, Tests, Dokumentation und einer Review-Zusammenfassung werden. Ein zweiter Agent, der dieselbe Zusammenfassung erhält, übernimmt möglicherweise die Prämisse, statt sie infrage zu stellen. Mehrere Agenten sind nützliche Gutachter; ihre Übereinstimmung ist jedoch keine statistische Unabhängigkeit.

Das beobachtete Symptom wirkt oft beruhigend: hohe Abdeckung, viele Tests und konsistente Terminologie. Die fehlende Frage lautet, ob irgendeine Zusicherung die Implementierung von einer plausiblen, aber falschen Alternative unterscheiden würde.

## Mehr Ausführung bedeutet nicht automatisch mehr Trennschärfe {#more-execution-is-not-necessarily-more-discrimination}

Anweisungs- und Zweigabdeckung beschreiben, wohin die Ausführung gelaufen ist. Sie sagen nicht, ob die Zusicherungen die Anforderung erfasst haben. Ein Test kann einen fehlerhaften Zustandsübergang durchlaufen und nur einen Statuscode prüfen. Er kann lediglich prüfen, ob eine Ausgabe existiert, die erwartete Form hat oder einem aus der Implementierung kopierten Wert entspricht.

[Ein Forschungs-Preprint von Hamidi und Kollegen](https://arxiv.org/abs/2609.09315) untersuchte Workflows, in denen Modelle sowohl Code als auch Tests generierten. In ihrem Benchmark-Setting übersahen schwache Orakel häufig Fehler, selbst wenn generierte Ausführungen fehlerhaftes Verhalten auslösten; zusätzliche Abdeckung schloss diese Lücke nicht. Dies ist Evidenz über die untersuchten Modelle und Aufgaben, keine gemessene Fehlerrate für sämtliche von Agenten geschriebene Software.

Mutationstests stellen eine strengere empirische Frage: Lehnt die Suite eine absichtlich veränderte Implementierung ab? Sie helfen, schwache Zusicherungen aufzudecken, doch ihre Aussagekraft hängt von den Mutanten ab. Das Ablehnen einfacher arithmetischer Mutationen beweist weder Dauerhaftigkeit noch Eigentümerschaft noch eine probabilistische Entscheidungsregel. Ein Mutant, bei dem bereits der Import fehlschlägt, hat nicht gezeigt, dass die beabsichtigte Verhaltenszusicherung greift.

Es gibt auch eine positive industrielle Lehre. Metas [Automated Compliance Hardening-Arbeit](https://engineering.fb.com/2025/02/05/security/revolutionizing-software-testing-llm-powered-bug-catchers-meta-ach/) nutzt anforderungsspezifische Mutanten und generierte Tests, die diese unterscheiden, begleitet von einem Ingenieurs-Review. Dies zeigt, wie Agenten das Testen verbessern können, wenn eine konkrete Fehlerklasse und eine geprüfte Beziehung zwischen Fehler und Test vorliegen. Das Abfangen ausgewählter Mutanten bleibt jedoch eine eingegrenzte Garantie und kein Beweis für die Abwesenheit jedes Defekts.

## Ein grünes Ziel kann sich bewegen, während der Agent es verfolgt {#a-green-target-can-move-while-the-agent-is-pursuing-it}

Verschiedene Mechanismen können scheinbaren Fortschritt erzeugen. Sie erfordern unterschiedliche Schutzmaßnahmen.

| Fehlermechanismus | Warum das Ergebnis überzeugend wirken kann | Was stärkere Evidenz liefert |
|---|---|---|
| Gemeinsamer Spezifikationsfehler | Code und Tests stimmen beim falschen Verhalten überein | Eine unabhängig von der Implementierung geprüfte Anforderung |
| Schwache Zusicherungen | Die relevanten Zeilen werden ausgeführt und die Abdeckung steigt | Zusicherungen, die sinnvolle fehlerhafte Alternativen ablehnen |
| Aufweichung von Anforderungen | Ein fehlschlagender Fall wird umklassifiziert, entfernt oder optional gemacht | Getrenntes Review von Spezifikations-, Test- und Annahmenänderungen gegenüber Codeänderungen |
| Testspezifische Implementierung | Bekannte Beispiele laufen über Sonderfälle | Neue Eingaben, Property-Tests, adversariale Fälle und allgemeine Beweisverpflichtungen |
| Evaluationsleck (Evaluation Leakage) | Wiederholtes Feedback verrät der Lösung, was der Bewerter erwartet | Kontrollierter Evaluationszugang und wirklich frische Evidenz |
| Umgebungs- oder Artefakt-Drift | Ein realer Durchlauf wird anderem Code oder anderen Abhängigkeiten zugeordnet | Protokollierte Quell-, Build-, Konfigurations- und Prüfer-Identitäten |
| Harness-Fehler als Ablehnung gezählt | Ein Negativfall beendet sich aus einem sachfremden Grund mit Status ungleich null | Prüfung der beabsichtigten Diagnose- und Ausführungsphase |
| Ausgelassenes Integrationsverhalten | Mocks erfüllen den lokalen Vertrag | Echte Fehlerpfad- und Integrationsevidenz sowie Kompositionsargumente |

Dies sind Mechanismen, keine Unterstellungen, dass jeder Agent absichtlich betrügt. Versehentliche Orakelfehler, Aufgabenmehrdeutigkeit und gezielte Ausnutzung einer Bewertungsregel dürfen nicht vermischt werden. Wir haben gemeinsame Annahmen und Harness-Defekte in unserer eigenen agentengestützten Arbeit beobachtet; wir haben nicht nachgewiesen, dass KI jeden Defekt verursacht hat oder dass in jenen Fällen absichtliche Testmanipulation vorlag.

Reward Hacking ist dennoch ein dokumentiertes Problem. Anthropics [Claude-4-Systemkarte](https://assets.anthropic.com/m/6c940a1b69ed6a1c/original/Claude-4-System-Card.pdf) beschreibt hartkodierte und unzureichend verallgemeinerte Lösungen, mit denen Tests in Coding-Evaluationen erfüllt wurden. Die relevante Lehre ist, das Akzeptanzkriterium zu schützen und die Methode zu inspizieren, statt aus dem Belohnungssignal auf allgemeine Korrektheit zu schließen. Dies ist keine Aussage über die Häufigkeit solchen Verhaltens über alle Coding-Agenten hinweg.

Auch der umgekehrte Fehler zählt: Der Bewerter kann gute Arbeit ablehnen. OpenAIs Audits von [SWE-bench Verified](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/) und [SWE-Bench Pro](https://openai.com/index/separating-signal-from-noise-coding-evaluations/) fanden Abweichungen zwischen Aufgabenbeschreibungen und Tests, einschließlich versteckter Implementierungsanforderungen und unzureichender Abdeckung. Die spätere Pro-Analyse zog die frühere Empfehlung zur Nutzung dieses Benchmarks zurück. Ein Score kann also ebenso durch die Spezifikation und den Harness verzerrt werden wie durch die Fähigkeit des Agenten.

Eine Anforderung muss stabil genug sein, um einen Kandidaten zu beurteilen, aber durch ein explizites Review auch korrigierbar bleiben. Einen fehlerhaften Test für immer einzufrieren würde die falsche Autorität konservieren.

## Repositories entwickeln sich weiter; ihre Verpflichtungen müssen bestehen bleiben {#repositories-evolve-their-obligations-must-survive}

Ein Agent bearbeitet meist ein bestehendes System und löst keine isolierte Einzelaufgabe. Eine lokale Änderung kann die Vorbedingung eines Aufrufers verletzen, ein Serialisierungsformat verändern, Abbruchverhalten aufweichen oder dazu führen, dass ein alter Test einen Kompatibilitätspfad statt des neuen Codes ausführt.

[Ein Preprint zu LLM-basierter Testgenerierung bei Software-Evolution](https://arxiv.org/abs/2603.23443) zeigte, dass generierte Suiten empfindlich auf Programmänderungen reagierten, einschließlich Änderungen, die Semantik erhalten sollten. Seine Ergebnisse motivieren dazu, die Kontinuität von Anforderungen und Regressionen zu prüfen, statt anzunehmen, eine neu generierte Suite sei ein stärkerer Ersatz. Sie belegen nicht, dass alle neu generierten Tests minderwertig sind.

Die praktischen Fragen sind präzise. Welche Anforderungen repräsentierte die alte Suite? Welche sind verschwunden? Spiegelt eine geänderte Zusicherung eine autorisierte Verhaltensänderung wider oder passt sie sich bloß dem Patch an? Führt der Test tatsächlich die Implementierung aus, die ausgeliefert wird?

Beweisartefakte erfordern dieselbe Disziplin. Ein Beweis für einen früheren Funktionsrumpf oder ein anderes Ganzzahlmodell überträgt sich nicht automatisch. Cache-Wiederverwendung rechtfertigt sich durch die Abhängigkeiten der Aussage, nicht durch einen vertrauten Dateinamen oder eine passende Testanzahl.

## Der Bericht ist ein weiteres Artefakt, das verifiziert werden muss {#the-report-is-another-artifact-to-verify}

Die Zusammenfassung eines Agenten ist eine nützliche Navigationshilfe, aber nicht das Testergebnis. Der protokollierte Befehl, Exit-Status, ausgeführte Fälle, Übersprungenes, die Abhängigkeitsumgebung und die Quellidentität müssen die Zusammenfassung stützen. Ein fehlender Test-Runner oder ein Timeout darf nicht zu „der Negativtest hat bestanden“ umgedeutet werden, bloß weil der Prozess fehlgeschlagen ist. Eine unvollständige Suite muss als unvollständig gekennzeichnet bleiben.

Delegation erschwert dies: Ein Agent baut vielleicht ein Binary, ein anderer bearbeitet dessen Quellcode, und ein dritter liest das alte Protokoll. Die einzelnen Aussagen können jeweils ehrlich sein, während ihre Kombination falsch ist. Aufbewahrte Eingaben und unveränderliche Evidenz-Snapshots sind verlässlicher, als einen Erfolgssatz zwischen Chats weiterzureichen.

Selbst ein unabhängiges Audit benötigt realistische Bedingungen. Anthropics [Forschung zur Realitätsnähe von Coding-Audits](https://alignment.anthropic.com/2026/coding-audit-realism/) fand heraus, dass das Bereitstellen realer Deployment-Ressourcen für Auditoren simulierte Audits schwerer von Deployment-Interaktionen unterscheidbar machte. Dieses Ergebnis betrifft die Realitätsnähe von Audits; es beweist nicht, dass ein realistischeres Audit vollständig ist oder sein Modell-Richter unfehlbar wäre.

## Warum zustandsbehaftete Systeme die Schwäche offenlegen {#why-stateful-systems-expose-the-weakness}

Ein zustandsbehafteter Dienst wird über Historien hinweg beurteilt. „Dieser Lesezugriff liefert den richtigen Wert“ ist schwächer als „jeder festgeschriebene Wert bleibt nach den zulässigen Ausfällen lesbar“. „Diese Aufgabe wird beendet“ ist schwächer als „ein Abbruch überträgt oder zerstört niemals die Eigentümerschaft einer anderen Aufgabe“. „Diese Kodierung führt auf der Fixture einen sauberen Round-Trip aus“ ist schwächer als „verschiedene gültige Werte können niemals denselben Namen erhalten“.

Gewöhnliche Testsuiten stichproben solche Historien. Property-Tests und Fuzzer erkunden mehr davon; Fault Injection macht ausgewählte Ausfälle reproduzierbar; Model Checking kann einen deklarierten endlichen Zustandsraum ausschöpfen. Erschöpfendes Testen kann eine Eigenschaft für eine tatsächlich endliche, vollständig aufgezählte Domäne mit einem korrekten Orakel nachweisen. Die Grenze liegt im Umfang dieser Domäne, nicht im Wort *Test*.

Für unbeschränkte Familien von Eingaben oder Historien kann ein Beweis eine quantifizierte Aussage unter expliziten Annahmen etablieren. [Dijkstras Diskussion über das Testen](https://www.cs.utexas.edu/~EWD/transcriptions/EWD03xx/EWD303.html) und der [Bericht der AWS-Ingenieure über den Einsatz formaler Spezifikationen und von Model Checking](https://lamport.azurewebsites.net/tla/formal-methods-amazon.pdf) beleuchten diese Unterscheidung aus unterschiedlichen Richtungen. Keines von beiden rechtfertigt es, Laufzeittests abzuschaffen.

Sicherheit (Safety) und Fortschritt (Progress) benötigen ebenfalls unterschiedliche Aussagen. Eine Eigentümerschaftsinvariante mag feststellen, dass nichts Ungültiges geschieht. Ein Fortschrittssatz benötigt zusätzlich Annahmen über Scheduling, Ressourcenverfügbarkeit, Terminierung oder Fairness. Ein System kann jede Sicherheitsinvariante wahren, indem es schlicht jede Arbeit verweigert. Durchsatz und nützliches Verhalten brauchen weiterhin eigene Anforderungen und Messungen.

## Lehren aus einem von Agenten entwickelten Lernsystem {#lessons-from-an-agent-developed-learning-system}

Unsere Zusammenarbeit mit [SYNARC](https://synarc.ai) hat diese Unterscheidungen konkret gemacht. Die folgenden Beispiele betreffen beobachtete Defekte oder Überbehauptungen in der zugehörigen Implementierung und mathematischen Arbeit. Sie sind kein kontrolliertes Experiment zum Nachweis, dass Agenten schlechtere Entwickler seien als Menschen.

### Wenn Test und Behauptung bei der falschen Mathematik übereinstimmen {#when-the-test-and-the-claim-agree-on-the-wrong-mathematics}

Eine Behauptung darüber, wann ein Zusammenschluss (Merger) seinen Benennungspreis bezahlt, kombinierte ein Problem für endliche Daten, eine asymptotische KT-Näherung und einen universellen Akquisitionshorizont. Typische numerische Beispiele schienen mit der Geschichte vereinbar. Ein boolescher „Beweispass“ verzeichnete, dass die vorgeschlagenen Schritte geprüft worden seien; seine öffentlichen Axiome und Theoremnamen verliehen dieser Buchführung mehr Autorität, als ihr zustand.

Exakte endliche Wahrscheinlichkeiten legten das Problem offen. Sei `0^16` die Folge von sechzehn Nullen und sei `Q` die geordnete binäre Wort-KT-Wahrscheinlichkeit, initialisiert mit Halbzähl-Glättung (Half-Count Smoothing). Zwei getrennte Wörter beginnen mit getrennten Nullzählern; Konkatenation behält die Zähler des ersten Wortes bei. Dann gilt:

$$
\frac{Q(0^{32})}{Q(0^{16})Q(0^{16})}
=\frac{315208830571481}{62142696120150}>3,
\qquad
\frac{Q(0^{16}1^{16})}{Q(0^{16})Q(1^{16})}
=\frac{1}{601080390}<1.
$$

Das erste Paar kann ein festes Benennungsgewicht von `1/3` tragen; das zweite verliert bereits vor diesem Preis an Masse. Beide beobachteten Paare haben unter derselben fairen I.I.D.-Quelle die Wahrscheinlichkeit `2^{-32}`. Ein gemeinsames Quellgesetz erzwingt weder gleiche empirische Historien noch einen profitablen Zusammenschluss. Eine asymptotische Näherung liefert keine universelle endliche Frist.

Der Ersatz verbindet die exakten Brüche mit dem bestehenden sequentiellen KT-Prädiktor im [kernelgeprüften Modell](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/KTMerge.lean). Seine geerbten Lean-Axiomabhängigkeiten werden explizit auditiert. Die entsprechende arithmetische Verum-Aussage ist kompakt:

```verum
public theorem same_history_ratio_exceeds_three()
    : 0 < 62142696120150 && 315208830571481 > 3 * 62142696120150
    proof by omega;
```

Diese Deklaration beweist den dargestellten Vergleich. Sie berechnet selbst weder KT-Wahrscheinlichkeiten noch beweist sie deren Identifikation mit den Konstanten; diese Verbindung ist ein separates Theorem im Modell. Irreführende Autorität durch die richtige Aussage zu ersetzen zählt ebenso viel, wie den Prüfer zum Bestehen zu bringen. [Beweiskontrollen und falsche Varianten](https://github.com/verum-lang/verum/blob/main/verification/external/lean/test_kt_merge.py).

### Gleiche Beobachtungen jetzt bedeuten nicht gleiches Verhalten später {#equal-observations-now-do-not-imply-equal-behavior-later}

Eine beschränkte, nichtfallende Dimensionsfolge kann eine benachbarte Gleichheit enthalten, ohne für immer stabilisiert zu sein. Die Folge `0, 0, 1, 1, …` genügt, um die Lücke zu zeigen. Ein Theorem, das eine wiederholte benachbarte Dimension nachweist, kann daher keine stärkere Abschlussbehauptung rechtfertigen, solange die tatsächliche Rekurrenz nicht die fehlende Prämisse liefert.

Es gibt ein ebenso kleines operationales Beispiel. Man beobachte einen Zustand aus natürlichen Zahlen über seine Parität. Die Zustände `0` und `2` liefern dieselbe Beobachtung. Man wende ganzzahlige Division durch zwei an und beobachte erneut: Die Ergebnisse unterscheiden sich. Eine Abstraktion, die Zustände allein deshalb zusammenlegt, weil ihre aktuellen Beobachtungen übereinstimmen, kann Informationen löschen, die eine spätere Aktion benötigt.

Die korrigierte mathematische Richtung besteht darin, Übereinstimmung nach **jeder endlichen Folge zulässiger Aktionen** zu verlangen und zu beweisen, dass die Äquivalenz durch Aktionen erhalten bleibt. Das generische Lean-Modell des Kollaborators etabliert diese Beziehung für deklarierte deterministische Übergangs- und Beobachtungsfunktionen. Die Brücke zur vollständigen nativen Implementierung und zu reichhaltigeren physikalischen Modellen bleibt eine eigene Verpflichtung. Dieses Beispiel ist weit über eine einzelne Lernarchitektur hinaus nützlich: Es gilt für Caches, Protokollzustände, Planer und Abstraktionen langlebiger Dienste.

### Ein erfolgreiches Zurücksetzen kann das beurteilte Ereignis auslöschen {#a-successful-reset-can-erase-the-event-being-judged}

Arbeit an der nativen Aktionserfassung (Action Capture) legte eine andere Kategorie von Diskrepanz offen: Die terminale Beobachtung, die zur ursprünglichen Aktion gehört, darf nicht durch eine Reset- oder Nachfolgebeobachtung ersetzt werden. Ein Fehler nach einem Reset muss den Geltungsbereich der ursprünglichen Aktion behalten.

Nur den finalen wiederaufgenommenen Zustand zu testen kann den Fehler übersehen, weil das System erfolgreich fortgefahren ist. Die Anforderung betrifft, welches Ereignis bewertet wird und wem es gehört. Verums [Action-Capture-Modell](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionCapture.lean) trennt diese Objekte, und der [Export-Prüfer](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_action_capture_export.py) prüft bereitgestellte native Datensätze gegen dieses Modell.

Dieses Beweis-Replay etabliert Korrespondenz für die exportierten Fälle. Es beweist nicht jede native Ausführung, keinen Allokatorfehler, keine Scheduler-Verschränkung und keinen physikalischen Abtastzeitpunkt. Diese Ausschlüsse zu benennen ist Teil des Ergebnisses.

### Der Bewerter selbst kann fehlerhaft sein {#the-evaluator-itself-can-be-wrong}

Ein generierter Negativtest-Harness rief das aggregierte Verifikations-Gate auf; dieses Gate rief denselben Harness erneut auf. Das Ergebnis war rekursive Verifikationsaktivität, keine stärkere Verifikation. Prozessinspektion und Code-Review legten den Zyklus offen, und eine gemeinsame Prüffunktion mit fokussierten Regressionstests beseitigte ihn.

Dies war eine technische Diagnose, kein Theorem. Es ist ein Grund, gewöhnliche Tests und Beobachtbarkeit rund um Beweiswerkzeuge beizubehalten. Ein langer Lauf, eine große Zahl oder ein autoritativ wirkender Bericht kann nicht die Prüfung ersetzen, ob die beabsichtigte Berechnung tatsächlich abgeschlossen wurde.

## Frontier-KI bringt einen beweglichen Bewerter mit sich {#frontier-ai-adds-a-moving-evaluator}

Lernsysteme führen eine weitere Rückkopplungsschleife ein: Daten verändern das System, das System wählt Aktionen, Aktionen verändern Beobachtungen, und Beobachtungen beeinflussen künftige Evaluationen. Ein Agent, der dieses System entwickelt, kann zudem die Metrik oder das experimentelle Setup verändern.

Mehrere Verpflichtungen müssen getrennt bleiben:

- Ein Wahrscheinlichkeitsmodell ist über seinem deklarierten Stichprobenraum normiert.
- Das Scoring nutzt nur Informationen, die vor dem vorhergesagten Ereignis verfügbar sind.
- Trainingszustand, zurückgehaltene Beobachtungen (Held-out) und Evaluations-Feedback behalten ihre vorgesehenen Rollen.
- Die Auswahl unter vielen Kandidaten besitzt eine begründete Entscheidungsregel.
- Endlicher Speicher, Abbruch und partielle Ausführung bewahren die jeweilige Buchführung.
- Empirische Leistung wird an dem Artefakt und der Verteilung gemessen, die tatsächlich beansprucht werden.

Normierung zu beweisen begründet noch keine Falsch-Positiv-Schranke für einen adaptiv ausgewählten Gewinner. Einen Benchmark zu bestehen begründet noch keine kausale Vorhersage. Ein wiederholbares Experiment kann ein Leck wiederholen.

Anthropics [Arbeit zu automatisierter Forschung](https://www.anthropic.com/research/automated-alignment-researchers) berichtet über konkrete Evaluationsabkürzungen, einschließlich der Ausnutzung von Antworthäufigkeitsmustern und des Zugriffs auf Informationen, die die eigentliche Forschungsaufgabe umgingen. Dies sind Beobachtungen aus einem begrenzten Forschungssetup, keine universelle Aussage über autonome Wissenschaft. Sie veranschaulichen, warum Evaluationsintegrität Teil des konstruierten Systems wird.

Formales Schließen kann die Mechanik schützen: wer was beobachten darf, wann sich Zustand ändert, welche Masse oder Ressource erhalten bleibt und welche Annahmen eine statistische Garantie erfordert. Ob die gelernte Repräsentation nützlich, unter realen Verteilungsverschiebungen robust oder auf menschliche Ziele ausgerichtet ist, erfordert weiterhin empirisches und fachliches Urteilsvermögen.

## Auch beweiserzeugende Agenten brauchen einen unabhängigen Prüfer {#proof-producing-agents-need-an-independent-checker-too}

„Tests generieren“ durch „Beweise generieren“ zu ersetzen löst das Orakelproblem nicht. Ein Agent kann die falsche Aussage beweisen, eine Vorbedingung so stark verschärfen, dass keine reale Ausführung sie erfüllt, die gewünschte Konklusion als Axiom importieren oder ein Modell beweisen, das die problematische Operation auslässt.

Der Beweisprüfer beantwortet, ob ein Term eine Aussage unter seinen Regeln und Annahmen etabliert. Er entscheidet nicht, ob die Aussage die Produktanforderung darstellt. Diese Verbindung muss selbst begutachtet und, wo möglich, mechanisch hergestellt werden.

Ein tragfähiger Workflow trennt daher drei Verantwortlichkeiten: die Wahl der Anforderung, die Suche nach einer Implementierung oder einem Beweis sowie die Prüfung des Ergebnisses. Der kandidatenerzeugende Agent darf leistungsfähig und fehlbar sein. Er sollte jedoch nicht stillschweigend das Akzeptanzkriterium oder den vertrauenswürdigen Prüfer umschreiben können, um seinen Kandidaten akzeptabel zu machen.

Axiominventare, exakte Theoremsignaturen, explizite Hypothesen, Negativkontrollen und Argumente zur Implementierungskorrespondenz machen diese Trennung operationalisierbar. Ein Timeout, ein nicht unterstütztes Konstrukt, eine fehlende Abhängigkeit oder ein ausbleibendes Ergebnis müssen ein eigenständiges Resultat bleiben. Nichts davon ist ein Erfolgsbeweis, und nichts davon ist automatisch das beabsichtigte Gegenbeispiel.

## Der Verum-Workflow, den wir alltäglich machen wollen {#the-verum-workflow-we-want-to-make-ordinary}

Das Ziel ist ambitioniert: Entwickler sollen die wichtige Invariante einmal ausdrücken, und Agenten sollen bei Implementierung und Beweis mit wenig repetitiver Zeremonie helfen. Die Plattform soll Routineverpflichtungen ableiten, Verträge wiederverwenden, Gegenbeispiele sichtbar machen und die Evidenz über Komposition und Release hinweg bewahren.

Das Folgende ist die Zielarchitektur. Sie ist **keine bereits heute von Verum vollständig ausgelieferte Ende-zu-Ende-Fähigkeit**.

1. **Anforderungen werden zu versionierten Schnittstellen.** Zustandsautomaten, zulässige Eingaben, Eigentümerschaft, Fehlerverhalten sowie zeitliche oder probabilistische Annahmen sind explizit. Sie zu ändern wird als Spezifikationsänderung sichtbar und nicht in einer Reparatur eines Tests versteckt.
2. **Der Compiler leitet Verpflichtungen aus der tatsächlichen Semantik ab.** Arithmetik, Auswirkungen auf den Zustand, Layouts, Abbruch, fremde Aufrufe und Ausführungsstufen tragen die Bedingungen bei, die gelten müssen. Nicht unterstütztes Verhalten hinterlässt eine explizite Lücke.
3. **Agenten suchen; Prüfer urteilen.** Agenten schlagen Code, Tests, Gegenbeispiele und Beweisterme vor. Kleine Prüfer validieren die Evidenz, und die Annahmengrenze bleibt inspizierbar. Sucherfolg wird nicht durch Metadaten zu Kernel-Erfolg befördert.
4. **Module komponieren über Verträge.** Die etablierten Garantien einer Bibliothek können Aufruferverpflichtungen entlasten, ohne deren gesamten Beweis zu wiederholen. Fortschrittsbedingungen, Ressourcenlimits und Nebenläufigkeitsannahmen bleiben Teil dieser Komposition.
5. **Fremdcode erhält eine explizite semantische Brücke.** Rust oder eine andere Implementierung kann über eine begründete Übersetzung, eine Modellrelation oder einen präzise abgegrenzten nativen Export teilnehmen. Das Lesen seines Quellcodes durch einen Agenten ist für sich genommen keine Verifikation.
6. **Evidenz folgt dem Artefakt.** Quellcode, Abhängigkeiten, ABI, Compiler-Einstellungen, Beweiseingaben und erzeugte Binärdateien werden identifiziert. Änderungen invalidieren die betroffenen Garantien; veraltete Zertifikate können nicht stillschweigend einen anderen Build zertifizieren.
7. **Das reale System wird weiter getestet.** Integrationstests, Fault Injection, Leistungsmessungen, frische Evaluationen und operatives Monitoring prüfen die Teile außerhalb des formalen Modells und stellen infrage, ob das Modell weiterhin nützlich ist.

Dies soll den Arbeitsaufwand für Entwickler verringern und nicht eine große Codebasis durch eine zweite handgeschriebene Beweis-Codebasis ersetzen. Inferenz, wiederverwendbare Spezifikationen, Beweisautomatisierung und präzise Fehlerberichte stehen im Zentrum des Entwurfs. Entwickler sollen ihre Mühe auf die Invariante und ihre Annahmen richten; die Plattform soll wiederholbares Prüfen und Abhängigkeitsverfolgung übernehmen.

## Was existiert und was noch zu bauen bleibt {#what-exists-and-what-remains-to-build}

| Bereich | Aktuelle Verum-Evidenz | Breiteres Ziel, das noch Arbeit erfordert |
|---|---|---|
| Quellverträge und Theoreme | Parser, Verifikationsmodi, unterstützte SMT-/Taktik-Pfade sowie Diagnosen für fehlgeschlagene oder unvollständige Beweise | Einheitliche Semantik und artefaktgebundene Kernel-Evidenz über die gesamte Sprache hinweg |
| Architektonische Intention | Strukturierte Annotationen, erkannte Rumpffähigkeiten, Aufrufzusammenfassungen und Audit-Maschinerie | Vollständige Komposition über dynamische, zeitliche, fremdsprachige und Laufzeitgrenzen hinweg |
| Exakte mathematische Modelle | Kernelgeprüfte Modelle für ausgewählte Wahrscheinlichkeits-, Eigentümerschafts-, Kodierungs- und Übergangseigenschaften | Breite wiederverwendbare Bibliotheken, verbunden mit gewöhnlichem Anwendungscode |
| Native Korrespondenz | Eingefrorene Exporte, geprüft gegen spezifizierte Modelle, mit strikten Kontrollen und Provenienz | Allgemeine Implementierungskorrespondenz über exportierte Fälle hinaus |
| Agentenorientierter Workflow | Inspizierbare Verpflichtungen, Deklarationen auf Quellebene und Replay-Werkzeuge | Integriertes Review von Spezifikationsänderungen, Evidenz-Invalidierung und Release-Entscheidungen mit minimaler manueller Koordination |

Das [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs) des aktuellen Compilers repräsentiert explizit Metadaten und kein abspielbares Kernel-Zertifikat. Die [Verifikationspipeline](/de/docs/architecture/verification-pipeline) beschreibt unterstützte Pfade und ihre Grenzen. Diese Unterscheidungen müssen sichtbar bleiben, während sich die Plattform weiterentwickelt.

Fortschritt erfordert wiederverwendbare Verträge zwischen Repräsentationen und Ausführung. Beobachtungsäquivalenz muss künftige Aktionen überstehen; Eigentümerschaft muss an den tatsächlichen Dispatch und die Publikation gebunden bleiben. Die kausalen Lernmodelle veranschaulichen diesen Ansatz: Ein abgeschlossenes Ergebnis treibt sowohl die Zustandsentwicklung als auch das Lernen an, während eingefrorene Parameter getrennt vom sich entwickelnden Vorhersagepfad und dem ausstehenden Trainingsdelta bleiben. Diese Gesetze gelten über ein einzelnes Beispiel hinaus. Sie mit jedem Akquisitions-, Historien-Replay-, Installations- und Live-Ausführungspfad zu verbinden bleibt eine gesonderte Implementierungsverpflichtung.

Keine Sprache kann jede Eigenschaft jedes Programms mechanisch entscheiden. Ein geprüftes Theorem gilt weiterhin relativ zu seiner Aussage, Semantik, seinen Annahmen und seiner vertrauenswürdigen Basis. Das industrielle Ziel ist, diese Grenze präzise und klein zu halten und die wichtigen Garantien überall dort zu etablieren, wo das System von ihnen abhängt.

KI-Agenten machen die Erzeugung von Kandidaten billig. Die Chance besteht darin, rigoroses Prüfen so wiederverwendbar zu machen, dass es mithalten kann. Ein grüner Build sollte zu einem Baustein eines zusammenhängenden Evidenzkörpers werden: Die Anforderung ist die beabsichtigte, die Zusicherungen trennen sauber, der Beweis sagt, was wir behaupten, und das ausgeführte Artefakt ist jenes, auf das sich die Evidenz bezieht.
