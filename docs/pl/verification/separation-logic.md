---
sidebar_position: 10
title: "Logika separacji"
description: "Dokładna własność sterty, obsługiwane asercje separacji oraz granica między wynikaniem SMT a weryfikacją programu."
slug: "/pl/docs/verification/separation-logic"
locale: "pl"
canonicalId: "verification/separation-logic"
canonicalSha256: "e8338af9d44f4fb7"
---

# Logika separacji {#separation-logic}

Logika separacji opisuje, co program posiada na własność w pamięci. Asercja
wskazania (`points-to`) posiada jedną komórkę; koniunkcja rozłączna łączy
asercje nad rozłącznymi komórkami. Umożliwia to rozumowanie lokalne: operacja
może zachować niepowiązany region bez opisywania każdej komórki w tym regionie.

Koder separacji SMT w Verum sprawdza implikacje między asercjami sterty. Sam z
siebie nie weryfikuje wykonania ciała funkcji ani nie tworzy dowodu
sprawdzonego przez jądro. To rozróżnienie ma znaczenie przy wyborze świadectwa
wymaganego dla roszczenia o bezpieczeństwo pamięci.

## Szybki start {#quick-start}

Mutuj rozłączne pola wyłącznie przez pojedynczą referencję `&mut` (`swap_slots`)
bez jakichkolwiek konfliktów aliasingu:

```verum
type SlotPair is { left: Int, right: Int };

fn swap_slots(p: &mut SlotPair) {
    let tmp = p.left;
    p.left = p.right;
    p.right = tmp;
}

fn main() {
    let mut pair = SlotPair { left: 10, right: 20 };
    swap_slots(&mut pair);
    assert_eq(pair.left, 20);
    assert_eq(pair.right, 10);
    print(f"separation ok: ({pair.left}, {pair.right})");
}
```

## Zależność od biblioteki standardowej i warstw weryfikacji {#relationship-to-stdlib}

| Warstwa | Lokalizacja | Co zapewnia |
|---|---|---|
| Algebraiczny model logiki separacji | [`core.logic.separation`](/pl/docs/stdlib/logic) | Czyste typy danych Verum (`HeapPredicate`, koniunkcja rozłączna, model reguły ramowej) dla narzędzi użytkownika i testów |
| Koder wynikania SMT (ta strona) | `verum_smt::separation_logic::SepLogicEncoder` | Zautomatyzowane sprawdzenia solvera (`Valid` / `Invalid` / `Unknown`) nad asercjami `PartialHeap` |
| Trójki sterty na poziomie programu | `verum_verification::separation_logic::verify_triple` | Sprawdzanie pojedynczych jawnych poleceń sterty nad tą samą algebrą przestrzenną |
| Zaufana akceptacja dowodu | `verum_kernel` | Niezależna ponowna weryfikacja przez jądro wymagana dla certyfikowanych roszczeń dowodowych |

## Asercje sterty {#heap-assertions}

Backendem wynikania jest `verum_smt::separation_logic::SepLogicEncoder`.
Jego operacje przestrzenne korzystają ze współdzielonej algebry
`verum_smt::partial_heap::PartialHeap`. Reprezentuje ona stertę częściową za
pomocą tablicy wartości oraz logicznej mapy alokacji, obu indeksowanych
64-bitowymi adresami. Wartościami są 64-bitowe słowa. Do sterty należą
wyłącznie zaalokowane komórki.

Poniższa notacja opisuje logikę, a nie wykonywalną składnię Verum.

