---
sidebar_position: 17
title: Modulsystem
description: "Wie Loader, Registry, ID-Allokatoren, Schlüsselwortregeln und Methodenauflösung über Verum-Kompilierungen hinweg zusammenarbeiten."
locale: "de"
canonicalId: "architecture/module-system"
canonicalSha256: "bd37b9d6deb31930"
slug: "/de/docs/architecture/module-system"
---

# Modulsystem {#module-system}

Das Modul-Subsystem ist die einzige Wahrheitsquelle für die Auflösung punktgetrennter
Pfade wie `core.mesh.xds.resources` in (a) eine konkrete Datei auf der Festplatte
und (b) eine stabile Menge exportierter Elemente, die für Importierende sichtbar sind. Drei
ineinandergreifende Invarianten müssen gelten, damit dies korrekt ist:

1. **Ein kanonischer Schlüssel pro Modul.** Eine gegebene Quelldatei muss
   nach der Kanonisierung über genau einen punktgetrennten Pfad adressierbar sein,
   unabhängig davon, welche Importform sie erreicht hat.
2. **Eine `ModuleId` pro Modul.** Selbst wenn mehrere Subsysteme
   unabhängig voneinander die Auflösung desselben Moduls anfordern, müssen alle
   auf dieselbe numerische `ModuleId` kommen.
3. **Eine `ModuleRegistry` pro Kompilierung.** Es kann mehrere
   *Sichten* auf die Registry geben (über `Shared<RwLock<…>>`-Handles),
   doch der Zustand dahinter muss ein einziger maßgeblicher Datensatz sein.

Die Verletzung einer der drei Invarianten erzeugt dieselbe Klasse von Symptomen:
`Conflicting export: 'X' already exported from ModuleId(Y)`-Warnungen,
bei denen derselbe Name und dieselbe Quelldatei zweimal unter
verschiedenen IDs erscheinen.

## Schnellstart {#quick-start}

Binden Sie `core.collections.map.Map` explizit per `mount` ein und führen Sie einen eigenständigen Wortzähler aus, der über Verums kanonische Modul-Registry aufgelöst wird:

```verum
/// Explicit `mount` resolution against `core/` without hidden wildcard imports.
mount core.collections.map.Map;

fn count_words(words: &List<Text>) -> Map<Text, Int> {
    let mut counts: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < words.len() {
        let w = &words[i];
        let prev: Int = match counts.get(w) {
            Maybe.Some(n) => *n,
            Maybe.None => 0,
        };
        let next: Int = prev + 1;
        counts.insert(w.clone(), next);
        i = i + 1;
    }
    counts
}

fn main() {
    let words: List<Text> = ["cog", "mount", "cog"];
    let counts = count_words(&words);
    let key = "cog";
    assert_eq(*counts.get(&key).unwrap(), 2);
    print(f"module-system count(cog) = {*counts.get(&key).unwrap()}");
}
```

## Die drei Subsysteme {#the-three-subsystems}

| Subsystem | Crate | Rolle |
|-----------|-------|-------|
| `ModuleLoader` | `verum_modules` | Findet `.vr`-Dateien auf der Festplatte, parst, cacht ASTs |
| `ModuleRegistry` | `verum_modules` | Besitzt geladene `ModuleInfo` + ID-Vergabe |
| `Session` | `verum_compiler` | Besitzt die maßgebliche Registry + ID-Allokatoren |

Jede Kompilierung ist an einer einzigen `Session` verankert. Jeder Loader und
jeder nachgelagerte Verbraucher (Typinferenz, VBC-Codegen, Verifikation)
liest über die Handles der Session.

## Kanonisierung — Sicherstellung von Invariante #1 {#canonicalisation-ensuring-invariant-1}

Dieselbe Datei kann unter zwei punktgetrennten Pfaden erscheinen:

- Die im Quelltext deklarierte *absolute* Form:
  `module core.mesh.xds.resources;`
- Die aus dem Dateisystem abgeleitete *relative* Form (das Root des Loaders
  ist `core/`, daher lautet der aus dem Dateisystem abgeleitete Schlüssel `mesh.xds.resources`).

