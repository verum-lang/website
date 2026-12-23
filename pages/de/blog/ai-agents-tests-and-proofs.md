---
id: "page:/de/blog/ai-agents-tests-and-proofs"
slug: "/de/blog/ai-agents-tests-and-proofs"
title: "KI-Agenten, acht richtige Antworten und ein verletzter Vertrag"
description: "Wie prüft man eine Änderung eines KI-Agenten in Verum, wenn alle Ergebnisse stimmen? Wir verfolgen einen Aufruf, prüfen seine Vorbedingung und kontrollieren den Beweis."
publishedAt: "2026-10-28"
authors: ["Verum Team"]
tags: ["ai-agents", "testing", "verification", "architecture", "research"]
locale: "de"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "8f6db5bc9710b8e0"
---

# KI-Agenten, acht richtige Antworten und ein verletzter Vertrag {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Verum-Entwicklerblog](/de/blog) · 3 / 3 · *Veröffentlicht 2026-10-28 · Verum Team*

Geben Sie einem Programmieragenten eine Funktion mit drei booleschen Parametern und lassen Sie ihn jede Kombination testen. Er kann eine vollständige Wahrheitstabelle aufstellen, jede Zelle mit einer unabhängig geschriebenen Spezifikation abgleichen und trotzdem einen Fehler übersehen.

Probieren Sie es an [einem kleinen Beispiel in Verum](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) aus. Was sollte der Agent **zusätzlich zum Rückgabewert** aufzeichnen?

## Was in einer fehlerfreien Wahrheitstabelle fehlt {#the-feedback-loop-can-validate-its-own-misunderstanding}

Die Funktion `publish(ready, requested, accepted)` soll genau dann wahr zurückgeben, wenn alle drei Argumente wahr sind. Gilt `ready && requested`, ruft sie `checked_finish(ready, accepted)` auf. Andernfalls gibt sie falsch zurück. Die Hilfsfunktion ruft ihrerseits `finish` auf. Deren Rumpf berechnet `ready && accepted`. Beide Hilfsfunktionen setzen voraus, dass `ready` wahr ist.

Nun vereinfacht jemand die Verzweigungsbedingung zu `requested` und begründet das damit, dass `finish` ohnehin prüfe, ob alles bereit ist. Rechnen Sie die booleschen Ausdrücke auf dem Papier durch. Für jeden Rückgabewert stimmt die Begründung. Allerdings lässt die Änderung auch einen Aufruf außerhalb des vereinbarten Definitionsbereichs zu.

## Eine Bedingung ändern und den Aufruf verfolgen {#more-execution-is-not-necessarily-more-discrimination}

```diff
-    if ready && requested {
+    if requested {
```

Betrachten wir `(false, true, true)`. Die ursprüngliche Fassung gibt sofort falsch zurück. Die geänderte ruft `checked_finish(false, true)` auf. Wertet man die Funktionsrümpfe als boolesche Formeln aus, erhält man weiterhin falsch. Eine Ausführung mit aktiver Prüfung der Vorbedingungen kann bereits am Aufruf abbrechen.

Bitten Sie den Agenten um einen Test, der diese Abläufe unterscheidet. Ein Ablaufprotokoll kann zeigen, ob die Hilfsfunktion ausgeführt wurde. Weiter reicht die Frage, ob jeder erreichbare Aufruf seine Vorbedingung erfüllt. Die [Tests zur erneuten Prüfung des Quelltexts](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite.rs) untersuchen in diesem Beispiel fünf Beweisverpflichtungen, jeweils einen Vertrag pro Funktion und eine Vorbedingung an jeder der beiden Aufrufstellen. Wer nur die Ausgaben durchgeht, übersieht den zweiten Teil.

## Wer darf das Abnahmekriterium ändern? {#a-green-target-can-move-while-the-agent-is-pursuing-it}

