---
sidebar_position: 5
title: "Profil weryfikacji dla systemów wiedzy"
description: "Powtarzalny profil termów dowodowych oraz jawny kontrakt integracji dla systemu Noesis i innych systemów zarządzających teoriami, założeniami oraz dowodami weryfikacji."
locale: "pl"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/pl/docs/verification/knowledge-systems"
---

# Profil weryfikacji dla systemów wiedzy {#knowledge-system-verification-profile}

System wiedzy potrzebuje czegoś więcej niż boolowskiego pola „verified”. Musi
przechowywać informację o tym, co zostało sprawdzone, przy jakich założeniach,
jakim mechanizmem oraz czy to sprawdzenie zostało ukończone. Niniejsza strona
definiuje wąski, powtarzalny profil Verum oraz wymagania interfejsu dla użycia
go w systemie Noesis. Dostępne są przenośny weryfikator natywny oraz elaborator
kodu źródłowego uwzględniający zakresy. Noesis integruje je za pośrednictwem
ograniczonych workerów; zapisane flagi sukcesu nigdy nie zastępują odtworzenia
dokładnego artefaktu.

## Szybki start {#quick-start}

Zamodeluj ustrukturyzowany raport `Accepted` / `Rejected` zwracany podczas walidacji domkniętego zdania termu dowodowego:

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## Minimalny profil termów dowodowych {#the-minimal-proof-term-profile}

Wejściem jest domknięty certyfikat JSON `.vproof` zawierający pola `term` oraz
`claimed_type`. Autorytetem jest `verum_proof::proof_checker::Certificate::verify`
(reeksportowany przez `verum_kernel`) i udostępniany przez `verum check-proof`.
Jego rachunek obejmuje funkcje zależne, pary zależne oraz typy identycznościowe
z pełną indukcją identycznościową z ustalonym końcem. Nie zawiera żadnego
konstruktora dowolnego aksjomatu ani świadka solvera.

Na poziomie termów dowodowych obsługiwane założenia mogą stanowić jawne
wiązania Π w twierdzeniu warunkowym. Nieobsługiwana podstawa logiczna lub
konstrukcja wymaga innego zadeklarowanego profilu weryfikatora; znacznik
podstawy logicznej nie może rozszerzać reguł wnioskowania tego profilu.

### Dokładny profil źródłowy Verum {#exact-verum-source-profile}

`verum_source_proof` wykorzystuje produkcyjny FastParser oraz jawną interpretację
logiczną `verum-source-pi-id/1`. Przed obniżeniem do natywnych termów de Bruijna
zachowuje uporządkowany, otypowany kontekst wiązań ze stabilnymi identyfikatorami.
Typy, wartości, jawne przesłanki i nazwy uniwersów pozostają rozróżnione.
Domknięte zdanie obejmuje **wszystkie** parametry: zaakceptowanie `Π(h : P). P`
nie dowodzi `P` bez `h`.

Transportem jest ścisła koperta JSON zawierająca `profile`, `source` (rzeczywisty
tekst Verum w UTF-8) oraz `declaration` (wybrana deklaracja najwyższego poziomu).
Jest to nośnik źródłowy, a nie drugi język twierdzeń. Prosty przykład:

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

W tym **profilu logicznym** typy funkcyjne oznaczają całkowite funkcje zależne.
Nie poświadcza to terminacji ani kontraktów dowolnych funkcji wykonywalnych.
Obsługiwany fragment obejmuje jawne typy/uniwersa, rodziny funkcji zależnych,
wyłącznie metapoziomowe zależne hipotezy praw rzędu 2 (`fn<i: meta X>() -> E(...)`,
konkretyzowane bezpośrednio przez jawną aplikację termu `law(j)` bez fikcyjnego
argumentu czasu wykonania i elaborujące się do tego samego iloczynu zależnego co
`forall i: X. ...`), aplikację, typy równości/identyczności oraz obsługiwane
konstruktory dowodów. Na przykład:

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

