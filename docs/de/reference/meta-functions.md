---
sidebar_position: 9
title: Metafunktionen
description: Das vollständige Verzeichnis der Kompilierzeit-Funktionen mit `@`-Präfix.
locale: "de"
canonicalId: "reference/meta-functions"
canonicalSha256: "f07059fd05e73d0b"
slug: "/de/docs/reference/meta-functions"
---

# Metafunktionen {#meta-functions}

Verum verwendet das `@`-Präfix durchgängig für **Kompilierzeit**-Konstrukte:
Attribute (`@derive(Debug)`), benutzerdefinierte Makros (`@sql_query("...")`)
und eine Reihe hier dokumentierter, in den Compiler eingebauter **Metafunktionen**.
Ein Rust-artiges `!`-Suffix existiert nirgendwo in der Sprache.

Jede Metafunktion:

- Läuft zur **Kompilierzeit**, nicht zur Laufzeit.
- Hat **null Laufzeitkosten** — ihr Ergebnis wird in die Ausgabe gefaltet.
- Kann **überall dort stehen, wo ein Ausdruck erwartet wird** (und einige auch in
  Attributpositionen).

Grammatik:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

:::info{title="Was ein Name außerhalb dieser Produktion bewirkt"}

Die obige Produktion ist die Aufzählung in der Grammatik. Der Compiler erkennt
eine größere Menge — die numerische Familie (`@abs`, `@sqrt`, `@min`, `@max`,
`@clamp`, `@pow`, …), die Backend-Zugänge (`@intrinsic`, `@vbc`, `@asm`)
und eine Handvoll Laufzeit-Helfer — und **jeder Name außerhalb dessen, was er
erkennt, wird beim Aufruf namentlich abgewiesen.**

```verum
let v = @zzznotathing(1);
// error<E0410>: unknown meta-function `@zzznotathing`: no compiler builtin
//               and no `meta` declaration of that name is in scope
```

Stelligkeit und Argumentarten werden ebenfalls geprüft:

```verum
@abs(1, 2, 3)   // error<E0443>: `@abs` takes exactly 1 argument, but 3 were given
@abs()          // error<E0443>: `@abs` takes exactly 1 argument, but 0 were given
@sqrt("text")   // error<E0444>: `@sqrt` argument 1 must be a number, but it is `Text`
```

Ein Name, den die Sprache reserviert und den der Compiler noch nicht absenken kann, wird
ebenfalls abgewiesen und benennt genau diesen Umstand:

```verum
@type_name(Int)
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

:::

:::note{title="Wie es sich früher verhielt und warum die Änderung wichtig ist"}

Bis zur Behebung dieses Verhaltens stoppte keiner der vier obigen Aufrufe den Build. Der
Parser gab `warning<E0410>: unknown meta-function` aus, der Ausdruck erhielt
den Typ `Unit` und der Aufruf wurde zu `nil` abgesenkt.

`nil` ist von einer regulären Antwort nicht zu unterscheiden, sodass der Fehler
nur dort auffiel, wo `Unit` zufällig nicht passte:

```verum
const REV: Text = @project_git_revision();
// warning: unknown meta-function `@project_git_revision`
// error<E400>: Type mismatch: expected 'Text', found 'Unit'
```

Das ist die laute Hälfte. Die stille Hälfte hatte überhaupt keine zweite Zeile — in
*Anweisungsposition* ist `Unit` genau das, was die Position erwartet, sodass nichts
nicht zusammenpasste und nichts gemeldet wurde:

```verum
// Offene Linux-Syscalls zum Abgeben der Rechenzeit des aktuellen Threads:
@cfg(target_arch = "x86_64")  { @syscall(24); }
@cfg(target_arch = "aarch64") { @syscall(124); }
// warning: unknown meta-function `@syscall`
// … und sonst nichts. Beide Zweige wurden zu nichts kompiliert, sodass eine
// Spin-Schleife, die yield_now aufrief, den Scheduler nie freigab — kein Absturz,
// kein falscher Wert, keine Diagnose, die jemand liest.
```

Dasselbe Schweigen kostete `File.size()` seine Antwort: `core/io/file.vr` baute den
`fstat(2)`-Puffer mit `@zeroed()`, was keine Metafunktion ist, sodass der
Puffer ein Null-Byte-Objekt war, das an ein FFI übergeben wurde.

:::

Abschnitte, die unten mit **Noch nicht aufrufbar** markiert sind, befinden sich in diesem Zustand: Das Builtin
ist im Compiler implementiert, aber noch keine Schreibweise erreicht es. Ein Aufruf
führt nun zu einem Fehler, der den Namen nennt, statt stillschweigend `nil` zu liefern.

:::

## Auswertung und Diagnose {#evaluation-and-diagnostics}

### `@const(expr)` {#const-expr}

Erzwingt die Kompilierzeit-Auswertung eines Ausdrucks. Nützlich, wenn der
Compiler einen Aufruf in einem Kontext, in dem Konstanz erforderlich ist (z. B. Array-Größen,
Verfeinerungen), nicht automatisch konstant gefaltet hat.

```verum
const MAX_WINDOW: Int = @const(compute_max_window(128, 16));

