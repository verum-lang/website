---
sidebar_position: 28
title: Typy uprawnień
description: "Bezpieczne typowo osłabianie uprawnień za pomocą T with [Read, Write, ...]."
locale: "pl"
canonicalId: "language/capability-types"
canonicalSha256: "52d226786bd59cd2"
slug: "/pl/docs/language/capability-types"
---

# Typy uprawnień {#capability-types}

Verum posiada dwa uzupełniające się mechanizmy wstrzykiwania zależności:

- **Konteksty** (`using [Database, Logger]`) — *jakich* zasobów funkcja
  potrzebuje.
- **Uprawnienia** (`Database with [Read]`) — *co* funkcja ma prawo robić
  z zasobem, który już posiada.

Typy uprawnień zawężają efektywne API typu na poziomie typów, zanim
dojdzie do jakiegokolwiek wywołania. `Database with [Read]` **nie może**
wywołać `.write(...)` — nie z powodu sprawdzenia w czasie wykonania, lecz
dlatego, że rozwiązywanie metod odmawia odnalezienia tego symbolu.

## Szybki start {#quick-start}

Wyraź już dziś jawną granicę uprawnień za pomocą `context`, `using [...]` oraz `provide`:

```verum
/// Explicit context capability boundary using `context`, `using [...]`, and `provide`.
context ReadStore {
    fn get_flag(&self, key: &Text) -> Bool;
}

type StaticFlags is { enabled: Bool };

implement StaticFlags {
    fn get_flag(&self, _key: &Text) -> Bool { self.enabled }
}

fn is_feature_on(name: &Text) -> Bool using [ReadStore] {
    ReadStore.get_flag(name)
}

fn main() {
    provide ReadStore = StaticFlags { enabled: true };
    let key = "fast_path";
    assert(is_feature_on(&key));
    print("capability-types explicit context check: enabled");
}
```

## Porównanie trzech warstw uprawnień {#three-capability-layers-compared}

| Mechanizm | Składnia / Moduł | Kiedy egzekwowany | Co kontroluje |
|---|---|---|---|
| **System kontekstów (DI)** | `using [Database, Logger]` + `provide` | Wiązanie w czasie kompilacji + odczyt w przestrzeni zadania | *Do jakich* zależności usługowych funkcja ma dostęp |
| **Typy uprawnień** | `Database with [Read]` | Rozwiązywanie metod w czasie kompilacji (0 ns) | *Jakie operacje* są widoczne na uchwycie będącym już w zakresie (wyłącznie zawężanie) |
| **`epoch_caps` CBGR i `PermissionRouter`** | Bity uprawnień `ThinRef` / `core.security.permission` | Sprawdzenie w czasie wykonania na granicy pamięci/OS | Prawa odczytu/zapisu/delegacji wskaźnika oraz polityka zasobów systemu operacyjnego |

## Składnia {#syntax}

```ebnf
capability_type = path_type , 'with' , capability_list ;
capability_list = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item = capability_name | capability_or_expr ;
capability_or_expr = capability_name , '|' , capability_name , { '|' , capability_name } ;
```

Przykład:

```verum
fn stats(db: Database with [Read]) -> Stats {
    // db.query(...) działa (uprawnienie Read zapewnia .query)
    // db.write(...) zostaje odrzucone podczas sprawdzania typów
}
```

## Wbudowany słownik uprawnień {#the-built-in-capability-vocabulary}

Z gramatyki:

```
Read | Write | ReadWrite | Admin | Transaction
Network | FileSystem | Query | Execute
Logging | Metrics | Config | Cache | Auth
```

Dowolny `identifier` może służyć jako własne uprawnienie, więc kod
użytkownika nie jest ograniczony do listy wbudowanej — elementy wbudowane
są po prostu konwencjami znanymi kompilatorowi, z których korzysta
biblioteka standardowa.

## Podtypowanie {#subtyping}

Typ uprawnień o **nadzbiorze** uprawnień jest podtypem typu mającego
ich mniej:

```
T with [A, B, C]  <:  T with [A, B]  <:  T with [A]
```

Listy uprawnień muszą zawierać co najmniej jedno uprawnienie — puste `T with []` jest odrzucane przez parser z błędem `error<E076>` (użyj zwykłego `T`, gdy nie jest potrzebny żaden kwalifikator uprawnień).

Jest to podstawa **automatycznego osłabiania** w miejscach wywołań.
Nigdy nie piszesz konwersji — kompilator sprawdza, czy uprawnienia
wymagane przez wywoływaną funkcję są podzbiorem tych, które dostarcza
wywołujący.

