---
sidebar_position: 8
title: Lineare & affine Typen
description: Ressourcen für genau einmalige und höchstens einmalige Verwendung auf Typebene, zur Kompilierzeit ohne Laufzeitkosten durchgesetzt.
locale: "de"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/de/docs/language/linearity"
---

# Linearität — lineare und affine Typen {#linearity-linear-and-affine-types}

> **Kurzfassung.** Ein *linearer* Wert muss **genau einmal** verbraucht werden. Ein
> *affiner* Wert darf **höchstens einmal** verbraucht werden. Ein gewöhnlicher Wert
> ist **unbeschränkt** (null- oder mehrfach verwendbar). Linearität ist eine
> Eigenschaft zur Kompilierzeit — zur Laufzeit verschwindet sie vollständig.

```verum
type affine FileHandle is { fd: Int };   // darf verworfen, aber nicht dupliziert werden
type linear Promise<T> is { pending: Shared<Cell<T>> }; // muss aufgelöst werden
type Point is { x: Int, y: Int };        // gewöhnlich — beliebig duplizier- und verwerfbar
```

:::caution{title="Ressourcenbereinigung"}
Ressourcenmodifikatoren schränken ein, wie ein Wert verwendet werden darf; sie
belegen für sich genommen noch nicht, dass sein Destruktor auf jedem
Ausführungspfad korrekt läuft. Sowohl der Interpreter als auch natives AOT
unterstützen das Destrukturieren besessener affiner und linearer Tupel
(`let (key, value) = entry;`, einschließlich Teilmuster `(key, _)`), und der
Interpreter unterstützt Übertragungen aus aufgelösten affinen lokalen Variablen
in Records und Varianten. Generische Aufrufe, Pool-Eigentümerschaft und
allgemeine automatische Destruktion in nativen Programmen sind noch
unvollständig. Prüfen Sie den Bereinigungsvertrag der betroffenen API, bevor Sie
sich darauf verlassen, dass beim Verlassen des Gültigkeitsbereichs ein Handle
geschlossen oder eine Sperre freigegeben wird.
Siehe [Implementierungsstatus](#implementation-status).
:::

## Schnellstart {#quick-start}

Deklarieren Sie eine `affine`-Ressource (die beim Verlassen des
Gültigkeitsbereichs sicher verworfen wird) zusammen mit einer `linear`-Ressource
(`OneTimeTicket`), die genau einmal von `redeem` verbraucht werden muss:

```verum
type affine SessionLease is { id: Int };
type linear OneTimeTicket is { code: Int };

fn redeem(ticket: OneTimeTicket) -> Int {
    ticket.code
}

fn main() {
    let lease = SessionLease { id: 7 };
    assert_eq(lease.id, 7);

    let ticket = OneTimeTicket { code: 9001 };
    let code = redeem(ticket);
    assert_eq(code, 9001);
    print(f"linearity ok: code={code}");
}
```

## Warum Linearität? {#why-linearity}

Die meisten Typsysteme verfolgen, **was** ein Wert ist. Linearität fügt eine
orthogonale Frage hinzu: **wie oft** Sie ihn verwenden dürfen. Das ist genau die
Frage, die sich stellt, wenn ein Wert eine *Ressource* repräsentiert:

| Ressource | Problem ohne Linearität | Beabsichtigter Ressourcenvertrag |
|---|---|---|
| Datei-Handle | Doppeltes Schließen / Leak | Schließen läuft **genau** (linear) oder **höchstens** (affin) einmal |
| Lock-Guard | Zweimal / nie entsperren | `MutexGuard` kann den Bereich nicht verlassen, der die Sperre erworben hat |
| Netzwerkverbindung | Verwaiste Sockets | Jede `Connection` endet in `.close()` — statisch geprüft |
| Datenbanktransaktion | Versehentliches doppeltes Commit | `Tx` wird durch `commit()` oder `rollback()` verbraucht, niemals durch beides |
| Kryptografische Nonce | Wiederverwendung der Nonce | `Nonce` ist linear — Wiederverwendung ist ein Typfehler |
| Physische Capability | Versehentliche Duplizierung | `AdminToken` wird einmal pro Operation verwendet |
| GPU-Puffer | Free-after-unmap | Das Mapping verbraucht den Puffer, das Unmapping stellt ihn wieder her |
| One-Shot-Sender | Zweimaliges Senden | `oneshot.Sender<T>` wird in `.send(v)` verschoben und ist danach verbraucht |

Verums Antwort — inspiriert von der **substrukturellen Typentheorie** (Girard,
Wadler) und **Linear Haskell** — ist ein erstklassiges Attribut auf der
Typdefinition. Der Compiler weigert sich dann, Sie Werte duplizieren oder
verwerfen zu lassen, die nicht dupliziert oder verworfen werden dürfen.

### Vergleich mit Alternativen {#compared-with-alternatives}

| Ansatz | Grenzen | Verum |
|---|---|---|
| Rust Move/Borrow | Linearität ist implizit — jeder Nicht-`Copy`-Typ ist affin, keine Möglichkeit, Verwerfen zu verbieten. Das `Drop`-Trait läuft beim Verlassen des Scopes. | Explizites `linear` erzwingt den Verbrauch; `affine` entspricht dem Rust-Standard. |
| C++ `unique_ptr` | Keine Duplizierung, aber vom Compiler eingefügte Destruktoren bedeuten, dass **immer** verworfen wird — keine „muss verbraucht werden“-Prüfung. | `linear` beweist den Verbrauch statisch. |
| Haskell `LinearTypes` | Linearität liegt auf dem Funktionspfeil (`a %1 -> b`), nicht auf dem Typ. Aufwendig zu propagieren. | Linearität auf dem **Typ** — propagiert automatisch durch Records/Varianten. |
| Session-Typen (z. B. `session-haskell`) | Separate DSL, schwer mit normalem Code zu mischen. | Session-Typen werden zu gewöhnlichen linearen Werten — ein einziges Modell. |
| Laufzeit-Ressourcenmanager | Doppeltes Schließen wird, wenn überhaupt, erst zur Laufzeit erkannt. | Wird vom Type-Checker erkannt, bevor das Programm läuft. |

## Die drei Ressourcenarten {#the-three-resource-kinds}

Jeder Typ in Verum besitzt eine **Ressourcenart** (*ResourceKind*) — eine
Klassifikation, die der Compiler aus der Typdefinition ableitet.

```
ResourceKind = Copy      // unbeschränkte Verwendung
             | Affine    // höchstens einmal
             | Linear    // genau einmal
```

Regeln:

- Ein gewöhnlicher Wert hat eine **unbeschränkte** Verwendung. Für eine
  `T: Copy`-Schranke prüft der Checker die kanonische `Copy`-Implementierung
  anhand der gespeicherten Felder und Varianten-Payloads. Eine unveränderliche
  Referenz kann dupliziert werden. Exklusive Referenzen sowie affine oder lineare
  Payloads werden abgelehnt. Ein generisches Feld vom Typ `T` erfordert den
  Nachweis `T: Copy`. Eine `Drop`-Spezialisierung darf koexistieren, wenn ihre
  Typargumente jeden von `Copy` abgedeckten Fall ausschließen.
- Ein Typ ist **Affine**, wenn er als `affine` deklariert ist **oder**
  irgendein Feld Affine ist.
- Ein Typ ist **Linear**, wenn er als `linear` deklariert ist **oder**
  irgendein Feld Linear ist.

Das ist die *Ansteckungsregel* (*Contagion Rule*): strukturelle Container
**erben** die strengste Ressourcendisziplin ihrer Payloads. Dadurch lässt sich
Linearität ohne zusätzliche Annotationen komponieren.

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile ist automatisch Affine — die Some-Payload ist Affine
```

## Syntax {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

Obwohl Verum nur `let`, `fn` und `is` als sein Kernvokabular ausweist, sind sowohl `linear` als auch `affine` im Lexer reservierte Tokens und werden in Variablenbindungspositionen abgewiesen (`E071`).

### Ausgearbeitete Syntax {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// Generisch mit linearitätssensitivem Inhalt
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>> ist durch Ansteckung automatisch Linear.
```

## Ein erstes Beispiel — nicht schließbare Dateien {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f wurde in diesen Aufruf verschoben und ist damit verbraucht.
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

Verwendung:

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // Ausleihen, verbraucht nicht
    close(f);                    // Verbrauch genau hier
    // close(f); // FEHLER: f wurde bereits verbraucht
}
```

Wenn Sie `close(f)` vergessen, wird `f` lediglich *verworfen* — was `affine`
erlaubt. Wenn Sie das Schließen **zwingend** machen möchten, deklarieren Sie
den Typ als linear:

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // FEHLER am Ende des Gültigkeitsbereichs: f ist ein linearer Wert und wurde nicht verbraucht
}
```

