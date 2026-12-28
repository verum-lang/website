---
title: Arenen für Parser-Bäume
description: "In großen Blöcken allozieren, gesammelt freigeben. Objektweises CBGR für Request-gebundene Arbeit umgehen."
locale: "de"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/de/docs/cookbook/arenas"
---

# Arenen {#arenas}

Eine Arena alloziert in O(1) durch Bump-Pointer-Fortschaltung, gibt niemals einzelne
Elemente frei und invalidiert jedes Objekt mit einem einzigen `reset()`-Aufruf auf einmal.

`GenerationalArena` implementiert **nicht** `Drop`: Der Speicher wird durch ein
explizites `destroy()` freigegeben, während `reset()` sämtliche ausgemusterten
Wachstums-Chunks freigibt, den aktiven Puffer zur Wiederverwendung behält und die
Generation erhöht. Keines von beiden geschieht automatisch beim Verlassen eines
Gültigkeitsbereichs.

**Wann eine Arena sinnvoll ist:**

- Parse-Bäume innerhalb eines einzelnen Parse-Vorgangs.
- Game-Loop-Objekte innerhalb eines einzelnen Frames.
- Request-gebundene Allokationen innerhalb einer einzelnen HTTP-Anfrage.
- Alles mit einer klar definierten „Batch-Lebensdauer“.

---

## Schnellstart {#quick-start}

Allozieren Sie Bytes aus einer wachstumsfähigen `GenerationalArena`, prüfen Sie
Zeigerbesitz und Allokationszähler, invalidieren Sie den gesamten Batch in O(1)
über `reset()` und geben Sie die zugrunde liegenden Puffer mit `destroy()` frei:

```verum
mount core.mem.{ArenaConfig, GenerationalArena};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.custom(4096, 0, 200));
    let addr = arena.alloc(64);
    assert(addr != 0);
    assert(arena.contains_ptr(addr));
    assert_eq(arena.alloc_count(), 1);
    let gen_before = arena.generation();
    arena.reset();
    assert(arena.generation() > gen_before);
    assert_eq(arena.used(), 0);
    arena.destroy();
    print("arenas ok");
}
```

## `GenerationalArena` {#generationalarena}

:::caution{title="Es ist eine Byte-Arena, keine Slotmap"}
`GenerationalArena` ist **nicht generisch**, und es gibt weder `ArenaHandle<T>` noch
`insert`, `get`, `get_mut` oder `remove`. Sie ist ein Bump-Allokator über
Byte-Chunks: `alloc` gibt eine rohe **Adresse** (`Int`) zurück, und ein einziger gemeinsamer
Generationszähler invalidiert bei `reset()` jede ausstehende Referenz auf einmal.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// Arena fester Größe (kein Wachstum):
let mut fixed = GenerationalArena.new(4096);       // Kapazität in BYTES

// Wachstumsfähige Arena mit unbegrenztem gepinntem Chunk-Wachstum (max_capacity = 0):
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 0 bei Fehlschlag
let aligned = arena.alloc_aligned(64, 32);         // kein automatisches Wachstum auf diesem Pfad

