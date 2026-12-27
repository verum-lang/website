---
sidebar_position: 21
title: "Lokale Cog-Manifest-Registry"
description: "Verum-Dokumentation: Lokale Cog-Manifest-Registry."
locale: "de"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/de/docs/tooling/cog-registry"
---

# Lokale Cog-Manifest-Registry {#local-cog-manifest-registry}

`verum cog-registry` speichert und durchsucht JSON-Manifeste für Inhalte der
verifizierten Mathematik in lokalen Verzeichnissen. Jedes Manifest beschreibt ein
Cog, seine deklarierten Abhängigkeiten, einen Reproduzierbarkeitsumschlag,
Attestierungen und Auffindbarkeits-Tags.

Zum Veröffentlichen von Quellpaketen in einer Netzwerk-Registry und zum Verwalten
von Projektabhängigkeiten verwenden Sie die [Cog-Paketbefehle](/de/docs/tooling/cog-packages).
Der lokale Manifestkatalog besitzt ein eigenes JSON-Format und einen eigenen Speicher.
Er lädt keine Quellarchive hoch, installiert keine Abhängigkeiten und verifiziert keinen
Abhängigkeitsabschluss.

## Schnellstart {#quick-start}

Vergleichen Sie veröffentlichte Cog-Versionen mithilfe der Ordnung von
`core.base.semver.SemVer`, um die Kompatibilität über Minor-Upgrades hinweg zu prüfen:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## Was die Befehle verifizieren {#what-the-commands-verify}

`publish` und `verify` prüfen, ob sich der im Umschlag protokollierte Chain-Hash aus
seinen drei Komponenten-Hash-Strings neu berechnen lässt. Sie berechnen diese
Komponenten-Hashes nicht aus Quelldateien, Build-Umgebungen oder kompilierten
Artefakten neu. Ein konsistenter Umschlag belegt daher eine interne Beziehung zwischen
gespeicherten Werten, ohne Reproduzierbarkeit oder mathematische Korrektheit zu belegen.

Attestierungen werden als übermittelte Metadaten gespeichert. Die CLI kann nach der
Attestierungsart berichten oder filtern, authentifiziert jedoch keine Unterzeichner,
verifiziert keine Ed25519-Signaturen, führt keine Beweisprüfung aus und spielt keine
Zertifikate erneut ab. Ein Manifest ohne Attestierungen kann sowohl `publish` als auch
`verify` bestehen.

## Befehle und Speicherung {#commands-and-storage}

Alle Unterbefehle akzeptieren `--output plain|json|markdown`; der Standard ist `plain`.
Im Folgenden ist die Befehlssyntax aufgeführt, mit optionalen Argumenten in eckigen Klammern:

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

`--root` wählt ein Dateisystemverzeichnis aus. Ohne diese Angabe durchsucht die CLI
das aktuelle Verzeichnis und seine übergeordneten Verzeichnisse nach `Verum.toml`
(wobei auch Legacy-`verum.toml` akzeptiert wird) und verwendet
`<project>/target/.verum_cache/cog-registry`. Außerhalb eines Projekts geben Sie ein
explizites Root-Verzeichnis an. Das Öffnen eines Root-Verzeichnisses legt das
Verzeichnis an, falls es noch nicht existiert — auch bei `lookup`- und `mirror`-Befehlen.

`--registry-id` ist standardmäßig `local`. Es beschriftet die lokale Registry; es
wählt keinen Netzwerkdienst aus, authentifiziert keinen Herausgeber und ändert nicht
den Speicherpfad. Manifeste werden unter `<root>/<sanitized-name>/<version>.json`
gespeichert, wobei Zeichen außerhalb von ASCII-alphanumerischen Zeichen, `.`, `-`
und `_` durch `_` ersetzt werden.

`--version` erwartet `major.minor.patch` mit einem optionalen nicht-leeren
`-prerelease`-Suffix. Die drei numerischen Komponenten müssen in vorzeichenlose
32-Bit-Ganzzahlen passen. Diese Befehle nehmen eine exakte Version entgegen, keinen
Abhängigkeits-Versionsbereich.

### `publish` {#publish}

Liest eine `CogManifest`-JSON-Datei ein und speichert sie unter dem ausgewählten Root:

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

