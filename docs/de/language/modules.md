---
sidebar_position: 13
title: Module
description: "Verum-Dokumentation: Module."
locale: "de"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/de/docs/language/modules"
---

# Module {#modules}

Standardmäßig folgen Verums Modulpfade der Verzeichnisstruktur: Jede `.vr`-Datei ist ein Modul;
jedes Verzeichnis mit `mod.vr` ist ein Modul; Importe sind explizit
mit `mount`.

## Datei = Modul {#file-module}

```
src/
├── main.vr           // Modul `my_cog.main` (Anwendungseinstieg)
├── lib.vr            // Modul `my_cog.lib`
├── util.vr           // Modul `my_cog.util`
├── http/
│   ├── mod.vr        // Modul `my_cog.http`
│   ├── client.vr     // Modul `my_cog.http.client`
│   └── server.vr     // Modul `my_cog.http.server`
```

Der Cog-Name des Manifests liefert das Namensraum-Präfix. Bindestriche werden zu
Unterstrichen. Eine Datei steuert ihren Dateinamen ohne Endung bei, sofern sie nicht `mod.vr` heißt; in
diesem Fall liefert das umgebende Verzeichnis den Modulpfad. Die Einstiegsfunktion
wird im Modul ihrer eigenen Datei geprüft, mit denselben Sichtbarkeitsregeln
wie ihre Geschwistermodule. [Ein Zwei-Dateien-Beispiel durcharbeiten](/de/docs/getting-started/project-structure#mounting-modules).

Definieren Sie `my_cog.http` entweder in `src/http.vr` oder in `src/http/mod.vr`. Wenn beide Dateien dieses Modul definieren, brechen `verum check` und `verum run` mit dem Fehler `E_MODULE_PATH_COLLISION` ab. Behalten Sie nur eine Definition bei oder verschieben Sie die andere an einen eigenen Modulpfad.

Eine explizite, vollständig qualifizierte `module`-Deklaration legt den deklarierten
Namensraum der Datei fest. Die Einstiegsdatei verwendet diese Identität konsistent für Importe und
Protokollkohärenz. Sie kann eine andere geladene Quelle unter
derselben deklarierten Modulidentität nicht ersetzen.

Die Typprüfung des Quellcodes verwendet für Standardbibliothek und Projektcode dieselben
Regeln. Das Ablegen einer Datei unter `core/`, einschließlich eines Verzeichnisses mit `mod.vr`,
unterdrückt keine Typfehler und akzeptiert keine unaufgelösten Methoden und Felder.
Abhängigkeiten müssen auf ihre Deklarationen aufgelöst werden, bevor ihre Verwendungen
geprüft werden können. Eine erfolgreiche Prüfung einer einzelnen Quelldatei belegt nicht, dass ein
gesamtes Bibliotheksarchiv gebaut und validiert wurde.

## `mount` — Import {#mount-import}

Ein benannter Mount wählt Deklarationen aus einem Modul aus. In einem Cog namens
`my-project` macht `mount my_project.model.{read};` die `read`-Funktion des Modells
für den Aufrufer verfügbar. Das Einbinden einer Funktion erhält außerdem die
Typen in ihrer Signatur. Diese Typen werden in der Datei aufgelöst, die die
Funktion deklariert, einschließlich über deren eigene Mounts. Ein gleichnamiger Typ beim
Aufrufer kann den Rückgabetyp nicht ersetzen.

Benutzermodule erhalten ein privates implizites `mount core.prelude.*;`. Dies stellt
Namen wie `Result` sowohl in der Einstiegsdatei als auch in importierten Projektmodulen bereit,
ohne sie erneut zu exportieren. Um den impliziten Mount für eine Datei zu deaktivieren, setzen Sie
`@no_implicit_prelude` direkt an deren Modul-Header:

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

Explizite Mounts gelten in diesem Modul weiterhin. Für andere Bibliothekselemente binden Sie
die Deklaration aus ihrem besitzenden Modul ein. Ein Glob wie `mount core.*;`
fordert die Exporte der gesamten Wurzel an und kann den
Kompilierungsaufwand erheblich erhöhen.

Der paketierte Checker kann auch einige öffentliche Archivkonstanten außerhalb
des Preludes auflösen. Beispielsweise prüft `fn main() { print(WAL_MAGIC_LE); }` ohne
einen Mount. Verwenden Sie einen benannten Mount, wenn eine Abhängigkeit explizit sein muss. Der Blick auf die
Mount-Liste einer Datei allein kann diese implizit verfügbaren Namen übersehen.

## Sichtbarkeit {#visibility}

Im Quellcode definierte assoziierte Konstanten behalten ihren deklarierenden Typ und ihre Sichtbarkeit
über Importe und umbenannte Bindungen hinweg bei. Der Import eines Typs legt seine
privaten Konstanten nicht offen. Ein lokaler Wert mit demselben Namen wie ein Typ hat Vorrang;
ein Elementzugriff verwendet dann diesen Wert statt des Typkonstruktors.

Jedes [Record-Feld](/de/docs/language/types#field-visibility) hat eine eigene
Sichtbarkeit. Typ- und Modulaliase sowie Werte aus einer Fabrikfunktion behalten die
ursprünglichen Zugriffsrechte der Felder. Ein relativer Pfad in `pub(in path)`
beginnt im deklarierenden Modul.

Sichtbarkeitsmodifikatoren gelten für einzelne Deklarationen. `public` und `pub`
sind gleichwertige Schreibweisen; eine unmarkierte Deklaration ist privat. Die Grammatik akzeptiert außerdem
eingeschränkte öffentliche Formen: `internal`, `protected` und explizites `private`.

Der aktuelle Modulzugriffs-Checker wendet diese Regeln an, wenn ihn ein exportiertes Element
erreicht:

| Modifikator | Regel im Modulzugriffs-Checker |
|-------------|--------------------------------|
| (keiner) oder `private` | Nur das definierende Modul. |
| `pub(super)` | Nur das unmittelbare Elternmodul; gewährt keinen Zugriff für Geschwister oder weiter entfernte Vorfahren. |
| `pub(in path)` | Das benannte Modul und sein Teilbaum. |
| `pub(cog)` | Module im selben Cog. |
| `public` oder `pub` | Jedes Modul. |
| `internal` | In der aktuellen Implementierung nur das definierende Modul. |
| `protected` | In der aktuellen Implementierung nur das definierende Modul. |

**Implementierungseinschränkung:** `internal` wird als eigenständiger Modifikator geparst,
nicht als Alias von `pub(cog)`. Obwohl er die beabsichtigte Sichtbarkeit innerhalb
des Cogs ausdrückt, gewährt der Modul-Checker ihm nicht denselben Zugriff wie `pub(cog)`.
Ebenso gewährt
`protected` über diese Prüfung keinen Zugriff für Untermodule oder implementierende Typen. Siehe den
[Sichtbarkeits-Parser](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs),
das [Deklarationsmodell](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)
und [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs).

:::caution{title="Die Import-Sichtbarkeit ist über Compiler-Pfade hinweg nicht einheitlich"}

Die reguläre Quell-Exportextraktion bewahrt eingeschränkte Deklarationen und deren
Zugriffsrichtlinien. Benannte Importe und direkte Wildcard-Importe wenden diese Richtlinien
auf das importierende Modul an: Eine `public(cog)`-Hilfsfunktion ist innerhalb ihres Cogs verfügbar und
bleibt für ein anderes Cog unzugänglich. Der Import einer öffentlichen Funktion bringt
die privaten Funktionen ihres Moduls nicht in den unqualifizierten Namensbereich des Aufrufers.

Kompilierte Bibliotheken behalten außerdem den deklarierten Gültigkeitsbereich nominaler Typen und
Typ-Aliase bei. Ein Geschwistermodul unter `core` kann einen `public(in core)`-Typ über seinen
qualifizierten Pfad benennen oder unter einem lokalen Alias einbinden. Ein Modul außerhalb von `core`
erhält bei beiden Schreibweisen einen Sichtbarkeits- oder Importfehler.

Der Compiler verwendet diese deklarationserhaltende Extraktion für Quell-Cog-Abhängigkeiten
und dateiübergreifende Modulregistrierung. Ein separater Projektdatei-Ladepfad legt
andernfalls nicht-öffentliche Deklarationen als öffentlich in seiner Exporttabelle ab. Folglich
beweist die Akzeptanz eines Imports über einen Pfad nicht, dass private Hilfsfunktionen
über jeden Kompilierungspfad hinweg verborgen bleiben. Dies sind aktuelle
Implementierungseinschränkungen.

Die relevanten Grenzen sind
[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs),
[Abhängigkeits- und Projektdatei-Laden](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)
und [dateiübergreifende Registrierung](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs).

Es gibt außerdem einen separaten Namensauflösungs-Fallback im
[Codegenerator](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs):
Ein fehlgeschlagener qualifizierter Lookup kann stattdessen einen unqualifizierten Namen binden. Eine `[mount-fallback]`-Warnung
kennzeichnet diesen Weg. Ein erfolgreicher Aufruf darüber ist kein Beleg dafür,
dass der geschriebene Modulpfad oder seine Sichtbarkeit eingehalten wurde.

:::

## Protokollkohärenz {#protocol-coherence}

Für jedes `implement P for T` muss mindestens entweder `P` oder `T`
in dem Cog definiert sein, das die Implementierung bereitstellt. Das ist die **Orphan-Regel**.
Ohne sie könnten zwei Cogs jeweils ein `implement Display for
ThirdPartyType` bereitstellen, und für nachgelagerte Nutzer wäre mehrdeutig, welche
Instanz aufzurufen ist.

Verums `CoherenceChecker` prüft zur Kompilierzeit vier Garantien unter
`[protocols].coherence` (standardmäßig `strict`, zudem stehen `lenient`
und `unchecked` zur Verfügung):

1. **Orphan** — die oben genannte `P`/`T`-Ko-Lokalisierungsregel. Derzeit
   meldet eine nicht überlappende verwaiste Implementierung eine
   `[coherence]`-Warnung, statt die Kompilierung abzubrechen.
2. **Überlappungserkennung** — zwei `implement`-Blöcke, die ohne `@specialize`
   auf denselben konkreten Typ zutreffen können, werden im Standardmodus
   `strict` mit `error<E405>` abgewiesen (und unter `lenient` zu Warnungen
   herabgestuft).
3. **Spezialisierungsprüfung** — ein `implement<T: A> P for List<T>`
   und ein spezifischeres `implement<T: A + B> P for List<T>` bilden eine
   wohlfundierte Hierarchie; Diamanten werden markiert.
4. **Cog-übergreifende Konflikterkennung** — wenn zwei Abhängigkeits-Cogs jeweils
   Implementierungen bereitstellen, markiert der Linker den Konflikt, statt stillschweigend
   eine auszuwählen.

Wenn Sie einen fremden Typ um ein fremdes Protokoll erweitern müssen, kapseln Sie den
Typ in einen Newtype:

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## Re-Exporte {#re-exports}

```verum
public mount .self.internal.Tool;    // macht `Tool` zum Teil der API dieses Moduls
public mount .self.util.*;            // re-exportiert alles Öffentliche aus `util`
```

Re-Exporte ermöglichen es Ihnen, eine flache öffentliche API aus einer tieferen internen
Struktur aufzubauen.

Ein Re-Export behält die ursprüngliche nominale Typidentität einschließlich ihrer generischen
Parameter bei. In der VBC-Quellkompilierung kann ein Namensraum-Mount oder Namensraum-Alias
einen über diese öffentliche API exponierten Typ qualifizieren. Das Umbenennen des Imports
ändert weder den Typ noch macht es eine private Deklaration öffentlich. Ein fehlender oder
mehrdeutiger exportierter Typ wird zurückgewiesen, selbst wenn ein anderes Modul denselben
Kurznamen deklariert. Bibliotheks-Metadaten bewahren das kanonische deklarierende Modul über
benannte Importe, Wildcard-Importe und Re-Export-Ketten hinweg. Das erneute Laden einer Deklaration
verwendet diese Bindungen, statt ihre Typnamen beim Aufrufer aufzulösen. Ein
unaufgelöster expliziter Re-Export kann nicht durch einen gleichnamigen Typ aus einem
zweiten Wildcard-Import ersetzt werden. Die oben genannten ladespezifischen Sichtbarkeitseinschränkungen gelten
weiterhin.

Ein Glob — ob gemountet oder re-exportiert — überträgt die öffentlichen
Typen, Protokolle, Konstanten und freien Funktionen des Ziels:

* `mount core.prelude.*` und dann `range(0, 5)` — funktioniert;
* `mount core.base.iterator.*` und dann `range(0, 5)` — funktioniert;
* `mount core.text.format.*` und dann `println_empty()` — funktioniert.

Die oben dokumentierten ladespezifischen Sichtbarkeitseinschränkungen gelten
weiterhin.

## Einen Namen verwenden, ohne ihn zu mounten {#using-a-name-without-mounting-it}

Ein vollständig qualifizierter Pfad ist ein Ausdruck, sodass ein Name einmalig verwendet werden kann,
ohne ihn überhaupt in den Gültigkeitsbereich aufzunehmen:

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

Dies ist dieselbe Auflösung, die `mount` durchführt, ausgeführt für dieses eine
Vorkommen: Das Modul wird geladen und das Element genau wie bei einem
Mount aufgelöst, aber der Kurzname bleibt danach **nicht** gebunden. Einmal
`core.a.b.NAME` zu schreiben, macht `NAME` in der nächsten Zeile nicht sichtbar — dafür
müssen Sie es mounten.

Bevorzugen Sie ein `mount`, wenn ein Name mehr als einmal verwendet wird; die qualifizierte Form
lohnt sich dort, wo eine einzelne Referenz sonst einen Import erzwingen würde,
der sich wie eine Abhängigkeit liest, die die Datei eigentlich gar nicht hat.

Beide Schreibweisen laden dieselben Module und kompilieren in derselben Zeit, sodass die
Wahl allein eine Frage der Lesbarkeit ist.

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // eine freie Funktion, über den Glob im Gültigkeitsbereich
    let e: Range<Int> = r;    // ein Typ, ebenso
}
```

Inhärente Methoden (`List.push`) sind keine Namen auf Modulebene und werden niemals
durch einen Mount eingeführt — sie werden über ihren Empfänger erreicht.

## Elemente auf Modulebene {#module-level-items}

Die folgenden Elemente sind auf Modulebene zulässig:

- `type T is ...` — Typdefinitionen.
- `fn ...` — Funktionen.
- `const X: T = v;` — Konstanten.
- `static X: T = v;` — statische Variablen (erfordern `unsafe` für `mut`).
- `implement ...` — Protokollimplementierungen.
- `module M { ... }` — Inline-Untermodule.
- `extern "C" { ... }` — FFI-Deklarationen.
- `context ...` — Kontextdefinitionen.
- `mount ...` — Importe.
- `public mount ...` — Re-Exporte.

## Zyklische Module {#cyclic-modules}

Zyklische `mount`-Anweisungen sind erlaubt — der Compiler löst Zyklen über
Deklarationsreihenfolge-Analyse und verzögerte Elaboration auf. Die praktische
Grenze ist, dass zyklische **Typ**-Definitionen eine Indirektion erfordern
(`Heap<T>` oder `Shared<T>`), um den Zyklus unendlicher Größe aufzubrechen:

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

Wenn ein Zyklus nicht aufgelöst werden kann, enthält die Diagnose eine rangierte Liste
von **Auflösungsstrategien**, die aus dem tatsächlichen Abhängigkeitsgraphen abgeleitet sind:

| Strategie           | Was der Compiler Ihnen vorschlägt |
|---------------------|-----------------------------------|
| `ExtractInterface`  | Heben Sie ein gemeinsames Protokoll in ein neues Modul, von dem beide Seiten abhängen. |
| `InvertDependency`  | Übergeben Sie einen Callback oder Provider, statt direkt zu importieren. |
| `LazyInit`          | Verschieben Sie die Initialisierung in eine Hilfsfunktion für die Erstverwendung. |
| `MergeModules`      | Führen Sie zwei eng gekoppelte Module zu einem zusammen. |
| `MoveItems`         | Verlagern Sie die problematischen Elemente, um die Kante aufzubrechen. |
| `RuntimeDependency` | Akzeptieren Sie den Zyklus mit Laufzeit-Dispatch (dyn / `@injectable`). |

Strategien werden auf einer Skala von 1–4 nach Refactoring-Komplexität
eingestuft (`MoveItems` ist 1; `LazyInit` und `MergeModules` sind 2;
`ExtractInterface` und `InvertDependency` sind 3; `RuntimeDependency` ist 4),
damit Sie die günstigste passende Option wählen können.

## Bedingte Module {#conditional-modules}

Module können durch `@cfg`-Attribute gesteuert werden; der Loader überspringt geschützte
Module, deren Prädikat zu falsch ausgewertet wird, und parst sie gar nicht erst,
wodurch der Abhängigkeitsgraph minimal bleibt.

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

Nutzen Sie dies für optionale Backends, plattformspezifischen Code und
laufzeitstufenspezifische Implementierungen ohne IFDEF-artiges Rauschen.

## Sprachprofile {#language-profiles}

Jedes Cog wählt ein **Profil**, das festlegt, welche Sprachfunktionen und
Verifikationsstandards gelten. Das Profil wird unter `[language]` in
`Verum.toml` deklariert (auch kleingeschriebenes Legacy-`verum.toml` wird
akzeptiert) und propagiert sich auf jedes Modul des Cogs.

| Profil        | `unsafe` | Verifikationsstandard | Typisches Ziel |
|---------------|----------|-----------------------|----------------|
| `application` | standardmäßig unzulässig | Laufzeitprüfungen + Verfeinerungen | Dienste, CLI-Werkzeuge, Apps |
| `systems`     | zulässig | Laufzeitprüfungen + Verfeinerungen | Allokatoren, Treiber, Engines |
| `research`    | standardmäßig unzulässig | formale Verifikation aktiviert | abhängige Typen, beweisintensiver Code (`cubical`, `hott`) |

Bare-Metal- und laufzeitlose Ziele werden separat über Ziel- und
Laufzeiteinstellungen sowie Attribute zur bedingten Kompilierung wie
`@cfg(runtime = "embedded")` konfiguriert, nicht als vierter
`[language]`-Profilwert.

## Inkrementelles und paralleles Laden {#incremental-and-parallel-loading}

Der Modul-Loader cacht geparste Quellen; die Compiler-Analyse verfolgt separat
Modulabhängigkeiten und Element-Hashes. Die Kompilierung der Standardbibliothek kann
unabhängige Quellmodule mit einem begrenzten Worker-Pool prüfen, ausgewählt über
`verum stdlib precompile --threads N`. Jede ausgewählte Quelle muss vor der
Archiv-Ausgabe bestehen, und abschließende Diagnosen behalten die Quellreihenfolge bei.

Dies sind getrennte Phasen: Paralleles Laden impliziert keine parallele Ausführung
jedes Compiler-Passes oder eine feste Beschleunigung. Siehe
[inkrementelle Kompilierung](/de/docs/architecture/incremental-compilation) für Cache-Grenzen,
Worker-Steuerungen und Profiling.

## Privatsphäre gilt pro Element, nicht pro Datei {#privacy-is-by-item-not-by-file}

`public` markiert die beabsichtigte exportierte API einer Deklaration. Das Modul muss außerdem
aufgelöst werden und das Element seine Exporttabelle erreichen. Siehe die
[Sichtbarkeitseinschränkungen](#visibility) für die aktuellen Unterschiede zwischen
Quellimporten und dem Laden von Projektdateien; ein Modifikator allein belegt nicht,
dass jeder qualifizierte Zugriffspfad dieselbe Grenze durchsetzt.

## `cog` — das Paket {#cog-the-package}

Ein Cog ist die Verteilungseinheit. Cogs werden in `Verum.toml` beschrieben
(auch kleingeschriebenes Legacy-`verum.toml` wird akzeptiert); siehe
**[Cog-Pakete](/de/docs/tooling/cog-packages)** und
**[verum.toml-Referenz](/de/docs/reference/verum-toml)**.

In einem qualifizierten Pfad beginnt `cog` an der Wurzel des aktuellen Pakets.
Beispielsweise benennt `cog.api` dessen `api`-Element. Ein bloßes `cog` in einem Wertausdruck
liest die lokale Bindung dieses Namens, sodass `&cog` sie ausleiht.
Dieselbe Unterscheidung gilt für ein bloßes `super` und einen Pfad, der beim
Elternmodul beginnt, wie `super.api`.

## Reservierte Modulnamen {#reserved-module-names}

- `core` — die eingebaute Standardbibliothek.
- `std` — ein Alias für `core` zur Kompilierzeit.
- `meta` — die Standardbibliothek zur Kompilierzeit.
- `intrinsics` — Compiler-Intrinsics.

Diese Namen können nicht überschattet werden.

## Überschattungs- und Veraltungswarnungen {#shadowing-and-deprecation-warnings}

| Code | Bedeutung |
|------|-----------|
| W001 | `PreludeShadowing` — eine lokale Deklaration überschattet ein gleichnamiges Prelude-Element |
| W002 | `UnusedImport` — der Import bringt nichts zur Verwendung |
| W003 | `GlobImportShadowing` — derselbe Name trifft aus zwei Glob-Mounts ein |
| W004 | `DeprecatedItem` — das importierte Element ist `@deprecated` |
| W005 | `SelfShadowing` — eine Definition überschattet eine gleichnamige in einem äußeren Gültigkeitsbereich |
| W006 | `ModuleNameCollision` — ein Modulname wird sowohl durch eine Datei als auch inline deklariert |

Jeder Code kann mit `@allow(W0NN)` am
betreffenden Modul oder Element einzeln unterdrückt werden.

## Siehe auch {#see-also}

- **[Werkzeuge → Cog-Pakete](/de/docs/tooling/cog-packages)** — wie
  Module auf die Verteilungseinheit abgebildet werden.
- **[Referenz → verum.toml](/de/docs/reference/verum-toml)** — Profildeklaration,
  Feature-Gates, Abhängigkeitssyntax.
- **[Architektur → Inkrementelle Kompilierung](/de/docs/architecture/incremental-compilation)**
  — die Cache- und Parallellade-Mechanik.
- **[Kochbuch → Verifikation hinzufügen](/de/docs/cookbook/adding-verification)**
  — modulübergreifende Verfeinerungsverträge.
