---
sidebar_position: 10
title: "Trzy ortogonalne osie — Capability, Property, Context"
description: "Dlaczego Verum utrzymuje trzy niezależne wymiary śledzenia statycznego, co śledzi każdy z nich i dlaczego ich połączenie jest błędem kategorialnym."
slug: "/pl/docs/architecture-types/orthogonality"
locale: "pl"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# Trzy ortogonalne osie — Capability, Property, Context {#three-orthogonal-axes-capability-property-context}

Częste błędne odczytanie Verum brzmi: *„uprawnienia (capabilities), własności
(properties) i system kontekstów opisują przecież to, co robi funkcja — na
pewno to ta sama rzecz w trzech składniach?”*. Tak nie jest. Te trzy wymiary
są **ortogonalne**: każdy śledzi inny aspekt, działa w innej fazie, ma inny
koszt i zawodzi z innego powodu. Ich utożsamianie jest błędem kategorialnym,
który pozostawia bazy kodu niedospecyfikowane w subtelny sposób.

Na tej stronie wyjaśniono na przykładach, dlaczego Verum utrzymuje je
rozdzielnie, jak ze sobą współpracują oraz jakie klasy błędów wychwytuje
każdy z nich, a których pozostałe nie potrafią wykryć.

## 1. Trzy osie — w skrócie {#1-the-three-axes-at-a-glance}

| Oś | Gdzie rezyduje | Co śledzi | Faza | Koszt | Tryb awarii |
|----|----------------|-----------|------|-------|-------------|
| **Capability** (uprawnienie) | `@arch_module(exposes: [...], requires: [...])` | Co cogowi *wolno* robić | architektoniczna czasu kompilacji | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — ciało korzysta z uprawnienia wykraczającego poza jego jawne ograniczenie `requires` |
| **Property** (własność) | `PropertySet` przenoszony w typach funkcji (sprawdzenia `pure fn`) | Co faktycznie robi *ciało* funkcji | typowania funkcji w czasie kompilacji | 0 ns | `E503` — funkcja `pure fn` wywołuje operację `IO`, `Async`, `Mutates`, `FFI` lub `Spawns` |
| **Context** (kontekst) | klauzula `using [Database, Logger]` w `fn` | Których dostawców środowisko uruchomieniowe musi wstrzyknąć *teraz* | sygnatura DI w czasie kompilacji; wyszukiwanie w czasie wykonania | ~5–30 ns | `E600` / `E613` — brakujący `provide` w miejscu wywołania lub niezadeklarowany kontekst w `using [...]` |

Trzy osie, trzy fazy, trzy powierzchnie błędów — wybrane dlatego, że
odpowiadają trzem różnym *pytaniom inżynierskim*, jakie recenzent zadaje wobec
funkcji:

- *„Czy to jest dozwolone w tej części systemu?”* — uprawnienie (capability).
- *„Co ta funkcja faktycznie oblicza?”* — własność (property).
- *„Czego ta funkcja potrzebuje w momencie wywołania?”* — kontekst (context).

Pojedynczy mechanizm nie może odpowiedzieć na wszystkie trzy pytania bez utraty
precyzji w co najmniej dwóch z nich.

## 2. Ortogonalność w praktyce {#2-the-orthogonality-demonstrated}

Rozważmy cztery funkcje, z których każda niesie inną kombinację tych trzech
osi:

### 2.1 Czysta arytmetyka — żadna z trzech {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **Capability:** brak — czyste obliczenie.
- **Property:** `{Pure}` — brak I/O, asynchroniczności, mutacji ani odczytów/zapisów zewnętrznych.
- **Context:** brak — nie są potrzebni żadni dostawcy.

Najprostsza możliwa funkcja. Wszystkie trzy osie są zerowe. Sprawdzacz typów
potwierdza każdą osobno; żadna nie wynika z pozostałych.

