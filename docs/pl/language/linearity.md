---
sidebar_position: 8
title: "Typy liniowe i afiniczne"
description: "Zasoby jednokrotnego i co najwyżej jednokrotnego użycia na poziomie typów, egzekwowane w czasie kompilacji przy zerowym narzucie w czasie wykonania."
locale: "pl"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/pl/docs/language/linearity"
---

# Liniowość — typy liniowe i afiniczne {#linearity-linear-and-affine-types}

> **TL;DR.** Wartość *liniowa* musi zostać skonsumowana **dokładnie raz**. Wartość *afiniczna* może zostać skonsumowana **co najwyżej raz**. Zwykła wartość jest **nieograniczona** (używana zero lub więcej razy). Liniowość jest własnością czasu kompilacji — znika w czasie wykonania.

```verum
type affine FileHandle is { fd: Int };   // może zostać porzucony, nie może być powielany
type linear Promise<T> is { pending: Shared<Cell<T>> }; // musi zostać rozwiązana
type Point is { x: Int, y: Int };        // zwykły — swobodne kopiowanie i porzucanie
```

:::caution{title="Zwalnianie zasobów"}
Modyfikatory zasobów ograniczają sposób użycia wartości; same w sobie nie gwarantują jednak, że jej destruktor wykona się poprawnie na każdej ścieżce wykonania. Zarówno interpreter, jak i natywny kod AOT obsługują destrukturyzację posiadanych krotek afinicznych i liniowych (`let (key, value) = entry;`, w tym częściową `(key, _)`), a interpreter obsługuje przenoszenie ze rozwiązanych zmiennych lokalnych afinicznych do rekordów i wariantów. Wywołania generyczne, własność w pulach oraz ogólne automatyczne niszczenie obiektów w programach natywnych pozostają niepełne. Przed poleganiem na wyjściu z zakresu w celu zamknięcia uchwytu lub zwolnienia blokady należy sprawdzić kontrakt zwalniania danego API. Zobacz [status implementacji](#implementation-status).
:::

## Szybki start {#quick-start}

Zadeklaruj zasób `affine` (bezpiecznie zwalniany przy wyjściu z zakresu) obok
zasobu `linear` (`OneTimeTicket`), który musi zostać skonsumowany dokładnie
raz przez `redeem`:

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

## Dlaczego liniowość? {#why-linearity}

Większość systemów typów śledzi, **czym** jest wartość. Liniowość dodaje ortogonalne pytanie: **ile razy** można jej użyć. To dokładnie to pytanie, które zadajemy, gdy wartość reprezentuje *zasób*:

| Zasób | Problem bez liniowości | Zamierzony kontrakt zasobu |
|---|---|---|
| Uchwyt pliku | Podwójne zamknięcie / wyciek | Zamknięcie wykonuje się **dokładnie** (liniowy) lub **co najwyżej** (afiniczny) raz |
| Strażnik blokady | Odblokowanie dwa razy / nigdy | `MutexGuard` nie może uciec poza region, który przejął blokadę |
| Połączenie sieciowe | Wycieki gniazd | Każde `Connection` kończy się w `.close()` — statycznie |
| Transakcja bazodanowa | Przypadkowe podwójne zatwierdzenie | `Tx` konsumowane przez `commit()` lub `rollback()`, nigdy przez oba |
| Kryptograficzne nonce | Ponowne użycie nonce | `Nonce` jest liniowe — ponowne użycie jest błędem typu |
| Fizyczna zdolność (capability) | Przypadkowe powielenie | `AdminToken` używany raz na operację |
| Bufor GPU | Zwolnienie po odmapowaniu | Mapowanie konsumuje bufor, odmapowanie go przywraca |
| Nadawca jednorazowy | Dwukrotne wysłanie | `oneshot.Sender<T>` przenosi się do `.send(v)` i znika |

Odpowiedź Verum — inspirowana **podstrukturalną teorią typów** (Girard, Wadler) oraz **Linear Haskell** — to atrybut pierwszej klasy na definicji typu. Kompilator odmawia wówczas powielania lub porzucania wartości, które nie powinny być powielane ani porzucane.

### Porównanie z alternatywami {#compared-with-alternatives}

| Podejście | Ograniczenia | Verum |
|---|---|---|
| Move/borrow w Ruście | Liniowość jest niejawna — każdy typ niebędący `Copy` jest afiniczny, bez możliwości zakazania porzucania. Cecha `Drop` wykonuje się przy wyjściu z zakresu. | Jawne `linear` wymusza konsumpcję; `affine` odpowiada domyślnemu zachowaniu Rusta. |
| C++ `unique_ptr` | Brak powielania, ale wstawiane przez kompilator destruktory oznaczają, że **zawsze** następuje porzucenie — brak sprawdzenia „musi zostać skonsumowany”. | `linear` statycznie dowodzi konsumpcji. |
| Haskell `LinearTypes` | Liniowość jest na strzałce (`a %1 -> b`), nie na typie. Rozwlekła propagacja. | Liniowość na **typie** — propaguje się automatycznie przez rekordy i warianty. |
| Typy sesyjne (np. `session-haskell`) | Osobny DSL, trudny do mieszania ze zwykłym kodem. | Typy sesyjne stają się zwykłymi wartościami liniowymi — jeden model. |
| Menedżery zasobów czasu wykonania | Podwójne zamknięcie wyłapywane w czasie wykonania, jeśli w ogóle. | Wyłapywane przez kontroler typów przed uruchomieniem programu. |

## Trzy rodzaje zasobów {#the-three-resource-kinds}

Każdy typ w Verum ma swój **rodzaj zasobu** (resource kind) — klasyfikację wyprowadzaną przez kompilator z definicji typu.

```
ResourceKind = Copy      // nieograniczone użycie
             | Affine    // co najwyżej raz
             | Linear    // dokładnie raz
```

Reguły:

- Zwykła wartość ma użycie **nieograniczone**. Dla ograniczenia `T: Copy` kontroler weryfikuje kanoniczną implementację `Copy` względem przechowywanych pól i ładunków wariantów. Niezmienną referencję można powielać. Referencje wyłączne oraz ładunki afiniczne lub liniowe są odrzucane. Pole generyczne typu `T` wymaga świadectwa, że `T: Copy`. Specjalizacja `Drop` może współistnieć, jeśli jej argumenty typowe wykluczają każdy przypadek objęty przez `Copy`.
- Typ jest **Afiniczny** (`Affine`), jeśli zadeklarowano go jako `affine` **lub** dowolne jego pole jest afiniczne.
- Typ jest **Liniowy** (`Linear`), jeśli zadeklarowano go jako `linear` **lub** dowolne jego pole jest liniowe.

Jest to *reguła zarażania*: kontenery strukturalne **dziedziczą** najsilniejszą dyscyplinę zasobów spośród wszystkich swoich ładunków. Dzięki temu liniowość komponuje się bez dodatkowych adnotacji.

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile jest automatycznie typu Affine — ładunek Some jest Affine
```

## Składnia {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

Chociaż Verum wyznacza jedynie `let`, `fn` oraz `is` jako swoje główne słowa
kluczowe, zarówno `linear`, jak i `affine` są zastrzeżonymi tokenami w lekserze
i są odrzucane na pozycji wiązania zmiennej (`E071`).

### Przykłady składniowe {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// typ generyczny z zawartością świadomą liniowości
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>> jest automatycznie Linear przez zarażenie.
```

## Pierwszy przykład — niezamykalne pliki {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f został przeniesiony do tego wywołania; został skonsumowany.
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

Użycie:

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // pożyczenie, nie konsumuje
    close(f);                    // konsumpcja dokładnie tutaj
    // close(f); // BŁĄD: f został już skonsumowany
}
```

Jeśli zapomnisz o `close(f)`, `f` zostanie po prostu *porzucony* — na co `affine` zezwala. Jeśli chcesz uczynić zamykanie **obowiązkowym**, zadeklaruj typ jako liniowy:

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // BŁĄD na końcu zakresu: f jest wartością liniową i nie został skonsumowany
}
```

