---
sidebar_position: 9
title: Beweisexport
description: "Unterstützte Exportformate, Ablehnung externer Beweisziele, Ausgabepfade, Herkunfts-Sidecars und Zulassungsanforderungen für verum export."
locale: "de"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/de/docs/verification/proof-export"
---

# Beweisexport {#proof-export}

`verum export` (sowie sein Alias `verum export-proofs`) stellt zwei aktivierte
Exportziele bereit — **versionierte typisierte IR** (`typed-ir`) und
**OWL 2 Functional-Style Syntax** (`owl2-fs`) — während es externe Beweisziele
(`lean`, `coq`, `dedukti`, `agda` und `metamath`) **Fail-Closed ablehnt**,
bevor Ausgabedateien ermittelt oder erstellt werden.

:::warning{title="Externe Beweisziele werden vor Datei-E/A abgelehnt"}
Der Projektexporter bewahrt die exakte typisierte Quellaussage noch nicht bis
zu den Renderern externer Beweisassistenten. Das Ausgeben von
`axiom name : Prop`, `sorry`, `Admitted`, `postulate` oder `$= ? $.` würde
die Quellaussage nicht belegen, und ein Quellenverweis oder ein
Herkunfts-Sidecar kann eine fehlende Übersetzung nicht beheben. Die Anforderung
von `lean`, `coq`, `dedukti`, `agda` oder `metamath` beendet den Vorgang mit
Exit-Code `106` (`FeatureNotImplemented`) und lässt jede bereits vorhandene
benutzerausgewählte Ausgabe unberührt.
:::

## Schnellstart {#quick-start}

Verifizieren Sie ein einfaches arithmetisches Theorem lokal, bevor Sie dessen typisierte Beweis-IR mit `verum export --to typed-ir` (oder dem Alias `verum export-proofs`) exportieren:

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## Befehlsübersicht {#command-synopsis}

Sowohl `verum export` als auch `verum export-proofs` laufen über dieselbe
Implementierung in `crates/verum_cli/src/commands/export.rs`:

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| Flag / Argument | Erforderlich | Verhalten |
|---|---|---|
| `--to <FORMAT>` | Ja | Wählt das Zielformat (siehe Zieltabelle unten). |
| `[FILE]` | Nur für `typed-ir` | Einzelne `.vr`-Quelldatei zur Typprüfung und zum Export. Unbenutzt von `owl2-fs`, das das Projekt ab dem `Verum.toml`-Wurzelverzeichnis durchläuft. |
| `-o`, `--output <PATH>` | Nein | Zieldateipfad. Standardmäßig `<source>.vtir` für `typed-ir` und `certificates/owl2-fs/export.ofn` für `owl2-fs`. Übergeordnete Verzeichnisse werden automatisch angelegt. |
| `--with-provenance` | Nein | Schreibt für `owl2-fs` ein Attributions-Sidecar unter `<output>.provenance.json`. Von `typed-ir` ignoriert. Aktiviert keine abgelehnten externen Beweisziele und besitzt keine Beweisautorität. |

## Zielformate {#target-formats}

| Ziel (`--to`) | Akzeptierte Aliase | Endung | Status | Standard-Ausgabepfad | Exit-Verhalten |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | Aktiviert | `<source>.vtir` | `0` bei geprüften Exporten; ungleich null bei Typprüfungsfehler oder fehlendem `<FILE>` |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | Aktiviert | `certificates/owl2-fs/export.ofn` | `0` beim Export; ungleich null, wenn kein Manifest gefunden wird oder Datei-E/A fehlschlägt |
| `lean` | `lean4` | `.lean` | Abgelehnt | Nichts geschrieben | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | Abgelehnt | Nichts geschrieben | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | Abgelehnt | Nichts geschrieben | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | Abgelehnt | Nichts geschrieben | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | Abgelehnt | Nichts geschrieben | `106` (`FeatureNotImplemented`) |

Jeder nicht erkannte Formatname (zum Beispiel `isabelle`) wird bereits beim
Argument-Parsing mit einer Diagnose über ein ungültiges Argument und Exit-Code
`1` zurückgewiesen.

## Typisierte IR exportieren (`--to typed-ir`) {#exporting-typed-ir-to-typed-ir}

`typed-ir` gibt eine kanonische, versionierte, selbstbeschreibende
JSON-Serialisierung eines einzelnen geprüften Verum-Moduls
(`verum_compiler::typed_export`, Schema `verum-typed-ir` Version `2.0.0`) nach
der Frontend-Typprüfung und vor dem Bytecode- oder nativen Lowering aus.