Nieznane nazwy są odrzucane; importy oraz niepowiązane aksjomaty najwyższego
poziomu nie są po cichu dopuszczane do kontekstu wybranego twierdzenia. Importy
bibliotek, efekty, definicje rekurencyjne oraz nieobsługiwana składnia wymagają
własnych sprawdzanych rozszerzeń.

### Transport równości i taktyki z zachowaniem zakresu {#equality-transport-and-scoped-tactics}

Profil obsługuje `intro`, `rewrite`, identycznościowe `cases` i `induction`,
`exact`, `assumption`, `reflexivity` oraz sekwencyjną kompozycję przez `;`.
Każdy zakończony sukcesem dowód wytwarza zwykły natywny certyfikat sprawdzany
zarówno przez podstawianie, jak i przez normalizację przez ewaluację. Na
przykład równość dwóch indeksów transportuje wartość między odpowiadającymi
typami w rodzinie zależnej:

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)` zastępuje wystąpienia lewego końca `h` w celu przez jego prawy
koniec; `rewrite < h` odwraca ten kierunek. Dopasowanie wykorzystuje strukturę
termu z zachowaniem zakresu, włącznie z identyfikatorami wiązań, zamiast tekstu
identyfikatora. `intro(name)` wprowadza jedno wiązanie funkcji zależnej;
`intro(x, y)` wprowadza dwa. Nienazwane `intro` tworzy jedno anonimowe wiązanie
możliwe do użycia przez `assumption`. Zagnieżdżone sekwencje zachowują ten
zakres. Dowód musi zamknąć swój pozostały cel; niedokończone sekwencje oraz
taktyki po zakończonym dowodzie są odrzucane.

Adnotacje kwantyfikatorów współdzielą zwykły parser typów, włącznie z rodzinami
zależnymi i typami identycznościowymi. Pozwala to dowodowi wprowadzić hipotezę
równości bezpośrednio z jego skwantyfikowanego zdania:

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

Gdy typ wiązania zawiera nazwę kwalifikowaną, należy ująć wiązanie w nawiasy:
poza tymi nawiasami pierwsza kropka kończy adnotację i rozpoczyna ciało
skwantyfikowane. Kropki wewnątrz odgraniczonych argumentów typowych pozostają
częścią ich nazw kwalifikowanych.

Przepisywanie konstruuje rodzinę typów i transportuje dowód przez natywny
eliminator identyczności. Odwrotne ścieżki są wyprowadzane za pomocą tej samej
reguły, bez aksjomatu symetrii. Skonstruowana rodzina musi być sama poprawnie
typowana: zmiana indeksu nie może po cichu zmienić typu wartości lokalnej,
która zależy od oryginalnego indeksu. Przepisywanie hipotez z użyciem `at` oraz
niejawne dopasowanie przez konwersję wykraczają poza ten profil. Końcowe
sprawdzenia jądra nadal stosują równość definicyjną.

### Indukcja identycznościowa zależna od dowodu {#proof-dependent-identity-induction}

Dowód równości może występować we własności będącej przedmiotem dowodu. Dla
ścieżki `path: Path<a>(x, y)` indukcja identycznościowa z ustalonym końcem
sprawdza rodzinę zależną zarówno od końca `y`, jak i od samej ścieżki. Świadectwo
w punkcie bazowym, przy zwrotności, rozciąga się na każdy koniec i każdą ścieżkę:

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)` konstruuje w tym profilu logicznym dowód zwrotności dla
`Path<a>(x, x)`. Nie wprowadza żadnego założenia. `induction path` abstrahuje
ścieżkę oraz jej prawy koniec z celu i redukuje pozostałe zobowiązanie do
przypadku zwrotnego. Tutaj `exact(base)` dostarcza to świadectwo. `cases path`
jest równoważne dla dowodów identyczności; oba składają się z `intro` oraz
innymi obsługiwanymi taktykami. Ta sama reguła obsługuje rodziny w odrębnych
jawnych uniwersach.