type Buffer is [Byte; @const(max_size())];
```

`@const` darf nur auf Ausdrücke angewendet werden, die *semantisch*
rein sind und ausschließlich mit Kompilierzeit-Eingaben ausgewertet werden können. Ein Aufruf, der
Zustand liest (`&mut`, E/A, Tick-Zähler), ist ein Kompilierfehler.

### `@error("msg")` {#error-msg}

Gibt einen Kompilierzeitfehler mit der angegebenen Meldung aus und bricht die
Kompilierung ab.

```verum
@cfg(target_endian = "big")
@error("verum_foo requires little-endian");
```

Wird häufig bedingt unter `@cfg(...)` eingesetzt, um nicht unterstützte
Builds zu verhindern.

### `@warning("msg")` {#warning-msg}

Gibt eine Kompilierzeitwarnung aus, setzt die Kompilierung jedoch fort. Die
Meldung erscheint in der Ausgabe von `verum build` mit einer `[W]`-Markierung.

```verum
@warning("Deprecated: use the new API");
```

## Token-Manipulation {#token-manipulation}

### `@stringify(tokens)` {#stringify-tokens}

Nimmt beliebige Tokens entgegen und gibt deren Quelltextform wörtlich als `Text`-Literal
zurück (mit normalisierten Leerzeichen).

```verum
let lhs = @stringify(x + 2 * y);       // "x + 2 * y"
```

Wird hauptsächlich innerhalb von Makros verwendet, um menschenlesbare Fehlermeldungen
zu erzeugen.

### `@concat(a, b, ...)` {#concat-a-b}

Konkateniert seine Argumente — allesamt Literale — zur Kompilierzeit zu einem einzigen
`Text`, `Ident` oder einer Ganzzahl.

```verum
const GREETING: Text = @concat("Hello, ", "world!");
```

Wird innerhalb von Makros verwendet, um neue Bezeichner zu synthetisieren:

```verum
meta fn getter(name: ident) -> TokenStream {
    let g = @concat("get_", name);
    quote { fn $g(&self) -> Self.$name { self.$name } }
}
```

## Build-Konfiguration {#build-configuration}

### `@cfg(condition)` {#cfg-condition}

Wertet ein **Kompilierzeit**-Konfigurationsprädikat aus. Gibt einen `Bool` zurück.

Bedingungen können Folgendes prüfen:

- Ein Build-Flag:    `@cfg(feature = "async")`
- Ein Zielsystem:    `@cfg(target_os = "linux")`
- Ein Profil:        `@cfg(profile = "release")`
- Eine Kombination:  `@cfg(all(unix, feature = "foo"))`
- Eine Negation:     `@cfg(not(windows))`
- Mindestens eines:  `@cfg(any(debug, test))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

// Kompilierzeit-Zweig — toter Code wird eliminiert:
@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

Als Attribut wählt `@cfg` die Deklaration aus, die es annotiert. Setzen Sie es auf den
`module`-Header der Datei, um die gesamte Datei auszuwählen; eine Bedingung an einem `mount`
wählt nur diesen Import aus. Die Auswahl verwendet das Kompilierungsziel, einschließlich
beim Sammeln von Signaturen und beim Kompilieren inkrementeller Rümpfe. Ein inaktives
Elternelement kann kein Kind aktivieren, und fehlerhafte Modulbedingungen sind Fehler,
selbst nach einer Bedingung, die zu falsch auswertet.

