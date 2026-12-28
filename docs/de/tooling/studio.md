---
sidebar_position: 4
title: Verum Studio
description: "Ein browserbasierter grafischer Arbeitsbereich für lokales und Remote-Node-Editing von Verum, interaktives VBC-Debugging, Proof Infoview, CBGR-Heraufstufung, Checkpoints und geprüfte Agenten-Zusammenarbeit."
locale: "de"
canonicalId: "tooling/studio"
canonicalSha256: "87516fbf362d7ece"
slug: "/de/docs/tooling/studio"
---

# Verum Studio {#verum-studio}

Verum Studio öffnet einen Arbeitsbereich in Ihrem Browser. Bearbeiten Sie
Verum-Quellcode, führen Sie ein Skript aus, prüfen Sie ein Modul oder überprüfen
Sie ein Theorem oder einen finiten Funktionsvertrag, während Quellcode und
Ergebnisse gemeinsam sichtbar bleiben. Für einen visuellen Rundgang mit
gegenüberliegenden Aufnahmen im dunklen und hellen Design siehe die
**[Verum-Studio-Übersicht](/de/studio)**.

<StudioShot view="workspace" hydrate="visible" locale="de" />

## 5-Minuten-Studio-Tour {#five-minute-studio-tour}

Neu bei Verum Studio? Folgen Sie diesen fünf Schritten, um vom Start direkt zum Live-Debugging und zur Beweisinspektion zu gelangen:

1. **Starten:** Führen Sie `verum studio ./my-project` (oder eigenständig `verum-studio --workspace ./my-project`) aus und öffnen Sie die im Terminal ausgegebene Token-URL `http://127.0.0.1:<port>/#<token>`.
2. **Bearbeiten & prüfen:** Öffnen Sie eine beliebige `.vr`-Datei im Arbeitsbereichsbaum; Diagnosen, Hover-Typen und Vervollständigung laufen gegen den gemeinsamen Compiler- und LSP-Index.
3. **VBC ausführen oder debuggen:** Starten Sie die Ausführung, um stdout/stderr im Ausgabepanel zu streamen, oder setzen Sie einen Breakpoint am Randstreifen und starten Sie den interaktiven VBC-Debugger, um Frames und lokale Variablen zu inspizieren.
4. **Beweise & CBGR inspizieren:** Platzieren Sie den Cursor auf einem `theorem`, einem `requires`/`ensures`-Vertrag oder einer Referenz, um die Proof-Infoview-Verpflichtungen und Hinweise zur CBGR-Stufen-Heraufstufung nebeneinander anzuzeigen.
5. **Checkpoint & Review:** Erstellen Sie vor größeren Refactorings oder geprüften Agenten-Änderungen einen Arbeitsbereichs-Checkpoint und vergleichen oder stellen Sie ihn direkt über den Checkpoints-Bereich wieder her.

## Arbeitsbereich starten {#start-a-workspace}

