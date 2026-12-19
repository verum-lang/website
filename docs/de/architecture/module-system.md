---
title: Modulsystem
description: Wie Loader, Registry und ID-Allokatoren zusammenwirken
locale: "de"
canonicalId: "architecture/module-system"
canonicalSha256: "882a7b2788debb5b"
slug: "/de/docs/architecture/module-system"
---

# Modulsystem {#module-system}

Das Modul-Subsystem ist die einzige Quelle der Wahrheit für die Auflösung
punktgetrennter Pfade wie `core.mesh.xds.resources` in (a) eine konkrete Datei
auf der Festplatte und (b) eine stabile Menge exportierter Elemente, die für
Importierende sichtbar sind. Dafür müssen drei ineinandergreifende Invarianten
gelten:

1. **Ein kanonischer Schlüssel pro Modul.** Eine gegebene Quelldatei muss nach
   der Kanonisierung über genau einen punktgetrennten Pfad adressierbar sein,
   unabhängig davon, über welche Importform sie erreicht wurde.
2. **Eine `ModuleId` pro Modul.** Selbst wenn mehrere Subsysteme unabhängig
   voneinander die Auflösung desselben Moduls anfordern, müssen sich alle auf
   dieselbe numerische `ModuleId` einigen.
3. **Eine `ModuleRegistry` pro Kompilierung.** Es kann mehrere *Sichten* auf
   die Registry geben (über `Shared<RwLock<…>>`-Handles), aber der Zustand
   dahinter muss ein einziger maßgeblicher Datensatz sein.

Die Verletzung einer der drei Invarianten erzeugt dieselbe Klasse von
Symptomen: Warnungen vom Typ
`Conflicting export: 'X' already exported from ModuleId(Y)`, bei denen derselbe
Name und dieselbe Quelldatei zweimal unter verschiedenen IDs erscheinen.

## Die drei Subsysteme {#the-three-subsystems}

| Subsystem | Crate | Rolle |
|-----------|-------|-------|
| `ModuleLoader` | `verum_modules` | Findet `.vr`-Dateien auf der Festplatte, parst, cacht ASTs |
| `ModuleRegistry` | `verum_modules` | Besitzt geladene `ModuleInfo` + ID-Vergabe |
| `Session` | `verum_compiler` | Besitzt die maßgebliche Registry + ID-Allokatoren |

Jede Kompilierung ist an einer einzigen `Session` verankert. Jeder Loader und
jeder nachgelagerte Konsument (Typinferenz, VBC-Codegen, Verifikation) liest
über die Handles der Session.

## Kanonisierung — Sicherstellung von Invariante Nr. 1 {#canonicalisation-ensuring-invariant-1}

Dieselbe Datei kann unter zwei punktgetrennten Pfaden erscheinen:

- Die im Quelltext deklarierte *absolute* Form:
  `module core.mesh.xds.resources;`
- Die aus dem Dateisystem abgeleitete *relative* Form (das Root-Verzeichnis des
  Loaders ist `core/`, daher lautet der aus dem Dateisystem abgeleitete
  Schlüssel `mesh.xds.resources`).

Beide müssen auf denselben Schlüssel aufgelöst werden. Genau das bewirkt
`cog_name` auf `ModuleLoader` und `ModuleRegistry`: Wenn gesetzt, wird jeder
Pfad, dessen erstes Segment dem Cog-Namen entspricht, durch Entfernen dieses
Segments kanonisiert. Sowohl `Pipeline::new_core` als auch `Pipeline::new`
setzen `cog_name = "core"` auf der Session-weiten Registry und auf jedem von der
Session abgeleiteten Loader fest.

Wenn gesetzt, kanonisieren sowohl der Loader als auch die Session-weite
Registry Pfade, deren erstes Segment zum Cog-Namen passt, indem sie dieses
Segment entfernen. `Pipeline::new_core` und `Pipeline::new` pinnen jeweils
`core` als Cog-Namen der Session, sodass jeder von der Session abgeleitete
Loader dieselbe Kanonisierungsregel sieht.

## Einheitliche ID-Vergabe — Sicherstellung der Invarianten Nr. 2 und Nr. 3 {#unified-id-allocation-ensuring-invariants-2-and-3}

