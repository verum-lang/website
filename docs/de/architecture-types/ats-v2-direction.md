---
sidebar_position: 90
title: "ATS-V-2 — Inference-First (akzeptiertes Design)"
description: "Das akzeptierte Nachfolger-Design: berechnete Shapes, fixierte Absicht, ein bidirektionales Urteil und physische Durchsetzung — wobei erste Bausteine bereits ausgeliefert werden."
locale: "de"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "8db0f3247bb46362"
slug: "/de/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — Inference-First {#ats-v-2-inference-first}

ATS-V-1, das in diesem Abschnitt dokumentiert ist, ist ein *deklaratives* System:
Der Autor schreibt `@arch_module(...)`, der Compiler prüft die Behauptung.
Seine eigene Geschichte zeigt die Fehlerklasse, zu der diese Richtung einlädt — eine
Annotationsschicht, die nicht kontinuierlich durchgesetzt wird, sammelt
selbstbewusste Unwahrheiten an (siehe den Aktualisierungshinweis im
[Architecture-as-Types-Blogbeitrag](/de/blog/architecture-as-types)).

ATS-V-2 ist das akzeptierte Nachfolger-Design. Die Richtung der Wahrheit
kehrt sich um, und die ersten Bausteine werden **bereits ausgeliefert**.

## Das Zwei-Schichten-Gesetz {#the-two-layer-law}

1. **Inferiertes Shape.** Der Compiler sammelt Fähigkeitsfakten für erkannte Operationen und propagiert sie über aufgelöste Aufrufe, einschließlich wechselseitig rekursiver Hilfsfunktionen. Eine Kompilierungssitzung kann Zusammenfassungen für zuvor kompilierte Module bereitstellen. Eine Einzeldatei-Abfrage listet eingebundene (mounted) Aufrufziele auf, die sie nicht auflösen konnte. Eine Zusammenfassung höherer Ordnung kann eine offene Zeile (Row) für einen Callback behalten, bis der Aufrufer ein Argument liefert.
2. **Fixiertes Shape (Pinned Shape).** Ein Modul kann erforderliche Fähigkeiten mit `requires` einschränken. Der Vergleich identifiziert inferierte Fähigkeiten außerhalb dieser Einschränkung. Wenn alle verfolgten Kanten und Row-Variablen aufgelöst sind, kann er außerdem deklarierte Rechte identifizieren, die in den extrahierten Fakten fehlen. Ein ausgelassenes `requires` schränkt diese Oberfläche nicht ein; `requires: []` erlaubt explizit keine erforderlichen Fähigkeiten. `exposes` deklariert unabhängig davon die angebotene Oberfläche und gewährt keine Berechtigung, diese Fähigkeiten im Rumpf auszuüben.

Jeder Fakt trägt seine Herkunft (Provenance). Ein berechneter Fakt stammt aus der Analyse. Ein zitierter Fakt stützt sich auf eine deklarierte Schranke. Eine Zitation, auf die irgendwo in einer rekursiven Aufrufkette gestoßen wird, propagiert zu den Aufrufern, die von ihr abhängen. Ein fehlendes Callback-Argument hält seine Row offen. Um einen Callback als rein (pure) zu schließen, muss sein tatsächliches Argument eine leere Row liefern.

## Begrenzte Nahtstellen {#bounded-seams}

* **Protokolle deklarieren `@max_shape(...)`** — die obere Schranke ihrer
  Implementierungen. Ein Aufruf über einen protokolltypisierten Parameter
  steuert die Schranke als zitierten Fakt bei und hält die Zusammenfassung des
  Aufrufers geschlossen. Typauslöschung (Erasure) wäscht keine Rechte rein: Das
  Speichern in einen protokolltypisierten Slot wird nach derselben Schranke beurteilt.
* **Extern/FFI** wird niemals über den Horizont hinweg inferiert: Es trägt einen
  obligatorischen Pin, zitiert, auf Autorität des Autors.

## Physische Durchsetzung (Design, folgt als Nächstes) {#physical-enforcement-design-landing-next}

Deklarierte Oberflächen werden in Durchsetzung kompiliert: Syscall-Filter auf
Prozessebene, abgeleitet aus dem Shape (Verum besitzt seine gesamte
Syscall-Oberfläche, was dies einzigartig günstig macht), mit einer ehrlich
abgegrenzten Grenze — Filter verengen sich nur, sodass *eine Erweiterung von
Rechten eine Prozess-Neugeburt ist, niemals die Mutation eines bestehenden
Filters*. Domänenübergreifender Wertefluss wird statisch geprüft: Eine Nutzlast,
die Rechte mit sich führt, welche die Zieldomäne nicht erlaubt, erzeugt eine
Kompilierzeit-Diagnose („dieses Recht stirbt an der Grenze“), keinen
überraschenden Laufzeitabbruch.

## Was heute bereits ausgeliefert wird {#what-ships-today}

* `verum arch query --at FILE [--json]` — die inferierte Oberfläche, der
  Pin, Provenance pro Atom und Zusammenfassungen pro Funktion. In JSON
  unterscheidet `comparison` zwischen `unpinned`, `partial`, `ground_match` und
  `ground_difference`. Ein partielles Ergebnis behält bekannte Eskalationen bei
  und belässt `dead_rights` auf `null`. `pinned` meldet die vom Autor festgelegte
  `requires`-Einschränkung; `pinned_exposes` meldet `exposes` separat. In beiden
  Feldern bedeutet `null` ausgelassen und `[]` explizit leer. Metadaten allein
  erzeugen keine leere Einschränkung. Ungültige Deklarationen lassen die Abfrage
  fehlschlagen. Ein Ground-Match vergleicht die extrahierten Fakten mit der
  Anforderungseinschränkung; er stellt keine Verhaltensäquivalenz her und
  verifiziert nicht die exponierte Oberfläche.
* Transitive, modulübergreifende Inferenz in der Compiler-Phase, die dieselbe
  AP-001-Maschinerie speist, die in diesem Abschnitt dokumentiert ist.
* Protokoll-`@max_shape`-Deklarationen, geparst und an Nahtstellen durchgesetzt.

Die vollständige formale Behandlung (Row-Algebra, Generalisierungsregel,
Domänenfluss-Gesetz, Fixpunkt) befindet sich in den Design-Dokumenten des
Sprach-Repositorys; diese Seite verfolgt das für Nutzer Sichtbare.
