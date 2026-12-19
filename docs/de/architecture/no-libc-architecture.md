---
sidebar_position: 15
title: "Ohne libc — tragende Architekturinvariante"
description: "Strikte Freiheit von libc für generierte AOT-Programme, Anforderungen an eine portable Host-CLI, bestehende Lücken und Artefakt-Verifikation."
slug: "/de/docs/architecture/no-libc-architecture"
locale: "de"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "984529ebf5a79cd8"
---

# Architektur ohne libc {#no-libc-architecture}

**Status: Strikte Freiheit von libc ist eine Architekturanforderung für
generierte AOT-Programme; in der nativen Implementierung bestehen weiterhin Lücken.
Für die Host-CLI gelten gesonderte Anforderungen an Betriebssystemkompatibilität
und Paketierung.**

Von Verum generierte **AOT-Programme** (Stufe 1), einschließlich ihrer erzeugten
Laufzeitumgebung, Bibliotheken und Objektdateien, müssen die nachstehende
Zero-libc-Grenze einhalten. Unter macOS bildet Apples unterstütztes
libSystem-ABI die dokumentierte Plattformgrenze.

Die **`verum`-CLI und der VBC-Interpreter** (Stufe 0) dürfen libc und andere
grundlegende Systembibliotheken verwenden. Sie müssen auf einer sauberen
Installation jedes dokumentierten unterstützten Zielbetriebssystems laufen, ohne
dass separat installierte Drittanbieterbibliotheken erforderlich sind. Das bedeutet,
eine Betriebssystem-Basislinie zu definieren und zu testen, statt anzunehmen,
dass jede Bibliothek auf der Build-Maschine auch auf den Systemen der Benutzer
vorhanden ist. Homebrew-OpenSSL-Pfade sind ein Paketierungsfehler; die Verwendung
von libc durch das Host-Werkzeug ist kein Verstoß gegen die AOT-Freiheit von libc.

Das Bauen des Compilers erfordert zusätzlich die dokumentierte
Rust-/C++-/LLVM-Host-Toolchain. Build-Voraussetzungen,
CLI-Deployment-Abhängigkeiten und Abhängigkeiten generierter Programme sind drei
getrennte Prüfungen. Der Download einer einzelnen Datei oder ein erfolgreiches
`--version` auf dem Build-Host beweist keine davon für eine saubere Zielmaschine.

Interpreter-Handler und AOT-Lowerings müssen dieselben Sprach- und
Plattformoperationsverträge implementieren. Die Erlaubnis, in Stufe 0 libc zu
verwenden, erlaubt es nicht, dass Host-libc-Aufrufe in generierten AOT-Code
durchsickern.

## 1. Ersetzungsstrategie pro Plattform {#1-per-platform-replacement-strategy}

| AOT-Ziel | Erforderliche Grenze der generierten Laufzeitumgebung |
|--------|---------------------------|
| Linux | Direkte Kernel-Syscalls: `syscall` auf x86_64, `svc #0` auf aarch64; kein glibc oder musl. |
| macOS | Apples unterstütztes `libSystem.B.dylib`-ABI, einschließlich seiner OS- und Threading-Einstiegspunkte. |
| Windows | `kernel32.dll` + `ntdll.dll`; keine MSVC CRT oder UCRT. |
| FreeBSD | Direkte Kernel-Syscalls. |
| Embedded | Bare-Metal-Mechanismen; keine OS-Laufzeitumgebung. |

macOS nutzt das unterstützte Systembibliotheks-ABI, statt sich auf eine
instabile Direktsyscall-Schnittstelle zu stützen. Windows nutzt die deklarierte
DLL-Grenze. GPU-Frameworks und von der Anwendung angeforderte Fremdbibliotheken
bringen zusätzliche Abhängigkeiten mit sich, die separat offengelegt und
auditiert werden müssen. WASM-WASI-Programme verwenden die WASI-Imports ihres
Hosts; dies ist eine eigene Laufzeitgrenze und kein Anspruch auf ein
eigenständiges natives Executable.

