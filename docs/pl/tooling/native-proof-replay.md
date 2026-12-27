---
sidebar_position: 21
title: Natywne odtwarzanie dowodów
description: "Dokumentacja Verum: Natywne odtwarzanie dowodów."
locale: "pl"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/pl/docs/tooling/native-proof-replay"
---

# Natywne odtwarzanie dowodów {#native-proof-replay}

`verum_proof` to przenośna implementacja natywnego weryfikatora termów języka Verum. Jądro kompilatora reeksportuje tę implementację, dzięki czemu osadzone integracje i użytkownicy kompilatora stosują te same reguły. Pakiet nie wymaga kompilatora, LLVM ani solvera SMT.

## Szybki start {#quick-start}

Uruchom wykonywalny odpowiednik w języku Verum dla polimorficznego sądu identyczności sprawdzanego przez `verum_proof` w profilu `verum-native/1`:

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## Ścisły sąd {#exact-judgment}

Profil `verum-native/1` dopuszcza domknięty sąd `term : statement`. Jego termy obsługują funkcje zależne, pary zależne, uniwersa oraz typy identycznościowe z eliminacją. Zmienne używają indeksów de Bruijna. Nazwane zmienne uniwersów są parametrami formalnymi; z metadanych nie są importowane żadne arbitralne aksjomaty termów.

Sąd zawiera niezależnie dostarczone pole `statement` oraz pole `certificate` z polami `term`, `claimed_type` i pasywnymi metadanymi `metadata`. Pole `statement` musi dokładnie odpowiadać zdekodowanemu zadeklarowanemu typowi (`claimed_type`). Zarówno weryfikator podstawieniowy, jak i weryfikator oparty na normalizacji przez ewaluację (NbE) muszą go zaakceptować. Sprawdzanie obejmuje poprawność budowy zadeklarowanego typu, a nie tylko porównanie z typem wywnioskowanym.

Ten kompletny przykład dowodzi, że każdy typ w pierwszym uniwersum ma funkcję identycznościową:

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

Zapisz go jako `identity.json`, a następnie uruchom z drzewa źródeł Verum:

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

Proces emituje jeden raport JSON. Raport zakończony powodzeniem ma `outcome: "accepted"`, `accepted: true`, `diagnostic: null`, profil logiczny oraz tożsamość wyprowadzoną z dokładnych źródeł sprawdzających. Raporty rejestrują również wybrane limity dopuszczenia, a w przypadku izolowanego odtwarzania — żądaną politykę procesu i nałożone górne limity systemu operacyjnego. Niepowodzenie kończy proces kodem niezerowym. Tożsamość weryfikatora wspiera odtwarzalność; nie jest podpisem cyfrowym ani dowodem poprawności samego weryfikatora.

## Równość definicyjna {#definitional-equality}

W przypadku funkcji zależnej konwersja porównuje obie strony na tym samym świeżym związanym argumencie. Na przykład jeśli `g c` jest funkcją, to `λx. g ((λy. c) x) x` oraz `g c` są definicyjnie równe. Wewnętrzna aplikacja redukuje się do `c`. Zastąpienie jej przez `x` zachowuje rzeczywistą zależność, więc sama zwrotność nie może ustalić tej równości dla dowolnego `g`. Profil intensjonalny dopuszcza pierwszą równość przez zwrotność.

Parametry uniwersów przebiegają niezależnie po liczbach naturalnych. Dwa wyrażenia poziomów są równe dokładnie wtedy, gdy każde przypisanie daje im tę samą wartość. Na przykład `max(u, u + 1)` równa się `u + 1`. Wyrażenia `max(u, v)` i `u` różnią się, gdy `v > u`. Kompaktowe przesunięcia zachowują swoją wartość matematyczną na granicy liczb całkowitych formatu przesyłowego.

## Ekstensjonalność funkcji {#function-extensionality}

Osobny profil `verum-native-funext/1` dodaje ekstensjonalność funkcji zależnych.
Term `FunExt` dostarcza `function_type`, `lhs`, `rhs` oraz `pointwise`.
Dla typu funkcji Π(x : A). B(x) weryfikator wymaga, aby obie funkcje miały ten
typ, oraz dowodu Id(B(x), lhs(x), rhs(x)) dla każdego x. Następnie wytwarza
Id(Π(x : A). B(x), lhs, rhs). Obsługiwane są dowolne dziedziny i zależne
rodziny przeciwdziedzin; przetestowanie skończenie wielu danych wejściowych nie
może dostarczyć tej przesłanki.

Weryfikator musi jawnie wybrać podstawę logiczną, a sąd musi wskazywać
dokładnie ten profil:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

Osadzeni wywołujący wybierają `Foundation::FunctionExtensionality` przez
`process::replay_with_foundation`. Domyślne interfejsy API odtwarzania i
certyfikatów pozostają intensjonalne. Metadane ani przesłana nazwa profilu nie
mogą same włączyć dodatkowej zasady. Raport zakończony powodzeniem rejestruje
wybrany profil.

Dowody ekstensjonalności pozostają nieprzezroczyste: nie redukują się do
zwrotności, nawet dla identycznych końców. Reguła nie dodaje ani refleksji
równości, ani nieistotności dowodu. Zarówno natywne algorytmy, jak i niezależny
weryfikator Lean walidują przesłankę zależną. Bezpośrednie sformułowanie w Lean
używa `funext`, którego audyt podstaw raportuje `Quot.sound`. Jest to jawne
założenie podstawowe, a nie aksjomat specyficzny dla projektu ani dowód
poprawności całego weryfikatora. Elaboracja źródeł w profilu
`verum-source-pi-id/1` pozostaje intensjonalna; ta natywna możliwość nie dodaje
źródłowej taktyki `funext`.

## Skończone kontrakty funkcji źródłowych {#finite-source-function-contracts}

Jawny profil `verum-source-finite/1` łączy zwykłe ciała funkcji z ich
klauzulami `requires` oraz `ensures`. Dopuszcza wartości logiczne i domknięte,
bezpolowe typy wariantowe, niemutowalne zmienne lokalne, kompletne dopasowania
wzorców bez strażników, wyrażenia warunkowe oraz acykliczne wywołania lokalnych
funkcji pomocniczych, w tym funkcji pomocniczych z kontraktami. Konstruktory
muszą być kwalifikowane typem, który je deklaruje. Operatory równości w tym
profilu porównują wartości logiczne; relacje na wariantach mogą wykorzystywać
dopasowanie wzorców.

Na przykład gałąź w `publish` ustanawia wymaganie `finish`:

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

Producent tłumaczy każde rzeczywiste ciało funkcji i wiąże jego obliczoną
wartość z `result` w warunkach końcowych. Dla każdej funkcji z kontraktem
konstruuje dowód, że dla każdej kombinacji konstruktorów wejściowych koniunkcja
warunków wstępnych implikuje koniunkcję warunków końcowych. Każde wywołanie
funkcji pomocniczej z warunkiem wstępnym wnosi osobny dowód, że wymaganie
zachodzi zawsze, gdy to wywołanie jest wykonywane. Te zobowiązania obejmują
wywołania zarówno w kontraktach, jak i w ciałach funkcji.

Zobowiązania podążają za ewaluacją: `if`, `match`, `&&` oraz `||` osłaniają
wybierane przez siebie gałęzie; argumenty funkcji i inicjalizatory lokalne
pozostają gorliwe, nawet jeśli ich wartości nie są używane. Klauzule kontraktu
tworzą uporządkowaną koniunkcję krótko-spięciową. Wywołanie użyte do obliczenia
warunku wstępnego nie może zakładać tego warunku wstępnego ani późniejszej
klauzuli. Funkcja pomocnicza bez `requires` musi uzasadnić własne wywołania
dla każdego wejścia, nawet gdy wywołujący dostarcza stały argument.

Pełna indukcja zależna dostarcza wszystkich przypadków wejściowych; oba natywne
weryfikatory walidują liście przez redukcję. Kontrakty funkcji pomocniczych,
wymagania wywołań oraz kontrakt wybranej funkcji tworzą jeden zrównoważony
pakiet dowodowy w postaci par zależnych. Każdy składnik musi przejść sprawdzenie:
`ensures true` nie może ukryć niepoprawnego wywołania ani fałszywej obietnicy
funkcji pomocniczej. Ani wynik logiczny hosta, ani pole statusu zobowiązania nie
zastępują dowodu. Niezależne odtwarzanie w Lean sprawdza ten sam certyfikat,
a bezpośrednie tłumaczenie na Lean sprawdza wyemitowane termy dowodowe.

Prześlij pełny przykład jako `source` w żądaniu z
`"profile": "verum-source-finite/1"` oraz `"declaration": "publish"`:

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

Aby sprawdzić, czy warunki wstępne dopuszczają jakiekolwiek wejście, użyj `verum-source-replay --check-requires < request.json` z procesem roboczym obsługującym tę opcję. W powyższym przykładzie wybierz `finish`. Świadek musi mieć `ready = true`. Odczytaj `implementation.requires_evidence.status` oddzielnie od werdyktu kontraktu. Wartość `inhabited` zawiera sprawdzoną krotkę argumentów, `empty` dowodzi, że żadna krotka nie spełnia warunku, a `inconclusive` pozostawia kwestię otwartą. Wybranie `publish` daje `unconditional`, ponieważ nie ma wejściowego warunku wstępnego.

Raport zakończony powodzeniem zawiera domknięty sąd, przetłumaczoną funkcję
i jej typ, dokładne skróty źródeł i deklaracji oraz skróty deklaracji funkcji
pomocniczych i typów użytych w dowodzie. Jego wpisy `implementation.obligations`
lokalizują każdy składnik pakietu według właściciela, rodzaju, a dla zobowiązań
wywołań — według dokładnego zakresu wywołania i wywoływanej funkcji. Niespełniony
składnik wskazuje wywołanie lub kontrakt funkcji w diagnostycznym zakresie
źródłowym. Wybrana funkcja musi mieć jawny warunek końcowy. Nieobsługiwane
konstrukcje są odrzucane nawet w nieużywanych argumentach lub nieosiągalnych
gałęziach. Wyczerpanie budżetu wejścia, dowodu, procesu lub wyjścia jest
nierozstrzygające; nigdy nie ustanawia dowodu ani kontrprzykładu.

