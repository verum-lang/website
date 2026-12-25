---
id: "page:/pl/blog/ai-agents-tests-and-proofs"
slug: "/pl/blog/ai-agents-tests-and-proofs"
title: "Przegląd łatki AI, która przechodzi każdy przypadek wejściowy"
description: "Wszystkie osiem asercji przechodzi po edycji gałęzi. Złam zamiast tego jedną asercję, a dowód nadal przejdzie. Odtwórz oba wyniki w języku Verum."
publishedAt: "2026-10-28"
authors: ["Zespół Verum"]
cover: { src: "/img/blog/ai-agents-tests-and-proofs.svg", width: 960, height: 540 }
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "pl"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# Przegląd łatki AI, która przechodzi każdy przypadek wejściowy {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Blog inżynieryjny Verum](/pl/blog) · 3 / 3 · *Opublikowano 2026-10-28 · Zespół Verum*

Wypróbuj to ćwiczenie z przeglądu kodu z agentem programistycznym. Zapytaj, czy bezpiecznie jest uprościć `if ready && requested` do `if requested`. Oczywisty argument przemawiający za tym rozwiązaniem jest taki, że funkcja pomocnicza i tak sprawdza `ready` przy obliczaniu wyniku, a testy pokrywają każdą kombinację trzech wejść logicznych.

W poniższym przykładzie zmodyfikowany program rzeczywiście przechodzi wszystkie osiem asercji. Weryfikator wykrywa jednak wywołanie, które narusza kontrakt funkcji pomocniczej dla dwóch z tych zestawów danych wejściowych. Możemy odtworzyć oba wyniki, a następnie odwrócić eksperyment, psując zaledwie jedną asercję.

## Kompletna tabela wartości zwracanych {#the-feedback-loop-can-validate-its-own-misunderstanding}

Zapisz ten [przykład w Verum](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) jako `contracted_transition.vr`. Punkt wejścia wywołuje `publish` dokładnie raz dla każdego zestawu argumentów. Publikacja jest tu jedynie decyzją logiczną. Żaden komunikat nie opuszcza procesu.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

Uruchom te trzy polecenia oddzielnie, aby błąd w jednym z nich nie ukrył kolejnego wyniku.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

Program wypisuje `contracted-transition: all input cases passed`. [Raport z weryfikacji](/pl/docs/architecture/verification-pipeline) wykazuje trzy udowodnione funkcje oraz `main: no obligations`. Zapamiętaj tę ostatnią linię.

## Usunięcie jednego warunku strażniczego {#more-execution-is-not-necessarily-more-discrimination}

Wprowadź tylko tę zmianę w funkcji `publish` i powtórz wszystkie trzy polecenia.

```diff
-    if ready && requested {
+    if requested {
```

Polecenie `check` kończy się powodzeniem. Interpreter wypisuje dokładnie ten sam komunikat. W raporcie z weryfikacji funkcje `finish` oraz `checked_finish` nadal przechodzą pomyślnie. Błąd występuje w funkcji `publish`.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

Dlaczego w kontrprzykładzie dla funkcji trójargumentowej brakuje parametru `accepted`? Podstaw dwie wartości zwrócone przez weryfikator.

| `accepted` | Oryginalna ścieżka | Zmodyfikowana ścieżka | Obie zwracają |
|---|---|---|---|
| `false` | Pomiń wywołanie | `checked_finish(false, false)` | `false` |
| `true` | Pomiń wywołanie | `checked_finish(false, true)` | `false` |

Oba wywołania naruszają warunek `requires ready`, zanim wartość `accepted` zacznie mieć jakiekolwiek znaczenie. Podczas wykonania w interpreterze ewaluacja `ready && accepted` w funkcji `finish` nadal daje `false`. Dokładnie tego oczekują trzecia i czwarta asercja. Dodanie kolejnych wierszy do tej tabeli nie pozwoli rozróżnić tych ścieżek.

A co, jeśli agent usunie klauzulę `requires ready` z obu funkcji pomocniczych? Zmienia to zakres tego, co wolno zrobić każdemu wywołującemu. Tworzy to również nowe zobowiązanie dowodowe. Dla wywołania `finish(false, true)` ciało funkcji zwraca `false`, podczas gdy `ensures result == accepted` wymaga `true`. Zmiana kontraktu wymaga osobnego przeglądu.

## Złamanie samego testu {#the-evaluator-itself-can-be-wrong}

