---
sidebar_position: 12
title: labels — znaczniki klasyfikacji czasu wykonania
description: "Wartości etykiet, jawne porównania przepływu oraz API opakowania Labeled."
status: partial
status_detail: "Ring 5 (domena). Zestaw core-tests/security/labels przechodzi w interpreterze, obejmując warianty Label, konstrukcję Labeled, porządek flows_to oraz join; parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/pl/docs/stdlib/security/labels"
---

# `core.security.labels` — znaczniki klasyfikacji czasu wykonania {#core-security-labels-runtime-classification-tags}

**Ring 5 (`domain`) — Znaczniki klasyfikacji przepływu informacji w czasie wykonania**

`core.security.labels` łączy wartości ze znacznikami klasyfikacji i udostępnia
funkcje do porównywania oraz łączenia tych znaczników. Etykieta jest wartością
czasu wykonania: wartość `Labeled<Text>` z etykietą `Secret` oraz wartość
`Labeled<Text>` z etykietą `Public` mają ten sam typ. Opakowanie nie zapobiega
automatycznie przedostaniu się informacji do dziennika, odpowiedzi ani innego wyjścia.

## Szybki start {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### Podsumowanie API {#api-summary}

| Symbol | Sygnatura | Rola |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | Dołącza znacznik klasyfikacji czasu wykonania (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | Sprawdza porządek kanoniczny (`Public <= Internal <= Secret <= TopSecret`) lub identyczne `Custom { name }` |
| `join` | `fn(a: Label, b: Label) -> Label` | Kres górny na etykietach kanonicznych (nieporównywalne etykiety niestandardowe przechodzą w `TopSecret`) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | Stosuje `op` do wartości i oznacza wynik etykietą `join(a.label, b.label)` |

## Etykiety i porządek {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { public name: Text };
```

`Label` implementuje `PartialEq`, `Eq`, `Clone`, `Display` oraz `Debug`.
`flows_to(lo, hi)` zwraca wartość `Bool` zgodnie z następującym porządkiem kanonicznym:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

Funkcja porównuje znaczniki; to wywołujący decyduje, jak wykorzystać jej wynik.
Na przykład porównanie od `Secret` do `Public` zwraca `false`, podczas gdy
porównanie w odwrotną stronę zwraca `true`.

Etykieta niestandardowa (`Custom`) przepływa wyłącznie do etykiety
niestandardowej o tej samej nazwie. Nie przepływa do żadnej etykiety
kanonicznej ani z żadnej z nich, włącznie z `Public` i `TopSecret`. Moduł nie
udostępnia API do deklarowania dodatkowych relacji porządku. Jeśli Twoja
aplikacja potrzebuje innego porządku, musi zaimplementować i stosować tę
politykę osobno.

## Opakowanie `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` udostępnia dwa pola publiczne: `public label: Label` oraz
`public value: T` (a `Label.Custom` udostępnia `public name: Text`).
Użyj fabryki `labeled`, aby tworzyć wartości ze znacznikiem, oraz `combine`,
aby propagować etykiety przez operacje dwuargumentowe; kod zewnętrzny może
bezpośrednio odczytywać `x.label` i `x.value`, gdy jest to właściwe:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` dołącza podany znacznik bez walidacji sposobu pozyskania wartości.
`combine` wywołuje `op` z dwiema surowymi wartościami, a następnie zwraca wynik
ze znacznikami połączonymi przez `join`. Funkcja zwrotna zwraca `T`, więc
`combine` nie jest ogólną konwersją z `Labeled<T>` na `Labeled<U>`.

Funkcja zwrotna jest zwykłą funkcją. Propagacja etykiet nie ogranicza jej
efektów ubocznych ani nie uniemożliwia ujawnienia argumentów. Weryfikuj
zachowanie funkcji zwrotnych i operacji wyjścia wszędzie tam, gdzie liczy się
poufność; etykiety czasu wykonania przenoszą jawne metadane klasyfikacji,
a nie kompilacyjną izolację przepływu informacji.

## Porównywanie i łączenie znaczników {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Dane wejściowe | Wynik `join` |
|---|---|
| Dwie etykiety kanoniczne | Wyższa etykieta w porządku kanonicznym |
| Etykiety niestandardowe o tej samej nazwie | Ta etykieta niestandardowa |
| Różne etykiety niestandardowe albo etykieta niestandardowa i kanoniczna | `TopSecret` |

Dla etykiet kanonicznych `join` oblicza kres górny (least upper bound).
Zastępczy wynik `TopSecret` dla nieporównywalnych etykiet niestandardowych jest
jedynie wartością zwracaną: `flows_to` nadal odrzuca przepływ od etykiety
niestandardowej do `TopSecret`. Nie traktuj tego wyniku zastępczego jako dowodu,
że oba wejścia mogą przepływać do wyniku w niestandardowej polityce.

## Używanie etykiet w aplikacji {#using-labels-in-an-application}

Używaj `Label` i `flows_to` do jawnych decyzji klasyfikacyjnych tam, gdzie
aplikacja posiada odpowiednie znaczniki. Sprawdź wynik przed operacją, której
politykę chcesz wymusić; moduł nie dostarcza wbudowanych sprawdzanych adapterów
logowania ani serializacji, więc egzekwowanie polityki pozostaje jawne w miejscu
wywołania.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

Utrzymuj sekrety z dala od dzienników i odpowiedzi publicznych poprzez kod
aplikacji wytwarzający te wyjścia. Utworzenie `Labeled<T>` nie sprawia, że
rejestrator zdarzeń (logger) śledzi jego znacznik, a zwykły `Text` nie staje
się typem ograniczonym statycznie tylko dlatego, że przeszedł przez to opakowanie.

Moduł nie udostępnia operacji `declassify(Labeled<T>)`, automatycznego audytu
obniżania etykiet ani polecenia `verum analyze --label-lattice`. Adnotacje
klasyfikacji kompilatora są osobnym mechanizmem; pole `Label` czasu wykonania
ich nie konfiguruje. Zobacz
[ograniczenia zdolności](/pl/docs/stdlib/security/capabilities), zanim oprzesz
autoryzację operacji na adnotacjach.

## Źródła i powiązane wskazówki {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — deklaracje i implementacje powyższych funkcji.
- [Przewodnik bezpieczeństwa](/pl/docs/guides/security) — praktyki bezpieczeństwa aplikacji.
- [Regiony](/pl/docs/stdlib/security/regions) — API regionów pamięci i ich ograniczenia.
