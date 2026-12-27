---
sidebar_position: 14
title: Inkrementeller Verifikationscache
description: "Verum-Dokumentation: Inkrementeller Verifikationscache."
locale: "de"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/de/docs/tooling/incremental-cache"
---

# `verum cache-closure` — Inkrementeller Verifikationscache pro Theorem {#verum-cache-closure-per-theorem-incremental-verification-cache}

Bei Korpora mit Hunderten von Theoremen (ein typischer Forschungskorpus
umfasst 30 bis über 1000 Theoreme) ist eine vollständige Neuprüfung bei jedem
Speichern unzumutbar. Verums **inkrementeller Closure-Hash-Cache** speichert
Einträge der Form `(fingerprint → verdict)` pro Theorem auf der Festplatte;
stellt ein Verifikationslauf für ein Urteil `Ok` eine Fingerabdruck-Übereinstimmung
fest, überspringt er die erneute Kernel-/SMT-Prüfung vollständig.

## Schnellstart {#quick-start}

Berechnen Sie eine deterministische Compilezeit-Fingerabdruck-Konstante über `@const fn`
und bestätigen Sie identische Ergebnisse zur Laufzeit:

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## Mentales Modell {#mental-model}

Jedes Theorem besitzt einen typisierten **Closure-Fingerabdruck**:

```text
ClosureFingerprint = blake3(
    kernel_version       // pro Verum-Kernel-Release fixiert
    +  signature         // Nutzdaten der Theoremsignatur
    +  body              // Nutzdaten des Beweisrumpfs
    +  citations         // sortierte+deduplizierte @framework-Zitationen
)
```

Der Fingerabdruck ändert sich, wenn:

- sich die Signatur des Theorems ändert (Umbenennung, Hinzufügen einer
  `requires`-Klausel, Änderung eines Rückgabetyps);
- sich der Beweisrumpf ändert (Hinzufügen einer Taktik, Austausch eines
  `apply`-Ziels);
- sich die transitive `@framework(name, "citation")`-Zitationsmenge ändert
  (Sortierung + Deduplizierung erfolgt vor dem Hashing — die Reihenfolge spielt
  keine Rolle);
- **sich die Kernel-Version ändert.** Jede Änderung einer Kernel-Regel verändert
  die fixierte Kernel-Version und invalidiert damit bedingungslos ALLE Caches —
  die Vertrauensgrenze hat sich verschoben.

Eine Cache-Abfrage liefert eine typisierte **Entscheidung**:

| Entscheidung | Bedeutung |
|---|---|
| `Skip` | Fingerabdruck stimmt überein, zwischengespeichertes Urteil war Ok — erneute Kernel-Prüfung vollständig überspringen. |
| `Recheck (no_cache_entry)` | Dieses Theorem wird zum ersten Mal gesehen. |
| `Recheck (fingerprint_mismatch)` | Das Theorem wurde seit dem Schreiben des Caches geändert. |
| `Recheck (kernel_version_changed)` | Kernel-Versionsabweichung — gesamter Cache invalidiert. |
| `Recheck (previous_verdict_failed)` | Zwischengespeichertes Urteil war ein Fehlschlag; muss erneut bestätigt werden (der Kernel könnte neue Regeln gelernt haben). |

Jede erneute Prüfung lässt sich **auf eine konkrete Ursache zurückführen** — es
gibt kein stillschweigendes Durchfallen. Das ist der Kern des Vertrags.

## Einbindung in die Produktion {#production-wiring}

Der Cache ist in die Theorem-Beweis-Pipeline von `verum verify` eingebunden.
Zwei Flags steuern ihn:

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — aktiviert den Cache explizit. Standardmäßig deaktiviert.
- `--closure-cache-root <PATH>` — überschreibt das Wurzelverzeichnis des
  Caches. Impliziert `--closure-cache`. In der CI ist es üblich, hier auf einen
  gemeinsamen NFS-Pfad zu verweisen, damit mehrere Agenten zwischengespeicherte
  Urteile wiederverwenden.

Ist nichts gesetzt, liegt das Cache-Wurzelverzeichnis standardmäßig unter:

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— analog zu Verums `target/`-Layout für Build-Ausgaben.

Die Zusammenfassung eines Verifikationslaufs enthält eine Zeile zur
Cache-Trefferquote:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

Der Closure-Cache wird über CLI-Flags konfiguriert (`--closure-cache` und
`--closure-cache-root` bei `verum verify` sowie `--root` bei
`verum cache-closure`). Der Abschnitt `[verify]` in `verum.toml` definiert
**keine** `closure_cache_*`-Schlüssel; seine Schlüssel `cache_dir`,
`cache_max_size`, `cache_ttl`, `distributed_cache` und
`distributed_cache_trust` konfigurieren den separaten allgemeinen
Verifikationscache (siehe
[Referenz → verum.toml](/de/docs/reference/verum-toml)).

## Unterbefehl-Referenz {#subcommand-reference}

Der Unterbefehl `verum cache-closure` ist die Inspektions- und
Steuerungsoberfläche für den Cache:

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` überschreibt den Standard-Speicherort des Caches (derselbe Standard
wie beim Verify-Flag). Jeder Unterbefehl legt das Wurzelverzeichnis automatisch
an, falls es fehlt.

### `stat` {#stat}

Zusammenfassende Statistiken:

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` und `misses` sind Live-Zähler, die von der Cache-Instanz im Prozess
verwaltet werden; der Unterbefehl `stat` meldet den Zustand **auf der
Festplatte** plus gespeicherte Zähler (die bei neuen Handles bei 0 starten —
sie sind für die Telemetrie pro Lauf in der Verifikations-Pipeline gedacht).