Beide müssen auf denselben Schlüssel aufgelöst werden. Das Setzen von `cog_name` auf
`ModuleLoader` und `ModuleRegistry` erzwingt dies: Jeder Pfad, dessen
erstes Segment mit dem Cog-Namen übereinstimmt, wird kanonisiert, indem dieses
Segment entfernt wird. `CompilationPipeline::new_core` und
`CompilationPipeline::new` pinnen beide
`cog_name = "core"` in der sessionweiten Registry und auf jedem von der Session
abgeleiteten Loader, sodass jeder Loader dieselbe
Kanonisierungsregel sieht.

## Einheitliche ID-Vergabe — Sicherstellung der Invarianten #2 und #3 {#unified-id-allocation-ensuring-invariants-2-and-3}

Die Vergabe von `FileId` und `ModuleId` liegt zentral bei `Session`,
sodass unabhängige Loader niemals kollidierende IDs ausgeben:

- `Session` besitzt:
  - `next_file_id: Shared<AtomicU32>` — den maßgeblichen `FileId`-Allokator.
  - Das maßgebliche `ModuleRegistry`-Handle, das
    `ModuleRegistry::next_id: Shared<AtomicU32>` für die `ModuleId`-Vergabe besitzt.
- `ModuleLoader` führt separate `next_file_id`- und
  `next_module_id`-Zähler und akzeptiert geteilte Allokatoren über
  `set_file_id_allocator` und `set_module_id_allocator`.
- `Session::create_module_loader` verdrahtet beide geteilten Allokatoren in
  jeden von ihr erstellten Loader.
- `Session::module_id_allocator()` und `Session::file_id_allocator()`
  reichen die `Shared<AtomicU32>`-Handles an sekundäre Loader weiter,
  die anderswo erstellt werden (wie etwa den `lazy_resolver` von `CompilationPipeline::new`).

Die praktische Regel: **Jeder während einer Kompilierung erstellte `ModuleLoader`
muss über `session.create_module_loader()` konstruiert werden oder beide Allokatoren
explizit über die Setter anhängen**. Der isolierte Aufruf von `ModuleLoader::new(path)`
erzeugt private Zähler und verletzt Invariante #2.

## Eine Registry, kein Klon — Invariante #3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::module_registry` hat den Typ
`Shared<parking_lot::RwLock<ModuleRegistry>>` — denselben Handle-Typ,
den `Session` besitzt. `TypeChecker::set_module_registry` klont das
geteilte Handle (eine Erhöhung des Referenzzählers), statt die
Registry-Inhalte zu klonen, sodass über die Session nachgeladene (lazy-loaded) Module
für die Typprüfung sofort sichtbar sind, ohne dass Snapshot-Drift entsteht.

## Export-Deduplizierung — die andere Hälfte {#export-deduplication-the-other-half}

Wenn die Invarianten #1–#3 gelten, kann `ExportTable::add_export`
korrekt deduplizieren. Seine Regel:

- Gleicher Name + gleiche Art + gleiches `source_module` → No-op (Re-Export-Deduplizierung).
- Gleicher Name + ein `Module`, ein Nicht-`Module` → Nicht-Modul gewinnt
  (z. B. `public module panic;` + `public mount .panic.panic;`).
- Gleicher Name + `Type` vs. `Function` + **gleiches** `source_module` →
  eine *Varianten-vs.-Typ-Namensraumkollision* innerhalb eines Moduls.
  Gibt eine gezielte Diagnose aus:

  > Varianten-Konstruktor `Cluster` kollidiert mit dem im selben Modul
  > deklarierten `type Cluster` — Varianten werden in den Namensraum des
  > übergeordneten Moduls abgeflacht; benennen Sie die Variante oder den Typ um