Ten sam program przestaje się kompilować, dopóki nie wywołasz `close(f)` na każdej ścieżce przepływu sterowania.

## Przenoszenie, pożyczanie, konsumowanie {#moving-borrowing-consuming}

Na każdej wartości istnieją trzy operacje; liniowość zmienia to, które z nich są dozwolone.

| Operacja | Copy | Affine | Linear |
|---|---|---|---|
| Niejawne kopiowanie `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| Przeniesienie `let b = a; use(b)` | ✓ | ✓ | ✓ |
| Porzucenie (koniec zakresu, brak konsumenta) | ✓ | ✓ | ✗ |
| Pożyczenie `&a` / `&mut a` | ✓ | ✓ | ✓ |
| Dopasowanie wzorca bez wiązania | ✓ | ✓ | ✗ |

Pożyczanie jest **zawsze** dozwolone niezależnie od liniowości. Referencja nigdy nie konsumuje swojego celu:

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` przyjmuje referencję współdzieloną; wywołujący nadal jest właścicielem liniowego połączenia po powrocie z wywołania.

## Konsumowanie przez dopasowanie wzorca {#consuming-by-pattern-matching}

Destrukturyzacja liniowego rekordu konsumuje go i zwraca pola pojedynczo, każde z jego własnym rodzajem zasobu:

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o zostaje skonsumowane; slot jest Linear
    slot.take().unwrap()         // slot zostaje skonsumowane tutaj
}
```

Dla liniowego typu *wariantowego* każda gałąź dopasowania musi skonsumować ładunek:

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // konsumuje sock
    Live(conn)      => conn.shutdown(),  // konsumuje conn
    Closed          => {},                // nic do skonsumowania
}
```