Dasselbe Programm lässt sich nun erst kompilieren, wenn Sie `close(f)` auf jedem
Kontrollflusspfad aufrufen.

## Verschieben, Ausleihen, Verbrauchen {#moving-borrowing-consuming}

Auf jedem Wert existieren drei Operationen; Linearität bestimmt, welche davon
zulässig sind.

| Operation | Copy | Affine | Linear |
|---|---|---|---|
| Implizites Kopieren `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| Verschieben (Move) `let b = a; use(b)` | ✓ | ✓ | ✓ |
| Verwerfen (Drop am Scope-Ende, ohne Verbraucher) | ✓ | ✓ | ✗ |
| Ausleihen `&a` / `&mut a` | ✓ | ✓ | ✓ |
| Pattern Match ohne Bindung | ✓ | ✓ | ✗ |

Ausleihen ist **immer** unabhängig von der Linearität erlaubt. Eine Referenz
verbraucht ihr Ziel niemals:

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` nimmt eine geteilte Referenz entgegen; der Aufrufer besitzt die lineare
Verbindung nach Rückkehr des Aufrufs weiterhin.

## Verbrauchen durch Pattern Matching {#consuming-by-pattern-matching}

Das Destrukturieren eines linearen Records verbraucht ihn und liefert die Felder
einzeln zurück, jeweils mit ihrer eigenen Ressourcenart:

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o ist verbraucht; slot ist Linear
    slot.take().unwrap()         // slot wird hier verbraucht
}
```

Bei einem linearen *Varianten*-Typ muss jeder Zweig des `match` die Payload
verbrauchen:

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // verbraucht sock
    Live(conn)      => conn.shutdown(),  // verbraucht conn
    Closed          => {},                // nichts zu verbrauchen
}
```