Uruchom `verum-source-replay --supervised < request.json`, aby monitorować czas działania procesu potomnego i wielkość jego pamięci rezydentnej. Użyj `--supervised --check-requires`, aby dodatkowo sprawdzić warunki wstępne. W potwierdzeniu `verum-source-supervised/1` pole `worker.requested` zawiera żądane limity, a `worker.installed` limity potwierdzone przez system operacyjny. W razie braku potwierdzenia `worker.installed` ma wartość `null`.

Najpierw sprawdź wynik ogólny w polu `outcome`. Nadzorca rozróżnia wyczerpanie zasobów (`resource_exhausted`), odrzucenie (`rejected`) i brak obsługi (`unsupported`). Niedokończona kontrola warunków wstępnych wyklucza `accepted`, nawet jeśli udowodniono sam kontrakt. Pole `report` zawiera bezpośredni wynik, jeśli jest dostępny. Kontrola natywna odbywa się w procesie weryfikacji kodu źródłowego, więc `report.native.worker` ma wartość `null`. Aby uzyskać osobne potwierdzenie kontroli natywnej, przekaż `report.judgment` do `verum-proof`.

[Przykład testowy przejścia](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)
wyraża zachowanie niezmiennika i punktowe uściślanie jako zwykłe funkcje Verum.
[Przykład testowy wywołań z kontraktami](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)
dodaje zagnieżdżone funkcje pomocnicze i wywołania strzeżone. Oba zawierają
wykonywalne sprawdzenia na wszystkich wejściach spełniających ich wejściowe
warunki wstępne.

Dowód ustanawia przetłumaczone kontrakty źródłowe przy jawnych warunkach
wstępnych. Nie ustanawia jednak, że te warunki wstępne są spełnialne ani że
kontrakty ujmują każde zamierzone wymaganie. Definicje funkcji pomocniczych
pozostają w przetłumaczonym obliczeniu; nie jest to ponowne użycie dowodu
nieprzezroczystego modułu. Elaborator źródeł jest częścią granicy zaufania;
obniżanie w kompilatorze, zachowanie wykonywalne, własność sterty, szeregowanie
i żywotność wymagają osobnych argumentów zgodności. Profil odrzuca arytmetykę,
mutację, rekurencję, wywołania zewnętrzne oraz deklaracje z atrybutami lub
zależne od kontekstu. Specyfikacje cykliczne są odrzucane wraz z rekurencyjnymi
ciałami. W Verum Studio otwórz **Execution options**, wybierz **Finite function
contract** w sekcji **Proof scope** i wpisz nazwę funkcji w polu **Proof
declaration**. **Check a declaration** używa dokładnie tego profilu; **Logical
theorem** wybiera osobny intensjonalny profil twierdzeń. Zweryfikowane
narzędzia agentowe przyjmują ten sam jawny wybór `proof_profile`.

## Odwracalne obserwacje i odczyty {#reversible-observations-and-readouts}

Zestaw testów odtwarzania `verification/certificates/check_adaptive_observation.py`
sprawdza uniwersalne prawa dodawania obserwacji XOR przy zachowaniu jej źródła,
odzyskiwania pierwotnego stanu przez dwukrotne zastosowanie podniesienia oraz
transportu odczytu przez dowiedzione uściślenie. Odczyty częściowe zachowują
pełną wartość `Option`, włącznie z brakiem wartości. Twierdzenie o rozdzielonych
włóknach dowodzi, dlaczego obserwacja łącząca różne cele nie może odtworzyć
ich obu.

Dowody te kwantyfikują po dowolnych typach i funkcjach z niezależnymi poziomami
uniwersów. Prawa podniesienia o wartościach funkcyjnych używają jawnej podstawy
ekstensjonalnej; pozostałe prawa pozostają intensjonalne. Kontrole negatywne
odrzucają wymazywanie źródła, rekonstruowanie dowolnych bitów przez stały
odczyt oraz pomijanie wymaganego dowodu. Odpowiadające źródło w Lean to
`VerumExternalReplay/AdaptiveObservation.lean`. Żadne z tych odtworzeń nie
ustanawia translacji kodu uruchomieniowego, skończonego rejestru fizycznego,
kosztu wykonania ani gwarancji ryzyka statystycznego.

## Czynniki obserwacyjne warunkowane akcjami {#action-conditioned-observational-factors}

Moduł odtwarzania Lean [ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean)
sprawdza projekcję ze stanów konkretnych na stany abstrakcyjne. Jego kontrakt
`Factor` zachowuje wynik każdej akcji i każdego zapytania, włącznie z
semantyczną nieokreślonością. Te jednokrokowe prawa zachowują zachowanie dla
każdej skończonej sekwencji akcji. Stany konkretne mogą być nieskończone:
uniwersalnie dowiedziona projekcja licznika nadal może mieć skończoną przestrzeń
stanów abstrakcyjnych.

`check_sound` wymaga pełnego pokrycia stanów konkretnych, akcji i zapytań.
Pomyślne sprawdzenie na wybranych wierszach próbek nie zapewnia takiego
pokrycia. Dla nieskończonej dziedziny kontrakt wymaga uniwersalnego dowodu albo
uzasadnionego ograniczenia do domkniętego niezmiennika. Wyczerpanie weryfikatora
i wstrzymanie zasobowe pozostają nierozstrzygające; nie mogą zastępować
semantycznej nieokreśloności.

Skończona przestrzeń stanów nie implikuje autonomicznego skończonego zegara.
Jednostanowy transduktor może odbijać nieograniczony wiek zewnętrzny.
`Separating` dodatkowo wymaga, aby różne stany abstrakcyjne miały rozróżnialne
przyszłe zachowanie; identyfikuje klasy behawioralne w obrazie projekcji bez
dowodzenia osiągalności wszystkich stanów abstrakcyjnych. Podzielność zegara
wymaga przemiennej akcji fazy oraz dowiedzionego domkniętego zegara świata.
Powiązanie jego okresu z rzędem grupy jedności wymaga osobnego argumentu
grupowego i argumentu zgodności implementacji.

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean)
włącza środowisko źródłowe do stanu konkretnego. Świadek wymaga pokrycia
zadeklarowanego świata, zgodności zakończonych akcji z jego przejściami oraz
zachowania każdego odczytu. Przenosi więc wszystkie relacje akcji świata,
włącznie z akcjami identycznościowymi, na obserwatora. Zależność od zewnętrznych
wejść może być poprawna, gdy te wejścia respektują ten kontrakt. Odczyt wieku
bezwzględnego nie może zejść do powtarzającej się fazy, jeśli dwa wieki o tej
samej fazie mają różne wartości odczytu. Podzielność zegara wymaga dodatkowo
dowiedzionego przyrostu fazy oraz rzeczywistego domknięcia świata; sam
wewnętrzny cykl programu nie dostarcza żadnego z nich.

Są to dowody modeli w Lean. Nie certyfikują one dowolnego pliku wykonywalnego,
wyuczonej reprezentacji, pozyskiwania w ramach budżetu ani zgodności ze światem
zewnętrznym. Nie są też dodatkowymi taktykami dowodzenia źródłowego ani
automatycznym przebiegiem weryfikacji z Rust do Verum.

## Ponowne wykorzystanie dowodów wykonania {#reusing-execution-evidence}

Moduł Lean [ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean)
dowodzi zgodności pełnego raportu dla istniejącego skończonego modelu wykonania
prymitywów i wywołań. Przy identycznym kodzie, semantyce prymitywów, limitach
i początkowym zużyciu dane wejściowe muszą się zgadzać jedynie na konserwatywnym
śladzie wejściowym modelu. Ślad ten obejmuje operandy wejściowe każdej
instrukcji, włącznie z wywołaniami gorliwymi oraz instrukcjami, których wyniki są
nieużywane. Brakujące wejścia pozostają odróżnione od obecnych wartości.
Twierdzenie zachowuje zatrzymania, wszystkie zachowane rejestry, zużycie
i diagnostykę, a nie tylko wybrane wyjście.

Model używa określonego ograniczonego licznika i nie obejmuje natywnych
instrukcji rozgałęzienia ani zwijania (fold). Ślad uruchomieniowy rejestrujący
całe środowisko wejściowe wymaga silniejszej zgodności niż zapewnia ten ślad
wejściowy. Natywne ponowne użycie wymaga także niemutowalnej własności
semantycznej, sprawdzeń interfejsu i cyklu życia specyficznych dla odbiorcy
oraz pomyślnego wyboru korzenia. Ponowne użycie historycznych dowodów wykonania
nie liczy się jako ponowne wykonanie programu: adapter musi oddzielnie rozliczyć
rzeczywiste współdzielone wykonanie oraz pracę dopuszczenia odbiorcy. Dowody te
nie instalują pamięci podręcznej czasu wykonania ani nie certyfikują dowolnego
obcego adaptera.

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean)
łączy ten ślad z istniejącą semantyką wiązania wejścia. Obliczony przezeń
certyfikat może wykluczyć stan lub wybrane porty zewnętrzne tylko wtedy, gdy
żaden gorliwie wykonywany operand wejściowy się do nich nie odwołuje.
Nieużywana instrukcja, która może zawieść, nadal dokłada się do śladu. Odczyt
przy ustalonym cięciu i zapytaniu może zachować swoją wartość, gdy zmienia się
wykluczony port ujawnionego prefiksu; odczyty zależne od prefiksu nie spełniają
tego certyfikatu. Poprawne konstrukcyjnie gniazda wiązań i sprawdzona szerokość
wejścia implikują pomyślne wiązanie w czystym modelu wartości; sukcesu wiązania
nie trzeba zakładać osobno. Wszystkie istotne porty muszą być zgodne, włącznie
z tym, czy wartość jest obecna. Przy równych szerokościach wejścia, tym samym
interfejsie i tym samym budżecie początkowym model zachowuje również kompletny
wynik dopuszczenia, raport wykonania i wynikowy budżet, włącznie z odmowami.
Pomyślne zakończenie i wybrane wyjście dowodzą wtedy tej samej wartości w
istniejącym czystym typowanym obniżaniu.