Der Befehl lehnt einen inkonsistenten Umschlag ab. Wird am selben Speicherpfad bereits
ein Manifest gefunden, führt ein abweichender Chain-Hash zu `VersionConflict` und einem
Exit-Code ungleich null. Derselbe Chain-Hash wird als No-Op akzeptiert: Er belässt das
gespeicherte Manifest unverändert, einschließlich Beschreibung, Tags und Attestierungen.

Dieser Vergleich betrifft den protokollierten Umschlag-Hash. Er vergleicht keine
Quellarchive und hasht nicht das gesamte Manifest, und die JSON-Dateien bleiben
gewöhnliche editierbare Dateien auf der Festplatte. `publish` löst deklarierte
Abhängigkeiten weder auf noch validiert es sie.

### `lookup` {#lookup}

Liest das Manifest für einen exakten Namen und eine exakte Version:

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Ein fehlender Eintrag, eine unlesbare Datei oder ungültiges JSON erzeugen einen
Exit-Code ungleich null. Eine erfolgreiche JSON-Ausgabe ist ein Lookup-Ergebnis mit
`"kind": "Found"` und einem verschachtelten `"manifest"`, statt eines bloßen Manifests,
wie es für `publish --manifest` geeignet wäre. `lookup` erfordert keinen gültigen
Umschlag und prüft nicht, ob der gespeicherte Name und die Version mit dem angefragten
Pfad übereinstimmen.

### `search` {#search}

Kombinieren Sie beliebige der optionalen Filter. Jeder angegebene Filter muss zutreffen:

| Option | Abgleich |
|---|---|
| `--name` | Groß-/kleinschreibungsabhängiger Teilstring des Manifestnamens |
| `--paper-doi` | Exakter Eintrag in `tags.paper_doi` |
| `--framework` | Exakter Eintrag in `tags.framework_lineage` |
| `--theorem` | Exakter Eintrag in `tags.theorem_catalogue` |
| `--require-attestation` | Vorhandensein der angegebenen Attestierungsart |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

Ohne Filter listet `search` die Manifeste auf, die es lesen kann. Unlesbare oder
fehlerhafte Einträge werden übersprungen. `search` ist eine Auffindungsoperation: Ein
Treffer belegt weder die Gültigkeit des Umschlags noch die Wahrheit einer Attestierung.

### `verify` {#verify}

Berechnet den Chain-Hash neu und meldet, welche Attestierungsarten vorhanden sind:

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Der Befehl schlägt fehl, wenn `lookup` fehlschlägt oder der Umschlag inkonsistent ist.
Fehlende Attestierungen lassen ihn nicht fehlschlagen. Die JSON-Werte unter
`attestations` sind boolesche Präsenzwerte, keine Ergebnisse einer Signaturprüfung
oder Beweisprüfung.

### `consensus` {#consensus}

Vergleicht protokollierte Chain-Hashes über lokale Verzeichnis-Roots hinweg. Geben Sie
mindestens ein `--mirror` an; jedes ist ein Dateisystempfad, keine URL:

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

Die CLI verwendet die Standardrichtlinie der Bibliothek, die nur Manifeste vergleicht,
die als `Found` zurückgegeben werden. Ihr Ergebnis hat folgende Grenzen:

| Spiegel-Lookup-Ergebnisse | `consensus` | `agreed_chain_hash` |
|---|---|---|
| Alle gefundenen Manifeste tragen denselben Chain-Hash | `true` | Dieser Hash |
| Gefundene Manifeste tragen unterschiedliche Chain-Hashes | `false` | `null` |
| Kein Manifest gefunden | `true` | `null` |

`NotFound` und Spiegel-spezifische Lookup-Fehler brechen die Übereinstimmung unter
gefundenen Manifesten nicht. Ein Root, das nicht geöffnet werden kann, lässt den
Befehl vor dem Vergleich fehlschlagen. Der Befehl gibt einen Exit-Code ungleich null
zurück, wenn `consensus` false ist, aber selbst ein Lookup, bei dem überall nichts
gefunden wurde, kann erfolgreich beendet werden. Prüfen Sie `per_mirror` und verlangen
Sie die erwarteten `Found`-Ergebnisse, bevor Sie die Ausgabe als Nachweis für
Verfügbarkeit werten.

Der Vergleich prüft weder die Gültigkeit des Umschlags noch die gespeicherte
Namens-/Versionsidentität, Signaturen oder eine Mindestanzahl erfolgreicher Spiegel.
Übereinstimmende Hashes allein belegen nicht, dass jeder Spiegel das Paket besitzt
oder dass sein Inhalt vertrauenswürdig ist. Es gibt keine CLI-Flags für ein Quorum
oder vertrauenswürdige Herausgeberschlüssel.

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

