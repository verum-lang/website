---
sidebar_position: 21
title: Ring-Architektur der Standardbibliothek
description: "Die azyklische Neun-Ring-Abhängigkeitsarchitektur von Verum core/, kohäsive Ringe, Laufzeitprofile und das vorkompilierte .vbca-Archiv."
locale: "de"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/de/docs/architecture/stdlib-ring-architecture"
---

# Ring-Architektur der Standardbibliothek {#standard-library-ring-architecture}

Verums Standardbibliothek liegt in einem einzigen geschichteten Baum — `core/` —, der durch ein maschinell geprüftes Abhängigkeitsgesetz in `core/rings.toml` geregelt wird und vorab in ein eingebettetes Bytecode-Archiv (`runtime.vbca`) mit einem bei Bedarf geladenen Metadaten-Sidecar (`runtime.core_metadata`) kompiliert wird.

Jedes Modul in `core/` gehört zu einem von **neun geordneten Ringen**, vom primitiven Grundvokabular der Sprache in Ring `0` bis hin zu Integrationsclients für entfernte Dienste in Ring `5.5`. Das zugrunde liegende Gesetz ist einfach:

> **Ein Modul in Ring `N` darf nur von Ringen `< N` abhängen oder azyklisch innerhalb von Ring `N`. Aufwärtsgerichtete Kanten existieren niemals, und ringinterne Zyklen sind außerhalb explizit deklarierter kohäsiver Ringe verboten.**

