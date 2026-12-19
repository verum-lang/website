---
title: Arenen für Parser-Bäume
description: "In großen Blöcken allozieren, gesammelt freigeben. Objektweises CBGR für Request-gebundene Arbeit umgehen."
locale: "de"
canonicalId: "cookbook/arenas"
canonicalSha256: "e34d83948c19ae0f"
slug: "/de/docs/cookbook/arenas"
---

# Arenen {#arenas}

Eine Arena ist ein Speicherblock, der in O(1) alloziert, niemals einzelne
Elemente freigibt und jedes Objekt mit einem einzigen Aufruf auf einmal invalidiert.

`GenerationalArena` implementiert **nicht** `Drop`: Der Puffer wird
durch ein explizites `destroy()` freigegeben, und `reset()` behält den Puffer bei und erhöht
die Generation. Keines von beiden geschieht beim Verlassen des Gültigkeitsbereichs.

**Wann eine Arena sinnvoll ist:**

- Parse-Bäume innerhalb eines einzelnen Parse-Vorgangs.
- Game-Loop-Objekte innerhalb eines einzelnen Frames.
- Request-gebundene Allokationen innerhalb einer einzelnen HTTP-Anfrage.
- Alles mit einer klar definierten „Batch-Lebensdauer“.

---

## `GenerationalArena` {#generationalarena}

:::caution{title="Es ist eine Byte-Arena, keine Slotmap"}
`GenerationalArena` ist **nicht generisch**, und es gibt weder `ArenaHandle<T>` noch
`insert`, `get`, `get_mut` oder `remove` — eine frühere Version dieser Seite
hat all diese beschrieben. Tatsächlich ausgeliefert wird ein Bump-Allokator über einem
Byte-Puffer: Er gibt eine **Adresse** (`Int`) zurück, und ein einziger gemeinsamer
Generationszähler invalidiert jede ausstehende Referenz auf einmal.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

let mut arena = GenerationalArena.new(4096);       // Kapazität in BYTES

let addr = arena.alloc(64);                        // 0, wenn es nicht passt
let aligned = arena.alloc_aligned(64, 32);         // kein automatisches Wachstum auf diesem Pfad

arena.used()        // ausgegebene Bytes         arena.capacity()
arena.remaining()   // capacity - used          arena.alloc_count()
arena.generation()  // der Zeitstempel für eine ThinRef in diese Arena
arena.contains_ptr(addr)                           // gehört diese Adresse uns?
```

`alloc` vergrößert den Puffer, wenn die Konfiguration es zulässt; `alloc_aligned` tut dies
nicht, weil ein Vergrößern die Basisadresse verschiebt und die neue Basis nicht zwingend
die vom Aufrufer angeforderte Ausrichtung erfüllt. Dimensionieren Sie eine Arena, die
Ausrichtung benötigt, vorab:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

Die Generation sorgt dafür, dass ein veralteter Zeiger *erkennbar* wird, statt unbemerkt
ins Leere zu zeigen. `arena.generation()` ist der Wert, der in eine über Arena-Speicher
gebildete `ThinRef` gestempelt wird, sodass die CBGR-Prüfung auf dieser Referenz nach einem
`reset()` mit `UseAfterFreeError` fehlschlägt, statt wiederverwendete Bytes zu lesen.

```verum
arena.reset();      // O(1): erhöht die Generation, setzt `used` auf 0 zurück
                    // der Puffer selbst bleibt erhalten und wird wiederverwendet
arena.destroy();    // gibt den Puffer an den Allokator zurück
```

---

## Kontextgebundene Allokation {#context-scoped-allocation}

`GenerationalArena` implementiert **nicht** `Allocator` und kann daher nicht mit
`provide` bereitgestellt werden. Der Bump-Allokator, der dies tut, ist `MemStackAllocator` — die
vier Implementierer von `Allocator` sind `GlobalAllocator`, `TieredAllocator`,
`SimpleAllocator` und `MemStackAllocator`.

```verum
mount core.mem.MemStackAllocator;

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` ist eine ANWEISUNG, kein Ausdruck: Der Block hat keinen Wert,
    // daher verlässt das Ergebnis ihn über eine außerhalb deklarierte Bindung.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide Allocator = bump in {
        ast = Maybe.Some(parse_body(source));   // jedes Heap.new darin nutzt den Bump-Allokator
    }
    bump.reset();                      // O(1)-Rücksetzung für den nächsten Parse
    Result.Ok(ast.unwrap())
}
```

Innerhalb des `provide`-Blocks läuft jede `Heap.new(...)`-Allokation
über den Bump-Allokator. Außerhalb des Blocks greift wieder die normale CBGR-Allokation.
`bump.used()` und `bump.peak()` melden, wie viel von der Reservierung
der Batch tatsächlich benötigt hat.

---

## Verschachtelte Gültigkeitsbereiche — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

:::caution{title="`new_region` existiert nicht"}
Es gibt weder `core.security.new_region` noch `Region<'_, T>`. Die
Closure-gebundene Form, die dieser Abschnitt früher beschrieb, wurde nie implementiert.
:::

Der Gültigkeitsbereich der Arena ist explizit statt lexikalisch, und Verschachtelung entsteht
durch eine gespeicherte Bump-Position:

```verum
type ArenaSnapshot is { used: Int, alloc_count: Int, generation: Int };

let mut arena = GenerationalArena.new(64 * 1024);
let mark = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

arena.restore(mark);      // alles seit `mark` Allozierte ist weg
```

