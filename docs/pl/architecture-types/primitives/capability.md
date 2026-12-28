---
sidebar_position: 2
title: "Capability — pierwszoklasowa możliwość"
description: "Prymityw Capability: każde uprawnienie architektoniczne jest wartością, zachowywaną w trakcie kompozycji i ortogonalną względem systemu kontekstów."
slug: "/pl/docs/architecture-types/primitives/capability"
locale: "pl"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — pierwszoklasowa możliwość {#capability-first-class-possibility}

**Uprawnienie** (`Capability`) to pierwszoklasowe zezwolenie architektoniczne: wartość
typu `Capability`, deklarowana jawnie, zachowywana w trakcie kompozycji cogów
oraz sprawdzana w czasie kompilacji. Uprawnienia odpowiadają na
pytanie *„co ten cog może robić?”* — nie zaś *„jacy dostawcy muszą zostać
podpięci w czasie wykonania”* (za to odpowiada [system
kontekstów](../../language/context-system.md)) ani *„jakie
własności obliczeniowe niesie ciało funkcji”* (za to odpowiadają
[własności obliczeniowe](../../language/functions.md#purity-and-computational-properties)).

Ortogonalność tych trzech osi opisano na stronie
[Trzy ortogonalne osie](../orthogonality.md). Niniejsza strona skupia się na
samym prymitywie Capability.

## 1. Typ Capability {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Dziewięć wariantów pokrywa pełną powierzchnię uprawnień architektonicznych.
Każdy wariant przenosi wystarczająco dużo danych, aby audytorzy mogli odróżnić dwa
uprawnienia tego samego rodzaju — `Read(File("./config"))` jest
odrębne od `Read(File("./users"))`.

Pomocnicze typy wariantowe opisują *cele* każdego
uprawnienia:

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (nazwa_biblioteki, symbol)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // czas trwania terminu w milisekundach

public type ExpirationPolicy is
    | AtUnixTime(Int)        // sekundy epoki Uniksa
    | AfterDuration(Int)     // czas trwania w milisekundach
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

Dwanaście wariantów `NetProtocol` obejmuje kanoniczny zestaw protokołów sieciowych
śledzonych przez ATS-V w warstwie architektonicznej. Rodzina HTTP
rozróżnia `Http` (HTTP/1.x) od `Http2` i `Http3`, ponieważ
sprawdzenia audytowe względem wdrożonej konfiguracji różnią się — `Http2` niesie
powierzchnię podatności Rapid-Reset CVE-2023-44487, `Http3` wprowadza
kwestie transportu QUIC, a `Http` (1.x) ma własny
profil operacyjny. Warianty `WebSocket`, `Mqtt` i `Amqp`
obejmują dwukierunkowe protokoły w stylu kolejek komunikatów, gdzie semantyka
kierunku jest zazwyczaj `Bidirectional`.

## 2. Dwa pola — `exposes` a `requires` {#2-the-two-slots-exposes-vs-requires}

`Shape` coga przenosi dwa niezależnie definiowane ograniczenia:

- **`requires`** ogranicza uprawnienia, których komponent wymaga. Kompilator
  porównuje wywnioskowane użycie w ciele z tym ograniczeniem. Rozpoznane użycie wykraczające
  poza jawne wymaganie skutkuje błędem `AP-001 CapabilityEscalation`.
- **`exposes`** opisuje uprawnienia oferowane innym komponentom na potrzeby
  kompozycji. Nie nadaje ciału dodatkowych uprawnień, a samo wnioskowanie
  użycia w ciele nie weryfikuje tej oferowanej powierzchni.

Pominięte pole nie nakłada żadnego ograniczenia na daną powierzchnię. Jawna pusta lista
wymusza, aby była ona pusta. Metadane takie jak `foundation` czy `lifecycle` nie
implikują `requires: []`. Deklaracje uprawnień nie instalują dostawców
kontekstu w czasie wykonania; za to odpowiadają `provide` oraz `using` w
[systemie kontekstów](../../language/context-system.md).

## 3. Zachowanie uprawnień w trakcie kompozycji {#3-capability-conservation-across-composition}

Strukturalne sprawdzenie kompozycji porównuje wymagania konsumenta z
udostępnianymi uprawnieniami dostawcy. Sprawdza ono dostarczone wartości architektoniczne;
samo w sobie nie dowodzi, że implementacja faktycznie dostarcza te uprawnienia,
że dostawca czasu wykonania został zainstalowany ani że podmiana komponentu zachowuje
zachowanie i własność zasobów.

Wnioskowanie uprawnień w kompilatorze osobno propaguje fakty przez rozwiązane wywołania.
Uczynienie funkcji pomocniczej prywatną nie usuwa jej wymaganych uprawnień. Nierozwiązane
wywołania i otwarte wiersze pozostają widoczne w zapytaniu, a ich nieobecności nie można
wywnioskować z niepełnego grafu. Poprawne twierdzenie o zgodności implementacji
wymaga ponadto dowodów dla wybranego kodu, konfiguracji oraz kontraktu granicy.

## 4. Ergonomiczne konstruktory {#4-ergonomic-constructors}

W kodzie Verum, który programowo konstruuje wartości `Capability`, `Boundary` lub
`ModuleShape` (na przykład w funkcjach pomocniczych audytu po stronie Verum,
zestawach testowych czy konstruktorach kształtów), wielokrotne pisanie
`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`
jest rozwlekłe. Biblioteka standardowa dostarcza trzynaście
**ergonomicznych konstruktorów uprawnień** oraz dwa **konstruktory
`ExpirationPolicy`** w module
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr),
które bezpośrednio zwracają kanoniczne warianty `Capability`.

:::note{title="Składnia atrybutów a konstruktory biblioteczne"}
W atrybutach `@arch_module(requires: [...], exposes: [...])`
parser jądra (`verum_kernel::arch_parse::parse_capability`)
parsuje **kanoniczne formy konstruktorów `Capability.<Wariant>(...)`**
bezpośrednio z drzewa AST. Używaj kanonicznych konstruktorów wewnątrz
adnotacji `@arch_module(...)`, a funkcji `capability_*`
w kodzie Verum konstruującym wartości `Capability` na poziomie
bibliotecznym.
:::

### 4.1 Konstruktory uprawnień sieciowych {#4-1-network-capability-builders}

| Konstruktor | Równoważna forma kanoniczna | Zastosowanie |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | Ruch przychodzący HTTP/1.1 (starsze klienty) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | Ruch przychodzący HTTP/2 (przeglądarka + nowoczesne CLI) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | Ruch przychodzący HTTP/3 (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | Ruch wychodzący HTTP (dowolna wersja, abstrakcyjnie) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | Serwer gRPC |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | Serwer WebSocket |

### 4.2 Konstruktory uprawnień trwałości {#4-2-persistence-capability-builders}

| Konstruktor | Równoważna forma kanoniczna | Zastosowanie |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | Połączenie SQL (np. `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | System plików / URI magazynu obiektów (np. `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Temat Kafka / NATS / Redis-Streams |

### 4.3 Konstruktory uprawnień tworzenia zadań {#4-3-spawn-capability-builders}

| Konstruktor | Równoważna forma kanoniczna | Zastosowanie |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Tworzenie zadania we współbieżności strukturalnej (kanoniczna wartość domyślna) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Długo działający demon z zamykaniem kontrolowanym przez operatora |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Proces roboczy z jawnym terminem (deadline) |

### 4.4 Konstruktory uprawnień ograniczonych czasowo {#4-4-time-bound-capability-builders}

| Konstruktor | Równoważna forma kanoniczna | Zastosowanie |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Uprawnienie wygasające po określonym czasie trwania (sesje, dzierżawy podpisanych adresów URL) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | Bazowa forma `ExpirationPolicy` do bezpośredniego użycia z `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | Bazowa forma `ExpirationPolicy` dla bezwzględnych terminów wygaśnięcia |

### 4.5 Deklaracja atrybutu a konstrukcja biblioteczna {#4-5-attribute-declaration-vs-library-construction}

Deklaracja modułu wykorzystująca **kanoniczne** konstruktory wariantów w
`@arch_module(...)` (parsowana bezpośrednio przez `arch_parse`):

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

Konstruowanie dokładnie tej samej listy uprawnień w **kodzie bibliotecznym Verum**
przy użyciu ergonomicznych konstruktorów z `core.architecture.types`:

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

Obie formy tworzą dokładnie te same kanoniczne wartości wariantów `Capability`.
Zestaw testów międzyplatformowej zgodności ([cross-side-pin](../cross-side-pin.md),
poprzez `pin_capability_variants_aligned`) przypina dziewięć wariantów
`Capability`, `capability_tag` oraz `CapabilitySchema` pomiędzy
`core/architecture/types.vr` a `verum_kernel`; trzynaście pomocniczych
konstruktorów `capability_*` oraz dwa `expiration_*` to czyste
wygodne konstruktory w języku Verum zbudowane bezpośrednio na tych wariantach.

### 4.6 Kiedy używać wariantów kanonicznych bezpośrednio {#4-6-when-to-use-canonical-variants-directly}

Trzy sytuacje wymagają lub preferują użycie kanonicznych konstruktorów:

1. **Atrybuty `@arch_module(...)`**: parser atrybutów jądra
   dopasowuje kanoniczne formy konstruktorów `Capability.<Wariant>(...)`
   bezpośrednio.
2. **Dopasowanie wzorców**: konsument audytowy przechodzący po `exposes` lub
   `requires` dopasowuje do `Capability.Read(...)`,
   `Capability.Network(...)` itd.
3. **Nietypowe kształty**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` nie ma dedykowanego konstruktora — kanoniczne
   konstruktory pokrywają całą przestrzeń `NetProtocol × NetDirection`.

## 5. Wnioskowanie uprawnień oparte na wierszach {#5-row-based-capability-inference}

Kompilator wnioskuje wymagane uprawnienia z ciał funkcji poprzez
przechodnią analizę opartą na wierszach (`verum_kernel::arch_capability_inference`
oraz `phase_ats_v`):

- Bezpośrednie wywołania ścieżek zarejestrowanych w `canonical_ontology()` (na
  przykład `core.io.fs.read_file`, `core.net.tcp.connect`,
  `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`)
  tworzą wyliczone (`computed`) atomy uprawnień.
- Krawędzie wywołań propagują podsumowania przechodnio przez lokalne funkcje pomocnicze
  (w tym wzajemnie rekurencyjne silnie spójne składowe, SCC) oraz wcześniej
  skompilowane moduły w sesji.
- Wywołania przez parametry protokołu wnoszą ograniczenie `@max_shape(...)`
  protokołu jako fakt cytowany (`cited`); nierozwiązane wywołania
  oraz otwarte wiersze wywołań zwrotnych są ujawniane jawnie zamiast
  zgadywania.

Gdy moduł deklaruje `@arch_module(requires: [...])`, każde
wywnioskowane uprawnienie wykraczające poza to przypięcie wyzwala
`ATS-V-AP-001 CapabilityEscalation`. Wywnioskowaną powierzchnię,
zadeklarowane przypięcia, eskalacje, martwe uprawnienia oraz nierozwiązane wywołania
można sprawdzić bezpośrednio za pomocą polecenia:

```bash
verum arch query --at src/avatar_store.vr --json
```

Pełny kontrakt zapytań opisano w dokumencie [Architektura ATS-V-2 oparta na wnioskowaniu](../ats-v2-direction.md#what-ships-today).

## 6. Pole `consumes` {#6-the-consumes-field}

Obok pól `exposes` i `requires` w `ModuleShape` znajduje się
`consumes: List<Text>`, które deklaruje ograniczone zasoby zużywane
przez coga (takie jak entropia czy budżety obliczeniowe):

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

Podczas gdy `requires` wymienia uprawnienia dozwolone dla ciała coga,
`consumes` śledzi jawne wpisy wydatkowania. Aby zapobiec
wstrzykiwaniu dowolnych łańcuchów znaków do dalszego rozliczania (zamknięcie wektora ataku `AT-5`
`kernel_arch_consumes_format_check`), każdy wpis MUSI
pasować do gramatyki kanonicznej:

```text
<resource_kind>/<positive_int> <unit>
```

gdzie `<unit>` jest jedną z jednostek `{bytes, ops, ms, ns}`. Niepoprawnie sformatowane wpisy
wyzwalają [`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)
o poziomie ważności `Error`.

| Przykładowy wpis | Znaczenie |
|------------------|-----------|
| `"randomness/16384 bytes"` | 16 384 bajtów losowości kryptograficznej |
| `"compute/1000000 ops"` | 1 000 000 ograniczonych operacji obliczeniowych |
| `"deadline/50 ms"` | 50 milisekund budżetu terminu wykonania |
| `"timer/500 ns"` | 500 nanosekund budżetu zegara |

## 7. Uprawnienie — własność — kontekst: ortogonalność {#7-capability-property-context-the-orthogonality}

Częste nieporozumienie: „uprawnienie to to samo co efekt uboczny, tylko
zapisany na poziomie architektonicznym”. Tak nie jest. Te trzy pojęcia są
*ortogonalne* i pełnią odmienne role.

| Oś | Gdzie żyje | Kiedy jest sprawdzana | Koszt |
|----|------------|-----------------------|-------|
| **Uprawnienie (`Capability`)** | `@arch_module(requires: [...], exposes: [...])` | w czasie kompilacji (architektonicznie) | 0 ns |
| **Własność (`Property`)** | `fn f(...) -> T {...}` przenosi `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | w czasie kompilacji (typ funkcji) | 0 ns |
| **Kontekst (`Context`)** | klauzula `using [Database, Logger]` przy `fn` | w czasie kompilacji (sygnatura DI), w czasie wykonania (wyszukiwanie) | ~5–30 ns wyszukiwania |

Funkcja może jednocześnie:

- Należeć do coga, którego `requires` dopuszcza
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`.
- Przenosić własności obliczeniowe `{Async, Fallible, IO}` (jej ciało
  faktycznie wykonuje asynchroniczne wejście/wyjście mogące zawieść).
- Wymagać kontekstu `using [Logger, MetricsSink]` (środowisko uruchomieniowe
  musi dostarczyć tych dostawców).

Każda z trzech osi obejmuje inny aspekt:

- Funkcja, której ciało wykonuje sieciowe wejście/wyjście poza zadeklarowanym w cogu
  przypięciem `requires`, stanowi błąd `ATS-V-AP-001 CapabilityEscalation`.
- Funkcja `pure fn`, której ciało wykonuje wejście/wyjście, stanowi błąd
  własności obliczeniowych (`E503`, wykrywany przez sprawdzanie typów, nie przez ATS-V).
- Funkcja `using [Logger]`, której miejsce wywołania nie dostarcza (`provide`)
  kontekstu `Logger`, stanowi błąd rozwiązywania kontekstu (`E600`, wykrywany przez
  system kontekstów, nie przez ATS-V).

Pełne omówienie znajduje się na stronie [Trzy ortogonalne osie](../orthogonality.md).

## 8. Krotność substrukturalna {#8-substructural-quantity}

Krotność uprawnienia — to, czy wiązanie jest wymazywane, używane
dokładnie raz, czy używane dowolnie wiele razy — *nie* jest wyrażana wewnątrz
wariantu `Capability`. Verum stosuje dyscyplinę ilościowej teorii typów
(QTT) na wiązaniach za pomocą `@quantity(0 | 1 | omega)`:

| Krotność | Znaczenie |
|----------|-----------|
| `0` | wymazana — wiązanie wyłącznie czasu kompilacji / dowodu, zero użyć w czasie wykonania |
| `1` | liniowa — wiązanie musi zostać użyte dokładnie raz |
| `omega` | nieograniczona — wiązanie może być używane swobodnie (wartość domyślna) |

*Wiązanie* uprawnienia dziedziczy dyscyplinę krotności swojego
miejsca wiązania. Uprawnienie liniowe — takie, które może zostać użyte
dokładnie raz — jest wiązane pod `@quantity(1)` (naruszenia odpowiadają
antywzorcom `AP-002 CapabilityLeak` oraz `AP-016 CapabilityDuplication`
w `verum_kernel::arch_anti_pattern`, które są weryfikowane przez testy/sondy
jądra i nie są jeszcze podłączone do `PhaseInputs` ani
`verum audit --arch-corpus`). Sam *typ* `Capability` pozostaje mały
(dziewięć wariantów) i deleguje krotność do istniejącej powierzchni
substrukturalnej.

## 9. Uprawnienie a system kontekstów — pomost między nimi {#9-capability-and-the-context-system-bridging-the-two}

System kontekstów (`using [Database, Logger]`) jest w Verum mechanizmem
wstrzykiwania zależności (DI) w czasie wykonania; prymityw uprawnień jest
architektonicznym mechanizmem czasu kompilacji. Współpracują one asymetrycznie:

```text
context    →  capability  : using [Database, Logger] uzasadnia przypięcie tych zasobów w requires
capability ↛  context     : deklaracja uprawnienia NIE instaluje ani nie implikuje dostawcy w czasie wykonania
```

Cog, którego funkcje polegają na `Database` i `Logger`, zapisuje
pasujące przypięcia architektoniczne w `@arch_module(requires: [...])` —
takie jak `Capability.Read(ResourceTag.Database("main"))` oraz
`Capability.Read(ResourceTag.Logger)` — podczas gdy miejsca wywołań dostarczają
implementacje czasu wykonania za pomocą `provide`. Deklaracje uprawnień
nigdy nie syntetyzują dostawców czasu wykonania, a bloki `provide` czasu wykonania
nigdy nie poszerzają przypięcia `@arch_module(requires: [...])` zdefiniowanego w cogu.

## 10. Własne uprawnienia {#10-custom-capabilities}

Bazy kodu potrzebujące tagów uprawnień wykraczających poza osiem wbudowanych
wariantów używają `Capability.CustomCapability(Text)` po stronie Verum
(oraz `Capability.Custom("tag")` wewnątrz `@arch_module(...)`).

Aby zamknąć wektor ataku `AT-1` (`kernel_arch_capability_ontology_check`
w `core.architecture.anti_patterns`), własne tagi uprawnień **nie** są
dowolnymi niewalidowanymi łańcuchami znaków: każdy własny tag użyty w deklaracji
`@arch_module(...)` musi być zarejestrowany w kanonicznej
ontologii uprawnień (`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`)
lub w rejestrze rozszerzonym przez korpus. Siedem bazowych zarejestrowanych własnych
tagów to:

- `"logger"`, `"metrics"`, `"tracing"` (obserwowalność)
- `"config_read"`, `"config_admin"` (konfiguracja; `config_admin`
  ustawia `transfers_privilege: true`)
- `"supervisor_spawn"` (nadzór współbieżności strukturalnej)
- `"kernel_intrinsic"` (wywołanie wyładowania jądrowego;
  `transfers_privilege: true`)

Niezarejestrowane własne tagi są odrzucane w fazie ATS-V zamiast
po cichu przechodzić jako niesprawdzone przywileje.

## 11. Przykładowa analiza — przepływ uprawnień {#11-worked-example-capability-flow}

Rozważmy stos trzech cogów:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (granica HTTP)          (logika awatarów)         (wywołania sieciowe S3)
```

Kształty architektoniczne:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // UWAGA: NIE udostępnia Network — hermetyzuje s3_client
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Co potwierdzają sprawdzenia architektoniczne:

1. `storage.s3_client` przypina wychodzący ruch TCP w `requires` i oferuje
   go w `exposes`.
2. `app.avatar_store` komponuje się z `storage.s3_client` (którego
   `exposes` zaspokaja wymaganie wychodzącego TCP) i udostępnia
   wywołującym z góry stosu wyłącznie odczyt/zapis bazy danych bez ponownego udostępniania
   `Network`.
3. `app.web_handler` komponuje się z `app.avatar_store` (którego
   `exposes` zaspokaja wymagania bazodanowe `web_handler`) i
   udostępnia przychodzący ruch HTTP.

Audytor odczytuje te trzy obiekty `Shape` i widzi zamierzoną hermetyzację
uprawnień w całym stosie; `verum arch query` weryfikuje ciało każdego
coga względem jego zadeklarowanego przypięcia `requires`.

## 12. Uprawnienia a granice bezpieczeństwa {#12-capability-and-security-boundaries}

Uprawnienia ATS-V stanowią dyscyplinę *architektoniczną*, a nie
piaskownicę (sandbox). Informują audytorów, *co program może robić*; same
w sobie nie uniemożliwiają złośliwemu cogowi dotarcia do warstwy wywołań
systemowych. W celu izolacji w czasie wykonania zobacz
[security/regions](../../stdlib/security/regions.md) oraz
[security/labels](../../stdlib/security/labels.md), które
implementują kontrolę przepływu etykiet w czasie wykonania z użyciem tego samego
słownictwa uprawnień.

Uprawnienia architektoniczne i regiony czasu wykonania współpracują ze sobą: cog
deklarujący `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`
i uruchamiany wewnątrz regionu, który w czasie wykonania odbiera dostęp do sieci,
jest poprawnie otypowany architektonicznie, lecz *uruchomi* sprawdzenie czasu wykonania. Te
dwie warstwy stanowią niezależne bramki jakości.

## 13. Odsyłacze {#13-cross-references}

- [Trzy ortogonalne osie](../orthogonality.md) — Uprawnienie /
  Własność / Kontekst.
- [Boundary](./boundary.md) — co przekracza krawędź coga.
- [Shape](./shape.md) — nośnik zbiorczy.
- [Architektura ATS-V-2 oparta na wnioskowaniu](../ats-v2-direction.md) —
  wnioskowanie uprawnień oparte na wierszach oraz `verum arch query`.
- [Antywzorzec AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Antywzorzec AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [System kontekstów](../../language/context-system.md) — mechanizm DI czasu
  wykonania udostępniający zależności jako dostawców.
- [Funkcje — czystość i własności obliczeniowe](../../language/functions.md#purity-and-computational-properties) —
  system własności obliczeniowych na poziomie funkcji.
- [Uprawnienia bezpieczeństwa](../../stdlib/security/capabilities.md) —
  egzekwowanie przepływu etykiet w czasie wykonania.