```verum
// Explizite selektive Mounts halten Abhängigkeiten in niedrigen Ringen sauber:
// Das Einbinden des definierenden Submoduls zielt auf Ring 0 statt auf das Ring-2-Dachmodul.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## Schnellstart {#quick-start}

Kombinieren Sie Ring-0-Primitive (`core.base`, `core.collections.list`,
`core.text.text`) aus dem vorkompilierten `core/`-Archiv in einem einzigen
ausführbaren Skript (Ring 1 enthält die `platform`-Schicht — `sys`, `mem`,
`target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` —
und Ring 2 stellt die Dachmodule `core.collections` und `core.text` bereit):

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. Warum eine einzige geschichtete `core/`-Bibliothek {#single-layered-core}

### Denkmodell {#mental-model}

Anstatt die Standardbibliothek auf separate `core`-, `alloc`- und `std`-Crates aufzuteilen — bei denen identische Protokolle und Adapter über Crate-Grenzen hinweg dupliziert werden müssen —, organisiert Verum die gesamte Bibliothek als **ein einheitliches `core/`-Cog**, das in `runtime.vbca` kompiliert wird. Zielspezifische Fähigkeits-Teilmengen werden zur Kompilierzeit über `@cfg(runtime = ...)`-Profile ausgewählt, anstatt Bibliotheks-Crates auszutauschen.

### Laufzeitprofile (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| Profil | `@cfg`-Selektor | Laufzeitkonfiguration (`core.runtime`) | Fähigkeiten und Ziel-Anwendungsfall |
|---|---|---|---|
| Full | `@cfg(runtime = "full")` | `FullRuntime` | Work-Stealing-Async-Executor, CBGR-Heap-Allocator (Capability-basierte Generationenreferenzen), OS-Threads, nativer I/O-Treiber (`io_uring` / `kqueue` / `IOCP`) |
| Single-thread | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | Single-Threaded-Async-Event-Loop für WASM und ressourcenbeschränkte Umgebungen |
| No-async | `@cfg(runtime = "no_async")` | `SyncRuntime` | Synchrone blockierende I/O und Threads ohne Async-Scheduler |
| No-heap | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Stack-, Arena- und Festpool-Allokatoren (`core.runtime.stack_alloc`) ohne dynamischen Heap |
| Embedded | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Minimale Kern-Intrinsics, statische Ringpuffer und Bare-Metal-Panic-Handler für Mikrocontroller |
| No-runtime | `@cfg(runtime = "none")` (auch `no_runtime`-Modus) | `core.sys.no_runtime` | Synchrone Stubs (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) ohne Laufzeit-Bootstrap |

Während der standardmäßigen Archiv-Vorkompilierung schließt `crates/verum_compiler/src/module_utils.rs` Dateisubmodule aus, die auf reduzierte Laufzeiten beschränkt sind (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — konkret `core/sys/embedded.vr` und `core/sys/no_runtime.vr`), damit Stubs reduzierter Laufzeiten niemals mit Typen der vollständigen Laufzeit in `runtime.vbca` kollidieren. Ziel-OS- und Zielarchitektur-Gates (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) bleiben im Modulgraphen erhalten, sodass die Cross-Target-Kompilierung stets jede Plattformdeklaration sieht.

### Kuratierte Prelude-Disziplin {#curated-prelude-discipline}

`core/mod.vr` erzwingt ein striktes Einschlussgesetz für `core.prelude`: **Ein Name gelangt nur dann in das Prelude, wenn die Sprachgrammatik, der Typechecker oder `@derive` voraussetzen, dass er überall im Gültigkeitsbereich liegt**.

- Das Prelude re-exportiert explizit kuratierte `base`-Submodule (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, zentrale `iterator`-Protokolle und Bereichskonstruktoren, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, compiler-adressierte Debug-Formatierer (`text.format.{format_debug, format_debug_text}`) sowie `List`, `Map`, `Set`, die direkt aus ihren definierenden Ring-`0`-Submodulen (`collections.{list,map,set}`) eingebunden werden.
- Domänenhilfsprogramme, Synchronisationsprimitive, mathematische Funktionen und Standard-`context`-Dienste (`Database`, `Logger`, `Clock`, `FileSystem`) werden niemals implizit im gesamten Gültigkeitsbereich exportiert — Code bindet sie explizit ein und wahrt damit Verums Prinzip expliziter Abhängigkeiten.

---

## 2. Das Neun-Ring-Abhängigkeitsgesetz (`core/rings.toml`) {#nine-ring-dependency-law}

Die Schichtung von `core/` wird als Datenstruktur in `core/rings.toml` deklariert. Ringe verwenden numerische Indizes — einschließlich gebrochener Indizes (`0.5`, `1.5`, `5.5`) —, da das Abhängigkeitsgesetz ausschließlich die numerische Ordnung vergleicht (`ring(src) < ring(dst)`). Das Einfügen einer semantischen Zwischengrenze kostet einen einzigen TOML-Abschnitt, ohne bestehende Ringe neu nummerieren zu müssen.

```mermaid
flowchart BT
    R0["Ring 0 · primitive (kohäsiv)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Ring 0.5 · contract<br/>context.random, base.serde"]
    R1["Ring 1 · platform (kohäsiv)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Ring 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Ring 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Ring 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Ring 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Ring 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Ring 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Vollständige Ring-Übersicht {#complete-ring-roster}

Jedes in `core/rings.toml` deklarierte Standardbibliotheks-Modul und jede Submodul-Überschreibung:

| Ring | Name | Kohäsiv | Deklarierte Module (`core/rings.toml`) | Architektonische Rolle |
|---|---|---|---|---|
| `0` | `primitive` | Ja (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Sprachvokabular, das von Grammatik, Typechecker, `@derive` und Prelude benannt wird |
| `0.5` | `contract` | Nein | `context.random`, `base.serde` | Reine Protokoll- und `context`-Verträge, die nur von Ring `0` abhängen, ohne Plattform- oder I/O-Implementierung |
| `1` | `platform` | Ja | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Grenze zu Hardware, Target-Metadaten, SIMD-Primitiven, Syscalls, CBGR-Allocator, Speicherordnung, Prozessumgebung und Adresswerten |
| `1.5` | `byte-primitive` | Nein | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Reine Berechnungen auf Bytes: Digests, MACs mit Schlüssel, Entropie, zeitkonstante Operationen, elliptische Kurven, KDFs, Chiffren und AEADs |
| `2` | `data` | Nein | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Container, Formatierung, Serialisierung, algebraische Mathematik, byteweise SIMD-Helfer, URL-Parsing, Interrupt-Helfer, synchrone I/O, Wand-/monotone Uhren, Locks und Wert-Algorithmen |
| `3` | `runtime` | Nein | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Ausführungsdienste: Async-Executoren, Tasks, Channels, strukturierte Supervision, DI-Kontext-Scopes, Signal-Watches, Observability und laufzeitgestützte Mathematik |
| `4` | `language-services` | Nein | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Compile-Time-Metaprogrammierung, Paketmanifeste/-signierung, Beweiskernel-Brücken, Verifikations-APIs, eingebettetes Scripting und Diagnostik |
| `5` | `domain` | Nein | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Vollständige Anwendungssubsysteme: SQLite/Postgres/MySQL-Clients, HTTP/TLS/QUIC-Netzwerk, X.509/Policy-Sicherheit, TUI, CLI/Shell-DSLs, Adapter |
| `5.5` | `integration-client` | Nein | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Netzwerkaufrufende Integrationsclients, die strikt oberhalb von `net` (Ring `5`) angesiedelt sind |

:::tip{title="Platzierung folgt Garantie, nicht Thema"}
Verzeichnisnamen spiegeln benutzerorientierte Themengebiete wider, während die Ring-Platzierung **Abhängigkeitsgarantien** abbildet. So liegen beispielsweise `security.cipher`, `security.aead`, `security.ecc` und `security.kdf.{hkdf,pbkdf2}` unter `core/security/`, weil es kryptografische Algorithmen sind, sitzen aber auf Ring `1.5`, damit TLS und QUIC in `net` (Ring `5`) Pakete verschlüsseln können, ohne einen `net <-> security`-Zyklus zu erzeugen. Umgekehrt führen `security.x509.crl_client` und `ocsp_client` HTTP-Roundtrips aus und liegen auf Ring `5.5` oberhalb von `net`, während das Offline-Parsen von Zertifikaten in Ring `5` verbleibt.
:::

---

## 3. Kohäsive Ringe, `inherited_budget` und deklarierte Ausnahmen {#cohesive-rings-and-enforcement}

### Maschinelle Durchsetzung in der CI {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py` (aufgerufen über `make check-rings`) parst jede `mount`-Anweisung in `core/**/*.vr` und erzwingt vier Invarianten:

```bash
# Ring-Gesetz durchsetzen (Exit-Code ungleich null bei unplatziertem Modul, Aufwärtskante, Zyklus oder Budgetüberschreitung)
python3 scripts/ci/check_core_rings.py

# Vollständige Bestandsaufnahme aller Abhängigkeiten zwischen Modulen ausgeben
python3 scripts/ci/check_core_rings.py --census
```

1. **Vollständigkeit**: Jede `.vr`-Datei unter `core/` muss über das längste deklarierte Präfix in `core/rings.toml` einem Ring zugeordnet sein. Das Hinzufügen eines neuen Top-Level-Moduls ohne Zuweisung zu einem Ring lässt das Gate fehlschlagen.
2. **Verbot von Aufwärtskanten**: Jeder `mount` von Ring `rs` nach Ring `rd` mit `rd > rs` schlägt fehl, sofern er nicht ausdrücklich unter `[exceptions]` aufgeführt ist.
3. **Ringinterne Azyklizität**: Kanten zwischen zwei verschiedenen Modulen *desselben* Rings (`text -> collections`, `io -> time`) sind zulässige laterale Struktur, aber jeder Zyklus zwischen zwei getrennt platzierten Einheiten in einem nicht-kohäsiven Ring lässt das Gate fehlschlagen.
4. **Vollständige Mount-Sichtbarkeit**:
   - **Root-Mounts (`mount core.*;` / `mount core.{...};`)** werden zu genau den definierenden Submodulen expandiert, die von `core/mod.vr` re-exportiert werden, wodurch verhindert wird, dass ein Root-Re-Export eine Aufwärtskante in Hunderte von Dateien einschleust.
   - **Relative `super.`-Mounts** werden gegen das Dateisystem aufgelöst, sodass modulübergreifende Aufstiege (wie `mount super.super.mem.allocator.{...};`) identisch zu absoluten Mounts geprüft werden.
   - **Groß-/Kleinschreibung-sensitiver Pfadabgleich** stellt sicher, dass macOS und Linux identische Modulkanten berechnen, wenn sich ein Symbolname nur in der Groß-/Kleinschreibung von einem Dateinamen unterscheidet (z. B. `collections.List` vs. `collections/list.vr`).

### Warum Ring `0` und Ring `1` kohäsiv sind {#why-ring-0-and-ring-1-are-cohesive}

Ein Ring setzt `cohesive = true` nur dann, wenn seine Mitglieder aus mathematischer oder systemtechnischer Notwendigkeit gegenseitig voneinander abhängen, sodass das Aufbrechen des Zyklus künstliche Code-Duplikation erzwingen würde:

- **Ring `0` (`primitive`)**: `Maybe.ok_or` konvertiert nach `Result`, während `Result.ok` zurück nach `Maybe` konvertiert; `base` und `intrinsics` stützen sich gegenseitig aufeinander; `base` verwendet `List`, `Map`, `Set` und `Text` in Kernsignaturen, während `collections.list` auf `base.{coercion,memory,ordering}` aufbaut.
- **Ring `1` (`platform`)**: Blockierende Atomics in `sync.atomic` rufen OS-Futex-Syscalls in `sys.{linux,darwin,windows}.thread` auf, während `sys.windows.winsock2` `AtomicInt` benötigt, um die Winsock-Initialisierung abzusichern; `intrinsics.lowlevel` liest `sys.linux.auxv`, um CPU-Fähigkeiten abzufragen, während `sys` auf Low-Level-Intrinsics aufbaut; `mem` ruft direkt Syscalls für virtuellen Speicher aus `sys` auf.

Die Zyklusprüfung überspringt *ausschließlich* Ringe, die explizit als `cohesive = true` markiert sind. Jeder andere Ring (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) erzwingt eine strikte DAG-Ordnung zwischen seinen platzierten Einheiten.

### Longest-Prefix-Auflösung und gezielte Submodul-Überschreibungen {#longest-prefix-resolution-narrow-submodule-overrides}

Der Ring einer Datei wird durch das **längste deklarierte Präfix** in `core/rings.toml` bestimmt. Dadurch kann ein einzelnes benutzerorientiertes Verzeichnis sauber mehrere Ringe überspannen:

- **Herabgestufte Überschreibungen**: `collections.{list,map,set,slice}` und `text.{text,char,binary64}` sinken auf Ring `0`, während spezialisierte Container (`deque`, `btree`, `bloom`) sowie Regex/Formatierung in Ring `2` bleiben; `sync.atomic` und `net.addr` sinken auf Ring `1`, während Mutexe in Ring `2` und DNS-Auflösung (`net.resolve`) in Ring `5` bleiben; `net.url` sinkt auf Ring `2`.
- **Heraufgestufte Überschreibungen**: `base.serde` steigt auf Ring `0.5` (Serialisierungsprotokolle, die von Ring `0` nicht genutzt werden), `base.env` steigt auf Ring `1` (Abfragen der OS-Umgebung), `simd.bytes`, `sys.interrupt` und Wert-Algorithmen (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) steigen auf Ring `2`, und `sys.signal` steigt neben `signal` auf Ring `3`.

Da die Präfixauflösung Dachmodule an ihrem eigenen Ring sieht, müssen Ring-`0`-Dateien definierende Submodule importieren (`mount core.collections.list.List;`) statt des Ring-`2`-Dachmoduls (`mount core.collections.List;`), da Letzteres eine Aufwärtsabhängigkeit einführen würde.

### Der `inherited_budget`-Sperrmechanismus in Ring `0` {#the-ring-0-inheritedbudget-ratchet}

Die Longest-Prefix-Vererbung bedeutet, dass eine neu in `core/base/` oder `core/intrinsics/` angelegte Datei stillschweigend in Ring `0` landet, sofern keine explizite Überschreibung angegeben wird. Um ein Aufblähen des Fundaments zu verhindern, ohne für jede primitive Datei Boilerplate-Einträge zu verlangen, deklariert `[ring.0]`:

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` zählt jedes Modul, das allein durch Vererbung eines übergeordneten Präfixes in Ring `0` landet (ausgenommen Einträge, die explizit in `ring.0.modules` aufgeführt sind). Die Anzahl darf frei sinken (und der Checker schlägt vor, das Budget zu senken, um Einsparungen festzuschreiben); ein Überschreiten von `inherited_budget` lässt die CI fehlschlagen und erfordert entweder das Verschieben der neuen Datei in ihren tatsächlichen Ring oder eine Begründung für eine Budgeterhöhung in `core/rings.toml`.

### Deklarierte Ausnahmen (`[exceptions]`) {#declared-exceptions-exceptions}

Wenn das Verschieben einer Kante in die eine oder andere Richtung die Architektur verschlechtern würde, erlaubt `core/rings.toml` einen eng begrenzten Eintrag unter `[exceptions]`. Jede Ausnahme wird **bei jedem Checker-Lauf gut sichtbar ausgegeben** (niemals verborgen) und muss sowohl dokumentieren, warum Alternativen schlechter sind, als auch welche Architekturänderung sie wieder beseitigen wird:

| Deklarierte Ausnahme | Grund | Ablösepfad |
|---|---|---|
| `base.memory -> mem` | CBGR-Referenzprüfungen in Ring `0` benötigen `AllocationHeader`, `HEADER_SIZE` und `cbgr_alloc`/`cbgr_dealloc`, während `mem` von OS-`mmap`-Syscalls in Ring `1` abhängt. | Syscall-freies `mem/header.vr` in Ring `0` abspalten und Allokation direkt über CBGR-Intrinsics anbinden (oder reine Referenzvalidierung von allozierenden Hilfsfunktionen trennen). |
| `random.deterministic -> math.constants` | Das Box-Muller-Normal-Sampling in Ring `1.5` benötigt `PI`; ein Anheben von `random.deterministic` bricht `math.{tensor,simple}` in Ring `2`, während ein Absenken von `math.constants` Ring `1` für einen einzigen Abnehmer verbreitert. | Transzendente Sampler auslagern oder eine eigenständige Konstante bereitstellen, falls Ring `1.5` jemals auf uniforme PRNGs beschränkt wird. |
| `random.deterministic -> math.elementary` | Transzendente Verteilungen (`normal_01`, `exponential`, `gamma`) erfordern skalares `sqrt`, `log`, `cos`, `sin`, `exp`, `abs` und `floor`. | Gekoppelt mit `math.constants` oben. |

---

## 4. Vorkompiliertes Archiv (`.vbca` v1.2) und Metadaten (`VRMETA2` v51) {#precompiled-archive-and-metadata}

Alle 53 Top-Level-Module von `core/` bei jedem `verum check` oder `verum build` aus den Quellen zu kompilieren, würde unvertretbare Kaltstart-Latenz verursachen. Stattdessen kompiliert Verum `core/` einmalig zur Toolchain-Build-Zeit über das eigenständige Binary `verum_stdlib_precompiler` (`crates/verum_stdlib_precompiler/src/main.rs`) vor und bettet die verifizierten Ausgaben direkt in das Compiler-Binary ein.

### Build-Pipeline und strikte Publikationsrichtlinie {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` trägt bewusst kein eingebettetes Archiv (und durchbricht damit das Henne-Ei-Problem beim Bootstrap). Ausgeführt auf einem gewöhnlichen OS-Worker-Stack unter `verum_common::memory_budget::BudgetedAllocator`, durchläuft `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) fünf atomare Phasen:

1. **Quell-Snapshot und Anforderungsprüfung**: Erstellt einen Snapshot von `core/` in einem isolierten Staging-Verzeichnis, sodass parallele Änderungen im Arbeitsbereich den Backvorgang nicht beschädigen können.
2. **Bootstrap-VBC-Kompilierung**: Führt `CompilationPipeline::compile_core` über alle 53 Top-Level-Module (plus das Inline-`prelude`) aus und nutzt dabei einen optionalen persistenten `.vbcm`-Pro-Modul-Cache, der nach Compiler-Digest, Target, Validierungsmodus und Modul-AST geschlüsselt ist. Jeder Kompilierungsfehler bricht die Veröffentlichung ab (`!result.errors.is_empty()` lässt den Vorgang fehlschlagen).
3. **Archiv-Rücklesung und Sidecar-Erzeugung**: Liest das im Staging befindliche `runtime.vbca` zurück, validiert es und erzeugt anschließend `runtime.core_metadata` (`VRMETA2\0` v51) sowie `runtime.symbol_graph` (vorgescannten Funktions-/Symbol-Index für schnelle verzögerte Archivabfragen).
4. **Quittungssignierung und atomare Veröffentlichung**: Hält einen BLAKE3-Inhalts-Digest im Bake-Receipt fest, benennt alle Staging-Ausgaben atomar an ihren Zielort um und verifiziert das veröffentlichte Archiv gegen das Receipt.
5. **Compiler-Einbettung**: `crates/verum_compiler/build.rs` bettet `runtime.vbca`, `runtime.core_metadata` und `runtime.symbol_graph` in das schreibgeschützte Datensegment (`.rodata`) der `verum`-Programmdatei ein.

### Wire-Layout: `runtime.vbca` (VBCA v1.2) & `runtime.core_metadata` (`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — VBC-Archiv v1.2 (crates/verum_vbc/src/archive.rs)        │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 Bytes)                                                       │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ MODUL-FRAMES & KOMPAKTE GETEILTE SEITEN (ArchiveFlags::SHARED_BASE)     │
│   FRAME    (Tag 0): unabhängiges zstd-komprimiertes Basis-VbcModule     │
│   PAGE     (Tag 1): anchor_id + Zeilentabelle + zstd-Patches +          │
│                     BLAKE3 (32B); VBCA 1.2 ergänzt reversiblen          │
│                     8-Byte-Delta-Prädiktor                            │
│   FOLLOWER (Tag 2): 4-Byte-Eigentümerseiten-Index (nicht-rekursiv)      │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (bei index_offset)                                                │
│   Pro Modul: name, data_offset, data_size, content_hash, Dep-Indizes    │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 Bytes, Zero-Copy in .rodata)                                 │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (in O(1) ohne Dekodierung lesbar)              │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ KOMPAKTES VERZEICHNIS (zstd-kompr. MetadataDirectory, Dekod. < 2 ms)   │
│   Shard-TOC (Offset, Längen, BLAKE3-Digest) + Typ-/Protokoll-/Fn-Indizes│
│   + Coercion-Marker + Varianten-Ktors + Public-Consts + Context-Decls   │
├─────────────────────────────────────────────────────────────────────────┤
│ PRO-MODUL-SHARDS (zusammenhängende zstd-ModuleMetadataShard-Frames)     │
│   Durch BLAKE3 verifiziert, begrenzt dekomprimiert, lock-frei gecacht   │
└─────────────────────────────────────────────────────────────────────────┘
```

Wesentliche Effizienzeigenschaften beider Formate:

- **Geteilte Seiten in VBCA v1.2 (`crates/verum_vbc/src/archive/compact.rs`)**: Mehrere serialisierte Stdlib-Module teilen sich große Abschnitte von Konstantenpools, Typdeskriptoren und korrelierten `(FunctionId, StringId)`-Tabellen. Ein `PAGE`-Frame entleiht unveränderte Byte-Bereiche von einem einzigen normalen `FRAME`-Anker (Referenzen sind niemals rekursiv), prüft die Integrität über einen nachgestellten 32-Byte-BLAKE3-Seiten-Fingerabdruck und wendet bei langen korrelierten Literalfolgen einen reversiblen 8-Byte-Stride-Delta-Prädiktor an, ohne VBC-Tabellen parsen zu müssen. Ein archivspezifischer, thread-sicherer `PageCache` hält dekodierte Basen und Seiten im Cache, sodass beim Durchlaufen des Archivs keine Seite zweimal dekomprimiert wird.
- **Bei Bedarf geladenes `VRMETA2\0`-Schema v51 (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: Beim Start wird der eingebettete Sidecar per Zero-Copy aus `.rodata` geöffnet, der 32-Byte-`content_hash` in konstanter Zeit gelesen und **ausschließlich** `MetadataDirectory` dekodiert (Budget unter 2 ms, null materialisierte Modul-Shards). Das Typechecking dekodiert einzelne `ModuleMetadataShard`-Frames bei Bedarf — wobei der BLAKE3-Digest jedes Shards geprüft und die zstd-Ausgabe begrenzt wird (32 MiB Shard-Obergrenze, 16 MiB Verzeichnis-Obergrenze) — und vermeidet so redundantes Parsen von `core/` bei jedem Compiler-Aufruf.

---

## 5. Plattform- und Laufzeit-Teilbaumgrenzen {#platform-and-runtime-boundaries}

Plattformspezifische OS-Schnittstellen, architekturspezifische `@llvm_only`-Intrinsics und Stubs reduzierter Laufzeiten sind hinter expliziten `@cfg`-Modulgates isoliert, sodass portable obere Ringe niemals OS-spezifische Abhängigkeiten einschleppen:

| Teilbaum | `@cfg`-Gate | Grenzverantwortung |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Prozesseigene asynchrone Signal-Watches auf Basis von `core.sys.{linux,darwin}.signal_watch` |
| `core.sys.linux` | `@cfg(target_os = "linux")` | Direkte `syscall` / `svc #0`-Kernel-ABI, `io_uring`, `epoll`, `inotify`, `auxv`, Futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | Unterstützte `libSystem.B.dylib`-ABI, `kqueue`, Darwin-`errno`, Mach- / `ulock`-Threading |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, Windows-Synchronisationsprimitive |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Bare-Metal-Stack-Allocator, statischer Ringpuffer, Abort-/Halt-Panic-Handler |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` und `@cfg(runtime = "embedded")` | Synchrone Stubs ohne Laufzeit (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, Port-I/O, privilegierte Register (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, Systemregister, Speicherbarrieren, Cache-Operationen (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | POSIX-`termios`-Raw-Terminalmodus (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Eingabe-/Ausgabemodi der Windows Console API und Handle-Warteoperationen |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Geteilte Work-Stealing- / lokale Task-Queues für Async-Executoren |