Vor der Vereinheitlichung vergaben drei monotone Zähler unabhängig voneinander
`ModuleId`-Werte:

- `Session::next_file_id` (ein `FileId`-Zähler, der in einigen Pfaden *auch*
  für `ModuleId`s verwendet wurde)
- `ModuleRegistry::next_id`
- `ModuleLoader::next_file_id` (dasselbe Feld diente sowohl als `FileId`- als
  *auch* als `ModuleId`-Allokator – ein separater Fehler)

Da die drei Zähler unabhängig liefen, konnte eine von einem Zähler vergebene
`ModuleId` leicht mit einer bereits von einem anderen verwendeten `ModuleId`
kollidieren. Die Lösung:

- `Session` besitzt:
  - `next_file_id: Shared<AtomicU32>` – der maßgebliche `FileId`-Allokator.
  - Indirekt den Allokator `ModuleRegistry::next_id: Shared<AtomicU32>` (da
    `Session` das Registry-Handle besitzt).
- `ModuleLoader` besitzt `set_file_id_allocator` und `set_module_id_allocator`
  – beide optional; wenn sie angehängt sind, verwendet der Loader den
  gemeinsamen Zähler statt seines lokalen.
- `Session::create_module_loader` verdrahtet beide Allokatoren in jeden von
  ihr erzeugten Loader.
- `Session::module_id_allocator()` und `Session::file_id_allocator()` geben die
  `Shared<AtomicU32>`-Handles an anderswo erzeugte sekundäre Loader weiter
  (z. B. `lazy_resolver` von `Pipeline::new`).
- `ModuleLoader::next_file_id` wird in zwei Felder aufgeteilt: `next_file_id`
  (`FileId`) und `next_module_id` (`ModuleId`). Die Vermischung war ein Fehler.

Die praktische Regel: **Jeder während einer Kompilierung erzeugte
`ModuleLoader` muss über `session.create_module_loader()` konstruiert werden
ODER beide Allokatoren müssen manuell über die Setter angehängt werden**.
Loader, die dies mit `ModuleLoader::new(path)` allein umgehen, erhalten ihre
eigenen privaten Zähler und brechen Invariante Nr. 2.

## Eine Registry, kein Klon — Invariante Nr. 3 {#one-registry-not-a-clone-invariant-3}

`TypeChecker::set_module_registry` klonte früher mit `.read().clone()` den
Inhalt der Session-Registry in ein zweites `Shared<ModuleRegistry>`. Die beiden
Kopien drifteten auseinander: Nachgeladene Module landeten in der Registry der
Session, während der lokale Schnappschuss des Typprüfers seinen veralteten
Zustand behielt.

Das Feld `TypeChecker::module_registry` hat nun den Typ
`Shared<parking_lot::RwLock<ModuleRegistry>>` – denselben Typ und dasselbe
Handle, das `Session` besitzt. `set_module_registry` klont nur noch das Handle
(eine Erhöhung des Referenzzählers), nicht den Inhalt. Sowohl
`self.module_registry` als auch `self.session_registry` zeigen jetzt auf die
einzige maßgebliche Registry.

## Export-Deduplizierung — die andere Hälfte {#export-deduplication-the-other-half}

Wenn die Invarianten Nr. 1–3 gelten, kann `ExportTable::add_export` korrekt
deduplizieren. Seine Regel:

- Gleicher Name + gleiche Art + gleiches `source_module` → keine Aktion
  (Re-Export-Deduplizierung).
- Gleicher Name + ein `Module`, ein Nicht-`Module` → Nicht-Modul gewinnt
  (z. B. `public module panic;` + `public mount .panic.panic;`).
- Gleicher Name + `Type` vs. `Function` + **gleiches** `source_module` → eine
  *Variante-vs.-Typ-Namensraumkollision* innerhalb eines Moduls. Gibt eine
  gezielte Diagnose aus:

  > variant constructor `Cluster` clashes with the `type Cluster`
  > declared in the same module — variants flatten into the
  > parent module's namespace; rename the variant or the type