### 2.2 Logowanie — własność + kontekst, uprawnienie na poziomie coga {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capability:** *cog* deklaruje `Capability.Read(ResourceTag.Logger)` (lub
  kanoniczne niestandardowe uprawnienie zapisywane jako
  `Capability.Custom("logger")` wewnątrz `@arch_module(...)`, odpowiadające
  wariantowi Verum `Capability.CustomCapability("logger")` w
  `core.architecture.types.Capability`) w swoim `requires`, gdy kotwiczy
  swoją architektoniczną powierzchnię uprawnień. Sama funkcja nie wprowadza
  nowej deklaracji architektonicznej.
- **Property:** `{IO}` — ciało wykonuje operację wejścia/wyjścia poprzez `Logger`.
- **Context:** `using [Logger]` — środowisko uruchomieniowe musi wstrzyknąć
  dostawcę `Logger`.

Funkcja *korzystająca* z kontekstu niesie wymóg DI czasu wykonania, podczas gdy
cog osobno kotwiczy uprawnienia architektoniczne. Funkcja posiadająca własność
obliczeniową nie musi wymagać kontekstu (np. `{IO}` wynikające z bezpośrednich
operacji na plikach bez jakiegokolwiek dostawcy kontekstu).

### 2.3 Bezpośredni zapis do pliku — uprawnienie + własność, bez kontekstu {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capability:** architektoniczna kotwica coga uwzględnia
  `Capability.Write(ResourceTag.File("/tmp/dump"))`.
- **Property:** `{IO, Fallible}` — ciało wykonuje plikowe I/O, które może
  zakończyć się niepowodzeniem.
- **Context:** brak — `write_bytes` jest wolną funkcją w `core.io.file`, a nie
  dostawcą pobieranym z `using [...]`.

Uprawnienia i własności idą tu w parze, natomiast konteksty — nie. Funkcja
sięga do pliku przez bezstanową warstwę biblioteczną; lista kontekstów czasu
wykonania jest pusta.