Portable Fassaden sitzen direkt über diesen geschützten Teilbäumen, sodass Aufrufer Hardware- oder OS-Fähigkeiten über eine einheitliche API auswählen:

```verum
// Muster aus core/intrinsics/lowlevel/mod.vr und core/term/raw/mod.vr:
// Plattform-Teilbäume sind @cfg-geschützt, während portable Einstiegspunkte sauber dispatchen.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

Beachten Sie, dass `core.runtime.stack_alloc` (Stack-, Arena- und Festpool-Allokatoren) bewusst **nicht** `@cfg`-geschützt ist: Seine Festpuffer-Allokatoren besitzen keinerlei OS-Abhängigkeiten und bleiben in Scopes mit deterministischer Latenz unter dem `full`-Laufzeitprofil ebenso nutzbar wie auf `no_heap`- und `embedded`-Targets.

---

## Siehe auch {#see-also}

- [Standardbibliothek-Übersicht](/de/docs/stdlib/overview) — benutzerorientiertes Modulverzeichnis, Spickzettel für semantische Typen und Namenskonventionen.
- [Statuskonvention der Stdlib-Module](/de/docs/stdlib/status-convention) — Konformitätskennzeichnungen (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) und Regeln für Audit-Nachweise.
- [Intrinsic-, Wertkopie- und ABI-Verträge](/de/docs/architecture/intrinsic-and-abi-contracts) — VBC-Intrinsic-Dispatch, zurückgegebene Referenzen, Wertkopien, FFI-Byte-Puffer und Target-Triple-Lowering.
- [Architektur ohne libc](/de/docs/architecture/no-libc-architecture) — strikte Plattformgrenzen für generierten AOT-Code und Artefaktprüfung.
- [VBC Bytecode](/de/docs/architecture/vbc-bytecode) — VBC-Opcode-Familien und Instruktionskodierung.
- [Modulsystem](/de/docs/architecture/module-system) — `mount`-Auflösung, Sichtbarkeitsmodifikatoren und Cog-Struktur.
