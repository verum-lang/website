---
sidebar_position: 12
title: labels — znaczniki klasyfikacji czasu wykonania
description: Wartości etykiet, jawne porównania przepływu oraz API opakowania Labeled.
locale: "pl"
canonicalId: "stdlib/security/labels"
canonicalSha256: "e4d9378061f99f20"
slug: "/pl/docs/stdlib/security/labels"
---

# `core.security.labels` — znaczniki klasyfikacji czasu wykonania {#core-security-labels-runtime-classification-tags}

`core.security.labels` łączy wartości ze znacznikami klasyfikacji i udostępnia
funkcje do porównywania oraz łączenia tych znaczników. Etykieta jest wartością
czasu wykonania: wartość `Labeled<Text>` z etykietą `Secret` oraz wartość
`Labeled<Text>` z etykietą `Public` mają ten sam typ. Opakowanie nie zapobiega
automatycznie przedostaniu się informacji do dziennika, odpowiedzi ani innego wyjścia.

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
    | Custom { name: Text };
```

`flows_to(lo, hi)` zwraca wartość `Bool` zgodnie z następującym porządkiem
kanonicznym:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

Funkcja porównuje znaczniki; wywołujący decyduje, jak użyć jej odpowiedzi.
Na przykład porównanie z `Secret` do `Public` zwraca `false`, natomiast
porównanie w odwrotnym kierunku zwraca `true`.

Etykieta niestandardowa (`Custom`) przepływa wyłącznie do etykiety
niestandardowej o tej samej nazwie. Nie przepływa do ani z żadnej etykiety
kanonicznej, w tym `Public` i `TopSecret`. Moduł nie ma API do deklarowania
dodatkowych relacji porządku. Jeśli aplikacja potrzebuje innego porządku,
musi zaimplementować i stosować tę politykę oddzielnie.

## Opakowanie `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` przechowuje pola `label: Label` oraz `value: T`. Oba pola są
prywatne w jego deklaracji. Publiczne API udostępnia fabrykę `labeled` oraz
funkcję `combine`; nie udostępnia akcesorów pól, metody wydobycia ani funkcji
`map`. Kod zewnętrzny powinien korzystać z eksportowanych operacji, zamiast
bezpośrednio konstruować rekord lub odczytywać jego pola.

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` dołącza dostarczony znacznik bez sprawdzania, w jaki sposób
uzyskano wartość. `combine` wywołuje `op` z dwiema surowymi wartościami,
a następnie zwraca wynik ze znacznikami połączonymi przez `join`. Wywołanie
zwrotne zwraca `T`, więc `combine` nie jest ogólną konwersją z `Labeled<T>`
na `Labeled<U>`.

Wywołanie zwrotne jest zwykłą funkcją. Propagacja etykiet nie ogranicza
jej efektów ubocznych ani nie uniemożliwia ujawnienia jej argumentów.
Wszędzie tam, gdzie istotna jest poufność, należy sprawdzać zachowanie
wywołania zwrotnego i operacje wyjściowe; same pola prywatne nie stanowią
kontroli przepływu informacji.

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
Wartość zapasowa `TopSecret` dla nieporównywalnych etykiet niestandardowych
jest wyłącznie zwracaną wartością: `flows_to` nadal odrzuca przepływ z etykiety
niestandardowej do `TopSecret`. Nie należy traktować tej wartości zapasowej jako
dowodu, że oba wejścia mogą przepływać do wyniku w ramach polityki niestandardowej.

## Używanie etykiet w aplikacji {#using-labels-in-an-application}

Używaj `Label` i `flows_to` do jawnych decyzji klasyfikacyjnych tam, gdzie
aplikacja dysponuje odpowiednimi znacznikami. Sprawdź wynik przed operacją,
której politykę chcesz egzekwować. Ponieważ opakowanie nie ma publicznego API
inspekcji, nie udostępnia w swoim publicznym interfejsie ogólnego adaptera
do weryfikowanego logowania ani serializacji.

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

Chroń sekrety przed przedostaniem się do dzienników i odpowiedzi publicznych
poprzez kod aplikacji wytwarzający te wyjścia. Utworzenie `Labeled<T>` nie
sprawia, że logger śledzi jego znacznik, a zwykły `Text` nie staje się typem
statycznie ograniczonym tylko dlatego, że przeszedł przez to opakowanie.

Moduł nie udostępnia operacji `declassify(Labeled<T>)`, automatycznego audytu
obniżenia etykiety ani polecenia `verum analyze --label-lattice`. Adnotacje
klasyfikacji kompilatora są odrębnym mechanizmem; pole `Label` czasu wykonania
nie konfiguruje ich. Zobacz
[ograniczenia uprawnień](/pl/docs/stdlib/security/capabilities), zanim oprzesz
autoryzację operacji na adnotacjach.

## Źródła i powiązane wskazówki {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — deklaracje i implementacje powyższych funkcji.
- [Przewodnik bezpieczeństwa](/pl/docs/guides/security) — praktyki
  bezpieczeństwa aplikacji.
- [Regiony](/pl/docs/stdlib/security/regions) — interfejsy API regionów
  pamięci i ich ograniczenia.