- Andernfalls → **echter** Konflikt. Verschiedenes `source_module` bei
  gleichem Namen und gleicher Art bedeutet, dass zwei wirklich verschiedene Module beide
  denselben Namen exportieren; der Scope des Importierenden kann dies nicht eindeutig auflösen. Gibt aus:

  > widersprüchlicher Export: `Cluster` bereits als Typ aus
  > `ModuleId(N)` exportiert; beide Seiten lösen im importierenden
  > Scope auf denselben Namen auf — benennen Sie einen um oder begrenzen Sie einen hinter einem nicht-öffentlichen
  > Re-Export

:::caution{title="Was diese Regel nicht abdeckt"}

Lesen Sie den letzten Nebensatz wörtlich: *beide Seiten lösen im
**importierenden Scope** auf denselben Namen auf*. Der Konflikt wird ausgelöst, wenn ein Importierender
mehrdeutig wäre — nicht schon, wenn zwei Module lediglich denselben Namen deklarieren.

Geprüft an einer dreimoduligen Stdlib, bei der zwei Module jeweils
`public type S` deklarieren und ein drittes den nackten Namen verwendet, ohne eines von beiden
einzubinden (mount): Das Baking gibt **null** Diagnosen wegen widersprüchlicher Exporte aus und
läuft durch. Auf der Deklarationsebene erhebt nichts Einspruch.

Was stattdessen geschieht, spielt sich eine Schicht tiefer in der Typtabelle ab, und zwar
lautlos. Diese Tabelle schlüsselt Identität über das Paar *(einfacher Name, Art)* auf — ihre
eigene Konsistenzprüfung besagt, dass zwei Einträge mit gleichem Namen und gleicher
Art sich eine ID teilen müssen — sodass zwei gleichnamige Records dort kein Konflikt
sind, sondern ein zweimal registrierter Typ. Welche Deklaration überlebt, wurde
für unterschiedliche Hälften des Typs nach unterschiedlichen Regeln entschieden: die ID durch
die letzte Beanspruchung, das Feld-Layout durch die erste Registrierung. Ein Modul
konnte so seinen eigenen Konstruktor erhalten, der die Feldanzahl eines anderen Moduls ausgibt.

Zur Inspektion wiederholter Typnamen über Module der Standardbibliothek hinweg:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

Das Muster überspringt optionale Typ-Modifikatoren (`affine`, `linear`, `unique`,
`shared`) vor dem Typnamen, verlangt `is`, sodass Deklarationen assoziierter Protokolltypen
(`type Item;`) ausgeschlossen werden, und passt auf einen großgeschriebenen
Typ-Bezeichner.

Eine Kollision, deren beide Deklarationen keinen Feldnamen gemeinsam haben, schlägt laut
an der Emissionsstelle fehl, wo sich der Compiler weigert, einen unbekannten Feld-Offset zu raten.
Eine Kollision, die einen Feldnamen gemeinsam hat, ist die stille Teilmenge,
weil der Name im überlebenden Layout am falschen Index *vorhanden* ist.

:::

## Sichtbarkeit beim AST-Walk-Fallback {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` erzwingt `Visibility::Public` beim
Durchlaufen eines Modul-ASTs im Export-Tabellen-Fallback. Private Deklarationen bleiben
für Importierende unsichtbar, entsprechend der expliziten Exporttabelle, und verhindern,
dass transitive Referenzen auf private Typen in den Scope eines Importierenden
durchsickern.

## Zusammenfassung der Invarianten {#invariant-summary}

| Verhinderter Fehlermodus | Grundursache | Durchsetzungsmechanismus |
|---|---|---|
| `Conflicting export: 'X' from ModuleId(N)` über verschiedene IDs | Parallele ID-Allokatoren | Vereinheitlichte `Session`-Zähler |
| Dieselbe Datei zweimal registriert | Unkanonisiertes Cog-Präfix | `cog_name`-Stripping |
| `type not found: Y` beim Auflösen eines importierten `type X { Y }` | Sichtbarkeitsleck privater Typen | Öffentlicher (public-only) AST-Walk |
| Veraltete Modulmenge im Type-Checker nach Lazy-Load | Geklonte Registry-Snapshots | Geteiltes `RwLock<ModuleRegistry>`-Handle |

