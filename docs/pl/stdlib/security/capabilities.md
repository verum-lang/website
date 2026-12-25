---
sidebar_position: 14
title: capabilities — obsługiwane granice
description: Ograniczenia uprawnień na poziomie wartości, kontrola uprawnień w czasie wykonania, nieobsługiwane adnotacje autoryzacji oraz rozróżnienie względem etykiet klasyfikacji w czasie wykonania.
locale: "pl"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/pl/docs/stdlib/security/capabilities"
---

# Granice uprawnień i klasyfikacji {#capabilities-and-classification-boundaries}

`core.security.capabilities` nie jest dostępnym modułem biblioteki
standardowej, a `@cap(...)` nie jest wbudowanym kontraktem autoryzacji. Nie
należy ich używać do określania, kto może wywołać funkcję ani ujawnić wrażliwe
dane. Nierozpoznany atrybut może zostać zaakceptowany z ostrzeżeniem; pomyślna
kompilacja nie oznacza, że adnotacja egzekwuje jakąkolwiek politykę.
Zobacz [rejestr atrybutów](/pl/docs/reference/attribute-registry).

Do jawnych sprawdzeń uprawnień w czasie wykonania dla zakresów wywołań
systemowych i zasobów biblioteka standardowa udostępnia osobny moduł
`core.security.permission` (`check_permission`, `PermissionScope`,
`PermissionDenied`), który działa niezależnie od typów uprawnień na
poziomie wartości oraz adnotacji klasyfikacji kompilatora.

## Ograniczenia uprawnień na wartościach {#capability-restrictions-on-values}

Język udostępnia osobną postać typu z ograniczeniami uprawnień:
`T with [Read, Write]`. Określa ona ograniczenia nałożone na wartość, a nie
nadanie uprawnień funkcji. Zobacz
[osłabianie uprawnień](/pl/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired),
aby poznać obsługiwaną relację typów i jej ograniczenia.

Ograniczenia te nie realizują uwierzytelniania użytkowników ani nie
wyprowadzają uprawnień z etykiety bezpieczeństwa czasu wykonania. Kod
aplikacji musi zweryfikować poświadczenia i zastosować swoją politykę
autoryzacji przed wykonaniem chronionej operacji.

## Etykiety czasu wykonania i deklasyfikacja {#runtime-labels-and-declassification}

[`core.security.labels`](/pl/docs/stdlib/security/labels) udostępnia znaczniki
klasyfikacji czasu wykonania. Typ `Labeled<T>` zawiera pole `Label` czasu
wykonania, a nie parametr typu etykiety. Jego API nie zawiera funkcji
`declassify(Labeled<T>)`, ekstraktora bramkowanego uprawnieniami ani
automatycznego audytu zmian etykiet.

Wywołanie zwrotne `combine` w tym module otrzymuje surowe wartości. Jego
etykieta wyjściowa nie ogranicza tego, co wywołanie zwrotne może wysłać do
dzienników lub innych wyjść. Operacje te należy przeglądać bezpośrednio,
zamiast polegać na adnotacji `@cap` lub wnioskowanym raporcie deklasyfikacji.

## Adnotacje klasyfikacji w kompilatorze {#compiler-classification-annotations}

Obsługa `@classification` i `@declassify` w kompilatorze jest oddzielona
od znaczników `Labeled<T>` czasu wykonania. W analizatorze przepływu
klasyfikacji w dół atrybut `@declassify` na funkcji powoduje pominięcie
ciała tej funkcji. Nie wyodrębnia on `Labeled<T>`, nie wymaga nadania
`@cap` ani nie dowodzi, że ujawnienie danych jest bezpieczne.

Standardowy potok kompilacji egzekwuje sprawdzenia deklaracji i granic
kontekstów przy podwyższonym poziomie `mls_level`. Analizator klasyfikacji
wywołań nie jest zintegrowany z tym potokiem, a jego pomocnicza struktura
klasyfikacji nie zapewnia śledzenia leksykalnego ani śledzenia sygnatur
importowanych. Przejście sprawdzeń deklaracji nie dowodzi zatem
nieinterferencji ani nie zapobiega każdemu ujawnieniu międzyproceduralnemu.

Mechanizm odczytu adnotacji i analizator są zdefiniowane w
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
oraz
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Etykiety czasu wykonania nie konfigurują tej analizy automatycznie. Podczas
przeglądu przepływu danych traktuj obsługę adnotacji, autoryzację aplikacji
oraz porównania etykiet czasu wykonania jako odrębne zagadnienia.

## Powiązane wskazówki {#related-guidance}

- [Etykiety](/pl/docs/stdlib/security/labels) — eksportowane API, porządek
  znaczników i ograniczenia wywołań zwrotnych.
- [Przewodnik bezpieczeństwa](/pl/docs/guides/security) — praktyki
  bezpieczeństwa aplikacji.
- [Typy z ograniczeniami uprawnień](/pl/docs/language/types#capability-restricted-types)
  — składnia typów na poziomie wartości.