### 2.4 Pełna trójka — wychodzący gRPC + DI + własność {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Capability:** cog kotwiczy
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)` (dla
  wychodzącego gRPC), `Capability.Read(ResourceTag.Logger)` oraz
  `Capability.Custom("tracing")` w `@arch_module(...)` (reprezentowane
  jako `Capability.CustomCapability("tracing")` w wyliczeniu `Capability`
  języka Verum i zarejestrowane w `core.architecture.capability_ontology`).
- **Property:** `{Async, Fallible, IO}`.
- **Context:** `using [FraudClient, Logger, Tracer]`.

Wszystkie trzy osie są nietrywialne. Każda z nich wychwytuje inną klasę błędów:

- *Capability* wychwytuje: cog kotwiczy `requires` bez zezwolenia na wychodzący
  gRPC, a mimo to ciało z niego korzysta — `ATS-V-AP-001`.
- *Property* wychwytuje: `pure fn` wywołuje `fetch_score` — błąd własności
  obliczeniowej (`E503`).
- *Context* wychwytuje: miejsce wywołania nie dostarcza poprzez `provide`
  obiektu `FraudClient` — błąd sprawdzania kontekstów (`E600`).

Usunięcie którejkolwiek z osi pozwoliłoby jednej z tych klas błędów po cichu
przemknąć niezauważenie.

## 3. Dlaczego ich nie zunifikować? {#3-why-not-unify-them}

Naturalny odruch projektowy podpowiada: „to wygląda na redundancję; złóżmy
wszystkie trzy w jeden mechanizm”. Powody przeciwko temu rozwiązaniu:

### 3.1 Różne poziomy abstrakcji {#3-1-different-abstraction-levels}

- **Capability** żyje na poziomie *coga* — jest statycznym faktem
  architektonicznym dotyczącym jednostki kompilacji.
- **Property** żyje na poziomie *funkcji* — jest statycznym faktem dotyczącym
  ciała konkretnej funkcji i wywoływanych przez nią funkcji.
- **Context** żyje na poziomie *wywołania* — jest dynamiczną zależnością
  rozwiązywaną przy każdym wywołaniu przez zakresy `provide`.

Każdy z nich ma sens w innym zakresie. Pojedyncza oś w dowolnym z tych
zakresów traci informację w pozostałych.

### 3.2 Różni odbiorcy {#3-2-different-audiences}

- Capability przemawia do **architekta/audytora**: „co temu cogowi wolno robić?”
- Property przemawia do **wywołującego**: „czego powinienem się spodziewać,
  gdy to wywołam?”
- Context przemawia do **środowiska uruchomieniowego/operatora**: „jakich
  dostawców muszę spiąć?”

Zunifikowany mechanizm zmusiłby każdego odbiorcę do przekopywania się przez
informacje skierowane do pozostałych.

### 3.3 Różne profile kosztów {#3-3-different-cost-profiles}

- Sprawdzenia Capability i Property odbywają się wyłącznie w czasie kompilacji;
  mają koszt zerowy.
- Rozwiązywanie Context odbywa się w czasie wykonania — wyszukiwanie dostawcy
  kosztuje ~5–30 ns na wywołanie.

Awansowanie kontekstu na poziom architektoniczny (capability) odbiera mu
dynamiczne rozsyłanie; zdegradowanie uprawnienia do czasu wykonania odbiera mu
egzekwowanie w czasie kompilacji. Asymetria kosztów wymusza rozdział.

### 3.4 Różne sposoby naprawiania błędów {#3-4-different-failure-recoveries}

- Błąd uprawnienia to defekt *architektoniczny* — faktyczne wywołania coga
  przekraczają jego zadeklarowaną kotwicę `requires`.
- Niezgodność własności to błąd *kontraktu funkcji* — `pure fn` narusza swoje
  ograniczenie czystości.
- Błąd rozwiązywania kontekstu to błąd *okablowania (wiring)* — otaczający
  zakres nie dostarczył wymaganej zależności przez `provide`.

Każda kategoria błędów wymaga odmiennej dyscypliny naprawy.

## 4. Jak współpracują — łańcuch implikacji {#4-how-they-cooperate-the-implication-chain}

Te trzy osie są niezależne w trybie awarii, ale powiązane pod względem
wystarczalności:

```text
context     →  capability   :  using [Database] uzasadnia zakotwiczenie Read(Database) w requires
property    →  capability   :  {IO} / Reads(Network) / Writes(FileSystem) ciała odzwierciedla I/O coga
capability  ↛  property     :  zadeklarowanie uprawnienia NIE oznacza, że ciało każdej funkcji z niego korzysta
property    ↛  context      :  {IO} ciała NIE oznacza DI opartego na kontekstach
```

Jak kompilator sprawdza tę granicę obecnie:

- Wnioskowanie uprawnień oparte na wierszach (`phase_ats_v` oraz
  `verum arch query`) wyodrębnia atomy uprawnień z rozpoznanych wywołań
  prymitywów w ciałach funkcji, propaguje je przechodnio przez rozwiązane
  wywołania i ograniczenia protokołów `@max_shape`, po czym ocenia je względem
  napisanej przez autora kotwicy `@arch_module(requires: [...])`.
- `exposes` niezależnie deklaruje powierzchnię oferowaną sąsiednim cogom
  podczas kompozycji (`B.requires ⊆ A.exposes`); nie rozszerza ono zakresu
  tego, z czego ciało może korzystać.
- Nadmiarowa deklaracja jest ujawniana osobno jako `dead_rights`, gdy
  wywnioskowana powierzchnia jest domknięta; niedeklarowanie względem jawnej
  kotwicy `requires` stanowi błąd eskalacji `AP-001`.

## 5. Podział na czas kompilacji i czas wykonania {#5-the-compile-time-runtime-split}

Prace w czasie kompilacji przebiegają w kolejnych fazach:

```text
   ┌──────────────────────────────────────────┐
   │  Faza 1: sprawdzanie typów wartości      │
   │  (Hindley-Milner + uściślenia)           │
   │                                          │
   │  → sprawdza własności obliczeniowe       │
   │  → sprawdza sygnatury kontekstów (E6xx)  │
   └────────────────────┬─────────────────────┘
                        │
                        ▼
   ┌──────────────────────────────────────────┐
   │  Faza 2: sprawdzanie architektoniczne    │
   │  ATS-V (phase_ats_v: Shape + wiersze)    │
   │                                          │
   │  → sprawdza dyscyplinę uprawnień         │
   │  → sprawdza kotwice granic i cyklu życia │
   │  → sprawdza wejścia uczciwości dowodowej │
   └────────────────────┬─────────────────────┘
                        │
                        ▼
   ┌──────────────────────────────────────────┐
   │  Faza 3: katalog antywzorców             │
   │  (46 sprawdzeń z kodami RFC)             │
   │                                          │
   │  → AP-001 .. AP-046                      │
   └──────────────────────────────────────────┘