## Eindeutigkeit öffentlicher Typnamen — Varianten-Tabellen-Vertrag {#public-type-name-uniqueness-variant-table-contract}

Die Varianten-Konstruktortabelle, die jedes Pattern-Matching auf Summentypen trägt,
wird nach dem **einfachen Namen** indiziert, nicht nach dem qualifizierten Pfad. Zwei
`public type Foo is …`-Deklarationen, die in derselben Build-Konfiguration gleichzeitig aktiv sind,
registrieren beide ihre Varianten unter demselben `Foo`-Schlüssel;
die zweite Registrierung überschattet stillschweigend die Varianten der ersten,
was später als Laufzeit-Panic *„method `Foo.X` not found“* weit entfernt
vom Ort der Neudeklaration zutage tritt.

Eine Stdlib-weite Sperre (Ratchet) erzwingt Eindeutigkeit über ganz `core/`.
Die Prüfung ist `@cfg`-bewusst — Typen hinter einander ausschließenden
`@cfg(...)`-Attributen (`target_os`, `target_arch`, `runtime`) kollidieren
**nicht** und dürfen einen einfachen Namen teilen. Wenn parallele
Implementierungen über cfg-Varianten hinweg wirklich nötig sind, platzieren Sie jede
hinter ihrem eigenen `@cfg(...)` und verwenden Sie denselben einfachen Namen wieder.

