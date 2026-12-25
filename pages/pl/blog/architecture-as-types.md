---
id: "page:/pl/blog/architecture-as-types"
slug: "/pl/blog/architecture-as-types"
title: "Pamięć podręczna pokazuje 42. Co przetrwa restart?"
description: "Przesuń jeden wiersz w teście Verum, aby potwierdzić zapis zbyt wcześnie. Następnie strać tylko klucz żądania i zobacz, dlaczego ponowienie utworzyłoby wersję 43."
publishedAt: "2026-04-25"
authors: ["Verum Team"]
cover: { src: "/img/blog/architecture-as-types.svg", width: 960, height: 540 }
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "pl"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# Pamięć podręczna pokazuje 42. Co przetrwa restart? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Blog inżynieryjny Verum](/pl/blog) · 2 / 3 · *Opublikowano 2026-04-25 · Verum Team*

```text
queued cache=42 recovered=41 ack=true
```

Ten wiersz pochodzi z testu Verum zakończonego niepowodzeniem. Klient otrzymał potwierdzenie dla wersji 42. Odczyt przez pamięć podręczną zwróciłby 42. Czytelnik mający dostęp wyłącznie do zatwierdzonego wiersza uzyskałby 41.

Wystarczy jedna linia kodu, aby wywołać tę rozbieżność. Przesuniemy potwierdzenie przez granicę zatwierdzenia, a następnie wypróbujemy drugą zmianę, która zachowuje dokument, lecz traci informację potrzebną do obsługi ponowienia. Eksperyment działa w całości w pamięci. Sami dokładnie wybieramy, który stan przetrwa każde przerwanie.

## Co obiecano klientowi? {#start-with-questions-the-system-must-answer}

Weźmy jeden dokument i jeden proces zapisujący. Wersja 41 zawiera `"red"`. Żądanie z kluczem 7 prosi o zastąpienie jej przez `"blue"`. Nie ma żadnych późniejszych edycji. Chcemy trzech rzeczy.

- Gdy klient otrzyma potwierdzenie powodzenia, odzyskiwanie musi zwrócić wersję 42 z treścią `"blue"`.
- Jeśli klient przegapi odpowiedź, ponowienie zatwierdzonego żądania z tym samym kluczem i treścią musi ponownie użyć wersji 42. Ten sam klucz z inną zawartością musi wywołać konflikt.
- Na nieprzerwanej ścieżce klient musi faktycznie otrzymać odpowiedź. Brak odpowiedzi sprawiłby, że pierwszy warunek byłby zbyt łatwy do spełnienia.

Zamodelujemy jedno atomowe zatwierdzenie wersji, klucza i treści. Pamięć podręczna przechowuje proponowany wiersz. Tylko `saved` przetrwa symulowane przerwanie. Klient zachowuje własną obserwację, `ack`, więc awaria procesu zapisującego nie może wymazać obietnicy, którą klient już otrzymał.

## Zatrzymanie w trzech punktach zapisu {#architectural-analysis-has-a-model-boundary}

W pustym katalogu utwórz plik `tests/recovery.vr`. Każde wywołanie `probe` sprawdza, co zobaczyłyby dwa czytelniki, gdyby zapis zatrzymał się w tym miejscu. Następnie wykonanie toczy się dalej, dzięki czemu ten sam przebieg obejmuje kolejny punkt przerwania. Funkcja `retry` otrzymuje wyłącznie ocalały wiersz oraz przychodzące żądanie. Jej wynik opisuje, co należy zrobić dalej.

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

Interpreter wypisuje trzy wiersze i kończy działanie z sukcesem.

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

Spójrz na pierwsze dwa wiersze. Klient czekający na odpowiedź widzi w obu przypadkach to samo. Tak samo czytelnik korzystający z pamięci podręcznej. Mimo to ponowienie musi wykonać inną pracę. Przed zatwierdzeniem musi dopisać wersję 42. Po zatwierdzeniu musi ponownie użyć 42. Test sprawdzający wyłącznie liczbę zwracaną przez ponowienie mógłby przeoczyć to rozróżnienie. Dlatego asercje sprawdzają zarówno wariant, jak i jego ładunek: `Append(42)` albo `Reuse(42)`.

## Pozwól odczytowi z pamięci podręcznej dać fałszywe poczucie pewności {#three-axes-three-different-obligations}

Przenieś `ack = true;` z końca `main` bezpośrednio przed `probe("queued", cache, saved, ack);`. Zachowaj oba kolejne wywołania `probe` i uruchom polecenia ponownie.