## 2. Warum das wichtig ist {#2-why-this-matters}

Der AOT-Vertrag macht Betriebssystemzugriffe und Laufzeitabhängigkeiten explizit.
Unter Linux entfällt bei Einhaltung dieses Vertrags die Abhängigkeit von der
libc-Version der Distribution; Kernel-Features und Zielarchitektur schränken die
Kompatibilität weiterhin ein. Zudem wird die Laufzeitimplementierung vollständig
inspizierbar. Weder dieses Design noch das Fehlen einer gelinkten Bibliothek
beweist jedoch für sich genommen Sicherheit oder Leistung eines bestimmten Programms.

## 3. Was dadurch ausgeschlossen wird {#3-what-this-rules-out}

Dies sind Anforderungen an eine konforme generierte AOT-Laufzeitumgebung, keine
Beschreibung jedes aktuellen Implementierungspfads und kein Verbot von libc in der
Host-CLI:

- Datei-, Netzwerk-, Zeit- und Prozessoperationen müssen die obige Grenze des
  Zielsystems verwenden. Linux-libc-Wrapper wie `open`, `socket`,
  `clock_gettime` und `__errno_location` dürfen direkte Syscalls nicht ersetzen.
- Speicherallokation muss Verums Allokator und OS-Mapping-Primitive nutzen statt
  `malloc`, `calloc`, `realloc` oder `free` aus einer C-Laufzeitbibliothek.
- Byte- und Zeichenkettenoperationen müssen interne Implementierungen oder
  geeignete LLVM-Intrinsics verwenden. LLVM kann ein Intrinsic auf einen
  Bibliotheksaufruf absenken, daher müssen das fertige Objekt und der Link
  weiterhin inspiziert werden.
- Zahlenformatierung und -Parsing müssen interne Implementierungen verwenden statt
  `printf`, `snprintf`, `strtol` oder `strtod` aus libc.
- Threading muss der Plattformgrenze folgen. Linux darf nicht von `pthread`
  abhängen; die pthread-Einstiegspunkte von macOS sind Teil der zulässigen
  libSystem-Grenze. Windows verwendet seine OS-APIs.
- Fehlerbehandlung muss dem Ziel-ABI folgen: Beispielsweise liefern Linux-Syscall-Ergebnisse
  negative errno-Werte; macOS darf `__error` aus libSystem verwenden.

## 4. Die Target-Triple-Disziplin {#4-the-target-triple-discipline}

Plattformspezifische Entscheidungen im generierten Code — Syscall-Nummern,
Strukturlayouts, errno-Einstiegspunkte und Aufrufkonventionen — müssen das
**Target**-Triple auslesen. Host-Entscheidungen über `#[cfg(target_os = "...")]`
dürfen nicht stellvertretend für das angeforderte Ziel stehen.

`crates/verum_codegen/src/llvm/target_triple.rs` stellt die kanonischen
Prädikate für Linux / Darwin / Windows und die Architektur bereit. Link-Konfiguration,
Einstiegspunkte und Zielbibliotheken müssen mit genau diesem Ziel übereinstimmen.

## 5. Verifikationsverfahren {#5-verification-procedure}

Auditieren Sie den exakten CLI-Download und das exakt generierte Programm anhand
**unterschiedlicher Kriterien**. Protokollieren Sie deren Ziel, Build-Konfiguration
und Prüfsumme. Zum Beispiel:

```bash
# Linux: Inspizieren ohne das Binary auszuführen.
readelf -l ./verum          # Programm-Interpreter, falls vorhanden
readelf -d ./verum          # NEEDED-Shared-Libraries, falls vorhanden
readelf --version-info ./verum
nm -u ./verum               # undefinierte Symbole; auch erzeugte Objekte inspizieren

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

Bei einem **generierten Linux-AOT-Programm** sind glibc/musl und unbeabsichtigte
Laufzeitbibliotheken abzulehnen. Die Behauptung eines **vollständig statischen ELF**
erfordert zusätzlich die Prüfung, dass weder ein Programm-Interpreter noch eine
Shared-Library-Abhängigkeit existiert; statisches Linken allein schließt eine
statisch gelinkte libc nicht aus. Inspizieren Sie außerdem Symbole und Link-Eingaben.
Bei generierten macOS- und Windows-Programmen sind die Imports mit der
AOT-Plattformgrenze und etwaigen explizit angeforderten Feature-Bibliotheken
abzugleichen.

Bei der **Host-CLI** vergleichen Sie Imports und Symbolversionen mit einer
sauberen Installation des unterstützten Zielbetriebssystems und führen dann
Kompatibilitätstests auf dieser Basislinie aus. Linux-glibc-Symbolanforderungen
sind Kompatibilitätsbeschränkungen, kein Verstoß gegen die Freiheit von libc
der CLI. OpenSSL, C++-Laufzeitbibliotheken und Windows-CRT-Komponenten dürfen
nicht auf jeder Installation als vorhanden vorausgesetzt werden; prüfen Sie die
Verfügbarkeit auf der angegebenen Basislinie und paketieren oder entfernen Sie
fehlende Abhängigkeiten. Der AOT-Smoke-Check ohne libc ersetzt diesen Test auf
einem sauberen Host nicht.

`scripts/ci/check_no_libc_link.sh` baut ein **generiertes AOT-Smoke-Programm**
in einem eindeutigen temporären Arbeitsbereich oder inspiziert ein bestehendes
Executable mit `--artifact PATH`. Der Inspektor wählt ELF, Mach-O oder PE
unabhängig vom Host direkt anhand des Artefakts. Unbekannte Imports, fehlende
Werkzeuge, Inspektionsfehler, fehlerhafte Ausgaben und nicht unterstützte Formate
führen zu einem Fehlerstatus. Linux-Kontrollen erlauben weder dynamische Laufzeiten
noch einen Userspace-Loader; macOS-Kontrollen erlauben exakt libSystem;
Windows-Kontrollen erlauben kernel32/ntdll und inspizieren auch verzögerte Imports.
Explizite Anwendungs-FFI- oder Capability-Bibliotheken benötigen ein separates Audit.

Regressionstests decken Abhängigkeitsentscheidungen und Smoke-Isolation ab.
Prüfungen realer ELF-, PE- und Mach-O-Host-CLI-Artefakte lehnten deren
Abhängigkeiten unter der AOT-Richtlinie ab; generierte Darwin-Kontrollen bestanden.
Die Abhängigkeitsinspektion führt das Artefakt nicht aus. Diese Prüfungen
belegen weder die Abwesenheit einer statischen libc noch vollständige
Laufzeitabdeckung oder Ausführung unter Linux/Windows. Die Kompatibilität der
Host-CLI bleibt eine eigenständige Release-Anforderung.

## 6. Implementierung und verbleibende Prüfungen {#6-implementation-and-remaining-checks}

Gewöhnliches Integer- und Float-Print verwendet nun eigene Formatierung und einen
gemeinsamen zielbewussten Writer. Fokussierte Prüfungen für generierten Code
decken gemischte Ausgabereihenfolgen, sehr kleine und sehr große endliche f64-Werte,
vorzeichenbehaftete Null, partielle Schreibvorgänge und die Ziel-Imports ab. Diese
Prüfungen erfassen Source-Lowering, LLVM/JIT-Ausführung und erzeugte Objekte;
vollständige CLI-Ausführung und Zielsystemabnahme bleiben getrennt.

Folgende Bereiche erfordern noch eine Abnahme für generierten AOT-Code:

| Bereich | Aktuelle Einschränkung |
|---------|------------------------|
| Terminal-Unterstützung | `core/term/raw/termios.vr` deklariert `@ffi("libc")` für Terminal-/I/O-Operationen; `core/term/event/source.vr` deklariert ebenfalls libc `poll`. Das AOT-Lowering muss die Zielgrenze einhalten: direkte Syscalls unter Linux, zulässige libSystem-Einstiegspunkte unter macOS. |
| Numerische Formatierung | Standardmäßiges f64-Print und Float-zu-Text verwenden den gemeinsamen eigenen Formatierer. Explizite Genauigkeit, reine Quellkonvertierung und die übrigen Darstellungsmodi benötigen separate semantische Prüfungen. Eine erfolgreiche Formatierungsprüfung zertifiziert nicht alle Ausgabe- oder Linker-Pfade. |
| Linker-Fallback | `NoLibcConfig::nostdlib_cc_driver_enabled` in `crates/verum_codegen/src/link.rs` ist standardmäßig deaktiviert. Der Compiler-Treiber-Fallback kann daher Standard-Laufzeitbibliotheken zu generierten Programmen hinzufügen. Dass eine Konfiguration ohne libc im Quellcode existiert, beweist nicht, dass jeder finale Link sie verwendet. |

Die folgenden Host-Flächen unterliegen einer **eigenständigen Portabilitätsanforderung**,
keinem pauschalen Verbot von libc:

| Host-Fläche | Was geprüft werden muss |
|-------------|-------------------------|
| Ausgelieferte CLI | Der Build-Workflow führt einen Smoke-Test für `--version` aus und prüft das paketierte Executable auf externe Git-/OpenSSL-Abhängigkeiten. Diese Prüfung zertifiziert weder Linux-Symbolversionen noch Windows-Laufzeitverfügbarkeit oder die Ausführung auf einem sauberen Betriebssystem. [Installation](../getting-started/installation.md#what-the-verum-binary-itself-links-against) verlinkt die Nachweise der Artefaktinspektion und erläutert die erforderlichen Kompatibilitätsprüfungen. |
| Interpreter-Netzwerk | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` nutzt `std::net` und libc-Socket-Operationen. Dies sind zulässige Host-Implementierungsentscheidungen, vorbehaltlich der unterstützten OS-Basislinie und API-Parität mit AOT. |
| Interpreter-FFI | `crates/verum_vbc/src/ffi/platform/linux.rs` nutzt dynamisches Laden und Mapping-Funktionen von libc. Seine Host-Abhängigkeiten und explizit angeforderte Fremdbibliotheken benötigen eigene Deployment-Prüfungen; sie dürfen nicht zu impliziten AOT-Laufzeitabhängigkeiten werden. |

