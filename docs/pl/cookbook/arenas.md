---
title: "Areny dla drzew parsera"
description: "Alokacja zbiorcza, zwalnianie zbiorcze. Omijaj narzut CBGR na pojedynczy obiekt przy pracy w zakresie żądania."
locale: "pl"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/pl/docs/cookbook/arenas"
---

# Areny {#arenas}

Arena alokuje w czasie O(1) przez przesuwanie wskaźnika (bump-pointer), nigdy nie zwalnia pojedynczych elementów i unieważnia wszystkie obiekty naraz pojedynczym wywołaniem `reset()`.

`GenerationalArena` **nie** implementuje `Drop`: pamięć jest zwalniana przez jawne `destroy()`, natomiast `reset()` zwalnia wycofane segmenty wzrostu, zachowuje aktywny bufor do ponownego użycia i zwiększa generację. Żadna z tych operacji nie wykonuje się automatycznie przy wyjściu powiązania poza zakres.

**Kiedy sięgnąć po arenę:**

- Drzewa rozbioru w obrębie pojedynczego parsowania.
- Obiekty pętli gry w obrębie pojedynczej klatki.
- Alokacja o zakresie żądania w obrębie pojedynczego żądania HTTP.
- Wszystko, co ma dobrze zdefiniowany „wsadowy czas życia”.

---

## Szybki start {#quick-start}

Alokuj bajty z rosnącej areny `GenerationalArena`, potwierdź własność
wskaźnika oraz liczbę alokacji, unieważnij całą partię w czasie O(1) za
pomocą `reset()` i zwolnij bufory bazowe wywołaniem `destroy()`:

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

:::caution{title="To jest arena bajtowa, a nie slotmap"}
`GenerationalArena` **nie jest generyczna** i nie ma w niej `ArenaHandle<T>`, `insert`, `get`, `get_mut` ani `remove`. Jest to alokator typu bump na segmentach bajtów: `alloc` zwraca surowy **adres** (`Int`), a pojedynczy wspólny licznik generacji unieważnia naraz wszystkie istniejące referencje przy wywołaniu `reset()`.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// Arena o stałym rozmiarze (bez wzrostu):
let mut fixed = GenerationalArena.new(4096);       // pojemność w BAJTACH

// Arena rosnąca z nieograniczonym przypinanym wzrostem segmentowym (max_capacity = 0):
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 0 w razie niepowodzenia
let aligned = arena.alloc_aligned(64, 32);         // brak automatycznego wzrostu na tej ścieżce

arena.used()        // bajty zaalokowane we wszystkich aktywnych segmentach
arena.capacity()    // pojemność w bajtach wszystkich aktywnych segmentów
arena.remaining()   // pozostałe bajty w aktywnym segmencie przed wzrostem
arena.alloc_count() // pojedyncze alokacje od ostatniego reset()
arena.generation()  // znacznik dla ThinRef wskazującego w tę arenę
arena.contains_ptr(addr)                           // sprawdza segmenty aktywne + wycofane
```

Gdy aktywny segment rosnącej areny się zapełni, `alloc` stosuje **przypinany wzrost segmentowy (chunked pinning growth)**: alokuje nowy wyzerowany segment i przypina poprzedni w miejscu zamiast relokować lub zwalniać wcześniejszą pamięć. Istniejące surowe wskaźniki oraz wewnętrzne uchwyty regionów zachowują więc ważność pod swoimi dokładnymi adresami mimo wzrostu aż do cofnięcia przez `restore()`, unieważnienia przez `reset()` albo zwolnienia przez `destroy()`. Ustawienie `max_capacity = 0` w `ArenaConfig.custom` dopuszcza nieograniczony wzrost; każda dodatnia wartość `max_capacity` ogranicza łączną pojemność wszystkich aktywnych segmentów.

`alloc_aligned` **nie** uruchamia automatycznego wzrostu: zwraca `0`, jeśli wyrównana alokacja przekracza pojemność aktywnego segmentu, ponieważ nowo alokowane segmenty gwarantują jedynie wyrównanie bazowe `ARENA_ALIGNMENT` (8-bajtowe), a nie dowolne wyrównania żądane przez wywołującego. Jeśli arena wymaga większego wyrównania, nadaj jej odpowiedni rozmiar z góry:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

Generacja jest tym, co czyni nieaktualny wskaźnik *wykrywalnym*, zamiast pozostawiać go po cichu wiszącym. `arena.generation()` to wartość wpisywana jako znacznik do `ThinRef` utworzonego na pamięci areny, tak aby po `reset()` sprawdzenie CBGR na tej referencji zawiodło z błędem `UseAfterFreeError`, zamiast odczytać ponownie wykorzystane bajty.

```verum
arena.reset();      // zwalnia wycofane segmenty, cofa `used` aktywnego segmentu do 0,
                    // zachowuje aktywny bufor do ponownego użycia i zwiększa generację