`restore` gibt `Bool` zurück, und zwar **false**, wenn der Snapshot
veraltet ist — also wenn dazwischen ein `reset()` stattgefunden und die Generation erhöht hat.
Prüfen Sie diesen Rückgabewert, statt ihn zu verwerfen: `false` bedeutet, dass das Zurückrollen
nicht erfolgt ist und der Bump-Zeiger dort steht, wo `reset` ihn belassen hat.

:::warning{title="`restore` ist schwächer als `reset`"}
`restore` rollt den Bump-Zeiger zurück, **ohne** die Generation zu erhöhen.
Referenzen in den zurückgerollten Bereich werden daher adressungültig, bleiben
aber generations-**gültig**: Die CBGR-Prüfung besteht und liest Bytes, die die Arena
inzwischen an jemand anderen vergeben hat. Nur `reset()` macht veraltete Referenzen
erkennbar. Verwenden Sie `restore` nur dort, wo Sie sicherstellen können, dass nichts
eine Referenz über die Marke hinweg behalten hat.
:::

---

## Muster — Parser mit Arena {#pattern-parser-with-arena}

Da die Arena mit Bytes und Adressen arbeitet, wird ein typisierter Baum darüber genauso
aufgebaut wie jeder indexbasierte Baum: Knoten liegen in einer `List`, und die
Arena trägt die Batch-Lebensdauer statt der einzelnen Knoten. Die Knotenidentität,
die ein Parser herumreicht, ist ein Index, kein Arena-Handle.

```verum
type NodeId is (Int);

type Node is
    | Num(Float)
    | Add { lhs: NodeId, rhs: NodeId }
    | Mul { lhs: NodeId, rhs: NodeId };

type ParseCtx is {
    nodes: List<Node>,
};

implement ParseCtx {
    fn alloc(&mut self, n: Node) -> NodeId {
        let id = NodeId(self.nodes.len());
        self.nodes.push(n);
        id
    }
    fn get(&self, id: NodeId) -> &Node {
        &self.nodes[id.0]
    }
}

fn parse_expr(ctx: &mut ParseCtx, tokens: &mut List<Token>) -> Result<NodeId, ParseError> {
    let lhs = parse_term(ctx, tokens)?;
    if peek(tokens) == Token.Plus {
        consume(tokens);
        let rhs = parse_expr(ctx, tokens)?;
        Result.Ok(ctx.alloc(Node.Add { lhs, rhs }))
    } else {
        Result.Ok(lhs)
    }
}
```

Diesen Parse-Vorgang in `provide Allocator = bump` einzubetten macht das
Allokationsprofil arenabasiert: eine Reservierung vorab statt einer
CBGR-Allokation pro `List`-Wachstum und ein O(1)-Zurücksetzen am Ende.
`NodeId` bleibt `Copy`, sodass der Baum in beiden Fällen ohne Lebensdauern auskommt.

---

## Leistung {#performance}

Diese Seite enthielt früher eine Tabelle — `Heap<Node>` pro Knoten mit 145 ms /
88 MB gegenüber `GenerationalArena` mit 82 ms / 42 MB auf einem M3 Max, und
davor auch noch eine `new_region`-Zeile. Jede Zeile maß eine API, die nicht
existiert, daher wurden alle entfernt statt korrigiert. Hier wird keine
Ersatzzahl genannt, bis jemand den Vergleich auf der tatsächlich ausgelieferten
Arena durchführt.

Die Struktur des Arguments überdauert die Zahlen: Eine Arena schlägt
objektweise Heap-Allokation, wenn die Objekte klein sind und die Lebensdauer
klar abgegrenzt ist, weil sie N Allokationen und N CBGR-Stempel gegen
eine Reservierung und eine Generationserhöhung eintauscht.

---

## Fallstricke {#pitfalls}

- **Halten Sie keine Adresse über ein `reset()` oder `destroy()` hinaus.** Eine
  mit der alten Generation gestempelte Referenz schlägt bei der nächsten Dereferenzierung
  in der CBGR-Prüfung fehl — das ist die Arena bei ihrer Arbeit, kein Fehler, den man umgehen sollte.
- **`alloc` antwortet im Fehlerfall mit `0`**, es gibt kein `Result` zurück.
  Prüfen Sie diesen Wert. `alloc_aligned` verweigert zusätzlich, statt zu wachsen.
- **`restore` antwortet mit `false`**, wenn ein `reset()` den Snapshot
  invalidiert hat. Verwerfen Sie dieses `Bool` nicht.
- **Arenen sind standardmäßig nicht threadsicher.** Verwenden Sie
  `Shared<Mutex<GenerationalArena>>`, wenn mehrere Tasks in dieselbe
  Arena allozieren.
- **Verwenden Sie keine Arena für Daten, die den Batch überleben.** Ergebnisse,
  die entkommen, müssen vor dem Ende der Arena in regulären `Heap`/`Shared`-Speicher
  kopiert werden.

---

## Siehe auch {#see-also}

- **[mem → arena](/de/docs/stdlib/mem#generationalarena)**
- **[mem → das Allocator-Protokoll](/de/docs/stdlib/mem#allocator-protocol)** —
  was `provide Allocator` tatsächlich voraussetzt.
- **[mem → Capabilities](/de/docs/stdlib/mem#capabilities)** — die
  Capability-Bits, die zusammen mit der Generation gestempelt werden.
- **[Leistung](/de/docs/guides/performance)** — wann man Arenen einsetzt.