Siehe `@cfg`-Bedingungen in vollständiger Form unter
[reference/attribute-registry](/de/docs/reference/attribute-registry).

## Quelltextposition {#source-location}

Diese Metafunktionen nehmen **keine Argumente** entgegen und geben die Position
der Aufrufstelle zurück.

:::caution{title="`@line()` und `@column()` liefern 0, und `@file()` liefert ein Modul"}

Gemessen am ausgelieferten Compiler: `@line()` und `@column()` geben überall
**0** zurück, und `@file()` gibt das Modulpräfix der umschließenden Funktion
anstelle eines Pfads zurück. Die Codegenerierung führt keine Quelltextposition für
den Aufruf mit, und die Zugriffsfunktionen hinter diesen dreien enthalten `Placeholder` in ihren
eigenen Rümpfen.

Die Signaturen unten sind der Vertrag; die Werte sind noch nicht diejenigen, die der
Vertrag verspricht. Sie werden hier statt in einem Änderungsprotokoll dokumentiert,
weil ein Leser, der `@line()` protokolliert und `0` sieht, wissen muss, dass es am
Compiler liegt, nicht an seinem Programm.

`@module()` und `@function()` antworten korrekt.

:::

### `@file()` {#file}

Gibt den Quelldateipfad als `Text` zurück.

```verum
print(f"logged from {@file()}");       // logged from src/foo.vr
```

### `@line()` {#line}

Gibt die Quelltextzeilennummer als `Int` zurück.

```verum
print(f"at line {@line()}");           // at line 42
```

### `@column()` {#column}

Gibt die Spalte (1-basiert) als `Int` zurück.

### `@module()` {#module}

Gibt den gepunkteten Pfad des aktuellen Moduls als `Text` zurück.

```verum
@module()   // "crate.net.server"
```

### `@function()` {#function}

Gibt den Namen der aktuellen Funktion als `Text` zurück.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);   // "handle"
    ...
}
```

## Numerisch {#numeric}

Dreizehn numerische Metafunktionen falten jeweils zu einer einzigen VBC-Instruktion (Verum Bytecode).
Sie stehen nicht in der Produktion `meta_function_name` der Grammatik — sie erreichen
die Ausdrucksposition über `meta_call`, das jeden Pfad zulässt — aber der
Compiler implementiert jede einzelne.

`@abs`, `@min`, `@max`, `@clamp` und `@pow` sind polymorph über `Ord`, sodass
ganzzahlige Argumente ein ganzzahliges Ergebnis liefern. Die übrigen nehmen Gleitkommazahlen entgegen und liefern Gleitkommazahlen zurück.

```verum
@abs(0 - 5)          // 5
@min(3, 7)           // 3
@max(3, 7)           // 7
@clamp(9, 1, 5)      // 5
@pow(2, 3)           // 8

@sqrt(4.0)           // 2.0
@floor(1.7)          // 1.0
@ceil(1.2)           // 2.0
@round(1.5)          // 2.0
@sin(x) @cos(x) @tan(x) @log(x) @exp(x)
```

Der polymorphe Ergebnistyp sorgt dafür, dass die übliche Form funktioniert — eine
Rekurrenz der dynamischen Programmierung über `Int` bleibt `Int`:

```verum
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

Die Stelligkeit jedes Namens ist festgelegt und wird geprüft: `@pow(2)` und `@clamp(9, 1)` sind
Fehler, keine stillschweigend mit Standardwerten ergänzten Aufrufe.

Eine Metafunktion kann nicht als Wert übergeben werden — `integrate(@sin, a, b, n)`
wird abgewiesen. Kapseln Sie sie in ein Lambda, worauf Sie die Diagnose hinweist:

```verum
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

Die nullstelligen Namen bilden die Ausnahme, weil bei ihnen die nackte Form
der Aufruf *ist*: `@file` und `@file()` bedeuten dasselbe.

## Typ-Introspektion {#type-introspection}

:::caution{title="Noch nicht aufrufbar"}

Jeder Name in diesem Abschnitt ist **reserviert und wird abgewiesen**. Der Compiler
erkennt jeden einzelnen — sie stehen in der eigenen Produktion `meta_function_name`
der Grammatik — und hat für keinen von ihnen eine Absenkung, da die Absenkung
die Sicht des Typprüfers auf das Argument bis in die Codegenerierung durchreichen muss und
dieser Pfad noch nicht existiert.

```verum
@type_name(Int)
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

