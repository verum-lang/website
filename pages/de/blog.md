---
id: "page:/de/blog"
slug: "/de/blog"
ogType: "website"
title: "Verum-Entwicklerblog"
description: "Verum-Skripte testen, Datenverlust nach einem Neustart untersuchen und Verträge im Code von KI-Agenten prüfen."
locale: "de"
canonicalId: "page:/blog"
canonicalSha256: "042cf97387050aa2"
---

# Verum-Entwicklerblog {#verum-engineering-blog}

Wie lässt sich ein Fehler in einer einzigen Zeile aufspüren? Wir ändern ein Verum-Programm und verfolgen die Aufrufe. So sehen wir, was die Tests prüfen und was sich beweisen lässt.

## [KI-Agenten, acht richtige Antworten und ein verletzter Vertrag](/de/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Verum-Team*

Ein KI-Agent ändert eine Verzweigung. Alle acht Ergebnisse bleiben gleich. Erst die Folge der Aufrufe zeigt, welche Vorbedingung die Tests übersehen haben.

## [Wann ist ein Schreibvorgang wirklich abgeschlossen?](/de/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Verum-Team*

Der Client erhält eine Bestätigung für Version 42. Nach dem Neustart liest er Version 41. Wir verfolgen den Schreibvorgang und überlegen, wann ein Test den Prozess unterbrechen sollte.

## [Was kann Verum über eine Portnummer beweisen?](/de/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Verum-Team*

Der Dienst akzeptiert Port 443, lehnt aber 65535 ab. Ändern Sie einen Vergleich im Skript und lassen Sie den Verifizierer die Eingabe finden, die den Vertrag verletzt.