Natywny certyfikat zawiera `IdElim(motive, base, path)`. Jego motyw ma typ
`Π(y : A). Π(p : Id(A, x, y)). Type(v)`, jego baza ma typ `motive(x, Refl(x))`,
a jego wynik ma typ `motive(y, path)`. Oblicza się on do bazy wyłącznie wtedy,
gdy ścieżka redukuje się do zwrotności. Samo posiadanie równych końców nie czyni
neutralnego dowodu zwrotnym, a reguła nie twierdzi, że wszystkie dowody
równości są tożsame. Istniejący konstruktor certyfikatu `J` zachowuje swoją
semantykę transportu zależnego od końców.

### Zależne hipotezy lokalne {#dependent-local-hypotheses}

Indukcja identycznościowa automatycznie uogólnia hipotezy lokalne, których typy
zależą od końca lub dowodu równości, włącznie z kolejnymi zmiennymi lokalnymi
zależącymi od tych hipotez. Działa to dla parametrów deklaracji oraz zmiennych
lokalnych wprowadzonych przez `intro`, nawet gdy wartość zależna występuje przed
ścieżką na liście parametrów:

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

Motyw indukcji kwantyfikuje `value` w każdym końcu. W gałęzi zwrotnej `value`
ma typ `p(x)`, więc `exact(value)` zamyka tę gałąź. Wygenerowany certyfikat
abstrahuje wartość gałęzi za pomocą lambdy, wykonuje indukcję identycznościową i
aplikuje wynikową funkcję do oryginalnego `value: p(y)`. Twierdzenie zachowuje
wszystkie swoje pierwotne parametry i założenia; żadna istniejąca wartość nie
jest rzutowana na inny typ.

Uogólnienie zachowuje porządek zależności, leksykalne przysłanianie oraz jawne
parametry uniwersów. Obsługuje również hipotezy, których typy wspominają sam
dowód równości, i składa się z kolejnymi indukcjami identycznościowymi. Nazwy
lokalne odnoszą się do swoich ponownie wprowadzonych wartości gałęzi. Same
parametry końca i ścieżki pozostają dostępne z ich pierwotnymi typami; przy
wyrażaniu zwrotnego końca i dowodu w termie gałęzi należy użyć `x` oraz
`@builtin_refl(x)`.

Nośnik ścieżki, ustalony punkt początkowy oraz wymagane przez nie parametry
pozostają ustalone. Abstrakcja celu stosuje dopasowanie strukturalne z
zachowaniem zakresu i musi wytworzyć poprawnie typowaną rodzinę dla dowolnego
końca i ścieżki. Źle typowana rodzina jest odrzucana; uogólnienie nie
uzasadnia eliminacji stałych pętli ani nie utożsamia dowolnych dowodów.
Przepisywanie nazwanej hipotezy za pomocą `rewrite ... at ...` pozostaje osobną,
nieobsługiwaną operacją w tym profilu. Zarówno natywne weryfikatory, jak i
niezależne odtwarzanie certyfikatów w Lean walidują wygenerowane funkcje zależne
oraz eliminatory identyczności za pomocą swoich istniejących reguł.

Zbuduj samodzielny worker hosta bez LLVM:

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

Wymagany jest skonfigurowany w repozytorium zestaw narzędzi Rust. Zaufany host
uruchamia `verum-source-replay --worker` z kopertą źródłową na stdin poprzez
wspólnego nadzorcę `verum_proof::process::run_worker`. Wykonanie workera ma
limity wejścia/wyjścia, czasu zegarowego, CPU, stosu i pamięci. Bezpośrednie
użycie workera jest interfejsem niskopoziomowym; nadzorca hosta dostarcza limit
czasu zegarowego.