Der Agent könnte `requires ready` entfernen, damit die Prüfung erfolgreich verläuft. Dadurch erhalten alle Aufrufer ein neues Recht. Eine künftige Implementierung von `finish` könnte aber schon beim Öffnen einer Ressource voraussetzen, dass alles bereit ist. Wer den Vertrag verantwortet, sollte über die Erweiterung des Definitionsbereichs entscheiden und alle Implementierungen prüfen, die sich darauf stützen.

Wir lassen uns Änderungen am Vertrag gesondert zeigen. Wenige Zeilen darüber, was Aufrufer künftig tun dürfen, verraten oft mehr als eine Seite generierter Tests.

## Einen Fehler über mehrere Versionen hinweg reproduzierbar halten {#repositories-evolve-their-obligations-must-survive}

Bewahren Sie die ursprüngliche Eingabe auf und halten Sie fest, warum sie wichtig war. Wenn der Code der Hilfsfunktion beim Umbau direkt an die Aufrufstelle wandert, verliert eine Prüfung ihres Namens den Sinn. Die Regel „Erst veröffentlichen, wenn alles bereit ist“ könnte weiterhin gelten. Wer diese Formulierung wählt, muss zeigen, welche Operation tatsächlich veröffentlicht. Unser boolesches Beispiel speichert keine Daten und gibt keine Zusage zur Dauerhaftigkeit.

## Was den Bericht des Agenten stützt {#the-report-is-another-artifact-to-verify}

Bei einer Negativkontrolle zählt der genaue Ort der Ablehnung. Ein fehlender Import kann den Prozess mit einem Fehler beenden, bevor der Prüfer den Aufruf überhaupt erreicht. Halten Sie den genauen Quelltext, die ausgewählte Deklaration, die Werkzeugkennung, den Befehl, den Exitcode und die vollständige Antwort fest. Eine zweite Person sollte den Lauf wiederholen und dieselbe Beweisverpflichtung finden können.

## Was ein Neustart sichtbar macht {#why-stateful-systems-expose-the-weakness}

Angenommen, ein Dienst verspricht, dass eine bestätigte Version einen Neustart übersteht. Halten Sie den Schreibvorgang zwischen dem Einreihen des Auftrags und dem dauerhaften Speichern an. Bestätigt der Dienst die Version, stoppen Sie den Prozess, öffnen Sie den Speicher erneut und lesen Sie die Version anhand ihrer Kennung. Wer nur das erfolgreiche Einreihen prüft, übersieht einen Datenverlust. Selbst durch die Prüfung der Dauerhaftigkeit käme ein Dienst, der nie etwas bestätigt. Eine eigene Fortschrittsanforderung muss festlegen, wann ein funktionsfähiger Dienst dem Client eine Antwort schuldet.

## Was wir bei der Arbeit mit SYNARC gelernt haben {#lessons-from-an-agent-developed-learning-system}

