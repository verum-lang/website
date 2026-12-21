---
sidebar_position: 90
title: "ATS-V-2 — Inference-First-Architektur"
description: "Inferenzbasierte Architekturtypisierung: berechnete Capability-Zeilen, fixierte Absicht, bidirektionales Urteil, begrenzte Protokollnähte und der Vertrag von verum arch query."
locale: "de"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/de/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — Inference-First {#ats-v-2-inference-first}

ATS-V-1, in diesem Abschnitt beschrieben, ist ein *deklaratives* System:
Autorinnen und Autoren schreiben `@arch_module(...)`, und der Compiler
prüft die erklärte Behauptung. Erfahrungen mit deklarativen Annotationen
zeigen den Fehlermodus dieser Richtung — eine Annotationsschicht, die
nicht kontinuierlich mit dem tatsächlichen Code abgeglichen wird, häuft
selbstsichere Unwahrheiten an (siehe die Ergänzung im
[Blogbeitrag zu Architecture-as-Types](/de/blog/architecture-as-types)).

ATS-V-2 kehrt die Wahrheitsrichtung um: Der Compiler inferiert
Capability-Fakten zuerst direkt aus dem Code und vergleicht diese
inferierten Fakten mit jedem verfassten `@arch_module(...)`-Pin.

## Das Zweischichtengesetz {#the-two-layer-law}

1. **Inferierte Shape.** Der Compiler sammelt Capability-Fakten für
   erkannte Operationen und propagiert sie durch aufgelöste Aufrufe,
   einschließlich wechselseitig rekursiver Hilfsfunktionen. Eine
   Kompilierungssitzung kann Zusammenfassungen zuvor kompilierter Module
   bereitstellen. Eine Einzeldatei-Abfrage listet eingebundene
   Aufrufziele auf, die sie nicht auflösen konnte. Eine Zusammenfassung
   höherer Ordnung kann eine offene Zeile für einen Callback offenhalten,
   bis der Aufrufer ein Argument liefert.
2. **Fixierte Shape.** Ein Modul kann benötigte Capabilities über
   `requires` beschränken. Der Vergleich identifiziert inferierte
   Capabilities außerhalb dieser Schranke (`escalations`). Sind alle
   verfolgten Kanten und Zeilenvariablen aufgelöst, identifiziert er
   zudem deklarierte Rechte, die in den extrahierten Fakten nicht
   vorkommen (`dead_rights`). Ein weggelassenes `requires` beschränkt
   diese Oberfläche nicht; `requires: []` erlaubt ausdrücklich keine
   erforderlichen Capabilities. `exposes` deklariert unabhängig die
   angebotene Oberfläche und erteilt keine Berechtigung, diese
   Capabilities im Rumpf auszuüben.

Jeder Fakt trägt seine Herkunft. Ein `computed`-Fakt stammt unmittelbar
aus der Rumpfanalyse. Ein `cited`-Fakt stützt sich auf eine deklarierte
Schranke (etwa ein Protokoll-`@max_shape` oder eine FFI-Annotation).
Jedes Zitat in einer rekursiven Aufrufkette propagiert an alle Aufrufer,
die davon abhängen. Ein fehlendes Callback-Argument hält seine Zeile
offen; um einen Callback als rein zu schließen, muss das tatsächliche
Argument eine leere Zeile liefern.

## Begrenzte Nähte {#bounded-seams}

- **Protokolle deklarieren `@max_shape(...)`** — die obere Schranke
  ihrer Implementierungen (zum Beispiel
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`).
  Ein Aufruf über einen protokolltypisierten Parameter trägt die
  Schranke als zitierten Fakt bei und hält die Zusammenfassung des
  Aufrufers geschlossen. Typ-Löschung wäscht keine Capabilities rein:
  Das Speichern in einen protokolltypisierten Slot wird an derselben
  Schranke gemessen.
- **Extern / FFI** wird niemals über die Fremdgrenze hinweg inferiert:
  Es trägt einen verpflichtenden Pin, der auf Autorität der Autorin oder
  des Autors als `cited` erfasst wird.

## Prozessseitige Durchsetzungsgrenze {#process-level-enforcement-boundary}

Ein weiteres Entwurfsziel von ATS-V-2 ist die Übersetzung deklarierter
Capability-Shapes in Betriebssystem-Durchsetzung — prozessweite
Syscall-Filter, die aus der Shape abgeleitet werden, kombiniert mit
statischer domänenübergreifender Werteflussprüfung, die Nutzdaten mit im
Zielbereich unzulässigen Rechten bereits zur Kompilierzeit zurückweist.
Da Syscall-Filter des Betriebssystems Rechte nur verengen können,
erfordert eine Ausweitung von Rechten eine neue Prozessgrenze statt der
Veränderung eines laufenden Filters.

**Aktuelle Einschränkung:** Die Erzeugung prozessweiter Syscall-Filter
und die domänenübergreifende Capability-Flussdurchsetzung sind
Entwurfsspezifikationen und werden vom Compiler noch nicht erzeugt.
Statische Inferenz, Protokoll-`@max_shape`-Nähte und der Vergleich über
`verum arch query` bilden die implementierte Oberfläche.

## Aktuelle Abfrage- und Inferenzoberfläche {#what-ships-today}

- **`verum arch query --at FILE [--json]`** — meldet die inferierte
  Capability-Oberfläche, den verfassten Pin, die Herkunft pro Atom
  (`computed` oder `cited: <source>`), Zusammenfassungen pro Funktion
  (`function`, `atoms`, `open_over`) sowie `unresolved_calls`. In der
  JSON-Ausgabe gilt:
  - `comparison` unterscheidet `unpinned`, `partial`, `ground_match` und
    `ground_difference`.
  - Ein `partial`-Ergebnis behält bekannte `escalations` bei und belässt
    `dead_rights` auf `null` (offene Zeilen oder unaufgelöste Aufrufe
    verbieten die Aussage, ein Recht sei ungenutzt).
  - `pinned` meldet die verfasste `requires`-Schranke; `pinned_exposes`
    meldet `exposes` getrennt. In beiden Feldern bedeutet `null`
    weggelassen und `[]` ausdrücklich leer. Reine Metadaten erzeugen
    keine leere Schranke.
  - Ungültige `@arch_module(...)`-Deklarationen lassen die Abfrage
    fehlschlagen.
  - Ein `ground_match` vergleicht extrahierte Capability-Fakten mit der
    `requires`-Schranke; es belegt weder Verhaltensäquivalenz noch
    verifiziert es die `exposes`-Oberfläche.
- **Transitive, modulübergreifende Inferenz** in der ATS-V-Phase des
  Compilers (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`), die
  dieselben `ATS-V-AP-001`-Diagnosen (`CapabilityEscalation`) speist,
  die in diesem Abschnitt dokumentiert sind.
- **Protokoll-`@max_shape`-Deklarationen**, pro Modul in der
  Compilierungs-Sitzung gesammelt und an protokolltypisierten
  Aufrufnähten durchgesetzt.