Pomyślny raport zawiera pełny skrót SHA-256 źródła, zakres bajtowy i skrót
deklaracji, tożsamość elaboratora, uporządkowany teleskop, konkluzję z
zachowaniem zakresu, odpowiedniość uniwersów oraz sąd natywny. Tożsamość
elaboratora obejmuje parser oraz implementację translacji; natywny weryfikator
ma odrębną tożsamość. Zarówno odtwarzanie przez podstawianie, jak i przez
normalizację przez ewaluację muszą się zgadzać (w ramach `verum-native/1` lub
jawnie wybranego `verum-native-funext/1`). Odbiorcy dekodują wyjście workera
poprzez `SourceReport::decode_bounded` lub `SourceReport::decode_for`, które
stosują iteracyjne sprawdzenie koperty kontenerów JSON o złożoności stosu `O(1)`
(`REPORT_JSON_NESTING_LIMIT`) wraz z ograniczeniami strukturalnymi
`AdmissionLimits`, dzięki czemu poprawne raporty dowodowe głębsze niż 128
kontenerów JSON dekodują się czysto na zwykłych stosach wątków.
Skrót źródła identyfikuje wejście; nie dowodzi poprawności translacji. Niezależne
wyrocznie zdań/termów oraz testy adwersarialne zakresów ćwiczą tę dodatkową
granicę.

Noesis przyjmuje ten nośnik jako `application/vnd.verum.source+json`. Wyłącznie
zaufana konfiguracja startowa wybiera `--verum-source-checker /absolute/path`;
zawartość korpusu ani zdalne żądania nie mogą wskazać programu. Silnik
sprawdza tożsamości źródła i zakresu, rekonstruuje pełne zdanie z teleskopu,
sprawdza jego równość z deklarowanym typem certyfikatu (`claimed_type`) oraz
powtarza natywne odtwarzanie przy użyciu własnego zainstalowanego weryfikatora.
Niezgodność między elaboratorem a natywnym weryfikatorem jest niekonkluzywna.

Zależności dokładnego źródła zachowują cytowania artykułów oraz rewizje.
**Nie** poświadczają one semantycznej równoważności prozy i formalizacji.
Przywracanie z archiwum zachowuje te bajty i powiązania, a weryfikacja jest
uruchamiana ponownie. Raport dla jednej rewizji nie może poświadczyć zmienionego
dowodu ani przyszłej rewizji poprzez historyczną migawkę.

### Lokalizowanie błędów źródłowych {#locating-source-errors}

Nieudany raport źródłowy może zawierać pole `diagnostic_span`: półotwarty
zakres bajtowy UTF-8 oraz skrót SHA-256 tego dokładnego fragmentu. Pełny skrót
źródła oraz wybrana deklaracja wiążą jego kontekst. Zakres ten jest niezależny
od zakresu wybranej deklaracji; błąd parsowania modułu może wystąpić poza tą
deklaracją. Pusty zakres oznacza punkt wstawienia, w tym koniec wejścia.

Odbiorca sprawdza granice zakresu, granice znaków UTF-8 oraz oba skróty przed
podświetleniem. Pola tekstowe używają współrzędnych UTF-16 i mogą normalizować
CRLF do LF: nawigacja musi uwzględniać tę projekcję bez zmiany przechowywanego
źródła. Jeśli tekst, deklaracja lub projekcja nie są już zgodne, klient żąda
nowego sprawdzenia zamiast szukać podobnego słowa w innym miejscu. Inspektor
grafu odczytuje dokładnie sprawdzoną rewizję i nigdy po cichu nie podstawia
najnowszej.

Raport zachowuje główną diagnostykę parsera albo najbardziej wewnętrzny znany
zakres elaboracji. Nie jest to wyczerpująca lista błędów. Raporty historyczne
bez tego opcjonalnego pola pozostają czytelne; pomyślne raporty je pomijają.
Współrzędne nie dają uprawnień dowodowych. Nawiasy grupują wyrażenia bez
dodawania reguły logicznej: ujęty w nie term musi przejść te same natywne
sprawdzenia.

### Granica między kodem źródłowym a celem weryfikacji {#source-to-goal-boundary}

Deklaracja źródłowa i poprawnie otypowany term jądra to różne dane wejściowe.
Starszy pomost kompilator/taktyki jest innym API niż powyższy profil źródłowy
uwzględniający zakresy. Jego ograniczenia dopuszczania pozostają w mocy:

