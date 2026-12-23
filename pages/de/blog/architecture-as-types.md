---
id: "page:/de/blog/architecture-as-types"
slug: "/de/blog/architecture-as-types"
title: "Wann ist ein Schreibvorgang wirklich abgeschlossen?"
description: "Verums Architekturtypen können unerwartete Netzwerkzugriffe erkennen. Ob die bestätigte Version 42 einen Stromausfall übersteht, zeigt ein gezielter Test."
publishedAt: "2026-04-25"
authors: ["Verum Team"]
tags: ["architecture", "ats-v", "cve", "types", "llm", "verification"]
locale: "de"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "81df8504bd808143"
---

# Wann ist ein Schreibvorgang wirklich abgeschlossen? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Verum-Entwicklerblog](/de/blog) · 2 / 3 · *Veröffentlicht 2026-04-25 · Verum Team*

Der Client zeigt „Version 42 gespeichert“ an. Nach dem Neuladen der Seite ist immer noch Version 42 zu sehen. Dann fällt am Server der Strom aus. Nach dem Wiederanlauf erhält derselbe Client Version 41.

Ein KI-Agent hat die Wartezeit beim Speichern verkürzt. Der Dienst meldet jetzt Erfolg, bevor die Datenbank die dauerhafte Speicherung der Transaktion bestätigt hat. Der Anfragehandler und sein Test lesen aus demselben Cache. Auch der Test läuft jetzt schneller.

## Was hat der Dienst zugesichert? {#start-with-questions-the-system-must-answer}

Nur ein Client darf das Dokument ändern. Auf der Festplatte liegt Version 41. Der Client sendet den neuen Inhalt mit dem Anfrageschlüssel `k`. Weitere Änderungen gibt es nicht. **Sobald der Client die Bestätigung für Version 42 erhalten hat, muss ein neuer Leser nach dem Wiederanlauf unter dieser Versionsnummer genau die gesendeten Bytes erhalten.** Wir setzen voraus, dass das Speichersystem festgeschriebene Daten auch bei Stromausfall bewahrt.

Die Wartezeit des Clients kann auch ablaufen. Ob die Transaktion abgeschlossen wurde, bleibt dann offen. Für unseren Dienst gilt bei bereits erfolgtem Commit, dass eine erneute Anfrage mit demselben Schlüssel `k` und denselben Bytes dieselbe Versionsnummer liefern muss. Bei abweichendem Inhalt muss der Dienst die Wiederverwendung von `k` ablehnen.

## Was der Compiler sieht {#what-the-compiler-actually-checks}