- Andernfalls → **echter** Konflikt. Unterschiedliches `source_module` bei
  gleichem Namen und gleicher Art bedeutet, dass zwei wirklich verschiedene
  Module denselben Namen exportieren; der Scope des Importierenden kann dies
  nicht eindeutig auflösen. Gibt aus:

  > conflicting export: `Cluster` already exported as type from
  > `ModuleId(N)`; both sides resolve to the same name in the
  > importing scope — rename one or scope one behind a non-public
  > re-export

:::caution{title="Was diese Regel nicht abdeckt"}

Lesen Sie die letzte Klausel wörtlich: *beide Seiten lösen im
**importierenden Scope** auf denselben Namen auf*. Der Konflikt wird ausgelöst,
wenn ein Importierender mehrdeutig wäre – nicht, wenn zwei Module bloß
denselben Namen deklarieren.

Geprüft an einer dreimoduligen Stdlib, in der zwei Module jeweils
`public type S` deklarieren und ein drittes den nackten Namen verwendet, ohne
eines von beiden zu mounten: Der Bake gibt **null**
Conflicting-Export-Diagnosen aus und läuft durch. Auf der Deklarationsebene
widerspricht nichts.

Was stattdessen geschieht, spielt sich eine Ebene tiefer in der Typtabelle ab,
und zwar lautlos. Diese Tabelle schlüsselt Identität über das Paar *(einfacher
Name, Art)* – ihre eigene Konsistenzprüfung besagt, dass zwei Einträge mit
demselben Namen und derselben Art eine gemeinsame ID teilen müssen –, sodass
zwei gleichnamige Records dort kein Konflikt sind, sondern ein doppelt
registrierter Typ. Welche Deklaration überlebt, wurde für die beiden Hälften
des Typs nach unterschiedlichen Regeln entschieden: die ID durch den letzten
Anspruch, das Feld-Layout durch die erste Registrierung. Ein Modul konnte so
seinen eigenen Konstruktor mit der Feldanzahl eines anderen Moduls ausgeben.

Um wiederholte Typnamen über die Module der Standardbibliothek hinweg zu
untersuchen:

```
python3 -c "
import re,pathlib,collections
D=re.compile(r'^\s*(?:public\s+)?type\s+(?:(?:affine|linear|unique|shared)\s+)*([A-Z]\w*)\s*(?:<[^>]*>)?\s+is\b',re.M)
n=collections.Counter(m.group(1) for f in pathlib.Path('core').rglob('*.vr') for m in D.finditer(f.read_text(errors='replace')))
d={k:v for k,v in n.items() if v>1}
print(len(d),'names,',sum(d.values()),'definitions')
"
```

Drei Dinge an diesem Muster sind tragend, und jedes führte zuvor zu einer
falschen Zahl. `type affine SqliteTxScope` setzt einen MODIFIKATOR zwischen das
Schlüsselwort und den Namen, sodass ein Muster, das einfach das nächste Wort
nimmt, `affine` 41-mal zählt. Die Forderung nach `is` schließt `type Item;` aus
– einen assoziierten Typ innerhalb eines Protokolls, keine Definition –, der die
Liste sonst mit 326 Treffern anführt. Und die Beschränkung auf einen großen
Anfangsbuchstaben hält kleingeschriebene Modifikatoren vollständig heraus.

Dies ist also eher der Normalfall als ein Randfall. Eine Kollision, deren beide
Deklarationen keinen Feldnamen gemeinsam haben, schlägt an der Emissionsstelle
laut fehl – `FIELD-GUESS-HARD-1` weigert sich, einen Offset zu raten. Eine
Kollision mit gemeinsamem Feldnamen bildet die stille Teilmenge, weil der Name
im überlebenden Layout *vorhanden* ist, jedoch am falschen Index.

:::

## Sichtbarkeit beim AST-Walk-Fallback {#privacy-at-ast-walk-fallback}

`find_type_declaration_in_module` durchlief früher den Modul-AST allein nach
Namensübereinstimmung und ignorierte die Sichtbarkeit. Private Typen sickerten
daher zu Importierenden durch, deren Exporttabelle das Element verpasste, und
der Importierende versuchte dann, die transitiven Typabhängigkeiten des
privaten Typs gegen seinen eigenen (falschen) Scope aufzulösen – was zu
irreführenden Fehlern der Art „type not found: X“ führte.

