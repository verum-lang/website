---
sidebar_position: 0
title: Statuskonvention
description: "Konformitätslabel, API- und Backend-Abdeckung sowie die erforderlichen Nachweise zur Aktualisierung des Modulstatus."
locale: "de"
canonicalId: "stdlib/status-convention"
canonicalSha256: "89b5242854b8e97a"
slug: "/de/docs/stdlib/status-convention"
---

# Konvention für den Modulstatus der Stdlib {#stdlib-module-status-convention}

Modulseiten beschreiben die APIs und Ausführungs-Backends, die durch die
Konformitätssuiten in `core-tests/` abgedeckt sind. Ein Status ist nur zusammen
mit diesem Geltungsbereich und den verbleibenden Einschränkungen aussagekräftig.

Das modulbezogene Audit dokumentiert die Nachweise, `core-tests/INVENTORY.md`
fasst sie zusammen, und die Website stellt den Benutzern das unterstützte
Verhalten dar. Eine reine Dokumentationsänderung begründet noch kein neues
Konformitätsergebnis.

## Status-Schlüsselwörter {#status-keywords}

Inventarzeilen und das Frontmatter von Seiten verwenden diese Label:

| Status | Bedeutung |
|---|---|
| `complete` | Öffentliches API-Verhalten, algebraische Gesetze und modulübergreifende Integration sind abgedeckt, wobei Audit-Befunde behoben oder ausdrücklich berücksichtigt sind. Die Vollständigkeit erfordert End-to-End-Prüfungen sowohl auf dem Interpreter- als auch auf dem nativen AOT-Pfad. |
| `stable` | Die abgedeckte Interpreter-Suite besteht. Breitere Abdeckung und native Parität erfordern gesonderte Nachweise. |
| `partial` | Eine Teilmenge der API besitzt Konformitätsabdeckung. Die Seite und das Audit benennen die ungetesteten oder fehlschlagenden Pfade. |
| `regression-only` | Vorgelagerte Defekte blockieren den Großteil der Nutzung der öffentlichen API. Regressionstests halten die fehlschlagenden Formen und etwaige funktionierende Teilmengen fest. |
| `undocumented` | Für die API-Oberfläche des Moduls wurden noch keine Konformitätsnachweise dokumentiert. Die Quellreferenz allein belegt noch kein Laufzeitverhalten. |
| `unverified` | Das Inventar verzeichnet kein zugesichertes Konformitätsergebnis. Dies ist das Fehlen eines Nachweises, kein bestandenes oder fehlgeschlagenes Ergebnis. |

Das Statuspanel zeigt das Inventar-Label `undocumented` als
**`unaudited`** an: Für diese Oberfläche ist keine Konformitätsbewertung
veröffentlicht; konsultieren Sie die Moduldokumentation und Tests. Dies behauptet
nicht, dass keine Tests existieren. Die übrigen Label behalten ihre
Inventarnamen und -bedeutungen.

Aggregatseiten dürfen keine stärkere Abdeckung beanspruchen als ihre Untermodule.
Eine als `unverified` markierte Zeile darf bei der Bewertung eines Aggregats
nicht als bestandenes Ergebnis behandelt werden. Konsultieren Sie das
Vergleichs-Gate des Repositorys, wenn Sie Seitenmetadaten mit dem Inventar
abgleichen:

```sh
python3 scripts/ci/check_doc_status_matches_inventory.py
```

## Das Statuspanel lesen {#reading-the-status-panel}

Der Status gibt die Abdeckungsstufe an. Seine Detailangabe nennt die APIs,
das Ausführungs-Backend und verbleibende Grenzen. Wo ein Panel bekannte
Einschränkungen aufführt, benennt jede Zeile den betroffenen Bereich und das
beobachtbare Verhalten. Diese Zeilen bleiben Teil des Modulvertrags, selbst wenn
andere Kontrollen bestehen.

Ein fehlendes Panel impliziert keine vollständige oder stabile Abdeckung.
Konsultieren Sie die API-Hinweise und das Konformitätsaudit des Moduls, bevor
Sie sich auf einen bestimmten Pfad verlassen.

## Konvention für Aggregatseiten {#aggregate-page-convention}

Familienseiten wie `base`, `collections` und `async` enthalten eine Tabelle der
Untermodul-Abdeckung. Jede Zeile verlinkt auf ihre Konformitätssuite und nennt
das Backend sowie die offenen Pfade, die durch diesen Nachweis abgedeckt sind.

Ein bestandener Konstruktor belegt noch keine Korrektheit über den gesamten
Lebenszyklus. Ein Interpreter-Ergebnis belegt keine native Parität. Eine
fokussierte native Kontrolle belegt nicht jede API eines Moduls.

## Aktualisierungsverfahren {#update-procedure}

Wenn sich die verifizierte Abdeckung ändert:

1. Dokumentieren Sie Befehl, getestetes Artefakt oder Quellbereich, Ergebnisse
   und verbleibende Einschränkungen in der modulspezifischen Konformitätssuite
   unter `core-tests/`.
2. Aktualisieren Sie die zugehörige Zeile in `core-tests/INVENTORY.md` mit
   diesem Nachweis.
3. Aktualisieren Sie die Abdeckungsaussage und API-Einschränkungen der Seite,
   um das verifizierte Verhalten widerzuspiegeln. Behalten Sie ungelöste
   Einschränkungen bei, sofern kein Nachweis sie schließt.
4. Halten Sie das Statuspanel und die Untermodultabellen mit diesem Nachweis
   konsistent.
5. Committen Sie die kohärente Dokumentationsänderung und prüfen Sie deren Links.

Der Verifikationsnachweis geht dem Inventar und der öffentlichen Referenz voraus. Die Änderung
eines Status-Schlüsselworts erfordert die Aktualisierung seiner Konsumenten und
die Prüfung der gerenderten Referenz; ein Label ist kein Ersatz für eine
Validierung.
