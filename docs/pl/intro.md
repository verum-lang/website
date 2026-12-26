---
sidebar_position: 1
title: Wprowadzenie
description: Poznaj platformę języka Verum — język, wykonywanie, biblioteki, narzędzia i weryfikację — oraz wybierz punkt wyjścia.
slug: "/pl/docs/intro"
locale: "pl"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# Platforma języka Verum {#the-verum-language-platform}

**Verum łączy język systemowy, silnik wykonawczy, bibliotekę standardową,
narzędzia deweloperskie oraz infrastrukturę weryfikacji w jednej platformie.**
Jego głównym zagadnieniem projektowym jest to, jak sprawić, by typy, pamięć,
zależności, kontrakty i architektura współdziałały przez cały cykl życia programu.

Możesz zacząć od zwykłych funkcji, rekordów i dopasowywania wzorców.
Uściślenia wyrażają ograniczenia na wartościach; konteksty nazywają zależności;
kontrakty i dowody pozwalają formułować i sprawdzać silniejsze własności.
Ambicją platformy jest tak ścisłe powiązanie tych warstw, aby twierdzenie
o systemie można było powiązać zarówno z jego implementacją, jak i z jego
walidacją.

## Verum w 30 sekund {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

Zapisz ten kod jako `order.vr` i uruchom `verum run --interp order.vr`
(`--interp` to skrót od `--tier interpret`, wypisuje `Order 1 paid: 42`)
lub `verum verify order.vr`, aby statycznie rozstrzygnąć uściślenia `Positive`. Jedna ujednolicona forma `type ... is`
obejmuje typy uściślające, rekordy i typy sumaryczne; `implement` dołącza
metody; `match` sprawdza wyczerpująco wszystkie przypadki; `print(f"...")`
formatuje i wypisuje dane wyjściowe bez składni makr.

## Wybierz punkt wyjścia {#choose-a-starting-point}

| Twój cel | Zacznij tutaj | Kontynuuj z |
|----------|---------------|-------------|
| Przechodzisz z Rusta, TypeScriptu, Go lub C++ | [Model mentalny i kamień z Rosetty](/pl/docs/getting-started/mental-model) | [Przewodniki migracji](/pl/docs/migrating/from-rust) |
| Uruchomić program | [Instalacja](/pl/docs/getting-started/installation) | [Pierwsza godzina z Verum](/pl/docs/getting-started/first-hour) |
| Poznać składnię | [Przegląd języka](/pl/docs/getting-started/tour) | [Dokumentacja języka](/pl/docs/language/overview) |
| Zbudować aplikację | [Struktura projektu](/pl/docs/getting-started/project-structure) | [Biblioteka standardowa](/pl/docs/stdlib/overview) |
| Dodać sprawdzenia poprawności | [Typy uściślające](/pl/docs/language/refinement-types) | [Kontrakty](/pl/docs/verification/contracts) |
| Zrozumieć wykonywanie | [Poziomy wykonania](/pl/docs/architecture/runtime-tiers) | [Potok kompilacji](/pl/docs/architecture/compilation-pipeline) |
| Zbadać komunikat diagnostyczny | [Diagnostyka](/pl/docs/reference/diagnostics) | [Dokumentacja CLI](/pl/docs/reference/cli-commands) |

## Jak warstwy ze sobą współdziałają {#how-the-layers-fit-together}

### Język i dane {#language-and-data}

Rekordy, typy sumaryczne i wyczerpujące dopasowywanie wzorców modelują Twoją
domenę. Protokoły i typy generyczne wyrażają zachowanie wielokrotnego użytku.
`List`, `Map`, `Set` i `Text` dostarczają wspólnego słownictwa kolekcji,
podczas gdy `Result` i `Maybe` reprezentują operacje mogące zawieść oraz
wartości opcjonalne.

Zacznij od [typów](/pl/docs/language/types), a następnie poznaj
[protokoły](/pl/docs/language/protocols) i
[typy generyczne](/pl/docs/language/generics). Kwalifikowane nazwy typów
wskazują moduł będący właścicielem deklaracji; dwa rekordy o identycznych
polach nadal mogą być różnymi typami.

### Wykonywanie i pamięć {#execution-and-memory}

Kompilator obniża kod źródłowy do kodu bajtowego Verum. Interpreter wykonuje
ten kod bajtowy bezpośrednio, natomiast LLVM AOT kompiluje go do programu
natywnego. Podczas porównywania zachowania używaj jawnych trybów:

```bash
verum run --tier interpret events.vr   # skrót: verum run --interp events.vr
verum run --tier aot events.vr         # skrót: verum run --aot events.vr
```

`--interp` i `--aot` to skróty od `--tier interpret` oraz `--tier aot`.
Tryby te współdzielą język i reprezentację pośrednią, lecz ich pokrycie
implementacyjne należy oceniać pod kątem używanego obciążenia.
[Przewodnik po środowisku uruchomieniowym](/pl/docs/architecture/runtime-tiers)
wyjaśnia wybór trybu i jego ograniczenia.