Ten model wiązania projektuje wartości; nie wykonuje obcego kodu klonującego.
Natywna implementacja może klonować każde gniazdo wiązania, włącznie z
nieużywanymi portami. Dowolna implementacja `Clone` w Rust może panikować lub
zmieniać obserwowalny stan, a samo ograniczenie `Copy` nie zapobiega
niestandardowej implementacji `Clone`. Niezależność instrukcji nie ustanawia
więc pełnej niezależności natywnego wywołania. Klonowanie, porównywanie
interfejsów, alokacja i przechwycone ślady wymagają własnej zgodności
implementacji.

Pozwala to wnioskować o współdzieleniu pomyślnie odczytanej wartości między
różnymi kandydatami obserwatora. Każdy kandydat zachowuje własną dziedzinę
aktualizacji, cięcie, nazwę, cenę i dowody. Równe wartości odczytu nie przenoszą
zdolności `Reading` między cięciami, a późniejsze niepowodzenie aktualizacji
należy do własnego kandydata. Odmowa zasobowa nie może być buforowana jako
semantyczna nieokreśloność. Twierdzenie nie dostarcza pamięci podręcznej czasu
wykonania ani pozwolenia na ominięcie dopuszczenia odbiorcy; implementacja
ponownego użycia nadal wymaga zgodności natywnej własności i rozliczania.

## Nośnik dziedziny i zachowane skany {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean)
oddziela ogólne prawa nośnika od skończonego wyeksportowanego modelu przejść
memoizacji. Prawa ogólne zachowują nośnik przy punktowo równych wyjściach,
łączą osobne predykaty przypadków przez koniunkcję i składają częściowo
zakumulowany skan z pozostałym sufiksem. Ponowne użycie wymaga dokładnego klucza
dziedziny oraz zachowanego wpisu, którego wartością jest nośnik tych samych
niemutowalnych wyjść potomnych.

Przecinanie **nośników przypadków** różni się od przecinania masek bitowych
dziedzin. Maska bitowa wyjścia `3` przecina się zarówno z dziedziną `1`, jak i z
dziedziną `2`, podczas gdy te dwie dziedziny mają puste przecięcie. Zastąpienie
dwóch sprawdzeń nośnika jednym sprawdzeniem przeciętej dziedziny odrzuciłoby
poprawny przypadek.

Zamrożone odtwarzanie `synarc-domain-support-native-v1` sprawdza przechwycone
jednoargumentowe kroki memoizacji, lokalne zmiany liczby komórek, obciążone
odmowy oraz stany kontynuacji. Zachowuje ono zakres tego formatu eksportu; nie
certyfikuje zamiennych projektów producentów. Sumy dla nierejestrowanych ścieżek
producenta są sprawdzane pod kątem spójności arytmetycznej, a nie
rekonstruowane z wykonania. Jego kontrola obcego właściciela dotyczy istniejącej
granicy spłaszczania. Te skończone obserwacje i ogólne prawa algebraiczne nie
ustanawiają szeregowania, zachowania alokacji ani uniwersalnego uściślenia kodu
Rust.

Adapter `synarc-domain-incidence-native-v2` sprawdza inną reprezentację:
niemutowalne grupy pierwotnych pozycji konstruktorów, indeksowane dokładną
dziedziną argumentów. [DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean)
dowodzi, że grupowanie zachowuje każdą indeksowaną pozycję i jej krotność.
Przechwycony plan musi być równy kanonicznemu grupowaniu zużytych pozycji
pierwotnych, łącznie z ich kolejnością. Odtwarzanie rozwijania sprawdza
częściowe i pełne maski przypadków, pomijanie pustych grup, posiadane kontynuacje
potomne, obciążone odmowy i lokalne zmiany zachowanych komórek.

Eksport ten opisuje konstruktory jednoargumentowe. Rejestruje kursory
rozwijania i liczby komórek, ale nie zawartość płyty (slab) dopisanej przez
Rust. Obserwacje te nie dowodzą więc zapisu publikującego, zachowania dla
wyższej arności ani zamiennych implementacji producenta. Ogólne prawa
grupowania i skończone obserwacje natywne zachowują te odrębne zakresy.

## Zatwierdzenie dopisania i obserwacje przekazania {#append-commitment-and-handoff-observations}

[Adapter zatwierdzania i przekazania](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py)
sprawdza jawne formaty obserwacji `synarc-causal-constructor-native-v4` oraz
`synarc-causal-constructor-native-v5`. Weryfikuje, że indeks katalogu jest
zatwierdzany przed wydaniem wyrażenia, że oczekująca transakcja zachowuje swoją
tożsamość i zwykłe kursory szeregowania oraz że odrzucone kroki zachowują każde
zarejestrowane pole migawki. Wyemitowany właściciel i wyjścia muszą odpowiadać
temu samemu przybyciu zaobserwowanemu wcześniej przez indekser. Równość migawek
używa dokładnych danych, a nie równości skrótów ani flagi powodzenia dostarczonej
przez producenta.

[Ogólne prawa przekazania](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)
formułują warunki zrzutowanej funkcji przekazania. Starszy format rejestruje
flagę `append_ready` bez kursora potrzebnego do jej wyprowadzenia. Nowszy
format eksportuje zarówno surowy kursor wybudzania, jak i oczekującego
właściciela katalogu. Jego [model wybudzania](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)
wyprowadza gotowość z oczekującego indeksu, zatwierdzonej długości katalogu oraz
ukończonego przejścia konstruktorów. Odtwarzanie sprawdza wyzerowanie kursora
przy zatwierdzeniu, każdą opłaconą wizytę i aktualizację konstruktora oraz pełną
uporządkowaną sekwencję wizyt przed przekazaniem. Indukcja dowodzi, że ukończona
sekwencja odwiedza dokładnie indeksy konstruktorów po kolei, bez pominiętych lub
powtórzonych wizyt.

Oczekujący właściciel musi zgadzać się z tym samym zindeksowanym przybyciem
i wyemitowanym właścicielem. Podczas indeksowania wyświetlany wpis (posting)
konstruktora może się zmieniać, ponieważ jest odczytem z rosnącego banku
wpisów. Odtwarzanie sprawdza ten odczyt względem zarejestrowanego banku
oddzielnie od zachowanych pól konstruktora.

Oba formaty opisują skończone zamrożone obserwacje. Odtwarzanie zachowuje
tożsamości źródła, pliku binarnego, eksportu oraz pokwitowania i sprawdza
niezależne kontrole mutacji. Ani nie wytwarza natywnego certyfikatu Verum, ani
nie dowodzi dowolnych wykonań kodu Rust. Ukryty stan uruchomieniowy, zachowanie
alokacji, semantyka wyrażeń oraz uniwersalna zgodność implementacji wymagają
dodatkowych dowodów. Sukces dla tego ograniczonego eksportu nie implikuje, że
inne testy tego samego producenta przechodzą. Zmienione implementacje producenta
pozostają osobnymi celami weryfikacji.

[Wyprowadzony ze źródeł dowód scalania](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)
wykracza poza te obserwacje dla rzeczywistej metody `merge` konstruktora.
Kompiluje niezmienione deklaracje metod i typów z zachowanych natywnych źródeł.
Metadane rustdoc są sprawdzane względem wyczerpujących świadków pól i wariantów
skompilowanych z natywną konfiguracją MIR: niejawne `cfg(doc)` rustdoca nie
może zmieniać dopuszczonego układu pamięci. MIR wybranej metody musi pozostać
identyczny, gdy ci świadkowie są obecni. Lean sprawdza równość pełnego rekordu
dla dowolnych wejść i zachowanych pól. Ten sam model wybudzania akceptuje
dowolną zachowaną ramkę, więc dowód łączy reset implementacji z modelem, gdy
zachodzi jego warunek umożliwiający. Żadna przesłanka nie zakłada, że nietknięte
pola zostały zachowane.

Profil biletu narodzin wyodrębnia również rzeczywisty współdzielony getter
`idle`. Jego wynikiem jest jawna flaga uśpienia; sama nazwa fazy nie ustanawia
kwalifikowalności. Dowód składa ten getter z resetem i zachowuje pełną ramkę
biletu tworzenia, biletu dopuszczonego, biletu aktywnego, sterty i krotki.
Jest to wynik prymitywny na jedną wizytę. Zakończenie otaczającej pętli
wybudzania w Rust pozostaje osobnym zobowiązaniem zgodności.

Pola niosące własność pozostają dowolnymi wartościami, a nie zastępnikami
pustych kontenerów. Frontend odrzuca operacje na nieinterpretowanych polach
i zachowuje zapisy poprzedzające panikę sprawdzanej arytmetyki. Skompilowane
mutacje semantyczne muszą wytwarzać kontrprzykłady. Ten dowód prymitywny
zakłada poprawną wyłączną referencję i ufa zweryfikowanemu wyborowi źródeł,
kompilatorowi Rust oraz translatorowi MIR, włącznie z jego natywnymi
sprawdzeniami metadanych. Ten eksperymentalny adapter ekstrakcji jest zewnętrznym
narzędziem weryfikacyjnym, a nie jądrem dowodzenia Verum ani natywnym
certyfikatem Verum. Nie dowodzi jeszcze otaczającego indeksowania sterty,
zliczania referencji, pętli wybudzania, zarządcy zadań (schedulera) ani kodu
maszynowego. Natywne sprawdzenia alokacji to osobne skończone kontrole; nie
ustanawiają one tych uniwersalnych twierdzeń.