Das Exception-Lowering unter Linux verwendet nun LLVM-SJLJ-Intrinsics; Darwin
nutzt `_setjmp` / `longjmp` aus libSystem. Damit entfällt die frühere Aussage,
dass der Linux-Rumpf zwangsläufig libc aufruft, doch benötigt das resultierende
Artefakt weiterhin eigene Link- und Ausführungsprüfungen.

Ein bestandenes AOT-Smoke-Programm belegt nur die gemessene Grenze dieses einen
Programms. Andere erzeugte Pfade bedürfen weiterhin eigener Inspektions- und
Ausführungsprüfungen. Vollständige AOT-Konformität ohne libc ist noch nicht
abgeschlossen; die Portabilität der CLI wird gesondert validiert.

## 7. Zuständigkeit und Mechanismus {#7-owner-and-mechanism}

Die Maintainer von Codegen und Laufzeitumgebung verantworten die strikte
Grenze für generierten AOT-Code. Die Maintainer des Interpreters müssen die
Semantik von Sprache und Plattformoperationen über alle Stufen hinweg wahren.
Die Release-Maintainer verantworten die Kompatibilität der CLI mit einer sauberen
Basislinie der unterstützten Betriebssysteme. Reviews müssen angeben, welches
Artefakt betroffen ist, und die zugehörigen Prüfungen anwenden; AOT-Verstöße und
Host-Paketierungsfehler müssen sichtbar bleiben, ohne beide Anforderungen zu
vermischen.

## 8. Querverweise {#8-cross-references}

- [Installation und Abhängigkeiten des ausgelieferten Binaries](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Architektur → Kompilierungspipeline](./compilation-pipeline.md)
- [Architektur → Codegen](./codegen.md)
- [Architektur → Laufzeitstufen](./runtime-tiers.md)
- [Verifikation → Codegen-Testat](../verification/codegen-attestation.md)