Kompilator weryfikuje, czy **każda** gałąź rozlicza się z ładunku. Przejście bez skonsumowania ładunku jest błędem typu (dla typu liniowego) albo ostrzeżeniem (dla typu afinicznego + `@must_use`).

## Rozdzielanie wartości liniowej {#splitting-a-linear-value}

Czasami jedna wartość liniowa musi stać się dwiema, na przykład przy rozdzieleniu połączenia dupleksowego na stronę czytającą i piszącą:

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

Obie zwrócone połówki dziedziczą liniowość, więc wywołujący nadal musi skonsumować każdą z nich.

Destrukturyzacja nazwanej posiadanej krotki afinicznej lub liniowej (`let (key, value) = entry;`, w tym częściowe wzorce takie jak `let (key, _) = entry;` oraz przezroczyste aliasy typów) przenosi własność każdego związanego składnika bezpośrednio bez klonowania i wycofuje pominięte składniki na wyjściu z zakresu zarówno w Poziomie 0, jak i w natywnym AOT Poziomu 1. Wyciągnięcie składnika afinicznego lub liniowego z dereferencjonowanego pożyczenia albo przez nieuprawnione przeniesienie pola pozostaje odrzucane.

## Pożyczanie wartości liniowej {#borrowing-a-linear-value}

Liniowość **nie** psuje referencji. Pożyczenie `&T` lub `&mut T` do liniowego `T` pozostaje swobodnie kopiowalną referencją przez cały czas swojego życia:

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db nadal żyje i jest liniowe; musi zostać skonsumowane poniżej
    db.close();
}
```

Praktyczna zasada: **liniowość rządzi własnością, referencje rządzą czasem życia.** Komponują się ortogonalnie, a CBGR (referencje generacyjne oparte na uprawnieniach) zapewnia bezpieczeństwo czasu życia bez odśmiecacza (GC).

## Liniowe strzałki funkcyjne {#linear-function-arrows}

Verum stosuje liniowość na poziomie typów, a nie na poziomie strzałek. Jest jednak jeden przypadek, w którym strzałka ma znaczenie: **konsumenci wyższego rzędu**. Domknięcie konsumujące liniowy argument nie może samo zostać powielone, w przeciwnym razie jego pojedynczy argument zostałby skonsumowany dwukrotnie. Kompilator wnioskuje to automatycznie:

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// Przekazane domknięcie jest traktowane jako przechwytujące liniowo,
// jeśli przenosi wartość liniową do swojego środowiska.
```