| Asercja | Znaczenie |
|---------|-----------|
| `emp` | Posiadana dziedzina jest pusta. |
| `x ↦ v` | Posiadana dziedzina zawiera dokładnie `x`, którego wartością jest `v`. |
| `P ∗ Q` | Cała posiadana dziedzina dzieli się na dwie rozłączne części spełniające `P` i `Q`. |
| `P ∧ Q`, `P ∨ Q` | Zwykła koniunkcja lub alternatywa na tej samej stercie. |
| `pure(b)` | Zdanie logiczne niezależne od własności sterty. Nie wymaga pustej sterty. |
| `∃x. P`, `∀x. P` | Kwantyfikacja po wartościach słów, z wiązaniem leksykalnym i przesłanianiem. |
| `P −∗ Q` | Każde rozłączne rozszerzenie spełniające `P` sprawia, że połączona sterta spełnia `Q`. |
| Nazwany predykat | Nieprzezroczysta relacja jego nazwy, wszystkich argumentów oraz posiadanej sterty. Nie może badać nieposiadanych wartości. |

Na przykład `x ↦ a ∗ y ↦ b` wymaga różnych adresów i posiada dokładnie dwie
komórki. Nie implikuje `x ↦ a`: taka konkluzja odrzuciłaby drugą posiadaną
komórkę. Natomiast `P ∗ emp` oraz `emp ∗ P` mają takie samo znaczenie jak `P`.
Świadkowie podziału są lokalni dla każdej asercji, włączając asercje w
konkluzji.

Powtarzające się zmienne wolne zachowują swoją tożsamość w całym zobowiązaniu.
Zmienne związane przesłaniają zmienną zewnętrzną wyłącznie w ciele swojego
kwantyfikatora. Nazwane predykaty nie mają niejawnej definicji: założenie
jednego predykatu nie ustanawia innej nazwy, innych argumentów ani konkretnego
kształtu.

## Wyrażenia skalarne i nieobsługiwane układy {#scalar-expressions-and-unsupported-layouts}

Koder akceptuje logikę boolowską, równość słów i porównania ze znakiem oraz
dodawanie, odejmowanie, mnożenie i negację słów. Arytmetyka działa modulo
64-bitowy rozmiar słowa. Literały całkowite muszą mieścić się w zakresie
64-bitowym ze znakiem i być bez przyrostka albo mieć jawny przyrostek `i64`.
Inne szerokości, przyrostki bez znaku, przyrostki jednostkowe, dowolne
wywołania oraz nieobsługiwane formy wyrażeń powodują błąd kodowania. Zmienna nie
może być jednocześnie wartością logiczną i słowem w tym samym zobowiązaniu. Jest
to semantyka kodera, a nie gwarancja tłumaczenia dla dowolnych typów
źródłowych ani arytmetyki ze sprawdzaniem przepełnienia.

Przypadek bazowy pustego segmentu listy wymaga równych punktów końcowych i
pustej sterty. Niepuste segmenty list, drzewa, bloki oraz segmenty tablic nie
mają w tym koderze dokładnej definicji układu ani dziedziny i są odrzucane.
Zwiększenie budżetu rozwijania nie dostarcza tej brakującej definicji.
Osiągnięcie limitu pracy nigdy nie zastępuje niedokończonej asercji przez `true`.

## Wyniki i świadectwa {#results-and-evidence}

`verify_entailment` pyta, czy poprzednik i zanegowana konkluzja mogą zachodzić
jednocześnie:

| Wynik | Interpretacja |
|-------|---------------|
| `Valid` | Solwer uznał zakodowany warunek kontrprzykładu za niespełnialny. |
| `Invalid` | Solwer znalazł kontrprzykład dla zakodowanej implikacji. |
| `Unknown` | Solwer nie zdołał rozstrzygnąć, w tym z powodu przekroczenia czasu lub niepełnej obsługi teorii. |
| Błąd kodowania | Asercja używa semantyki, której koder nie potrafi reprezentować. |

Jawne API interpretacji AST w `verum_smt::separation_recognizer` mapuje błędy
kodowania na `Unknown`. Nie rozwiązuje ono deklaracji źródłowych. Wynik solwera
jest świadectwem dotyczącym zakodowanych asercji. Certyfikacja jądra wymaga
ponadto dowodu tego samego zdania, który sprawdza jądro.

## Jawne polecenia sterty {#explicit-heap-commands}