Namensdisziplin in `core/`, wenn zwei Implementierungen getrennte
Typen unter demselben konzeptionellen Namen benötigen:

  * **Domänenpräfix** für die Implementierung, die lokaler /
    weniger kanonisch ist; die Implementierung mit größerer Reichweite behält den
    nackten Namen. Beispiel: Das anbieterübergreifende `core.database.common.error.DbError`
    behält `DbError`; das SQLite-native in
    `core.database.sqlite.native.l7_api.database` wird zu
    `SqliteApiDbError`.

  * **Anbieterpräfix** für Wire-Protokolle: `Pg…` (Postgres),
    `My…` (MySQL). Beispiel: `PgFrame` / `MyFrameError` /
    `MySimpleQueryResult`.

  * **Schichtpräfix** für SQLite-native Typen:
    `Sqlite…` für die High-Level-API-Oberfläche (z. B. `SqliteValue` —
    der Zellentyp), `SqliteApi…` für C-API-Oberflächen
    (z. B. `SqliteApiValue`, `SqliteApiDbError`),
    `SqliteStat…` für `sqlite3_stmt_status` / Zählerarten
    (z. B. `SqliteStatStmtKind`).

  * **Funktionales Suffix** für Markertypen: `…Mode` für
    Transaktionsmodus-Marker
    (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **Der kanonische Name** bleibt beim Typ mit der größeren Reichweite:
    `Frame` → `core.term.render.frame` (TUI-Rendering-Frame, zentral
    für Terminal-Layer 3); `core.database.postgres.wire.frame`
    wird zu `PgFrame`.

## Reservierte Schlüsselwörter und Parameternamen {#reserved-keywords-and-parameter-names}

In `grammar/verum.ebnf` sind nur **3 Kernschlüsselwörter** bedingungslos
in der gesamten Grammatik reserviert: `let`, `fn` und `is`.

In **Bindungs- und Parameterpositionen** (`let <name> = ...`, `fn f(<name>: T)`
und Pattern-Bindungen) weist der Parser (`verum_fast_parser::pattern`)
**insgesamt 54 Schlüsselwort-Tokens** zurück: die **3 reservierten Kernschlüsselwörter** (`let`, `fn`,
`is`) sowie **51 zusätzliche Schlüsselwörter**:

- **45 zusätzliche Tokens, die von `is_reserved_keyword_token` mit `E071` zurückgewiesen werden**:
  Kontrollfluss-Schlüsselwörter (`if`, `else`, `match`, `for`, `while`, `loop`,
  `return`, `break`, `continue`), Deklarations- und Modifikator-Schlüsselwörter (`type`,
  `mount`, `where`, `async`, `const`, `static`, `public`, `private`, `pub`,
  `unsafe`, `extern`, `ffi`, `defer`, `errdefer`, `try`, `throw`, `throws`,
  `finally`, `affine`, `linear`, `tensor`, `decreases`) sowie vom Lexer reservierte
  Wörter (`as`, `in`, `checked`, `cofix`, `coinductive`, `inductive`,
  `inject`, `lift`, `move`, `quote`, `typeof`, `unknown`, `view`, `with`).
  Die Verwendung eines dieser Wörter in einer Bindungsposition gibt eine gezielte Diagnose aus:

  > `'mount' is a reserved keyword and cannot be used as an identifier here — rename to \`mount_\` or similar`

- **6 Tokens mit fester nicht-bindender Bedeutung in Pattern-Position**:
  `mut`, `ref`, `true`, `false`, `self` und `Self`.

Die übrigen kontextuellen Schlüsselwörter (wie `module`, `protocol`, `implement`,
`meta`, `context`, `provide`, `using`, `spawn`, `select`, `await`, `stream`,
`set`, `gen`, `requires`, `ensures`, `invariant` und Proof-DSL-Schlüsselwörter) werden
als Bindungs- und Parameterbezeichner akzeptiert, sofern sie eindeutig sind. Siehe
**[Referenz → Schlüsselwörter](/de/docs/reference/keywords)** für die vollständige
Klassifizierung der Schlüsselwörter.

## Byte-String-Literale in Mustern {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` wird direkt unterstützt:
Der Lexer erzeugt `TokenKind::ByteString` und der Pattern-Parser verarbeitet es
in `parse_literal_pattern` sowie im Literal-oder-Bereichs-Dispatch.

## Auto-Deref von Smart-Pointern auf Zuweisungszielen {#smart-pointer-auto-deref-on-assignment-target}

Feldzuweisungen über Smart-Pointer-Empfänger (`g.val = 100` mit
`g: MutexGuard<Inner>`) folgen denselben Auto-Deref-Regeln wie Feldlesevorgänge.

Der Feld-Zweig von `assignment_target_type` (`crates/verum_types/src/infer/env.rs`)
durchläuft die Kette der assoziierten Typen `Deref.Target` über
`protocol_checker.try_find_associated_type(ty, "Target")`,
bis ein Typ mit dem angeforderten Feld erscheint (oder kein weiteres `Target`
definiert ist), begrenzt auf 8 Sprünge. Die `Deref`/`DerefMut`-Protokolldeklarationen
der Standardbibliothek sind die einzige Wahrheitsquelle — keine fest kodierte Liste von Smart-Pointern.
Ketten setzen sich natürlich zusammen: `Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Scoping von Typ-Parametern auf Protokoll-Methodenebene {#protocol-method-level-type-param-scoping}

Eine Protokolldeklaration wie

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
};
```

hat zwei Ebenen von Generics im Spiel, wenn ein `implement`-Block registriert wird:

- Parameter auf Impl-Ebene (z. B. `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- Parameter auf Methodenebene (`B`, `F` auf `map`)

Teilen die beiden Ebenen dieselbe Schreibweise (`F` ist ein häufiges Beispiel),
müssen drei Schutzmechanismen zusammenwirken, um sie strukturell getrennt zu halten:

1. **Zur Zeit der Protokollregistrierung** wird jedes Generic auf Methodenebene
   an eine frische `TypeVar` in einem dedizierten Scope gebunden. Ohne dies
   wird `fn map<B, F>` mit `Type::Named("B")` / `Type::Named("F")` abgesenkt
   statt mit `Type::Var(fresh)` — was sich dann nicht mehr von
   freistehenden gleichnamigen Referenzen im Impl-Scope unterscheiden lässt.

2. **`ProtocolMethod.type_param_names`** zeichnet die Liste der
   Generics auf Methodenebene auf. Dies wird auf Wire-Ebene der Protokolldefinition selbst
   nicht verwendet, aber bei jeder anschließenden Substitution auf der
   Signatur der Methode ausgelesen.

3. **`lookup_all_protocol_methods`** bereinigt Namen auf Methodenebene
   aus der `subst_map` auf Impl-Ebene, bevor `substitute_type_params` aufgerufen wird.
   Dies verhindert, dass eine über `Named` geschlüsselte Bindung auf Impl-Ebene
   eine über `Named` geschlüsselte Referenz auf Methodenebene mit derselben
   Schreibweise einfängt.

`generalize_ordered` wurde entsprechend gehärtet: Eine neue Variante
`generalize_with_vars` übernimmt die geordnete Liste von
`TypeVar`s direkt ohne namensbasierte Suche — für Fälle (wie
`register_impl_block`), in denen der Aufrufer bereits sowohl die `TypeVar`s auf
Impl-Ebene als auch auf Methodenebene besitzt und Garantien für die positionale
Ausrichtung wünscht.

### Neuordnung zur positionalen Ausrichtung {#positional-alignment-reordering}

Wenn ein `implement`-Block mehr Typparameter deklariert, als `for_type`
erwähnt, müssen die zusätzlichen Parameter NACH den Slots zur positionalen
Ausrichtung platziert werden. Beispiel:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Deklarationsreihenfolge: `[I, B, F]`.
- `for_type = MappedIter<I, F>` — nur 2 Slots.
- `receiver.args.len()` an jeder Aufrufstelle = 2.

Wird `scheme.vars` in Deklarationsreihenfolge gespeichert, bindet `bind_limit = 2`
`receiver.args[0]` an `I` und `receiver.args[1]` an `B` —
genau falsch: Der Slot von `F` wird übersprungen und `B` mit dem
Closure-Typ vergiftet. `Maybe<B>` erscheint dann bei `.next()`-Aufrufen als
`Maybe<fn(Int) -> Int>`, und Benutzercode schlägt mit dem irreführenden Fehler
„expected Int, found fn(Int) -> Int“ fehl.

Lösung: Partitionieren Sie zur Zeit der Schema-Bildung die TypeVars auf Impl-Ebene
danach, ob sie in `for_type.free_vars()` vorkommen:

1. **Erster Block** — Impl-TypeVars IN `for_type`, in Deklarationsreihenfolge.
   `receiver.args` binden hier positional.
2. **Zweiter Block** — Impl-TypeVars NICHT in `for_type`. Bleiben frei;
   werden während des eigentlichen Aufrufs aus Bounds / Unifikation inferiert.
3. **Dritter Block** — TypeVars auf Methodenebene (das eigene `<U>` der Methode).

`impl_var_count` speichert die Größe des ersten Blocks — sodass
`bind_limit = impl_var_count` mit `receiver.args.len()` übereinstimmt.
Angewandt sowohl im Inherent- als auch im Protocol-Zweig von
`register_impl_block_inner`.

Regressionsabdeckung:
`vcs/specs/L2-standard/iterator/impl_param_reorder.vr` — der
Reproduzierer `once_with(|| 5).map(|x| x*10).next()`.

## Smart-Pointer-Empfänger beim Aufruf von Protokollmethoden {#smart-pointer-receivers-calling-protocol-methods}

### Auto-Deref-Kaskade beim Eintritt in die Methodenauflösung {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` durchläuft die
`Deref.Target`-Kette des Empfängers (begrenzt auf 8 Sprünge), bevor die Methodensuche
ausgeführt wird. Die Kaskade hält an, sobald die aktuelle Ebene die
Methode selbst besitzt — sodass `mutex.lock()` weiterhin an `Mutex` bindet und nicht an das
innere `T`. Erzeugt ein Unwrap ein `Type::DynProtocol`
(inhärent unsized), wird der Empfänger in `&dyn ...` eingewickelt,
weil ein Dyn-Protokoll hinter einer Referenz leben muss, um als
gültiger Methodenempfänger zu dienen.

Der Helfer `type_or_dyn_has_method` beantwortet strukturell die Frage „besitzt
dieser Typ die Methode hier?“, ohne irgendeinen Smart-Pointer-Typ gesondert zu behandeln —
er fragt die Tabelle der inhärenten Methoden, die Menge der Protokoll-Implementierungen
und (für Dyn-Protokolle) die Protokolldeklarationen ab. Keine fest kodierte Liste für
`Heap`/`Shared`/`MutexGuard`: Die Deklarationen der assoziierten Typen `Deref.Target`
der Standardbibliothek steuern die Kaskade vollständig.

### Methodensuche für Dyn-Protokolle {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` behandelt nun
`Type::DynProtocol { bounds }` als erstklassigen Empfänger: Ist
keine konkrete Implementierung registriert (wie es bei einem nackten `dyn` immer
der Fall ist), werden Methodensignaturen direkt aus dem `ProtocolDecl.methods` jedes
gebundenen Protokolls geliefert. Dies spiegelt wider, wie
`(&dyn Protocol).method(...)` schon immer dispatcht hat; der
Dyn-Protokoll-Typ ist nun ein vollwertiger Bürger im Suchpfad.

### Diagnose-Fallback {#diagnostic-fallback}

Der direkte `Heap<dyn P>.method()`-Dispatch ist vollständig über
die Kaskade + Nach-Kaskaden-Auflösung (unten) verdrahtet. Der verbleibende
`MethodNotFound`-Hinweis bleibt als Sicherheitsnetz bestehen: Wenn eine vorgelagerte
Bedingung verhindert, dass sich die Kaskade an einer bestimmten Aufrufstelle fortpflanzt,
erhält der Benutzer einen Verweis auf den Workaround mit expliziter Dereferenzierung
statt eines wortkargen „no method named …“:

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

Unter normalen Bedingungen wird diese Diagnose für
`Heap<dyn P>` / `Shared<dyn P>` nicht mehr ausgelöst; ihr Auftreten in der Ausgabe
weist auf einen Bug in der Kaskade hin und sollte gemeldet werden.

### Nach-Kaskaden-Auflösung für Dyn-Protokolle {#post-cascade-dyn-protocol-resolution}

Die Kaskade landet bei `Heap<dyn P>` / `Shared<dyn P>` auf `&dyn P`,
aber der **frühe** `DynProtocol`-Zweig (der auf nackte `DynProtocol`-Empfänger passt)
läuft vor der Kaskade, sodass eingewickelte Formen ihn sonst verfehlen würden. Eine
**Nach-Kaskaden**-Auflösung spiegelt den frühen Zweig wider:

1. Eine Referenzschicht (`&T`, `&checked T`, `&unsafe T`,
   `Ownership<T>`) von `recv_ty` abschälen.
2. Ist der geschälte Typ `Type::DynProtocol { bounds, .. }`,
   über `bounds` iterieren und die Methode aus
   `protocol_checker.get_method_type(protocol_name, method)` bedienen.
3. Argumente typprüfen und den Methodentyp des Protokolls zurückgeben.

Zusammen mit der Kaskade schließt dies die vollständige Kette:

```
Heap<dyn Tracer>       (Empfänger)
  ↓ Deref.Target       (Stdlib-Protokoll)
dyn Tracer             (unsized — Kaskade wickelt ein)
  ↓ in & einwickeln
&dyn Tracer            (Kaskaden-Ausgang)
  ↓ Referenz abschälen
dyn Tracer             (Nach-Kaskade)
  ↓ protocol_checker
Tracer.start_span      ✔ aufgelöst
```

`type_or_dyn_has_method` schält ebenfalls eine Referenzschicht ab, sodass
die Abbruchbedingung der Kaskade mit dem Nach-Kaskaden-Resolver übereinstimmt:
Besitzt `&dyn P` die Methode bereits, hält die Kaskade an,
statt fruchtlos weitere Targets abzulaufen.

Regressionsabdeckung:
`vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr` deckt
alle drei Formen ab — `Heap<dyn P>`, `Shared<dyn P>` und direktes
`&dyn P`.