```verum
fn audit(db: Database with [Read, Write, Admin])
    using [AuditLog]
{
    log_stats(db);      // wywołuje fn log_stats(db: Database with [Read])
    migrate(db);        // wywołuje fn migrate(db: Database with [Read, Write])
    purge_deleted(db);  // wywołuje fn purge(db: Database with [Admin])
}
```

Wszystkie trzy wewnętrzne wywołania otrzymują podtyp tego, czego wymagają.

## Kompozycja przez unię {#composition-via-union}

Pojedynczy element uprawnień może być **unią** z operatorem `|`, co
oznacza „wystarczy dowolne z tych uprawnień”:

```verum
fn log_access(resource: Resource with [Read | Execute]) { ... }
```

`Read | Execute` jest pojedynczym gniazdem uprawnień spełnianym przez
dowolne z nich. Unia na liście uprawnień różni się od wymienienia dwóch
osobnych uprawnień:

```verum
[Read | Execute]       // jedno gniazdo, wymagane jedno z dwóch
[Read, Execute]        // dwa gniazda, wymagane oba
```

:::caution{title="Forma unii jeszcze się nie kompiluje"}

Forma z przecinkiem jest zaimplementowana; forma z unią nie.
`Resource with [Read, Execute]` parsuje się poprawnie, natomiast
`Resource with [Read | Execute]` zgłasza `unclosed delimiter ']'` —
parser wczytuje jeden identyfikator na gniazdo uprawnienia i zatrzymuje
się na `|`. Alternatywa znajduje się w gramatyce (`capability_or_expr`),
więc jest to luka w parserze, a nie decyzja przeciwko tej funkcji.
Do czasu jej wdrożenia zapisuj wymaganie jako listę oddzieloną przecinkami
albo jako dwa przeciążenia.

:::

## Deklarowanie typów zawężonych {#declaring-refined-types}

Użyj `type`, aby nazwać konkretne osłabienie:

```verum
type DatabaseFull     is Database with [Read, Write, Admin];
type DatabaseReadOnly is Database with [Read];
type DatabaseTxScope  is Database with [Read, Write, Transaction];
```

:::note{title="Osłabianie jest egzekwowane, a nazwa jest zwykłym identyfikatorem"}
`with [...]` jest prawdziwe i EGZEKWOWANE — wywołanie metody, którą
osłabienie odrzuca, zostaje odrzucone:

    fn f(x: FileRead) -> Unit { x.write_all("x") }
      -> error<E306>: capability violation: method `write_all` on
                     `File` requires `WriteOnly` capability

Zgrupowana nazwa deklaracji z kropką — `type File.Read is ...` — nie
jest dostępna: `type_def` przyjmuje zwykły `identifier`, a nie ścieżkę
(`grammar/verum.ebnf`), i parser się z tym zgadza, zgłaszając
`error<E044>: expected 'is' keyword in type definition`. Zamiast
grupowania stosuj prefiksy — `FileRead`, `DatabaseReadOnly`, `DbAdmin`
— tak jak robią to już `core/` i `core-tests/`.
:::

Prefiks jest wyłącznie konwencją nazewniczą; nie ma znaczenia w czasie
wykonania. Tym, co niesie znaczenie, jest lista uprawnień.

Granica funkcji może wtedy posługiwać się zawężoną nazwą:

```verum
public fn rates(db: DatabaseReadOnly) -> List<Rate> {
    db.query("SELECT ...").rows()
}

public fn migrate(db: &mut DatabaseFull)
    using [MigrationLog]
{
    with_transaction(db, |c| {
        c.execute(&"ALTER TABLE ...")?;
        Result.Ok(())
    })?;
}
```

## Interakcja z systemem kontekstów {#interaction-with-the-context-system}

Konteksty (`using [...]`) i typy z osłabionymi uprawnieniami (`T with [...]`) komponują się ortogonalnie: zażądaj kontekstu w klauzuli `using [...]` (opcjonalnie przekształcając go przez metodę kontekstu taką jak `Database.readonly()`) i przekazuj wartości z kwalifikatorem uprawnień przez typowane parametry:

```verum
fn page(
    req: Request,
    db: Database with [Read],
) -> Response
    using [Logger, Analytics if cfg.feature_flag]
{
    // Logger oraz warunkowy Analytics wstrzykiwane przez `using` (DI)
    // `db` jest zawężone na poziomie typów przez `with [Read]`
}
```

Zauważ, że `with [...]` jest kwalifikatorem wyrażenia typu i nie parsuje się bezpośrednio wewnątrz klauzuli `using [...]`; wstrzyknięte konteksty zawęża się albo przez przekształconą metodę kontekstu (np. `using [Database.readonly()]`), albo przez przekazanie parametru o typie z kwalifikatorem uprawnień.

## Protokoły biblioteki standardowej respektujące uprawnienia {#stdlib-protocols-that-respect-capabilities}