Kod źródłowy nadal przechodzi `check`. Interpreter wypisuje wiersz z początku tego artykułu i kończy pracę z kodem 1. Asercja dotycząca `warm` kończy się powodzeniem. Pierwsza asercja wewnątrz `if ack` zawodzi, ponieważ `cold` nadal wynosi 41. To dokładnie ten przedział czasowy, w którym odpowiedź o sukcesie mogłaby przetrwać dłużej niż dane, które opisuje.

Aby zachować ten plik jako [test projektu](/pl/docs/tooling/testing), dodaj plik o nazwie `Verum.toml` obok katalogu `tests`.

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

Narzędzie uruchamiające znajduje jeden test obejmujący cały plik. Przy przedwczesnej odpowiedzi zgłasza błąd w `probe`. Przywróć linię na pierwotne miejsce i uruchom test ponownie. Powinien zgłosić jeden test zaliczony. Brak manifestu zatrzymuje wykrywanie testów jeszcze przed uruchomieniem programu.

## Utrata samego klucza {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Wychodząc od wersji przechodzącej test, zastąp `saved = cache;` przez `saved = Row { version: 42, key: 6, body: "blue" };`. Uruchom interpreter ponownie. Pierwsze dwa wypisane wiersze wyglądają dokładnie tak samo jak w poprawnym przebiegu. Asercja oczekująca `Reuse(42)` tym razem zawodzi.

Ocalały wiersz przechowuje klucz poprzedniego żądania. Gdy klucz 7 pojawia się ponownie, `retry` wybiera pierwszą gałąź i proponuje `Append(43)`. Nawet świeży czytelnik sprawdzający wersję i treść przeoczyłby utracony klucz. Jest to powód, by zatwierdzać rekord żądania razem z jego wynikiem.

Przywróć przypisanie i spróbuj całkowicie usunąć `ack = true;`. Wszystkie trzy wywołania `probe` kończą się powodzeniem. Końcowe `assert(ack)` zawodzi. Ta ostatnia asercja sprawdza konkretną ścieżkę sukcesu w tym programie. Ograniczenie czasu, przez jaki rzeczywisty klient musi czekać, wymagałoby osobnego testu.

## Co ustala deklaracja architektoniczna? {#what-the-compiler-actually-checks}

Dwie powyższe zmiany dotyczą kolejności operacji oraz zawartości wiersza. Możesz wprowadzić obie, zachowując dokładnie to samo uprawnienie do zapisu. Aby zobaczyć zakres [typu architektonicznego](/pl/docs/architecture-types/primitives), zapisz poniższą deklarację osobno jako `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

W tablicy `modules` znajdź `example.publisher`. Jej flaga `annotated` ma wartość true, a `shape.requires` rejestruje dostęp do zapisu dla bazy danych o nazwie `versions`. Ten plik przechodzi sprawdzenie bez żadnej implementacji procesu zapisującego.

Zmień `Lifecycle.Definition` na `Lifecycle.Theorem("1.0")` i uruchom polecenie ponownie. Narzędzie sprawdzające zgłasza `CveIncomplete`. Ten cykl życia wymaga konstruktywnego świadka, strategii weryfikacji oraz wykonywalnego artefaktu. Sama zmiana etykiety nie dostarcza żadnego z nich. Nadal musisz określić, jaką własność procesu zapisującego ma wykazać dowód.

## Gdzie przerwać rzeczywisty proces zapisujący {#the-direction-less-annotation-stronger-correspondence}

W modelu pojedyncze przypisanie czyni cały wiersz możliwym do odzyskania. W rzeczywistym teście warstwy zapisu zidentyfikuj operację, której kontrakt obiecuje taki rezultat dla awarii, na której ci zależy. Wstrzymaj proces zapisujący po obu stronach tej operacji. Zarejestruj dowolną odpowiedź poza procesem zapisującym, przerwij go, a następnie otwórz świeżego czytelnika i sprawdź wersję, zawartość oraz decyzję o ponowieniu. Uwzględnij przebieg, w którym odpowiedź ginie po zatwierdzeniu.

Przykład nigdy nie wywołuje `fsync` ani nie zapisuje pliku. Restart procesu może pozostawić buforowane zapisy systemu operacyjnego nietknięte. Twierdzenie dotyczące utraty zasilania wymaga środowiska testowego potrafiącego odrzucać nieopróżnione zapisy. A gdy dopuszczone zostaną późniejsze edycje, przechowywanie wyłącznie najnowszego klucza żądania nie wystarcza już do rozpoznania starszych ponowień.

[Przykład z portem](/pl/blog/verum-examined) pokazuje, jak pozornie rozsądny kontrakt może zaakceptować bezużyteczną funkcję. [Następny artykuł](/pl/blog/ai-agents-tests-and-proofs) stawia pytanie, co recenzent może przeoczyć nawet po sprawdzeniu każdej wartości zwracanej.