Die Signaturen unten beschreiben das beabsichtigte Verhalten und bilden den Vertrag,
den eine Implementierung erfüllen muss. Bis dahin ist eine Abweisung unter Nennung des Namens die
ehrliche Antwort — früher werteten diese stillschweigend zu `nil` aus.

:::

Kompilierzeit-Typ-Introspektion erlaubt es Makros, die Typstruktur zu untersuchen.
All diese Funktionen liefern Kompilierzeitwerte, die in `meta fn`-Rümpfen verwendet werden.

### `@type_name<T>()` {#typename}

Kanonischer Name von `T` als `Text`. Äquivalent zu `T.name` (siehe
[Typeigenschaften](/de/docs/language/type-properties)).

```verum
@type_name<User>()            // "crate.models.User"
@type_name<List<Int>>()       // "core.collections.List<core.base.Int>"
```

### `@type_of(expr)` {#typeof-expr}

Der Typ von `expr` als Kompilierzeit-Typwert.

```verum
let t = @type_of(user.email);       // Text
if @is_struct(@type_of(x)) { ... }
```

### `@type_fields<T>()` {#typefields}

Gibt eine Kompilierzeit-`List<FieldDescriptor>` zurück, die die Felder von `T` beschreibt
— Name, Typ, Offset, Attribute.

```verum
meta fn describe<T>() {
    for field in @type_fields<T>() {
        @println(f"  {field.name}: {field.type_name}");
    }
}
```

### `@field_access<T>(instance, field_name)` {#fieldaccess-instance-fieldname}

Erzeugt einen Ausdruck, der auf das benannte Feld eines Werts vom
Typ `T` zugreift. Äquivalent zu `instance.field_name`, jedoch innerhalb von Makros zur
Kompilierzeit berechenbar.

### `@fields_of<T>()` {#fieldsof}

Gibt eine Kompilierzeit-`List<Text>` der Feldnamen von `T` (in
Deklarationsreihenfolge) zurück. Für Records und tupelartige Typen.

### `@variants_of<T>()` {#variantsof}

Gibt die Variantennamen eines Varianten- (Summen-)Typs als Kompilierzeit-`List<Text>`
zurück.

```verum
type Event is Click | Keypress | Tick;

const NAMES: List<Text> = @variants_of<Event>();   // ["Click", "Keypress", "Tick"]
```

### `@is_struct<T>()` {#isstruct}

Ist `T` ein Record-Typ? Gibt zur Kompilierzeit `Bool` zurück.

### `@is_enum<T>()` {#isenum}

Ist `T` ein Varianten- (Summen-)Typ?

### `@is_tuple<T>()` {#istuple}

Ist `T` ein Tupeltyp?

### `@implements(T, P)` {#implements-t-p}

Implementiert `T` das Protokoll `P`?

```verum
meta fn debug_if_possible<T>(x: T) {
    if @implements(T, Debug) {
        @println("{x:?}");
    } else {
        @println("<{@type_name<T>()}>");
    }
}
```

## Einbettung von Build-Assets {#build-asset-embedding}

:::caution{title="Noch nicht aufrufbar"}

`@embed`, `@embed_glob` und `@codegen` sind in der Builtin-Registry des Compilers
implementiert, aber keine `@`-Schreibweise erreicht sie: So wie dargestellt geschrieben,
erzeugen sie die Warnung `E0410` und werten zu `Unit` aus. Das in diesem Abschnitt
beschriebene Verhalten ist der Entwurf; betrachten Sie die Codeblöcke als die
beabsichtigte Oberfläche, nicht als funktionierende Beispiele.

Beide Hälften dieser Aussage sind jeweils ein einziger Befehl, sodass dieses Kästchen
überprüft werden kann, statt es glauben zu müssen:

```
grep -c '"embed"'  crates/verum_compiler/src/meta/builtins/build_assets.rs
grep -rc '"@embed"' crates/ --include='*.rs'     # 0 — die Sigil-Form
```

Die erste Suche findet die Registrierung; die zweite findet nichts.
:::

Das Laden von Dateien zur Kompilierzeit läuft abgeschottet (Sandboxed) hinter dem Kontext
`BuildAssets`. Alle Pfade sind auf das Projektstammverzeichnis und konfigurierte
Asset-Verzeichnisse beschränkt — absolute Pfade und `..`-Pfaddurchquerungen
werden mit einem Meta-Fehler abgewiesen.

