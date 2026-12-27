---
sidebar_position: 7
title: "Ohne libc — tragende Architekturinvariante"
description: "Regel auf Quellebene gegen C/C++-Zwischenschichten über alle Stufen hinweg, strikter Verzicht auf libc für erzeugte AOT-Programme, Anforderungen an eine portable Host-CLI, verbleibende Prüfungen und Artefaktverifikation."
locale: "de"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/de/docs/architecture/no-libc-architecture"
---

# Architektur ohne libc {#no-libc-architecture}

**Status: Es gelten zwei getrennte Architekturgrenzen — eine Regel auf Quellebene
gegen C/C++-Zwischenschichten über alle Stufen hinweg und ein strikter
Verzicht auf libc-Abhängigkeiten für erzeugte AOT-Programme. Für die Host-CLI
gelten eigene Anforderungen an Betriebssystemkompatibilität und Paketierung.**

## Schnellstart {#quick-start}

Führen Sie eine reine Verum-Byteverarbeitung aus, die direkt über VBC-Intrinsics abgesenkt wird — ganz ohne selbst verfasste C/C++-Shims oder libc-Aufrufe:

```verum
/// Pure Verum standard-library operations lowered through VBC intrinsics without C runtime shims.
fn sum_bytes(data: &List<Byte>) -> Int {
    let mut acc = 0;
    for b in data {
        acc = acc + (*b as Int);
    }
    acc
}

fn main() {
    let payload: List<Byte> = [72_u8, 105_u8, 33_u8];
    let checksum = sum_bytes(&payload);
    assert_eq(checksum, 210);
    print(f"no-libc byte checksum = {checksum}");
}
```

## Grenze auf Quellebene (alle Stufen) {#source-level-boundary-all-tiers}

Sprach- und Standardbibliotheksprimitive sind als **VBC-Intrinsics** implementiert.
Die Intrinsic-Registry besitzt ihre Identität; der Interpreter (Stufe 0) führt
ihre VBC-Operation direkt aus, und das native Backend (Stufe 1) senkt diese VBC-Operation
direkt auf Zielmaschineninstruktionen oder LLVM-IR ab.

**Projektverfasste C/C++-Zwischenschichten sind in keiner Stufe zur Implementierung von
Verum-Operationen zulässig.** Das Kompilieren eines C/C++-Shims in eine Objektdatei oder LLVM-Bitcode,
das Einbetten in Rust oder das statische Linken ist gleichermaßen untersagt.
Eine statische ausführbare Datei ohne dynamische libc-Importe ist kein Beleg dafür, dass diese
Quellgrenze eingehalten wurde. Compiler-Host-Bindungen an LLVM, LLD und
TableGen sowie unabhängige Benchmark-Referenzen sind Host-Toolchain- und
Messinfrastruktur — keine Implementierungen von Verum-Operationen. Siehe
**[Intrinsic-, Value-Copy- & ABI-Verträge](/de/docs/architecture/intrinsic-and-abi-contracts)**
für die Verträge zu VBC-Intrinsic-Dispatch, zurückgegebenen Referenzen und FFI-Byte-Puffern.

## Binär- und Laufzeitgrenzen {#binary-and-runtime-boundaries}

Von Verum erzeugte **AOT-Programme** (Stufe 1), einschließlich ihrer ausgegebenen Laufzeit,
Bibliotheken und Objektdateien, müssen die nachstehende Grenze ohne libc einhalten. Unter macOS
ist Apples unterstütztes `libSystem.B.dylib`-ABI die dokumentierte Plattformausnahme.

Die **`verum`-CLI und der VBC-Interpreter** (Stufe 0) dürfen libc und andere
Basis-Systembibliotheken verwenden. Sie müssen auf einer sauberen Installation jedes
dokumentierten unterstützten Zielbetriebssystems laufen, ohne dass separat installierte
Drittanbieter-Bibliotheken erforderlich sind. Das bedeutet, eine OS-Basislinie zu definieren und zu testen,
statt anzunehmen, dass jede Bibliothek auf der Build-Maschine auch auf Benutzersystemen existiert.
Homebrew-OpenSSL-Pfade sind ein Paketierungsdefekt; die Nutzung von libc durch das
Host-Tool ist kein Verstoß gegen die AOT-Regel ohne libc.