| Punkt wejścia | Akceptowane wejście lub jawna odmowa |
|---|---|
| `from_theorem_decl` | Bezparametrowe, bezprzesłankowe zdania twierdzeń/lematów w obsługiwanym słowniku zdań; parametry generyczne, parametry wartościowe oraz klauzule `requires` zwracają `UnsupportedExpression` |
| `elaborate_theorem` | Korzysta z tej samej konwersji celu i wymaga obsługiwanego ciała dowodu; nieobsługiwana translacja celu nie wytwarza certyfikatu |
| `from_fn_decl` | Konwersja kontraktu funkcji źródłowej zwraca `UnsupportedExpression`; sygnatura, wynik, relacja ciała oraz semantyka spójników nie są dostarczane przez ten pomost |
| `from_refined_type` | Konwersja typu uściślającego ze źródła zwraca `UnsupportedExpression`; jego rzeczywisty typ bazowy i wiązanie nie są zastępowane przez `Universe(0)` |
| `VerificationGoal` / `from_refinement` | Jawna konstrukcja formalnego celu pozostaje dostępna; `from_refinement` wymaga dostarczonego przez wywołującego termu jądra `Term` dla typu bazowego oraz obsługiwanego predykatu/kontekstu |

Niskopoziomowe API wymagają poprawnie zakreślonych wejść formalnych. Nie
stanowią one translacji dowolnej deklaracji źródłowej, a skonstruowanie celu
nie stanowi jego dowodu. Zwrócone ku kompilatorowi sprawdzanie kontraktów
w czasie wykonania oraz SMT to odrębne ścieżki z własnymi dowodami i granicami
zaufania.

Zdania będące literałami logicznymi wykraczają poza obsługiwane kodowanie
translatora źródłowego. CLI raportuje nieobsługiwaną elaborację jako `Skipped`;
uruchomienie, w którym każde twierdzenie jest pominięte, kończy się błędem,
chyba że zażądano `--allow-empty`. Profil dopuszczania nie może używać tego
obejścia do deklarowania pokrycia dowodowego.

Wolne atomy zdań mogą być uogólniane jako nieprzezroczyste parametry formalne;
różni się to od translacji typu zadeklarowanego parametru źródłowego. Noesis
musi powiązać dokładny formalny `claimed_type` z zamierzonym zdaniem. Etykieta
„verified” pochodząca od producenta nie ustanawia tej odpowiedniości.
[Eksporter dowodów zewnętrznych](./proof-export.md) odrzuca cele dowodowe,
dopóki nie potrafi zachować dokładnego otypowanego zdania źródłowego.

Granica źródła jest zaimplementowana w
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
oraz [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs).

`Certificate.metadata` nie podlega inspekcji pod kątem akceptacji logicznej.
Nazwa twierdzenia, ścieżka źródłowa, etykieta podstawy logicznej ani deklarowana
liczba zasobów umieszczona w tym miejscu nie mogą przyznawać odbiorcy uprawnień.

## Odtwarzanie akceptacji i odrzucenia {#reproduce-acceptance-and-rejection}

Z kopii roboczej języka Verum wybierz plik binarny jawnie:

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

Certyfikat identyczności powinien zostać zaakceptowany. Certyfikat ze zmienną
wolną powinien zostać odrzucony z diagnostyką niezwiązanej zmiennej. Błąd
instalacji, parsowania albo procesu nie jest oczekiwanym wynikiem negatywnym.
Gdy oceniany jest nowo zbudowany weryfikator, ustaw `VERUM_BIN` na ten dokładny
plik binarny; globalnie zainstalowany plik wykonywalny nie musi zawierać zmian
źródłowych.

Dla włączonej do repozytorium kolekcji certyfikatów oraz mechanizmów
porównawczych:

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

Są to odrębne sprawdzenia. Audyt biblioteki ćwiczy zachowane certyfikaty.
Porównanie w tym samym procesie obejmuje algorytmy bezpośredni i NbE oraz
wrapper oparty na manifeście wokół algorytmu bezpośredniego. Porównanie Lean
uruchamia referencyjny weryfikator Verum napisany w Lean; nie dowodzi ono
każdego twierdzenia Verum we własnej logice przedmiotowej Lean. Brakujące
narzędzia zewnętrzne, pominięte wejścia oraz niezgodności weryfikatorów muszą
pozostawać widoczne w raporcie. Noesis powinien wymagać ukończenia wybranych
sprawdzeń przed opublikowaniem potwierdzenia akceptacji.