### `@embed(path)` — Datei-Byte-Literal {#embed-path-file-bytes-literal}

Lädt die Datei unter `path` (relativ zum Projektstammverzeichnis) und ersetzt
sie durch ihre Bytes als `Bytes`-Konstante im AST. Äquivalent zum Aufruf von
`include_bytes(path)` aus einer `meta fn`, aber als Makroaufruf im Attributstil
geschrieben, sodass es sich natürlich mit Konstantendeklarationen kombinieren lässt.

```verum
const ICON: Bytes = @embed("assets/icon.png");
const FONT: Bytes = @embed("fonts/Inter-Regular.ttf");
```

Der Makroaufruf wird zur Kompilierzeit ausgewertet; die resultierenden Bytes
werden fest in die Binärdatei eingebrannt. Pfaddurchquerung (`..`) und absolute
Pfade erzeugen einen Kompilierfehler, anstatt das Dateisystem zu erreichen.

### `@embed_glob(pattern)` — Mehrfach-Datei-Byte-Literal {#embedglob-pattern-match-many-bytes-literal}

Durchläuft den Projektbaum und gibt jede zum Muster passende Datei als
`List<(Text, Bytes)>` mit dem relativen Pfad als Schlüssel zurück.

```verum
// Direkte Kinder von assets/icons/
const ICONS: List<(Text, Bytes)> = @embed_glob("assets/icons/*.png");

// Jedes PNG überall unter assets/, in beliebiger Tiefe
const ALL_IMAGES: List<(Text, Bytes)> = @embed_glob("assets/**/*.png");

// Jede Datei im Projekt, in beliebiger Tiefe
const ALL_FILES: List<(Text, Bytes)> = @embed_glob("**");
```

Mustergrammatik:

| Token | Bedeutung |
|-------|-----------|
| `*`     | null oder mehr Zeichen innerhalb einer Pfadkomponente (überschreitet kein `/`) |
| `?`     | genau ein Zeichen innerhalb einer Pfadkomponente |
| `**`    | null oder mehr Pfadkomponenten — rekursiver Abstieg. Muss eine eigenständige Komponente sein (`a**b` wird abgewiesen) |
| Literal | wörtliche Übereinstimmung |

Die Ausgabe wird lexikografisch nach dem relativen Pfad sortiert, sodass der
generierte Bytecode plattformübergreifend reproduzierbar ist, unabhängig von der
`readdir`-Reihenfolge. Die Durchlauftiefe ist auf 64 Ebenen begrenzt, um zu
verhindern, dass durch Symlinks verursachte Zyklen den Stack erschöpfen.

Sandbox: Absolute Pfade und `..`-Durchquerungen werden abgewiesen, bevor der
Dateisystemdurchlauf beginnt; Symlinks, die die Grenze des Projektstammverzeichnisses
überschreiten, werden durch die dateiweise `resolve_path`-Vorprüfung abgewiesen.

### `include_bytes(path)` — Meta-Funktion-Form {#includebytes-path-meta-fn-form}

```verum
meta fn embed_icon(name: Text) -> Bytes using [BuildAssets] {
    let path = text_concat("icons/", name, ".png");
    include_bytes(path)
}
```

Derselbe Dispatcher wie `@embed`; wählen Sie die Form, die sich besser in den
umgebenden Code einfügt. Die Meta-Funktion-Form ist die richtige Wahl, wenn der
Pfad berechnet wird (Schleifen, durch Cog-Informationen gesteuerte Präfixe usw.);
`@embed` ist die richtige Wahl für eine literale Konstantendeklaration.

### `load_text(path)` / `include_str(path)` — UTF-8-Text {#loadtext-path-includestr-path-utf-8-text}

Liest eine Datei als `Text` statt als `Bytes`. Beide Namen registrieren
denselben Dispatcher; wählen Sie denjenigen, der an der Aufrufstelle besser lesbar ist.

```verum
meta fn load_template(name: Text) -> Text using [BuildAssets] {
    let path = text_concat("templates/", name, ".html");
    include_str(path)
}
```

### `@codegen(path)` / `load_toml(path)` — deklaratives Spezifikations-Parsing {#codegen-path-loadtoml-path-declarative-spec-parsing}

