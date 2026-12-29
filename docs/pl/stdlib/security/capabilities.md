---
sidebar_position: 14
title: "capabilities — bramkowanie uprawnień i granice"
description: "Bramkowanie uprawnień w czasie wykonania przez core.security.permission, ograniczenia uprawnień na poziomie wartości, limity adnotacji klasyfikacji kompilatora oraz oddzielenie od etykiet czasu wykonania."
status: partial
status_detail: "Pierścień 5 (domain). core-tests/security/permission przechodzi w interpreterze; ograniczenia uprawnień na poziomie wartości oraz adnotacje klasyfikacji kompilatora działają jako odrębne mechanizmy, a parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/pl/docs/stdlib/security/capabilities"
---

# Granice uprawnień, bramkowania i klasyfikacji {#capabilities-permission-gating-and-classification-boundaries}

**Pierścień 5 (`domain`) — bramkowanie w czasie wykonania w `core.security.permission` oraz granice uprawnień na poziomie języka**

Verum rozdziela cztery mechanizmy, które często bywają mylone podczas
przeglądów bezpieczeństwa. Świadomość tego, co faktycznie egzekwuje każdy
z nich, zapobiega fałszywemu poleganiu na nieobsługiwanych adnotacjach:

| Mechanizm | Moduł / Składnia | Co faktycznie robi |
|---|---|---|
| **Router uprawnień czasu wykonania** | `core.security.permission` | Kieruje jawne sprawdzenia uprawnień w czasie wykonania `(PermissionScope, target_id)` przez `PermissionRouter` hosta/interpretera z pamięcią podręczną decyzji i licznikami telemetrii |
| **Ograniczenia uprawnień na wartościach** | `T with [Read, Write]` | Osłabia operacje dozwolone na wartości na poziomie typów (nigdy nie nadaje nowej władzy) |
| **Znaczniki klasyfikacji czasu wykonania** | `core.security.labels` | Przenosi wartości `Label` czasu wykonania oraz jawne porównania `flows_to` / `join` |
| **Adnotacje klasyfikacji kompilatora** | `@classification`, `@declassify` | Statyczne sprawdzenia deklaracji i granic kontekstu przy podniesionym `mls_level`; odrębne od etykiet czasu wykonania |

:::warning{title="Brak modułu core.security.capabilities oraz kontraktu @cap(...)"}
`core.security.capabilities` **nie** jest modułem biblioteki standardowej,
a `@cap(...)` **nie** jest wbudowanym atrybutem autoryzacji. Nierozpoznany
atrybut może skompilować się z ostrzeżeniem, nie egzekwując żadnej polityki.
Sprawdź [rejestr atrybutów](/pl/docs/reference/attribute-registry) pod kątem
rozpoznawanych atrybutów i użyj `core.security.permission` do sprawdzeń
uprawnień w czasie wykonania.
:::

---

## `core.security.permission` — router uprawnień czasu wykonania {#core-security-permission-runtime-permission-router}

`core.security.permission` udostępnia mostek biblioteki standardowej do
rutera uprawnień czasu wykonania `PermissionRouter`. Bramkowane operacje
systemowe — surowe wywołania systemowe, dostępy do systemu plików, bindowania/łączenia
sieciowe, sterowanie procesami, surowe operacje pamięciowe, kryptograficzne
wywołania RNG/HSM hosta oraz uprzywilejowane zegary — kierują pary
`(scope, target_id)` przez ten ruter przed wykonaniem. Decyzja `Deny`
natychmiast przerywa operację ustrukturyzowanym błędem `PermissionDenied`.

### Szybki start — bramkowanie operacji systemu plików i sieciowych {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

Opakowanie konkretnej operacji w funkcję pomocniczą zwracającą `Result`:

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