Rzadko trzeba o tym myśleć jawnie; reguły przechwytywania domknięć automatycznie wyprowadzają właściwy rodzaj.

## Liniowość i kod asynchroniczny {#linearity-and-async}

Funkcja `async fn` przyjmująca parametr liniowy konsumuje go raz w momencie
wywołania. Uruchomienie zadania (`spawn`), które przechwytuje dane liniowe,
tworzy uchwyt zadania, którego nie można oczekiwać (`await`) ani powielać
więcej niż raz:

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // BŁĄD: task przechwytuje dane liniowe i został już oczekiwany
}
```

Zadanie lub `Future<T>`, które przechwytuje dane liniowe, dziedziczy liniowość
i musi zostać skonsumowane raz.

## Wzorce: kanoniczne liniowe API {#patterns-canonical-linear-apis}

### Typestate przez liniowe parametry self {#typestate-via-linear-self-parameters}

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

Każde przejście **konsumuje** stary stan i **produkuje** nowy. Kompilator dowodzi, że nigdy nie można wysłać danych na zamkniętym połączeniu ani zamknąć go dwukrotnie.

### Budowniczy z kompletnością w czasie kompilacji {#builder-with-compile-time-completeness}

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

Metodę `.build()` można wywołać dopiero po `.host(..)` i `.auth(..)`. Pośrednie obiekty budowniczego są liniowe, więc nie można ich porzucić w połowie drogi.

### Kanały jednorazowe {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // konsumuje Sender, nie można wysłać dwukrotnie
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### Tokeny uprawnień {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n skonsumowane; niemożliwe do ponownego użycia
    ...
}
```

Ponowne użycie nonce — klasyczna kryptograficzna pułapka — staje się *błędem typu*. Bez sprawdzeń w czasie wykonania, bez polegania na dyscyplinie podczas przeglądu kodu.

## Współdziałanie z innymi mechanizmami {#interaction-with-other-features}

### Z typami uściślającymi {#with-refinement-types}

Liniowość i uściślenia są ortogonalne. Można utworzyć uściślony typ liniowy:

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

Uściślenie jest sprawdzane przez SMT; liniowość jest sprawdzana przez moduł śledzenia zasobów. Żadne z nich nie zastępuje drugiego.

### Z systemem kontekstów {#with-context-system}