Parst ein TOML-Dokument zur Kompilierzeit und hebt es für die weitere Verarbeitung
durch eine Meta-Funktion in eine `Map<Text, Any>` an. Das MVP-Fundament für den
Aufruf benutzerdefinierter `@codegen`-Meta-Funktionen: Sobald eine Meta-Funktion die
geparste Spezifikation als `Map` entgegennehmen kann, kann sie daraus beliebige
Deklarationen erzeugen — Record-Typen aus einer Schematabelle, Intrinsics-Stubs
aus einer Syscall-Liste, Nachschlagetabellen aus einer Konfigurationsdatei.

```verum
const SPEC: Map<Text, Any> = @codegen("schemas/users.toml");
// SPEC["table"]   == Text("users")
// SPEC["columns"] == Array([Map{name=..., kind=...}, ...])
```

| TOML-Form           | `MetaValue`-Form                 |
|---------------------|----------------------------------|
| string              | `Text`                           |
| integer             | `Int`                            |
| float               | `Float`                          |
| boolean             | `Bool`                           |
| datetime (RFC 3339) | `Text` (Display-Form)            |
| array               | `Array<MetaValue>`               |
| table               | `Map<Text, MetaValue>`           |

Das Wurzeldokument **muss** eine Top-Level-Tabelle sein. Nackte Werte
(`name = "x"` ist eine Tabelle mit einem Schlüssel, aber `[42, 43]` als
gesamtes Dokument) werden mit einer klaren Diagnose abgewiesen.

Sowohl `load_toml` (Funktionsaufruf-Form) als auch `codegen` (Makroaufruf-Attributform)
lösen auf denselben Dispatcher auf; wählen Sie die an der Aufrufstelle besser lesbare Form.
Beide erben die Standard-`BuildAssets`-Sandbox: Absolute Pfade, `..`-Durchquerung und
Symlinks, die das Projektstammverzeichnis verlassen, schlagen fehl, bevor das Dateisystem
berührt wird.

### Asset-Abfragen {#asset-queries}

| Funktion                | Signatur                                             | Beschreibung                                |
|-------------------------|------------------------------------------------------|---------------------------------------------|
| `asset_exists(path)`    | `(Text) -> Bool`                                     | Wahr, falls die Datei existiert             | noch nicht aufrufbar |
| `asset_list_dir(path)`  | `(Text) -> List<Text>`                               | Verzeichniseinträge auflisten               | noch nicht aufrufbar |
| `asset_metadata(path)`  | `(Text) -> (UInt, UInt, Bool, Bool, Bool)`           | Größe, mtime ns, is_dir/file/symlink        | noch nicht aufrufbar |

Alle vier erfordern `using [BuildAssets]` in einer `meta fn`; die
Attributformen (`@embed`, `@include_str`) erben dieselbe
Sandbox automatisch.

### Sandbox-Garantien {#sandbox-guarantees}

- **Absolute Pfade abgewiesen.** `/etc/passwd` und Ähnliches scheitern
  an der Vorprüfung, bevor irgendein Dateisystem-Syscall ausgeführt wird.
- **Keine `..`-Durchquerung.** Ein Pfad, der `..` enthält, liefert
  `MetaError.Other("Path traversal …")`.
- **Keine Symlinks über die Stammgrenze hinweg.** Ein Symlink unterhalb des
  Projektstammverzeichnisses, der nach außerhalb auflöst, scheitert an derselben
  Vorprüfung.
- **Keine Expansion von Umgebungsvariablen.** Pfade werden als
  wörtliche quellenrelative Pfade behandelt.

## Versionsstempelung {#version-stamping}

:::caution{title="Noch nicht aufrufbar"}

`@version_stamp`, `@project_git_revision` und `@project_build_time_ms`
sind in der Builtin-Registry des Compilers implementiert, aber keine `@`-Schreibweise
erreicht sie: So wie dargestellt geschrieben, erzeugen sie die Warnung `E0410` und
werten zu `Unit` aus. Die gemessene Ausgabe steht im Hinweis am Anfang dieser Seite;
die beiden Hälften des WARUM sind jeweils ein `grep`:

```
grep -rn '"version_stamp"\|"project_git_revision"\|"project_build_time_ms"' crates/ --include='*.rs'
# drei Treffer, alle in verum_compiler/src/meta/builtins/project_info.rs
#   — die Implementierungen existieren

grep -c 'version_stamp\|project_git_revision\|project_build_time_ms' crates/verum_fast_parser/src/expr.rs
# 0 — und KNOWN_META_FUNCTIONS in jener Datei ist die Liste, die der PARSER
#     konsultiert, sodass keine `@`-Schreibweise die drei Implementierungen erreichen kann
```

Zwei Registries, und ein Name in der einen, aber nicht in der anderen, ist genau dieses
Fehlermuster. Betrachten Sie die Codeblöcke unten als die beabsichtigte Oberfläche.

:::

Kompilierzeit-Injektion von (Cog-Version, Git-Revision, Build-Zeit),
ohne den Build zu zwingen, Netzwerk- oder Umgebungsvariablenzugriffe
einzuschleusen. Der Pipeline-Treiber befüllt das zugrunde liegende
Datensubstrat (`ProjectInfoData.git_revision`,
`build_time_unix_ms`); die Builtins lesen es aus.

### `@version_stamp()` — kanonisches Tripel {#versionstamp-canonical-triple}

```verum
const STAMP: (Text, Text, UInt) = @version_stamp();
// (Cog-Version, Git-SHA-1, Build-Zeit in ms seit Unix-Epoche)
```

Das Tripel ist die kanonische Form. Jede Komponente besitzt einen
deterministischen Rückfallwert, sodass der generierte Bytecode identisch ist,
unabhängig davon, ob `git` im PATH liegt oder ob der Build im
reproduzierbaren Modus `--no-version-stamp` läuft:

| Komponente | Quelle | Rückfallwert |
|------------|--------|--------------|
| Version | Feld `version` in `Verum.toml` | das Feld selbst (Cogs MÜSSEN eine Version deklarieren) |
| Git-Revision | `git rev-parse HEAD` beim Pipeline-Start | leere Zeichenkette `""` |
| Build-Zeit ms | `SystemTime.now()` beim Pipeline-Start | `0` |

### `@project_git_revision()` — reiner SHA {#projectgitrevision-bare-sha}

```verum
const REV: Text = @project_git_revision();
```

Gibt nur den SHA-1 zurück (oder die leere Zeichenkette, wenn nicht verfügbar).
Nützlich für Log-Banner, HTTP-`User-Agent`, Panic-Handler-Spuren
— überall dort, wo nur die Revision benötigt wird und das Mitführen von
Version + Zeitstempel Rauschen wäre.

### `@project_build_time_ms()` — reiner Zeitstempel {#projectbuildtimems-bare-timestamp}

```verum
const BUILT_AT: UInt = @project_build_time_ms();
```

Gibt nur den Millisekunden-Zeitstempel zurück (oder `0`, wenn unterdrückt).

## Verwendung in Makros {#usage-in-macros}

Metafunktionen entfalten ihren größten Nutzen innerhalb von `meta fn`-Rümpfen,
wo sie mit `quote { ... }` zusammenwirken:

```verum
meta fn derive_display<T>() -> TokenStream {
    let name = @type_name<T>();
    let fields = @type_fields<T>();

    quote {
        implement Display for $T {
            fn fmt(&self, f: &mut Formatter) -> FmtResult {
                f.write(f"{$name} {{");
                $[for field in fields {
                    f.write(f"  {${field.name}}: {self.${field.name}}");
                }]
                f.write("}")
            }
        }
    }
}
```

## Zusammenfassung {#summary}

Die Spalte **Status** gibt die eigene Antwort des Compilers wieder, keinen Plan: Ein als
*abgewiesen* markierter Name wird beim Aufruf mit einer Diagnose zurückgewiesen, die ihn benennt.