Kwalifikatory referencji opisują zasady dostępu i sprawdzania. Są one odrębne
od trybu wykonania oraz od własności czy zwalniania zasobów. Przeczytaj
[przewodnik po referencjach](/pl/docs/language/references), zanim zaczniesz
polegać na kwalifikatorze referencji jako gwarancji czasu życia.

### Zależności, współbieżność i biblioteki {#dependencies-concurrency-and-libraries}

Klauzula `using [...]` funkcji nazywa konteksty, których funkcja potrzebuje.
Dzięki temu zależności, takie jak logowanie czy zegary, stają się częścią
jej interfejsu. Zobacz [system kontekstów](/pl/docs/language/context-system).

Interfejsy API asynchroniczne również mają kontrakty wykonania. W bieżącej
implementacji wywołanie funkcji asynchronicznej rozpoczyna wykonywanie jej
ciała natychmiast (eagerly); nie zakładaj, że przekazanie już obliczonego
wyniku do wrappera limitu czasu lub anulowania sprawi, iż pierwotna
operacja stanie się przerywalna.
[Przewodnik po asynchroniczności](/pl/docs/language/async-concurrency)
wyjaśnia granice operacji.

[Biblioteka standardowa](/pl/docs/stdlib/overview) obejmuje podstawowe
kolekcje, I/O, współbieżność oraz moduły aplikacyjne. Korzystaj z dokumentacji
i udokumentowanego statusu każdego modułu, aby ocenić jego API i wspierane
ścieżki.

### Kontrakty, dowody i architektura {#contracts-proofs-and-architecture}

Uściślenia nakładają predykaty na typy. Kontrakty wyrażają wymagania i
warunki końcowe. Ustawienia weryfikacji decydują o tym, czy zobowiązanie
jest sprawdzane w czasie wykonania, rozstrzygane statycznie, czy opatrzone
certyfikatem. Sprawdzenia w czasie wykonania wiążą się z kosztem
wydajnościowym; gwarancje dowodowe zależą od własności, wspieranych
konstrukcji i przyjętych założeń.

Przeczytaj [kontrakty](/pl/docs/verification/contracts) dla własności na
poziomie aplikacji, [dowody](/pl/docs/verification/proofs) dla jawnej
pracy z dowodami oraz [zaufane jądro](/pl/docs/architecture/trusted-kernel)
dla poznania granicy sprawdzania. Weryfikacja danej własności sama w sobie
nie certyfikuje kompilatora, bibliotek ani środowiska wdrożeniowego.

[Architektura jako typy](/pl/docs/architecture-types) rozszerza tę samą ideę
na uprawnienia, zależności i niezmienniki granic. Twierdzenia architektoniczne
oraz ich status w cyklu życia sprawiają, że zamierzona struktura staje się
inspekcjonowalna.

### Narzędzia i pętla wytwarzania oprogramowania {#tools-and-the-development-loop}

CLI łączy kompilację i wykonywanie z poleceniami do formatowania, testowania
oraz analizy. Aby skorzystać ze zintegrowanej lokalnej przestrzeni roboczej
z edytorem, widokiem architektury źródeł i wynikami uruchomień powiązanymi ze
źródłem, uruchom **Verum Studio** poleceniem `verum studio .` (zobacz
[przegląd Studio](/pl/studio) oraz
[podręcznik Studio](/pl/docs/tooling/studio)). Integracja z edytorami
wykorzystuje serwer języka. Zacznij od
[narzędzi CLI](/pl/docs/tooling/cli),
[wsparcia dla edytorów](/pl/docs/tooling/lsp) lub
[dokumentacji poleceń](/pl/docs/reference/cli-commands).

## Bieżąca implementacja {#current-implementation}

**Znane ograniczenia:** pokrycie interpretera i natywnego AOT nie jest
zamienne. Natywna destrukcja zasobów oraz niektóre kombinacje importowanych
typów generycznych i wywoływalnych wciąż mają otwarte luki poprawnościowe.
Obecność API, pomyślne sprawdzenie typów ani pomyślne uruchomienie w
interpreterze nie dowodzą, że ten sam program jest gotowy do wdrożenia
natywnego. Sprawdź
[przewodnik po wykonywaniu](/pl/docs/architecture/runtime-tiers) i
[referencje](/pl/docs/language/references) pod kątem objętych tym kontraktów.

Aby przeprowadzić konkretną ewaluację, zanotuj wersję zestawu narzędzi,
platformę docelową, tryb wykonania oraz ustawienia; przetestuj ścieżki
sukcesu i błędów programu w tej konfiguracji. Sprawdzaj obserwowalne
wyjście i zachowanie zasobów, a także kod wyjścia procesu. Przechowuj te
sprawdzenia razem z aplikacją, aby zmiany w zestawie narzędzi można było
oceniać według tych samych wymagań.

Niezawodność przemysłowa jest celem inżynierskim platformy. Gotowość jest
własnością wspieranej konfiguracji i zwalidowanego obciążenia, z jawnymi
limitami oraz dowodami stojącymi za gwarancjami, na których polegasz.