Das Bauen des Compilers erfordert zusätzlich die dokumentierte Rust-/C++/LLVM-Host-Toolchain.
Build-Voraussetzungen, Abhängigkeiten für die CLI-Auslieferung und
Abhängigkeiten erzeugter Programme sind drei getrennte Prüfungen. Ein Einzeldatei-Download
oder ein erfolgreiches `--version` auf dem Build-Host beweist keine davon
für ein sauberes Zielsystem.

Interpreter-Handler und AOT-Lowerings müssen dieselben Verträge für Sprache
und Plattformoperationen implementieren. Die Erlaubnis, Basis-OS-Bibliotheken
in Stufe 0 zu nutzen, erlaubt es nicht, dass Host-libc-Aufrufe in erzeugten AOT-Code durchsickern.

## 1. Ersetzungsstrategie pro Plattform {#1-per-platform-replacement-strategy}

| AOT-Ziel | Erforderliche Grenze der erzeugten Laufzeit |
|--------|----------------------------------------------|
| Linux | Direkte Kernel-Syscalls: `syscall` auf x86_64, `svc #0` auf aarch64; kein glibc oder musl. |
| macOS | Apples unterstütztes `libSystem.B.dylib`-ABI, einschließlich seiner OS- und Threading-Einstiegspunkte. |
| Windows | `kernel32.dll` + `ntdll.dll`; kein MSVC-CRT oder UCRT. |
| FreeBSD | Direkte Kernel-Syscalls. |
| Embedded | Bare-Metal-Einrichtungen; keine OS-Laufzeit. |

macOS nutzt das unterstützte Systembibliotheks-ABI, statt sich auf eine
instabile Schnittstelle direkter Syscalls zu stützen. Windows nutzt die deklarierte DLL-Grenze.
GPU-Frameworks und von der Anwendung angeforderte Fremdbibliotheken führen
zusätzliche Abhängigkeiten ein, die gesondert offengelegt und geprüft werden müssen.
WASM-WASI-Programme verwenden die WASI-Importe ihres Hosts; das ist eine eigene Laufzeitgrenze,
nicht der Anspruch einer eigenständigen nativen ausführbaren Datei.

## 2. Warum das wichtig ist {#2-why-this-matters}

Der AOT-Vertrag macht OS-Zugriffe und Laufzeitabhängigkeiten explizit. Unter Linux
beseitigt seine Erfüllung eine Abhängigkeit von der libc-Version der Distribution; Kernel-Features
und Zielarchitektur schränken die Kompatibilität weiterhin ein. Zudem macht er
die Laufzeitimplementierung zur Inspektion zugänglich. Weder dieses
Design noch das Fehlen einer gelinkten Bibliothek beweist Sicherheit oder Performance
für ein bestimmtes Programm.

## 3. Was dadurch ausgeschlossen wird {#3-what-this-rules-out}

Dies sind Anforderungen an eine konforme erzeugte AOT-Laufzeit, keine
Beschreibung jedes aktuellen Implementierungspfads und kein Verbot von libc in der Host-CLI:

- Datei-, Netzwerk-, Zeit- und Prozessoperationen müssen die oben genannte Grenze
  des Ziels verwenden. Linux-libc-Wrapper wie `open`, `socket`, `clock_gettime` und
  `__errno_location` dürfen direkte Syscalls nicht ersetzen.
- Speicherallokation muss Verums Allokator und OS-Mapping-Primitive nutzen, statt
  `malloc`, `calloc`, `realloc` oder `free` aus einer C-Laufzeit.
- Byte- und Zeichenkettenoperationen müssen interne Implementierungen oder geeignete
  LLVM-Intrinsics verwenden. LLVM kann ein Intrinsic auf einen Bibliotheksaufruf absenken, daher müssen das
  endgültige Objekt und der Link weiterhin inspiziert werden.
- Zahlenformatierung und -Parsing müssen interne Implementierungen verwenden, statt
  `printf`, `snprintf`, `strtol` oder `strtod` aus libc.