```

Sprawdzanie typów wartości oraz architektoniczne sprawdzanie ATS-V są
niezależnymi warstwami; katalog 46 wzorców konsumuje sparsowany `Shape`,
wywnioskowaną powierzchnię uprawnień, rejestr międzycogowy oraz wejścia
uczciwości dowodowej.

W czasie wykonania zachowuje się *wyłącznie* DI systemu kontekstów. Uprawnienia
i własności obliczeniowe są wymazywane; istnieją wyłącznie w czasie kompilacji.

## 6. Konkretne powierzchnie diagnostyczne {#6-concrete-diagnostic-surfaces}

Każda oś ma własną rodzinę komunikatów diagnostycznych ze stabilnymi kodami
błędów:

### 6.1 Diagnostyka uprawnień — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 Diagnostyka własności obliczeniowych — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 Diagnostyka kontekstów — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

Zobacz [Słownik pojęć](/pl/docs/reference/glossary) oraz [Przegląd
antywzorców](./anti-patterns/overview.md), aby poznać kanoniczną terminologię
i rejestr `ATS-V-AP-NNN`.

## 7. Rozwinięty przykład — ten sam kod, trzy perspektywy {#7-worked-example-the-same-code-three-perspectives}

Pojedyncza funkcja oglądana z perspektywy każdej osi:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

Ta sama funkcja z każdego punktu widzenia:

| Punkt widzenia | Co nam mówi |
|----------------|-------------|
| **Architekt** (oś uprawnień) | Kotwica `requires` tego coga zezwala na wychodzący gRPC, odczyt bazy danych `users`, logowanie i odczyt konfiguracji `fraud`; jego powierzchnia `exposes` oferuje sąsiadom odczyt bazy danych. |
| **Wywołujący** (oś własności) | Ta funkcja niesie `{Async, Fallible, IO}` — może się zawieszać, zwracać `Err` i wykonuje I/O. |
| **Operator** (oś kontekstów) | W czasie wykonania miejsce wywołania musi dostarczyć przez `provide` dostawców `FraudClient`, `Logger` oraz `Config`. |

Trzech odbiorców, trzy niezależne specyfikacje — wszystkie niesione przez ten
sam kod. Żadnej z tych trzech nie da się wyprowadzić z pozostałych bez utraty
informacji.

## 8. Ortogonalność w praktyce — wybór właściwej osi {#8-the-orthogonality-applied-choosing-the-right-axis}

Wskazówka dla recenzentów kodu:

- *„Ten cog nigdy nie powinien zapisywać na dysk.”* → Ograniczenie
  **Capability**. Wyraź przez `@arch_module(requires: [...])` i polegaj na
  `AP-001` (oraz `verum arch query`) do jego egzekwowania.
- *„Ta funkcja nie może wykonywać I/O ani mutować stanu wywołującego.”* →
  Ograniczenie **Property**. Oznacz funkcję jako `pure fn`, aby kompilator
  odrzucał `IO`, `Async`, `Mutates`, `ReadsExternal`, `WritesExternal`, `FFI`
  oraz `Spawns`.
- *„To wywołanie potrzebuje w tej chwili loggera.”* → Ograniczenie
  **Context**. Wyraź przez `using [Logger]` na funkcji.

Wybierz oś odpowiadającą właściwemu poziomowi ziarnistości. Ograniczenie
uprawnień dotyczy *całego* kodu w cogu; ograniczenie własności dotyczy *jednej*
funkcji; ograniczenie kontekstu dotyczy *jednego* wywołania.

## 9. Rozwianie częstych nieporozumień {#9-common-confusions-resolved}

### „Czy `using [Logger]` nie jest już uprawnieniem?” {#isn-t-using-logger-already-a-capability}

Nie. `using [Logger]` jest *wiązaniem DI czasu wykonania* — dostawca `Logger`
musi zostać dostarczony przez `provide` w miejscu wywołania. Odpowiadającym
uprawnieniem architektonicznym jest `Capability.Read(ResourceTag.Logger)` (lub
zapis `Capability.Custom("logger")` w `@arch_module(...)`, reprezentowany
jako `Capability.CustomCapability("logger")` w
`core.architecture.types.Capability`), które jest zezwoleniem
architektonicznym czasu kompilacji w `@arch_module(...)`. Oba mechanizmy
działają w innych warstwach i odpowiadają na inne pytania.

### „Czy nie są to po prostu efekty algebraiczne?” {#aren-t-algebraic-effects-exactly-this}

Verum *nie* ma efektów algebraicznych. System własności obliczeniowych
śledzi `PropertySet` (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`,
`Allocates`, `Deallocates`, `ReadsExternal`, `WritesExternal`, `FFI`, `Spawns`,
a także tagowane zasobami `Reads` / `Writes` / `SpawnsKind`) w czasie
kompilacji bez żadnego aparatu uchwytów (handlerów). System kontekstów to
wstrzykiwanie zależności ze statycznym sprawdzaniem wymagań, a nie uchwyty
efektów algebraicznych. Nazywanie własności obliczeniowych „efektami
algebraicznymi” wypacza oba mechanizmy.