Der Compiler prüft, dass **jeder** Zweig die Payload ordnungsgemäß behandelt. Ein
Durchlaufen ohne Verbrauch der Payload ist ein Typfehler (bei `linear`) oder
eine Warnung (bei `affine` + `@must_use`).

## Aufteilen eines linearen Werts {#splitting-a-linear-value}

Manchmal muss ein linearer Wert in zwei aufgeteilt werden, etwa beim Aufteilen
einer Vollduplex-Verbindung in einen Leser und einen Schreiber:

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

Beide zurückgegebenen Hälften erben die Linearität, sodass der Aufrufer jede
einzeln verbrauchen muss.

Das Destrukturieren eines benannten, besessenen affinen oder linearen Tupels
(`let (key, value) = entry;`, einschließlich Teilmustern wie
`let (key, _) = entry;` und transparenter Typaliase) überträgt das Eigentum
jeder gebundenen Komponente direkt ohne Klonen und bereinigt übersprungene
Komponenten am Gültigkeitsbereichsende sowohl auf Stufe 0 als auch unter
Stufe-1-AOT. Das Verschieben einer affinen oder linearen Komponente aus einer
dereferenzierten Ausleihe oder über ein unzulässiges Feld-Move bleibt
abgelehnt.

## Ausleihen eines linearen Werts {#borrowing-a-linear-value}

Linearität **bricht** Referenzen nicht. Ein `&T` oder `&mut T` auf ein lineares
`T` bleibt während seiner Lebensdauer eine frei kopierbare Ausleihe:

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db lebt weiterhin und ist linear; muss unten verbraucht werden
    db.close();
}
```

Faustregel: **Linearität regelt die Eigentümerschaft, Referenzen regeln die
Lebensdauer.** Beide lassen sich orthogonal kombinieren, und CBGR (das System
Capability-basierter Generationenreferenzen) sichert die Lebensdauerseite ohne
Garbage Collector ab.

## Lineare Funktionspfeile {#linear-function-arrows}

Verum verwendet Linearität auf Typebene, nicht auf Pfeilebene. Es gibt jedoch
einen Fall, in dem ein Funktionspfeil eine Rolle spielt: **Verbraucher höherer
Ordnung**. Ein Closure, das ein lineares Argument verbraucht, darf selbst nicht
dupliziert werden, da sonst sein einziges Argument zweimal verbraucht würde. Der
Compiler leitet dies automatisch her:

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// Das übergebene Closure wird als linear-erfassend behandelt, wenn es
// einen linearen Wert in seine Umgebung verschiebt.
```

Sie müssen darüber nur selten explizit nachdenken; die Erfassungsregeln für
Closures sorgen dafür, dass sich automatisch die richtige Art ergibt.