Wartość liniowa przechodząca przez granicę kontekstu nadal pozostaje liniowa:

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx skonsumowane przez action, albo action zwraca błąd
}
```

### Z CBGR (referencjami trójpoziomowymi) {#with-cbgr-three-tier-references}

Referencje nie konsumują wartości niezależnie od poziomu:

| Referencja | Współdziałanie z liniowym `T` |
|---|---|
| `&T` | Pożycza liniowe `T` bez konsumowania. Czas życia zarządzany przez CBGR. |
| `&mut T` | Pożycza na wyłączność; wywołujący odzyskuje własność po zakończeniu pożyczenia. |
| `&checked T` | Ta sama semantyka; dowód czasu życia w czasie kompilacji. |
| `&unsafe T` | Wywołujący musi ręcznie udokumentować, dlaczego pożyczenie nie narusza liniowości. |

### Z kowzorcami {#with-copatterns}

Strumień `cofix` może produkować wartości liniowe, jeśli konsument napędza go w sposób liniowy. W ten sposób generatory `async` zachowują semantykę jednorazowości.

## Typowe pułapki {#common-pitfalls}

### „Nie mogę użyć `match`, bo każda gałąź przenosi wartość” {#i-can-t-use-match-because-every-arm-moves-the-value}

O to właśnie chodzi. Jeśli każda gałąź wyprowadza wartość liniową na zewnątrz, kompilator jest usatysfakcjonowany. Jeśli niektóre gałęzie nie konsumują wartości, pojawia się błąd — i jest to rzeczywisty błąd: wyciek zasobu na tej ścieżce.

### „Muszę współdzielić wartość liniową między zadaniami” {#i-need-to-share-a-linear-value-between-tasks}

Nie można — naruszyłoby to zasadę jednokrotnej konsumpcji. Należy ją opakować w `Shared<Cell<T>>` albo przesłać kanałem do zadania konsumenta. „Współdzielona własność” i „liniowość” są sprzeczne; wartości liniowe należą do dokładnie jednego konsumenta.

### „Chcę liniowości, ale moje pole ma typ `Int`, który jest Copy” {#i-want-linear-but-my-field-is-int-which-is-copy}

Liniowość propaguje się **w górę**, nie **w dół**. Liniowy rekord może zawierać pola `Copy`; odczytanie tych pól przez dopasowanie wzorca konsumuje rekord i uwalnia typy prymitywne. Typy prymitywne mogą być następnie swobodnie używane.

### „W Ruście `Drop` uruchamia za mnie destruktory — dlaczego w Verum jest inaczej?” {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

Słowo kluczowe `linear` w Verum celowo zakazuje tej wygody, ponieważ **ciche porzucenia ukrywają błędy**. Jeśli potrzebujesz automatycznego czyszczenia przy wyjściu z zakresu, użyj `affine` w połączeniu z atrybutem `@must_use` — kompilator wyświetli ostrzeżenie, ale nie zatrzyma kompilacji.

### „Zapomniałem skonsumować wartości w jednej gałęzi `if`” {#i-forgot-to-consume-in-one-branch-of-an-if}

Kontroler zasobów wymaga, aby wartość liniowa została skonsumowana wzdłuż **każdej** osiągalnej ścieżki przepływu sterowania. Jeśli jedna gałąź konsumuje `tx` (na przykład `tx.commit()`), a druga przechodzi dalej bez jego skonsumowania, kompilator odrzuca funkcję. Należy albo skonsumować `tx` w każdej gałęzi (`tx.commit()` lub `tx.rollback()`), albo przenieść wywołanie konsumujące za wyrażenie `if`.

## Liniowość i typy generyczne {#linearity-and-generics}

Parametr generyczny `T: Any` jest dozwolony niezależnie od rodzaju zasobu `T`, ale kompilator propaguje ograniczenia rodzaju:

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

Przy wywołaniu z liniowym `T` argument `v` musi trafić do dokładnie jednego użycia — w tym przypadku do `Some(v)`, co stanowi jedno użycie. Kod generyczny nie wnika w szczegóły; robi to konkretna instancjacja.

Aby jawnie wymagać określonego rodzaju, należy użyć **ograniczenia liniowości**:

```verum
fn drop_silently<T: Affine>(_: T) {}
// wywoływalne tylko wtedy, gdy T jest Copy lub Affine, nigdy Linear
```

Funkcja wymagająca niejawnego powielania nieznanego parametru może wymagać `T: Copy`. Wywołujący musi dostarczyć pasującą deklarację.

Skompilowane interfejsy deklaracji zachowują źródłowe typy parametrów i wyników oddzielnie od wymazanych konwencji wywołania. Wyniki konstruktorów oraz ograniczenia wywoływalne mogą zatem dostarczać generycznych świadectw własności po serializacji, konsolidacji i specjalizacji. Brakujące świadectwo deklaracji pozostaje nieznane; wymazany typ zwracany lub tekstowa wskazówka typu nie mogą autoryzować przeniesienia własności. To zachowanie metadanych nie ustanawia jeszcze pełnego generycznego czyszczenia ani kompletnego pokrycia natywnych destruktorów.

## Liniowość i protokoły {#linearity-and-protocols}

Metody protokołów mogą przyjmować `self`, `&self` lub `&mut self`. Na typie liniowym `fn(self)` **konsumuje** odbiorcę:

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // konsumuje
    fn size(&self) -> Int { fs_size(self.fd) } // pożycza
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

Protokoły, które mają być implementowalne przez typy liniowe, muszą starannie deklarować odbiorcę — w przeciwnym razie implementatorzy nie będą mogli dostarczyć danej metody.

## Status implementacji {#implementation-status}

| Funkcja | Status | Uwagi |
|---|---|---|
| `linear` / `affine` w `type_def` | **Stabilne** | deklarowane na poziomie typu |
| Śledzenie rodzaju zasobu | **Stabilne** | trzy rodzaje: Copy / Affine / Linear |
| Reguła zarażania (rodzaj wyznaczany przez pola) | **Stabilne** | rekord dziedziczy najsurowszy rodzaj swoich pól |
| Jednokrotna konsumpcja na liniowym `self` | **Stabilne** | egzekwowane podczas wnioskowania |
| Kontrola porzucania w gałęziach `if`/`match` | **Dojrzewające** | każda gałąź musi konsumować / przenosić równoważnie |
| Kontrola porzucania w pętlach | **Eksperymentalne** | objęte zestawem testów liniowości |
| Ograniczenia rodzajów `Linear` / `Affine` w typach generycznych | **Eksperymentalne** | parser je rozumie, wnioskowanie częściowe |
| Destrukturyzacja krotek afinicznych i liniowych | **Obsługiwane** | nazwane posiadane zmienne lokalne, parametry, częściowe `(k, _)` oraz przezroczyste aliasy w Poziomie 0 i natywnym AOT Poziomu 1 |
| Przeniesienie afiniczne do rekordów i wariantów | Częściowe | rozwiązane deklaracje lokalne w interpreterze; własność generyczna pozostaje niepełna |
| Automatyczne niszczenie w kodzie natywnym | Niepełne | modyfikator zasobu nie stanowi gwarancji wykonania natywnego destruktora |
| Strzałki polimorficzne pod względem liniowości | Nieobsługiwane | — |

Przykłady testowe zgodności znajdują się w `vcs/specs/L0-critical/memory-safety/`
(w tym `cbgr-analysis/linear_types.vr` oraz
`linear_unconsumed_on_one_branch.vr`). Kontrola użycia w czasie kompilacji i
zwalnianie zasobów w czasie wykonania to osobne wymagania; przejście jednego
nie oznacza spełnienia drugiego.

## Często zadawane pytania {#faq}

**Czy liniowość jest dziedziczona przez `&T`?** Nie. Referencje są zawsze nieograniczone; śledzony jest wyłącznie właściwy właściciel.

**Czy mogę zaimplementować `Clone` dla typu liniowego?** Tak. Jawne `clone` może utworzyć świeży zasób niosący własne zobowiązanie do konsumpcji. Zadeklarowanie kanonicznego znacznika `Copy` na tej samej przestrzeni liniowej skutkuje błędem `E405`.

**Czy liniowość wpływa na wydajność w czasie wykonania?** Nie. Jest to dyscyplina czasu kompilacji. Wygenerowany kod jest identyczny z tym, co programista napisałby ręcznie.

**A co z `Shared<T>` i `Heap<T>`?** `Shared<T>` zlicza referencje i dlatego jest powielalne, więc nie może bezpośrednio opakowywać liniowego ładunku. `Heap<T>` jest unikalnym posiadającym opakowaniem i swobodnie przenosi ładunki liniowe.

**Czym to się różni od własności w Ruście?** Typy w Ruście niebędące `Copy` są już afiniczne — tylko do przenoszenia, z możliwością porzucenia. Verum dodaje poziom **liniowy** dla typów, które muszą zostać skonsumowane, i czyni oba poziomy deklaracjami pierwszej klasy na samym typie.

**Czy mogę mieszać pola liniowe i nieliniowe?** Tak. Rodzaj rekordu jest najsilniejszym z rodzajów jego pól. Odczytanie pola nieliniowego przez dopasowanie wzorca konsumuje cały rekord.

## Zobacz też {#see-also}

- [Referencje i CBGR](./references.md) — jak pożyczenia współdziałają z liniowością.
- [Model pamięci](./memory-model.md) — semantyka przenoszenia/kopiowania/porzucania w Verum.
- [Przepis typestate w książce kucharskiej](../cookbook/shape-safe.md) — kompletny przykład typestate.
- [System kontekstów](./context-system.md) — wstrzykiwanie zależności przyjazne dla liniowości.
