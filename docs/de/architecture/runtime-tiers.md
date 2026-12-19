---
sidebar_position: 4
title: Laufzeitstufen und Profile
description: "Ausführungsmodi (Interpreter vs. AOT), CBGR-Sicherheitsstufen und die sechs Laufzeitprofile, nach denen die Standardbibliothek organisiert ist — mit Kennzeichnung dessen, was auf jeder Achse implementiert ist."
locale: "de"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "a8a95e4598996882"
slug: "/de/docs/architecture/runtime-tiers"
---

# Laufzeitstufen und Profile {#runtime-tiers-and-profiles}

Drei unabhängige Achsen bestimmen, wie ein Verum-Programm ausgeführt wird. Sie
werden häufig vermischt; diese Seite hält sie getrennt.

| Achse                   | Was sie auswählt                                          | Wo sie verankert ist                     |
|-------------------------|-----------------------------------------------------------|------------------------------------------|
| **Ausführungsmodus**    | interpretierter VBC vs. ahead-of-time-kompiliert nativ    | `--interp` / `--aot`, `[codegen].tier`   |
| **CBGR-Sicherheitsstufe** | wie viel Speicher-Sicherheitsprüfung zur Laufzeit erzeugt wird | Referenzsyntax und Compileranalyse |
| **Laufzeitprofil**      | welche Teilmenge der Laufzeitumgebung Ihr Ziel unterstützt | `@cfg(runtime = "...")` zur Build-Zeit   |

Der Rest dieser Seite behandelt jede Achse der Reihe nach und beschreibt
anschließend, wie sie zusammenwirken.

## Achse 1 — Ausführungsmodus {#axis-1-execution-mode}

Verum bietet VBC-Interpretation und native Ahead-of-Time-Kompilierung.
`verum check` prüft den Quellcode, ohne ihn auszuführen; das ist keine dritte
Ausführungsstufe.

| Modus | Befehl | Ergebnis |
|---|---|---|
| Interpreter | `verum run --interp app.vr` | Nach VBC kompilieren und im Interpreter ausführen. |
| AOT | `verum run --aot app.vr` | Über LLVM ein natives Executable kompilieren und ausführen. |
| Nur prüfen | `verum check app.vr` | Quelldiagnosen melden, ohne das Programm auszuführen. |

Bei der Projektausführung hat ein expliziter CLI-Modus Vorrang vor
`[codegen].tier`. Der Standardwert für Projekte ist `"aot"`, auch wenn der
Abschnitt oder sein Schlüssel `tier` weggelassen wird. Setzen Sie
`tier = "interpret"` oder übergeben Sie `--interp`, um ein Projekt über den
Interpreter auszuführen. `--release` wählt Build-Einstellungen; es überschreibt
nicht den konfigurierten Ausführungsmodus.

Ein expliziter Dateiaufruf wie `verum run app.vr` verwendet standardmäßig den
Interpreter. Nutzen Sie explizite Flags, wenn Sie Backends vergleichen.

**Bekannte Einschränkung:** Das Verhalten von Interpreter und nativem Code ist
nicht vollständig austauschbar. Generische aufrufbare Ketten, importierte
Typinformationen, Panic-Behandlung und die Bereinigung besessener Ressourcen
weisen noch fehlerhafte Fälle auf. Ein erfolgreicher Interpreter-Lauf validiert
nicht das native Programm. Ausstehende Compileränderungen stellen keine
freigegebene Paritätsgarantie dar.

### Interpreter — VBC {#interpreter-vbc}

Der VBC-Interpreter führt Bytecode ohne einen LLVM-Kompilierungsschritt aus.
Er eignet sich für interaktive Entwicklung, die REPL und Prüfungen auf
Quellcodeebene. Start- und Ausführungskosten hängen vom Programm und dem Umfang
des geladenen Standardbibliotheks-Codes ab.