In der Zusammenarbeit mit [SYNARC](https://synarc.ai) begegnete uns dieselbe Frage bei einem lernenden System. Drei kleine Beispiele zeigen, wie die Wahl der Beobachtung den Schluss beeinflusst.

### Wann lohnt es sich, zwei Verläufe zusammenzuführen? {#when-the-test-and-the-claim-agree-on-the-wrong-mathematics}

Der binäre Krichevsky-Trofimov-Prädiktor (KT) setzt den Zähler jedes Symbols anfangs auf ½. Mit `Q` bezeichnen wir die Wahrscheinlichkeit, die er einer geordneten Symbolfolge zuweist. Beim getrennten Codieren zweier Wörter beginnen die Zähler vor dem zweiten Wort wieder beim Anfangswert. Beim Zusammenführen bleiben die Häufigkeiten des ersten Wortes erhalten.

Bei einem festen Gewicht von einem Drittel lohnt sich die Zusammenführung, wenn die Wahrscheinlichkeit des verketteten Wortes geteilt durch das Produkt der Einzelwahrscheinlichkeiten größer als drei ist. Auf sechzehn Nullen folgen entweder weitere sechzehn Nullen oder sechzehn Einsen. Das [Lean-Modell](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/KTMerge.lean) leitet beide Quotienten aus dem sequenziellen Prädiktor ab.

$$
\frac{Q(0^{32})}{Q(0^{16})\,Q(0^{16})}
=\frac{315208830571481}{62142696120150}>3,
$$

$$
\frac{Q(0^{16}1^{16})}{Q(0^{16})\,Q(1^{16})}
=\frac{1}{601080390}<1.
$$

Bei unabhängigen Würfen einer fairen Münze hat jede der beiden vollständigen Folgen die Wahrscheinlichkeit `2⁻³²`. Die erste spielt die Kosten ein. Die zweite verliert schon vor Abzug der Kosten. Dieser Verlust bleibt für entgegengesetzte Serien jeder positiven Länge `n` bestehen. Nach `j` Einsen hat die Wahrscheinlichkeit der nächsten Eins in beiden Fällen denselben Zähler `j + 1/2`. Der Nenner beträgt nach dem Zusammenführen aber `n + j + 1` statt `j + 1`. Jeder Faktor ist kleiner. Eine gemeinsame Verteilung der Quelle garantiert somit keine feste Länge, ab der sich die Zusammenführung immer auszahlt.

Der Beweis, dass der erste Bruch größer als drei ist, klärt allein die Arithmetik. Den Bezug zum Prädiktor sichern [eigene Prüfungen und gezielt falsche Varianten](https://github.com/verum-lang/verum/blob/main/verification/external/lean/test_kt_merge.py) ab.

### Eine spätere Aktion trennt zwei gleiche Beobachtungen {#equal-observations-now-do-not-imply-equal-behavior-later}

Betrachten wir nur die Parität, erscheinen die Zustände 0 und 2 gleich. Wir teilen beide Zahlen ganzzahlig durch zwei und betrachten erneut die Parität. Jetzt ist eine Zahl gerade, die andere ungerade. Prüfen Sie vor dem Zusammenlegen von Zuständen, ob jede erlaubte Aktion die vorgeschlagene Äquivalenz erhält. Bei deterministischen Übergängen folgt daraus zusammen mit der Übereinstimmung der aktuellen Beobachtungen durch Induktion die Übereinstimmung entlang jeder endlichen Aktionsfolge.

### Ein Zurücksetzen kann das bewertete Ereignis löschen {#a-successful-reset-can-erase-the-event-being-judged}

Eine Aktion beendet eine Episode. Nach dem Zurücksetzen liegt die erste Beobachtung der nächsten Episode vor. Mit welcher Beobachtung sollte der Prädiktor für die ursprüngliche Aktion trainiert werden? Das [Modell zur Erfassung von Aktionen](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionCapture.lean) speichert beide in getrennten Feldern. Ein erfolgreicher Neustart kann eine fehlende Abschlussbeobachtung nicht ersetzen.

### Den Prüfer durch gezieltes Auslassen eines Eintrags testen {#the-evaluator-itself-can-be-wrong}

Der [Exportprüfer](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_action_capture_export.py) vergleicht die gelieferten Einträge mit dem Modell. Welche Einträge haben ihn erreicht? Lässt der Erzeuger eine gescheiterte Episode komplett weg, kann die Datei in sich stimmig bleiben. Vergleichen Sie den Export mit einem unabhängig geführten Protokoll der versandten Aktionen. Die Übereinstimmung aller gelieferten Fälle sagt über den fehlenden Fall nichts aus.

## Die Vorhersage vor Bekanntgabe des Ergebnisses festhalten {#frontier-ai-adds-a-moving-evaluator}

Speichern Sie bei einem adaptiven Prädiktor die Vorhersage und die zugehörige Zustandsversion, bevor Sie die nächste Beobachtung offenlegen. Bewerten Sie die gespeicherte Vorhersage und lassen Sie erst danach die Aktualisierung zu. Ändern Sie zur Kontrolle nur die künftige Beobachtung bei identischer Vorgeschichte und gleichen Zufallswerten. Ändert sich die frühere Vorhersage, untersuchen Sie, wie Informationen aus der Zukunft hineingelangt sind. Auch ein Datenleck kann für reproduzierbar gute Ergebnisse sorgen.

## Was ein Beweisprüfer feststellen kann {#proof-producing-agents-need-an-independent-checker-too}

Aus `x == 7` soll `x < 8` folgen. Ersetzen Sie die Folgerung durch `x == 8`. Die Belegung `x = 7` erfüllt die Voraussetzung und widerlegt die neue Aussage. Sie ist ein **Modell der Voraussetzung und der negierten Folgerung**. Ein Beweiszertifikat enthält eine Herleitung für ein bestimmtes Urteil. Ein Prüfer kann diese Herleitung unter den angegebenen Annahmen kontrollieren.

Machen Sie die Voraussetzung nun widersprüchlich. Beide Implikationen gelten, doch keine beschreibt einen möglichen Aufruf. Deshalb verlangen wir gesondert einen Zeugen, der die Vorbedingungen erfüllt.

## Eine reproduzierbare Aufgabe für den Agenten in Verum {#the-verum-workflow-we-want-to-make-ordinary}

Speichern Sie das verlinkte Beispiel als `contracted_transition.vr`. Sind `jq` und `verum-source-replay` über `PATH` erreichbar, führen Sie die folgenden Befehle im selben Verzeichnis aus. Anfrage und vollständige Antwort bleiben für die Prüfung erhalten.

```bash
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, diagnostic, obligations: .implementation.obligations}' report.json
```

1. Folgen Sie der [Anleitung zur nativen Beweisprüfung](/de/docs/tooling/native-proof-replay). Setzen Sie das vollständige Beispiel in das Feld `source` der JSON-Anfrage, wählen Sie `verum-source-finite/1` und tragen Sie `publish` unter `declaration` ein. Übergeben Sie die Anfrage über die Standardeingabe an `verum-source-replay --worker`. Bei uns stand im Feld `status` der JSON-Antwort `verified`, und `implementation.obligations` enthielt fünf Einträge. Prüfen Sie die Quelltextbereiche der Aufrufe.
2. Ändern Sie die Verzweigungsbedingung. **Der Prozess endete in beiden Fällen mit Exitcode 0.** Nach der Änderung lautete `status` allerdings `rejected`, `diagnostic.code` enthielt `type_mismatch` und `diagnostic.message` verwies auf die Beweisverpflichtung `BodyCall` in `publish`. Bei nicht unterstützter Syntax oder ausgeschöpftem Ressourcenbudget bleibt die Frage offen.
3. Wählen Sie `finish` und verwenden Sie `--check-requires`. Lesen Sie `implementation.requires_evidence.status` aus. Wir erhielten `inhabited` mit einem Zeugen, für den `ready = true` galt. Die [Tests des Prüfprozesses](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite_requires_worker.rs) zeigen auch eine bewiesene Implikation mit `a && !a` und dem Status `empty`. Fehlt die Vorbedingung, lautet das Ergebnis `unconditional`. Bei `inconclusive` bleibt die Erfüllbarkeit offen.
4. Prüfen Sie das Zertifikat unabhängig für die erwartete Aussage erneut. Der Regressionstest entfernt einen Hilfsbeweis und verlangt, dass beide nativen Prüfverfahren das veränderte Bündel ablehnen.

## Welche Aussage wir mittragen würden {#what-exists-and-what-remains-to-build}

Der Compiler hält in [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs) Metadaten zur Verifikation fest. Die [Verifikationspipeline](/de/docs/architecture/verification-pipeline) und die erneute Prüfung anhand des Quelltexts liefern unterschiedliche Nachweise. In diesem Beispiel würden wir eine geprüfte Aussage über die übersetzten Funktionen und deren Aufrufe akzeptieren. Das Team des Dienstes würden wir weiterhin bitten, den Neustartversuch mit der zur Auslieferung vorgesehenen Binärdatei durchzuführen.

Die ersten beiden Teile der Reihe zeigen, [wie Verum die Absicht eines Programms ausdrückt](/de/blog/verum-examined) und [wie Typen Architektur beschreiben](/de/blog/architecture-as-types).