Architekturtypen helfen uns, die Schreibberechtigung von den Zusagen des Dienstes zu trennen. Das Modul für die Veröffentlichung braucht Schreibzugriff auf die Versionsdatenbank. Für eine erste Prüfung der Deklaration genügt diese Datei `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

Verums Architekturtypsystem (ATS-V) erfasst diese Anforderung in der `Shape` des Moduls. Das [Handbuch](/de/docs/architecture-types/primitives) und die [Typdeklarationen](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) unterscheiden zwischen den Befugnissen, die das Modul benötigt, und denen, die es anderen zur Verfügung stellt. Ohne `requires` bleibt diese Einschränkung offen. Ein explizites `requires = []` schließt sämtliche Befugnisse aus, die anhand dieser Liste geprüft werden.

Angenommen, eine Hilfsfunktion verschickt neuerdings Benachrichtigungen per HTTP. Beim Kompilieren verfolgt die [Architekturanalyse](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/ats_v_phase.rs) erkannte Operationen über lokale Aufrufketten und berücksichtigt verfügbare Zusammenfassungen importierter Funktionen. Erkennt sie einen ausgehenden HTTP-Aufruf, führt die obige Liste zur Warnung `CapabilityEscalation`. Ein Aufruf in einer externen Bibliothek kann ihr entgehen. Für die vorgezogene Erfolgsmeldung reichen die bisherigen Befugnisse aus.

## Drei Prüfungen für das Veröffentlichungsmodul {#three-axes-three-different-obligations}

Probieren wir drei Änderungen einzeln aus. Für jede ist [eine andere Prüfung](/de/docs/architecture-types/orthogonality) zuständig.

| Änderung | Wo der Fehler auffällt |
|---|---|
| Das Datenbankmodul verschickt HTTP-Anfragen. | ATS-V vergleicht die abgeleiteten Befugnisse mit der expliziten Liste `requires`. |
| Die `pure fn` zur Berechnung der Versionsnummer liest vom Datenträger. | An den Berechnungseigenschaften der Funktion wird der Widerspruch zwischen `IO` und Reinheit sichtbar. |
| Eine Funktion mit `using [Database]` wird aufgerufen, ohne den Kontext bereitzustellen oder weiterzureichen. | Die Kontextprüfung sucht an der Aufrufstelle nach einem Anbieter. |

Eine Testimplementierung von `Database` kann jede Schreiboperation annehmen und beim Beenden alle Daten verlieren. Alle drei Prüfungen können trotzdem erfolgreich sein.

## Was belegen die Nachweise? {#lifecycle-labels-must-follow-evidence}

Führen Sie `verum arch check publisher.vr --strict --format json` aus. Suchen Sie in `modules` nach `example.publisher`. Prüfen Sie, ob `annotated` auf `true` steht und `shape.requires` den Datenbanknamen enthält. Der Befehl prüft die Deklaration. Er akzeptiert das Beispiel, obwohl die Datei keine einzige Schreibfunktion enthält.

Ersetzen Sie nur `Lifecycle.Definition` durch `Lifecycle.Theorem("1.0")` und wiederholen Sie den Aufruf. Er schlägt mit `CveIncomplete` fehl. Es fehlen ein konstruktiver Zeuge, eine Verifikationsstrategie und ein ausführbares Artefakt. Auch wenn diese Felder ausgefüllt sind, bleibt bei der Prüfung des Codes eine Frage offen. Welche Aussage ist damit belegt?

Der Vertrag „Bei Erfolg steht der Schreibauftrag in der Warteschlange“ könnte selbst im fehlerhaften Handler gelten. Die [Verifikationspipeline](/de/docs/architecture/verification-pipeline) prüft die vorgegebene Nachbedingung. Für unseren Dienst muss das Modell die Antwort mit dem dauerhaft gespeicherten Eintrag für `k` verknüpfen, einschließlich Versionsnummer und Inhalt.

## Stromausfall vor und nach dem Commit {#architectural-analysis-has-a-model-boundary}

Eine einzige Transaktion speichert die Bytes, setzt die Versionsnummer auf 42 und ordnet `k` die 42 zu. Wir halten den Schreibvorgang nacheinander an den folgenden Stellen an und simulieren den Verlust aller flüchtigen Daten. Danach lesen wir das Dokument über eine neue Verbindung mit leerem Cache.

| Zeitpunkt des Ausfalls | Erwartete Beobachtung |
|---|---|
| Vor dem Commit, solange die 42 nur im Arbeitsspeicher liegt | Nach dem Neustart ist Version 41 zu sehen. Hat der Client schon eine Bestätigung der 42 erhalten, liegt ein Fehler vor. |
| Nach dem dauerhaften Commit, bevor die Antwort eintrifft | Version 42 ist verfügbar. Eine erneute Anfrage mit `k` liefert die 42 zurück, ohne Version 43 anzulegen. |
| Nach Erhalt der Bestätigung | Version 42 und die ursprünglichen Bytes sind auch ohne erneute Anfrage lesbar. |

Senden Sie zur Negativkontrolle die Bestätigung absichtlich schon an der ersten Stelle. Genau dort muss der Test fehlschlagen. Ein Prozessneustart kann den Seitencache des Betriebssystems intakt lassen. Zur Simulation eines Stromausfalls muss die Testumgebung noch ausstehende Schreibzugriffe verwerfen können.

## Den Auditbericht richtig lesen {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Führen Sie die [Auditbefehle](/de/docs/architecture-types/audit-protocol) einzeln im Projektverzeichnis aus.

```sh
verum audit --arch-corpus --format json
verum audit --bundle --format json
```

Prüfen Sie in `target/audit-reports/arch-corpus.json` die Liste `cogs` und für jeden Eintrag `annotated_mount_count` und `violations`. Die Analyse folgt aufgelösten Verbindungen zwischen annotierten Modulen. Dateien und Annotationen mit Parserfehlern können fehlen. Vergewissern Sie sich bei null Verstößen zuerst, dass der Bericht das Veröffentlichungsmodul und seine erwarteten Abhängigkeiten erfasst.

Der Aufruf mit `--bundle` kann trotz eines Fehlers `target/audit-reports/bundle.json` erzeugen. Prüfen Sie auch bei `execution_status` gleich `completed` das Feld `checks_passed` und die einzelnen Fehler unter `gates`. In `proof_status` steht `no_bound_proof_evidence`. Der Bericht belegt nicht, dass der eingesetzte Speichertreiber seine Zusage zur Dauerhaftigkeit einhält.

## Zwei Stellen für das Code-Review {#the-direction-less-annotation-stronger-correspondence}

Lassen Sie sich vom Agenten die Operation zeigen, ab der Version 42 wiederherstellbar ist, und die erste Zeile, die eine Erfolgsmeldung senden kann. Lassen Sie sich anschließend den fehlgeschlagenen Test für die vertauschte Reihenfolge zeigen.

Der [Beitrag über Portnummern](/de/blog/verum-examined) leitet aus einem Grenzfall einen Vertrag ab. Das [Beispiel des KT-Prädiktors](/de/blog/ai-agents-tests-and-proofs#when-the-test-and-the-claim-agree-on-the-wrong-mathematics) zeigt, warum das Zusammenführen zweier Folgen bei einem Paar einen Vorteil bringen kann und beim nächsten einen Nachteil.