Erstellt ein Beispiel im Speicher und gibt dessen Lookup-Ergebnis aus. Es wird nichts
in ein lokales Registry-Root geschrieben. Das Beispiel verwendet synthetischen Inhalt
und Platzhalter-Attestierungsdaten; es ist eine Metadaten-Demonstration. Wie bei
`lookup` verpackt das JSON das Manifest innerhalb eines `Found`-Ergebnisses.

## Reproduzierbarkeitsumschlag {#reproducibility-envelope}

Der Erzeuger liefert die durch `input_hash`, `build_env_hash` und `output_hash`
repräsentierten Bytes. Diese Felder sollen Eingaben, die Build-Umgebung bzw. Ausgaben
beschreiben. Der Bibliothekshelfer `CogReproEnvelope::compute` hasht jede übergebene
Bytesequenz mit BLAKE3 und kodiert das Ergebnis als Kleinbuchstaben-Hexadezimalwert.
Er sucht keine Dateien und stellt keinen Toolchain-Datensatz zusammen.

Der Chain-Hash wird über die UTF-8-Komponentenstrings mit Zeilenumbruch-Trennzeichen
und ohne abschließenden Zeilenumbruch berechnet:

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

Die Umschlagprüfung der CLI wendet diese Formel auf die Strings im Manifest an. Sie
validiert nicht separat deren Hexadezimalformat und berechnet deren zugrunde liegende
Bytes nicht neu. Andere Manifestfelder, einschließlich Abhängigkeiten und
Attestierungen, fließen in diese Formel nicht direkt ein.

## Manifest-JSON {#manifest-json}

Dies ist die Manifeststruktur mit illustrativen Hash- und Signatur-Platzhaltern.
Ersetzen Sie diese vor der Verwendung der Datei mit `publish` durch Werte, die für
Ihre Inhalte erzeugt wurden.

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

Zeitstempel sind im Manifest angegebene Unix-Sekunden. Abhängigkeitsbeschränkungen
sind gespeicherte Strings; kein Befehl dieser Familie löst sie auf, durchläuft
Abhängigkeiten oder prüft einen Abhängigkeitsabschluss.

### Attestierungsarten {#attestation-kinds}

Die akzeptierten Artnamen beschreiben die vom Herausgeber deklarierte Evidenz:

| Art | Deklarierte Evidenzkategorie |
|---|---|
| `verified_ci` | Verifikation in der CI |
| `honesty` | Beweis-Redlichkeits-Audit |
| `coord` | Konsistenz von Verifikations- und Framework-Annotationen |
| `cross_format` | Formatübergreifende Verifikations- oder Exportprüfungen |
| `framework_soundness` | Framework-Korrektheits-Audit |

Art, Unterzeichner-Label, Signatur und Zeitstempel sind gespeicherte Werte. Das
Veröffentlichen eines solchen Datensatzes führt das benannte Audit nicht aus. Der
Suchfilter `--require-attestation` prüft ausschließlich die Art.

Für Aufrufer, die die Rust-Bibliothek integrieren, stellen `sign_attestation` und
`verify_attestation` Ed25519-Operationen mit explizit übergebenen Schlüsseln bereit.
`MultiMirrorClient::lookup_with_consensus_policy` akzeptiert außerdem explizite
Quorum-, Identitäts- und Attestierungsschlüssel-Anforderungen. Dies sind getrennte
Bibliotheks-APIs; die obigen CLI-Befehle aktivieren diese Prüfungen nicht.

## Verwandte Werkzeuge und Implementierung {#related-tools-and-implementation}

- [Cog-Pakete](/de/docs/tooling/cog-packages) beschreibt Befehle für Quellpakete und
  Projektabhängigkeiten.
- [SMT-Zertifikatsinspektion](/de/docs/tooling/cert-replay) dokumentiert separate
  Zertifikatsinspektionswerkzeuge; der lokale Manifestkatalog ruft sie nicht auf.
- Die [CLI-Handler](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)
  definieren Befehlsvalidierung, Ausgabe und Exit-Verhalten.
- Die [Registry-Bibliothek](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)
  definiert `CogManifest`, Umschlagberechnung, lokale Speicherung und Spiegelrichtlinien.