- Threading muss der Plattformgrenze folgen. Linux darf nicht von
  `pthread` abhängen; macOS-pthread-Einstiegspunkte sind Teil der erlaubten libSystem-Grenze.
  Windows nutzt seine OS-APIs.
- Fehlerbehandlung muss dem Ziel-ABI folgen: So tragen Linux-Syscall-Ergebnisse
  beispielsweise negative errno-Werte; macOS darf `__error` von libSystem nutzen.

## 4. Die Target-Triple-Disziplin {#4-the-target-triple-discipline}

Plattformspezifische Entscheidungen im erzeugten Code — Syscall-Nummern, Strukturlayouts,
errno-Einstiegspunkte und Aufrufkonventionen — müssen das
**Target**-Triple auslesen. Host-seitige `#[cfg(target_os = "...")]`-Entscheidungen können nicht für
das angeforderte Ziel einspringen.

`crates/verum_codegen/src/llvm/target_triple.rs` stellt die kanonischen
Prädikate für Linux / Darwin / Windows und Architekturen bereit. Link-Konfiguration,
Einstiegspunkte und Zielbibliotheken müssen mit genau demselben Ziel übereinstimmen.

## 5. Verifikationsverfahren {#5-verification-procedure}

Prüfen Sie den exakten CLI-Download und das exakte erzeugte Programm nach
**unterschiedlichen Kriterien**. Dokumentieren Sie deren Ziel, Build-Konfiguration und
Prüfsumme. Zum Beispiel:

```bash
# Linux: Inspizieren, ohne das Binary auszuführen.
readelf -l ./verum          # Programm-Interpreter, falls vorhanden
readelf -d ./verum          # NEEDED Shared Libraries, falls vorhanden
readelf --version-info ./verum
nm -u ./verum               # undefinierte Symbole; auch ausgegebene Objekte prüfen

# Für das von verum build erzeugte Programm wiederholen.
readelf -l ./program
readelf -d ./program

# macOS: importierte Bibliotheken und Frameworks.
otool -L ./verum
otool -L ./program

# Windows: importierte DLLs.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

Für ein **erzeugtes Linux-AOT-Programm** sind glibc/musl und unbeabsichtigte
Laufzeitbibliotheken abzulehnen. Der Anspruch auf ein **vollständig statisches ELF** erfordert zudem
die Prüfung, dass kein Programm-Interpreter und keine Abhängigkeit von dynamischen Bibliotheken
vorliegt; statisches Linken allein schließt eine statisch gelinkte libc nicht aus.
Inspizieren Sie auch Symbole und Link-Eingaben. Vergleichen Sie bei erzeugten macOS- und
Windows-Programmen die Importe mit der AOT-Plattformgrenze und etwaigen
explizit angeforderten Feature-Bibliotheken.

Für die **Host-CLI** vergleichen Sie Importe und Symbolversionen mit einer sauberen
unterstützten OS-Installation und führen dann Kompatibilitätstests auf dieser Basislinie aus.
Linux-glibc-Symbolanforderungen sind Kompatibilitätsbedingungen, kein Verstoß der CLI
gegen die Regel ohne libc. Bei OpenSSL, C++-Laufzeitbibliotheken und Windows-CRT-Komponenten
darf nicht davon ausgegangen werden, dass sie auf jeder Installation vorhanden sind; prüfen Sie die Verfügbarkeit auf
der angegebenen Basislinie und paketieren oder entfernen Sie fehlende Abhängigkeiten.
Der AOT-Smoke-Check ohne libc ersetzt diesen Test auf einem sauberen Host nicht.

`scripts/ci/check_no_libc_link.sh` baut ein
**erzeugtes AOT-Smoke-Programm** in einem eindeutigen temporären Arbeitsbereich oder inspiziert
eine bestehende ausführbare Datei mit `--artifact PATH`. Der Inspektor wählt ELF,
Mach-O oder PE anhand des Artefakts unabhängig vom Host. Unbekannte Importe,
fehlende Werkzeuge, Inspektionsfehler, fehlerhafte Ausgaben und nicht unterstützte Formate
führen zu einem Misserfolg. Linux-Kontrollen erlauben keine dynamische Laufzeit und keinen
Userspace-Loader; macOS-Kontrollen erlauben genau libSystem; Windows-Kontrollen
erlauben kernel32/ntdll und inspizieren auch verzögerte Importe. Explizite Anwendungs-FFI-
oder Capability-Bibliotheken benötigen eine separate Prüfung.

Regressionstests decken Abhängigkeitsentscheidungen und Smoke-Isolation ab. Prüfungen
realer ELF-, PE- und Mach-O-Host-CLI-Artefakte wiesen deren Abhängigkeiten unter der
AOT-Richtlinie zurück; erzeugte Darwin-Kontrollen bestanden. Die Abhängigkeitsinspektion
führt das Artefakt nicht aus. Diese Prüfungen
belegen weder die Abwesenheit statischer libc noch vollständige Laufzeitabdeckung oder
Linux-/Windows-Ausführung. Die Host-CLI-Kompatibilität bleibt eine eigene Release-Anforderung.

## 6. Implementierung und verbleibende Prüfungen {#6-implementation-and-remaining-checks}

Die Linux-AOT-Codegenerierung beseitigt mehrere historische libc-Leaks, indem sie direkt
über zielbewusste LLVM-IR und Linux-Syscalls absenkt:

- **Errno sowie Prozess- und Thread-Identität**: Linux-AOT vermeidet glibc-Symbole wie
  `__errno_location`, `getpid` und `gettid`, leitet `errno` direkt aus negativen
  Linux-Syscall-Rückgabewerten ab und setzt `SYS_getpid` / `SYS_gettid` unmittelbar ab.
- **Mathematik- und Speicherprimitive**: Gleitkomma-Rest (`fmod`) sowie
  Block-Speicher- und Zeichenkettenroutinen (`memcpy`, `strlen`) nutzen eigene
  Inline-Lowerings oder zielsichere LLVM-Intrinsics, statt libc-Symbole zu importieren.
- **Target-Triple-Disziplin**: Plattformspezifische Lowering-Entscheidungen in ganz
  `verum_codegen` lesen `module.get_triple()` über
  `crates/verum_codegen/src/llvm/target_triple.rs` und eliminieren damit
  Host-`#[cfg(target_os = "...")]`-Leaks bei der Cross-Kompilierung.