### „Dlaczego nie umieścić uprawnień na funkcjach zamiast na cogach?” {#why-not-put-capabilities-on-functions-instead-of-cogs}

Wiersze uprawnień dla poszczególnych funkcji istnieją jako widok
*wywnioskowany* (`verum arch query` emituje dla każdej funkcji pola
`functions[].atoms` oraz zmienne wierszowe `open_over`, a szwy protokołów
ograniczają implementacje przez `@max_shape(...)`). Główna *zadeklarowana*
kotwica uprawnień rezyduje na poziomie coga, ponieważ przegląd architektoniczny
odbywa się na poziomie cogów — audytorzy kontrolują moduły i szwy kompozycji,
zamiast utrzymywać zduplikowane adnotacje na każdej prywatnej funkcji pomocniczej.

## 10. Odsyłacze {#10-cross-references}

- [Prymityw Capability](./primitives/capability.md) — typ architektonicznego
  zezwolenia.
- [Funkcje — czystość i własności obliczeniowe](../language/functions.md#purity-and-computational-properties) —
  sprawdzanie `pure fn` i `PropertySet` na poziomie funkcji.
- [System kontekstów](../language/context-system.md) — mechanizm DI czasu
  wykonania (`context`, `provide`, `using`).
- [Architektura ATS-V-2 oparta na wnioskowaniu](./ats-v2-direction.md) —
  wnioskowanie uprawnień oparte na wierszach oraz `verum arch query`.
- [Antywzorzec AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Antywzorzec AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022) —
  wieloskokowa eskalacja uprawnień w łańcuchach kompozycji.
- [Weryfikacja → bramki poprawności](../verification/soundness-gates.md) —
  bramki weryfikacyjne poziomu audytowego w kolejnych wydaniach.