## Współdzielone wartości w obcych eksportach {#shared-values-in-foreign-exports}

[Kodek nabytego obserwatora](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)
akceptuje historyczne drzewa wartości oraz jawny format grafowy
`synarc.value-dag.v1`. `ValueDag` ma korzeń o indeksie zero i niepustą tablicę
węzłów. Potomkowie par odwołują się do lokalnych całkowitoliczbowych indeksów
węzłów; pozostałe węzły używają istniejących ścisłych kodeków liści. Każdy węzeł
musi być osiągalny. Cykle, obce indeksy, indeksy logiczne, zagnieżdżone węzły
grafu i nieoczekiwane pola są odrzucane. Odwołania w przód i wstecz są
poprawne, gdy graf jest acykliczny.

Ekstrakcja wykorzystuje przejście iteracyjne i emituje po jednym współdzielonym
wiązaniu Lean na węzeł, unikając rozwinięcia do wykładniczo większego drzewa.
Indeksy węzłów i współdzielenie alokacji nie są tożsamościami semantycznymi:
współdzielenie jednego liścia oraz zaalokowanie dwóch równych liści może
reprezentować tę samą wartość. Równość wartości jest sprawdzana w modelu Lean,
a nie wnioskowana z równości JSON. Kompaktowa ekstrakcja nie ogranicza kosztu
późniejszej normalizacji ani dowodów równości. W szczególności głęboki graf
współdzielony może przejść walidację strukturalną, podczas gdy wyemitowana dla
niego definicja Lean przekracza budżet rekurencji lub pamięci. Takie
odtwarzanie jest nierozstrzygające: akceptacja strukturalna, identyczny co do
bajtu reeksport oraz mniejsze zakończone sukcesem dowody równości nie mogą
zastąpić niedokończonego sprawdzenia semantycznego.

Okresowy weryfikator granicy bieżącego kandydata waliduje kodowanie wartości
każdego cięcia podczas sprawdzania jego granicy i projekcji własności. Nie
odtwarza on przejść wartości maszyny wirtualnej. Pomyślne sprawdzenie
strukturalne nie dostarcza więc dowodu tych przejść ani pełnej natywnej
implementacji.

## Dokładna kontynuacja banku zliczeń {#exact-count-bank-continuation}

Moduł Lean [CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean)
dowodzi, że dopisywanie zaakceptowanych wierszy zgadza się z dodawaniem ich
etykietowanych banków zliczeń. Łączy te banki z istniejącym kategorycznym
oceniaczem (scorerem), dzięki czemu ocenianie scalonych zliczeń zgadza się
z ocenianiem skonkatenowanych wierszy. Pełny spis komórek może zmienić
kolejność; etykiety, krotności i zadeklarowany alfabet muszą pozostać dokładne.
Nośnik rozróżnialnych komórek łączy się przez sumę zbiorów, a nie przez
dodawanie liczności.

Końcowe ilorazy są niewystarczające do kontynuacji: dwa prefiksy o tym samym
wyniku mogą uzyskać różne wyniki po tej samej następnej obserwacji. Model
zawiera kontrprzykłady dla utraconych tożsamości komórek, zduplikowanych dowodów
oraz niezależnie resetowanych predyktorów. Jego twierdzenie o zgodności udanego
kroku akceptuje dowolną reprezentację pamięciową, która dowodzi prawa
odczytu-aktualizacji.

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean)
dodaje sprawdzane łączenie podsumowań fizycznych przedziałów obserwacji. Oba
podsumowania muszą mieć tego samego właściciela, identyfikującego niemutowalny
rejestr wejściowy oraz zgodną rewizję podziału/klasyfikatora. Każdy przedział
musi być rozłączny, włącznie z przedziałami już obecnymi w którymś z wejść.
Dwie gałęzie zawierające ten sam niepusty prefiks są odrzucane; równe wartości
na różnych pozycjach fizycznych nadal wnoszą osobny wkład. Sprawdzane podziały
odrzucają cięcia poza pierwotnym przedziałem, a połączenie poprawnych banków
prefiksu i delty odtwarza niepodzielony bank.

Twierdzenie o zaakceptowanym łączeniu zachowuje dokładne zliczenia i krotność
obserwacji fizycznych, gdy podsumowania wejściowe odpowiadają temu rejestrowi
i klasyfikatorowi. Łączenie zachowuje dostarczoną kolejność przedziałów;
równoważność tablic zliczeń nie upoważnia do zmiany kolejności zdarzeń
fizycznych ani do traktowania odtwarzania jako pierwotnego wykonania. Obcy
adapter musi ustanowić rzeczywistą tożsamość właściciela, zgodność wejść,
obsługę przepełnienia skończonych liczników, pierwszeństwo alokacji i odmów
oraz czas życia dowodów. Oczekujący stan wykonania pozostaje osobnym
zobowiązaniem. Są to prawa odtwarzania Lean, a nie dodatkowe taktyki dowodzenia
źródłowego Verum ani pamięć podręczna czasu wykonania.

Dokładne maksimum po podziałach zachowujących pełny histogram wyników opisano
w sekcji [Maksimum KT przy ustalonych zliczeniach](../architecture/verification-pipeline.md#fixed-count-kt-maximum).
Jego uniwersalne natywne certyfikaty i niezależne odtwarzanie termów w Lean są
odrębne od skończonych sprawdzeń zamrożonych eksportów oraz od dowodów obcych
implementacji.

## Bieżące dokładne aktualizacje wyniku {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean)
dowodzi aktualizacji przyrostowych bezpośrednio na podstawie istniejącego
skończonego oceniacza kategorycznego. Dla ustalonego alfabetu o rozmiarze `K`,
starej sumy kontekstu `N` oraz starej liczby wybranego symbolu `n` mnożnik KT
wynosi `(2n + 1) / (2N + K)`. Empiryczny mnożnik wiarygodności rodzica wynosi
`((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))`, przy `0^0 = 1`.
W konsekwencji pierwsza obserwacja ma mnożnik wiarygodności rodzica równy jeden
oraz mnożnik KT równy `1 / K`.

Ten sam mnożnik można rozłożyć na iloczyn `(n + 1) / (N + 1)`,
`((n + 1) / n)^n` oraz `(N / (N + 1))^N`. Dowiedziono dokładnej równości
i dodatniości jego etapów. Zerowy wykładnik pomija swój etap przed
skonstruowaniem podstawy: `n = 0` utworzyłoby w przeciwnym razie zerowy
mianownik, a `N = 0` zerowy licznik, który kursor dodatnich ilorazów musi
odrzucić. Faktoryzacja określa wartość, a nie ograniczenie pracy arytmetycznej
ani pamięci.

Oba wyniki zachowują KT potomka w liczniku. Kompresja mnoży przez czynnik KT
wybranego potomka podzielony przez czynnik KT jego rodzica; wynik predykcyjny
dzieli natomiast przez czynnik wiarygodności rodzica. Wybrane zliczenia są
odczytywane przed inkrementacją. Twierdzenie o pełnym banku zachowuje każdą
inną komórkę, a nowo zaalokowany pusty potomek wnosi jedynkę przed swoją
pierwszą obserwacją. Prawo wielowierszowe przenosi zgodność przez istniejącą
dopuszczoną aktualizację, zachowując dodatnie mianowniki. Odmowy pozostają
trwałe w ramach współdzielonej semantyki kontynuacji; odrzucenie
niezaakceptowanego wiersza nie może wytworzyć pomyślnego wyniku.

Te dokładne prawa wymierne pozwalają natywnej implementacji uniknąć kopiowania
całego banku wyłącznie w celu ponownego obliczenia wyniku. Nie eliminują one
zachowanych zliczeń, nie ustanawiają ograniczenia pamięci ani nie certyfikują
natywnej migracji. Adapter musi zachować zamrożony alfabet, powiązanie
potomek-rodzic, stare zliczenia, krotność próbek oraz zachowanie dopuszczenia.
Przepełnienie liczb całkowitych maszynowych, koszty arytmetyki dowolnej
precyzji, wstrzymanie i alokacja pozostają osobnymi zobowiązaniami. Skończony
komparator pozostaje niezależną wyrocznią walidacyjną.

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean)
dowodzi, że kompletne krotności czynników mogą być grupowane w dokładne potęgi
wymierne. Przegrupowanie musi zachować każdy pierwotny czynnik i jego krotność.
Wspólne wykładniki można skracać w ilorazie, gdy wspólny czynnik jest ściśle
dodatni; prawdopodobieństwa bezwzględne pozostają osobne. Prawa te zakładają
jeden ustalony model przez całe obliczenie. Równe czynniki prawdopodobieństwa
nie czynią pozycji obserwacji wymiennymi: aktualizacje banku zliczeń muszą
zachowywać swoje pełne klucze. Natywna enumeracja, limity liczb całkowitych,
koszty wykonania oraz publikacja po pomyślnym zakończeniu wymagają osobnych
sprawdzeń zgodności.

## Translacja programów i budżety zasobów {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py` sprawdza dokładne
translacje między częściowymi semantykami programów. Zanurzenia programów,
wejść i wyjść mają niezależne typy. Składanie zachowuje brak semantyczny
i pomyślne wyniki; odbicie konkretnej pomyślnej wartości wymaga injektywnego
zanurzenia wyjścia. Brak semantyczny jest odrębny od zawieszenia operacyjnego.

Monotoniczne odwzorowanie budżetu przenosi jawne ograniczenie kosztu. Skalarne
odwzorowania budżetu składają się tylko wtedy, gdy oba kontrakty używają tej
samej semantyki zakumulowanego kosztu, włącznie z deklarowanymi opłatami za
translację, przeszukiwanie, pozyskanie biblioteki i wykonanie. Odwzorowanie
zmniejszające nie może uzasadniać odrzucenia pracy już opłaconej.