Protokoły w bibliotece standardowej są generyczne względem swoich
wymagań uprawnień. Typowy wzorzec:

```verum
type Query is protocol {
    fn run<D: Database with [Read]>(&self, db: D) -> Rows;
};

type Mutation is protocol {
    fn apply<D: Database with [Write]>(&self, db: D) -> RowsAffected;
};
```

`Mutation` nie może przyjąć `DatabaseReadOnly` — ograniczenie protokołu
tego zabrania.

## Sprawdzanie uprawnień na granicach {#capability-assertion-at-call-sites}

Wewnątrz zwykłego kodu Verum sprawdzanie uprawnień jest czysto statyczne —
typy parametrów funkcji (`db: Database with [Read, Write]`) wymuszają
osłabianie w czasie kompilacji bez żadnego makra czasu wykonania ani
rzutowania.

Na nietypowanych granicach (takich jak uchwyty FFI lub zewnętrzne
deskryptory) owiń granicę sprawdzonym konstruktorem, który waliduje
uprawnienia i zwraca `Result` niosący zawężony typ uprawnień:

```verum
type CapabilityError is
    | MissingPermission(Text);

type RawHandle is {
    can_read:  Bool,
    can_write: Bool,
};

fn from_ffi(raw: RawHandle) -> Result<Database with [Read, Write], CapabilityError> {
    if !raw.can_read || !raw.can_write {
        return Result.Err(CapabilityError.MissingPermission("Read, Write"));
    }
    Result.Ok(Database.from_raw(raw))
}
```

Po skonstruowaniu statyczna relacja podtypowania automatycznie przenosi
zbiór uprawnień przez każde kolejne wywołanie.

## Związek z `&T`, `&mut T` i poziomami referencji {#relationship-with-t-mut-t-and-tiers}

Osłabianie uprawnień jest niezależne od poziomów referencji. Można je
swobodnie łączyć:

```verum
fn read_rows(db: &(Database with [Read])) -> List<Row> { ... }
fn cb_tx(db: &checked mut (Database with [Read, Write, Transaction])) { ... }
```

Gdy lista uprawnień znajduje się na docelowym typie referencji, ujmij ją
w nawiasy: `&(T with [R])`. Forma bez nawiasów `&T with [R]` parsuje się
jako „referencja do T, następnie rozszerzona o [R]” — dwie różne pozycje
składniowe, ten sam efekt końcowy, ale preferowane są jawne nawiasy.

## Przykłady {#examples}

### Uchwyt pliku tylko do odczytu {#read-only-file-handle}

```verum
type FileRead is File with [Read];

fn count_lines(f: FileRead) -> Int {
    f.lines().count()
    // f.write(...) jest tu błędem typu.
}
```

### Migracja tylko dla administratora {#admin-only-migration}

```verum
type DbAdmin is Database with [Read, Write, Admin];

public fn migrate_v3(db: DbAdmin) using [Logger] {
    db.write("CREATE TABLE ...");
    db.write("ALTER ROLE ...");
}
```

Wywołujący niebędący administratorem **nie może nawet nazwać typu
argumentu funkcji**, nie mając w zasięgu `[Read, Write, Admin]`; typy
uprawnień ujawniają naruszenia przywilejów na granicy funkcji.

### Minimalny logger bez dostępu do uwierzytelniania {#minimal-auth-safe-logger}

```verum
type LoggerNoAuth is Logger with [Logging];
// Zakłada się, że Logger może nieść [Logging, Metrics, Config, Auth]

fn fire_and_forget(msg: Text, log: LoggerNoAuth) {
    log.info(msg);
    // log.auth_token() jest błędem typu
}
```

## Gramatyka {#grammar}

```ebnf
capability_type     = path_type , 'with' , capability_list ;
capability_list     = '[' , capability_item , { ',' , capability_item } , ']' ;
capability_item     = capability_name | capability_or_expr ;
capability_or_expr  = capability_name , '|' , capability_name
                    , { '|' , capability_name } ;
capability_name     = 'Read' | 'Write' | 'ReadWrite' | 'Admin' | 'Transaction'
                    | 'Network' | 'FileSystem' | 'Query' | 'Execute'
                    | 'Logging' | 'Metrics' | 'Config' | 'Cache' | 'Auth'
                    | identifier ;
```

## Zobacz także {#see-also}

- **[System kontekstów](/pl/docs/language/context-system)** — `using [...]`, DI.
- **[Referencje](/pl/docs/language/references)** — trzy poziomy referencji.
- **[Typy](/pl/docs/language/types)** — gdzie typy uprawnień mieszczą się w gramatyce typów.
- **[`stdlib/security`](/pl/docs/stdlib/security)** — prymitywy świadome uprawnień.