Zakresy dzielą przestrzenie nazw identyfikatorów celów, aby decyzja w jednej
przestrzeni nazw nie mogła utworzyć aliasu ani zatruć innej (na przykład
`(PermissionScope.Syscall, 99)` i `(PermissionScope.FileSystem, 99)` zajmują
odrębne klucze w pamięci podręcznej).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| Wariant | Znacznik przewodowy | Typowa konwencja `target_id` |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Numer wywołania systemowego platformy |
| `PermissionScope.FileSystem` | `1_u32` | Stabilny skrót rozwiązanej ścieżki (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | Stabilny skrót `"host:port"` (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Rodzaj operacji na procesie / sygnale |
| `PermissionScope.Memory` | `4_u32` | Rodzaj surowego regionu pamięci lub klasa rozmiaru |
| `PermissionScope.Cryptography` | `5_u32` | Algorytm kryptograficzny lub znacznik RNG/HSM hosta |
| `PermissionScope.Time` | `6_u32` | Identyfikator uprzywilejowanego zegara (np. `clock_settime`) |

Metody na `PermissionScope`:

- `name(self) -> Text` — zwraca stabilną nazwę wariantu (`"Syscall"`, `"FileSystem"`, …).
- `to_wire_tag(self) -> UInt32` — odwzorowuje zakres na jego znacznik przewodowy `0..=6`.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — odwzorowanie odwrotne; zwraca `Maybe.None` dla nierozpoznanych znaczników.

### `PermissionDecision` i `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` utrzymuje swoje pola `scope`, `target_id` i `policy` jako prywatne; wywołujący formatują odmowy za pomocą `.message(self) -> Text`.

| Typ | Metoda | Sygnatura | Zachowanie |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `true` dla `Allow`, `false` dla `Deny` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `true` dla `Deny`, `false` dla `Allow` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | Konstruuje odmowę z `policy: Maybe.None` |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Konstruuje odmowę przypisującą nazwaną regułę polityki |
| `PermissionDenied` | `message` | `fn(self) -> Text` | Formatuje `"permission denied: <Scope>(<target_id>)"` wraz z przypisaniem reguły, jeśli występuje |

### Kierowanie sprawdzeń i pomocniki identyfikatorów celów {#routing-checks-and-target-id-helpers}

| Funkcja | Sygnatura | Przeznaczenie |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Idiomatyczna bramka uprawnień zgodna z `?` |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | Typowany wynik `Allow` / `Deny` bez konstruowania `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Szybkie sprawdzenie logiczne, gdy nie jest potrzebny kontekst błędu |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | Niskopoziomowa `@intrinsic("permission_check_wire")` zwracająca `0_u32` (Allow) lub `1_u32` (Deny) |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Deterministyczny niekryptograficzny 64-bitowy skrót FNV-1a napisu ścieżki |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | Bez-alokacyjny 64-bitowy skrót FNV-1a napisu `"host:port"` |

### Obserwowalność rutera — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` odczytuje pięć liczników czasu wykonania z rutera bez
alokacji, pozwalając testom i audytom produkcyjnym weryfikować zachowanie
pamięci podręcznej oraz potwierdzać, czy polityka hosta została uruchomiona.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 punktów bazowych
    stats.observed_active_policy()
}
```

`PermissionStats` utrzymuje swoje pięć pól liczników jako prywatne; zewnętrzni wywołujący sprawdzają je poprzez `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()` lub surowe `permission_stats_read_wire(0..=4)`:

| Element | Sygnatura | Uwagi |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Tworzy migawkę pięciu liczników rutera (`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`) w nieprzezroczystej strukturze `PermissionStats` |
| `permission_clear_stats` | `fn()` | Zeruje wszystkie pięć liczników przy zachowaniu pamięci podręcznej decyzji `(scope, target_id)` |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | Zwraca `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Współczynnik trafień w pamięci podręcznej w punktach bazowych (`0..=10000`; zwraca `0`, gdy `total == 0`) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `true`, gdy `policy_invocations > 0` lub `denials > 0` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Niskopoziomowy selektor licznika `@intrinsic` (`0..=4`; poza zakresem zwraca `0`) i zerowanie |

### Semantyka i pułapki {#semantics-and-pitfalls}

- **Domyślny ruter zezwala na wszystko.** Dopóki osadzający lub środowisko
  uruchomieniowe hosta nie zainstaluje jawnej polityki, `check_permission`
  zwraca `Result.Ok(())`. Nie zakładaj, że `check_permission` odrzuca
  operacje bez skonfigurowania polityki hosta.
- **Buforowanie na ciepłej ścieżce.** Powtarzane sprawdzenia dla tej samej pary
  `(scope, target_id)` trafiają do jednoelementowej szybkiej pamięci podręcznej
  lub mapy zaplecza. Wywołanie `permission_clear_stats()` zeruje wyłącznie
  liczniki; buforowane decyzje pozostają aktywne.
- **Niekryptograficzne skróty celów.** `stable_path_id` i `stable_address_id`
  używają 64-bitowego FNV-1a dla szybkich deterministycznych kluczy pamięci
  podręcznej. Przed obliczeniem skrótu znormalizuj ścieżki (rozwiązując `.`,
  `..` i dowiązania symboliczne), aby równoważne ścieżki odwzorowywały się na
  ten sam `target_id`.

---

## Ograniczenia uprawnień na wartościach {#capability-restrictions-on-values}

Język udostępnia osobną postać typu z ograniczeniami uprawnień,
`T with [Read, Write]`, która opisuje ograniczenia na istniejącej wartości,
a nie nadanie władzy funkcji. Zobacz
[osłabianie uprawnień](/pl/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
oraz [typy z ograniczeniami uprawnień](/pl/docs/language/types#capability-restricted-types).

Ograniczenia uprawnień na poziomie wartości nie uwierzytelniają użytkowników ani
nie wyprowadzają uprawnień z etykiet bezpieczeństwa czasu wykonania. Kod
aplikacji musi jawnie walidować poświadczenia i egzekwować polityki autoryzacji
przed wykonaniem uprzywilejowanych operacji.

## Etykiety czasu wykonania i deklasyfikacja {#runtime-labels-and-declassification}

[`core.security.labels`](/pl/docs/stdlib/security/labels) dostarcza znaczniki
klasyfikacji czasu wykonania. `Labeled<T>` przechowuje pole `Label` czasu
wykonania zamiast parametru etykiety na poziomie typu i nie eksportuje żadnego
ekstraktora `declassify` ani automatycznego haka audytu. Jego wywołanie zwrotne
`combine` otrzymuje surowe wartości i nie jest powstrzymywane przed ich
logowaniem ani eksportowaniem; weryfikuj skutki uboczne wywołania zwrotnego bezpośrednio.

## Adnotacje klasyfikacji kompilatora {#compiler-classification-annotations}

Obsługa kompilatora dla `@classification` i `@declassify` jest oddzielona
zarówno od `core.security.permission`, jak i od znaczników `Labeled<T>` czasu
wykonania. W przeglądzie przepływu w dół klasyfikacji `@declassify` na funkcji
powoduje pominięcie ciała tej funkcji; nie rozpakowuje `Labeled<T>`, nie wymaga
sprawdzenia uprawnień w czasie wykonania ani nie dowodzi, że ujawnienie danych
jest bezpieczne.

Zwykły potok kompilacji egzekwuje sprawdzenia deklaracji oraz granic kontekstu
przy podniesionym `mls_level`. Przegląd klasyfikacji wywołań nie jest
zintegrowany z tym potokiem, a jego plik pomocniczy klasyfikacji nie zapewnia
śledzenia leksykalnego ani importowanych sygnatur. Przejście sprawdzeń deklaracji
nie ustanawia więc nieinterferencji ani nie zapobiega każdemu międzyproceduralnemu
ujawnieniu.

Czytnik adnotacji i przegląd znajdują się w
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
oraz
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Podczas przeglądu bezpieczeństwa traktuj kierowanie uprawnień w czasie
wykonania (`core.security.permission`), typy uprawnień na poziomie wartości,
porównania `Label` czasu wykonania oraz adnotacje klasyfikacji kompilatora jako
odrębne mechanizmy.

## Zobacz także {#see-also}

- [`core.security.labels`](/pl/docs/stdlib/security/labels) — znaczniki klasyfikacji czasu wykonania, `flows_to` i `join`
- [`core.security.regions`](/pl/docs/stdlib/security/regions) — model rachunku regionów Tofte'a-Talpina
- [Przewodnik bezpieczeństwa](/pl/docs/guides/security) — praktyki bezpieczeństwa aplikacji
- [Typy z ograniczeniami uprawnień](/pl/docs/language/types#capability-restricted-types) — składnia typów na poziomie wartości `T with [...]`
- [Rejestr atrybutów](/pl/docs/reference/attribute-registry) — rozpoznawane atrybuty kompilatora