```bash
# Standardausgabe: src/main.vtir
verum export --to typed-ir src/main.vr

# Expliziter Ausgabepfad
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### Vertrag und kanonische Bytes {#contract-and-canonical-bytes}

1. **Vor dem Export geprüft.** Das Frontend führt vollständiges Parsing,
   Registrierung und Typinferenz (`check_only`) aus, bevor das Artefakt
   erstellt wird. Eine Datei mit irgendeinem Typfehler wird abgelehnt und
   schreibt keine `.vtir`-Datei.
2. **Explizite Schemagrenze.** Wire-Typen werden explizit konvertiert, statt
   direkt aus internen AST-Strukturen serialisiert zu werden.
3. **Byte-Determinismus.** Maps verwenden sortierte Schlüssel, Deklarationen
   werden nach Namen sortiert, verschachtelte Elemente bewahren die
   Quellreihenfolge, und die Ausgabe ist hübsch formatiertes JSON mit einem
   abschließenden Zeilenumbruch. Es gelangen keine Zeitstempel, absoluten
   Dateisystempfade oder Umgebungswerte in die Datei.
4. **Strukturierte Ausdrücke mit verlustfreiem Fallback.** Verträge
   (`requires`, `ensures`, `decreases`), Attribute und Rümpfe werden, soweit
   abgedeckt, strukturell ausgegeben und fallen bei nicht abgedeckten Formen
   auf einen expliziten `Opaque { source }`-Knoten zurück, der vom kanonischen
   Pretty-Printer gerendert wird.
5. **Wörtliche Attribute.** Attribute bleiben mit ihren Namen und
   quellgerenderten Argumenten erhalten, sodass externe Backends an sie
   anknüpfen können.

Repräsentativer Top-Level-Umschlag:

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## OWL-2-Ontologien exportieren (`--to owl2-fs`) {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs` durchläuft alle `.vr`-Dateien unter dem aktuellen
Projektmanifest-Verzeichnis (unter Auslassung versteckter Verzeichnisse,
`target/` und `node_modules/`), konstruiert den mit
`verum audit --owl2-classify` geteilten kanonischen `Owl2Graph` und schreibt
ein W3C-OWL-2-Functional-Style-Syntax-Dokument (`.ofn`), sortiert für
deterministische CI-Diffs.

