---
sidebar_position: 1
title: Übersicht über die Standardbibliothek
description: "Verum-Dokumentation: Übersicht über die Standardbibliothek."
locale: "de"
canonicalId: "stdlib/overview"
canonicalSha256: "7d6498031071e8fe"
slug: "/de/docs/stdlib/overview"
---

# Übersicht über die Standardbibliothek {#standard-library-overview}

Die Verum-Standardbibliothek — `core` — ist in Verum geschrieben. Sie stellt
semantisch ehrliche Typen, Nebenläufigkeitsprimitive, E/A, Netzwerk, Mathematik
und eine reine Verum-Mathematikbibliothek (als Ersatz für `libm` von libc) bereit.

## Geschichtete Architektur {#layered-architecture}

Die Schichtung ist keine bloße Beschreibung — sie ist **Daten, und sie wird erzwungen**.
`core/rings.toml` deklariert, zu welchem Ring jedes Modul gehört, und
`scripts/ci/check_core_rings.py` misst bei jedem PR den tatsächlichen `mount`-Graphen
dagegen.

Verwenden Sie die Ring-Prüfung, um einen Checkout zu validieren:

```sh
python3 scripts/ci/check_core_rings.py
```

Ein Root-`mount` zählt als Abhängigkeit von der gesamten Re-Export-Menge in
`core/mod.vr`. Verwenden Sie selektive Modul-Mounts in niedrigeren Ringen, wenn ein
Root-Mount eine Abhängigkeit nach oben einführen würde. Die folgenden Ring-Deklarationen
definieren die zulässige Richtung der Abhängigkeiten.

```
Ring 5.5  integration-client  die CLIENT-Hälften: sigstore, tuf, oidc,
                              spiffe.workload_api, x509-Widerrufsclients
Ring 5    domain              net, security, database, storage, term, cli,
                              shell, mesh, redis, search, compress, money,
                              protobuf, architecture, theory_interop
Ring 4    language-services   meta, cog, proof, verify, archive, script,
                              diagnostics
Ring 3    runtime             async, runtime, concurrency, context, control,
                              tracing, metrics, signal, cache, action, eval
Ring 2    data                collections, text, encoding, math, simd, logic,
                              io, time, sync, configuration, id
Ring 1.5  byte-primitive      hash, mac, random, subtle,
                              security.{ecc, cipher, aead, kdf}
Ring 1    platform            sys, mem, target  (kohäsiv)
Ring 0    primitive           base, types, intrinsics,
                              collections.{list, map, set}, text.text  (kohäsiv)
```

**Das Gesetz:** Ein Modul in Ring N hängt ausschließlich von Ringen unterhalb von N ab. Ein als
*kohäsiv* markierter Ring ist eine Schicht, deren Mitglieder konstruktionsbedingt wechselseitig
voneinander abhängen — `Maybe.ok_or → Result` und `Result.ok → Maybe` sind gepaarte
Konvertierungen; ein Atomic, das blockiert, IST ein Syscall, und die Syscall-Schicht
kann sich nicht ohne ein Atomic initialisieren. Eine der beiden Kanten zu kappen würde eine
Seite duplizieren, ohne etwas zu verbessern; daher wird Kohäsion deklariert und die
Zyklusprüfung überspringt ausschließlich diese Ringe.

**Die Platzierung folgt der Messung, nicht dem Thema.** Zwei Konsequenzen, die Lesern
auffallen werden:

* `List`, `Map`, `Set` und `Text` liegen in Ring 0, nicht bei `collections`
  und `text`. Sie bilden das Vokabular der SPRACHE — `base` verwendet sie an
  384 Stellen und `collections/list.vr` hängt von `base` ab, eine echte
  wechselseitige Abhängigkeit. Der Rest von `collections` (btree, deque, lru,
  bloom) und von `text` (regex, formatter) liegt in Ring 2.