arena.destroy();    // zwalnia wszystkie segmenty (wycofane + aktywne)
```

---

## Alokacja w zakresie kontekstu {#context-scoped-allocation}

`GenerationalArena` **nie** implementuje `Allocator`, więc nie można jej powiązać z `AllocationContext`. Alokatorem typu bump, który implementuje `Allocator`, jest `MemStackAllocator` — czterema implementacjami `Allocator` są `GlobalAllocator`, `TieredAllocator`, `SimpleAllocator` oraz `MemStackAllocator`.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` jest INSTRUKCJĄ, a nie wyrażeniem: blok nie ma wartości,
    // więc wynik opuszcza go przez powiązanie zadeklarowane na zewnątrz.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // cofnięcie w O(1) dla kolejnego parsowania
    Result.Ok(ast.unwrap())
}
```

Wewnątrz bloku `provide` funkcje deklarujące `using [AllocationContext]` kierują swoje alokacje przez `bump`. Poza blokiem przywracany jest nadrzędny dostawca. `bump.bytes_used()` i `bump.peak()` raportują, ile z rezerwacji faktycznie zużyła dana partia.

---

## Zagnieżdżone zakresy — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

Zakresowanie areny jest jawne, a nie leksykalne, zaś zagnieżdżanie uzyskuje się przez zapisanie i przywrócenie migawki:

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // zwalnia segmenty po znaczniku i cofa aktywny wskaźnik
```

`restore` cofa się przez granice segmentów, jeśli arena urosła po utworzeniu `mark`: zwalnia bieżący aktywny segment i wszystkie nowsze wycofane segmenty, przywraca segment z migawki jako aktywny oraz cofa jego wskaźnik alokacji i `alloc_count`. `restore` zwraca `Bool` i zwraca **`false`**, gdy migawka jest nieaktualna (inna arena, wywołane w międzyczasie `reset()` lub `destroy()` albo migawka z odrzuconej gałęzi cofnięcia). Sprawdzaj wartość zwracaną zamiast ją ignorować: wynik `false` oznacza, że cofnięcie nie nastąpiło.

:::warning{title="restore jest słabsze niż reset"}
`restore` cofa **bez** zwiększania generacji. Surowe referencje do cofniętego przedziału stają się więc niepoprawne adresowo (a zwolnione segmenty zostają odmapowane), pozostając jednocześnie **poprawnymi** generacyjnie dla sprawdzeń CBGR. To `reset()` jest operacją, która zwiększa generację i czyni nieaktualne referencje wykrywalnymi. Używaj `restore` wyłącznie wtedy, gdy żadna referencja nie ucieka poza znacznik migawki.
:::

---

## Wzorzec — parser z areną {#pattern-parser-with-arena}

Ponieważ arena operuje na bajtach i adresach, typowane drzewo nad nią buduje się tak jak każde drzewo oparte na indeksach: węzły rezydują w `List`, a arena zabezpiecza wsadowy czas życia zamiast pojedynczych węzłów. Tożsamością węzła przekazywaną w parserze jest indeks, a nie uchwyt areny.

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

Otoczenie tego parsowania przez `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)` nadaje alokacjom świadomym kontekstu profil przypominający arenę: jedna rezerwacja z góry zamiast konfigurowania CBGR dla każdej alokacji oraz cofnięcie w O(1) na końcu. `NodeId` pozostaje `Copy`, dzięki czemu drzewo nie niesie adnotacji czasu życia.

---

## Wydajność {#performance}

Arena przewyższa wydajnością alokację pojedynczych obiektów na stercie, gdy obiekty są małe i dzielą dobrze ograniczony wsadowy czas życia: wymienia N pojedynczych alokacji i N nagłówków CBGR na alokację przez przesuwanie wskaźnika w ciągłych przypiętych segmentach oraz jedno zwiększenie generacji przy `reset()`. Przetestuj swoje obciążenie na docelowym poziomie (`verum bench`), aby zmierzyć zysk względem przechowywania w `Heap<T>` i `List<T>`.

---

## Pułapki {#pitfalls}

- **Nie przetrzymuj adresu po `reset()` ani `destroy()`.** Referencja oznaczona starą generacją nie przejdzie sprawdzenia CBGR przy kolejnej dereferencji — to poprawne działanie areny, a nie błąd do obejścia.
- **`alloc` zwraca `0` w razie niepowodzenia**, a nie `Result`. Zawsze sprawdzaj pod kątem `0`. Konfiguracje rosnące powiększają się przez przypinany wzrost segmentowy bez przenoszenia wcześniejszych alokacji; `alloc_aligned` nigdy nie rośnie i zwraca `0`, jeśli aktywny segment nie pomieści wyrównanego żądania.
- **`restore` zwraca `false`**, gdy migawka jest nieaktualna (na przykład po `reset()` lub z odrzuconej gałęzi cofnięcia), i zwalnia segmenty zaalokowane po migawce bez zwiększania generacji. Nie ignoruj tej wartości `Bool`.
- **Wywołuj `destroy()` jawnie.** `GenerationalArena` nie ma implementacji `Drop`.
- **Areny nie są domyślnie bezpieczne wątkowo.** Używaj jednej areny na wątek albo chroń wspólny dostęp za pomocą `Shared<Mutex<GenerationalArena>>`.
- **Nie używaj areny do danych, które przeżywają partię.** Uciekające wyniki muszą zostać skopiowane do zwykłej pamięci `Heap`/`Shared`, zanim arena zostanie zresetowana lub zakończy życie.

---

## Zobacz też {#see-also}

- **[mem → arena](/pl/docs/stdlib/mem#generationalarena)**
- **[mem → protokół alokatora](/pl/docs/stdlib/mem#allocator-protocol)** — czego faktycznie wymaga `provide AllocationContext`.
- **[mem → uprawnienia](/pl/docs/stdlib/mem#capabilities)** — bity uprawnień zapisywane obok generacji.
- **[Wydajność](/pl/docs/guides/performance)** — kiedy używać aren.