arena.used()        // allozierte Bytes über alle lebenden Chunks
arena.capacity()    // Byte-Kapazität über alle lebenden Chunks
arena.remaining()   // verbleibende Bytes im aktiven Chunk vor dem Wachstum
arena.alloc_count() // einzelne Allokationen seit dem letzten Reset
arena.generation()  // der Zeitstempel für eine ThinRef in diese Arena
arena.contains_ptr(addr)                           // prüft aktiven + ausgemusterte Chunks
```

Wenn der aktive Chunk einer wachstumsfähigen Arena voll ist, nutzt `alloc` **gepinntes
Chunk-Wachstum** (*chunked pinning growth*): Es alloziert einen neuen genullten Chunk und
pinnt den vorherigen Chunk an Ort und Stelle, statt bisherigen Speicher zu verschieben oder
freizugeben. Bestehende Rohzeiger und interne Regions-Handles bleiben daher über das Wachstum
hinweg an ihren exakten Adressen gültig, bis sie über `restore()` zurückgesetzt, über `reset()`
invalidiert oder über `destroy()` freigegeben werden. Der Wert `max_capacity = 0` in
`ArenaConfig.custom` erlaubt unbegrenztes Wachstum; jeder positive Wert für `max_capacity`
begrenzt die kombinierte Gesamtkapazität über alle lebenden Chunks.

`alloc_aligned` löst **kein** automatisches Wachstum aus: Es liefert `0`, wenn die
ausgerichtete Allokation die Kapazität des aktiven Chunks übersteigt, da frisch allozierte
Chunks lediglich die Basisausrichtung `ARENA_ALIGNMENT` (8 Bytes) garantieren und nicht
beliebige vom Aufrufer angeforderte Ausrichtungen. Dimensionieren Sie eine Arena, die höhere
Ausrichtung benötigt, vorab:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

Die Generation sorgt dafür, dass ein veralteter Zeiger *erkennbar* wird, statt unbemerkt
ins Leere zu zeigen. `arena.generation()` ist der Wert, der in eine über Arena-Speicher
gebildete `ThinRef` gestempelt wird, sodass die CBGR-Prüfung auf dieser Referenz nach einem
`reset()` mit `UseAfterFreeError` fehlschlägt, statt wiederverwendete Bytes zu lesen.

```verum
arena.reset();      // gibt ausgemusterte Chunks frei, setzt `used` des aktiven Chunks auf 0 zurück,
                    // behält den aktiven Puffer zur Wiederverwendung und erhöht die Generation
arena.destroy();    // gibt alle Chunks frei (ausgemusterte + aktiver)
```

---

## Kontextgebundene Allokation {#context-scoped-allocation}

`GenerationalArena` implementiert **nicht** `Allocator` und kann daher nicht an
`AllocationContext` gebunden werden. Der Bump-Allokator, der `Allocator` implementiert,
ist `MemStackAllocator` — die vier Implementierer von `Allocator` sind `GlobalAllocator`,
`TieredAllocator`, `SimpleAllocator` und `MemStackAllocator`.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` ist eine ANWEISUNG, kein Ausdruck: Der Block hat keinen Wert,
    // daher verlässt das Ergebnis ihn über eine außerhalb deklarierte Bindung.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // O(1)-Rücksetzung für den nächsten Parse
    Result.Ok(ast.unwrap())
}
```

Innerhalb des `provide`-Blocks leiten Funktionen mit `using [AllocationContext]` ihre
Allokationen über `bump`. Außerhalb des Blocks übernimmt wieder der umschließende
Provider. `bump.bytes_used()` und `bump.peak()` melden, wie viel von der Reservierung
der Batch tatsächlich verbraucht hat.

---

## Verschachtelte Gültigkeitsbereiche — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

Die Bereichsabgrenzung einer Arena ist explizit statt lexikalisch, und Verschachtelung
entsteht durch das Sichern und Wiederherstellen eines Snapshots:

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // gibt nach `mark` angelegte Chunks frei und spult den aktiven Bump-Zeiger zurück
```

`restore` spult über Chunk-Grenzen hinweg zurück, falls die Arena nach `mark` gewachsen ist:
Es gibt den aktuell aktiven Chunk sowie alle neueren ausgemusterten Chunks frei, macht den
Chunk des Snapshots wieder zum aktiven Chunk und setzt dessen Bump-Zeiger und `alloc_count`
zurück. `restore` gibt `Bool` zurück, und zwar **`false`**, wenn der Snapshot veraltet ist
(andere Arena, dazwischenliegendes `reset()` oder `destroy()`, oder ein Snapshot aus einem
verworfenen Rückspul-Zweig). Prüfen Sie den Rückgabewert, statt ihn zu verwerfen: Das Ergebnis
`false` bedeutet, dass das Zurückrollen nicht stattgefunden hat.