## Linearität und async {#linearity-and-async}

Eine `async fn`, die einen linearen Parameter entgegennimmt, verbraucht ihn
beim Aufruf einmalig. Das Starten eines Tasks, der lineare Daten erfasst,
erzeugt ein Task-Handle, das nicht mehr als einmal abgewartet (`await`)
oder dupliziert werden darf:

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // FEHLER: task erfasst lineare Daten und wurde bereits abgewartet
}
```

Ein Task oder `Future<T>`, der lineare Daten erfasst, erbt die Linearität
und muss genau einmal verbraucht werden.

## Muster: kanonische lineare APIs {#patterns-canonical-linear-apis}

### Typestate über lineare Self-Parameter {#typestate-via-linear-self-parameters}

```verum
type linear Pending  is { socket: Socket };
type linear Open     is { socket: Socket, session: Session };
type linear Closed   is {};

implement Pending {
    fn handshake(self) throws(HandshakeError) -> Open {
        let session = negotiate(&self.socket)?;
        Open { socket: self.socket, session: session }
    }
}

implement Open {
    fn send(&mut self, msg: Message) throws(IoError) { ... }
    fn close(self) -> Closed {
        self.socket.shutdown();
        Closed {}
    }
}
```

Jeder Übergang **verbraucht** den alten Zustand und **erzeugt** den neuen. Der
Compiler beweist, dass Sie niemals auf einer geschlossenen Verbindung senden
oder eine Verbindung zweimal schließen können.

### Builder mit Vollständigkeitsprüfung zur Kompilierzeit {#builder-with-compile-time-completeness}

```verum
type linear BuilderEmpty    is { url: Text };
type linear BuilderWithHost is { url: Text, host: Text };
type linear BuilderWithAuth is { url: Text, host: Text, auth: Auth };

fn start(url: Text) -> BuilderEmpty { BuilderEmpty { url } }

implement BuilderEmpty {
    fn host(self, h: Text) -> BuilderWithHost { ... }
}
implement BuilderWithHost {
    fn auth(self, a: Auth) -> BuilderWithAuth { ... }
}
implement BuilderWithAuth {
    fn build(self) -> Request { ... }
}
```

`.build()` ist erst nach `.host(..)` und `.auth(..)` aufrufbar. Die
Zwischen-Builder sind linear, sodass Sie sie auf halbem Weg nicht verwerfen
können.

### One-Shot-Kanäle {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // verbraucht Sender, zweimaliges Senden unmöglich
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### Capability-Tokens {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n verbraucht; Wiederverwendung unmöglich
    ...
}
```

Die Wiederverwendung einer Nonce — der klassische kryptografische Fehltritt —
wird zu einem *Typfehler*. Keine Laufzeitprüfung, keine Disziplin beim
Code-Review erforderlich.

## Zusammenspiel mit anderen Sprachmerkmalen {#interaction-with-other-features}

### Mit Verfeinerungstypen {#with-refinement-types}

Linearität und Verfeinerungen sind orthogonal. Sie können einen verfeinerten
linearen Typ definieren:

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

Die Verfeinerung wird durch SMT geprüft; Linearität wird vom
Ressourcen-Tracker geprüft. Keines ersetzt das andere.

### Mit dem Kontextsystem {#with-context-system}