* Digests, MACs, Entropie, Operationen in konstanter Zeit sowie die Chiffren,
  AEADs, Kurven und KDFs liegen in Ring 1.5, unterhalb von `security`. Es sind
  Berechnungen auf Bytes: Ein Bloom-Filter benötigt einen Hash, keine Abhängigkeit
  vom Krypto-Stack, und TLS kann ohne AEAD kein Paket verschlüsseln.

Untermodule können ihren eigenen Ring tragen, wenn der des übergeordneten Moduls für
sie nicht passt — `runtime.{thread, pool}` liegen in Ring 2, weil async AUF ihnen
aufbaut, während `runtime.{spawn, supervisor}` in Ring 3 liegen, weil sie auf
async aufbauen.

## Module auf oberster Ebene {#top-level-modules}

| Modul | Zweck |
|-------|-------|
| [`base`](/de/docs/stdlib/base) | `Maybe`, `Result`, `Iterator`, Operatorprotokolle, Panic, Umgebung |
| [`collections`](/de/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| [`text`](/de/docs/stdlib/text) | `Text`, `Char`, Formatierung, Regex, getaggte Literale |
| [`mem`](/de/docs/stdlib/mem) | CBGR-Allokator, `Heap`, `Shared`, Referenzprimitive |
| [`intrinsics`](/de/docs/stdlib/intrinsics) | Compiler-Intrinsics (SIMD, Atomic, Speicher, CPU) |
| [`hash`](/de/docs/stdlib/hash) | Digests gruppiert nach GARANTIE: `checksum` / `fast` / `crypto` / `legacy` |
| [`mac`](/de/docs/stdlib/mac) | Schlüsselbasierte Authentifizierung — HMAC, Poly1305 |
| [`random`](/de/docs/stdlib/random) | `secure` (Plattform-CSPRNG) vs. `deterministic` (reproduzierbar) |
| [`subtle`](/de/docs/stdlib/subtle) | Vergleich in konstanter Zeit, Nullung (Zeroization), die Optimierungen übersteht |
| [`id`](/de/docs/stdlib/id) | Eindeutige Bezeichner — UUID, ULID, NanoID, Snowflake |
| [`io`](/de/docs/stdlib/io) | Dateien, Pfade, Stdio, Prozesse, `Read`/`Write`-Protokolle |
| [`time`](/de/docs/stdlib/time) | `Duration`, `Instant`, `SystemTime`, Timer |
| [`sys`](/de/docs/stdlib/sys) | V-LLSI-Kernel-Bootstrap (direkte Syscalls) |
| [`term`](/de/docs/stdlib/term) | 7-Schichten-TUI-Framework |
| [`async`](/de/docs/stdlib/async) | `Future`, `Task`, `Channel`, Executors, Generatoren |
| [`sync`](/de/docs/stdlib/sync) | Atomics, Mutex, RwLock, Condvar, Barrieren |
| [`runtime`](/de/docs/stdlib/runtime) | Laufzeitkonfigurationen, Supervisionsbäume |
| [`net`](/de/docs/stdlib/net) | TCP, UDP, HTTP, TLS, DNS |
| [`math`](/de/docs/stdlib/math) | Reine Verum-Mathematik (`libm`-Ersatz), lineare Algebra, Autodiff, Tensoren, neuronale Netze |
| [`simd`](/de/docs/stdlib/simd) | Portable SIMD-Typen und -Operationen |
| [`meta`](/de/docs/stdlib/meta) | Compile-Time-Programmierung (Tokens, AST, Quote, Reflektion) |
| [`proof`](/de/docs/stdlib/proof) | Proof-Carrying Code, Reflektionsprotokoll |
| [`theory_interop`](/de/docs/stdlib/theory-interop) | Theorieregister, Übersetzung, Kohärenzprüfung, JSON-RPC-Austauschprotokoll |
| [`context`](/de/docs/stdlib/context) | Scope, Provider, Kontextschichten |
| [`security`](/de/docs/stdlib/security) | Sicherheitslabels, Regionen |
| [`database`](/de/docs/stdlib/database) | SQLite („loom“ — reine Verum-Neuimplementierung), Postgres-, MySQL-Adapter; affine `Transaction`, Online-Backup, Hooks, typisierte Pragmas, BLOB-E/A, `LISTEN/NOTIFY`, COPY |
| [`action`](/de/docs/stdlib/action) | AC/OC-Dualität — Artikulationen, Enactments, ε-Primitive, Monaden, Ludik |
| [`architecture`](/de/docs/stdlib/architecture) | ATS-V-Architekturtypsystem — kanonische Typen, Anti-Pattern, MTAC |
| [`archive`](/de/docs/stdlib/archive) | tar / zip / ar / cpio unter einem Verpackungsfunktor; komponierbar mit `compress` |
| [`cache`](/de/docs/stdlib/cache) | `CacheBackend`-Protokoll + Adapter (derzeit Redis) |
| [`cli`](/de/docs/stdlib/cli) | Typisierte Argumentprotokolle, `AppBuilder`, Kombinator-Parser, sysexits-Codes |
| [`cog`](/de/docs/stdlib/cog) | Manifest-Parsing, `.vbca`-Lesen, Ed25519-Signierung, Abhängigkeitsauflösung |
| [`compress`](/de/docs/stdlib/compress) | Ein `Codec` über gzip / deflate / zlib / brotli / zstd / lz4 |
| [`concurrency`](/de/docs/stdlib/concurrency) | π-Kalkül-Prozesse und Session-Typen |
| [`configuration`](/de/docs/stdlib/configuration) | Parsen / Validieren / Konvertieren / Zusammenführen über TOML, YAML, JSON, INI, env |
| [`control`](/de/docs/stdlib/control) | Abgegrenzte Continuations — `shift` / `reset` |
| [`encoding`](/de/docs/stdlib/encoding) | JSON, CBOR, MessagePack, Base64, Hex, PEM, JCS, Varint, DER |
| [`eval`](/de/docs/stdlib/eval) | Call-by-Push-Value-Termalgebra |
| [`logic`](/de/docs/stdlib/logic) | Modale (Kripke) und lineare Logik — die Metatheorie hinter Session-Typen |
| [`mesh`](/de/docs/stdlib/mesh) | Service Mesh — Envoy xDS, Kubernetes Gateway API |
| [`metrics`](/de/docs/stdlib/metrics) | Lock-freie Counter / Gauges / Histogramme, Prometheus-Textformat |
| [`money`](/de/docs/stdlib/money) | ISO-4217-Untereinheiten, währungskorrekte Arithmetik, faire Aufteilung |
| [`protobuf`](/de/docs/stdlib/protobuf) | Das kanonische Wire-Format von Protocol Buffers, Streaming-Reader |
| [`redis`](/de/docs/stdlib/redis) | RESP3-Client, Befehle, Pub/Sub, Streams, Transaktionen, Scripting |
| [`script`](/de/docs/stdlib/script) | Ein Host-Programm kompiliert Verum-Skripte und führt sie in-process aus |
| [`search`](/de/docs/stdlib/search) | `SearchIndex`-Protokoll + Adapter (derzeit MeiliSearch) |
| [`shell`](/de/docs/stdlib/shell) | `sh#"…"`-Literale, typisierte Pipelines, Git-/Docker-Befehls-DSLs |
| [`storage`](/de/docs/stdlib/storage) | `ObjectStore`-Protokoll + Adapter (derzeit S3-kompatibel) |
| [`tracing`](/de/docs/stdlib/tracing) | Spans, Sampler, Prozessoren, Exporter, W3C Trace Context |
| [`types`](/de/docs/stdlib/types) | Polymorphe Kinds, QTT, 2LTT — das Vokabular, auf dem der Verifier aufbaut |
| [`verify`](/de/docs/stdlib/verify) | Verifikation als First-Class-API für Benutzercode |


Die Tabelle verlinkt die Bibliotheksmodule auf ihre API-Referenzen. `core/target`
enthält Build-Artefakte und kein Bibliotheksmodul.

## Semantisch ehrliche Typen — der Spickzettel {#semantic-honest-types-the-cheat-sheet}

| Verwenden Sie dies | Nicht dies (aus anderen Sprachen) |
|--------------------|-----------------------------------|
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K,V>` | `HashMap<K,V>`, `dict`, `std.map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K,V>` | `TreeMap<K,V>`, `std.map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (atomar referenzgezählt; CBGR-verfolgt) |
| `Cow<T>` | `Cow<T>` (Clone-on-Write-Borrow, Owned-on-Mutation) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Namenskonventionen {#naming-conventions}

- Typen: `UpperCamelCase` (`List`, `MutexGuard`).
- Protokolle: `UpperCamelCase`, verbal geprägt (`Clone`, `Display`, `Iterator`).
- Funktionen: `snake_case`.
- Konstanten: `UPPER_SNAKE_CASE`.
- Module: `lower_snake_case`.

## Laufzeit und fremde Abhängigkeiten {#zero-ffi}

Der Quellcode der Standardbibliothek ist in Verum geschrieben, aber ihre Intrinsics
benötigen dennoch Interpreter- oder native Implementierungen. Generierte AOT-Programme
müssen unter Linux/FreeBSD direkte Syscalls, unter macOS libSystem und unter Windows
kernel32/ntdll verwenden. Einige emittierte Laufzeitpfade verletzen diese Grenze ohne
libc derzeit noch. Die Host-CLI und der Interpreter dürfen libc sowie andere
System-Basisbibliotheken nutzen, müssen jedoch auf einem sauberen unterstützten
Betriebssystem ohne separat installierte Drittanbieter-Abhängigkeiten laufen. Eine
API in Verum zu schreiben begründet für sich allein noch nicht die Abhängigkeiten
eines der beiden Artefakte.

Siehe [AOT-Status ohne libc und Host-Kompatibilitätsanforderung](/de/docs/architecture/no-libc-architecture)
sowie [Anforderungen an Cross-Kompilierung](/de/docs/tooling/build-system#cross-compilation).
Compiler-Build-Tools, Host-Deployment-Abhängigkeiten, AOT-Link-Eingaben und explizit
angeforderte Fremdbibliotheken müssen getrennt betrachtet werden.

## `core` vs. `std` — die Allokatorgrenze {#core-vs-std-the-allocator-boundary}

Die Standardbibliothek teilt sich an der **Allokatorlinie** in zwei Teile:

- **`core`** (dies ist das *Root*-Cog) ist **allokatorfrei**. Es enthält kein
  `Heap<T>`, kein `Shared<T>`, keine dynamische `List<T>` und keinen heap-gestützten
  `Text`. Alles lebt auf dem Stack oder im statischen Speicher. `core` ist die
  Bibliothek, die Sie in ein Bare-Metal-Ziel mit einem 16-KiB-Image-Budget linken
  können.
- **`std`** (in Importen auch `core.*` geschrieben) ist alles Übrige —
  der CBGR-Allokator, `List`, `Map`, `Set`, `Text`, Async-Laufzeit, E/A,
  Netzwerk, TUI, Tensoren. `std` hängt von `core` ab; `core` hängt von
  nichts außer Compiler-Intrinsics ab.

| Funktion | In `core` | In `std` |
|----------|-----------|----------|
| Primitive (`Int`, `Float`, …) | ✓ | — |
| `Maybe<T>`, `Result<T, E>`, `Ordering` | ✓ | — |
| `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Drop`, `Send`, `Sync`, `Sized` | ✓ | — |
| Operatorprotokolle (`Add`, `Sub`, …, `Try`) | ✓ | — |
| `MaybeUninit<T>`, `@intrinsic("...")` | ✓ | — |
| Panic-Behandlung (Abort-basiert) | ✓ | — |
| `Heap<T>`, `Shared<T>`, `Weak<T>` | — | ✓ |
| `List<T>`, `Text`, `Map<K,V>`, `Set<T>` | — | ✓ |
| Async-Laufzeit, Channels, Timer | — | ✓ |
| E/A, Netzwerk, TLS, DNS | — | ✓ |
| `math`, `simd`, `tensor`, `gpu` | — | ✓ |

Embedded- und `no_heap`-Ziele kompilieren automatisch nur mit `core`;
der Versuch, ein reines `std`-Modul per `mount` einzubinden, löst einen
Compile-Time-Fehler aus, der die Profilabweichung benennt, statt einen
kryptischen Link-Fehler zu erzeugen.

## Stufenspezifische Verfügbarkeit {#tier-specific-availability}

Einige Standardbibliotheksfunktionen erfordern eine Laufzeit, die sie unterstützt:

| Laufzeitart | Async | Heap | Threads |
|-------------|-------|------|---------|
| `full` | ✓ | ✓ | ✓ |
| `single_thread` | ✓ | ✓ | 1 |
| `no_async` | zu sync kompiliert | ✓ | optional |
| `embedded` | nein | nur Stack | 1 |
| `no_runtime` | Stubs | nein | 1 |

Konfiguration über `verum.toml`:

```toml
[runtime]
kind = "full"
```

## Durchsuchen der Standardbibliothek {#browsing-the-stdlib}

```bash
$ verum doc --open core                # Dokumentation erzeugen + öffnen
$ verum doc --format json              # maschinenlesbare Ausgabe
$ verum doc --search "Iterator"        # NICHT IMPLEMENTIERT — siehe Hinweis unten
$ verum api --signature "fn map"       # NICHT IMPLEMENTIERT — siehe Hinweis unten
```

:::warning{title="`verum api` existiert nicht"}
Geprüft: `verum api --help` antwortet `error: unrecognized
subcommand`, und `verum doc --search` antwortet `error: unexpected
argument '--search' found`. Es gibt keinerlei Suchfunktion.
`verum doc` erzeugt Dokumentation — `--open`,
`--format`, `--no-deps`, `--document-private-items` — und ist das
Nächstliegende, das ausgeliefert wird.
:::

Der Quellcode liegt unter `core/`.

## Status-Badge-System der Standardbibliothek {#stdlib-status-badge-system}

Das Status-Panel eines Moduls fasst dessen Konformitätsabdeckung zusammen. Lesen Sie
den Status gemeinsam mit den API- und Backend-Details sowie den bekannten Einschränkungen.
Ein Interpreter-Ergebnis begründet keine native Parität, und ein erfolgreicher
Konstruktor begründet keine Bereinigungs- oder Lebenszyklus-Korrektheit.

### Status-Schlüsselwörter {#status-keywords}

Die [Statuskonvention](/de/docs/stdlib/status-convention#status-keywords)
definiert jedes Label. `unaudited` bedeutet, dass für die Oberfläche keine
Konformitätsbewertung veröffentlicht ist; das Konformitätsinventar nennt dies `undocumented`.
`unverified` bedeutet, dass weder ein bestandenes noch ein fehlgeschlagenes Ergebnis behauptet wird.

### Details zur Abdeckung {#coverage-details}

Ein Panel kann die abgedeckten APIs beschreiben und spezifische Einschränkungen nach
Bereichen auflisten. Der Modulhaupttext und das verlinkte Konformitätsaudit liefern den
Reproduktions- und Ausführungsumfang. Modultabellen unterscheiden Lebenszyklus-Deklarationen,
Backend-Abdeckung und das Vorhandensein einer Testsuite; dies sind getrennte Sachverhalte.

### Status aktualisieren {#updating-status}

Eine Änderung der Abdeckung erfordert Nachweise im Konformitätsaudit des Moduls, gefolgt
vom Inventar und dieser Referenz. Ein Label allein begründet kein neues Verhalten.
Siehe die [Aktualisierungsprozedur](/de/docs/stdlib/status-convention#update-procedure).