Die Prüfung respektiert nun `Visibility::Public`: Private Deklarationen sind
für Importierende unsichtbar, passend zur expliziten Exporttabelle.

## Fehlerbilder, die nicht mehr auftreten {#failure-modes-we-no-longer-see}

| Beobachtetes Symptom | Ursache | Behoben durch |
|----------------------|---------|---------------|
| `Conflicting export: 'X' from ModuleId(N)` (mehrere verschiedene N) | Parallele ID-Allokatoren | Vereinheitlichter Zähler |
| Dieselbe Datei zweimal registriert | Fehlgeschlagene Pfadkanonisierung | Entfernen von `cog_name` |
| `type not found: Y` beim Auflösen eines importierten `type X { Y }` | Leck privater Typen | AST-Walk nur über `public` |
| Typprüfer sieht veraltete Modulmenge nach Lazy-Load | Auseinanderdriften geklonter Registries | Gemeinsamer Handle ohne Duplikat |

## Eindeutigkeit öffentlicher Typnamen — Vertrag der Variantentabelle {#public-type-name-uniqueness-variant-table-contract}

Die Variantenkonstruktor-Tabelle, die jedem Pattern-Match auf Summentypen
zugrunde liegt, ist nach dem **einfachen Namen** geschlüsselt, nicht nach dem
qualifizierten Pfad. Zwei in derselben Build-Konfiguration gleichzeitig aktive
`public type Foo is …`-Deklarationen registrieren beide ihre Varianten unter
demselben Schlüssel `Foo`; die zweite Registrierung überschattet still die
Varianten der ersten, was später als Laufzeit-Panic *„method `Foo.X` not
found“* weit entfernt von der Neudeklarationsstelle zutage tritt.

Eine Stdlib-weite Sperre erzwingt Eindeutigkeit über ganz `core/` hinweg. Die
Prüfung ist `@cfg`-bewusst – Typen hinter einander ausschließenden
`@cfg(...)`-Attributen (`target_os`, `target_arch`, `runtime`) kollidieren
**nicht** und dürfen denselben einfachen Namen teilen. Wenn parallele
Implementierungen über verschiedene `cfg`-Varianten hinweg wirklich nötig sind,
platzieren Sie jede hinter ihrem eigenen `@cfg(...)` und verwenden Sie denselben
einfachen Namen wieder.

Namensdisziplin in `core/`, wenn zwei Implementierungen unterschiedliche Typen
unter demselben konzeptionellen Namen benötigen:

  * **Domänenpräfix** für die lokalere / weniger kanonische Implementierung; die
    Implementierung mit breiterer Reichweite behält den nackten Namen. Beispiel:
    Das anbieterübergreifende `core.database.common.error.DbError` behält
    `DbError`; das SQLite-native in `core.database.sqlite.native.l7_api.database`
    wird zu `SqliteApiDbError`.

  * **Anbieterpräfix** für Wire-Protokolle: `Pg…` (Postgres), `My…` (MySQL).
    Beispiel: `PgFrame` / `MyFrameError` / `MySimpleQueryResult`.

  * **Schichtpräfix** für SQLite-native Typen:
    `Sqlite…` für die High-Level-API-Oberfläche (z. B. `SqliteValue` – der
    Zelltyp), `SqliteApi…` für C-API-Oberflächen (z. B. `SqliteApiValue`,
    `SqliteApiDbError`), `SqliteStat…` für `sqlite3_stmt_status` / Zählerarten
    (z. B. `SqliteStatStmtKind`).

  * **Funktionales Suffix** für Markertypen: `…Mode` für Transaktionsmodus-Marker
    (`SessionMode`, `TransactionMode`, `StatementMode`).

  * **Kanonischer Name** bleibt beim Typ mit größerer Reichweite:
    `Frame` → `core.term.render.frame` (TUI-Rendering-Frame, zentral für
    Terminal-Schicht 3); `core.database.postgres.wire.frame` wird zu `PgFrame`.

## Reservierte Schlüsselwörter und Parameternamen {#reserved-keywords-and-parameter-names}

Vorher: Die Verwendung eines Schlüsselworts als Parametername (`fn f(mount: Text)`,
`fn f(fn: Int)`) erzeugte einen generischen Parse-Fehler `expected pattern`.