Ein linearer Wert, der über eine Kontextgrenze fließt, bleibt weiterhin linear:

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx wird durch action verbraucht, oder action schlägt fehl
}
```

### Mit CBGR (dreistufige Referenzen) {#with-cbgr-three-tier-references}

Referenzen verbrauchen nicht, unabhängig von ihrer Stufe:

| Referenz | Zusammenspiel mit linearem `T` |
|---|---|
| `&T` | Leiht ein lineares `T` aus, ohne es zu verbrauchen. Lebensdauer durch CBGR verwaltet. |
| `&mut T` | Leiht exklusiv aus; der Aufrufer erhält nach Ende der Ausleihe die Eigentümerschaft zurück. |
| `&checked T` | Gleiche Semantik; Lebensdauerbeweis zur Kompilierzeit. |
| `&unsafe T` | Der Aufrufer muss manuell dokumentieren, warum das Ausleihen die Linearität nicht verletzt. |

### Mit Copatterns {#with-copatterns}

Ein `cofix`-Stream kann lineare Werte erzeugen, sofern der Verbraucher ihn
linear antreibt. Auf diese Weise bewahren `async`-Generatoren ihre
One-Shot-Semantik.

## Häufige Fallstricke {#common-pitfalls}

### „Ich kann `match` nicht verwenden, weil jeder Zweig den Wert verschiebt“ {#i-can-t-use-match-because-every-arm-moves-the-value}

Genau das ist der Zweck. Wenn jeder Zweig den linearen Wert herausverschiebt,
ist der Compiler zufrieden. Wenn einige Zweige nicht verbrauchen, erhalten Sie
einen Fehler — und das ist ein echter Bug: ein Ressourcenleck auf diesem Pfad.

### „Ich muss einen linearen Wert zwischen Tasks teilen“ {#i-need-to-share-a-linear-value-between-tasks}

Das ist nicht möglich — das würde dem einmaligen Verbrauch widersprechen.
Kapseln Sie ihn in `Shared<Cell<T>>` oder übergeben Sie ihn über einen Kanal
an den verbrauchenden Task. „Geteilte Eigentümerschaft“ und „Linearität“
schließen einander aus; lineare Werte gehören genau einem Verbraucher.

### „Ich möchte Linearität, aber mein Feld hat den Typ `Int`, der `Copy` ist“ {#i-want-linear-but-my-field-is-int-which-is-copy}

Linearität propagiert **nach oben**, nicht **nach unten**. Ein linearer Record
kann `Copy`-Felder enthalten; das Auslesen dieser Felder per Pattern Match
verbraucht den Record und gibt die primitiven Werte frei. Die primitiven Werte
sind danach frei verwendbar.

### „In Rust führt `Drop` Destruktoren für mich aus — warum ist Verum anders?“ {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

Verums `linear` verbietet diese Bequemlichkeit gezielt, weil **stilles
Verwerfen Fehler verbirgt**. Wenn Sie automatische Bereinigung beim Verlassen
des Gültigkeitsbereichs wünschen, verwenden Sie `affine` zusammen mit dem
Attribut `@must_use` — der Compiler warnt Sie dann, blockiert Sie aber nicht.

### „Ich habe vergessen, in einem Zweig eines `if` zu verbrauchen“ {#i-forgot-to-consume-in-one-branch-of-an-if}

Die Ressourcenprüfung verlangt, dass ein linearer Wert auf **jedem**
erreichbaren Kontrollflusspfad verbraucht wird. Wenn ein Zweig `tx` verbraucht
(zum Beispiel `tx.commit()`) und ein anderer ohne Verbrauch durchläuft, lehnt
der Compiler die Funktion ab. Verbrauchen Sie `tx` in jedem Zweig
(`tx.commit()` oder `tx.rollback()`) oder verschieben Sie den verbrauchenden
Aufruf hinter den `if`-Ausdruck.

## Linearität und Generics {#linearity-and-generics}

Eine generische Funktion über `T: Any` ist unabhängig von der Ressourcenart
von `T` zulässig, der Compiler propagiert jedoch die Art-Einschränkungen:

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

Beim Aufruf mit linearem `T` muss das Argument `v` in genau eine Verwendung
fließen — in diesem Fall in `Some(v)`, was genau eine Verwendung ist. Dem
generischen Code ist das gleichgültig; der Instanziierung nicht.

Um explizit eine Ressourcenart zu verlangen, verwenden Sie eine
**Linearitätsschranke** (*Linearity Bound*):

```verum
fn drop_silently<T: Affine>(_: T) {}
// nur aufrufbar, wenn T Copy oder Affine ist, niemals Linear
```

Eine Funktion, die eine implizite Duplizierung eines unbekannten Parameters
benötigt, kann `T: Copy` verlangen. Der Aufrufer muss die passende Deklaration
bereitstellen.

Kompilierte Deklarationsschnittstellen bewahren Quellparameter- und
Ergebnistypen getrennt von ausgelöschten Aufrufkonventionen (*erased calling
conventions*). Konstruktor-Ergebnisse und aufrufbare Schranken können daher
nach Serialisierung, Verlinkung und Spezialisierung generische
Eigentümerschaftszeugen bereitstellen. Fehlende Deklarationsnachweise bleiben
unbekannt; ein ausgelöschter Rückgabetyp oder ein textueller Typhinweis kann
keine Eigentümerschaftsübertragung autorisieren. Diese Bewahrung von Metadaten
belegt noch keine vollständige generische Bereinigung oder Abdeckung durch
native Destruktoren.

## Linearität und Protokolle {#linearity-and-protocols}

Protokollmethoden können `self`, `&self` oder `&mut self` entgegennehmen. Auf
einem linearen Typ **verbraucht** `fn(self)` den Empfänger:

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // verbraucht
    fn size(&self) -> Int { fs_size(self.fd) } // leiht aus
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

Protokolle, die von linearen Typen implementierbar sein sollen, müssen den
Empfänger sorgfältig deklarieren — andernfalls können Implementierer die Methode
nicht bereitstellen.

## Implementierungsstatus {#implementation-status}

| Merkmal | Status | Hinweise |
|---|---|---|
| `linear` / `affine` `type_def` | **Stabil** | auf Typebene deklariert |
| Verfolgung der Ressourcenart | **Stabil** | drei Arten: Copy / Affine / Linear |
| Ansteckungsregel (feldgesteuerte Art) | **Stabil** | ein Record erbt die strengste Art seiner Felder |
| Einmaliger Verbrauch bei linearem `self` | **Stabil** | in der Typinferenz durchgesetzt |
| Drop-Prüfung über `if`/`match`-Zweige | **Reifend** | jeder Zweig muss gleichwertig verbrauchen / verschieben |
| Drop-Prüfung über Schleifen | **Experimentell** | durch die Linearitäts-Testsuite abgedeckt |
| `Linear` / `Affine`-Art-Schranken in Generics | **Experimentell** | Parser versteht sie, Inferenz teilweise |
| Destrukturierung affiner und linearer Tupel | **Unterstützt** | benannte besessene lokale Variablen, Parameter, Teilmuster `(k, _)` und transparente Aliase auf Stufe 0 und Stufe-1-AOT |
| Affiner Transfer in Records und Varianten | Teilweise | aufgelöste lokale Deklarationen im Interpreter; generische Eigentümerschaft noch unvollständig |
| Automatische native Destruktion | Unvollständig | ein Ressourcenmodifikator ist keine Garantie für die Ausführung nativer Destruktoren |
| Linearitätspolymorphe Pfeile | Nicht unterstützt | — |

Die Konformitäts-Fixtures liegen unter `vcs/specs/L0-critical/memory-safety/`
(einschließlich `cbgr-analysis/linear_types.vr` und
`linear_unconsumed_on_one_branch.vr`). Nutzungsprüfungen zur Kompilierzeit
und Bereinigung zur Laufzeit sind getrennte Anforderungen; das Bestehen der
einen belegt nicht die andere.

## FAQ {#faq}

**Wird Linearität von `&T` geerbt?** Nein. Referenzen sind immer
unbeschränkt; nur der zugrunde liegende Eigentümer wird verfolgt.

**Kann ich `Clone` für einen linearen Typ implementieren?** Ja. Ein
explizites `clone` kann eine frische Ressource konstruieren, die ihre eigene
Verbrauchspflicht mitbringt. Das Deklarieren des kanonischen `Copy`-Markers auf
demselben linearen Speicher führt zu E405.

**Beeinflusst Linearität die Laufzeitleistung?** Nein. Es handelt sich um eine
Disziplin zur Kompilierzeit. Der erzeugte Code ist identisch mit dem, was ein
Rust-Programmierer von Hand schreiben würde.

**Was ist mit `Shared<T>` und `Heap<T>`?** `Shared<T>` ist referenzgezählt und
daher duplizierbar, sodass es keine lineare Payload direkt umschließen kann.
`Heap<T>` ist eine eindeutig besitzende Box und trägt lineare Payloads problemlos.

**Worin liegt der Unterschied zu Rusts Eigentümerschaft?** Rusts
Nicht-`Copy`-Typen sind bereits affin — nur verschiebbar, verwerfbar. Verum
fügt die **lineare** Stufe für Typen hinzu, die verbraucht werden müssen, und
macht beide Stufen zu erstklassigen Deklarationen am Typ.

**Kann ich lineare und nicht-lineare Felder mischen?** Ja. Die Ressourcenart
des Records ist die strengste seiner Felder. Das Auslesen eines nicht-linearen
Felds per Pattern Match verbraucht den Record.

## Siehe auch {#see-also}

- [Referenzen und CBGR](./references.md) — wie Ausleihen mit Linearität zusammenwirken.
- [Speichermodell](./memory-model.md) — Move-, Copy- und Drop-Semantik in Verum.
- [Typestate-Rezept im Kochbuch](../cookbook/shape-safe.md) — ein vollständiges Typestate-Beispiel.
- [Kontextsystem](./context-system.md) — linearitätsfreundliche Dependency Injection.