:::warning{title="restore ist schwächer als reset"}
`restore` spult zurück, **ohne** die Generation zu erhöhen. Rohreferenzen in den
zurückgerollten Bereich werden daher adressungültig (und freigegebene Chunks werden aus dem
Speicher-Mapping entfernt), bleiben für CBGR-Prüfungen aber generations-**gültig**.
`reset()` ist die Operation, die die Generation erhöht und veraltete Referenzen erkennbar
macht. Verwenden Sie `restore` nur dann, wenn keine Referenz über die Snapshot-Marke
hinaus entweicht.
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

Diesen Parse-Vorgang in `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)`
einzubetten verleiht kontextbewussten Allokationen ein arenabasiertes Profil: eine Reservierung
vorab statt CBGR-Aufbau pro Allokation und ein O(1)-Zurücksetzen am Ende. `NodeId` bleibt `Copy`,
sodass der Baum ohne Lebensdauer-Annotationen auskommt.

---

## Leistung {#performance}

Eine Arena übertrifft objektweise Heap-Allokation, wenn die Objekte klein sind und eine
klar abgegrenzte Batch-Lebensdauer teilen: Sie tauscht N einzelne Allokationen und
N CBGR-Header gegen Bump-Pointer-Allokation über zusammenhängende gepinnte Chunks und eine
einzelne Generationserhöhung bei `reset()`. Messen Sie Ihre Arbeitslast auf Ihrer Zielstufe
(`verum bench`), um den Gewinn gegenüber `Heap<T>`- und `List<T>`-Speicherung zu bestimmen.

---

## Fallstricke {#pitfalls}

- **Halten Sie keine Adresse über ein `reset()` oder `destroy()` hinaus.** Eine
  mit der alten Generation gestempelte Referenz schlägt bei der nächsten Dereferenzierung
  in der CBGR-Prüfung fehl — das ist die Arena bei ihrer Arbeit, kein Fehler, den man umgehen sollte.
- **`alloc` gibt im Fehlerfall `0` zurück** statt eines `Result`. Prüfen Sie stets auf `0`.
  Wachstumsfähige Konfigurationen wachsen über gepinntes Chunk-Wachstum, ohne frühere
  Allokationen zu verschieben; `alloc_aligned` wächst niemals und gibt `0` zurück, wenn der
  aktive Chunk die ausgerichtete Anforderung nicht aufnehmen kann.
- **`restore` gibt `false` zurück**, wenn ein Snapshot veraltet ist (etwa nach einem `reset()`
  oder einem verworfenen Rückspul-Zweig), und gibt nach dem Snapshot allozierte Chunks frei,
  ohne die Generation zu erhöhen. Verwerfen Sie dieses `Bool` nicht.
- **Rufen Sie `destroy()` explizit auf.** `GenerationalArena` besitzt keine
  `Drop`-Implementierung.
- **Arenen sind standardmäßig nicht threadsicher.** Nutzen Sie eine Arena pro Thread oder
  schützen Sie gemeinsamen Zugriff mit `Shared<Mutex<GenerationalArena>>`.
- **Verwenden Sie keine Arena für Daten, die den Batch überleben.** Ergebnisse,
  die entkommen, müssen vor dem Zurücksetzen oder dem Ende der Arena in regulären
  `Heap`/`Shared`-Speicher kopiert werden.

---

## Siehe auch {#see-also}

- **[mem → arena](/de/docs/stdlib/mem#generationalarena)**
- **[mem → das Allocator-Protokoll](/de/docs/stdlib/mem#allocator-protocol)** —
  was `provide AllocationContext` tatsächlich voraussetzt.
- **[mem → Capabilities](/de/docs/stdlib/mem#capabilities)** — die
  Capability-Bits, die zusammen mit der Generation gestempelt werden.
- **[Leistung](/de/docs/guides/performance)** — wann man Arenen einsetzt.
