---
id: "page:/pl/blog/verum-examined"
slug: "/pl/blog/verum-examined"
title: "Dlaczego Verum akceptuje port zero w jednym miejscu, a odrzuca go w innym"
description: "Porównaj dwa wywołania z biblioteki standardowej, wychwyć błąd przy 65535 i zobacz, dlaczego weryfikator może zaakceptować funkcję odrzucającą każdy port."
publishedAt: "2026-04-17"
authors: ["Zespół Verum"]
cover: { src: "/img/blog/verum-examined.svg", width: 960, height: 540 }
tags: ["scripting", "testing", "contracts", "verification"]
locale: "pl"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# Dlaczego Verum akceptuje port zero w jednym miejscu, a odrzuca go w innym {#verum-examined-making-program-intent-checkable}

[Blog inżynieryjny Verum](/pl/blog) · 1 / 3 · *Opublikowano 2026-04-17 · Zespół Verum*

Zero działa w jednej części biblioteki standardowej Verum, a w innej powoduje błąd. Utwórz adres gniazda IPv4 z portem zero, a bez problemu odczytasz z niego zero. Przekaż tę samą liczbę całkowitą do parsera konfiguracji powłoki, a otrzymasz błąd. Którym zachowaniem powinien kierować się walidator?

Chcemy mieć pole konfiguracyjne określające **stały port**. Daje nam to precyzyjną regułę: akceptuj każdą liczbę całkowitą od 1 do 65535 włącznie i odrzucaj wszystko inne. Porównamy niewielką własną implementację z biblioteką, wprowadzimy błąd jednej cyfry, a następnie podamy weryfikatorowi znacznie gorszą implementację, której poprawność potrafi on udowodnić.

## Która operacja akceptuje zero? {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) konstruuje adres. Jego zakres obejmuje zero. [`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) przyjmuje liczbę całkowitą i zwraca wartość typu `Result`. Jego dolna granica wynosi jeden. Możemy wywołać obie funkcje bez otwierania gniazda.

Zapisz ten kod jako `ports.vr`. Pierwszy wiersz przełącza plik w [tryb skryptowy](/pl/docs/getting-started/script-mode), dzięki czemu wywołania mogą znajdować się bezpośrednio obok deklaracji funkcji.

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

Asercja adresu kończy się powodzeniem. Interpreter wypisuje poniższe wiersze i kończy działanie z sukcesem.

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

Po co przekazywać argument `expected`, skoro mamy już dwie implementacje do porównania? Gdyby przypadkiem obie akceptowały zero, byłyby ze sobą zgodne, a mimo to łamałyby regułę konfiguracji. Każda asercja porównuje swój wynik z rozstrzygnięciem zapisanym w przypadku testowym.

## Ostatni wiersz przed niepowodzeniem asercji {#verification-results-have-different-meanings}

W samej funkcji `valid_port` zmień `n < 65536` na `n < 65535`. Uruchom te same polecenia. Oba wyrażenia mają typ `Bool`, więc `check` nadal kończy się powodzeniem. Interpreter dochodzi do tej pary wierszy.

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

Druga asercja w `sample` kończy się niepowodzeniem i proces kończy działanie z kodem 1. Brakujący wiersz dla 65536 ma znaczenie podczas czytania raportu z testów. Ten przypadek istnieje w pliku, ale to wykonanie nigdy do niego nie dotarło. Przywróć pierwotne porównanie.

## Zapytaj o dane wejściowe łamiące regułę {#types-and-contracts-make-requirements-inspectable}

Umieść predykat w osobnym pliku `policy.vr`. Zapisz [warunek końcowy](/pl/docs/verification/contracts), używając domkniętych granic z wymagania. W ciele funkcji pozostaw ostrą górną granicę.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

Raport z weryfikacji pokazuje `1 proved`. Aby znaleźć naruszenie, weryfikator potrzebuje liczby całkowitej, dla której ciało funkcji i warunek końcowy nie są ze sobą zgodne. W dziedzinie liczb całkowitych największą wartością ostro mniejszą od 65536 jest 65535. Na drugim końcu najmniejszą liczbą całkowitą większą od zera jest jeden. Wyrażenia są ze sobą zgodne zarówno w całym zakresie, jak i poza nim.

Wprowadź tę samą zmianę w ciele funkcji w `policy.vr`, pozostawiając `ensures` bez zmian. Tym razem `verify` kończy działanie błędem i podaje następujący kontrprzykład.

```text
n = 65535
result = false
```

Weryfikator nie otrzymał żadnej listy przykładowych portów. Jego danymi wejściowymi były funkcja oraz twierdzenie dotyczące zwracanej przez nią wartości. Przekroczenie limitu czasu lub raport bez zobowiązań dowodowych pozostawiłyby to twierdzenie nierozstrzygnięte.

## Zweryfikowana funkcja, która odrzuca każdy port {#packages-and-foundations-need-an-auditable-trust-boundary}

Rozsądnie brzmiący komentarz z przeglądu kodu to „upewnij się, że każdy zaakceptowany port mieści się w zakresie”. Wypróbuj dokładnie takie wymaganie w pliku `weak.vr`.

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

Raport ponownie podaje `1 proved`. Czytaj `!result || …` od lewej do prawej. Ilekroć funkcja odrzuca port, pierwszy człon jest już prawdziwy. Nie istnieje żadne wejście, dla którego drugi człon musiałby wykonać jakąkolwiek pracę.

Zastąp jedynie `!result ||` wyrażeniem `result ==` i zweryfikuj plik ponownie. Przy pierwotnej regule dwukierunkowej nasze uruchomienie znalazło `n = 1` oraz `result = false`. Każda liczba całkowita z dozwolonego zakresu ujawniłaby ten sam defekt.

## Co warto zachować w zestawie testów {#dependencies-computation-and-architecture-answer-different-questions}

Zachowaj przypadek z zerem obok obu wywołań bibliotecznych — dokumentuje on, które API odpowiada temu polu. Zachowaj przypadek 65535, ponieważ odróżnia on oba górne ograniczenia. A podczas przeglądu nowego kontraktu spróbuj zastąpić ciało funkcji stałą. Jeśli dowód nadal przechodzi, sprawdź, w którą stronę zapisałeś wymaganie.

Dowód dla `policy.vr` obejmuje predykat na liczbach całkowitych. Skrypt sprawdza parser na siedmiu danych wejściowych. Żadne z tych ćwiczeń nie parsuje napisu konfiguracyjnego ani nie próbuje powiązać adresu z gniazdem. Kontrola wdrożeniowa nadal musi spróbować faktycznego powiązania adresu i obsłużyć zajęty port.

[Kolejny artykuł](/pl/blog/architecture-as-types) stawia pytanie, kiedy piszący może potwierdzić zapis zmiany. [Trzeci artykuł](/pl/blog/ai-agents-tests-and-proofs) analizuje zmianę, która zachowuje wszystkie wyniki, lecz narusza warunek wywołania.
