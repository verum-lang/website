---
sidebar_position: 8
title: Weryfikacja różnicowa jąder
description: "Bezpośrednie sprawdzanie dowodów i sprawdzanie metodą NbE, warstwa polityki oparta na manifeście oraz zakres weryfikacji międzyimplementacyjnej."
slug: "/pl/docs/verification/two-kernel-architecture"
locale: "pl"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# Weryfikacja różnicowa jąder {#differential-kernel-verification}

Rejestr Verum uruchamia wiele mechanizmów weryfikacyjnych na tym samym
certyfikacie. Mechanizm sprawdzający bezpośredni (`proof_checker`) oraz mechanizm sprawdzający metodą NbE używają różnych
algorytmów. Slot `kernel_v0` opakowuje bezpośredni mechanizm sprawdzający w dodatkowe
sprawdzenia manifestu oraz polityki metateoretycznej. To rozróżnienie określa, jakie
rodzaje wspólnych usterek może ujawnić porównanie.

## Szybki start {#quick-start}

Zweryfikuj domkniętą tożsamość arytmetyczną, którą zarówno mechanizm sprawdzający oparty na podstawianiu, jak i mechanizm NbE w Verum walidują identycznie:

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. Dlaczego wiele jąder? {#1-why-multiple-kernels}

Niezależne implementacje mogą różnić się w wynikach z powodu usterki podstawiania,
konwersji, typowania lub obsługi uniwersów. Porównywanie ich na poprawnych
i niepoprawnych certyfikatach sprawia, że takie rozbieżności stają się odtwarzalne.
Zgodność wyników nie wyklucza wspólnego błędu specyfikacji, wspólnego błędu funkcji pomocniczej
ani nieprzetestowanego przypadku.

Jednostką porównania jest certyfikat w obsługiwanym fragmencie języka, a nie
każda funkcja reprezentowana przez szerszą skrzynię `verum_kernel`. Wynik
musi wskazywać uczestniczące implementacje oraz to, czy ich sprawdzenia
zakończyły się w ramach wybranych limitów.

## 2. Jądro zaufanej bazy — Algorytm A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker` sprawdza język `Term` oparty na indeksach de Bruijna z
funkcjami zależnymi, parami zależnymi, wyrażeniami poziomów uniwersów oraz
typami identycznościowymi z zaimplementowanym eliminatorem transportu. Wykonuje
jawne przesuwanie indeksów, podstawianie oraz sprawdzanie konwersji.

Domknięty `Certificate` zawiera term oraz deklarowany dla niego typ.
`Certificate::verify` sprawdza deklarowany typ oraz term w pustym
kontekście. Dowolne węzły SMT, typów uściślających, kubiczne i aksjomatów szkieletowych nie
należą do tego języka. Zob. [referencję reguł](./trusted-kernel.md).

## 3. Jądro NbE — Algorytm B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe` sprawdza ten sam język termów za pomocą
normalizacji przez ewaluację (Normalisation by Evaluation). Termy są ewaluowane do wartości i domknięć;
cytowanie (quotation) odtwarza postaci normalne w celu porównania.

Algorytmy ewaluacji oraz obsługi zmiennych wiązanych różnią się od bezpośredniego
mechanizmu sprawdzającego. Implementacje współdzielą jednak składnię, reprezentację poziomów oraz
typy błędów, w tym funkcje pomocnicze poziomów. Dlatego usterka we współdzielonej
normalizacji uniwersów może dotknąć oba mechanizmy. „Inny algorytm” to użyteczna
własność inżynieryjna, a nie deklaracja pełnej niezależności implementacyjnej.

## 4. Weryfikator manifestu kernel_v0 — Algorytm C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` wykonuje następujące operacje:

1. Wywołuje `Certificate::verify`, czyli bezpośredni mechanizm sprawdzający.
2. Sprawdza politykę statusów rozładowania (discharge-status) manifestu bootstrapu.
3. Sprawdza zadeklarowane wymagania metateoretyczne względem skonfigurowanego pułapu.
4. Sprawdza odpowiadające wyniki dyspozycji ścisłych funkcji wewnętrznych (strict-intrinsic dispatch).

Ta warstwa opakowująca potrafi wykryć rozbieżność manifestu lub polityki. Nie potrafi niezależnie
obalić błędnego werdyktu dla termu podzielanego już z jej pierwszym krokiem. Nie kompiluje
też ani nie uruchamia korpusu bootstrapu napisanego w języku Verum jako osobnego
mechanizmu sprawdzania dowodów. Etykieta „Algorytm C” nazywa slot rejestru, a nie trzecią
niezależną implementację konwersji.

Autorytet ten jest widoczny w pliku
[`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs).

## 5. Bramka różnicowa {#5-the-differential-gate}

Uruchamiana z kopii roboczej Verum z wybranym docelowym plikiem binarnym:

```bash
verum audit --differential-kernel --format json
```

Audyt wykorzystuje baterię kanoniczną z modułu
`verum_kernel::canonical_battery`. Rejestr raportuje jednomyślną
akceptację, jednomyślne odrzucenie albo rozbieżność wraz z diagnostyką uczestniczących
mechanizmów sprawdzających. Bateria zawiera oczekiwane przypadki odrzucenia:
akceptowanie każdego wejścia jest usterką, a nie udanym audytem.

`verum check-proof file.vproof` używa bezpośredniego mechanizmu sprawdzającego. Nie
uruchamia niejawnie całego rejestru. Konsumenci wymagający wielu sprawdzeń
muszą wywołać wybrany profil porównawczy i zachować jego wynik.

Błąd z jednego mechanizmu sprawdzającego może odzwierciedlać nieobsługiwane wejście, limit zasobów
lub ograniczenie polityki. Przed stwierdzeniem, że inny mechanizm zaakceptował
niepoprawne twierdzenie, należy zbadać konkretny rezultat. Wadliwie sformułowany certyfikat
oraz fałszywe zdanie matematyczne to również różne stwierdzenia.

## 6. Warstwa fuzzingu mutacyjnego {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

Audyt mutacyjny bada zmiany certyfikatów zalążkowych i zachowuje
kontrprzykłady łamiące zgodność. Pokrycie zależy od korpusu zalążków,
operacji mutacji oraz budżetu. Zminimalizowana rozbieżność jest użytecznym
dowodem regresyjnym; brak rozbieżności nie stanowi wyczerpującej weryfikacji
rachunku ani jego implementacji.

Dla porównania międzyjęzykowego:

```bash
verum audit --differential-lean-checker --format json
```

Uruchamia to wykonywalny referencyjny mechanizm sprawdzający Verum napisany w Lean. Różni się to
od udowodnienia poprawności samego mechanizmu sprawdzającego w Lean oraz od
wyeksportowania każdego dowodu Verum jako derywacji we własnej teorii typów Lean.
Zob. [protokół porównawczy Lean](../architecture/differential-lean-checker.md).

## 7. Znacznik żywotności — własny test audytu {#7-liveness-pin-the-audit-s-own-check}

Celowo zawsze akceptujący mechanizm sprawdzający jest użytecznym dublerem testowym: musi
nie zgadzać się na kontrolach odrzucających. Sprawdza to, czy środowisko testowe porównuje
rzeczywiste wyniki. Kontrole pozytywne dodatkowo zapobiegają temu, by zepsuta
implementacja zawsze odrzucająca sprawiała wrażenie poprawnej.

Te kontrole należy utrzymywać oddzielnie od autorytetu produkcyjnego. Dubler testowy
może testować audyt, ale nigdy nie może oddawać głosu autoryzującego
twierdzenie.

## 8. Dlaczego ma to znaczenie w praktyce {#8-why-this-matters-in-practice}

Dla systemu zarządzania teoriami poświadczenie porównania identyfikuje artefakt,
mechanizmy, które go sprawdziły, ich wyniki oraz ewentualne rozbieżności. Wspiera ono
precyzyjne raporty regresyjne oraz ponowne sprawdzenie po aktualizacji mechanizmu sprawdzającego.
[Profil Noesis](./knowledge-systems.md) utrzymuje to poświadczenie oddzielnie
od założeń fundamentu oraz twierdzeń o translacji.

Technika ta ma swoje precedensy. Dokumentacja Lean opisuje
niezależne implementacje mechanizmów sprawdzających; wkład Verum należy oceniać
przez pryzmat zaimplementowanego pokrycia i użytecznej integracji, a nie przez twierdzenie,
że innym systemom brakuje niezależnego sprawdzania.
[Dokumentacja jądra Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

## 9. Delegowanie zaufania {#9-the-trust-delegation}

Każdy zaakceptowany certyfikat pozostaje warunkowy względem poprawności wybranego mechanizmu sprawdzającego,
dekodera oraz środowiska wykonania. Porównywanie algorytmów
zmniejsza narażenie na część błędów implementacyjnych. Nie usuwa jednak współdzielonego
kodu, zależności kompilatora ani sprzętu oraz nie dowodzi zgodności
między formalnym stwierdzeniem a zamierzonym twierdzeniem zewnętrznym.

Wpisy manifestu i cytowania szkieletowe dokumentują dodatkowe założenia;
nie mogą one zastąpić brakującej derywacji. Sprawdzanie dowodów,
inwentarze założeń oraz dowody zachowania semantyki przy kompilacji należy traktować rozłącznie.

## 10. Kontrakt samohostingu {#10-self-hosting-contract}

Samohostowane jądro wymagałoby wykonywalnej implementacji w języku Verum,
przypiętej ścieżki bootstrapu/kompilatora oraz testów porównawczych w tym samym
języku certyfikatów. Jego własna kompilacja i metateoria nadal
wymagałyby jawnego argumentu zaufania. Istniejąca warstwa manifestu nie
ustanawia tych własności poprzez samo odczytywanie deklaracji napisanych w Verum.

## 11. Odsyłacze {#11-cross-references}

- [Reguły termów dowodowych](./trusted-kernel.md)
- [Granice zaufania jądra](../architecture/trusted-kernel.md)
- [Wewnątrzprocesowy protokół różnicowy](../architecture/three-kernel-differential.md)
- [Odtwarzanie dowodów z zewnętrznych dowodzaczy](../architecture/external-prover-verification.md)
- [Profil weryfikacji systemu wiedzy](./knowledge-systems.md)