Osobny model pracy opłaconej niesie parę `(A, B)`: pracę pozyskania już
opłaconą oraz pozostały budżet wykonania. Kolejne kroki z narzutami `a`, `b`
i odwzorowaniami wykonania `f`, `g` wytwarzają `(A + a + b, g(f(B)))`. Praca
opłacona nigdy nie maleje, a wykonanie w ramach końcowego budżetu daje
ograniczenie czasu życia `A + a + b + g(f(B))`. To addytywne rozliczanie nie
opisuje szczytowego zużycia pamięci; każdy wymiar zasobu potrzebuje własnego
prawa składania.

Zarówno natywne weryfikatory, jak i niezależne odtwarzanie w Lean sprawdzają
te termy. Odpowiadające źródło to `VerumExternalReplay/ResourceTransfer.lean`.
Punktowy transport straty wymaga zgodnych strat na dokładnych wynikach
końcowych. Ustalona agregacja tych strat jest zachowana przy jawnej podstawie
ekstensjonalności funkcji. Kontrakty te nie ustanawiają pomiarów kosztu czasu
wykonania, optymalnego przeszukiwania, przybliżenia probabilistycznego ani
poprawności statystycznej. Kontrole uszkodzeń odrzucają wymazany narzut,
odrzuconą pracę opłaconą oraz podstawienie sukcesu w miejsce braku.

## Współdzielona własność alokacji {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean` to zewnętrzny model Lean rozliczania
współdzielonych alokacji. Gniazdo oznacza jedną alokację; aliasy zmieniają
jej licznik referencji bez duplikowania obciążenia bajtowego. Ostateczne
zwolnienie usuwa obciążenie. Pamięć zastępcza współistnieje ze starą alokacją
aż do zwolnienia, więc wycofanie zachowuje zarejestrowane maksimum. Zatrucie
blokuje nowe dopuszczenia przy zachowaniu istniejącego uprawnienia do
aliasowania i zwalniania. Wznowienie zachowuje dostarczoną tożsamość
obliczenia, gdy spełnione są warunki jego konta i pojemności.

`VerumExternalReplay/ResourceWake.lean` modeluje zużycie kwalifikującego się
oczekiwania przed wznowioną pracą. Późniejsze zmiany pojemności nie mogą
ponownie aktywować tej zużytej bramki. Nadal zablokowane oczekiwania alokacji
oraz niezmienione granice wyłącznie dowodowe pozostają zablokowane. Gotowość
nie rezerwuje pojemności ani nie gwarantuje postępu: inny właściciel lub
wznowiona kontynuacja może ją zużyć, co wymaga nowej odmowy.

`VerumExternalReplay/AdmissionRound.lean` oddziela kolejkowane wizyty od
aktywnego gniazda. Jego dokładny matematyczny dług może przekroczyć słowo
maszynowe o jeden bez zawijania przechowywanych liczników. Dowody ustanawiają
rozliczanie wizyt i sprawdzane sumy diagnostyczne; pokrycie właścicieli FIFO
pozostaje osobnym zobowiązaniem wywołującego.

`VerumExternalReplay/PaidPrefix.lean` śledzi następną dokładną tożsamość w
zamrożonym prefiksie członków dopisywanych wyłącznie na końcu. Zakończenie
implikuje dodatnio opłaconą wizytę dla każdej przechwyconej tożsamości.
Nieopłacone, zduplikowane i wykonywane poza kolejnością wizyty nie mogą
rozliczyć nieodwiedzonych tożsamości. Natywny wywołujący musi zachować te
tożsamości i dostarczyć rzeczywiste opłacone wysłania (dispatch); dowód nie
implikuje postępu semantycznego ani tego, że zarządca zadań (scheduler)
ostatecznie wyśle każdego członka.

Model utrzymuje maksimum reprezentowalnych bajtów w sposób jawny. Natywny
adapter eksportu `verification/external/lean/check_resource_ledger_export.py`
porównuje zamrożone migawki kont z dowiedzionymi operacjami rezerwacji,
przyznania, aliasowania i zwolnienia. Sprawdza limit (quota), utrzymywane bajty,
szczyt, obciążenia klas i liczbę rezerwacji, zachowując dokładne maksimum
64-bitowe bez znaku. Bramka regresyjna rekompiluje model w izolacji, audytuje
aksjomaty twierdzeń i wymaga semantycznego odrzucenia zmodyfikowanych
obserwacji. Wyczerpanie weryfikatora nie liczy się jako odrzucenie fałszywego
twierdzenia.

Są to prawa modelu i skończone sprawdzenia zgodności, a nie przenośne natywne
certyfikaty Verum ani dowód całej obcej implementacji. Diagnostyczne liczniki
odmów, metadane alokatora, zagnieżdżone przechowywanie ładunku, całkowita
pamięć procesu oraz żywotność zarządcy zadań znajdują się poza tą projekcją
rozliczania. Rozpakowanie (unboxing) opisuje ładunek po powrocie jego predykatu
gotowości; nie zakłada czystości wywołania zwrotnego. Nowe zmiany czasu
wykonania wymagają nowych eksportów powiązanych ze źródłami przed deklarowaniem
zgodności.

## Ograniczanie informacji na podstawie skończonego podziału binarnego {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean` modeluje ustaloną binarną
predykcję Kriczewskiego–Trofimowa z dokładnymi prawdopodobieństwami wymiernymi.
Dla dowolnego skończonego podziału obserwacji dowodzi, że wiarygodność
warunkowa podzielona przez wiarygodność rodzica wynosi co najwyżej
współczynnik dwumianowy `C(n, k)`, gdzie `n` zlicza wszystkie obserwacje,
a `k` zlicza wyniki pozytywne. Rozdzielenie wyników na czyste komórki osiąga
tę granicę. Model dowodzi również rekurencji predykcyjnej oraz dodatniości
prawdopodobieństwa rodzica.

Same pozytywne wyniki nie ograniczają zysku informacyjnego. Cztery pozytywne
i cztery negatywne obserwacje rozdzielone na czyste komórki dają iloraz
wiarygodności 70; wymieszanie tych samych zliczeń w dwie zrównoważone komórki
daje 18/35. Koszty nazewnictwa pozostają częścią porównania: pomnożenie
czynnika ceny 20 przez osiem nazw podnosi go powyżej 70. Dokładne kontrprzykłady
i kontrole odrzucenia semantycznego sprawdzają te rozróżnienia bez logarytmów
zmiennoprzecinkowych.

Są to skończone dowody modeli matematycznych sprawdzone przez Lean. Nie dowodzą
one statystycznej gwarancji w dowolnym momencie, zgodności z natywnym oceniaczem
ani pomyślnego pozyskania ze śladu uruchomieniowego, którego rzeczywiste
zliczenia nie zostały wyeksportowane. Natywne wykonanie i przenośne termy
dowodowe Verum mają osobne wymagania dowodowe.

## Konstruowanie liczb bez literałów {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py` sprawdza iterację
częściową: zero iteracji zachowuje wynik początkowy, kolejna iteracja stosuje
częściowy następnik, a wynik nieokreślony pozostaje nieokreślony. Indukcja
dowodzi, że zero wraz z następnikami wyraża każdą matematyczną liczbę
naturalną. Zarówno natywne weryfikatory, jak i niezależne odtwarzanie w Lean
sprawdzają ten rdzeń strukturalny.

`VerumExternalReplay/NumeralPrograms.lean` łączy wynik z istniejącymi
wewnętrznie typowanymi programami rejestrowymi i ich twierdzeniem o składaniu.
Program domknięty nie ma wejść, a jego typ literałów jest pusty. Osobna
ograniczona interpretacja zwraca liczbę dokładnie wtedy, gdy mieści się ona
w zadeklarowanym zakresie; następnik w maksimum jest nieokreślony. Dla
64-bitowego zakresu bez znaku oznacza to, że przepełnienie powoduje odmowę,
zamiast zawijać do zera lub wytwarzać nieograniczoną wartość. Powiązanie
z programami typowanymi i ograniczona arytmetyka to twierdzenia Lean, a nie
dodatkowe prymitywy natywne ani dowód, że enumerator czasu wykonania emituje
każdy taki program w skończonym czasie lub pamięci.
`VerumExternalReplay/CheckedNumerals.lean` łączy sprawdzany następnik modelu
maszyny wirtualnej obserwatora z tą ograniczoną interpretacją, włącznie
z klasyfikacją przepełnienia oraz błędami arności i typów. Rozszerzony dekoder
eksportu czasu wykonania dopuszcza tę instrukcję jawnie; starszy dekoder
zachowuje swoje pierwotne słownictwo.

`verification/external/lean/check_numeral_export.py` sprawdza zamrożone
natywne programy liczbowe, wywołania zagnieżdżone oraz raporty wykonań
brzegowych względem modelu maszyny wirtualnej. Porównanie obejmuje każdy
zachowany rejestr, liczniki wysłań i wywołań, zakończenie lub odmowę oraz
dokładne miejsce i przyczynę zatrzymania. Sprawdza również, czy wyeksportowane
pierwotne i zdekodowane drzewa programu są zgodne. Zamrożone przykłady
obejmują domknięte liczebniki, największy reprezentowalny następnik,
przepełnienie, błędną arność i błędny typ argumentu; zmodyfikowane raporty
muszą nie przejść sprawdzania przez jądro. Są to skończone sprawdzenia
zgodności. Przenośne dekodowanie bajtowe, wiązanie i rozliczanie komórek
składniowych, zachowanie alokacji oraz kompletność enumeracji czasu wykonania
wymagają osobnych dowodów.

## Historie fizyczne i szeregowanie {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py` sprawdza uniwersalne
prawa dla automatu stanowego, którego obserwacje fizyczne aktualizują stan,
a zdarzenia serwisowe pozostawiają go bez zmian. Wymazanie zdarzeń
serwisowych zachowuje pełny stan końcowy. Dwie historie o tych samych
uporządkowanych obserwacjach fizycznych, rozpoczęte z tego samego stanu, dają
więc ten sam wynik. Ładunki obserwacji mogą zachowywać tożsamości źródeł
i fizyczne identyfikatory zdarzeń; ani kolejność, ani tożsamość ładunku nie
są odrzucane.