```bash
# Standardausgabe: certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# Benutzerdefinierter Ausgabepfad plus Herkunfts-Sidecar (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

Siehe [OWL-2-Integration](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)
für die genaue Attribut-zu-Axiom-Abbildung, Basis-IRI-Regeln sowie den
Round-Trip-Arbeitsablauf mit `verum import --from owl2-fs`.

### Herkunfts-Sidecar (`--with-provenance`) {#provenance-sidecar-with-provenance}

Wenn `--with-provenance` zusammen mit `--to owl2-fs` übergeben wird, schreibt
Verum `<output>.provenance.json` neben die `.ofn`-Datei.
Jeder Eintrag verzeichnet die während des Projektdurchlaufs ermittelte
Deklarationszuordnung:

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

Die Begleitdatei erfasst Axiome, Theoreme, Lemmata und Korollare, die in den gefundenen Quelldateien auf oberster Ebene deklariert sind. Mit `--with-provenance` bricht der Export bei einem Fehler beim Durchlaufen oder Parsen der Dateien, einer fehlerhaften `@framework`-Markierung an einer dieser Deklarationen oder einem mehrdeutigen Quelltextbereich ab, bevor eine der beiden Ausgabedateien geschrieben wird.

| Sidecar-Feld | Bedeutung |
|---|---|
| `schema_version` | Hat mindestens eine Deklaration mehrere `@framework`-Markierungen, gilt Version `2` für die gesamte Datei. Sonst gilt Version `1`. |
| `target_format` | Kanonische Zielzeichenkette (`"owl2-fs"`). |
| `declaration_count` | Anzahl der erfassten `axiom`-, `theorem`-, `lemma`- und `corollary`-Deklarationen. |
| `declarations[].name`, `kind`, `source_file` | Deklarierter Bezeichner, Schlüsselwortart und manifest-relativer Pfad. |
| `declarations[].framework_name`, `framework_citation` | Die beiden Felder beschreiben eine einzelne Markierung. Bei keiner oder mehreren Markierungen haben beide den Wert `null`. |
| `declarations[].frameworks` | Nur in Version `2`. Jede Deklaration enthält alle Paare `{name, citation}` in Quelltextreihenfolge, einschließlich Wiederholungen und unbekannter Namen. Ohne Markierung ist die Liste leer (`[]`). |
| `declarations[].discharge_strategy` | Stets `"statement_only"` — kennzeichnet Zuordnungsmetadaten ohne abgesenkten Beweisterm. |
| `declarations[].obligation_hash`, `proof_term` | Reservierte Felder (`null`); Herkunftsmetadaten zertifizieren keine Beweise und führen kein Replay durch. |

## Ablehnung externer Beweisziele {#refusal-of-foreign-proof-targets}

Der Aufruf von `verum export` oder `verum export-proofs` mit `lean`, `coq`,
`dedukti`, `agda` oder `metamath` schlägt unmittelbar fehl, bevor
Projektdateien gescannt oder das Dateisystem verändert werden:

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

Eine Wiederholung des Befehls überschreibt niemals ein vorhandenes Artefakt
und ersetzt es niemals durch ein unbewiesenes Gerüst. Etwaige anderswo
gespeicherte historische Gerüste bleiben unverifizierte Migrationseingaben und
sind keine Beweiszertifikate.

## Unterschiedliche Artefakte {#distinct-artifacts}

| Artefakt | Bedeutung |
|---|---|
| `verum-native/1`-Urteil | Exakte native Aussage und Zertifikat, die vom portablen Prüfer wiedergegeben (replayed) werden |
| `verum-native-funext/1`-Urteil | Natives Beweis-Replay unter explizit ausgewählter abhängiger Funktionsextensionalität |
| `verum-source-pi-id/1`-Träger | Tatsächlicher Quellcode plus ausgewählte Deklaration, elaboriert unter einem expliziten logischen Profil |
| `verum-source-finite/1`-Träger | Tatsächlicher endlicher Funktionskörper und Verträge, elaboriert in ein natives Urteil über alle Eingaben |
| `.vproof` | Minimales abgeschlossenes Zertifikat, das von `verum check-proof` unter seinem eigenen Eingabevertrag akzeptiert wird |
| `SmtCertificate` | Nicht vertrauenswürdiger Solver-Umschlag mit opaken Trace-Bytes und einem Verpflichtungs-Hash; wird von `replay_smt_cert` mit `UnsupportedSmtCertificate` abgelehnt |
| Typisierte IR (`.vtir`) | Kanonische geprüfte Programmdarstellung (`verum-typed-ir` v`2.0.0`), kein externer Theorembeweis |
| OWL-2-Ausgabe (`.ofn`) | Aus `@owl2_*`-Attributen ausgegebene Ontologiedarstellung, kein Beweis von Quellverträgen |
| Herkunfts-Sidecar (`.provenance.json`) | Quell- und `@framework(...)`-Zuordnungsmetadaten, kein Theoremzertifikat |

## Beibehaltene externe Renderer vs. aktivierte Zulassungspfade {#retained-foreign-renderers-vs-enabled-admission-paths}

Die in der Codebasis beibehaltenen internen externen Renderer sind
Implementierungskomponenten, die von Rendering-Regressionskontrollen ausgeübt
werden, jedoch keine aktivierten Beweiszulassungspfade des Projekts.
Unterstützte Anwendungen erhalten jedes explizite Argument, und Renderer
lehnen Zwischenpropositionen, bereichsgebundene Bindungen oder generische
Instanziierungen ab, die sie nicht originalgetreu übersetzen können, statt
diese Schritte wegzulassen, um nur eine abschließende Folgerung zu beweisen.

Formatierungsprüfungen allein belegen keine Akzeptanz durch den Zielprüfer.
Eine gezielte unabhängige Lean-Kontrolle prüft eine tatsächlich gerenderte
Anwendung und weist dieselbe Anwendung mit einem veränderten Argument zurück,
ohne eine allgemeine Übersetzungskorrektheit zu beanspruchen.

Für Quell- und native Beweisprüfungen verwenden Sie das
[Wissenssystem-Profil](./knowledge-systems.md) oder das explizite
[Profil für endliche Quellfunktionen](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Bedingungen für die Aktivierung eines Beweisziels {#conditions-for-enabling-a-proof-target}

Die Aktivierung eines externen Beweisziels als Projekt-Zertifikatsexporter
erfordert alle folgenden Punkte:

1. **Vollständige Erhaltung der Aussage.** Binder, Universumsebenen, abhängige
   Typen, Prämissen, Definitionen und angenommene Axiome müssen originalgetreu
   übersetzt werden, ohne Aussagen auf bloße `Prop`-Platzhalter zu kollabieren.
2. **Bewohnte Beweisterme.** Ein Beweisterm muss seine übersetzte Aussage
   bewohnen; eine Propositionsaussage ist nicht ihr eigener Beweis.
3. **Replay durch den Zielprüfer.** Der Zielprüfer muss den ausgegebenen Term
   ohne undeklarierte Annahme und ohne offene Lücke wiedergeben.
4. **Erhaltene Herkunft und Ergebnisse.** Quellidentitäten, Zielidentitäten
   und Prüferergebnisse müssen zusammen mit dem Zertifikat festgehalten werden.

Beweiserhaltung ist schwächer als Konservativität, Treue oder Äquivalenz der
Grundlagen. Jede stärkere metatheoretische Eigenschaft erfordert ihren eigenen
Beweis; ein Framework-Label kann keine davon belegen.

## Implementierung und weiterführende Dokumentation {#implementation-and-related-documentation}

- Projekt-Export-Zulassungs-Gate:
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- Typed-IR-Serialisierer:
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- Unabhängiger Quellelaborator:
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [CLI-Verifikationsworkflow](./cli-workflow.md): Exit-Codes (`101`, `105`,
  `106`) und Befehlsverträge.
- [Wissenssystem-Profil](./knowledge-systems.md): reproduzierbares natives und
  quellverknüpftes Replay.
- [OWL-2-Integration](./owl2.md): Functional-Style-Syntax-Export- und
  Import-Arbeitsablauf.