Własność kodu źródłowego i testów znajduje się w
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs),
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
oraz w [kanonicznych przykładach](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples).

## Granice rekonstrukcji z diagnostyki {#limits-of-reconstruction-from-diagnostics}

Jeśli dwie historie wytwarzają identyczną zachowaną diagnostykę, lecz wymagają
różnych odpowiedzi na zapytanie historyczne, żaden całkowity dekoder tej
diagnostyki nie może odpowiedzieć poprawnie dla obu. Wymaga to równości
**kompletnej** zachowanej reprezentacji; równość wybranego podzbioru pól jest
niewystarczająca. Ogólny wynik jest dowiedziony w
`VerumExternalReplay.DiagnosticFactorization` i sprawdzany jako przenośne
certyfikaty przez `verification/certificates/check_diagnostic_fibres.py`.
Zastosowanie go do implementacji składowania lub scalania wymaga odrębnego
dowodu na kolizję projekcji oraz różne odpowiedzi. Nie certyfikuje to tej
implementacji.

## Dowody, które system Noesis musi zachowywać {#evidence-that-noesis-must-retain}

Poniższe zestawienie stanowi kontrakt odbiorcy, odrębny od bieżącego formatu
przesyłowego `.vproof`. Może być zaimplementowane bez zależności od SYNARC.

| Rekord | Wymagane znaczenie |
|---|---|
| Zdanie | Dokładne zdanie formalne, jego kodowanie oraz stabilne powiązanie z twierdzeniem czytelnym dla człowieka |
| Środowisko | Założenia, definicje, importy i tożsamości ich zawartości; wybrana podstawa logiczna |
| Artefakt | Dokładne bajty certyfikatu oraz skrót zawartości; proweniencja producenta |
| Profil weryfikatora | Tożsamość pliku wykonywalnego, wersja weryfikatora/rachunku, polityka dekodowania oraz wywołanie |
| Polityka zasobów | Zadeklarowane limity, zaobserwowane zużycie tam gdzie jest dostępne, przekroczenie czasu lub wyczerpanie zasobów |
| Wynik | Zaakceptowane przez ten profil, odrzucony certyfikat albo sprawdzenie nieukończone/niedostępne wraz z diagnostyką |
| Translacja | Zdania źródłowe/docelowe oraz dowód, że ich zamierzone znaczenia sobie odpowiadają |

Odrzucony certyfikat nie dowodzi negacji deklarowanego twierdzenia. Nieukończone
sprawdzenie nie dowodzi ani twierdzenia, ani jego negacji. Pomyślne sprawdzenie
dowodzi sądu formalnego przy założeniach profilu; nie weryfikuje komentarza w
języku naturalnym ani twierdzenia empirycznego o świecie.

Każda zmiana zależności tworzy nowy kontekst weryfikacji. Wyniki można ponownie
wykorzystać wyłącznie wtedy, gdy pełne tożsamości zdania, środowiska i polityki
nadal się zgadzają albo sprawdzony transport ustanawia wymagane zachowanie
własności. Identyczny tytuł twierdzenia lub łańcuch cytowania jest
niewystarczający. Należy zachować stare potwierdzenie dla starego kontekstu
zamiast po cichu przepisywać jego znaczenie.

## Podstawy logiczne i translacje {#foundations-and-translations}

`foundation_profile::FoundationDistribution` klasyfikuje zadeklarowane cytowania
ramowe, raportuje nierozwiązane nazwy i sprawdza skończoną kolekcję znanych
niezgodności. W szczególności konflikt UIP/uniwalentności musi być
interpretowany w tym samym zakresie typu/uniwersum: UIP dla ograniczonej rodziny
zbiorów to coś innego niż stwierdzenie UIP dla wszystkich typów w uniwersum
uniwalentnym. Sama etykieta kategorii nie rozstrzyga tego rozróżnienia.