Termy kwantyfikują po dowolnych typach stanów, obserwacji i usług na
niezależnych poziomach uniwersów. Zarówno natywne weryfikatory, jak i niezależne
odtwarzanie w Lean walidują dowody indukcyjne. Kontrole odrzucają zmianę stanu
podczas usługi, wymazanie obserwacji oraz zamianę obserwacji miejscami.
Odpowiadające źródło to `VerumExternalReplay/PhysicalTransducers.lean`. Jąkanie
(stuttering) serwisowe jest częścią tego modelu matematycznego: zastosowanie
twierdzenia do środowiska uruchomieniowego wymaga osobnych dowodów dla jego
rzeczywistych przejść, włącznie z pojemnością, przepełnieniem i zachowaniem
odmów. Nie certyfikuje to algorytmu kalibracji ani gwarancji statystycznej.

## Posiadany czas fizyczny i restart {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean` modeluje zegar wysłań z fazami
gotowości, w locie oraz oczekującego zamknięcia (pending-terminal). Pokwitowanie
musi zgadzać się z pochodzeniem zegara, epizodem i wiekiem sprzed akcji.
Zaobserwowany krok lub odmowa zwiększa wiek raz; zamknięcie (terminal) zeruje
wiek przy zachowaniu starego epizodu aż do zamknięcia końcowego. Nieznane
dostarczenie pozostawia własność w stanie oczekiwania. Opublikowanie wpisu
dziennika nie czyni jego niezatwierdzonego pokwitowania czasu zbywalnym,
a nieśledzone wysłanie nadal blokuje restart, dopóki oczekuje. Odrzucony
restart zachowuje zegar oraz lokalny dla epizodu stan wywołującego. Sprawdzane
wyczerpanie epizodów nigdy nie zawija się do zera.

`verification/external/lean/check_physical_clock_export.py` porównuje zamrożone
natywne przekazania z tymi operacjami. Sprawdza ciągłość stanu, zachowane
pokwitowania, zużycie, świeże pochodzenia restartu oraz zrzutowany stan restartu.
Zachowany korpus obejmuje zwykłe wykonanie oraz jawnie oznaczone wstrzyknięte
granice arytmetyczne dokładnie na 64-bitowym limicie bez znaku. Regresje
dowodowe audytują aksjomaty i wymagają semantycznego odrzucenia zmodyfikowanych
obserwacji.

Eksporter Lean dostarcza skończonych dowodów zgodności natywnej. Uzupełniające
sprawdzenia kodu Rust powiązane ze źródłami wykonują produkcyjne metody zegara
za pomocą narzędzia [Kani](https://model-checking.github.io/kani/usage.html),
używając symbolicznych liczb całkowitych pełnej szerokości oraz rzeczywistych
tożsamości `Arc` z biblioteki standardowej. Sprawdzają one prymitywną
własność, zachowanie przy odrzuconym restarcie, świeże pochodzenia, zachowane
odrzucone pokwitowania oraz przepełnienie końcowe dla wejść dopuszczanych
przez ich uprzęże testowe. Wymagane przypadki osiągalności ćwiczą granice
arytmetyczne i gałęzie odmów; celowo zepsute strażniki, sprawdzenia pochodzenia
i zachowanie przy przepełnieniu muszą wytwarzać kontrprzykłady.

Wykonywalna [natywna regresja zegara](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)
sprawdza również, że pomyślne zużycie zachowuje dokładną krawędź w `Applied`,
że dowód końcowy nie może wytworzyć następnika tyknięcia oraz że dopuszczony
restart unieważnia punkty zachowane ze starego pochodzenia. Jej bajty źródeł
produkcyjnych są dopasowane do tego samego pokwitowania natywnej kompilacji,
którego używa korpus śladów.

`verification/external/kani/rust_replay.py` zachowuje dokładne bajty źródeł,
jawne wybory źródeł, uprzęże testowe, tożsamości zestawu narzędzi oraz surowe
wyniki weryfikacji. Odrzuca brakujące zobowiązania, nieosiągalne asercje
kontraktów i niespełnione wymagane pokrycia. Ten zewnętrzny wynik symboliczny
jest odrębny od certyfikatu jądra Verum lub Lean. Wybór źródeł i założenia
uprzęży pozostają podlegającymi przeglądowi częściami kontraktu; skrót źródła
nie dowodzi adekwatności specyfikacji.

Te prymitywne sprawdzenia używają sekwencyjnej semantyki Rust i ufają
kompilatorowi, modelowi biblioteki standardowej i alokatora oraz solverowi.
Nie weryfikują przeplotów współbieżnych, pełnego składania wywołujących organizmu
ani autentyczności przechwytywania. Dyscyplina afiniczna prywatnego API
pokwitowań jest egzekwowana przez system typów Rust. Zadeklarowane nowe
uruchomienie nie certyfikuje, że świat zewnętrzny uległ zresetowaniu, a prawa
te nie ustanawiają ani skończonego okresu, ani skończenie czynnikowej
reprezentacji tego świata.

## Cykle obserwatora w przejściach fizycznych {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean)
łączy modele własności obserwatora oraz zegara fizycznego. Skończony czynnik
fazy musi przesuwać się przy każdej dopuszczonej aktualizacji w ramach swojego
niezmiennika i wyznaczać odczyty dla każdego zapytania. Odbijanie zewnętrznego
wieku zapytania nie spełnia tego kontraktu autonomii. Czynnik nie musi mieć
okresu minimalnego ani akceptować każdego możliwego wejścia.

Sparowany krok wiąże oba pokwitowania z jedną zachowaną tożsamością wysłania,
rzeczywistym wejściem, dokładnym cięciem obserwatora oraz zatwierdzonym
przejściem fizycznym. Tyknięcie zachowuje względne przesunięcie fazy względem
zachowanego stanu i wieku kotwicy. Wiek fizyczny nie musi być równy fazie
obserwatora modulo okres. Krok końcowy nadal zatwierdza aktualizację
obserwatora, a następnie unieważnia kotwicę wieku. Dopuszczone nowe uruchomienie
zmienia pochodzenie zegara i unieważnia tę kotwicę przy zachowaniu stanu
obserwatora; odrzucony restart zachowuje oba. Ponowne zakotwiczenie używa
rzeczywistej fazy zachowanego stanu i nie może wytworzyć fazy zero.

Są to uniwersalne warunkowe prawa modelu z kontrolami odrzucenia semantycznego
dla sfałszowanych następników, obcych wysłań, nieaktualnych alokacji i zmyślonych
resetów. Natywny adapter musi ustanowić, że prywatne tożsamości wysłań
uwierzytelniają oba pokwitowania i ich wejście oraz że rzeczywista ewaluacja
obserwatora implementuje czynnik fazy. Same zamrożone przykłady nie mogą
rozliczyć tych zobowiązań. Prawa te nie ustanawiają ani okresu świata
fizycznego, ani automatycznego odkrywania odpowiedniego czynnika.

`verification/external/lean/check_source_cycle_export.py` łączy natywne
pokwitowania przygotowania i zatwierdzenia maszyny wirtualnej z przechwyconym
wysłaniem, zużytym pokwitowaniem fizycznym i zastosowanym przejściem zegara.
Sprawdza kompletne wartości nośnika i raporty wykonania, dokładne tożsamości
alokacji, inspekcję publiczną, oczekujące połówki oraz zachowanie przy
restarcie. Błędna akcja nie może stać się poprawną parą tylko dlatego, że
autonomiczna aktualizacja wytwarza tę samą wartość następnika.

Dla obsługiwanych programów prymitywnych i wywołań leksykalnych adapter
niezależnie sprawdza cały gorliwy ślad wejściowy i dowodzi zgodności wykonania
przy zmianach wykluczonych wejść zewnętrznych. Nieużywany odczyt zewnętrzny
nadal uniemożliwia uzyskanie tego certyfikatu. Sama wyeksportowana flaga
autonomii nie dostarcza żadnego dowodu. Argument używa ustalonej semantyki
prymitywów oraz niezależnie poprawnych wiązań; obce efekty, autentyczność
przechwytywania i pełne pokrycie wywołujących pozostają zobowiązaniami
implementacji.

Opóźnione odtwarzanie przynależności wyprowadza upływające aktualizacje z
zarejestrowanego łańcucha zatwierdzeń oraz sprawdza jego ograniczone
podsumowanie i końcowy indeks nośnika. Nie wnioskuje ono historii z
podsumowania. Natywne pokwitowania pracy muszą zachowywać swoje przyznanie;
raporty wykonania używają jawnych budżetów weryfikacji, bez roszczenia do
odtworzenia natywnego obciążenia zasobów. Pominięte prefiksy i kontrole
syntetyczne pozostają jawnymi zakresami dowodowymi.

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean)
dowodzi, jak opóźniony wynik przynależności może podążać za domkniętym
deterministycznym grafem przejść ze ścieżką początkową i powtarzającym się
cyklem. Dla nośnika o rozmiarze `N`, którego stan końcowy powraca do indeksu
`c`, reprezentuje dowolną liczbę `k` aktualizacji przez `min(k, N)` oraz
`k mod (N - c)`. Prawo transportu zachowuje ścieżkę początkową przed
zastosowaniem modulo cyklu, działa od każdego indeksu nośnika i dowodzi
dokładnego składania przyrostowego. Strzeżona arytmetyka ogranicza przechowywane
wartości i unika dodawania dwóch reszt pełnej szerokości.

To podsumowanie reprezentuje funkcję przejść, a nie unikalną historię ani liczbę
zatwierdzeń: pełne obroty cyklu mogą mieć to samo podsumowanie. Rzeczywiste
sprawdzenia własności i rewizji nadal muszą wymuszać jeden przyrost na
zatwierdzoną aktualizację. Dowód dostarcza kontraktu arytmetycznego do
transportowania opóźnionej analizy; nie ustanawia natywnego postępu
szeregowania, zgodności implementacji ani cyklu świata fizycznego.