Rustowe API kompatybilności `verum_verification::separation_logic::verify_triple`
oraz jego diagnostyczny wariant oparty na solwerze sprawdzają pojedyncze jawne
polecenie sterty z tą samą algebrą przestrzenną. Ten frontend używa
matematycznych liczb całkowitych jako adresów i wartości. Nie zamienia ich po
cichu na zawijające się słowa maszynowe ani nie ustanawia odpowiedniości z
dowolnym ciałem funkcji Verum.

Zapis aktualizuje adresowaną wartość i zachowuje pozostałe komórki. Odczyt
przypisuje wybraną wartość do miejsca docelowego po wyliczeniu adresu;
zwolnienie usuwa tę komórkę z posiadanej dziedziny. Każda operacja musi
ustanowić własność, nawet gdy warunek końcowy to `true`. Alokacja wymaga
dostępnego adresu, zachowuje zajęte komórki i sprawdza warunek końcowy dla
każdego świeżego wyboru. Wyczerpanie pamięci nie może sprawić, by zobowiązanie
przeszło pusto.

Obsługiwane termy skalarne to literały całkowite i zmienne, dodawanie,
odejmowanie, mnożenie, negacja, wartość bezwzględna oraz wyrażenia warunkowe
nad obsługiwanymi porównaniami liczb całkowitych. Kwantyfikatory przestrzenne
wiążą liczby całkowite leksykalnie. Pola wymagają zadeklarowanego układu;
strukturalne i boolowskie wartości sterty wymagają jawnej reprezentacji. API
odrzuca te brakujące interpretacje oraz nieobsługiwane czyste formuły.
Niepewność solwera pozostaje błędem. Starsze funkcje pomocnicze generowania
formuł symbolicznych nie są objęte tą ścieżką weryfikacji poleceń.

## Integracja ze źródłem i rozumowanie lokalne {#source-integration-and-local-reasoning}

Twierdzenia źródłowe i ogólne tłumaczenie SMT zachowują wywołania funkcji w ich
zadeklarowanej postaci. Nazwy takie jak `emp` i `points_to` nie nadają żadnego
szczególnego autorytetu logicznego. Weryfikator twierdzeń sprawdza rzeczywiste
zdanie i jego ciało dowodu; pasujące warunki wstępne i końcowe nie mogą
zastąpić tego zdania ani obejść zawodzącej taktyki.

Kompilator zwraca `ProofSummary` zawierające elaborowany cel, początkowe
hipotezy i rodzaj świadectwa: założenie, rozstrzygnięcie taktyką albo jawne
dopuszczenie. Te metadane nie są certyfikatem jądra. Elaboracja predykatów
przestrzennych powiązana z deklaracjami oraz specyficzny dla separacji łańcuch
dowodu od źródła do jądra nie są jeszcze zaimplementowane. Używaj jawnego API
asercji SMT wyłącznie z jego udokumentowaną interpretacją.

Nośniki `HeapPredicate` i `HoareTriple` w `core/logic/separation.vr` oraz
`verum_kernel::separation_logic` opisują asercje i trójki. Ich istnienie nie
ustanawia bezstratnej elaboracji ładunków tekstowych, weryfikacji ciał ani
odtwarzania dowodów. Nieprzezroczysty tekst nie jest wykonywalnym modelem
sterty.

Reguła ramki zachowuje niepowiązany region sterty, gdy operacja nie może go
zmodyfikować. Zastosowanie tej reguły do rzeczywistych programów wymaga pełnych
śladów własności oraz faktycznych dostępów do pamięci przez operację. Istniejące
funkcje pomocnicze śladów nie ustanawiają tego jeszcze dla dowolnych układów ani
nazwanych predykatów. Z opisanego tu podstawowego wsparcia wynikania nie
należy zakładać ogólnego automatycznego ramkowania ani dowodów regionów tablic.

W przypadku zwykłych kontraktów programowych zacznij od [Kontraktów](./contracts.md).
Aby poznać świadectwa dowodowe i ich granicę zaufania, zobacz [Zaufane jądro](./trusted-kernel.md).
