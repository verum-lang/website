---
sidebar_position: 3
title: "Cog-Pakete"
description: "Verum-Dokumentation: Cog-Pakete."
locale: "de"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/de/docs/tooling/cog-packages"
---

# Cog-Pakete {#cog-packages}

Ein **Cog** ist Verums Einheit der Paketdistribution. Die Paket-CLI veröffentlicht
Quellarchive und Metadaten in einer konfigurierten HTTP-Registry. Kompilierte
`.vbca`-Archive besitzen einen eigenen [Vorkompilierungs-Workflow](/de/docs/reference/cli-commands#verum-cog-precompile).

Die Referenz-Registry implementiert Bearer-Authentifizierung, Archivzulassung
und unveränderliche Release-Einträge. Betreiber können den standardmäßigen
Dateisystemspeicher verwenden oder PostgreSQL auswählen.
Um Ihr Cog lokal zu prüfen, führen Sie `verum package publish --dry-run` aus.

Ein macOS-Interpreter, der mit einem älteren Standardbibliothek-Archiv gebaut wurde,
kann seinen TCP-Port binden und Verbindungen annehmen, ohne eine HTTP-Antwort
zurückzugeben. Senden Sie vor dem Hochladen eines Pakets an eine selbst gehostete
Instanz ein nicht authentifiziertes `GET /api/v1/cogs/publish`. Eine funktionierende
Veröffentlichungsroute liefert `405 Method Not Allowed` mit `Allow: POST`. Dies
prüft die HTTP-Route. Für eine Persistenzprüfung veröffentlichen Sie in einer
Test-Registry, starten diese mit demselben Speicher neu und rufen das Release über
Name und Version ab.

Wenden Sie für PostgreSQL beide Schema-Migrationen der Registry der Reihe nach an,
geben Sie der Laufzeitrolle `SELECT` und `INSERT` auf `public.verum_publications`
und setzen Sie `VERUM_REGISTRY_STORAGE=postgres`. Die Projektionsmigration lehnt eine
befüllte Legacy-Tabelle ab; sie erfindet keine fehlenden Release-Metadaten.

Der Adapter speichert den vollständigen Datensatz sowie seine Namens-, Versions-
und Indexprojektion in einem einzigen Insert. Ein identischer Wiederholungsversuch
muss mit den ursprünglichen Bytes und der Projektion übereinstimmen; abweichender
Inhalt unter derselben Koordinate liefert einen Konflikt. Prüfungen auf
PostgreSQL-Ebene testen parallele Schreibvorgänge, Rollback und Wiederherstellung
nach einem unsauberen Neustart. Der neu gebaute Verum-Adapter sowie der vollständige
HTTP-Workflow von der Veröffentlichung bis zur Installation erfordern weiterhin eine
End-to-End-Validierung. Siehe die
[Registry-Konfiguration und Testbefehle](https://github.com/verum-lang/registry/blob/main/README.md).

## Schnellstart {#quick-start}

Analysieren und prüfen Sie semantische Paketversionen mit `core.base.semver.SemVer`,
entsprechend den in `Verum.toml` deklarierten Versionszeichenketten:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## Registry konfigurieren {#configure-a-registry}

Setzen Sie die Basis-URL der Registry explizit in der `Verum.toml` des Projekts:

```toml
[registry]
index = "https://registry.example.com"
```

Ersetzen Sie die Beispiel-URL durch die Adresse Ihrer Registry. Trotz des Feldnamens
handelt es sich um die Basis-URL: Paketoperationen hängen `/api/v1` und ihren
Endpunkt an. Nehmen Sie `/api/v1` nicht in `index` auf.

`verum package publish`, `search` und `install` verwenden diese Einstellung. Ein
ungültiges Projektmanifest verursacht einen Fehler, anstatt stillschweigend eine
andere Registry zu wählen. Ohne explizite Einstellung verwenden manifestgestützte
und projektlose Operationen dieselbe Standardbasis, `https://vcogs.io`. Konfigurieren
Sie eine URL, wenn Sie eine selbst gehostete Registry nutzen. Die Auswahl einer
Standardadresse belegt keine Dienstverfügbarkeit.

Die [lokale Cog-Registry](/de/docs/tooling/cog-registry) ist ein separater Katalog
von Verifikationsmanifesten mit eigenen `verum cog-registry`-Befehlen.

## Veröffentlichung {#publishing}

Führen Sie diese Befehle aus dem Cog-Projekt heraus aus:

```bash
verum package publish --dry-run
verum package publish
```

Ein Probelauf (`--dry-run`) validiert das Manifest und die Veröffentlichungsabhängigkeiten,
erstellt das Quellarchiv, berechnet dessen SHA-256-Digest und prüft die
Veröffentlichungsmetadaten sowie Größenlimits. Er lädt nichts hoch und benötigt kein
Authentifizierungstoken. Nach der Validierung entfernt er das temporäre Archiv.

Die Archiverstellung prüft den Abschluss des tar-Streams, des gzip-Streams und des
abschließenden Ausgabe-Flush. Ein Fehler in einer dieser Phasen lässt den Befehl vor
dem Hochladen fehlschlagen, auch während eines Probelaufs.

Ein echter Upload liest `VERUM_REGISTRY_TOKEN` oder die Zugangsdatendatei
(`<config_dir>/verum/credentials`, wobei nach einer Zeile `token = "..."`
gesucht wird) und sendet eine Bearer-authentifizierte Anfrage. Stellen Sie das
Token über Ihre Shell- oder CI-Secret-Konfiguration bereit. Die CLI besitzt
keinen `login`-Unterbefehl.

Das Veröffentlichen aus einem Git-Arbeitsbaum mit nicht committeten Änderungen wird
abgelehnt, sofern `--allow-dirty` nicht angegeben wird. Ein Probelauf erlaubt einen
schmutzigen Arbeitsbaum. Kompilierung, Tests, Linting und Kompatibilität mit einem
früheren Release sind getrennte Prüfungen; der Publish-Befehl führt sie nicht aus.

Der Client akzeptiert einen Erfolg nur dann, wenn die Registry eine JSON-Quittung
zurückgibt, deren Name, Version und Archiv-Prüfsumme mit der Anfrage übereinstimmen.
Weiterleitungen bei der Veröffentlichung werden abgelehnt. Eine passende Quittung
bestätigt diese Bytes und Koordinaten; sie zertifiziert weder die Korrektheit des
Quellcodes noch beweist sie eine dauerhafte Speicherung.

### Zulassung und unveränderliche Releases {#admission-and-immutable-releases}

Die Referenzimplementierung der Veröffentlichung prüft den Archiv-Digest, vollständige
gzip- und tar-Streams, Ressourcenlimits, sichere relative Pfade sowie die
Übereinstimmung zwischen der Wurzel-`Verum.toml` und den übermittelten Quellmetadaten,
bevor ein Release geschrieben wird. Archivpfade müssen auch nach ASCII-Case-Folding
eindeutig bleiben. Beispielsweise dürfen `Verum.toml` und `verum.toml` nicht beide
in einem Archiv vorkommen. Eine reguläre Datei und ein Verzeichnis dürfen nicht
denselben Pfad belegen, auch nicht dann, wenn ein Kind-Eintrag sein Elternverzeichnis
impliziert. Die Registry lehnt außerdem Links, unvollständige Streams und nicht
übereinstimmende Metadaten ab.

Ein unveränderlicher Datensatz speichert das exakte Archiv, die vollständigen Metadaten,
den authentifizierten Herausgeber samt Autorität sowie einen Server-Zeitstempel. Eine
Erfolgsquittung folgt auf die Datei- und Verzeichnissynchronisation. Ein identischer
Wiederholungsversuch desselben Herausgebers und derselben Autorität behält den
ursprünglichen Datensatz und Zeitstempel bei, auch nach einer Rotation der Zugangsdaten
oder einem Neustart. Eine zweite gültige Veröffentlichung mit abweichenden Metadaten,
Archivbytes, anderem Herausgeber oder anderer Autorität unter demselben Namen und
derselben Version erzeugt einen Konflikt. Unlesbare oder beschädigte gespeicherte
Datensätze erzeugen einen Fehler; sie werden niemals als nicht vorhandene Releases
behandelt.

### Quellarchiv {#source-archive}

Der Paketbefehl erstellt ein gzip-komprimiertes tar-Archiv mit folgendem Inhalt:

```text
Verum.toml
src/               # Dateien aus dem Quellverzeichnis, falls vorhanden
README.md          # erste verfügbare README-Variante, falls vorhanden
LICENSE            # erste verfügbare LICENSE-Variante, falls vorhanden
```

Der Manifest-Eintrag lautet stets `Verum.toml`, auch bei Projekten, die den
Legacy-Dateinamen in Kleinbuchstaben verwenden. Symlinks und nicht-reguläre
Dateien in `src/` oder bei den archivierten Wurzeleinträgen werden abgelehnt.
Kompilierter Bytecode, generierte API-Dokumentation und Beweiszertifikate
werden von diesem Befehl nicht erzeugt.

Veröffentlichungsmetadaten enthalten Identität, beschreibende Felder, Abhängigkeiten,
Features und die SHA-256-Prüfsumme der exakten Archivbytes. Die Standardlimits des
Clients betragen 256 KiB für serialisierte Metadaten und 64 MiB für Archivdaten.

Die Quellveröffentlichung akzeptiert keine Signatur-, Beweis-, Profil-, IPFS- oder
abgeleiteten Artefakt-Ansprüche. Der Paketbefehl erkennt vorhandene Signaturschlüssel
dennoch automatisch; falls ein Schlüssel eine Signatur erzeugt, schlagen die
Veröffentlichung und ihr Probelauf mit einem `unsupported-claims`-Fehler fehl. Eine
signierte Veröffentlichung erfordert eine weitergehende Integration.

## Abhängigkeiten {#dependencies}

Einträge in `[dependencies]` können eine Versionsanforderung oder eine detaillierte
Deklaration verwenden:

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

Veröffentlichungsmetadaten projizieren die normale `[dependencies]`-Tabelle;
Entwicklungs- und Build-Abhängigkeitstabellen verbleiben im archivierten Manifest.
Deren Veröffentlichungsvalidierung und Verarbeitung beim Konsumenten sind noch nicht
integriert. Die Veröffentlichung bewahrt `features`, `optional` und `default-features`,
einschließlich explizit leerer Listen und `false`-Werte. `default_features` wird im
Manifest ebenfalls akzeptiert. Eine detaillierte veröffentlichte Abhängigkeit muss
eine explizite, gültige Versionsanforderung enthalten; ein explizites `"*"` ist
zulässig, eine fehlende Version ist jedoch ein Fehler.

Prüfen Sie eine
[Versionsanforderung für die Veröffentlichung](/de/docs/reference/verum-toml#version-requirements)
mit [`parse_cargo`](/de/docs/stdlib/base#version-requirements). Die erweiterte
Grammatik von `parse` akzeptiert zusätzliche Ausdrücke. Das Parsen allein löst keine
Abhängigkeit auf und installiert sie auch nicht.

Lokale und Git-Quellen können für die Entwicklung deklariert werden:

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

Das Quellveröffentlichungsformat kann `path`, `git`, `branch`, `tag` oder `rev` nicht
darstellen. Die Veröffentlichung lehnt eine Abhängigkeit ab, die eines davon enthält,
selbst wenn sie zusätzlich eine Version angibt. Ersetzen Sie Entwicklungsquellen vor
der Veröffentlichung explizit durch Registry-Abhängigkeiten; es findet keine
automatische Pfad-zu-Version-Umschreibung statt.

Unbekannte detaillierte Abhängigkeitsfelder führen beim Laden des Manifests zu Fehlern.
Felder wie `ipfs`, `registry`, `package` und `workspace` werden vom Abhängigkeitsschema
der CLI nicht akzeptiert.

Das Bewahren von Feature-Deklarationen in den Veröffentlichungsmetadaten begründet
noch keine vollständige Feature-Aktivierung beim Konsumenten. Optionale Abhängigkeiten,
Standard-Features und transitive Feature-Unifikation müssen noch End-to-End integriert
werden. Siehe die [Manifest-Referenz](/de/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
für das Projektschema.

## Suchen und Installieren {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

Verwenden Sie bei `--version` eine exakte Version. Obwohl das Argument als
Versionsanforderung geparst wird, übergibt dieser Befehl den angegebenen Text an den
Versionsendpunkt; er wählt kein passendes Release aus einem Bereich aus. Das Weglassen
des Flags nutzt den Latest-Version-Endpunkt der Registry.

Die Installation bezieht Metadaten und das Archiv von der konfigurierten Registry,
prüft die Archiv-Prüfsumme und verifiziert eine Signatur, sofern die Metadaten eine
enthalten. Anschließend aktualisiert sie die Projektabhängigkeit und die Lockfile. Der
Archiv-Cache liegt im Cache-Verzeichnis des Betriebssystems unter `verum/cogs`.

Die Installation eines einzelnen angeforderten Pakets begründet keinen aufgelösten,
verifizierten transitiven Abhängigkeitsabschluss. Führen Sie nach dem Ändern der
Abhängigkeiten den Build und die Tests des Projekts aus; ein erfolgreicher Download
allein ist keine Build-Freigabe.

## Vertrauensmodell {#trust-model}

Ein Prüfsummenvergleich belegt die Übereinstimmung mit den abgerufenen Metadaten. Er
authentifiziert den Herausgeber nicht unabhängig. Die Signaturprüfung, sofern die
Metadaten eine Signatur enthalten, ist getrennt von der Entscheidung, welchen
Herausgeberschlüsseln vertraut werden soll. Es gibt keine Paketoption, die einen
vertrauenswürdigen Herausgeber oder ein bestimmtes Verifikationsniveau verlangt.

Vor dem Herunterladen eines Archivs fordert die Installation einen
Schwachstellenbericht von der konfigurierten Registry für das gewählte Cog und die
gewählte Version an. Eine erfolglose HTTP-Antwort, ein Transportfehler, ein
fehlerhafter Bericht oder ein Bericht, der ein anderes Cog oder eine andere Version
nennt, stoppt die Installation. Diese Fehler treten vor dem Herunterladen oder
Zwischenspeichern eines Archivs und vor dem Ändern des Projektmanifests oder der
Lockfile auf.

Ein gültiger Bericht, der Hinweise enthält, erzeugt Warnungen und die Installation
wird fortgesetzt. „No known vulnerabilities“ wird nur bei einer erfolgreichen Antwort
mit einem gültigen, passenden, leeren Bericht ausgegeben. Dies beschreibt den Bericht
der Registry; es belegt nicht, dass das Paket sicher ist.

Siehe [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)
für die Berichtsvalidierung und
[`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
für die Installationssequenz.

## Abhängigkeitsverwaltung {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` akzeptiert `--version` (Standardwert `"*"`, wenn nicht angegeben)
sowie `--dev` oder `--build`, um `[dev_dependencies]` oder `[build_dependencies]`
anstelle von `[dependencies]` auszuwählen. `deps remove` entfernt nur aus der
ausgewählten Tabelle, wenn `--dev` oder `--build` angegeben ist, oder aus allen
drei Tabellen, wenn keines der beiden Flags übergeben wird. `deps list` gibt
`[dependencies]` und `[dev_dependencies]` aus (nicht `[build_dependencies]`).
`deps update` arbeitet auf `[dependencies]` und akzeptiert optional einen
Paketnamen. Diese Befehle bieten kein `--require-verification`-Flag.

`deps update` erfordert eine erfolgreiche Antwort des Versionsindex. Netzwerk- und
HTTP-Fehler, fehlerhafte Antworten sowie das Fehlen passender, nicht zurückgezogener
Versionen sind Fehler und kein Hinweis darauf, dass Abhängigkeiten aktuell sind.
Registry-Lesevorgänge und Auflösung werden abgeschlossen, bevor der Befehl das Manifest
oder die Lockfile schreibt; ein Fehler in dieser Phase lässt beide Dateien unverändert.

Der Client fragt `GET /api/v1/cogs/{name}/index` ab, behält dabei jedes konfigurierte
Basispfad-Präfix bei und kodiert den Cog-Namen als ein einzelnes Pfadsegment. Er
erfordert HTTP `200`, eine übereinstimmende Paketidentität, gültige exakte Versionen
und SHA-256-Prüfsummen sowie vollständige Feature- und Yank-Felder. Doppelte Versionen
oder JSON-Schlüssel, Teilantworten und Weiterleitungen sind Fehler. Die vollständige
Antwort ist auf 1 MiB und 1024 Versionen begrenzt; das Überschreiten eines der beiden
Limits schlägt fehl, statt eine abgeschnittene Versionsmenge zurückzugeben.

Der Referenzserver stellt den von `deps update` benötigten Versionsindex-Endpunkt noch
nicht bereit. Das Veröffentlichen eines unveränderlichen Releases belegt für sich
allein noch nicht, dass Abhängigkeitsaktualisierungen verfügbar sind.

## Workspace-Veröffentlichung {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

Führen Sie diese Befehle vom Workspace-Wurzelverzeichnis aus. Sie wählen zuerst
`Verum.toml`, mit Legacy-`verum.toml` als Fallback, wenn die kanonische Datei fehlt.
Ein ungültiges kanonisches Manifest ist ein Fehler, selbst wenn daneben eine gültige
Legacy-Datei existiert. `workspace add` validiert das Mitglied, bevor dessen Pfad
hinzugefügt wird; `workspace remove` akzeptiert einen Mitgliedspfad oder Paketnamen.
Beide speichern Änderungen an der Mitgliedschaft im ausgewählten Workspace-Manifest.

`workspace exec` führt den übergebenen Befehl sequenziell im Verzeichnis jedes
deklarierten Mitglieds aus. Ein fehlendes oder ungültiges Mitgliedsmanifest, ein
Befehl, der nicht gestartet werden kann, oder ein Kind-Exit-Code ungleich null lässt
den Gesamtbefehl fehlschlagen. Weitere Mitglieder werden dennoch versucht, sodass ein
fehlgeschlagener Aufruf in einigen Mitgliedern bereits Arbeit abgeschlossen haben kann.

Jeder Aufruf von `package publish` wendet seine eigenen Manifest- und
Abhängigkeitsprüfungen an. Er schreibt keine Mitgliedsabhängigkeiten um und bietet
kein atomares Multi-Paket-Release.

## Implementierungsreferenzen {#implementation-references}

Die ausführbare Dispatch-Logik liegt in
[`PackageCommands` und `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs).
Der [Paket-Handler](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
verantwortet Archiverstellung und Installation;
[Projektion der Veröffentlichungsabhängigkeiten](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs),
[Anfragekodierung](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs)
und [Quittungsprüfung](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)
definieren die Zulassungsgrenze des Clients.

## Siehe auch {#see-also}

- [Build-System](/de/docs/tooling/build-system)
- [Manifest-Referenz](/de/docs/reference/verum-toml)
- [Cog-Bibliotheks-APIs](/de/docs/stdlib/cog)
- [VBC-Bytecode](/de/docs/architecture/vbc-bytecode)