[Odtwarzanie arytmetyczne wspierane przez kompilator](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)
łączy zamrożoną natywną implementację transportu z tym modelem. Kompiluje ono
rzeczywiste wybrane źródło Rust do MIR, tłumaczy obsługiwane operacje bez znaku
i przepływ sterowania oraz sprawdza wynikową arytmetykę za pomocą Lean. Dowód
obejmuje wszystkie stany 64-bitowe spełniające niezmiennik lassa oraz dowolne
logiczne liczniki upływu. Strażniki przepełnienia, sprawdzenia dzielenia przez
zero i pierwotne niepowodzenie przynależności pozostają jawne. Natywne
sprawdzenia brzegowe i osobno kompilowane mutacje semantyczne uzupełniają
dowód uniwersalny.

Ten adapter obsługuje ograniczony acykliczny podzbiór skalarny i odrzuca
nieobsługiwane instrukcje. Kompilator Rust, zweryfikowany wybór źródeł
i translator MIR pozostają zaufanymi komponentami frontendu; jądro Lean
sprawdza przetłumaczony dowód. Ten wynik uzupełniający nie ma jeszcze natywnego
certyfikatu Verum. Nie certyfikuje kodu maszynowego Rust, ogólnych obcych
programów ani wywołujących, którzy posuwają naprzód i zużywają podsumowanie.
Przekroczenia czasu i awarie narzędzi pozostają nierozstrzygające i nie mogą
spełnić kontroli odrzucenia semantycznego.

## Kanoniczne podziały konstrukcji {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean` dzieli każdą niepustą skończoną krotkę
identyfikatorów przybycia potomków według jej maksymalnego identyfikatora oraz
pierwszej pozycji osiągającej to maksimum. Pozycje przed kotwicą leżą ściśle
poniżej maksimum; pozycje po niej mogą być równe maksimum. Konstruktywny
selektor dowodzi pełnego pokrycia i rozłączności dla dowolnej arności, włącznie
z powtarzającymi się maksimami.

Dokładny predykat dopuszczenia, taki jak ograniczenie rozmiaru drzewa, zachowuje
ten unikalny podział dla dopuszczonych krotek. Pozwala to szeregować skończone
obszary kartezjańskie przyrostowo, bez konieczności wcześniejszego budowania
pełnej warstwy rozmiaru. Prawa dotyczą niemutowalnych identyfikatorów i podziału
matematycznego; nie ustanawiają natywnej obsługi przepełnienia, sprawiedliwości
zarządcy zadań, ograniczeń zasobów ani poprawności wygenerowanych programów.
Puste krotki wymagają osobnego przypadku konstruktora zeroargumentowego.

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean)
dowodzi rang dla uporządkowanych bloków alternatyw i kartezjańskich słów
instrukcji. Alternatywa zajmuje `pool^arity × product(child cardinalities)`
nazw. Alternatywy prymitywne i już przechwyconych wywołań mają wagę potomka
równą jeden; pusta rodzina potomków czyni cały jej blok alternatyw pustym.
Wybranie jedynie płaskiego podzbioru zachowuje pełne ważone podstawy
pierwotnego katalogu.

Prawa te ustanawiają pokrycie, injektywność i ograniczenia rang, krok
arytmetyczny `rank′ = rank × radix + digit` oraz rozłączne skumulowane bloki
długości, włącznie z wyborem wyjścia. Poprzedzające adresy nie muszą być
wyliczane. Liczby potomków muszą być dokładne: nasycone ograniczenia dolne
nie wyznaczają liczby porządkowej. Zastosowanie tych praw do środowiska
uruchomieniowego wymaga dodatkowo tego samego niemutowalnego katalogu,
własności czynnika i porządku, co w jego natywnej enumeracji i kodowaniu.

## Obsługa FIFO ze wznawialną pracą {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean` rozszerza współdzielony model obsługi
FIFO o mikrokroki z utrzymywaną głową kolejki. Przybycia dopisują się na
koniec, gdy wybrany właściciel pozostaje na czele; ukończony kwant usuwa tego
właściciela lub ponownie umieszcza go w kolejce za przybyciami już
dopuszczonymi. Odmowa pracy lub pamięci zachowuje kolejkę i nie liczy się jako
ukończona obsługa.

Właściciel znajdujący się już w skończonej kolejce otrzymuje ukończoną obsługę
w ciągu jednego kwantu na każdego początkowego poprzednika plus swój własny,
pod warunkiem że każdy pośredni kwant ma skończonego świadka ukończenia.
Zastosowanie tej przesłanki wymaga zachowanej pamięci, ostatecznie użytecznych
przyznań pracy i pamięci, skończonych zamrożonych wejść oraz terminujących
prymitywnych wywołań zwrotnych. Dowolne prefiksy wstrzymań nie dają żadnej
gwarancji obsługi. Ograniczenie zlicza ukończone kwanty; nie zapewnia stałego
opóźnienia, gwarantowanego przyjęcia kandydata, nieograniczonego utrzymywania
w stałej pamięci ani uściślenia Rust.

`VerumExternalReplay/WorkDrain.lean` dowodzi rozliczania zewnętrznej wizyty
obsługowej z użyciem istniejącego przyznania pracy wywołania zwrotnego. Dodatnie
przyznanie jest przekazywane do wywołania zwrotnego bez zmian; jego pozostała
praca nie może wzrosnąć. Jeśli nie zużywa ono nic, przekazanie zużywa jedną
jednostkę. W przeciwnym razie nie ma dodatkowej opłaty. Dokładny koszt wizyty
wynosi `max(1, native work spent)`, ze ściśle mniejszą, nieujemną resztą. Ta
zewnętrzna opłata nie obciąża ponownie za nieopłacone zmiany faz wewnątrz
wywołania zwrotnego.

Dla dowolnej dopuszczonej skończonej sekwencji koszty wizyt plus końcowa
reszta są równe pierwotnemu przyznaniu. Zarówno ich suma, jak i liczba wizyt
są ograniczone przez to przyznanie; dołączanie rund zachowuje równość. Zerowe
przyznania nie dopuszczają żadnych wizyt. Narzut administracyjny może zmieniać
się w zależności od podziału przyznań. Te prawa arytmetyczne nie ustanawiają
terminacji wywołania zwrotnego, zachowania własności ani zgodności z natywną
implementacją.

## Rezerwowanie dowodów przed obliczeniami {#reserving-evidence-before-computation}

Odroczone obliczenie musi zachować deklarację, która wyznaczyła jego budżet
dowodowy. `verification/certificates/check_predeclared_evidence.py` sprawdza
prawa modelu dla rosnących, injektywnych indeksów rezerwacji, niezmienionych
rezerwacji przy zakończeniu oraz odmowy bez zwrotu indeksu. Deklaracja jest
wartością niemutowalną: może zawierać źródło, pochodzenie, koniec kalibracji,
sygnaturę, adres rodziny oraz kryterium. Kończenie obliczeń w innej kolejności
nie przypisuje im nowych indeksów rezerwacji.

Uporządkowane bufory zachowują swoją rezerwację i dokładną sekwencję wierszy.
Dopisywanie partii składa się przez konkatenację; wstrzymanie pozostawia prefiks
bez zmian, a transfer zachowuje ten prefiks. Osobny bufor walidacji zaczyna
jako pusty na dostarczonej granicy wyboru. Te prawa strukturalne mają przenośne
termy dowodowe sprawdzane zarówno przez natywne weryfikatory, jak i przez
niezależne odtwarzanie w Lean.

`VerumExternalReplay/PredeclaredEvidence.lean` dowodzi również dokładnych praw
dopuszczenia i rozliczania ryzyka. Jego przejście powiązane ze źródłem odrzuca
obce źródła, nierosnące liczby porządkowe wierszy oraz wyczerpaną pojemność.
Kalibracja rejestruje ostatni zużyty wiersz, więc wiersze próbne muszą mieć
ściśle większe liczby porządkowe. Wybór rejestruje następną fizyczną liczbę
porządkową: walidacja dopuszcza tę liczbę porządkową i późniejsze, zachowując
te same sprawdzenia źródła, porządku i pojemności. Wymierna alokacja
`1 / ((j + 1) * (j + 2))` ma łączną masę skończonego prefiksu równą co
najwyżej jeden, włącznie z prefiksami z pominiętymi rezerwacjami. Te
rozszerzenia arytmetyczne i dopuszczeniowe są dowodami w Lean; nie są
dodatkowymi prymitywami arytmetycznymi w natywnym weryfikatorze termów.

`verification/external/lean/check_predeclared_export.py` sprawdza zamrożone
migawki deklaracji i wyboru względem tych praw. Porównuje tożsamość deklaracji,
natywne opłacone liczby porządkowe, zachowane źródło i pochodzenie,
uporządkowane prefiksy próbek, pojemność, wejścia buforowane względem
niezależnie wyprowadzonych oraz dopuszczenie walidacji. Dla odrzuconego wiersza
sprzed wyboru sprawdza, że zwykłe strażniki źródła, porządku i pojemności
dopuściłyby go, podczas gdy granica wyboru odrzuca go i zachowuje bufor.
Pierwszy świeży wiersz musi przejść te same strażniki z egzekwowaną granicą.
Brakująca sygnatura pozostaje brakująca; pasujące pola null nie mogą ustanowić
sygnatury. Raport wymienia niezweryfikowane zobowiązania, włącznie z tekstem
diagnostycznym odmowy, źródłami zastępczymi między epokami, semantyką
kryterium i dokładną licznością gramatyki.

Zastosowanie modelu do programu wymaga wyeksportowanych świadków dla
rzeczywistej zamrożonej deklaracji, pochodzenia wierszy, odmów zasobowych
i granicy wyboru. Sam model nie ustanawia jednokrotnego zużycia zasobu czasu
wykonania, niezależności statystycznej ani tego, że walidacja rozpoczęła się
po fizycznym wyborze.