| Funktion            | Rückgabe                 | Phase         | Status |
|---------------------|--------------------------|---------------|--------|
| `@const(e)`         | Wert von `e`             | Kompilierzeit | funktioniert |
| `@error(msg)`       | `!` (bricht ab)          | Kompilierzeit | funktioniert |
| `@warning(msg)`     | `()`                     | Kompilierzeit | funktioniert |
| `@stringify(t)`     | `Text`                   | Kompilierzeit | funktioniert |
| `@concat(a, b, …)`  | Literal                  | Kompilierzeit | funktioniert |
| `@cfg(cond)`        | `Bool`                   | Kompilierzeit | funktioniert |
| `@file()`           | `Text`                   | Kompilierzeit | liefert einen Modulnamen |
| `@line()`           | `Int`                    | Kompilierzeit | liefert 0 |
| `@column()`         | `Int`                    | Kompilierzeit | liefert 0 |
| `@module()`         | `Text`                   | Kompilierzeit | funktioniert |
| `@function()`       | `Text`                   | Kompilierzeit | funktioniert |
| `@abs(x)`           | `Int` oder `Float`       | Kompilierzeit | funktioniert |
| `@min(a, b)`        | `Int` oder `Float`       | Kompilierzeit | funktioniert |
| `@max(a, b)`        | `Int` oder `Float`       | Kompilierzeit | funktioniert |
| `@clamp(v, lo, hi)` | `Int` oder `Float`       | Kompilierzeit | funktioniert |
| `@pow(a, b)`        | `Int` oder `Float`       | Kompilierzeit | funktioniert |
| `@sqrt(x)` `@sin` `@cos` `@tan` `@log` `@exp` `@floor` `@ceil` `@round` | `Float` | Kompilierzeit | funktioniert |
| `@size_of(T)` / `@align_of(T)` | `Int` | Kompilierzeit | abgewiesen; Typeigenschaften verwenden |
| `@type_name<T>()`   | `Text`                   | Kompilierzeit | abgewiesen |
| `@type_of(e)`       | Typ                      | Kompilierzeit | abgewiesen |
| `@type_fields<T>()` | `List<FieldDescriptor>`  | Kompilierzeit | abgewiesen |
| `@fields_of<T>()`   | `List<Text>`             | Kompilierzeit | abgewiesen |
| `@variants_of<T>()` | `List<Text>`             | Kompilierzeit | abgewiesen |
| `@is_struct<T>()`   | `Bool`                   | Kompilierzeit | abgewiesen |
| `@is_enum<T>()`     | `Bool`                   | Kompilierzeit | abgewiesen |
| `@is_tuple<T>()`    | `Bool`                   | Kompilierzeit | abgewiesen |
| `@implements(T,P)`  | `Bool`                   | Kompilierzeit | abgewiesen |
| `@field_access<T>(e, f)` | Ausdruck            | Kompilierzeit | abgewiesen |
| `@embed(path)`      | `Bytes`                  | Kompilierzeit (BuildAssets) | noch nicht aufrufbar |
| `@embed_glob(pat)`  | `List<(Text, Bytes)>`    | Kompilierzeit (BuildAssets) | noch nicht aufrufbar |
| `@codegen(p)` / `load_toml(p)` | `Map<Text, Any>` | Kompilierzeit (BuildAssets) | noch nicht aufrufbar |
| `include_bytes(p)`  | `Bytes`                  | Kompilierzeit (BuildAssets, Meta-Funktion-Form) | noch nicht aufrufbar |
| `load_text(p)` / `include_str(p)` | `Text`     | Kompilierzeit (BuildAssets) | noch nicht aufrufbar |
| `asset_exists(p)`   | `Bool`                   | Kompilierzeit (BuildAssets) | noch nicht aufrufbar |
| `asset_list_dir(p)` | `List<Text>`             | Kompilierzeit (BuildAssets) | noch nicht aufrufbar |
| `asset_metadata(p)` | `(UInt, UInt, Bool, Bool, Bool)` | Kompilierzeit (BuildAssets) | noch nicht aufrufbar |
| `@version_stamp()`  | `(Text, Text, UInt)`     | Kompilierzeit (ProjectInfo) | noch nicht aufrufbar |
| `@project_git_revision()` | `Text`             | Kompilierzeit (ProjectInfo) | noch nicht aufrufbar |
| `@project_build_time_ms()` | `UInt`            | Kompilierzeit (ProjectInfo) | noch nicht aufrufbar |

## Siehe auch {#see-also}

- **[Attribute](/de/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr` usw.
- **[Metaprogrammierung](/de/docs/language/meta/overview)** — `meta fn`,
  `quote`, gestufte Makros.
- **[Eingebaute Funktionen](/de/docs/reference/builtins)** — Laufzeit-Gegenstücke
  (`print`, `assert`, `panic`).
- **[Typeigenschaften](/de/docs/language/type-properties)** — `T.name`,
  `T.size`, zur Laufzeit reflektierte Metadaten.