Noesis powinien utrzymywać środowiska teorii oddzielnie i czynić interpretacje
jawnymi. Dla translacji `T` z teorii `A` do teorii `B` zachowanie dowodów
wymaga uzasadnionego odwzorowania z każdego dopuszczonego wyprowadzenia
źródłowego `A ⊢ p : P` do wyprowadzenia docelowego `B ⊢ T(p) : T(P)`, wraz z
zapisaniem przetłumaczonych założeń. Wierność, konserwatywność i równoważność są
silniejszymi własnościami i wymagają własnych argumentów. Plik docelowy, który
wprowadza `T(P)` jako aksjomat, zapisał założenie, a nie przetransportował
swojego dowodu źródłowego.

[Eksport dowodów](./proof-export.md) oraz
[odtwarzanie w zewnętrznych asystentach dowodzenia](../architecture/external-prover-verification.md)
muszą zatem być klasyfikowane według artefaktu, który rzeczywiście sprawdzają:
szkielety zdań, wyprowadzenia formalne oraz warunkowe eksporty metateorii mają
różną siłę dowodową.

## Dyscyplina zasobów {#resource-discipline}

Natywne dopuszczanie certyfikatu sprawdza zakres wiązań podczas przejścia
strukturalnego. Zmienna poza zakresem wywołuje `unbound_variable` na etapie
`admission`, włączając wystąpienia w odrzucanych argumentach, polach typów
danych oraz gałęziach indukcji. Pomyślna walidacja zakresu nie implikuje
pomyślnego sprawdzenia typów.

Usługa dowodowa przyjmuje niezaufane artefakty. Limity powinny obejmować
dekodowanie, rozmiar i głębokość termu, konwersję, alokacje oraz zewnętrzny
proces. Licznik paliwa w jednej procedurze redukcji nie ogranicza całej
transakcji weryfikacji ani jej szczytowego zużycia pamięci RAM. Tam, gdzie
wybrany weryfikator nie zapewnia takich gwarancji, należy użyć izolacji
procesów oraz zewnętrznych limitów zasobów.

Zamierzony kontrakt jest monotoniczny względem materiału dowodowego:
wyczerpanie budżetu nie przyznaje nowych uprawnień logicznych. Usługa może
ponowić próbę z większym budżetem, zachowując zdanie i środowisko. Jej
potwierdzenie musi odróżniać ograniczoną próbę od ukończonego odrzucenia oraz
nie może zamieniać obciętej postaci normalnej w postać normalną uznaną za
dowiedzioną.

## Co umożliwia ta architektura {#what-this-architecture-makes-possible}

Użytecznym kierunkiem Verum jest wspólny, poddający się inspekcji interfejs
między kodem wykonywalnym, termami dowodowymi i zależnościami teorii. Dla
systemu Noesis wspiera to kilka konkretnych możliwości:

- **Ponowne wykorzystanie wiedzy świadome założeń:** zachowanie informacji,
  które wyniki pozostają dostępne przy zmianie podstawy logicznej, definicji
  lub zaimportowanego twierdzenia.
- **Sprawdzana praca międzyteoretyczna:** oddzielenie translacji słownictwa od
  interpretacji zachowujących dowody oraz zachowanie zobowiązań każdego pomostu.
- **Wielu producentów dowodów:** ludzie, taktyki, solvery oraz agenty
  kognitywne mogą proponować artefakty przez ten sam interfejs dopuszczania.
  Ich tożsamość nie zmienia wymogu dowodu.
- **Ograniczona, rewidowalna weryfikacja:** utrzymanie nieukończonej pracy w
  stanie umożliwiającym działanie, powtarzalność i odróżnienie od ustalonych
  twierdzeń.

Są to wymagania architektoniczne z testowalnymi interfejsami. Ukończenie
oznacza, że rzeczywisty adapter zachowuje te rozróżnienia podczas importu,
sprawdzania, składowania i odzyskiwania. Profil nie zakłada istnienia ogólnego
rozstrzygacza spójności, uniwersalnej podstawy logicznej ani automatycznej
translacji dowodów.