### `list` {#list}

Jeder aktuell zwischengespeicherte Theoremname, einer pro Zeile.

### `get <theorem>` {#get}

Einen einzelnen Eintrag ausgeben (Fingerabdruck + Urteil). Klartext:

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

Gibt bei einem fehlenden Theoremnamen einen Exit-Code ungleich null zurück.

### `clear` {#clear}

Alle Einträge entfernen. Idempotent (das Leeren eines leeren Caches endet mit
Exit-Code 0 und `cleared: 0`).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

Cache abfragen: Skip / Recheck für den angegebenen Fingerabdruck melden, ohne
den Kernel aufzurufen. Die Nutzdaten für Signatur / Rumpf / Zitationen werden
mit blake3 gehasht, um den Fingerabdruck zu erzeugen. Jede stabile
Serialisierung des elaborierten Theorems funktioniert (die Verifikations-Pipeline
erledigt dies automatisch); für Ad-hoc-Aufrufe über die CLI übergeben Sie
einfach kanonische Zeichenketten.

`--kernel-version` verwendet standardmäßig die laufende Kernel-Version.

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## Validierungsvertrag {#validation-contract}

<!-- Deliberately not attributed to one command: the rules below
     span several subcommands of this family, so the CLI-flag gate
     cannot read them as one command's option table. -->

| Regel | Fehler |
|---|---|
| `--format` nicht `plain`/`json` | `--format must be 'plain' or 'json'` |
| `decide --signature` leer | `--signature must be non-empty` |
| `decide --body` leer | `--body must be non-empty` |
| `get <theorem>` fehlt | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` schlagen nie fehl (sie liefern selbst bei einem leeren
Cache-Wurzelverzeichnis den Exit-Code 0 — sie legen es automatisch an).

## Speicherlayout {#storage-layout}

Der Cache legt eine JSON-Datei pro Theorem unter dem Cache-Wurzelverzeichnis ab:

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

Dateiname = `<sanitized_name>-<short_blake3>.json`. Namen werden bereinigt
(alphanumerisch / `.` / `-` / `_` bleiben erhalten; alles andere wird durch `_`
ersetzt); ein 32-Bit-blake3-Suffix stellt sicher, dass verschiedene Namen auch
dann auf verschiedene Dateien abgebildet werden, wenn bereinigte Stämme
kollidieren.

Aufbau der JSON-Datei:

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

Beschädigte / unlesbare Dateien werden stillschweigend als „kein Eintrag“
behandelt — Parse-Fehler fallen sauber auf eine erneute Prüfung zurück, statt
den Lauf zu vergiften.

## Verteilter Cache (CI) {#distributed-cache-ci}

Für CI-Agenten, die sich einen Cache teilen, verweisen Sie mit
`--closure-cache-root` auf einen eingehängten NFS-Pfad (oder synchronisieren
über `rsync` / Objektspeicher):

```bash
# CI-Agent A, läuft um 09:00 Uhr:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# CI-Agent B, läuft um 09:05 Uhr auf demselben Branch:
#   theorem 137 → SKIP (Treffer vom Lauf von Agent A)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

Das Shared-Root-Muster funktioniert für jedes Speicher-Backend, das ein
POSIX-Verzeichnis bereitstellt (lokale Festplatte, NFS, ZFS, EFS). Für
objektspeicher- oder Redis-gestütztes Verifikations-Caching verwenden Sie die
separate Cache-Schicht `verum verify --distributed-cache URL`
(`[verify].distributed_cache`).

## Cache-Invalidierungsrichtlinien {#cache-invalidation-policies}

Der Cache invalidiert Einträge automatisch — es gibt keinen manuellen Schritt
zur Erkennung „veralteter Einträge“. Die vier Auslöser für eine Invalidierung:

1. **Kernel-Versionsabweichung** — jeder Eintrag, dessen gespeicherte
   `kernel_version` vom laufenden Kernel abweicht, wird als `Recheck`
   behandelt. Änderungen an Kernel-Regeln erhöhen die Version, sodass Benutzer
   bei einem Toolchain-Upgrade automatisch neu verifizieren.
2. **Fingerabdruck-Abweichung** — jede Änderung an der Signatur, am Beweisrumpf
   oder an der Zitationsmenge des Theorems erzeugt einen neuen Fingerabdruck.
3. **Vorheriger Fehlschlag** — ein zwischengespeichertes `Failed`-Urteil wird
   bei jeder Prüfung erneut ausgeführt. Dies ist beabsichtigt: Der Kernel hat
   möglicherweise neue Regeln gelernt, die eine zuvor offene Verpflichtung
   schließen; man möchte nicht weiter an den Fehlschlag glauben, wenn sich die
   Toolchain weiterentwickelt hat.
4. **Manuelles `clear`** — `verum cache-closure clear` entfernt alle Einträge;
   nützlich vor dem Benchmarking eines frischen Builds.

## Querverweise {#cross-references}

- **[Verifikation → CLI-Workflow](/de/docs/verification/cli-workflow)**
  — die vollständige Flag-Matrix des Befehls `verum verify`, einschließlich der
  `--closure-cache`-Integration.
- **[Architektur → Inkrementelle Kompilierung](/de/docs/architecture/incremental-compilation)**
  — umfassendere Pipeline für inkrementelle Kompilierung (Build-Cache,
  VBC-Cache, Beweis-Cache).
- **[Auto-Paper-Generator](/de/docs/tooling/auto-paper)** — jedes gerenderte
  Theorem trägt denselben Closure-Hash für den Reproduzierbarkeitsrahmen.