Erstellen Sie den eigenständigen Studio-Host und den Quellbeweis-Worker aus dem
Verum-Repository:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Öffnen Sie die vom Prozess ausgegebene URL. Die URL enthält das
Sitzungs-Token; halten Sie es geheim. Die Editor-Assets sind gebündelt, sodass
Bearbeitung und lokale Ausführung weder ein CDN noch einen laufenden
Node.js-Dienst benötigen. Um Studio auf einem entfernten Entwicklungs-, Build-
oder GPU-Knoten zu hosten, übergeben Sie `--host` und `--port` (siehe
[Lokales und Remote-Node-Hosting](#local-and-remote-node-hosting) weiter unten).

Ohne Token zeigt Studio eine Verbindungsseite an. Der Arbeitsbereich öffnet
sich erst, nachdem der Server die Anmeldedaten akzeptiert hat; Escape umgeht
diesen Schritt nicht. Das Token wird im aktuellen Browser-Tab gespeichert und
bei jeder API-Anfrage geprüft. Ein abgelehnter Sitzungszugriff sperrt den
Arbeitsbereich erneut, behält jedoch Ihren Editor-Entwurf bei.

CLI-Builds, die Studio enthalten, stellen außerdem `verum studio [WORKSPACE]`
bereit, mit `verum playground` als Alias. Verwenden Sie `--codex` oder
`--agy`, um das lokale Provider-Programm auszuwählen, und `--proof`, um den
Quellbeweis-Worker anzugeben. Studio sucht die Standard-Programmnamen in
`PATH`.

### Lokales und Remote-Node-Hosting {#local-and-remote-node-hosting}

Sowohl `verum studio [WORKSPACE]` (Alias `verum playground`) als auch das
eigenständige `verum-studio` unterstützen lokale Einzel-Host-Sitzungen ebenso
wie das Hosting auf entfernten Entwicklungs-, Build- oder GPU-Servern:

| CLI-Flag | Umgebungsvariable | Standard | Zweck |
| --- | --- | --- | --- |
| `--host <IP_OR_HOST>` | `VERUM_STUDIO_HOST` | `127.0.0.1` | Schnittstellen-IP oder Hostname für das Binding (`127.0.0.1`, `::1`, `0.0.0.0`, `::` oder eine spezifische LAN-/WireGuard-/Tailscale-IP). |
| `--port <PORT>` | — | `0` | Expliziter TCP-Listen-Port für entfernte Knoten, Reverse-Proxys oder Container (`0` wählt einen freien Port). |
| `--public-origin <ORIGIN>` (wiederholbar) | `VERUM_STUDIO_PUBLIC_ORIGIN` (kommagetrennt) | *(keiner)* | Zulässige `Host`- und `Origin`-Header hinter einem HTTPS-Reverse-Proxy festlegen (z. B. `https://studio.node1.example.com`). |
| `--token <TOKEN>` | `VERUM_STUDIO_TOKEN` | *(generiert)* | Optionales vorab geteiltes Sitzungstoken (`>= 24` druckbare Zeichen ohne Leerzeichen). Bei Weglassen erzeugt Studio beim Start ein frisches 256-Bit-CSPRNG-Token. |

Standardmäßig bindet Studio mit striktem DNS-Rebinding-Schutz an `127.0.0.1`
und akzeptiert sowohl `127.0.0.1:<port>` als auch `localhost:<port>`, was
unmittelbar über SSH-Portweiterleitung funktioniert.

**1. SSH-Portweiterleitung (Standard-Loopback-Binding):**

```bash
# Auf dem entfernten Knoten
verum studio /srv/project --port 7788

# Auf Ihrem lokalen Rechner
ssh -L 7788:127.0.0.1:7788 user@remote-node
```

Öffnen Sie die ausgegebene URL `http://127.0.0.1:7788/...` (oder
`http://localhost:7788/...`) in Ihrem lokalen Browser.

**2. Direktes Binding auf einer WireGuard- oder Tailscale-Schnittstelle:**

```bash
verum studio /srv/project \
  --host 100.64.0.12 \
  --port 7788
```

Bei Binding an eine bestimmte Nicht-Loopback-IP ohne `--public-origin` pinnt
Studio `Host` auf diese Schnittstelle und verlangt, dass Browser-`Origin`-Header
mit demselben Host und Port übereinstimmen.

**3. HTTPS-Reverse-Proxy (nginx, Caddy, Traefik, Tailscale Serve):**

```bash
verum studio /srv/project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com \
  --token "$VERUM_STUDIO_TOKEN"
```

Studio pinnt sowohl `Host` als auch `Origin` auf die deklarierten öffentlichen
Origins und sendet automatisch `X-Accel-Buffering: no` auf seinem
Server-Sent-Events-Stream (`GET /events`), damit Reverse-Proxys Live-Updates
ohne Pufferung ausliefern.

**4. Wildcard-Interface-Bindung (`0.0.0.0` oder `::`) für Container oder Remote-Nodes:**

```bash
verum studio /srv/project \
  --host 0.0.0.0 \
  --port 7788 \
  --token "$VERUM_STUDIO_TOKEN"
```

Bei Bindung an eine Wildcard-Adresse ohne `--public-origin` akzeptiert Studio
jeden syntaktisch gültigen `Host`-Header, sofern der `Origin`-Header des
Browsers exakt demselben Host und Port entspricht. Geben Sie `--public-origin`
an, um `Host` und `Origin` auf bestimmte öffentliche Endpunkte einzuschränken.
Beim Start gibt Studio die Zugriffs-URL mit Token aus
(`http://<bind>/#<token>` bzw. `<public-origin>/#<token>` zusammen mit
`Listening on: http://<bind>`) und weist bei Bindung außerhalb von Loopback auf
die Absicherung des Transports hin.

:::caution{title="Sicherheits- und Ausführungsgrenzen"}
Zeitkonstante Bearer-Token-Authentifizierung ist bei jeder `/api`- und
`/events`-Anfrage verpflichtend, und Cross-Origin-CSRF-Anfragen werden
abgewiesen. Studio spricht auf seinem gebundenen Listener unverschlüsseltes HTTP:
Beenden Sie die Transportverschlüsselung stets über einen HTTPS-Reverse-Proxy,
WireGuard, Tailscale oder einen SSH-Tunnel, sobald Studio über Loopback hinaus
erreichbar gemacht wird. Übermittelte Programme laufen mit den
Betriebssystemberechtigungen des Benutzerkontos auf dem entfernten Host — öffnen
und führen Sie nur Code aus, dem Sie vertrauen. Die äußeren Wandzeit- und
Ausgabebudgets sind Ressourcenbegrenzungen, keine Betriebssystem-Sandbox.
Kollaboratives Bearbeiten mit mehreren Benutzern wird nicht unterstützt.
:::

## Arbeitsbereich anordnen {#arrange-your-workspace}

Die Pfeile in den Panel-Kopfzeilen klappen Explorer und Collaborator zu schmalen
Leisten mit Datei- und Agentenstatus zusammen und Ergebnisse zu einem
Zusammenfassungsstreifen. Wählen Sie eine Leiste oder den Ergebnisse-Pfeil, um
das Panel wiederherzustellen. Ziehen Sie einen Trenner, um die Größe eines
Panels anzupassen; verwenden Sie bei fokussiertem Trenner die Pfeiltasten,
Pos1 oder Ende oder die Eingabetaste zum Einklappen. Panel-Größen und
Einklapp-Präferenzen werden in diesem Browser gespeichert. Die Kopfzeile bietet
die Befehlspalette, Panel-Umschalter, Designwechsel und Einstellungen. Fahren
Sie über ein Aktionssymbol oder fokussieren Sie es mit der Tastatur, um seine
Bezeichnung anzuzeigen. Die Design-Schaltfläche schaltet direkt zwischen
System, Hell und Dunkel um; System folgt Ihrer Betriebssystem-Einstellung.

Studio reserviert Platz für den Editor, wenn das Fenster schmaler wird. Das
Aufklappen eines Seitenpanels gibt diesem Vorrang, wenn nicht beide
Seitenpanels Platz finden. Auf kleinen Bildschirmen nutzen Sie die untere
Navigation zum Wechseln zwischen den Bereichen. In niedrigen Fenstern nutzt das
Aufklappen von Ergebnissen den zentralen Bereich; das Einklappen kehrt zum
Editor zurück. Bildlaufleisten bleiben im Ruhezustand dezent und erscheinen bei
Interaktion.

Der Editor unterstützt eine **Multi-Tab-Leiste**, um mehrere Arbeitsbereichsdateien
gleichzeitig geöffnet zu halten, sowie Einstellungen für **Schriftgröße** und
**Programmierligaturen** unter **Einstellungen** (pro Browser gemeinsam mit
Panel-Layout und Design-Auswahl gespeichert).

## Tastaturbefehle {#keyboard-commands}

<StudioShot view="commands" hydrate="visible" locale="de" />

Öffnen Sie die **Befehlspalette** mit Command/Strg + Umschalt + P oder dem
Symbol in der Kopfzeile. Suchen Sie nach dem übersetzten Befehlsnamen oder
der stabilen Befehls-ID, wählen Sie mit Nach-oben/Nach-unten aus und drücken Sie
die Eingabetaste zum Ausführen. Escape schließt die Palette und stellt den
Fokus wieder her. Nicht verfügbare Befehle bleiben sichtbar, können aber nicht
ausgeführt werden. Palettenbefehle und Symbolleisten-Schaltflächen verwenden
dieselben Aktionen und Verfügbarkeitsprüfungen.

| Aktion | Standard-Tastenkombination |
| --- | --- |
| Befehlspalette | Command/Strg + Umschalt + P |
| Tastenkürzel | F1 |
| Einstellungen | Command/Strg + Komma |
| Projektdatei suchen | Command/Strg + P |
| Explorer ein-/ausblenden | Command/Strg + B |
| Collaborator ein-/ausblenden | Command/Strg + Umschalt + B |
| Ergebnisse ein-/ausblenden | Command/Strg + J |
| Editor / Collaborator / Ergebnisse fokussieren | Alt + 1 / 2 / 3 |
| Quellcode speichern | Command/Strg + S |
| Quellcode ausführen, bei fokussiertem Editor | Command/Strg + Eingabe |
| Modul prüfen, bei fokussiertem Editor | Command/Strg + Umschalt + Eingabe |
| Deklaration prüfen, bei fokussiertem Editor | Alt + Umschalt + Eingabe |
| Im Quellcode suchen | Command/Strg + F |
| Arbeitsbereichssuche | Command/Strg + Umschalt + F |
| Gehe zu Zeile | Alt + G |
| Gehe zu Definition | F12 |
| Definition vorschauen (Peek) | Alt + F12 |
| Gehe zu Implementierung | Alt + Umschalt + F12 |
| Alle Referenzen finden | Umschalt + F12 |
| Dokumentsymbole / Arbeitsbereichssymbole | Command/Strg + Umschalt + O / Alt + Umschalt + O |
| Aufrufhierarchie | Alt + Umschalt + H |
| Typ und Dokumentation anzeigen | Command/Strg + Umschalt + Leertaste |
| Zurück / Vorwärts navigieren | Strg + F12 / Strg + Umschalt + F12 |
| Nächste / vorherige Diagnose im Editor | F8 / Umschalt + F8 |
| Symbol dateiübergreifend umbenennen | F2 |
| Dokument formatieren | Alt + Umschalt + F |
| Vervollständigung anfordern | Strg + Leertaste |
| Haltepunkt umschalten | F9 |
| Debugger: Fortsetzen / Schritt über / Schritt in / Schritt aus / Stopp | F5 / F10 / F11 / Umschalt + F11 / Umschalt + F5 |
| Proof Infoview & CBGR-Heatmap öffnen | Alt + Umschalt + P |
| CBGR-Escape-Analyse untersuchen | Alt + Umschalt + E |
| Sichere CBGR-Referenz heraufstufen (`&T` → `&checked T`) | Alt + Umschalt + C |
| Agenten-Nachricht senden, bei fokussiertem Eingabefeld | Command/Strg + Eingabe |

**Typ und Dokumentation anzeigen** öffnet dasselbe LSP-Hover-Fenster wie die
Maus, einschließlich formatierter Signaturen und Dokumentation. Drücken Sie
Escape zum Schließen. Das Bewegen des Cursors oder Bearbeiten des Dokuments
schließt das Tastatur-Popup. Der Befehl ist auch in der Palette verfügbar und
kann neu belegt werden.

**Dokument formatieren** verwendet die gemeinsame Verum-LSP-Formatierungsoperation
und das konfigurierte Verum-Programm. Es bearbeitet den aktuellen Puffer ohne zu
speichern und erzeugt einen einzigen Rückgängig-Schritt. Wenn sich das Dokument
während der Formatierung ändert, verwirft Studio das veraltete Ergebnis.
Ungültige Bereiche, überlappende Änderungen und Änderungen, die ein
Unicode-Zeichen spalten, werden abgewiesen, bevor eine Änderung angewendet
wird. Der Formatierer hält Kommentare an denselben Code-Tokens und bewahrt die
Schreibweise von Literalen. Das Sortieren von Importen wird in Dateien mit
Kommentaren oder mehrzeiligen Tokens übersprungen. Ein Fehler des Formatierers
meldet seine Ursache und lässt den Puffer unverändert.

Öffnen Sie **Einstellungen → Tastenkürzel** oder drücken Sie F1, um
Tastenbelegungen zu suchen, zu bearbeiten oder zurückzusetzen. Geben Sie eine
Kombination wie `Mod+Shift+K` oder `F6` ein und drücken Sie dann die
Eingabetaste in diesem Feld oder wählen Sie das Übernehmen-Symbol. `Mod` folgt
der Plattform: Command unter macOS und sonst Strg. `Ctrl` und `Meta` wählen
explizite Modifikatoren; `Alt` und `Shift` können eine Taste qualifizieren.
Satzzeichen verwenden physische Tastennamen wie `Slash` oder `Comma`.
Belegungen folgen Tastenpositionen über Tastaturlayouts hinweg. Eine leere
Belegung deaktiviert das Tastenkürzel; Zurücksetzen stellt den Standard wieder
her. Ursprüngliche Studio-Kombinationen bleiben nach einer Neubelegung
reserviert, damit sie nicht unerwartet eine Browser-Aktion wie „Seite
speichern“ auslösen.

Widersprüchliche Studio-Belegungen in sich überschneidenden Kontexten werden
abgewiesen. Der Editor und das Agenten-Eingabefeld können sich ein Tastenkürzel
teilen, da ihre Eingabekontexte getrennt sind. Zentrale Editor-Befehle,
einschließlich Rückgängig, Wiederherstellen, Suchen und Vervollständigung,
nehmen an dieser Registrierung teil; ihre vorherigen Belegungen werden nach
einer Neubelegung nicht mehr ausgelöst. Native Textauswahl, Cursorbewegung und
die übrigen Bearbeitungskürzel des Editors funktionieren weiter. Eigene
Belegungen haben Vorrang vor diesen Editor-Standards. Browser- und
Betriebssystem-Reservierungen können dennoch verhindern, dass bestimmte
Kombinationen die Seite erreichen.

Präferenzen werden in diesem Browser gespeichert. Tooltips und
Barrierefreiheits-Hinweise zu Tastenkürzeln spiegeln die aktiven Belegungen
wider. Dialoge und Eingabemethoden-Komposition (IME) setzen die
Arbeitsbereich-Befehlsverarbeitung aus. Tab wechselt zwischen Steuerelementen;
verwenden Sie Pfeiltasten im Dateibaum, bei Ergebnis-Tabs und fokussierten
Trennern. Escape gefolgt von Tab lässt Sie den Editor verlassen, ohne eine
Einrückung einzufügen. Lokale Baum- und Paletten-Steuerelemente beachten
ebenfalls IME-Komposition und exakte Tastenmodifikatoren. Gedrückthalten der
Eingabetaste öffnet Dateien nicht wiederholt und führt Palettenbefehle nicht
mehrfach aus; Pfeilnavigation kann sich wiederholen. Im Dateibaum öffnet
Alt + Eingabe die Änderungsansicht einer geänderten Datei und bewirkt bei einer
unveränderten Datei nichts.

## Im Projekt navigieren und Änderungen prüfen {#navigate-a-project-and-review-changes}

Die Quellcode-Navigation behält Dateipositionen und Auswahlen für diese Sitzung
bei. Nutzen Sie die Zurück-/Vorwärts-Symbole oder deren Tastaturbefehle, um von
Definitionen, Diagnosen und Architektur-Links zurückzukehren. Bearbeitungen
passen Positionen innerhalb des aktuellen Puffers an. Das Abbrechen eines
Dateiwechsels bewahrt den Entwurf und das Verlaufsziel. Wenn eine gespeicherte
Datei extern geändert wurde, öffnet Studio den aktuellen Quellcode und meldet,
dass die veraltete Auswahl nicht wiederhergestellt wurde. Diese Befehle können
unter **Einstellungen → Tastenkürzel** neu belegt werden.

Der Explorer lädt Verzeichnisse erst, wenn Sie sie aufklappen, und unterstützt
die Dateiverwaltung im Arbeitsbereich (**Erstellen**, **Umbenennen** und
**Löschen** von Dateien und Ordnern mit Bestätigung und Pfadsicherheitsprüfung).
Geschlossene Teilbäume erfordern keinen initialen rekursiven Scan. Das Aufklappen von
Ordnern wird pro Arbeitsbereich gespeichert. Verwenden Sie die Pfeiltasten zum
Navigieren, Links/Rechts zum Einklappen oder Aufklappen, die Eingabetaste zum
Öffnen einer Datei und Pos1/Ende, um den ersten oder letzten sichtbaren Eintrag
zu erreichen. Die Eingabe eines Dateinamen-Präfixes verschiebt den Fokus
innerhalb des sichtbaren Baums. **Ordner einklappen** stellt die Wurzelansicht
wieder her.

Der Dateifilter sucht Pfade im gesamten Projekt, einschließlich geschlossener
Ordner. Geben Sie nach Command/Strg + P einen Pfad ein und drücken Sie die
Eingabetaste, um die erste passende Datei zu öffnen. Nach-unten/Nach-oben
bewegt den Fokus zum ersten/letzten sichtbaren Baumeintrag für die weitere
Tastaturnavigation. Ergebnisse behalten ihre Ordnerhierarchie bei. Die Suche
stoppt nach 200 Treffern oder 50.000 besuchten Einträgen und meldet eine
Kürzung; verfeinern Sie die Suchanfrage, um das Ergebnis einzugrenzen. Ein
einzelnes Verzeichnis kann höchstens 10.000 offengelegte Einträge enthalten.
Versteckte Pfade, Symlinks, `target`, `node_modules` und `llvm` sind von der
Navigation ausgeschlossen.

**Änderungen** filtert den Baum auf Git-Änderungen, einschließlich gelöschter
und nicht verfolgter Dateien. Ordnerzähler fassen geänderte untergeordnete
Einträge zusammen. Zweistellige Abzeichen halten den Status von Git-Index und
Arbeitsbaum getrennt fest: `M` bedeutet geändert, `A` hinzugefügt, `D`
gelöscht, `R` umbenannt und `??` nicht verfolgt; ein Punkt bedeutet auf dieser
Seite unverändert. Konfliktzustände bleiben sichtbar. Die Fußzeile
unterscheidet zwischen einem Git-Branch, einem Arbeitsbereich ohne Git und
einer nicht verfügbaren Git-Inspektion.

Wählen Sie ein Änderungsabzeichen oder drücken Sie Alt+Eingabe auf einer
geänderten Datei, um sie zu prüfen. **Gestaged** vergleicht den Index mit
HEAD; **Arbeitsbaum** vergleicht gespeicherte Dateien mit dem Index. Eine nicht
verfolgte Datei zeigt ihren vollständigen gespeicherten Text. Ungespeicherte
Editor-Entwürfe haben einen eigenen Punkt und sind nicht Teil eines der beiden
Git-Vergleiche. Direkt aus der Änderungsansicht unterstützt Studio das
**Staging** (`workspace.git_stage`), **Unstaging** (`workspace.git_unstage`)
und **Committen** (`workspace.git_commit`) geprüfter Änderungen; destruktive
Reset- und Discard-Operationen bleiben außerhalb von Studio.
Der Status aktualisiert sich automatisch über Live-Arbeitsbereichsereignisse,
solange die Seite sichtbar ist; **Dateien aktualisieren** fordert eine sofortige
Aktualisierung an. Eine Aktualisierung bewahrt
bestehende Dateizeilen, Tastaturfokus und Schaltflächen zur Änderungsprüfung.
Verschwindet eine fokussierte Datei, wandert der Fokus zu einem verbleibenden
übergeordneten oder benachbarten Eintrag; ein leerer Baum setzt den Fokus auf
den Dateifilter zurück. Git-Status und Patches beschreiben den Zeitpunkt ihres
Einlesens, keinen atomaren Repository-Schnappschuss.

### Checkpoints und Arbeitsbereichssuche {#checkpoints-and-workspace-search}

**Arbeitsbereichssuche** (`Command/Strg + Umschalt + F`) öffnet ein andockbares
Suchpanel zur Suche über gespeicherte Arbeitsbereichsdateien mit regulären
Ausdrücken, Ganzwortsuche, Groß-/Kleinschreibungs-Umschaltern sowie
Include-/Exclude-Pfadfiltern. Die Auswahl eines Treffers springt direkt zur
Datei und Zeile.

**Checkpoints** halten den Dateizustand des Arbeitsbereichs unter
`.verum-studio/checkpoints/` fest, damit Sie vor umfangreichen Bearbeitungen
oder Refactorings sicher experimentieren können:

- `checkpoint.create` erfasst einen benannten Schnappschuss verfolgter Arbeitsbereichsdateien.
- `checkpoint.list` zeigt aufbewahrte Checkpoints mit Zeitstempeln und Dateianzahl an.
- `checkpoint.diff` zeigt eine Live-Unified-Diff-Vorschau zwischen einem Checkpoint und dem aktuellen Arbeitsbereich.
- `checkpoint.restore` setzt Dateien auf den Checkpoint zurück und lädt betroffene geöffnete Editor-Tabs sauber neu.

Dateiübergreifende Bearbeitungen (wie das dateiübergreifende `F2`-Umbenennen
und verifizierte Agenten-Änderungssätze) erstellen automatisch einen
Pre-Apply-Checkpoint, bevor Änderungen auf den Datenträger geschrieben werden.

Studio betreibt außerdem einen Dateisystem-Watcher, der mit dem Language Server
verbunden ist (`didChangeWatchedFiles`), und überträgt Live-Diagnosen,
Watcher-Ereignisse, Git-Aktualisierungen sowie Debug-/Test-Benachrichtigungen
über einen authentifizierten Server-Sent-Events-Stream (`GET /events`) an
verbundene Tabs.

Die geprüften Agenten-Werkzeuge `verum_files` und `verum_changes` verwenden
dieselben Verzeichnis-, Pfadsuch- und Git-Dienste. Die Dateisystem-Erkennung
begründet keine Compiler-Analyse oder Beweisabdeckung. Verum-Quellvorschläge
behalten ihre reine Quellfähigkeit und Revisionsprüfung bei.

Beim Öffnen, Neuladen oder Erstellen eines Dokuments wird geprüft, ob sich der
aktuelle Entwurf geändert hat, während ein Lesevorgang oder eine Bestätigung
ausstand. Wenn Sie weitertippen, behält Studio diesen Entwurf bei und meldet,
dass der Übergang wiederholt werden muss. Das Speichern eines Entwurfs bewahrt
ebenfalls Bearbeitungen, die vorgenommen wurden, während die Speicheranfrage
unterwegs war.

## Projekt-Lint prüfen {#review-project-lint}

<StudioShot view="diagnostics" hydrate="visible" locale="de" />

Öffnen Sie **Ergebnisse → Diagnosen** und wählen Sie **Projekt-Lint**. Studio
scannt gespeicherte Verum-Quelltexte im gesamten Arbeitsbereich und wendet die
Lint-Konfiguration jedes Pakets an. Suchen Sie nach Dateipfad, Regel, Meldung
oder Vorschlag. Wählen Sie einen Schweregrad, um die Ergebnisse einzugrenzen.
Der Tab zeigt die Trefferanzahl und die Gesamtzahl an, wenn ein Filter aktiv
ist. Die Zusammenfassung zeigt außerdem, wie viele Treffer auf dem Bildschirm
zu sehen sind und wie viele Dateien der Parser akzeptiert hat. Wählen Sie einen
Befund aus, um seine Quellposition zu öffnen.

Verwenden Sie doppelte Anführungszeichen, um nach einer exakten Phrase
innerhalb eines Felds zu suchen. Sie können eine Phrase mit einzelnen Wörtern
kombinieren. Zum Beispiel passt `main.vr "unused import"` auf den Pfad und die
Phrase im selben Befund. Die Suche ignoriert Groß- und Kleinschreibung. Ein
öffnendes Anführungszeichen gruppiert den restlichen Text, während Sie tippen.

Drücken Sie die **Eingabetaste** im Projektsuchfeld, um den ersten angezeigten
Befund zu öffnen. **Umschalt + Eingabe** öffnet den letzten angezeigten Befund.
Wählen Sie **Weitere Befunde anzeigen**, um die nächste Gruppe in die
Tastaturnavigation einzubeziehen.

Verwenden Sie **Sichtbare Diagnosen kopieren** neben den Projektfiltern, um
die angezeigten Befunde in Reihenfolge zu kopieren. **Weitere Befunde
anzeigen** fügt dem Bericht die nächsten Treffer hinzu. Jeder Eintrag enthält
Schweregrad, Regel, arbeitsbereichsrelativen Pfad und Meldung sowie die
einsbasierte Zeile und Spalte und die **Empfohlene Aktion**, sofern verfügbar.
Der Bericht schließt Änderungs-Payloads, Quell-Hashes und ungespeicherte
Änderungen aus. Aktualisieren Sie die Inspektion, nachdem Sie gespeicherte
Quelltexte geändert haben.

Klappen Sie **Dateien, die nicht geparst werden konnten** auf, um jede
betroffene Datei zu öffnen, selbst wenn ihre Befunde herausgefiltert wurden oder
auf einer späteren Seite stehen. Wenn eine Datei nicht geparst werden konnte
und der Bericht keine Parser-Diagnose dafür enthält, zählt Studio einen Fehler
für diese Datei. Regeln, die Text scannen, können dennoch andere Befunde
melden.

**Empfohlene Aktion** zeigt den Hinweis des Linters unterhalb der Meldung an.
Wenn der Linter auch Änderungen bereitstellt, wählen Sie **Vorgeschlagene
Änderung prüfen**, um den exakten Text einzusehen, den die Regel ändern würde.
**In Editor übernehmen** erzeugt eine einzelne rückgängig machbare Änderung.
Speichern Sie die Datei, wenn die Änderung bereit ist. Wenn sich der Quellcode
nach der Inspektion geändert hat, aktualisieren Sie den Bericht, bevor Sie die
Änderung anwenden.

Die Befehlspalette stellt **Projekt mit Linter inspizieren** bereit. Agenten
verwenden `verum_lint` und Kommandozeilen-Clients verwenden
`verum lint --inspect`. Jeder Bericht enthält den Quell-SHA-256 und
UTF-16-Änderungsbereiche für jede betroffene Datei. Im JSON-Bericht enthält
das optionale Feld `finding.suggestion` Klartext. Ein Befund kann einen
Vorschlag ohne maschinell anwendbare Änderungen haben. Der Language Server
fügt den Vorschlag in einer eigenen Zeile der Diagnosemeldung an.

### Nativer Test-Runner {#native-test-runner}

Studio integriert einen **nativen Test-Runner** im Bereich Ergebnisse, um
`@test`-Suiten im gesamten Arbeitsbereich zu erkennen und auszuführen, ohne den
Editor zu verlassen. Filtern Sie Tests nach Name oder Modul, inspizieren Sie
den Pass-/Fail-/Skipped-Status sowie Fehlerdiagnosen pro Test und springen Sie
direkt zu fehlgeschlagenen Zusicherungen. Agenten rufen denselben Runner über
`verum_test` auf.

## Sprache der Benutzeroberfläche wählen {#choose-an-interface-language}

Öffnen Sie **Einstellungen**, um Englisch oder Russisch zu wählen und den
Arbeitsbereichspfad, die Serveradresse sowie den Verbindungsstatus einzusehen.
Studio folgt anfangs einer unterstützten Browsersprache und merkt sich eine
explizite Wahl. Das Umschalten aktualisiert die Oberfläche,
Barrierefreiheits-Bezeichnungen und die Editorsuche, ohne den Arbeitsbereich
neu zu laden oder Entwürfe, Rückgängig-Verlauf oder aktive Operationen zu
verwerfen. Quellcode, Compiler-Diagnosen, Beweisberichte und
Agenten-Antworten behalten ihren ursprünglichen Text bei.

## Build der Standardbibliothek untersuchen {#inspect-a-standard-library-build}

Wählen Sie unter **Einstellungen → Standardbibliotheksbericht** ein lokales
Build-Log mit einer einzelnen `[stdlib-unavailable]`-Zeile oder eine JSON-Datei
mit dem Bericht aus dieser Zeile. Der Browser liest die ausgewählte Datei
lokal. Die Summen beschreiben den Build, der den Bericht erzeugt hat. Eine
leere Liste lässt das Laufzeitverhalten ungetestet.

Filtern Sie nach einem beliebigen Teil eines Modul-, Funktions- oder
Operationsnamens. Die Suche ignoriert Groß- und Kleinschreibung. Passende
Gruppen klappen auf und die gefilterte Anzahl erscheint getrennt von den
Build-Summen. Jeder Eintrag gibt den Byte-Offset im Modulquelltext an, der für
diesen Build verwendet wurde. **Filter löschen** stellt die vorherigen Gruppen
wieder her. Die Auswahl eines anderen aktuellen Berichts leert die Suche.

Um Builds zu vergleichen, wählen Sie die ältere Datei unter **Vorheriger
Bericht (optional)**. Studio listet auf, welche Operationen hinzugekommen sind,
welche verschwunden sind und welche bestehen bleiben. Es gruppiert wiederholte
Aufrufe nach Modul, Funktion und Operation. Das Verschieben eines Aufrufs an
einen anderen Byte-Offset lässt seine Anzahl unverändert.

Der Vergleich umfasst beide vollständigen Berichte. Das Suchfeld filtert nur
den aktuellen Bericht. Wählen Sie **Vorherigen Bericht entfernen**, um zu einem
einzelnen Build zurückzukehren. Ein Aufruf kann verschwinden, wenn ein Modul
den Build verlässt; verwenden Sie daher einen separaten Laufzeittest, um zu
bestätigen, dass eine Funktion arbeitet.

## Skript erkunden {#explore-a-script}

Das Starter-Experiment ist ein vollständiges Verum-Skript:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Wählen Sie **Ausführen**, um es über den stdin-Skript-Einstieg der CLI
auszuführen. Die Ausgabe ist `42`. Der übermittelte Puffer wird auch dann
ausgeführt, wenn er nicht gespeichert wurde. Der Skriptmodus verwendet dieselbe
Sprach- und Standardbibliothek-Implementierung wie die CLI; Studio übersetzt
Experimente nicht in eine andere Sprache.

Öffnen Sie **Ausführungsoptionen**, um **Quellmodus**, das Wandzeit-Budget und
Skript-Berechtigungen festzulegen. **Quelldeklarationen** bewahrt die
Modulsyntax und erkennt einen Skript-Header. **Skript-Einstieg** erlaubt
explizit Top-Level-Anweisungen im aktuellen Dokument. Diese Wahl gilt gemeinsam
für Editor-Analyse, Ausführen und Prüfen; sie ändert nicht, wie importierte
Dateien geparst werden. Die Auswahl gilt für den aktuellen Browser-Tab.
Verwenden Sie den Skript-Header, wenn die Absicht mit der Datei mitreisen
muss. Beweisoperationen erfordern **Quelldeklarationen**.

**Quell- / CLI-Standards** bewahrt die Frontmatter-Richtlinie der CLI; ohne
explizite Richtlinie kann die Ausführung uneingeschränkt sein. **Alle
Freigaben verweigern** übergibt `--deny-all` und löscht Freigaben
einschließlich derer im Frontmatter. **Alle Freigaben erlauben** übergibt
`--allow-all`. Dies sind Richtlinienkontrollen des Interpreters, keine
Betriebssystem-Isolation: die Abdeckung hängt von der Laufzeitoperation ab und
schränkt nicht jeden FFI- oder verschachtelten Ausführungspfad ein. Führen Sie
nur vertrauenswürdigen Code aus.

**Ausführungsplan prüfen** zeigt Quell-Hash, ausführbare Datei, Budget und
ausgewählten Modus an, ohne einen Prozess zu starten. Das Bearbeiten des
Quellcodes oder der Ausführungseinstellungen macht den angezeigten Plan
ungültig. Jeder Lauf behält denselben Vertrag in seinem Beleg bei; ein älterer
Beleg ohne aufgezeichneten Berechtigungsmodus wird als **Nicht aufgezeichnet**
angezeigt. Modul- und Beweisprüfungen lehnen Überschreibungen von
Skript-Berechtigungen ab, statt sie stillschweigend zu ignorieren.
Agenten-Werkzeuge verwenden denselben Planer und Starter: `verum_plan` prüft
eine Anfrage, während die Ausführung weiterhin dem bestehenden menschlichen
Prüfablauf folgt.

**Modul prüfen** führt `verum check` auf einem Quellcode-Schnappschuss aus.
Verwenden Sie es für Modul-Quellcode wie:

```verum
fn main() {
    print(42);
}
```

Der Skript-Header wählt das Skript-Parsing für CLI, LSP und Studio aus. Bloße
Top-Level-Anweisungen erfordern **Skript-Einstieg** in Studio. Ein Wechsel des
Modus macht Analyse und Pläne auch dann ungültig, wenn die Quell-Bytes
unverändert bleiben. Belege zeichnen den Modus auf: ein anderer Modus oder ein
älterer Beleg ohne aufgezeichneten Modus kann nicht als Nachweis für das
aktuelle Dokument vorgelegt werden.

Studio serialisiert seine eigenen Speichervorgänge und vergleicht die
Datenträger-Revision mit der Revision, die Sie geöffnet haben, bevor eine Datei
ersetzt wird. Eine erkannte externe Änderung verweigert das Speichern und
belässt Ihren Entwurf zur Prüfung verfügbar. Dies ist eine optimistische
Konflikterkennung: ein unabhängiger Schreiber kann dennoch im Wettlauf mit der
Dateisystem-Ersetzung stehen. Vermeiden Sie gleichzeitige Schreibvorgänge,
während Änderungen angewendet werden. Der Editor öffnet und speichert außerdem
reguläre UTF-8-Projekttextdateien bis zu 512 KiB. Ausführen, Prüfen und
Beweisen gelten für `.vr`-Quelltexte; begleitender Text nutzt reine
Textbearbeitung ohne Verum-Diagnosen. Versteckte Pfade, Traversierung in
übergeordnete Verzeichnisse, Binärinhalte und Symlinks werden abgewiesen.

## Interaktiver VBC-Debugger {#interactive-vbc-debugger}

Studio enthält einen integrierten **interaktiven VBC-Stufe-0-Debugger**, um
Verum-Programme direkt aus dem Editor heraus schrittweise auszuführen:

- **Haltepunkte**: Klicken Sie in den Editor-Gutter oder drücken Sie **F9**, um Haltepunkte auf ausführbaren Zeilen umzuschalten.
- **Ausführungssteuerung**: Starten oder Fortsetzen mit **F5**, Schritt über mit **F10**, Schritt in mit **F11**, Schritt aus mit **Umschalt + F11**, Stoppen mit **Umschalt + F5** oder Pausieren einer laufenden Sitzung (`debug.pause`).
- **Aufrufstapel, Variablen und Register**: Inspizieren Sie bei jedem Halt aktive Stack-Frames, lokale Bindungen und VBC-Register. CBGR-Referenzen werden mit Inline-**CBGR-Referenz-Pills** dargestellt, die Stufe (`&T`, `&checked T`, `&unsafe T`), Referenzart, Generation, Epoche, Fähigkeiten und Lebendigkeitszustand anzeigen.
- **Konsole & Ausdrucksauswerter**: Verfolgen Sie erfasste `stdout`- und `stderr`-Ausgaben live neben dem **Ausdrucksauswerter** (`debug.evaluate`) zum Abfragen von Werten im aktiven Frame.
- **CBGR-Telemetriezähler**: Verfolgen Sie während der Ausführung Live-CBGR-Prüfungszähler, Stufenaufschlüsselungen und Fehlerzähler in der Telemetrieleiste des Debuggers.

## Laufzeitdiagnosen untersuchen {#inspect-runtime-diagnostics}

Wählen Sie **Mit Laufzeitdiagnosen ausführen** in der Befehlspalette oder
aktivieren Sie **Laufzeitdiagnosen aufzeichnen** in den Ausführungsoptionen. Der
Befehl kann eine eigene Belegung unter Tastenkürzel erhalten. Das geprüfte
Agenten-Werkzeug `verum_run` akzeptiert dieselbe Option
`runtime_diagnostics: true` und liefert denselben Beleg zurück. Verwenden Sie
ein Verum-Programm, das `--runtime-report` unterstützt.

**Methoden-Dispatch-Messungen** zeichnet ausgeführte
VBC-`CallM`-Dispatches (Verum Bytecode) in diesem Interpreter auf. Jede Zeile
identifiziert Modulinstanz, Aufrufer, Bytecode-Position, Methodenselektor und
Ergebnis, zusammen mit einer Aufrufanzahl sowie der gesamten und maximalen
Handler-Zeit in Nanosekunden. Die Zeilen sind nach gesamter Handler-Zeit
sortiert. Dies ist die Zeit innerhalb des Methoden-Dispatch-Handlers: ein
Aufruf, der in den Frame einer anderen Funktion eintritt, schließt deren
spätere Ausführung nicht ein. Synchrone verschachtelte Aufrufe können sich
überlappen, sodass die Addition aller Zeilen nicht die gesamte Programmzeit
ergibt. Die begrenzte Aufzeichnung behält bis zu 64 verschiedene
Stellen-/Ergebniszeilen bei und meldet verworfene Aufrufe explizit. Statisch
aufgelöste Aufrufe und andere Instruktionen werden nicht als `CallM` gezählt.

Die Operation behält einen begrenzten Bericht von CBGR-Fehlern
(Capability-basierte Generationenreferenzen) bei, die vom Tabellen-Dispatcher
dieses Interpreters zurückgegeben wurden. Untersuchen Sie Fehlerart, Register
oder opake Adresse, Generations- oder Epochenwerte sofern verfügbar, Funktion
und Bytecode-Position. Zähler bleiben Dezimal-Strings, damit JSON-Parser sie
nicht runden. Der Bericht gibt an, ob CBGR-Prüfungen zu Beginn der
Aufzeichnung aktiviert waren. Höchstens 256 Dispatch-Beobachtungen werden
behalten; eine volle Aufzeichnung meldet verworfene Beobachtungen explizit. Ein
einzelner Fehler kann an mehreren Aufrufgrenzen erscheinen.

**Task-Warteschlange** zeigt einen Schnappschuss von bis zu 64 aktuellen
kooperativen Tasks, einschließlich Tasks, deren Handles verworfen wurden. Jede
Zeile behält ihre Task-ID, den aktuellen Scheduler-Status und die tatsächliche
Einstiegsfunktion, wenn ein Frame betreten wurde. Fehlgeschlagene Tasks zeigen
denselben aufgezeichneten Interpreter-Fehler, den ein wartender Aufrufer
erhält. Fehlertext ist auf 2048 UTF-8-Bytes begrenzt; Kürzungen und ausgelassene
ältere Tasks werden explizit ausgewiesen. Ein abgeschlossener Task kann einen
Anwendungsfehlerwert zurückgeben. Abschluss begründet keine Korrektheit.

Der Schnappschuss wird gesammelt, wenn der CLI-Lauf endet; es handelt sich
nicht um Live-Telemetrie eines laufenden Servers. Nursery-Jobs und native
Worker-Threads liegen außerhalb dieser Aufzeichnung. Ein älteres Programm kann
Task-Beobachtungen vollständig weglassen; ihr Fehlen bedeutet nicht, dass null
Tasks liefen. Die Aufzeichnung verändert weder das Scheduling, noch propagiert
sie einen abgekoppelten Fehlschlag in den Eltern-Task oder verkürzt die
Lebensdauer von Task-Handles.

Der serialisierte JSON-Bericht unterliegt einem gemeinsamen Limit von
**1 MiB**. JSON-Escaping zählt gegen dieses Limit. Falls erforderlich,
entfernt der Export ganze Beobachtungen und meldet getrennte Zähler für
ausgelassene CBGR-Einträge, Methodenstellen und Task-Ergebnisse. Diese kommen zu
den Zählern für verworfene Aufrufe und ältere Tasks der Aufzeichnung hinzu.
Beibehaltene Fehler und Messungen werden nicht umgeschrieben, um in das Limit
zu passen. Quell- und Laufidentität bleiben intakt. CBGR- und Methodeneinträge
behalten ihr ursprüngliches Präfix; Task-Einträge behalten die jüngsten
Einträge. Leere Abschnitte mit Auslassungen beweisen nicht, dass keine Fehler
aufgetreten sind.

Der `verum.runtime-report/2`-Umschlag erfordert eine `export_loss`-Abrechnung,
einschließlich Nullzählern. Studio liest auch Berichte der Version 1, deren
fehlende Exportabrechnung keine Byte-Budget-Garantie begründet. Konsumenten,
die nur Version 1 verstehen, müssen Version 2 ablehnen, anstatt deren
Verlust-Metadaten stillschweigend zu ignorieren.

Der Bericht muss sowohl zur Operations-ID als auch zum übermittelten
Quell-Hash passen. Fehlende, fehlerhafte oder nicht passende Berichte bleiben
unverfügbar. Sie können nicht zu einer leeren erfolgreichen Aufzeichnung werden.
Dies sind Diagnoseaufzeichnungen eines vertrauenswürdigen lokalen Prozesses,
keine manipulationssicheren Zertifikate für feindliche Programme.

**Quellzeile anzeigen** öffnet die aufgezeichnete Arbeitsbereichsdatei, wenn ein
exakter Source-Map-Eintrag sie identifiziert. Studio prüft die Quellrevision,
bevor es die Zeile auswählt, und berücksichtigt den synthetischen Skript-Header
der CLI. Bei Abhängigkeiten und zwischengespeichertem Bytecode ohne passende
Source-Map zeigt der Bericht Bytecode-Positionen.

Diese Aufzeichnung verfolgt weder Allokationslebensdauern noch erfolgreiche
Referenzprüfungen, andere Interpreter-Instanzen oder native/AOT-Ausführung. Eine
leere CBGR-Aufzeichnung ohne Aufzeichnungs- oder Exportauslassungen bedeutet,
dass kein abgedeckter CBGR-Fehler beobachtet wurde; sie ist kein Beweis für
Speichersicherheit.

## Beweisnachweise untersuchen {#inspect-proof-evidence}

<StudioShot view="proof" hydrate="visible" locale="de" />

Öffnen Sie das Identitätsbeispiel. Wählen Sie in den **Ausführungsoptionen**
unter **Beweisumfang** die Option **Logisches Theorem**, wählen Sie `identity`
unter **Beweisdeklaration** und wählen Sie **Deklaration prüfen**:

```verum
theorem identity(A: Type, x: A): A proof = x;
```

Der Quell-Worker prüft diese Deklaration mithilfe des expliziten
[logischen Profils `verum-source-pi-id/1`](./native-proof-replay.md).
Die Deklarationsauswahl stammt aus der aktuellen Compiler-Analyse. Sie bietet
logische Theoreme, Lemmata und Korollare für den logischen Umfang sowie
Funktionen mit Nachbedingungen für den finiten Umfang an. Axiome und
mehrdeutige doppelte Namen werden nicht angeboten. Die Erkennung impliziert
nicht, dass eine Deklaration unterstützt oder bewiesen ist; der ausgewählte
Verifizierer prüft sie unabhängig.

Studio merkt sich den Beweisumfang und die Auswahl getrennt für jedes Dokument
innerhalb der verbundenen Sitzung. Ein einzelnes eindeutiges Ziel wird bei der
ersten Verwendung ausgewählt. Bearbeitungen machen Beweisaktionen ungültig, bis
eine frische Analyse eintrifft. Das Entfernen oder Umbenennen einer
ausgewählten Deklaration erfordert die Wahl eines aktuellen Ziels; Studio
ersetzt nicht stillschweigend durch eine andere Deklaration. Das Sperren der
Sitzung löscht die Auswahlen.

Das Ändern des Beweisterms von `x` zu `A` führt zu einer Zurückweisung. Dies
ist ein logisches Beweisurteil; es begründet weder eine Entsprechung zur
Laufzeitimplementierung noch einen empirischen Nutzen.

Um einen gewöhnlichen Funktionsrumpf und seine Verträge zu prüfen, wählen Sie
**Finiter Funktionsvertrag** und wählen Sie die Funktion aus. Das
[finite Quellprofil](./native-proof-replay.md#finite-source-function-contracts)
prüft boolesche und feldlose Varianten-Funktionen, einschließlich abgesicherter
Aufrufe von mit Verträgen versehenen Hilfsfunktionen. Ein erfolgreiches
Ergebnis listet die geprüften Funktionsverträge und Aufrufverpflichtungen mit
ihren Eigentümern und Aufgerufenen auf. Klappen Sie **Vollständiger
Prüfbericht** auf, um die exakten Quellbereiche und das Beweisbündel
einzusehen.

Aktivieren Sie bei einem endlichen Vertrag **Check for admissible inputs**, um die Existenz von Argumenten für `requires` gesondert zu beweisen. Ist der Eingabebereich leer, meldet Studio diese Prüfung auch bei gültiger Implikation als fehlgeschlagen. Wiederholen Sie die Prüfung, um ein gespeichertes Ergebnis zu bestätigen.

Verwenden Sie **Beweisposition anzeigen** neben einer Deklaration,
Verpflichtung oder verorteten Diagnose, um deren exakten Quellbereich
auszuwählen. Aufrufverpflichtungen zeigen die Aufrufstelle; Funktionsverträge
zeigen ihre Deklaration. Die Navigation kann die aufgezeichnete Datei erneut
öffnen. Studio verifiziert die Quell- und Bereichs-Hashes, bewahrt
Unicode-Zeichengrenzen und prüft die Editor-Revision erneut, bevor es die
Auswahl verschiebt.

Jedes Ergebnis zeichnet sein ausgewähltes Profil, die Deklaration und die
Quellrevision auf. Das Bearbeiten des Puffers markiert ein älteres Ergebnis als
zu einer anderen Revision gehörig. Studio validiert die Worker-Antwort anhand
dieser Anfrage, der aktuellen Quellelaborator- und nativen Prüf-Identitäten
sowie vollständiger, konsistenter nativer Nachweise. Deklarations- und
Abhängigkeitsbereiche müssen auf denselben Hash wie der erfasste Quellcode
abbilden; Aufrufbereiche müssen innerhalb ihrer erfassten umschließenden
Deklaration liegen und auf einen erfassten Aufgerufenen verweisen. Ein
Exit-Code null oder ein Statusfeld `verified` allein reicht nicht aus. Ein
gespeicherter Erfolg, dem diese Bindung fehlt — einschließlich Nachweisen einer
anderen Prüfer-Version —, wird bei der Wiederherstellung nicht schlüssig. Der
konfigurierte Worker und die lokale Nachweisspeicherung bleiben
vertrauenswürdig; diese Konsistenzprüfungen sind keine digitalen Signaturen und
kein unabhängiger Beweis der Worker-Implementierung.

Nicht unterstützte Quellkonstrukte bleiben von abgelehnten Verträgen getrennt.
Ein Worker-Absturz sowie ein nicht passender oder fehlender Bericht sind nicht
schlüssig; das Ausschöpfen eines Ressourcenlimits ist kein abgelehntes Theorem.
Beweisartefakte besitzen das Ausgabebudget des Quell-Workers, getrennt von
gewöhnlichem Prozesstext, sodass vollständige geprüfte Bündel nicht auf das
Konsolenstrom-Limit gekürzt werden. Studio dekodiert Worker-Berichte
(`SourceReport::decode_for`) und persistierte Beweis-Job-Quittungen
(`decode_bounded_json` mit `RECEIPT_JSON_NESTING_LIMIT` und strukturellen
`AdmissionLimits`-Budgets) über eine begrenzte iterative JSON-Envelope-Prüfung
auf gewöhnlichen Stacks, sodass tiefe Beweisberichte mit mehr als 128
JSON-Containern sowohl im laufenden Betrieb als auch beim Neuladen nach einem
Neustart sauber validiert werden.

### Proof Infoview und CBGR-Heatmap {#proof-infoview-and-cbgr-heatmap}

Neben dem quellgebundenen Replay stellt Studio zwei von der Compiler-Analyse
angetriebene Live-Panels für formale Methoden bereit:

- **Interaktiver Proof Infoview** (**Alt + Umschalt + P**): Folgt dem Cursor in
  Theoremen, Lemmata und mit Verträgen versehenen Funktionen, um offene
  Beweisziele, Hypothesen und solver-agnostische Taktikvorschläge anzuzeigen.
  Eine Inline-**Taktik-Test-REPL** erlaubt das Ausprobieren von
  Kandidatentaktiken gegen das aktuelle Ziel ohne Änderung des Puffers,
  während Redlichkeitsbanner auf **transitive Axiome** oder Warnungen vor
  **unbewiesenen Abhängigkeiten** (`admit` / `sorry` / unverifizierte
  Aufrufziele) hinweisen, welche die Deklaration betreffen.
- **CBGR-Escape-Analyse & Referenz-Heatmap** (**Alt + Umschalt + E** für die Escape-Analyse; **Alt + Umschalt + P** für Proof Infoview & CBGR-Heatmap): Blendet die Stufen der
  Escape-Analyse direkt im Editor ein, sodass Sie Standard-`&T` (Stufe 0),
  vom Compiler bewiesene `&checked T` (Stufe 1) und `&unsafe T` (Stufe 2) auf
  einen Blick unterscheiden können. Für Referenzen, die der Compiler als
  escape-sicher bewiesen hat, drücken Sie **Alt + Umschalt + C** (oder nutzen
  die Inline-Code-Aktion) für eine sichere Ein-Klick-Heraufstufung von `&T`
  nach `&checked T`.

## Mit einem Agenten arbeiten {#work-with-an-agent}

Wählen Sie in Collaborator einen Provider und dann **Verbinden**. Codex
verwendet eine lokale Codex-CLI mit app-server v2 und dynamischen Werkzeugen.
Antigravity verwendet eine lokale `agy`-CLI, die das Agent Client Protocol (ACP)
über `agy acp` unterstützt. Beim Verbinden werden das Protokoll und die
gespeicherte Provider-Sitzung geprüft. **Anmelden** verwendet den eigenen
Konto-Ablauf des Providers, ChatGPT für Codex oder Google für Antigravity.
Studio verwaltet für jeden Provider ein eigenes Profil im lokalen
Anwendungsdaten-Verzeichnis des Betriebssystems unter `VerumStudio`. Es gelten
Kontozugriff und Abonnementlimits.

Antigravity erhält den von Ihnen gesendeten Text und nutzt das Standardmodell
des Kontos. Es läuft in einem privaten Arbeitsverzeichnis. Studio prüft die
Werkzeugeinschränkungen des Profils, bevor eine Eingabeaufforderung
weitergeleitet wird. Ein führendes `/` ruft die Befehlssyntax der CLI auf,
daher weist Studio eine solche Eingabe in einer Textunterhaltung ab.

Wählen Sie eine Rolle, bevor Sie die erste Nachricht senden. Ein
Codex-**Autor** erhält den ausgewählten Editor-Puffer, einschließlich
ungespeicherter Änderungen, und dessen gespeicherte Revision. Er kann eine
Quellcode-Ersetzung vorschlagen oder einen Verum-Lauf, eine Prüfung oder einen
Beweis anfordern. Prüfen Sie den exakten Vorschlag, bevor Sie ihn annehmen.
Eine Ersetzung erfordert die erwartete Datenträger-Revision.

Für `verum_run`, `verum_check` und `verum_proof` erstellt der Host den Plan
aus genau der Anfrage, die im aktiven Zug des Autors auf Freigabe wartet.
Klappen Sie **Exakten Quellcode prüfen** auf, um den übermittelten Text zu
lesen. Überprüfen Sie Pfad und SHA-256, das ausführbare Programm, den
Parsing-Modus und das Zeitlimit. Läufe zeigen außerdem den
Skript-Berechtigungsmodus und die Einstellung für Laufzeitdiagnosen an.
Beweisprüfungen zeigen die Deklaration und das Beweisprofil. Die Vorschau
belässt die Anfrage ausstehend. Schlägt sie fehl, ist **Ablehnen** die einzige
verfügbare Aktion. Wenn die Operation abgeschlossen ist, enthält ihre
Werkzeugantwort den vollständigen Beleg und meldet nur bei dem Status
`succeeded` Erfolg. Lesen Sie den Prüfbericht für ein Beweisurteil. Der Beleg
zeichnet die Verbindung, die Konversation und den Zug sowie die vom Host
ausgestellte `review_id` für die genehmigte Anfrage auf. Wählen Sie
**Operationsbeleg öffnen** bei der abgeschlossenen Anfrage, um deren Beleg
unter **Ergebnisse** einzusehen. Beim Anhängen der Operation an ein
Nachweispaket werden diese Kennungen wie aufgezeichnet aufgenommen. Bei älteren
Agenten-Belegen ohne Review-ID ist der Zug die spezifischste verfügbare
Kennung.

Verwenden Sie einen Codex-**Prüfer** für eine unabhängige Bewertung. Geben Sie
ihm die Frage, das erwartete Verhalten und alle Lauf-IDs, die er untersuchen
soll. Studio sendet den ausgewählten Pfad und die gespeicherte Revision mit
der Aufgabe. Der Prüfer kann den gespeicherten Code, Git-Änderungen,
Compiler-Diagnosen, Definitionen und aufbewahrte Operationsbelege einsehen.
Der Host beschränkt diese Rolle während der gesamten Konversation auf geprüfte
Lesezugriffe. Um eine unabhängige Prüfung auszuführen, während der Autor
arbeitet, wählen Sie **Neue Konversation**, wählen Sie **Prüfer** und senden
Sie die Prüffrage. Nutzen Sie die Auswahl **Konversation** oder den
Tastaturbefehl **Konversation wechseln**, um zwischen ihnen zu wechseln. Jede
Konversation behält ihren eigenen Entwurf, ihr Transkript und ihren
Ereignisverlauf. Eine Hintergrund-Prüfanfrage erscheint im Collaborator-Panel.
Wechseln Sie zu deren Konversation, um sie einzusehen und zu genehmigen.
**Stopp** unterbricht den ausgewählten Zug. Diese Konversationen gehören zum
aktuellen Browser-Tab und zur Provider-Sitzung.

Verwenden Sie **Nachricht weiterleiten…** bei einer abgeschlossenen
Agenten-Antwort, um sie mit einer anderen Konversation zu teilen. Wählen Sie
den Empfänger aus und prüfen Sie den exakten Text. Studio identifiziert sowohl
Absender als auch Empfänger anhand der Provider-Verbindung und Konversations-ID,
wählt die Antwort über ihre Ereignis-Sequenznummer aus und prüft den SHA-256
ihres UTF-8-Texts. **An Posteingang senden** speichert die genehmigte
Nachricht im Postfach des Projekts. Öffnen Sie **Geteilte Nachrichten**, um den
zugestellten Text zu lesen. **Gesamtes Projekt** ermöglicht es dem Bediener,
eine Übertragung noch zu finden, nachdem die ursprüngliche Provider-Sitzung
beendet wurde. Die Zustellung überlässt den nächsten Zug des Empfängers dem
Bediener.

Ein Codex-Autor kann eine Übertragung mit `verum_handoff` vorschlagen. Der
Bediener prüft dieselbe Nachricht vor der Zustellung. Ein Codex-Autor oder
-Prüfer kann `verum_inbox` anfordern, um sein eigenes Postfach zu lesen. Öffnen
Sie für eine Antigravity-Konversation **Geteilte Nachrichten** und fügen Sie
das empfangene Zitat vor dem Senden in den Entwurf ein.

Klappen Sie **Aktionsreihenfolge** in Collaborator auf, um die ausgewählte
Konversation zu untersuchen. Der Host verfolgt jede Review-ID über
verschachtelte Aufrufe hinweg. Er prüft, dass die Genehmigung der Ausführung
vorangeht und dass das Ergebnis zu demselben Werkzeug, demselben Zug und
derselben Prüfung gehört. Das Ablehnen einer Anfrage beendet sie vor der
Ausführung. Eine **geprüfte** Sequenz kann einen fehlgeschlagenen Aufruf oder
eine Ablehnung vor der Ausführung enthalten. Der Host speichert bis zu 128
Schritte pro Konversation. **Unvollständig** kennzeichnet eine ausstehende
Entscheidung, einen nicht abgeschlossenen Aufruf, ausgelassene Schritte oder
eine abgeschlossene Ausführung, der ihr Beleg oder ihre Review-Identität fehlt.
**Verstoß** kennzeichnet die erste widersprüchliche Beobachtung.

Codex-Autoren und -Prüfer können `verum_action_sequence` ohne Argumente
anfordern, um ihre eigene Konversation zu untersuchen. Der zurückgegebene
Schnappschuss schließt diesen laufenden Lesezugriff aus und nennt dessen
Review-ID in `inspecting_review`. Das Panel des Bedieners nimmt den Lesezugriff
in die Aktionsreihenfolge der Konversation auf.

Wählen Sie in der Architekturansicht **Dokumentnachweis prüfen** oder die
Nachweis-Schaltfläche neben einer Deklaration. Das Paket zeigt die exakte
Quellrevision, den Umfang der Compiler-Analyse, die Anzahl der
Dokumentdiagnosen und die Verträge oder Felder der ausgewählten Deklaration.
Klappen Sie **Maschinenlesbarer Nachweis** auf, um das vollständige Paket
einzusehen, oder verwenden Sie **Paket kopieren**, um es an einen Prüfer
weiterzugeben.

Das geprüfte Werkzeug `verum_evidence` akzeptiert einen Arbeitsbereichspfad und
`expected_source_hash`. Verwenden Sie die Deklarations-ID und die
Projektrevision aus `verum_analyze`, um dieselbe Auswahl festzulegen. Eine
optionale `operation_id` hängt eine aufbewahrte Operation an ihr exaktes
Eingabedokument an. Um sie an eine bestimmte Deklaration anzuhängen, muss der
Prüfbericht diese Deklaration ebenfalls anhand von Name, UTF-8-Byte-Bereich
und Digest identifizieren. Die Projektrevision eines Laufs wird nicht
aufgezeichnet. Das Paket meldet die Projektrevision des Compilers getrennt.
Verwenden Sie **Operationsnachweis prüfen** unter Ergebnisse, wenn der Editor
zur Eingabe der Operation passt.

Bitten Sie den Prüfer beispielsweise, einen Lauf mit `verum_receipt` zu
untersuchen. Geben Sie die exakte Lauf-ID und bei der Bewertung einer
bestimmten Quelle deren `expected_source_hash` an. Ein nicht passender Hash
wird abgewiesen. Eine erfolgreiche Skriptausführung begründet ein beobachtetes
Ergebnis für diesen Aufruf. Prüfen Sie bei einem Theorem die Deklaration, das
Beweisprofil und das Prüfergebnis. Prüfen Sie bei einer Aussage über native
Ausführung die zusätzlichen Nachweise, die das Modell mit dieser
Implementierung verknüpfen.

### Synchrones Verify-Gate und Agenten-Werkzeugsatz {#synchronous-verify-gate-and-agent-toolset}

Bevor ein von einem Agenten vorgeschlagener Änderungssatz zur Annahme vorgelegt
wird, führt Studio ein **synchrones Verify-Gate** über die Kandidatenrevision
aus und kennzeichnet Richtlinien- und Architekturverstöße direkt am Vorschlag:

- **Architekturregel-Redlichkeit (`ARH-001`..`ARH-009`)** und
  **ATS-V-Anti-Pattern-Prüfungen (`ATS-V-AP-043`)**, die gegen leere Verträge,
  stille Axiom- oder `admit`-Leaks sowie verletzte Architekturgrenzen schützen.
- **CBGR-Regressionsprüfungen (`CBGR-REG-001`, `CBGR-REG-002`)**, die
  unbeabsichtigte Referenz-Herabstufungen von Stufe 1 auf Stufe 0 oder
  ungeprüfte `unsafe`-Einführungen erkennen.
- **Fähigkeitseskalations-Prüfungen (`CAP-ESC-001`)**, die neu hinzugefügte
  `using`-Kontextfähigkeiten markieren, welche die Autorität einer Deklaration
  ausweiten.

Zusätzlich zu `verum_files`, `verum_changes`, `verum_lint`, `verum_plan`,
`verum_run`, `verum_check`, `verum_proof`, `verum_analyze`, `verum_project`,
`verum_format`, `verum_evidence`, `verum_receipt`, `verum_handoff`,
`verum_inbox` und `verum_action_sequence` stellt Studio die folgenden geprüften
Agenten-Werkzeuge bereit:

| Werkzeug | Zweck |
| --- | --- |
| `verum_test` | Führt den nativen Test-Runner des Arbeitsbereichs mit optionalen Namens-/Modulfiltern aus und liefert strukturierte Pass-/Fail-Diagnosen. |
| `verum_grep` | Durchsucht gespeicherte Arbeitsbereichsdateien mit Regex-, Ganzwort-, Groß-/Kleinschreibungs- und Pfadfiltern. |
| `verum_cbgr` | Inspiziert CBGR-Escape-Analysestufen sowie Kandidaten für die sichere Heraufstufung `&T` → `&checked T` in einer Datei. |
| `verum_proof_view` | Fragt den Zielzustand des Proof Infoview, Hypothesen, Taktikvorschläge sowie transitive Axiom-/unbewiesene Abhängigkeitswarnungen an einer Cursorposition ab. |
| `verum_verify_proposal` | Führt das synchrone Verify-Gate (`ARH-001`..`009`, `CBGR-REG-001/002`, `CAP-ESC-001`, `ATS-V-AP-043`) vor der Prüfung auf einem Kandidaten-Änderungssatz aus. |
| `verum_explain` | Schlägt strukturierte Erklärungen und Behebungshinweise für Compiler-, Linter- und Verifikations-Diagnosecodes nach. |

Die lokalen Clients verwenden die dokumentierten Provider-Protokolle:
[Codex App-Server-Authentifizierung und -Werkzeuge](https://learn.chatgpt.com/docs/app-server) ·
[Antigravity-CLI und ACP](https://antigravity.google/docs/cli/acp).
Eine Claude-Abonnement-Integration wird nicht angeboten: die
[Dokumentation des Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)
erfordert eine Genehmigung durch Anthropic für Drittanbieterprodukte, die eine
Claude-Abonnement-Anmeldung anbieten. Studio ersetzt diese Anforderung nicht
durch einen API-Schlüssel-Ablauf.

## Experiment nachvollziehbar halten {#keep-an-experiment-inspectable}

Studio bewahrt jeden übermittelten Quellcode und Ausführungsbeleg unter
`.verum-studio/runs/` im Arbeitsbereich auf. Ein Beleg zeichnet die Operation,
den Quell-Hash, den Pfad des ausführbaren Programms, das Zeitbudget, die
Ausgabe, Exit-Informationen und sofern verfügbar den Beweisbericht auf.
Aktuelle Ergebnisse werden nach einem Neustart wiederhergestellt; ein durch das
Herunterfahren unterbrochener Lauf ist nicht schlüssig.

Dies bindet das Ergebnis an den Einstiegs-Quellcode, nicht an eine eingefrorene
Kopie aller Projektabhängigkeiten, des Compiler-Binaries oder des
Betriebssystems. Importierte Dateien können sich unabhängig ändern. Sichern Sie
diese Artefakte getrennt, wenn eine reproduzierbare Aussage über das gesamte
Projekt sie erfordert.

Höchstens zwei Operationen laufen gleichzeitig. Jeder Ausgabestrom ist
begrenzt; das äußere Wandzeit-Limit ist bis zu fünf Minuten konfigurierbar. Ein
Abbruch beendet den Kindprozess; unter Unix beendet er auch dessen
Prozessgruppe. Der Beweis-Worker setzt zusätzlich eigene Zulassungs- und
Prozesslimits durch. Diese Grenzen beweisen nicht, dass jede interne
arithmetische Operation unterbrechbar ist oder gegen ein semantisches
Arbeitsbudget abgerechnet wird.

## Sprachanalyse und Projektstruktur untersuchen {#inspect-language-analysis-and-project-structure}

<StudioShot view="architecture" hydrate="visible" locale="de" />

Studio betreibt denselben LSP-Dienst, den `verum lsp` verwendet, auf einem
dedizierten Analyse-Worker mit **priorisierten Fast-/Slow-Warteschlangen**:
Interaktive Abfragen (Hover, Vervollständigung, Signaturhilfe, Navigation und
semantische Tokens) bleiben auf der schnellen Spur reaktionsfähig, während
vollständige Arbeitsbereichsprüfungen und Verifikationen auf der langsamen
Spur laufen; ein Dateisystem-Watcher überträgt externe Dateiänderungen über
`didChangeWatchedFiles`. Diagnosen beziehen sich auf den aktuellen Puffer,
einschließlich ungespeicherter Bearbeitungen.

Im Editor speist der Language Server die **semantische Token-Hervorhebung**
(die `&checked`-, `&unsafe`-, `deprecated`- und `async`-Symbole visuell
unterscheidet), **LSP-Code-Faltung**, **Signaturhilfe** mit Live-Verfolgung
von `activeParameter`, **Inlay-Hinweise** (inferierte Typen und Parameternamen),
**Aufrufhierarchie** (**Alt + Umschalt + H**), **Typhierarchie**, **Gehe zu
Typdefinition**, **Gehe zu Implementierung** (**Alt + Umschalt + F12**; **Alt + F12**
öffnet **Definition vorschauen (Peek)**), **Dokument- und
Arbeitsbereichssymbole** (**Command/Strg + Umschalt + O** / **Alt + Umschalt + O**)
sowie **Alle Referenzen finden** (**Umschalt + F12**).
Wählen Sie den Analyse-Indikator
in der Statusleiste des Editors, um **Diagnosen** zu öffnen. Diagnosen einer
importierten Deklaration zeigen die Abhängigkeitsdatei und deren eigenen
Quellbereich. Sie unterstreichen keinen Text in der importierenden Datei. Die
Auswahl einer Diagnose öffnet die Abhängigkeit und prüft deren Quell-Hash und
Projektrevision, bevor der Bereich ausgewählt wird; geänderte Quelltexte
erfordern eine frische Analyse.

Suchen Sie unter **Aktuelle Datei** nach Diagnosecode, Meldung oder Pfad. Die
Suche schließt Compiler-Hinweise und zugehörige Positionen ein. Geben Sie
mehrere Wörter ein, um alle in beliebiger Reihenfolge vorauszusetzen. Wie beim
Projekt-Lint halten doppelte Anführungszeichen eine Phrase zusammen. Zum
Beispiel erfordert `E400 "type mismatch"` sowohl den Code als auch die Phrase.
Wählen Sie einen Schweregrad, um die Ergebnisse weiter einzugrenzen. Der
Tab-Zähler zeigt die passenden Befunde und die Gesamtzahl, einschließlich
Abhängigkeiten.

Drücken Sie im Diagnose-Suchfeld die **Eingabetaste**, um den ersten
angezeigten Treffer zu öffnen, oder **Umschalt + Eingabe**, um den letzten zu
öffnen. Beide Tastenkürzel können eine Abhängigkeit öffnen. Die Suche bleibt
erhalten, wenn Sie zur Liste zurückkehren.

**F8** und **Umschalt + F8** springen zwischen passenden Befunden in der
geöffneten Datei. Wenn der einzige Treffer bereits ausgewählt ist, öffnet
jede der beiden Tasten dessen Tooltip. Wählen Sie einen Abhängigkeitsbefund in
der Liste, um dessen Quellcode zu öffnen. Nutzen Sie **Filter zurücksetzen**
oder drücken Sie **Escape** in den Filter-Steuerelementen, um wieder alle
Befunde anzuzeigen. **Projekt-Lint** behält seine eigenen Such- und
Schweregrad-Einstellungen. Solange diese Ansicht geöffnet ist, navigieren
**F8** und **Umschalt + F8** durch alle Diagnosen der aktuellen Datei. Wechseln
Sie zurück zu **Aktuelle Datei**, um wieder deren Filter zu nutzen.

Wählen Sie eine Diagnose aus, um zu ihrem Quellbereich zu navigieren. Klappen
Sie **Compiler-Details** neben einem Befund auf, um die Hinweise des Compilers
und die empfohlene Aktion zu lesen. Der Editor zeigt dieselben Details in
seinem Diagnose-Tooltip. Bei Fehlern innerhalb einer Funktion nennt der Hinweis
die umschließende Deklaration, sofern der Compiler sie lokalisieren kann. Das
Agenten-Analysewerkzeug erhält diese Hinweise und Vorschläge zusammen mit der
Diagnose.

Eine gespeicherte Operation kann Meldungen unter **Diagnosen / Standardfehler**
aufweisen. Studio bietet für jeden der ersten acht eindeutigen Codes in
formatierten Fehler- und Warnungszeilen eine Nachschlagemöglichkeit. Wählen Sie
einen Code aus, um dessen Erklärung zu lesen. Nach Abschluss der Operation
wählen Sie eine Position wie `src/main.vr:2:19`, um die entsprechende Zeile und
Spalte zu öffnen. Studio listet bis zu acht eindeutige Positionen in
Verum-Dateien innerhalb des Arbeitsbereichs auf. Bei **Prüfen** bildet der
temporäre Dateiname auf die von Ihnen geprüfte Datei zurück. Sowohl bei
**Prüfen** als auch bei **Ausführen** muss die Eingabedatei weiterhin zum
aufgezeichneten Quellcode passen, einschließlich ungespeicherter Bearbeitungen.
Markiert der Compiler einen Ausdruck mit Zirkumflexen und stimmt die gesamte
Quellzeile überein, wählt Studio diesen Ausdruck aus. Unterstreicht eine
Diagnose beispielsweise beide Ziffern von `42`, wählt der Link beide Ziffern
aus. Fehlt die Unterstreichung oder ist sie mehrdeutig, setzt der Link den
Cursor auf die gemeldete Spalte. Eine Position in einer Abhängigkeit bezieht
sich auf den geöffneten Puffer oder die auf dem Datenträger gespeicherte Version.

Ein Programm kann Text ebenfalls in diesem Format ausgeben. Studio bewahrt die
ursprüngliche Ausgabe und den Operationsstatus. Das Öffnen einer Position oder
Erklärung lässt den Quellcode unverändert.

Wählen Sie **Schnellkorrektur / Code-Aktionen** neben einem Befund in der
geöffneten Datei, um Aktionen allein für diesen Befund anzufordern. Der Editor
behält seine Auswahl bei. Öffnen Sie bei einem Befund in einer Abhängigkeit
zuerst die Abhängigkeit.

Wenn der Compiler eine Textänderung bereitstellt, zeigt **Compiler-Details**
deren Titel an. Sie können im Diagnosefilter nach dem Titel suchen. Wählen Sie
einen Titel in der geöffneten Datei aus, um die Änderung in der Vorschau zu
sehen. Studio fragt den Sprachdienst nach einer aktuellen Aktion und prüft, ob
Datei, Bereich und Ersetzung weiterhin passen. Hat sich die Aktion geändert oder
passen mehrere Aktionen, wählen Sie den aktuellen Befund erneut aus.

Beispielsweise kann der Compiler anbieten, ein falsch geschriebenes Feld zu
korrigieren, wenn es genau eine nahe Übereinstimmung unter den sichtbaren
Feldern gibt. Prüfen Sie bei einer Kurzform-Initialisierung, ob die Vorschau
die ursprüngliche Variable rechts vom Doppelpunkt beibehält.

Bei einem unbekannten Kontext in einer `using`-Liste wählt **F8** den Namen
aus. Drücken Sie **Strg + .** (**Cmd + .** unter macOS), um Code-Aktionen für
die Auswahl anzufordern. Studio sendet die Diagnosen an dieser Auswahl an den
Sprachdienst. Refactorings können ebenfalls in der Liste erscheinen.

Wählen Sie eine Textänderung aus, um ihre Positionen, den entfernten Text und
den eingefügten Text zu prüfen. **F2** öffnet nach Eingabe eines neuen
Symbolnamens eine einheitliche dateiübergreifende Diff-Vorschau. Bei
Einzeldatei-Bearbeitungen aktualisiert **In Editor übernehmen** den aktuellen
Puffer, sodass Sie speichern können, sobald Sie bereit sind; **Abbrechen**
lässt den Puffer unberührt.

Dateiübergreifendes `F2`-Umbenennen und dateiübergreifende Refactorings nutzen
atomares Compare-and-Swap (`workspace.apply_edits`): Studio prüft die erwartete
Revision jeder Zieldatei, erstellt automatisch einen Pre-Apply-Checkpoint unter
`.verum-studio/checkpoints/`, wendet alle Änderungen gemeinsam an und rollt bei
jeder Revisionsabweichung sauber zurück, sodass niemals partielle Umbenennungen
auf dem Datenträger landen. Wenn Sie einen Zielpuffer während des Wartens
bearbeitet haben, fordern Sie die Aktion erneut an.

Wählen Sie unter **Diagnosen** die Ansicht **Aktuelle Datei** und dann
**Sichtbare Diagnosen kopieren** neben den Filtern, um einen Bericht in
Anzeigereihenfolge zu kopieren. Um nur die Fehler in einer Abhängigkeit zu
sammeln, wählen Sie **Fehler** und geben Sie deren Pfad in das Suchfeld ein.
Sie können auch die Kopieren-Schaltfläche fokussieren und die **Eingabetaste**
drücken. Das Kopieren ist verfügbar, solange die aktuelle Analyse mindestens
einen passenden Befund enthält. Diese Ansicht schließt Abhängigkeitsdiagnosen
ein. Für gespeicherte Quelltexte im gesamten Arbeitsbereich siehe
[Projekt-Lint prüfen](#review-project-lint).

Verwenden Sie **Diagnose kopieren** neben einem einzelnen Befund unter
**Aktuelle Datei**, um einen Fehlerbericht vorzubereiten. Der Text enthält
Schweregrad, Code sofern verfügbar, Datei sowie einsbasierte Zeile und Spalte.
Er enthält die vollständige Meldung, Hinweise, empfohlene Aktionen und
zugehörige Positionen, selbst wenn **Compiler-Details** eingeklappt ist.
Dateipositionen verwenden arbeitsbereichsrelative Pfade. Kann Studio einen Pfad
im Arbeitsbereich nicht auflösen, behält es Zeile und Spalte bei und lässt den
Pfad weg.

Studio prüft vor dem Kopieren, ob die Analyse aktuell ist. Blockiert Ihr
Browser die Zwischenablage, erlauben Sie den Zugriff auf die Zwischenablage und
versuchen Sie es erneut. Prüfen Sie den Bericht, bevor Sie ihn teilen. Studio
hängt den Editor-Puffer nicht an, aber Compiler-Meldungen können Ihren Quellcode
zitieren.

Wenn ein Schreibzugriff einen abhängigen Zeugen ungültig machen würde, wählt
die Hauptdiagnose das Schreibziel oder den mutierenden Methodennamen aus. Ihre
zugehörige Position wählt die frühere Feldprojektion aus, die den Typ des
Zeugen begründet hat. Beide Bereiche verfolgen Bearbeitungen am aktuellen
Puffer mit.

Vervollständigung und Hover verwenden den Language Server, und **F12**
navigiert zu einer Definition. Die Navigation zu einer anderen Datei bewahrt
den bestehenden Prüfablauf für ungespeicherte Änderungen.

**Struktur** projiziert Deklarationen, Kontextanforderungen, Vor- und
Nachbedingungen aus dem geparsten AST des Language Servers. Wählen Sie eine
Deklaration oder Klausel aus, um zu ihrem exakten Quellbereich zurückzukehren.
Theorem-, Lemma- und Korollar-Karten bieten eine logische Beweisaktion;
Funktionen mit Nachbedingungen bieten eine finite Vertragsaktion. Diese
Aktionen verwenden dasselbe aktuelle Deklarationsmodell wie die Beweisauswahl.
Der Projektinspektor kombiniert das Dateiverzeichnis des Arbeitsbereichs mit
analysierten Dokumentschnappschüssen. Jeder Schnappschuss trägt seine
Dokumentversion, seinen Quell-Hash und seinen Projektgenerations-Hash.
Geschlossene Abhängigkeiten können als **Indexierte Quelle** markiert sein:
ihre Deklarationen stehen für Importe zur Verfügung, während ihre Rümpfe keine
Prüfung für geöffnete Puffer erhalten haben. Andere Dateien sind als nicht
analysiert markiert. Ungültige oder ausstehende Quellrevisionen zeigen keine
ältere Struktur als aktuell an.

Öffnen Sie **Projektdateien** unter **Quellarchitektur**, um
Arbeitsbereichsquellen in Pfadreihenfolge zu durchsuchen. **Weitere Quelldateien
laden** hängt die nächste Seite an und behält die bisherigen Dateien bei. Das
Agenten-Werkzeug `verum_project` verwendet dasselbe Verzeichnis. Übergeben Sie
`workspace.next` als `after`, um fortzufahren. Ein Null-Cursor markiert die
letzte Seite.

**Struktur** zeigt außerdem
[`@arch_module`](../architecture-types/index.md)-Deklarationen an ihrem
besitzenden Modul oder Element. **Deklarierte Architektur** bedeutet, dass das
Attribut von demselben Kernel-Parser interpretiert wurde, den der Compiler
verwendet. Es bedeutet nicht, dass die deklarierten Einschränkungen geprüft
oder das Modul bewiesen wurde. Explizite Argumente wie `foundation`, `stratum`
und `lifecycle` behalten ihre Quellschreibweise bei. Wählen Sie einen
Argumentwert oder den Attributnamen aus, um zu seinem exakten Bereich in der
erfassten Revision zu navigieren.

Klappen Sie **Kernel-Interpretation und Standardwerte** auf, um die kanonische
Form einzusehen, einschließlich der vom Parser bereitgestellten Werte. Diese
Standardwerte sind von den expliziten Quellargumenten getrennt. Eine
**Ungültige Architekturdeklaration** behält ihre Argumente bei und meldet den
Interpretationsfehler, ohne eine kanonische Form darzustellen. Kann die Datei
nicht geparst werden, sind Architekturdeklarationen nicht verfügbar; eine
fehlende Annotation begründet keine architektonische Korrektheit.

Agenten-Analyse- und Nachweisanfragen erhalten dieselben Deklarationszustände,
Argumente und Quellbereiche im revisionsgebundenen Schnappschuss.
Compiler-Diagnosen, Ausführungen und Beweisergebnisse bleiben getrennte
Nachweise; eine Lebenszyklus-Annotation kann eine erfolgreiche Beweisprüfung
nicht ersetzen.

Der gemeinsame Dienst löst Modulpfad-Importe gegen erfasste Projektquellen und
lokale Pfadabhängigkeiten auf und verwendet dabei die Modulregistrierung und
Deklarationsvorbereitung des Compilers. **Struktur** zeigt aufgelöste
Importbindungen und inferierte Deklarationstypen an; importierte Definitionen
navigieren zu ihrer deklarierenden Quelle, auch über Aliase und Re-Exporte
hinweg. Änderungen an Abhängigkeiten, die eine exportierte Schnittstelle
verändern, prüfen betroffene Konsumenten erneut, während reine Rumpfänderungen
über span-unabhängige Schnittstellen-Fingerabdrücke zwischengespeicherte
Konsumentenprüfungen wiederverwenden und Definitions-Spans an Ort und Stelle
aktualisieren. Verwenden Sie nach externen Änderungen die Steuerung zum
Aktualisieren des Projekts; die Rückkehr des Fokus aktualisiert ebenfalls die
aktuelle Quellanalyse.

Öffnen Sie **Quellarchitektur** bei einer gespeicherten Projektdatei, um das
ausgewählte Modul zu untersuchen. **Importiert von** listet Module auf, die
Bindungen aus ihm importieren, einschließlich im Editor geschlossener Dateien.
**Importiert aus** gruppiert die aufgelösten Namen des ausgewählten Moduls
nach Anbieter. Klappen Sie ein Modul auf, um das ursprüngliche `mount` und
seine lokalen Namen zu sehen. Wählen Sie das `mount`, um dessen Quellbereich zu
besuchen, oder einen Namen mit einer Arbeitsbereichsdefinition, um dessen
Deklaration zu besuchen.

**Indirekte Import-Abhängige** listet Module auf, die über zwei oder mehr
aufgelöste Importe erreichbar sind, geordnet nach kürzester Distanz. Klappen
Sie ein Modul auf, um eine kürzeste Kette einzusehen, und wählen Sie ein
`mount`, um dessen Quellcode zu besuchen. Die Ansicht verwendet dieselben
revisionsgebundenen Resolver-Kanten, die Agenten-Werkzeugen bereitstehen; sie
leitet keine Verknüpfungen aus Textabgleich oder Namenskonventionen ab. Zyklen
wiederholen keine Module. Dies ist Import-Erreichbarkeit, kein Beweis dafür,
dass eine Änderung das Verhalten ändert. Nicht aufgelöste Importe und Quellen
außerhalb des Index können zusätzliche Pfade verbergen.

Die Abdeckungszeile zeigt untersuchte Module im Verhältnis zu indexierten
Quellen, nicht aufgelösten Importen und Quellen, die nicht untersucht werden
konnten. Klappen Sie sie auf, um Parsing- oder Modulregistrierungslücken sowie
Resolver-Fehler einschließlich geschlossener Dateien zu sehen. Filtern Sie die
Liste und blenden Sie weitere Einträge ein, ohne den gesamten Index auf einmal
zu rendern. Wählen Sie eine Quelle oder ein `mount`, um deren Position zu
besuchen. Eine leere Liste aufgelöster Kanten begründet keine Isolation, wenn
die Abdeckung unvollständig ist. Das ausgewählte Modul zeigt außerdem seine
eigenen Fehler und deren Resolver-Meldungen. Die Konfiguration bestimmt,
welche Importe aktiv sind. Die Beziehungen beschreiben die Namensauflösung für
die angezeigte Projektrevision. Um festzustellen, ob ein Pfad ausgeführt wird
oder ein Vertrag gilt, führen Sie die entsprechende Ausführung oder den Beweis
aus. Agenten-Werkzeuge erhalten dieselben Beziehungen in `import_topology` von
`verum_project`. Die Topologie kennzeichnet ihren Umfang als
`indexed-source-mounts`, trägt die Projektrevision und hängt die erfasste
Quellidentität an jede Beziehung oder jeden Fehler an. Studio lehnt es ab,
diese Ergebnisse mit einer anderen Projektrevision oder einem anderen
Quell-Hash zu kombinieren. Editorversionen werden selbst dann aktualisiert,
wenn die Quell-Bytes unverändert bleiben. Dies sind Importbeziehungen; sie
erheben keinen Anspruch auf Datenfluss, Laufzeitreihenfolge oder
Beweisabdeckung.

Ein Projektmanifest wählt das Projektlayout aus: `src/` ist das Quellverzeichnis,
wenn dieses Verzeichnis existiert. Ohne Manifest ist das
Arbeitsbereichsverzeichnis das Quellverzeichnis; ein verschachteltes `src/`
bleibt ein gewöhnlicher Modul-Namensraum und verbirgt keine Skripte daneben.

Ein neuer ungespeicherter Eintrag kann weiterhin Projektimporte, Typen und
Definitionsnavigation nutzen, auch wenn sein Pfad außerhalb von `src/`, aber
innerhalb des Arbeitsbereichs liegt. Seine Modulidentität und sein
Editor-Puffer werden gemeinsam erfasst. Einträge außerhalb des Projektlayouts
nehmen über ihre Dokumentsitzungen teil, ohne eine Datei auf dem Datenträger
zu erfordern. Ein widersprüchlicher Moduleigentümer wird diagnostiziert, statt
nach Dateireihenfolge gewählt zu werden. Dieselben Regeln gelten für den
quell-deklarierten und den expliziten Skriptmodus.

`verum studio` verwendet die eingebetteten Standardbibliotheks-Metadaten des
Release-Compilers. Der eigenständige Server akzeptiert
`--stdlib-metadata /path/to/runtime.core_metadata` vom passenden Release. Der
Editor, die Strukturansicht und die geprüften Agenten-Werkzeuge teilen sich
dieselbe Metadaten-Identität und Typanalyse. Exportierte Deklarationstypen
behalten ihr deklarierendes Modul über umbenannte Importe hinweg,
einschließlich verschachtelter Referenzen und generischer Argumente. Die
private Import-Schreibweise einer Bibliothek erzeugt keinen neuen öffentlichen
Typ. Öffentliche Re-Exporte bewahren den Eigentümer der Quelldeklaration statt
des Archiv-Moduls, das einen kopierten Deskriptor enthält; unzusammenhängende
Deklarationen mit demselben Namen begründen keine Identität. Bibliothekssymbole
ohne Quelltext zeigen ihre Typen und ihr deklarierendes Modul ohne
Navigationsziel an. In **Diagnosen** identifiziert der Analysebereich die für
die aktuelle Revision verwendeten Quelldateien und Bibliotheksinformationen.
Wenn Studio Release-Metadaten verwendet hat, klappen Sie den Bereich auf, um
dessen Schemaversion und SHA-256-Digest zu sehen. Das Bearbeiten des Dokuments
löscht den vorherigen Bereich, bis die Analyse abgeschlossen ist.

Installierte binäre Cogs und rein quellbasierte pauschale Protokoll-Impfung
bleiben außerhalb dieses Editor-Pfads. Die Abnahme von Gesamtprojekt-Build
und -Beweis erfordert weiterhin die entsprechende CLI-Operation.
Analyseanfragen haben ein gemeinsames Budget von 30 Sekunden einschließlich
Wartezeit. Abgelaufene oder abgebrochene Anfragen signalisieren der
Compiler-Analyse einen kooperativen Abbruch; eingereihte abgelaufene Anfragen
werden übersprungen. Compiler-Kontrollpunkte stoppen unterbrochene Arbeit,
ohne ein erfolgreiches Urteil zu veröffentlichen oder partielle
Typinformationen aufzubewahren. Dies ist ein kooperativer Abbruch, keine
Echtzeit-Ausführungsgarantie. Das Öffnen einer anderen unveränderten
gespeicherten Quelle verwendet gültige Analysen für bereits geöffnete
Dokumente wieder. Unzusammenhängende Bearbeitungen verwenden abgeschlossene
Prüfungen ebenfalls wieder, wenn ihre beobachteten Moduleingaben weiterhin
übereinstimmen; reine Rumpfänderungen in einer Abhängigkeit verwenden
zwischengespeicherte Konsumentenprüfungen über span-unabhängige
Schnittstellen-Fingerabdrücke wieder und aktualisieren Definitions-Spans ohne
erneute Typprüfung unveränderter Konsumenten, während Schnittstellenänderungen
erneute Prüfungen betroffener Abhängiger auslösen. Eine in
eine Zeitüberschreitung gelaufene Analyse ist keine erfolgreiche Prüfung. Die
Deklarations-/Kontextansicht ist eine Quellprojektion zur Erkundung von
Architecture as Type; sie ist kein Nachweis für die Entsprechung zur
Laufzeitimplementierung. Siehe [LSP-Analysebereich](./lsp.md#diagnostics) für
Quellerfassungsgrenzen und Abhängigkeitsabdeckung. Die Live-Analyse und der
Operationsplaner teilen sich den ausgewählten Quellmodus. Agentenanfragen
akzeptieren `source_mode: "source"` oder `source_mode: "script"` mit Standard
`source`; das Nachweispaket erfordert denselben Modus in seiner Analyse und
seiner aufbewahrten Operation.

Die geprüften Agenten-Werkzeuge `verum_analyze` und `verum_project` nutzen
denselben Dienst und dasselbe Schnappschussformat. Die Analyse kann
übermittelten Quellcode prüfen, ohne ihn auf den Datenträger zu schreiben; das
Weglassen von Quellcode analysiert die gespeicherte Datei. Die
Sprachinspektion kann keine beliebigen LSP-Befehle ausführen und keine
Arbeitsbereichs-Pfadbeschränkungen umgehen. Das geprüfte Werkzeug
`verum_format` liefert revisionsgebundene Änderungen über denselben
Formatierer zurück, ohne Dateien zu schreiben; das Anwenden eines Vorschlags
bleibt eine getrennte Prüfung.

MCP-Transport, ein vollständiger modulübergreifender Architekturgraph, der
Import nativer Fall-Artefakte und die dauerhafte Wiederaufnahme von
Konversationen sind nicht in Studio integriert. Bestehende Terminal-Werkzeuge
bleiben getrennte Fähigkeiten.