Nun besitzt der Parser-Lexer eine zentrale Prüfung
`is_reserved_keyword_token`; jedes Schlüsselwort, das an einer Stelle
erscheint, an der ein Bezeichner erforderlich ist, gibt aus:

> 'mount' cannot be used as an identifier here — rename to
> `mount_` or similar

Verum reserviert nur DREI Wörter vollständig: `let`, `fn`, `is`
(grammar/verum.ebnf, „Reserved“). Alles andere – `type`, `match`, `mount`,
`where`, Kontrollflusswörter und der Rest des 109-Wörter-Verzeichnisses – ist
KONTEXTUELL: ein Schlüsselwort dort, wo die Grammatik es erwartet, ein gewöhnlicher
Bezeichner anderswo. Die Bezeichnerpositions-Prüfung des Parsers lehnt ein
kontextuelles Schlüsselwort nur an Positionen ab, an denen eine Akzeptanz
mehrdeutig wäre – genau das meldet die obige Diagnose.

## Byte-String-Literale in Mustern {#byte-string-literals-in-patterns}

`match buf { b"GET" => ..., b"POST" => ... }` – brach zuvor im Muster-Parser
mit `expected pattern` ab. Der Lexer erzeugte bereits `TokenKind::ByteString`;
der Parser akzeptiert es nun in `parse_literal_pattern` und im
Literal-oder-Bereich-Dispatch.

## Auto-Deref für Smart-Pointer auf Zuweisungszielen {#smart-pointer-auto-deref-on-assignment-target}

`g.val = 100` mit `g: MutexGuard<Inner>` schlug früher mit „field 'val' not
found in type 'MutexGuard'“ fehl. Feldzugriffe im Lesemodus
(`let x: Int = g.val`) dereferenzierten Smart-Pointer-Receiver bereits; der
Zuweisungsmodus tat dies nicht.

Der `Field`-Zweig von `check_expr_assignment_target` durchläuft nun die
`Deref::Target`-Kette über `protocol_checker.try_find_associated_type(ty, "Target")`,
bis ein Typ mit dem angeforderten Feld erscheint (oder kein weiteres `Target`
definiert ist). Begrenzt auf 8 Sprünge. Die `Deref`/`DerefMut`-Protokolldeklarationen
der Standardbibliothek sind die einzige Quelle der Wahrheit – keine
hartkodierte Liste von Smart-Pointern. Ketten setzen sich natürlich zusammen:
`Shared<Mutex<T>>` → `Mutex<T>` → `T`.

## Scoping von Typ-Parametern auf Methodenebene in Protokollen {#protocol-method-level-type-param-scoping}

Eine Protokolldeklaration wie

```verum
type Iterator is protocol {
    fn map<B, F: fn(Self.Item) -> B>(self, f: F) -> MappedIter<Self, F>;
    ...
}
```

hat bei der Registrierung eines Impl zwei Schichten von Generics im Spiel:

- Impl-Ebenen-Parameter (z. B. `implement<T, F: fn() -> T> Iterator for OnceWith<T, F>`)
- Methodenebenen-Parameter (`B`, `F` auf `map`)

Teilen sich die beiden Schichten dieselbe Schreibweise (`F` ist ein häufiges
Beispiel), müssen drei Schutzmaßnahmen zusammenwirken, um sie strukturell
getrennt zu halten:

1. **Zur Zeit der Protokollregistrierung** wird jedes Generic auf Methodenebene
   in einem eigenen Scope an eine frische `TypeVar` gebunden. Ohne dies senkt
   sich `fn map<B, F>` mit `Type::Named("B")` / `Type::Named("F")` statt
   `Type::Var(fresh)` ab – was sich dann nicht mehr von freistehenden
   gleichnamigen Referenzen im Impl-Scope unterscheiden lässt.

2. **`ProtocolMethod.type_param_names`** zeichnet die Liste der
   Generics-Namen auf Methodenebene auf. Dies wird auf der Wire-Ebene der
   Protokolldefinition selbst nicht verwendet, aber bei jeder nachfolgenden
   Substitution auf der Signatur der Methode gelesen.