Der Interpreter deklariert seine Vertrauensannahme bei der Konstruktion. Ein
**nachsichtiges (lenient)** Laden ist für Bytecode gedacht, der gerade erst in
diesem Prozess aus dem Compiler kam; ein **validiertes (validated)** Laden
führt den Bytecode-Validator pro Instruktion plus Inhalts- und
Abhängigkeits-Hash-Verifikation für Bytecode aus, der von der Platte, aus dem
Netzwerk oder aus einem geteilten Cog-Archiv stammt.
Siehe **[VBC-Bytecode → Vertrauensgrenze beim Laden von Modulen](/de/docs/architecture/vbc-bytecode#module-load-trust-boundary)**.

#### Native Intercept-Schicht {#native-intercept-layer}

Der Interpreter löst bestimmte Stdlib-Aufrufe nativ auf, bevor er ihre
Bytecode-Rümpfe ausführt. Zwei Oberflächenklassen laufen über diese Schicht:

  - *Syscall-förmige Oberflächen* — Datei-I/O, Umgebungsvariablen-Operationen,
    stdin / stdout, Starten von Shell-Prozessen, Netzwerk. Der Interpreter
    bedient diese Aufrufe über hostseitige Laufzeit-Handler. Einige nutzen
    Rust `std` und libc, einschließlich Netzwerkfunktionen. Dies ist für den
    Host-Interpreter zulässig, vorbehaltlich sauberer Ziel-CLI-Kompatibilität
    und derselben API-Semantik wie bei AOT. Native Interception bedeutet keinen
    direkten Syscall; siehe die [getrennten Host- und AOT-Verträge](/de/docs/architecture/no-libc-architecture).
  - *Kanonische Stdlib-Factories* — bekannte Konstruktoren mit festem Vertrag
    (`Path.new`, `Text.new`, `Text.with_capacity`, `Text.from_str`,
    `Text.from_char`, …). Der Interpreter gibt den kanonischen Wert direkt
    zurück, ohne den Stdlib-Rumpf erneut zu durchlaufen.

Oberflächen, die derzeit von der nativen Schicht abgedeckt werden:

| Oberfläche        | Beispiele                                              |
|-------------------|--------------------------------------------------------|
| Shell             | `sh#"..."`, `sh_check`, `sh`                           |
| Dateisystem       | Freie Funktionen in `core.io.fs.*`                     |
| Umgebung          | `core.env.var`, `set_var`, `remove_var`                |
| Stdin             | `read_line`, `read_int`, `read_to_end`                 |
| Path / PathBuf    | `Path.new`, `PathBuf.from`, inhärente Path-Methoden    |
| Text-Factories    | `Text.new`, `Text.with_capacity`, `Text.from_str`, …   |
| Prozess           | `Process.spawn`, `Command.*`                           |

Diese Intercepts sollen dieselben API-Verträge erfüllen wie die Bytecode-Rümpfe.
Ein Interpreter-Ergebnis kann dennoch eine andere Implementierung durchlaufen
als nativer Code; validieren Sie beide, wenn die Unterscheidung relevant ist.

:::note{title="Fallback-Menge des Interpreters"}

Entwurfsbedingt gibt der Interpreter `NotImplemented` für drei Feature-Familien
zurück, die native Toolchains erfordern:

- **GPU-Dispatch** — tatsächlicher Start von `@device(GPU)`-Kerneln. Nutzen Sie
  `verum run --aot --gpu` oder `verum build` mit dem passenden GPU-Backend
  (`metal`, `cuda`, `rocm`, `vulkan`).
- **Dynamische FFI-Auflösung** — Symbolsuche im Stil von `dlopen`/`LoadLibrary`.
  Statische `extern "C"`-Deklarationen, die zur Link-Zeit aufgelöst werden,
  funktionieren in AOT.
- **ML `vmap` / `pmap`** — vektorisierte/parallel-abgebildete Kernel-JITs.
  Nutzen Sie AOT mit dem Pfad zur Tensor-Op-Kompilierung.

Auch andere Features erfordern eine Backend-spezifische Validierung. Siehe
insbesondere den aktuellen [Vertrag für die Async-Auswertung](/de/docs/language/async-concurrency#async-functions).

:::

### AOT — LLVM {#aot-llvm}

Der native Pfad senkt VBC über LLVM ab und linkt ein Executable. Nutzen Sie ihn,
um natives Deployment, Codegenerierung und Ressourcenverhalten zu bewerten.
LLVM-Optimierung, Zielunterstützung und Link-Konfiguration sind unter
[Codegen](/de/docs/architecture/codegen) beschrieben.

**Verifiziertes Verhalten:** Wenn AOT-Ausführung explizit angefordert wird, gibt
ein Kompilierungsfehler einen Fehler zurück, statt den Quellcode über den
Interpreter auszuführen. Prüfen Sie für die native Abnahme Exit-Status und
Diagnosen und bestätigen Sie, dass ein frisch kompiliertes Executable lief.
Die Ausgabe eines Interpreter-Fallbacks in einem älteren Build validiert den
nativen Pfad nicht.

## Dualpfad-Kompilierung (CPU vs. GPU) {#dual-path-compilation-cpu-vs-gpu}

MLIR ist keine Stufe. Es wird **ausschließlich für den GPU-Pfad** verwendet.
CPU-Code wird direkt über LLVM abgesenkt:

```mermaid
flowchart TD
    VBC[["VBC-Bytecode"]]
    CPU["CPU-Pfad<br/>VBC → LLVM IR → nativ x86_64 / aarch64"]
    GPU["GPU-Pfad<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"pipeline.rs::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"pipeline.rs::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>Auslöser:</b> @device(GPU) oder Tensor-Op-Schwelle"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

Siehe **[Codegen](/de/docs/architecture/codegen)** für den MLIR-Dialekt-Stack
und Kachelgrößen pro Ziel.

## Warum zwei Ausführungsmodi {#why-two-execution-modes}

Interpretation bietet einen Entwicklungspfad ohne native Kompilierung; AOT
erzeugt ein Executable für die Zielplattform. Dies sind die unterstützten
CLI-Ausführungswahlen. Ihre Verfügbarkeit bedeutet nicht, dass jedes
Sprachfeature eine identische Backend-Abdeckung hat.

Ein experimenteller MLIR-JIT wird für die interne Entwicklung vorgehalten. Er
ist keine dritte `--tier`-Wahl. Siehe [Codegen](/de/docs/architecture/codegen)
für die Compilerpfade und Ziel-Backends.

## Achse 2 — CBGR-Sicherheitsstufen {#axis-2-cbgr-safety-tiers}

Referenzsicherheit ist unabhängig von der Frage Interpreter versus native
Ausführung. `ReferenceTier` und `CbgrTier` im Compiler verwenden drei Varianten:

| Referenz | Compiler-Stufe | Sicherheitsverpflichtung |
|---|---|---|
| `&T`, `&mut T` | Stufe 0 | Laufzeit-CBGR-Validierung, wo statische Analyse sie nicht eliminieren kann. |
| `&checked T`, `&checked mut T` | Stufe 1 | Vom Compiler bewiesene Lebensdauer- und Zugriffs-Gültigkeit. |
| `&unsafe T`, `&unsafe mut T` | Stufe 2 | Der Programmierer liefert das Sicherheitsargument. |

Eine Ausführungsstufe namens „Stufe 1“ bedeutet daher native Kompilierung,
während eine Referenzstufe namens „Stufe 1“ eine vom Compiler bewiesene Referenz
bedeutet. Die Wahl von AOT macht nicht alle Referenzen zu geprüften Referenzen.

Die Standardbibliothek besitzt außerdem ein build-weites Policy-Enum in
`core/runtime/env.vr`, das über `MemoryContext.cbgr_tier` bereitgestellt wird.
Seine vier Namen (`Tier0_Full`, `Tier1_Epoch`, `Tier2_Gen` und
`Tier3_Unchecked`) gehören zu dieser Laufzeitstruktur. Sie sind nicht die
Referenzentscheidungen des Compilers pro Referenz und sollten nicht zur
Interpretation von `&checked T` oder `&unsafe T` herangezogen werden.

### Stufenwahl im Compiler {#tier-selection-in-the-compiler}

Die CBGR-Analyse berücksichtigt Escape-, Lebensdauer-, Aliasing- und
Kontrollflussfakten. Eine verwaltete Referenz kann hochgestuft werden, wenn
diese Fakten ihre Verwendungen als sicher beweisen. Eine nicht schlüssige
Analyse behält die Laufzeitprüfung bei.

`&checked T` drückt eine Beweisanforderung aus; `&unsafe T` überträgt die
Verpflichtung auf den Programmierer. Keine der beiden Annotationen ist eine
Eigentümerschafts- oder Ressourcenbereinigungsgarantie. Siehe
[Referenzen](/de/docs/language/references) für die Syntax und die aktuellen
Lebensdauereinschränkungen.

## Achse 3 — Laufzeitprofile {#axis-3-runtime-profiles}

Die dritte Achse benennt, **welche Teilmenge der Laufzeitumgebung** ein
Codestück nutzen soll. Die Standardbibliothek kennzeichnet diese Gruppen mit
`@cfg(runtime = "…")`-Attributen.

:::caution{title="Auswahl des Laufzeitprofils"}

**Bekannte Einschränkung:** Die Attribute sind geschrieben und die Stdlib ist
danach organisiert. **Es gibt noch keine Möglichkeit, ein Profil auszuwählen.**
Verifiziert: `@cfg(runtime = "X")` ist kein bekannter cfg-Schlüssel —
`TargetConfig::matches` behandelt `target_os`, `target_arch`, `target_family`,
`target_pointer_width`, `target_endian`, `target_env`, `target_vendor` und
`feature` und fällt für alles andere auf eine `custom`-Map zurück. Diese Map
wird nur über `CompilerOptions::with_cfg_custom` befüllt, was nichts in
`verum_cli` aufruft; es gibt kein `--cfg`-Flag, und `BuildConfig` — der
Manifestabschnitt `[build]` — hat kein Feld `runtime` (seine Felder sind
`target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`, `subsystem`).

Die einzige Stelle, an der der Wert heute Wirkung hat, ist das Bauen der Stdlib:
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` in
`verum_compiler::module_utils` verwirft die Dateien, die diese beiden tragen,
indem das Attribut nach dem NAMEN abgeglichen wird statt ausgewertet zu werden —
weshalb die anderen vier enthalten bleiben.

Lesen Sie die folgende Tabelle daher als beabsichtigte Taxonomie und den
nachfolgenden Absatz über Build-Zeit-Ablehnung als Absicht und nicht als
aktuelles Verhalten.
:::

| Profil           | Executor                | Heap              | Threads       | I/O-Treiber             | Anwendungsfall                       |
|------------------|-------------------------|-------------------|---------------|-------------------------|--------------------------------------|
| `full`           | Work-Stealing           | System-Allokator  | OS-Threads    | `io_uring` / `kqueue` / IOCP | Server, CLIs, Desktop-Anwendungen    |
| `single_thread`  | Kooperativ              | System-Allokator  | Nur aktueller | Einthread-Reaktor       | WASM, Browser, Embedded-Single-Core  |
| `no_async`       | —                       | System-Allokator  | OS-Threads    | Blockierendes POSIX / Windows | Batch-Tools, CLIs ohne Futures       |
| `no_heap`        | Kooperativ              | Nur Stack         | Nur aktueller | Nur Polling             | Echtzeit, sicherheitskritisch        |
| `embedded`       | —                       | Nur Stack         | Nur aktueller | Nur MMIO / Register     | Mikrocontroller, Freestanding        |
| `none`           | —                       | Nur Stack         | Nur aktueller | Keiner                  | Gar keine Laufzeit — `core/sys/no_runtime.vr` |

BEABSICHTIGT, noch nicht gebaut: Ein Programm, das ein Feature nutzt, welches sein
Profil nicht unterstützt, soll einen **Build-Zeit-Fehler** statt eines
Laufzeitfehlers ergeben — `verum build` lehnt es ab, `runtime = "no_heap"` gegen
eine transitive Abhängigkeit zu linken, die auf `Heap<T>` allokiert. Nichts
implementiert diese Prüfung heute.

Der Schlüssel `[build] runtime = "…"`, den frühere Versionen dieser Seite
zeigten, existiert nicht; ihn in `verum.toml` einzutragen wählt nichts aus.
Ebenso wenig gibt es ein Modul `core/stack`, auf das `no_heap` zurückfallen
könnte — `core/collections` wird von keinem Profil ausgeschlossen.

## Async-Scheduler {#async-scheduler}

Die Laufzeitumgebung nutzt einen Work-Stealing-Executor:

- **Worker-Threads pro Kern**: Anzahl = standardmäßig `num_cpus()`
  (`async_worker_threads = 0` in `[runtime]`).
- Jeder Worker entnimmt seinen neuesten Task. Ein Dieb nimmt den ältesten Task.
  Eine erfolgreiche Entnahme überträgt die Eigentümerschaft des Tasks an den
  Aufrufer, der ihn behalten kann, nachdem der Worker-Slot zerstört wurde.
  Wenn die lokale Warteschlange voll ist, gibt ein Push den eingereichten Task an
  den Aufrufer zurück.
- **Globale Warteschlange**: für Tasks, die von außerhalb des Executors gespawnt
  wurden.
- **IO-Reaktor**: ein Thread, der `io_uring` (Linux) / `kqueue` (macOS/BSD) /
  `IOCP` (Windows) antreibt.

Die Task-Laufzeitumgebung transportiert den Ausführungskontext über
Task-Grenzen hinweg. Halten Sie dies getrennt von der direkten Auswertung von
`async fn`: Ein Eager-Aufruf wird nicht allein dadurch zu einem unterbrechbaren
Task, dass er neben `.await` erscheint. Siehe
[Async und Nebenläufigkeit](/de/docs/language/async-concurrency).

## Speicher: einheitliche CBGR-Arena {#memory-unified-cbgr-arena}

Das Speicherverwaltungsmodell verwendet CBGR-Metadaten, um Allokationen und die
Gültigkeit von Referenzen zu verfolgen. Dasselbe Modell zu teilen macht
beliebige Interpreter- und native Werte nicht ABI-kompatibel. Nutzen Sie beim
Übergang zwischen Laufzeiten die deklarierte Einbettungs- oder FFI-Grenze.
Siehe [Allokationsinterna](/de/docs/language/memory-model#allocation-internals).

## Auswahl des Ausführungsmodus {#selecting-the-execution-mode}

### Pro Aufruf {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # das aktuelle Projekt bauen
```

`--interp`, `--aot` und `--tier` sind alternative Selektoren. Akzeptierte
`--tier`-Namen sind `interpret` (auch `interpreter`) und `aot`. `--tier check`
wird abgelehnt: Verwenden Sie den Befehl `check`.

### Pro Projekt (`verum.toml`) {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # interpret | aot für verum run
```

Ein expliziter CLI-Selektor überschreibt diesen Wert. Das Weglassen des
Abschnitts oder des Schlüssels `tier` wählt weiterhin seinen Standardwert `"aot"`.
Die älteren Einstellungen `[profile.dev].tier` und `[profile.release].tier`
werden nur herangezogen, wenn der effektive Codegen-Wert nicht erkannt wird;
das Weglassen des Schlüssels aktiviert diesen Fallback nicht. `[build].tier`
ist nicht die Einstellung für den Ausführungsmodus.

Obwohl das Konfigurationsmodell auch `"check"` erkennt, lehnt `verum run`
`[codegen].tier = "check"` ab, weil es keinen reinen Prüf-Build ausführen kann.

## Kosten einer CBGR-Prüfung nach Ausführungsmodus {#cost-of-a-cbgr-check-by-execution-mode}

Eine Referenzprüfung, Bytecode-Dispatch und die vom Programm geleistete Arbeit
sind unterschiedliche Kostenfaktoren. Messen Sie die gesamte Arbeitslast im
gewählten Backend, bevor Sie entscheiden, ob die Eliminierung von
Referenzprüfungen ins Gewicht fällt.

### Interpreter {#interpreter}

Der Interpreter führt Instruktions-Dispatch und Laufzeitbuchführung aus. Ein
nativer Mikrobenchmark des CBGR-Fast-Paths sagt die Kosten eines interpretierten
Feldzugriffs oder Methodenaufrufs nicht vorher.

### AOT {#aot}

Stufenbewusstes Lowering kann die Laufzeitvalidierung für bewiesene Referenzen
auslassen. Verbleibende Prüfungen verwalteter Referenzen führen weiterhin eine
Validierung aus. Der Anteil eliminierter Arbeit hängt davon ab, was die Analyse
für das jeweilige Programm beweist; er ist kein fester Prozentsatz, der vom
Debug- oder Release-Profil gewählt würde.

### Stufenübergreifende Übergänge {#cross-tier-transitions}

Einbettungs-APIs können eine Grenze zwischen Interpreter und nativem Code
überschreiten. Ihre Aufrufkonventionen, Wertelayouts und Lebensdauerregeln für
Referenzen müssen übereinstimmen; schließen Sie nicht aus der Tatsache, dass
beide Backends VBC konsumieren, auf einen kostenfreien Übergang.

## Speicherkosten über Stufen hinweg {#memory-costs-across-tiers}

Beide Backends nutzen Verums Speicherverwaltungsmodell, doch beeinflussen
Lowering und Laufzeitrepräsentation die Allokations- und Zugriffskosten.
Messen Sie auf der Zielplattform und für die jeweilige Arbeitslast, statt ein
einzelnes Allokations- oder Dereferenzierungs-Timing als Sprachgarantie zu
behandeln.

### Gemeinsamer vs. stufenspezifischer Zustand {#shared-vs-per-tier-state}

Code-Caches und Spezialisierungszustand hängen vom Ausführungs-Backend ab. Die
gewählte API bestimmt, welche Laufzeitressourcen geteilt werden. Siehe
[Ausführungsumgebung](/de/docs/architecture/execution-environment) für die
Laufzeitstrukturen und [Speichermodell](/de/docs/language/memory-model) für
Eigentümerschaft und Allokation.

## Siehe auch {#see-also}

- **[VBC-Bytecode](/de/docs/architecture/vbc-bytecode)** — die IR, die beide
  Stufen teilen.
- **[Codegen](/de/docs/architecture/codegen)** — AOT-LLVM-Pipeline plus
  MLIR-Dualpfad-GPU.
- **[CBGR-Interna](/de/docs/architecture/cbgr-internals)** — Referenzen
  über Stufen hinweg, die Opcode-Zeile 0x70–0x77.
- **[Stdlib → Laufzeit](/de/docs/stdlib/runtime)** — Laufzeitkonfiguration.
- **[Referenz → verum.toml](/de/docs/reference/verum-toml)** —
  `[codegen] tier`, `[profile.*] tier`, `[runtime]`.