- **Numerische Formatierung**: Normale Ganzzahl- und `Float`-Ausgaben nutzen eigene
  Formatierung und einen gemeinsamen zielbewussten Writer. Fokussierte Prüfungen des
  erzeugten Codes decken gemischte Ausgabereihenfolge, winzige und große endliche
  `f64`-Werte, vorzeichenbehaftete Null, Teil-Schreibvorgänge und Ziel-Importe ab.

Diese Prüfungen decken Source-Lowering, LLVM/JIT-Ausführung und ausgegebene Objekte ab;
vollständige CLI-Ausführung und Akzeptanz auf dem Zielsystem bleiben separat.

Folgendes erfordert weiterhin eine Abnahme des erzeugten AOT-Codes:

| Bereich | Aktuelle Einschränkung |
|---------|------------------------|
| Numerische Formatierung | Standard-f64-Ausgabe und Float-zu-Text nutzen den gemeinsamen eigenen Formatierer. Explizite Präzision, reine Quellkonvertierung und verbleibende Darstellungsmodi benötigen separate semantische Prüfungen. Eine erfolgreiche Formatierungsprüfung zertifiziert nicht alle Ausgabe- oder Linker-Pfade. |
| Linker-Fallback | `NoLibcConfig::nostdlib_cc_driver_enabled` in `crates/verum_codegen/src/link.rs` ist standardmäßig deaktiviert (Opt-in über `VERUM_NOSTDLIB_CC_DRIVER`). Der Compiler-Treiber-Fallback kann daher Standard-Laufzeitbibliotheken zu erzeugten Programmen hinzufügen. Dass eine Konfiguration ohne libc im Quelltext existiert, ist kein Beleg dafür, dass jeder endgültige Link sie verwendet. |