## Niezaufane dane wejściowe i limity {#untrusted-inputs-and-limits}

Dla niezaufanych artefaktów użyj adaptera procesowego. Uruchamia on świeży
proces potomny przed parsowaniem termów, czyści dziedziczone zmienne
środowiskowe i zbiera proces potomny po zakończeniu, błędzie lub przekroczeniu
czasu. Proces nadrzędny waliduje profil logiczny procesu roboczego, tożsamość
weryfikatora, politykę zasobów oraz spójność wyniku. Metadane dowodu nie mogą
wybierać ani powiększać budżetu weryfikatora.

Domyślna polityka dopuszczenia pozwala na 1 MiB wejścia, 65 536 węzłów termów
i uniwersów oraz logiczną głębokość strukturalną 128. Iteracyjne sprawdzenie
koperty JSON ogranicza fizyczne zagnieżdżenie przed dekodowaniem; ograniczenia
logiczne są sprawdzane osobno. `verum_source_proof` stosuje to samo iteracyjne
sprawdzenie koperty JSON ze stosem `O(1)` (`REPORT_JSON_NESTING_LIMIT` /
`RECEIPT_JSON_NESTING_LIMIT`) wraz ze strukturalnymi ograniczeniami
`AdmissionLimits` w `SourceReport::decode_bounded` oraz
`SourceReport::decode_for`, dzięki czemu poprawne zserializowane raporty
dowodowe i utrwalone pokwitowania Studio głębsze niż 128 kontenerów JSON
dekodują się czysto na zwykłych stosach, nie napotykając stałego limitu 128
kontenerów w parserze. Domyślna polityka procesu roboczego pozwala na pięć
sekund czasu zegarowego, trzy sekundy czasu CPU, stos 16 MiB, 64 KiB wyjścia
oraz próg zakończenia przy zużyciu pamięci 512 MiB. Są to wartości domyślne
weryfikatora, a nie limity rozmiaru twierdzeń matematycznych.

Wywołujący wybierają politykę jawnie. Dla powyższego przykładu identyczności:

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

Interfejs wiersza poleceń przyjmuje również flagi `--max-bytes`, `--max-depth`,
`--cpu-seconds`, `--memory-bytes`, `--stack-bytes` oraz `--output-bytes`.
Osadzone integracje używają `process::replay_with_limits` z wartością
`limits::ReplayLimits`. Bezpośrednie zaufane odtwarzanie używa
`admission::replay_with_limits` z `limits::AdmissionLimits`. Jawne polityki nie
są po cichu przycinane do wartości domyślnych. Dziedziczone limity systemu
operacyjnego mogą narzucać ostrzejsze górne granice, które proces roboczy
rejestruje. Nieobsługiwane konfiguracje limitów procesu nie przechodzą awaryjnie
do nieograniczonego odtwarzania.

Raporty rozróżniają stany `accepted`, `rejected`, `unsupported`,
`resource_exhausted` oraz `inconclusive`. Wyczerpanie budżetu strukturalnego
lub znanego budżetu procesu ma status `resource_exhausted`; niedostępny proces
roboczy, awaria lub niepoprawna odpowiedź procesu roboczego ma status
`inconclusive`. Kody wyjścia to 0 dla akceptacji, 1 dla odrzucenia, 2 dla
nieobsługiwanego żądania lub błędu użycia, 3 dla wyczerpania zasobów i 4 dla
wyniku nierozstrzygającego. Ani wyczerpanie, ani wynik nierozstrzygający nie
dowodzą, że twierdzenie jest fałszywe. Zwiększenie budżetu autoryzuje wykonanie
większej ilości pracy sprawdzającej; nie dostarcza brakującego dowodu.

Systemy uniksowe obsługujące limity przestrzeni adresowej egzekwują wybrane
ograniczenie. macOS używa próbkowanego monitorowania pamięci rezydentnej: próg
może zostać przekroczony między próbkami i nie stanowi natychmiastowej
gwarancji alokacji. Wdrożenia wymagające twardej zagregowanej granicy pamięci
muszą dodatkowo ograniczać usługę procesu roboczego na poziomie systemu
operacyjnego lub kontenera.

Natywne odtwarzanie najpierw sprawdza sąd przez jawne podstawienie,
a następnie przez normalizację przez ewaluację. Każdy algorytm śledzi przesłanki
typowania, które musi jeszcze ustanowić, na jawnym stosie roboczym. Jeśli
wyprowadzenie wyczerpie swój budżet przesłanek, raport zawiera
`resource_exhausted` z kodem diagnostycznym `derivation_limit`. Weryfikator
podstawieniowy osobno raportuje `normalization_limit`, gdy redukcji do słabej
postaci głowowej zabraknie kroków. Oba wyniki pozostawiają sąd otwarty.

Niezależne odtwarzanie w Lean stosuje własne reguły typowania i raportuje własne
limity zasobów. Jego budżet głębokości rekurencji oraz budżety przesłanek
i redukcji natywnych weryfikatorów zliczają różne operacje. Dla niezaufanych
danych wejściowych użyj izolowanego odtwarzania, aby ograniczyć również czas
CPU i pamięć.

Przenośne kontrole certyfikatów wymagają ukończonych werdyktów semantycznych
ze sprawdzenia natywnego i niezależnego. Puste zestawy testowe, nieobsługiwane
wyniki, wyczerpane sprawdzenia i niespójne raporty nie przechodzą bramki.
Kampanie różnicowe wymagają również niepustej pracy i co najmniej dwóch różnych
zarejestrowanych weryfikatorów. Zgodność między algorytmami jest dowodem
regresyjnym, a nie dowodem poprawności samego jądra.

Przenośne pokwitowania odtwarzania wiążą świeży identyfikator UUID wywołania
z dokładnym zestawem testów, oczekiwanymi wynikami, podstawami logicznymi,
źródłami producenta i skrótami plików wykonywalnych weryfikatora. Użyj
`--run-id` ze świeżym identyfikatorem UUID wygenerowanym przez wywołującego
w zautomatyzowanych przepływach pracy; nigdy nie używaj go ponownie przy
ponowieniu próby. Publikacja używa atomowej podmiany. Przerwana praca pozostaje
w stanie `running` lub `failed`, a pokwitowania poszczególnych uruchomień
znajdują się obok raportu w jego katalogu `.runs`. Konsumenci używają
`certificate_runner.require_replay_report` z oczekiwanym identyfikatorem
uruchomienia, manifestem żądania i kodem wyjścia procesu. Porównanie żądań
zachowuje dokładne wartości JSON na każdej głębokości: `true`, `1` i `1.0` nie
mogą się wzajemnie zastępować. Sama ścieżka, stare pokwitowanie lub sam kod
wyjścia nie mogą ustanowić, że żądane odtwarzanie zostało ukończone.

Starsze artefakty audytu CLI nie mają takiego powiązania wejścia z uruchomieniem.
`verum audit --bundle` rejestruje bieżący status wykonania bramki oraz
tożsamość pliku wykonywalnego i nie ładuje tych plików jako dowodów. Jego pole
`checks_passed` opisuje wykonanie skonfigurowanej bramki; `l4_load_bearing`
ma wartość false. Niezależne dopuszczenie dowodu nadal wymaga dokładnego sądu
(`statement`), założeń oraz sprawdzonego certyfikatu.

Poziomy uniwersów używają ograniczonych liczb całkowitych do kompaktowej
serializacji oraz strukturalnych następników dla większych wartości. Szerokość
liczby całkowitej nie ogranicza hierarchii uniwersów. Zarówno natywne
algorytmy, jak i niezależne odtwarzanie w Lean sprawdzają zwykłą formację na
tych poziomach, włącznie z rodzajem zadeklarowanego typu, bez wyjątków dla
przepełnienia. Twierdzenie o następniku w Lean dowodzi dokładnego przyrostu
i ścisłego wzrostu. Rzeczywista implementacja kompaktowego przesunięcia jest
strukturalnie całkowita; Lean dowodzi dokładnej denotacji, zachowania
ograniczonych literałów przesyłowych oraz skracania wspólnego przesunięcia
przy zadeklarowanych warunkach dziedziny przesyłowej. Ekstrakcja i usuwanie
prefiksu są również strukturalnie całkowite. Lean dowodzi, że usunięcie
dostępnego prefiksu odejmuje dokładnie tę wartość, zachowuje poprawne literały
przesyłowe i przywraca pierwotną denotację po ponownym dodaniu prefiksu. Warunek
dostępności jest kluczowy: nadmiarowe usuwanie nie jest uzasadnione obciętym
odejmowaniem liczb naturalnych. Spłaszczanie i ponowne składanie maksimum są
funkcjami całkowitymi w weryfikatorze Lean. Ich dowody zachowują pełne
skończone maksimum, włącznie z pustym wejściem i zerowym usuwaniem, oraz
utrzymują poprawną składnię przesyłową w warunkach poprawnych danych
wejściowych. Prawa te nie ustanawiają poprawności całego normalizatora poziomów
ani weryfikatora typów.

## Zakres dowodów {#scope-of-the-evidence}

Akceptacja dotyczy dokładnie dostarczonego sądu formalnego. Nie certyfikuje,
że twierdzenie zapisane prozą zostało przetłumaczone poprawnie, że program
uruchomieniowy implementuje model matematyczny ani że zewnętrzne cytowania
i krawędzie grafu są poprawnymi przesłankami. Elaboracja źródeł i importowane
teorie wymagają osobnych kontraktów i dowodów.

System wiedzy powinien wiązać wyniki odtwarzania z dokładnym artefaktem
źródłowym, rewizją i weryfikatorem. Zmienione bajty wymagają kolejnego
odtwarzania. Zaimportowanemu plikowi JSON deklarującemu pomyślną weryfikację
nigdy nie wolno ufać zamiast uruchomienia weryfikatora. Aktualność zależności
i poprawność dowodu to odrębne własności: dowód jednego dokładnego twierdzenia
nie uzasadnia wersji zmodyfikowanej.
