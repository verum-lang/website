---
id: "page:/de/blog"
slug: "/de/blog"
title: "Verum-Entwicklerblog"
description: "Drei Fallstudien mit Verum über eine falsche Bereichsgrenze in einem Skript, verlorene Daten und eine Vertragsverletzung trotz bestandener Tests."
locale: "de"
canonicalId: "page:/blog"
canonicalSha256: "42942e0c6187d224"
---

# Verum-Entwicklerblog {#verum-engineering-blog}

Wie kann ein Fehler eine Prüfung überstehen? Den Anfang macht ein Skript zum Ausprobieren. In jedem Beitrag ändern wir ein Detail und untersuchen, woran sich der Fehler erkennen lässt.

## [Was kann Verum über eine Portnummer beweisen?](/de/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Verum-Team*

Der Dienst akzeptiert Port 443, lehnt aber 65535 ab. Ändern Sie einen Vergleich im Skript und lassen Sie den Verifizierer die Eingabe finden, die den Vertrag verletzt.

## [Wann ist ein Schreibvorgang wirklich abgeschlossen?](/de/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Verum-Team*

Der Client erhält eine Bestätigung für Version 42. Nach dem Neustart liest er Version 41. Wir verfolgen den Schreibvorgang und überlegen, wann ein Test den Prozess unterbrechen sollte.

## [KI-Agenten, acht richtige Antworten und ein verletzter Vertrag](/de/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Verum-Team*

Ein KI-Agent ändert eine Verzweigung. Alle acht Ergebnisse bleiben gleich. Erst die Folge der Aufrufe zeigt, welche Vorbedingung die Tests übersehen haben.