3. **`lookup_all_protocol_methods`** entfernt Namen auf Methodenebene aus der
   `subst_map` auf Impl-Ebene, bevor `substitute_type_params` aufgerufen wird.
   Dies verhindert, dass eine `Named`-geschlüsselte Bindung auf Impl-Ebene eine
   `Named`-geschlüsselte Referenz gleicher Schreibweise auf Methodenebene
   einfängt.

`generalize_ordered` wurde entsprechend gehärtet: Eine neue Variante
`generalize_with_vars` übernimmt die geordnete Liste von `TypeVar`s direkt,
ohne namensbasiertes Nachschlagen, für Fälle (wie `register_impl_block`), in
denen der Aufrufer bereits sowohl die `TypeVar`s der Impl- als auch der
Methodenebene besitzt und Garantien zur positionalen Ausrichtung benötigt.

### Umordnung für positionale Ausrichtung {#positional-alignment-reordering}

Wenn ein Impl mehr Typparameter deklariert, als der `for_type` erwähnt, müssen
die zusätzlichen NACH den Slots für die positionale Ausrichtung platziert
werden. Beispiel:

```verum
implement<I: Iterator, B, F: fn(I.Item) -> B> Iterator for MappedIter<I, F>
```

- Deklarationsreihenfolge: `[I, B, F]`.
- `for_type = MappedIter<I, F>` – nur 2 Slots.
- `receiver.args.len()` an jeder Aufrufstelle = 2.

Wird `scheme.vars` in Deklarationsreihenfolge gespeichert, bindet
`bind_limit = 2` `receiver.args[0]` an `I` und `receiver.args[1]` an `B` – genau
falsch: der Slot von `F` wird übersprungen und `B` wird mit dem Closure-Typ
vergiftet. `Maybe<B>` erscheint dann bei `.next()`-Aufrufen als
`Maybe<fn(Int) -> Int>`, und Benutzercode schlägt mit dem irreführenden Fehler
„expected Int, found fn(Int) -> Int“ fehl.

Lösung: Partitionieren Sie zur Zeit der Schema-Bildung die `TypeVar`s auf
Impl-Ebene danach, ob sie in `for_type.free_vars()` vorkommen:

1. **Erster Block** – Impl-`TypeVar`s IN `for_type`, in Deklarationsreihenfolge.
   `receiver.args` binden hier positional.
2. **Zweiter Block** – Impl-`TypeVar`s NICHT in `for_type`. Bleiben frei;
   werden während des tatsächlichen Aufrufs aus Bounds / Unifikation inferiert.
3. **Dritter Block** – Methodenebenen-`TypeVar`s (das eigene `<U>` der Methode).

`impl_var_count` speichert die Größe des ersten Blocks – sodass
`bind_limit = impl_var_count` zu `receiver.args.len()` passt. Angewendet sowohl
im `Inherent`- als auch im `Protocol`-Zweig von `register_impl_block_inner`.

Regressionsabdeckung: `vcs/specs/L2-standard/iterator/impl_param_reorder.vr` –
der Reproduzierer `once_with(|| 5).map(|x| x*10).next()`.

## Smart-Pointer-Receiver beim Aufruf von Protokollmethoden {#smart-pointer-receivers-calling-protocol-methods}

### Auto-Deref-Kaskade beim Einstieg in die Methodenauflösung {#auto-deref-cascade-at-method-resolution-entry}

`infer_method_call_inner_impl` durchläuft nun die `Deref::Target`-Kette des
Receivers (begrenzt auf 8 Sprünge), bevor die Methodensuche ausgeführt wird.
Die Kaskade stoppt, sobald die aktuelle Ebene die Methode besitzt – sodass
`mutex.lock()` weiterhin an `Mutex` bindet, nicht an das innere `T`. Erzeugt ein
Auspacken ein `Type::DynProtocol` (inhärent unsized), wird der Receiver in
`&dyn ...` eingewickelt, da ein Dyn-Protokoll hinter einer Referenz leben muss,
um als gültiger Methoden-Receiver zu dienen.

