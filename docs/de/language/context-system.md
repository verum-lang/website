---
sidebar_position: 14
title: Kontextsystem
description: "Verum-Dokumentation: Kontextsystem."
locale: "de"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/de/docs/language/context-system"
---

# Kontextsystem {#context-system}

Das Kontextsystem ersetzt impliziten Umgebungszustand — globale Variablen, Thread-Locals, Singletons, „magische“ Dependency Injection — durch typisierte, explizit deklarierte Fähigkeiten (Capabilities).

## Zwei Ebenen {#two-levels}

Verum bietet zwei sich ergänzende DI-Mechanismen.

:::info{title="Welche Kontexte bereits existieren"}
Ein Kontext muss **deklariert** sein, bevor `using [...]` ihn akzeptiert — andernfalls meldet der Compiler `error<E605>: undefined context`.

Die zehn Kontexte, zu denen Sie im normalen Code greifen werden, sind `Logger`, `Database`, `Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` (alle in `core/context/standard.vr`) und `Random` (`core/context/random.vr`). Siehe [Stdlib → context](/de/docs/stdlib/context#the-10-standard-contexts).

**Weitere Kontexte sind verfügbar.** Listen Sie deren Deklarationen auf mit:

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

Vierunddreißig Deklarationen in zehn Dateien. Neben den zehn Standard-Laufzeitkontexten (einschließlich `context type Logger is protocol` in `core/base/log.vr` neben `context Logger` in `core/context/standard.vr`) gibt es: vierzehn Kompilierzeit-Kontexte in `core/meta/contexts.vr` — `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene`, `StageInfo`, `MacroState`, `MetaRuntime`, `MetaBench`, `BuildAssets`, `CodeSearch`, `DepGraph`, `ProjectInfo`, `Schema`, `SourceMap` —, drei für automatische Differenzierung (`AutodiffContext`, `GradientTape`, `GradientAccumulation`), zwei für verteilte Ausführung (`RdmaContext`, `Supervision`) sowie `PrecisionMode`, `ComputeDevice`, `AllocationContext` und `Benchmark`. Deklarieren Sie erst dann einen eigenen Kontext, nachdem Sie diese Liste geprüft haben.

Jeder andere Name, dem Sie auf diesen Seiten begegnen — `IO`, `Http`, `Store`, `Network` und Ähnliche —, ist ein Kontext, **den das Beispiel für sich selbst deklariert**. Sie dienen der Veranschaulichung und werden nicht mitgeliefert: `using [Http]` ohne ein `context Http { ... }` im Gültigkeitsbereich zu schreiben, ist ein Fehler. Die Deklaration umfasst eine einzige Zeile:

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

Beachten Sie außerdem, dass `IO` in diesen Beispielen ein Kontextname ist und nicht die Berechnungseigenschaft `IO`. Eigenschaften (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) werden vom Compiler inferiert und erscheinen niemals in einer `using`-Klausel.
:::

### Ebene 1: statisches `@injectable` {#level-1-static-injectable}

Dependency Injection zur Kompilierzeit ohne Laufzeitkosten.

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

Der Ausdruck `inject Logger` wird zur Kompilierzeit aufgelöst. Der Compiler durchläuft den Injektor-Graphen, fügt Singleton-, Request- oder Transient-Instanzen je nach Scope zusammen und übergibt `process` die bereits konstruierte `&Logger`-Referenz.

### Ebene 2: dynamisches `provide` / `using` {#level-2-dynamic-provide-using}

Eine Funktion deklariert ihre Laufzeitabhängigkeiten mit `using`. Ein Aufrufer wählt die Implementierung mit `provide` aus. Bei einem Kontextprotokoll muss der bereitgestellte Wert dieses Protokoll implementieren. Ein generischer Provider kann dies über seine deklarierte Schranke nachweisen.

Ein Kontext kann eine Operation mit `unsafe fn` deklarieren. Sie aufzurufen oder als Funktionswert zu verwenden, erfordert einen `unsafe`-Block oder einen `unsafe`-Funktionsrumpf. Die Bereitstellung des Kontexts mit `provide` erhält diese Anforderung aufrecht. Sichere Operationen auf demselben Provider bleiben aus sicherem Code heraus aufrufbar.

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

Hier liest der innere Aufruf aus `Mirror`. Beim Verlassen dieses Blocks liest der nächste Aufruf wieder aus dem äußeren `Local`. Die Übergabe einer Zahl oder eines Typs mit einer nicht passenden `read`-Methode erzeugt an `provide Store` einen Kompilierungsfehler.

Ein einfacher Kontext wie `context Storage { fn read(key: Int) -> Int; }` nutzt die zugänglichen Methoden des konkreten Providers. Der Compiler prüft jede geforderte Methode gegen die Typargumente, Receiver-Berechtigungen, Parameter- und Ergebnistypen sowie deklarierten Abhängigkeiten dieses Providers.

Aufrufe über einen Kontextalias verwenden die bei `provide` ausgewählten Methoden. In diesem Beispiel gibt `lookup()` vor dem inneren Block `12`, darin `22` und danach wieder `12` zurück. `scoped_reads()` liefert `46`.

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

Ein Provider darf eine konkrete Instanziierung eines generischen Typs sein. Eine Methode, die einen eigenen Typparameter einführt, etwa `echo<T>(value: T) -> T`, kann die Quellcodeprüfung bestehen und bei der Installation in einen einfachen Kontext an der Bytecode-Validierung scheitern.

Provider haben lexikalischen Gültigkeitsbereich. `provide Context = value;` gilt bis zum Ende des umschließenden Blocks; `provide Context = value in { ... }` gilt nur für diesen Rumpf. Ein verschachtelter Provider überschattet den äußeren Wert, der beim Verlassen — einschließlich einer vorzeitigen Rückkehr — wiederhergestellt wird. Doppelte Provider im selben Gültigkeitsbereich und nicht deklarierte Kontextnamen werden zurückgewiesen.

Eine verschachtelte benannte Funktion deklariert ihre eigenen Abhängigkeiten mit `using [...]` oder installiert Provider innerhalb ihres eigenen Rumpfs. Ein Provider, der am Deklarationsort dieser Funktion aktiv ist, wird nicht Teil ihres Vertrags. Aufrufe nutzen den am Aufrufort aktiven Provider.

## Zwischen beiden wählen {#choosing-between-the-two}

| Statisches `@injectable` verwenden | Dynamisches `provide`/`using` verwenden |
|------------------------------------|-----------------------------------------|
| Singletons / bekannte Backends     | Pro Anfrage gebunden oder zur Laufzeit gewählt |
| Null Laufzeit-Overhead erforderlich | Flexibles Late Binding akzeptabel       |
| Protokolle mit einer einzigen sinnvollen Instanz | Protokolle mit mehreren tragfähigen Instanzen |

Sie können beide kombinieren. Ein `Database`-Kontext kann dynamisch pro Anfrage bereitgestellt werden; ein `Metrics`-Kontext kann ein Singleton zur Kompilierzeit sein.

## Syntax der Kontextklausel {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // erforderliche Kontexte
fn f_neg() using [A, !Network] { /* ... */ }       // A erforderlich, Network verboten
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // bedingt
fn f_tr()  using [A.readonly()] { /* ... */ }      // transformierte Fähigkeit
fn f_als() using [A as primary] { /* ... */ }      // mit Alias
fn f_nam() using [db: Database] { /* ... */ }      // benannt (Bezeichnerbindung)
```

Die vollständige Grammatik erlaubt fünf Arten von Einträgen in einer Kontextliste:

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### Negative Kontexte {#negative-contexts}

`!Ctx` bedeutet: „Diese Funktion darf `Ctx` nicht verwenden, und nichts, was sie aufruft, darf es.“ Eine Funktion, die `using [!Ctx]` deklariert und eine Funktion aufruft, deren `using`-Klausel `Ctx` enthält, verletzt den Vertrag, und der Compiler meldet dies:

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="Wie der Compiler damit umgeht"}
Es ist ein **Fehler**, und der Build schlägt fehl. `[context] unresolved_policy` in `Verum.toml` (oder kleingeschriebenem Legacy-`verum.toml`) steuert den Schweregrad:

| `unresolved_policy` | Exit-Code | Diagnose | Meldung |
|---|---|---|---|
| nicht gesetzt (Standard) | ungleich null | Fehler | angezeigt |
| `"error"` | ungleich null | Fehler | angezeigt |
| `"warn"` | 0 | Warnung | angezeigt |
| `"allow"` | 0 | keine | stumm |

Der Ausschluss muss ebenfalls einen echten Kontext benennen: `using [!Databse]` ergibt `error<E605>: undefined context` und keinen stillen No-op, sodass ein Tippfehler niemals wie eine Garantie wirken kann.
:::

Negative Kontexte schließen deklarierte Laufzeitkontexte aus (wie `Network` oder `Database`); sie sind **kein** Ersatz für Kompilierzeit-Reinheit. Kennzeichnen Sie seiteneffektfreie Funktionen mit `pure fn` (einer Berechnungseigenschaft zur Kompilierzeit) und nutzen Sie negative Kontextgruppen, um bestimmte injizierte Laufzeitabhängigkeiten zu verbieten:

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### Kontextgruppen {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

Gruppen sind schlicht benannte Listen. Sie lassen sich frei zusammensetzen.

### Transformierte Kontexte {#transformed-contexts}

Ein `using`-Eintrag kann Methoden auf dem Kontext aufrufen, und der Funktionsrumpf sieht dann das ERGEBNIS dieser Aufrufe statt des ursprünglich bereitgestellten Kontexts:

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

Jedes Segment ist eine gewöhnliche Methode auf dem Kontext, und genau so wird es auch heruntergebrochen: Der Compiler holt den bereitgestellten Kontext, ruft die benannte Methode darauf auf und installiert das Ergebnis als Kontext für den Rumpf. Segmente werden von links nach rechts verkettet:

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

Es gibt keine feste Liste von Transformationsnamen — alles, was der Kontext deklariert, kann verwendet werden. Was eine Transformation bedeutet, liegt daher bei dem Kontext, der sie deklariert: `readonly()` oben gibt einen `Store` zurück, dessen `write` ein No-op oder ein Panic ist, und die Sprache erzwingt dieses Versprechen nicht für Sie.

:::info{title="Kontextmethoden werden zur Kompilierzeit geprüft"}
Der Aufruf einer Methode, die der Kontext nicht deklariert, wird zur Kompilierzeit mit `error<E606>` abgewiesen:

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### Benannte und mit Alias versehene Kontexte {#named-and-aliased-contexts}

Eine Anforderung in der Form `Database as db` oder `db: Database` bindet den lokalen Namen `db`. Aufrufe über diesen Namen verwenden den Provider, der für die gewählte Kontextdeklaration registriert wurde.

Zwei Aliase derselben Deklaration adressieren denselben Laufzeit-Slot. Um unabhängige Provider gleichzeitig bereitzustellen, deklarieren Sie für jede Rolle einen eigenen Kontext. Ein verschachteltes `provide` für dieselbe Deklaration ersetzt deren Provider vorübergehend und stellt beim Verlassen des Gültigkeitsbereichs die äußere Bindung wieder her.

### Bedingte Kontexte (Feature-Flags) {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

Innerhalb von `using [...]` ist `cfg.<flag>` eine Kompilierzeitbedingung,
die auf `[features]` in `Verum.toml` basiert; innerhalb von Funktionsrümpfen
verwenden Sie `@cfg(feature = "...")` (siehe
[Attribute → Bedingte Kompilierung](/de/docs/language/attributes#conditional-compilation-cfg)).
Das Kompilieren mit `--features analytics_enabled` aktiviert die bedingte
Fähigkeit; ohne sie wird der Kontext weder angefordert noch emittiert.

Die Bedingung kann außerdem sein:

- `identifier` — eine Konstante zur Kompilierzeit.
- `cfg.identifier` — ein Build-Feature.
- `platform.linux`, `platform.windows` usw. — die Zielplattform.
- `T: Bound` — eine Typ-Constraint-Bedingung.
- Jede boolesche Verknüpfung dieser Ausdrücke mit `&&`, `||`, `!`, `(…)`.

## Weitergabe über `async`-Grenzen hinweg {#propagation-across-async-boundaries}

Kontext-Stacks sind **task-lokal**. Async und strukturierte Nebenläufigkeit bewahren sie:

- **`spawn`** klont den Kontext-Stack des Eltern-Tasks.
- **`.await`** bewahrt den Stack über die Unterbrechung hinweg.
- **`for await`** in einem Generator bewahrt Stacks pro Yield.
- **`nursery`** vererbt Stacks an Kind-Tasks.
- **Channel `send`/`recv`** gibt Kontexte _nicht_ weiter — Channels sind Datenleitungen, keine Fähigkeitsleitungen.

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // erbt Database + Logger
        primary_flow(req).await
    }
}
```

## Kontextprotokolle {#context-protocols}

Ein `context protocol` ist sowohl ein Protokoll (Typen implementieren es) als auch ein Kontext (Funktionen fordern es an). Durch diese Doppelrolle kann `Logger` sowohl in `implement Logger for Console {}` als auch in `using [Logger]` erscheinen.

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

Die äquivalente Typdefinitionsform lautet `context type Clock is protocol { ... };`. Beide Formen bewahren dieselben generischen Parameter, assoziierten Typen, Einschränkungen und Kontextmethoden-Verträge. Ein einfacher Kontext-Record ist kein Protokoll und kann nicht das Protokoll in einer `implement`-Deklaration sein; umgekehrt kann ein normales Constraint-Protokoll, das ohne `context` deklariert wurde, nicht in einer `using [...]`-Klausel angefordert werden. Methoden von Kontextprotokollen können sowohl direkt aufgerufen als auch als Methodenwerte gebunden werden.

Ein umbenannter `mount`-Import behält die Identität des gewählten Protokolls bei. Aufrufe über seine `using`-Bindung prüfen die deklarierten Argument- und Ergebnistypen einschließlich aller weiteren von der Methode benötigten Kontexte. Das Importieren eines Typs bindet nicht automatisch die von seinen Feldern verwendeten Typen oder Kontexte mit ein; importieren Sie jeden in Ihrem eigenen Quellcode verwendeten Namen explizit.

## Meta-Kontexte — das Gegenstück zur Kompilierzeit {#meta-contexts-the-compile-time-mirror}

Das Kontextsystem erstreckt sich auch auf die Programmierung zur Kompilierzeit: `meta fn`-Funktionen deklarieren ihre Fähigkeiten mit **derselben `using [...]`-Syntax** wie Laufzeitfunktionen, doch die Kontexte werden vom Compiler bereitgestellt und zur Kompilierzeit ohne Laufzeitkosten ausgeführt.

```verum
// Laufzeitkontext — Provider explizit am Aufrufort
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// Meta-Kontext — Provider ist der Compiler, implizit
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

Vierzehn Meta-spezifische Kontexte werden mit der Sprache ausgeliefert: `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`. Zusammengesetzte Gruppen wie `MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` spiegeln das Muster `using WebRequest = [...]` für Laufzeitkontexte wider. Siehe **[Stdlib → meta](/de/docs/stdlib/meta)** für die vollständige API-Oberfläche.

## Wo Kontexte gelöscht werden {#where-contexts-are-erased}

Statisch bereitgestellte Kontexte (über `@injectable` mit Auflösung zur Kompilierzeit oder über `provide` in einem monomorphen Aufrufgraphen) werden **vollständig gelöscht** (erased) — der erzeugte Code ruft direkt die konkrete Funktion auf.

Dynamisch bereitgestellte Kontexte kosten pro Zugriff ein Laden eines Zeigers aus dem task-lokalen Speicher (~5–30 ns).

## Was Kontexte *nicht* sind: eine bewusste Alternative zu algebraischen Effekten {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

Das Verum-Kontextsystem ist **fähigkeitsbasierte Dependency Injection**, kein System algebraischer Effekte. Diese Unterscheidung ist eine bewusste Entwurfsentscheidung und lohnt eine nähere Betrachtung, da beide Mechanismen häufig vermengt werden.

### Die Tradition der Effektsysteme {#the-effect-system-tradition}

In Sprachen wie **Koka**, **Effekt**, **Eff**, **Frank** und **OCaml 5** wird jede Interaktion mit der Außenwelt (Logging, I/O, Nichtdeterminismus, veränderlicher Zustand, Ausnahmen) als *Effektoperation* modelliert, die ein umgebender *Handler* interpretiert. Handler können die angehaltene Berechnung mit einem Wert fortsetzen, sie abbrechen, mehrfach ausführen (zur Unterstützung nichtdeterministischer Suche) oder sich mit anderen Handlern zu gestapelten Interpretationen zusammensetzen. Dies vereint Dependency Injection, Ausnahmebehandlung, Koroutinen, Generatoren, transaktionalen Zustand und Logikprogrammierung in einem einzigen eleganten Mechanismus.

```koka
// Koka — Logger als algebraischer Effekt
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // dies könnte unterbrechen!
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // Handler entscheidet, was zu tun ist
  }
  greet("world")
}
```

### Warum Verum dies nicht tut {#why-verum-does-not-do-this}

Effektoperationen sind keine gewöhnlichen Funktionsaufrufe. Eine Operation kann im Prinzip ihre eigene Continuation einfangen, sodass jede Aufrufstelle so kompiliert werden muss, als könnte ein Stack-Wechsel stattfinden. Kokas Evidence-Passing-Transformation, Effekts Capability-Passing-Stil und die faserbasierte Laufzeit von OCaml 5 verringern diesen Aufwand zwar, doch der Preis der vollen Effekt-Maschinerie wird selbst von Operationen bezahlt, die tatsächlich niemals fortsetzen (`resume`).

Die empirische Beobachtung hinter Verums Design lautet: In realem Code ist **die überwältigende Mehrheit „effektbehafteter“ Operationen schlicht Dependency Injection.** „Gib mir einen `Logger`.“ „Gib mir eine `Database`.“ „Gib mir eine `Clock`.“ Diese Aufrufe wollen nicht ihre Continuation einfangen. Sie wollen einen Vtable-Dispatch und eine Möglichkeit, in Tests gemockt zu werden.

### Der Kompromiss, den Verum eingeht {#the-tradeoff-verum-makes}

Verums Kontextsystem bedient genau diesen häufigsten Fall mit einem Mechanismus, den jeder Systemprogrammierer bereits versteht:

| Dimension             | Algebraische Effekte (Koka, Effekt, OCaml 5)  | Verum-Kontexte (`using [...]`)                     |
|-----------------------|-----------------------------------------------|----------------------------------------------------|
| **Mächtigkeit**       | Handler können `resume`, `abort`, multi-shot  | Einfacher virtueller Dispatch; kein `resume`       |
| **Kompilierung**      | Evidence-Passing / CPS / Faser-Stack-Wechsel  | Vtable-Dispatch über task-lokalen Speicher         |
| **Kosten pro Aufruf** | Dutzende Nanosekunden selbst für triviale Ops | ~5–30 ns dynamisch, null bei Monomorphisierung     |
| **Kostenmodell**      | Jede Effektoperation kann unterbrechen        | Funktionsaufruf-Kosten, unabhängig von Op-Anzahl   |
| **Testen**            | Handler austauschen                           | Provider austauschen (`provide X = mock`)          |
| **Async-Interaktion** | Effekte subsumieren Async                     | Async orthogonal zu Kontexten, sauber komponierbar |
| **Mentales Modell**   | Handler-Algebra / freie Monaden erlernen      | „Es ist DI mit Sprachsyntax“                       |

Für die **5 % der Fälle**, in denen Neuinterpretation *der eigentliche Zweck* ist — nichtdeterministische Suche, probabilistische Programmierung, Backtracking-Parser, Beweissuche —, bietet Verum Metaprogrammierung, Taktik-Kombinatoren und explizite Continuations (`async`/`await`, koroutinenartige Generatoren). Nichts davon bürdet jeder Funktion im Programm Laufzeitkosten auf.

### Was das in der Praxis bedeutet {#what-this-means-in-practice}

- **Ein `Logger.info`-Aufruf ist ein Vtable-Dispatch**, kein Unterbrechungspunkt.
- **Kontext-Provider komponieren durch lexikalisches Scoping**, nicht durch gestapelte Handler.
- **Das Hinzufügen eines Kontexts zu einer Funktionssignatur ändert nicht deren ABI** über das Hinzufügen einer Fähigkeitsanforderung hinaus; der erzeugte Codepfad behält dieselbe Form.
- **DI zur Kompilierzeit und zur Laufzeit teilen sich eine Oberfläche** — `using [...]` für beides. Effektsysteme vereinheitlichen Kompilierzeit-Meta und Laufzeit-DI nicht auf diese Weise.

Wenn Sie von Koka oder OCaml 5 kommen, lautet das Umdenken: **Verums Kontexte können absichtlich weniger.** Sie verzichten auf `resume`. Dafür gewinnen Sie ein Kostenmodell, das beim Wachstum Ihres Programms flach bleibt, die Möglichkeit, einen Kontext-Stack einfach an `spawn` weiterzugeben, sowie die volle Algebra der Dependency Injection ohne den Framework-Ballast, den Sprachen ohne sprachintegrierten DI-Mechanismus obenauf schichten müssen.

## Grammatik {#grammar}

Aus der [Grammatik-Referenz](/de/docs/reference/grammar-ebnf):

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## Ausgearbeitetes Beispiel — Verdrahtung eines Webdienstes {#worked-example-wiring-a-web-service}

Ein typischer Einstiegspunkt auf oberster Ebene schichtet jeden Kontext genau einmal. Dies ist eine Strukturskizze, kein eigenständiges Programm: `ConsoleLogger`, `PrometheusMetrics`, `HttpServer`, `Request`/`Response` und `ok_response` werden von der Anwendung bereitgestellt — `core` liefert `PgConfig`, `PgAdapter`, `LogLevel` und `SystemClock` (über `core.database.sqlite.native.l0_vfs.clock.system_clock()`).

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

Die Mehrfach-`provide`-Form nimmt kommagetrennte Bindungen und einen OBLIGATORISCHEN Block entgegen — die Bindungen gelten ausschließlich für diesen Block und für nichts anderes. Eine einzelne Bindung kann `provide X = v;` verwenden, um bis zum Ende des umschließenden Gültigkeitsbereichs zu laufen, oder `provide X = v { ... }`.

Die Funktion `handle` deklariert jede benötigte Fähigkeit in ihrer Signatur. Der Aufruf einer Kontextoperation oder einer kontextpflichtigen Funktion ohne Deklaration der erforderlichen Fähigkeit (oder deren Bereitstellung über `provide`) wird mit `error<E613>: context 'Database' used but not declared in function signature` abgewiesen.

Die Verpflichtung wandert mit. Der Aufruf von `handle(req)` aus einer Funktion heraus, die keine Kontexte deklariert, wird abgewiesen:

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

Das Deklarieren eines *anderen* Kontexts erfüllt die Anforderung ebenfalls nicht — die Prüfung vergleicht Namen, nicht das bloße Vorhandensein einer `using`-Klausel. Eine Anforderung kann also nicht dadurch verloren gehen, dass man den Aufruf in eine Funktion verpackt — genau das muss „kein versteckter Zustand“ bedeuten, damit das Versprechen trägt.

Tests setzen stattdessen ein Mock ein:

```verum
@test
async fn test_handler() {
    // Mehrere Kontexte auf einmal: kommagetrennte Bindungen, EIN Block.
    // `in` begrenzt eine EINZELNE Bindung und verkettet nicht.
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="Was davon mitgeliefert wird und was Sie selbst schreiben"}
`core/` liefert die Standard-Laufzeitkontexte — `Logger`, `Clock`, `Database`, `Metrics` und fünf weitere in `core/context/standard.vr` sowie `Random` in `core/context/random.vr` (zuzüglich 24 weiterer Domänen- und Meta-Kontexte im übrigen `core/`) — und eines der obigen Test-Doubles: `NullLogger` (`core/base/log.vr`). Die anderen drei definieren Sie selbst gegen das Schema Ihrer Anwendung:

```verum
// Die drei vom Test eingesetzten Doubles werden vom Test deklariert, nicht von core.
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

Kein Mocking-Framework. Kein DI-Container. Kontexte sind deklarierte
Capability-Schnittstellen (keine gewöhnlichen Werttypen); `provide` bindet
eine konkrete Implementierung für einen lexikalischen Gültigkeitsbereich,
und den Rest prüft der Compiler.

Der vollständige Aufbau findet sich im [HTTP-Service-Tutorial](/de/docs/tutorials/http-service).

## Siehe auch {#see-also}

- **[Stdlib → context](/de/docs/stdlib/context)** — die Typen `Provider`, `Scope` und `ContextError`.
- **[Async und Nebenläufigkeit](/de/docs/language/async-concurrency)** — wie Kontexte über Tasks hinweg fließen.
- **[Architektur → Ausführungsumgebung (θ+)](/de/docs/architecture/execution-environment)** — wie der Kontext mit Speicher, Wiederherstellung und Nebenläufigkeit zusammenspielt.
- **[Architektur → Laufzeitstufen](/de/docs/architecture/runtime-tiers)** — wie die Laufzeit task-lokalen Speicher implementiert.
- **[HTTP-Service-Tutorial](/de/docs/tutorials/http-service)** — durchgängige Kontextinjektion und Mock-Tests in einem HTTP-Service.
- **[Kochbuch → geteilter Zustand](/de/docs/cookbook/shared-state)** — wann ein mit `Mutex` ummantelter Kontext die richtige Form ist.