Przywróć oryginalną gałąź warunkową. Zmień jedynie ostatnią asercję w funkcji `main`.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

Tym razem interpreter zatrzymuje się na tej asercji. Weryfikator nadal raportuje trzy udowodnione funkcje oraz `main: no obligations`. Asercja oczekuje błędnej odpowiedzi. Żaden z kontraktów tych trzech funkcji nie uległ zmianie.

Oto zestawienie wyników obok siebie. Każda zmiana wychodzi od oryginalnego pliku.

| Kod źródłowy | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Oryginalny | Zaliczono | Wszystkie osiem przechodzi | Trzy udowodnione |
| Usunięcie `ready &&` | Zaliczono | Wszystkie osiem przechodzi | Niespełniony warunek wstępny wywołania w `publish` |
| Odwrócenie ostatniej asercji | Zaliczono | Asercja nie przechodzi w `main` | Trzy udowodnione |

Te dwie drobne edycje testują samą procedurę przeglądu. Jeśli Twoja automatyzacja akceptuje którąkolwiek z nich, od razu wiesz, jakiej obserwacji zabrakło.

## Inspekcja dowodu dla pojedynczej deklaracji {#the-verum-workflow-we-want-to-make-ordinary}

Istnieje drugi sposób zbadania tego wywołania. Wymaga on narzędzia `jq` oraz osobnego [natywnego procesora odtwarzania dowodów źródłowych](/pl/docs/tooling/native-proof-replay). Uruchom poniższy blok w osobnym katalogu dla każdej wersji pliku `contracted_transition.vr`, aby zachować wszystkie trzy raporty.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

Dla oryginalnego pliku wynik to `verified` z polem `accepted` ustawionym na `true`. Wybrana funkcja ma osiem przypadków wejściowych. Raport wymienia pięć zobowiązań dowodowych. Trzy z nich to wpisy `function_contract`. Dwa wpisy `body_call` opisują wywołania z `publish` do `checked_finish` oraz z `checked_finish` do `finish`. Są to dwa miejsca wywołania w kodzie źródłowym. Dwa wiersze w naszej tabeli to różne dane wejściowe docierające do tego samego miejsca wywołania.

Zmieniona gałąź daje wynik `rejected`, pole `accepted` ustawione na `false` oraz kod diagnostyczny `type_mismatch`. Komunikat wskazuje zobowiązanie `BodyCall` w funkcji `publish`. Kod źródłowy przeszedł już wcześniej `verum check`. Niezgodność pojawiła się tutaj podczas sprawdzania dowodu przez natywny mechanizm weryfikacji.

Plik z odwróconą asercją nadal daje wynik `verified`. Spójrz na pola `source.sha256` i `source.span.sha256` w pełnych raportach. Skrót pliku uległ zmianie, podczas gdy skrót wybranej deklaracji pozostał taki sam. Funkcja `main` wywołuje `publish`. Sprawdzenie `publish` oraz wywoływanych przez nią funkcji pomocniczych nie weryfikuje oczekiwań funkcji wywołującej.

## Czego wymagać od agenta {#what-exists-and-what-remains-to-build}

Wszystkie trzy procesy robocze zakończyły działanie z kodem wyjścia 0, włącznie z tym, który odrzucił dowód. Zachowaj żądanie i pełną odpowiedź wraz z dokładnym kodem źródłowym, tożsamością narzędzia i statusem wyjścia. Sprawdź wybraną deklarację oraz werdykt. Jeśli test negatywny miał ujawnić błędne wywołanie, wymagaj diagnostyki dotyczącej właśnie tego wywołania. Nieobsługiwana składnia lub limit zasobów pozostawiają eksperyment nierozstrzygnięty.

W przypadku tej łatki poproś agenta o wykazanie, w jaki sposób warunek strażniczy ustanawia `ready` w miejscu wywołania. Oryginalny warunek strażniczy to robi. Proponowany zamiennik nie jest w stanie tego zapewnić. Którykolwiek z powyższych wierszy wystarcza, by wyjaśnić, dlaczego łatkę należy odrzucić, mimo że każda wartość zwracana się zgadza.

[Przykład z portem](/pl/blog/verum-examined) sprawdza, czy kontrakt oddaje pełne wymaganie. [Przykład z odzyskiwaniem](/pl/blog/architecture-as-types) pokazuje, jak dwie próby ponowienia mogą zwrócić ten sam numer wersji, wykonując zupełnie inną pracę.