Der Helfer `type_or_dyn_has_method` beantwortet strukturell „besitzt dieser Typ
die Methode hier?“ ohne Sonderbehandlung irgendeines Smart-Pointer-Typs – er
fragt die Tabelle der inhärenten Methoden, die Menge der Protokoll-Impls und
(für Dyn-Protokolle) die Protokolldeklarationen ab. Keine hartkodierte
Heap-/Shared-/MutexGuard-Liste: Allein die assoziierten Typdeklarationen
`Deref::Target` der Standardbibliothek steuern die Kaskade.

### Methoden-Nachschlagen für Dyn-Protokolle {#dyn-protocol-method-lookup}

`ProtocolChecker::lookup_all_protocol_methods` behandelt nun
`Type::DynProtocol { bounds }` als erstklassigen Receiver: Wenn keine konkrete
Impl registriert ist (wie es bei einem nackten `dyn` immer der Fall ist),
werden Methodensignaturen direkt aus `ProtocolDecl.methods` jedes gebundenen
Protokolls geliefert. Dies spiegelt wider, wie `(&dyn Protocol).method(...)`
schon immer dispatchet hat; der Dyn-Protokoll-Typ ist nun ein erstklassiger
Bürger im Nachschlagpfad.

### Diagnostischer Fallback {#diagnostic-fallback}

Direkter `Heap<dyn P>.method()`-Dispatch ist vollständig über die Kaskade +
Post-Kaskaden-Auflösung (unten) verdrahtet. Der verbleibende
`MethodNotFound`-Hinweis bleibt als Sicherheitsnetz bestehen: Wenn eine
vorgelagerte Bedingung verhindert, dass sich die Kaskade an einer bestimmten
Aufrufstelle fortsetzt, erhält der Benutzer einen Hinweis auf den
Workaround mit expliziter Dereferenzierung statt eines wortkargen
„no method named …“:

```
error<E400>: no method named `start_span` found for type
             `Heap<dyn Tracer>`
  help: try `(&*receiver).start_span(...)` to call `start_span`
        on `dyn Tracer` directly — the auto-deref cascade should
        have reached it but did not on this call site
```

Unter normalen Bedingungen feuert diese Diagnose für `Heap<dyn P>` /
`Shared<dyn P>` nicht mehr; ihr Erscheinen in der Ausgabe weist auf einen Fehler
in der Kaskade hin und sollte gemeldet werden.

### Post-Kaskaden-Auflösung für Dyn-Protokolle {#post-cascade-dyn-protocol-resolution}

Die Kaskade landet bei `Heap<dyn P>` / `Shared<dyn P>` auf `&dyn P`, aber der
**frühe** `DynProtocol`-Zweig (der auf nackte `DynProtocol`-Receiver passt)
läuft vor der Kaskade, sodass eingewickelte Formen ihn sonst verpassen würden.
Eine **Post-Kaskaden**-Auflösung spiegelt den frühen Zweig:

1. Eine Referenzschicht (`&T`, `&checked T`, `&unsafe T`, `Ownership<T>`) von
   `recv_ty` abschälen.
2. Ist der abgeschälte Typ `Type::DynProtocol { bounds, .. }`, über `bounds`
   iterieren und die Methode aus
   `protocol_checker.get_method_type(protocol_name, method)` bedienen.
3. Argumente typprüfen und den Methodentyp des Protokolls zurückgeben.

Zusammen mit der Kaskade schließt dies die vollständige Kette:

```
Heap<dyn Tracer>       (Receiver)
  ↓ Deref::Target      (Stdlib-Protokoll)
dyn Tracer             (unsized — Kaskade wickelt ein)
  ↓ in & einwickeln
&dyn Tracer            (Kaskaden-Ausgang)
  ↓ Referenz abschälen
dyn Tracer             (Post-Kaskade)
  ↓ protocol_checker
Tracer::start_span     ✔ aufgelöst
```

`type_or_dyn_has_method` schält ebenfalls eine Referenzschicht ab, sodass die
Abbruchbedingung der Kaskade mit dem Post-Kaskaden-Resolver übereinstimmt:
Besitzt `&dyn P` die Methode bereits, stoppt die Kaskade, statt fruchtlos
weitere Ziele zu durchlaufen.

Regressionsabdeckung: `vcs/specs/L1-core/types/dynamic/heap_dyn_dispatch.vr`
deckt alle drei Formen ab – `Heap<dyn P>`, `Shared<dyn P>` und direktes
`&dyn P`.