Terminalpfade der Standardbibliothek (`core/term/raw/termios.vr` und
`core/term/event/source.vr`) enthalten keine `@ffi("libc")`-Deklarationen: Linux-Terminalsteuerung
nutzt direkte `ioctl`-Syscalls (`core.sys.linux.syscall`),
macOS nutzt die dokumentierte `libSystem`-Grenze (`core.sys.darwin.libsystem`),
und Bereitschafts-Polling läuft über `core.sys.common` und Windows-`kernel32.dll`.

Für die nachstehenden Host-Bereiche gilt eine **separate Portabilitätsanforderung**, kein
pauschales Verbot von libc:

| Host-Bereich | Was geprüft werden muss |
|--------------|-------------------------|
| Ausgelieferte CLI | Der Build-Workflow führt einen Smoke-Test mit `--version` durch und prüft die paketierte ausführbare Datei auf externe Git-/OpenSSL-Abhängigkeiten. Diese Prüfung zertifiziert weder Linux-Symbolversionen noch Windows-Laufzeitverfügbarkeit oder die Ausführung auf einem sauberen OS. [Installation](../getting-started/installation.md#what-the-verum-binary-itself-links-against) verlinkt die Nachweise der Artefaktinspektion und erläutert die erforderlichen Kompatibilitätsprüfungen. |
| Interpreter-Netzwerk | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` verwendet `std::net` und libc-Socket-Operationen. Dies sind zulässige Implementierungsentscheidungen des Hosts, vorbehaltlich der unterstützten OS-Basislinie und API-Parität mit AOT. |
| Interpreter-FFI | `crates/verum_vbc/src/ffi/platform/linux.rs` verwendet libc-Funktionen für dynamisches Laden und Mapping. Seine Host-Abhängigkeiten und explizit angeforderte Fremdbibliotheken benötigen eigene Deployment-Prüfungen; sie dürfen keine impliziten AOT-Laufzeitabhängigkeiten werden. |

Das Linux-Exception-Lowering verwendet jetzt LLVM-SJLJ-Intrinsics; Darwin verwendet
`_setjmp` / `longjmp` aus libSystem. Damit entfällt die frühere Behauptung, dass der Linux-Teil
zwangsläufig libc aufruft, doch das resultierende Artefakt benötigt weiterhin eigene
Link- und Ausführungsprüfungen.

Ein bestandenes AOT-Smoke-Programm belegt nur die inspizierte Grenze dieses einen
Programms. Andere ausgegebene Pfade benötigen weiterhin Inspektions- und Ausführungsprüfungen.
Vollständige AOT-Konformität ohne libc bleibt unvollendet; CLI-Portabilität wird
getrennt validiert.

## 7. Zuständigkeit und Mechanismus {#7-owner-and-mechanism}

Die Maintainer für Codegen und Runtime verantworten die strikte Grenze für erzeugten AOT-Code und die
Invariante auf Quellebene gegen C/C++-Zwischenschichten.
Interpreter-Maintainer müssen die Semantik von Sprache und Plattformoperationen
über alle Stufen hinweg bewahren. Release-Maintainer verantworten die CLI-Kompatibilität mit einer
sauberen unterstützten OS-Basislinie. Reviews müssen angeben, welches Artefakt betroffen ist,
und dessen entsprechende Prüfungen anwenden; AOT-Verstöße und Host-Paketierungsdefekte
müssen sichtbar bleiben, ohne die beiden Anforderungen zu vermischen.

## 8. Querverweise {#8-cross-references}

- [Intrinsic-, Value-Copy- & ABI-Verträge](/de/docs/architecture/intrinsic-and-abi-contracts) — VBC-Intrinsic-Dispatch-Autorität, zurückgegebene Referenzen, Wertekopieren, FFI-Byte-Puffer und zielübergreifendes Lowering
- [Stdlib → Intrinsics](/de/docs/stdlib/intrinsics) — vom Compiler bereitgestellte VBC-Intrinsic-Schnittstelle
- [Installation und Abhängigkeiten des ausgelieferten Binarys](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Architektur → Kompilierungs-Pipeline](./compilation-pipeline.md)
- [Architektur → Codegen](./codegen.md)
- [Architektur → Laufzeitstufen](./runtime-tiers.md)
- [Verifikation → Codegen-Attestierung](../verification/codegen-attestation.md)
