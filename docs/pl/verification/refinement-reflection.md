---
sidebar_position: 2
title: Refleksja uściśleń
description: "Czyste funkcje stają się definicjami SMT, dzięki czemu uściślenia i twierdzenia mogą posługiwać się słownikiem, którego Twój program już używa."
locale: "pl"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/pl/docs/verification/refinement-reflection"
---

# Refleksja uściśleń {#refinement-reflection}

Predykaty uściślające i cele twierdzeń mogą wywoływać Twoje własne funkcje —
ale silnik weryfikacji wie, co wywołanie *znaczy*, tylko wtedy, gdy funkcja
została poddana **refleksji** do logiki SMT. Refleksja to sposób, w jaki Verum
rozszerza słownik uściśleń o predykaty, które program już definiuje.

Ta strona wyjaśnia, co podlega refleksji, w co zamienia się funkcja po
refleksji oraz gdzie przebiega granica refleksji.

## Szybki start {#quick-start}

Zdefiniuj czysty, bezkontekstowy predykat (`is_even`) i użyj go bezpośrednio
w warunku końcowym `@verify(formal)` (`where ensures is_even(result)`):

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## Problem {#the-problem}

Język uściśleń jest rozstrzygalny celowo: arytmetyka, wartości logiczne,
porównania. Dlatego `self.len() > 0` nie wymaga żadnych dodatkowych adnotacji.

Realistyczne niezmienniki potrzebują predykatów domenowych. Czy świadek jest
kompletny? Czy drzewo jest zrównoważone? Czy konfiguracja spełnia warunki
swoich warstw? To są Twoje predykaty; silnik weryfikacji ich nie zna, dopóki
nie zostaną mu przekazane.

To, *jak* są przekazane, ma znaczenie. Niepoddane refleksji `p(w)` dociera do
silnika weryfikacji jako nieprzezroczysta aplikacja bez aksjomatu definiującego:
cele wymieniające to wywołanie nie są ani prawdziwe, ani fałszywe, są
nieograniczone — co objawia się jako nieudowodniony cel nawet wtedy, gdy fakt
jest dostępny dosłownie jako hipoteza.

## Co podlega refleksji {#what-gets-reflected}

Refleksja jest automatyczna — nie trzeba pisać żadnego atrybutu. Każda funkcja
w module jest przedstawiana reflektorowi i otrzymuje aksjomat definiujący, gdy
jest:

- **Bez kontekstów** — nie deklaruje żadnych kontekstów (`using [...]`
  wyklucza funkcję; jej wynik może zależeć od wstrzykniętego stanu).
- **Sparametryzowana i z ciałem** — funkcje zeroargumentowe są stałymi, a nie
  rozwijanymi definicjami, a deklaracje bez ciała nie mają czego rozwijać.
- **Zwijalna do pojedynczego wyrażenia** — ciało jest jednym wyrażeniem albo
  blokiem kończącym się wyrażeniem wynikowym, którego instrukcje składają się
  z wiązań `let`, zwykłych przypisań `=` do zmiennych wprowadzonych lokalnie,
  strażników wczesnego powrotu (`if c { return e; }`) oraz pętli `while` o
  stałej liczbie iteracji (rozwijanych w ramach budżetów zwijania: 256
  instrukcji oraz budżetu liczby węzłów `VERUM_FOLD_TERM_BUDGET`, wynoszącego
  domyślnie 200 000 węzłów).
- **Wyrażalna** — zwinięte ciało tłumaczy się na poniższy fragment SMT-LIB.

Gdy funkcja zadeklarowana jako `pure` (i niebędąca `async`, generatorem,
`extern` ani `throws`) ma ciało, którego nie da się zwinąć lub przetłumaczyć —
na przykład pętlę z dynamicznym ograniczeniem albo nieobsługiwany operator —
refleksja emituje **deklarację nieprzezroczystą** `(declare-fun f (S…) R)` bez
aksjomatu definiującego. Zachowuje to kongruencję (`f(x) == f(x)`) i utrzymuje
poprawność celów wymieniających `f` bez ryzyka wprowadzenia niespójnego aksjomatu.
Funkcje nie-`pure`, zeroargumentowe, bez ciała lub przenoszące konteksty są
odrzucane całkowicie. Nigdy nie jest emitowany błędny aksjomat — translator
odmawia albo pozostawia symbol nieprzezroczystym, zamiast przybliżać.

```verum
// Poddana refleksji: pure, jedno wyrażenie, sparametryzowana.
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// Poddana refleksji: wiązania `let` zwijają się do ogona.
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// Poddana refleksji: strażniki wczesnego powrotu stają się zagnieżdżonymi `if … else`,
// czyli dokładnie tym, jak zapisuje się porównanie leksykograficzne.
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// Poddana refleksji: dostęp do pola na świadku rekordowym.
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// Poddana refleksji: agregat nad innymi funkcjami poddanymi refleksji.
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## Co wyraża translator {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` obejmuje:

| Verum | SMT-LIB |
|---|---|
| literały całkowite / logiczne / zmiennoprzecinkowe | `42`, `true`, `3.5` |
| parametry i zmienne | gołe symbole |
| `+ - * / %` | `+ - * div mod` |
| `& \| ^` na liczbach całkowitych | 64-bitowa konwersja w obie strony `int2bv` / `bv2nat` ze znakiem |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| `match k { K.A => …, K.B => … }` po wariantach zeroargumentowych | łańcuch `ite` od prawej do lewej strzeżony przez `(= k path_K.A)` |
| `match r { K.A(x) => … }` wiążący ładunek | strzeżone przez `(Verum!is!K!A r)`, z `x` związanym z `(Verum!payload!K!A!0 r)` |
| `let x = e; …` oraz zwykłe lokalne przypisanie `x = e;` | podstawiane w to, co następuje dalej |
| `if c { return t; } rest` | `(ite c t rest)` |
| pętla `while` o stałej liczbie iteracji | rozwijana przez stałe zwijanie warunku względem bieżących wiązań |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0` (dostęp pozycyjny krotki lub nowego typu) | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]` (indeksowanie) | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`, łącznie z łańcuchami | `(Verum!method!P!method p args…)` |
| `e as T` (rzutowanie rozszerzające) | tłumaczy `e` bezpośrednio |

Konstruktor przenoszący ładunek nie jest stałą, więc jego gałąź nie może
sprawdzać równości ze stałą. Otrzymuje on **dyskryminator** — predykat na
badanym wyrażeniu — a każda pozycja ładunku otrzymuje **projekcję**, wraz z
trzema faktami: jakiś konstruktor zachodzi, żadne dwa nie zachodzą
jednocześnie, a dyskryminator konstruktora zeroargumentowego jest dokładnie
równością z jego stałą. Ten ostatni fakt pozwala wyrażeniu `match` mieszającemu
oba rodzaje gałęzi pozostać spójnym ze sobą.

Wiersze dotyczące rekordu, dostępu pozycyjnego, indeksu i metody sprawiają, że
predykat na **świadku rekordowym**, **nowym typie** lub **odbiorcy protokołu**
w ogóle podlega refleksji. Obniżają się one do nieinterpretowanych symboli
projekcji nad sortem odbiorcy: silnik weryfikacji nie dowiaduje się niczego o
*wartości* pola, a jedynie to, że jeden odbiorca zawsze rzutuje się na jedną
wartość — co jest dokładnie tym, czego potrzebują ciało koniunkcji pól oraz
hipoteza dotycząca tego samego odbiorcy, aby się spotkać.

Wszystko poza tym fragmentem — pętle `while`, których liczba iteracji nie jest
stała, przypisania złożone (`+=`), zapisy do pól lub indeksów, destrukturyzujące
wzorce `let`, gałęzie `match` ze strażnikami, `if`, którego blok robi coś
więcej niż zwrócenie jednej wartości, lub ciało przekraczające budżety
zwijania — cofa się do deklaracji nieprzezroczystej (dla funkcji `pure`) albo
odmawia refleksji zamiast błędnego tłumaczenia. Uruchom z `VERUM_LOG=debug`,
aby zobaczyć, na którą bramkę trafiła funkcja:

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

Wiersze `let`, lokalnego przypisania i strażnika są podstawieniami do ciała,
któremu silnik weryfikacji następnie ufa, więc ich KOLEJNOŚĆ jest częścią
kontraktu: strażnik jest zwijany z wiązaniami zapisanymi przed nim i bez żadnego
z tych po nim, ponieważ wiązanie następujące po strażniku jest osiągane tylko
wtedy, gdy strażnik nie zadziałał — co stanowi dokładnie gałąź `else`, którą
ten strażnik się staje.

## Sorty {#sorts}

Sygnatura poddana refleksji musi nazywać te same sorty, których używa strona
celu, w przeciwnym razie obie strony emitują sprzeczne symbole, a silnik
weryfikacji traktuje je jako niepowiązane. Oba translatory odpowiadają więc z
jednego źródła prawdy:

| Typ Verum | Sort |
|---|---|
| `Int` i rodzina typów całkowitych | `Int` |
| rodzina `Float` | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | sort typu `T` — wszystkie trzy poziomy referencji przenoszą fakty swojego desygnatu |
| typy uściślające `T{ ... }` | sort typu `T` |
| rekord, wariant, nowy typ lub instancjacja generyczna (`Witness`, `Hash<32>`, `List<T>`) | `Verum!<Name>`, nieinterpretowany |
| stała wariantowa `K.A` | `Verum!K` — ten sam sort, który przenoszą jego parametry |
| własny goły parametr typu funkcji `T` w `fn f<T>(x: T)` | `Int` |
| dowolny inny nienazwany typ strukturalny | `Verum!<Tag>` — współdzielony znacznik kształtu z translatorem celu |

Typ deklarowany przez program jest nieprzezroczysty **pod własną nazwą**,
nigdy jako skalar. To rozróżnienie jest nośne konstrukcyjnie: podstawienie
`Int` za rekord zamienia projekcję w arytmetykę, która nic nie znaczy, a
silnik rozstrzygania może wówczas „udowodnić” o nim niepowiązane rzeczy.
Instancjacje generyczne, takie jak `Hash<32>` lub `List<Authority>`, dzielą
nieprzezroczysty sort swojego konstruktora bazowego (`Verum!Hash`, `Verum!List`),
dzięki czemu projekcje pól i metod rozwiązują się między instancjacjami.

Własny goły parametr typu funkcji (`T` w `fn ident<T>(x: T) -> T`) stanowi drugą
połowę: reprezentuje typ wywołującego, a nie typ nominalny zadeklarowany w
module, więc zarówno sygnatura poddana refleksji, jak i strona celu mapują go
na `Int`, aby obie strony zgadzały się w każdym miejscu wywołania.

Typy, które moduł MONTUJE (`mount`), liczą się jako zadeklarowane: kształty
pochodzą z każdego modułu wczytanego przez sprawdzenie, nie tylko z
weryfikowanego pliku.

## W co zamienia się funkcja poddana refleksji {#what-a-reflected-function-becomes}

Dwie linie na funkcję, plus wszelkie deklaracje, których potrzebuje jej ciało:

```smt2
; deklaracje, od których zależy ciało
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; sama funkcja
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

Deklaracje sortów są emitowane przed funkcjami, które z nich korzystają, a
identyczne deklaracje pochodzące z kilku funkcji są emitowane raz.
Nieprzezroczysta funkcja `pure` emituje wyłącznie swoją linię `(declare-fun …)`
oraz wymagane linie `(declare-sort …)`, bez aksjomatu `(assert (forall …))`.

## Bramka domknięcia {#the-closure-gate}

Ciało, które wymienia symbol nigdy niezadeklarowany w bloku, sprawia, że silnik
weryfikacji odrzuca **cały** blok — każdą refleksję w module, nie tylko tę
wadliwą. Rejestr domyka więc sam siebie względem swojego grafu wywołań: wpis,
którego ciało odwołuje się do czegoś ani niezadeklarowanego, ani niepoddanego
refleksji, jest odrzucany, iterując do punktu stałego, ponieważ odrzucenie
jednego wpisu może otworzyć wywołujących go.

Każde odrzucenie jest raportowane, nigdy ciche:

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

Odczytywanie tego ostrzeżenia jako „agregat nie podlega refleksji” to błędny
wniosek — wskazuje ono *liść*, który zawiódł. Spraw, by liść podlegał refleksji
(lub oznacz go jako `pure`, aby otrzymał deklarację nieprzezroczystą), a agregat
pójdzie za nim.

## Podgląd tego, co się wydarzyło {#seeing-what-happened}

Gdy cel nie chce się zamknąć, dowodziciel sam się tłumaczy:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

Ślad podaje nazwę taktyki, cel przed którym stanęła, sposób instancjonowania
lematu oraz — gdy unifikacja zawiedzie — obie strony niepowodzenia. Zob.
**[Uczciwość dowodów](/pl/docs/verification/proof-honesty)**, aby poznać
szerszą dyscyplinę, do której to należy.

## Granica refleksji {#current-boundary}

Refleksja jest **nierekurencyjna**: funkcja, której ciało wywołuje samą siebie,
nie jest rozwijana i nie ma kodowania rekurencyjnego sprawdzanego przez
`decreases`. Predykaty strukturalne na danych rekurencyjnych (zrównoważenie
drzewa, posortowanie listy typu cons) są dlatego formułowane jako metody
protokołu lub pola rekordu i rozważane poprzez ich projekcje, zamiast być
rozwijane.

Pętle o niestałej liczbie iteracji, gałęzie `match` ze strażnikami, złożone
przypisania, zapisy do pól lub indeksów oraz zawężające rzutowania całkowite
również znajdują się poza rozwijanym fragmentem. Tam, gdzie predykat ich
wymaga, pozostaw funkcję niepoddaną refleksji (lub nieprzezroczystą w ramach
`pure`) i sformułuj gwarantowane przez nią fakty jako jawne kontrakty
`requires` / `ensures` na funkcji lub twierdzeniu, które z niej korzysta.

## Powiązane {#related}

- **[Stopniowalna weryfikacja](/pl/docs/verification/gradual-verification)** —
  trzynaście strategii i miejsce warstwy SMT na drabinie.
- **[Trasowanie SMT](/pl/docs/verification/smt-routing)** — jak trasowanie
  weryfikacji dysponuje zobowiązaniem i dlaczego.
- **[Uczciwość dowodów](/pl/docs/verification/proof-honesty)** — co werdykt
  ma prawo twierdzić i jak musi wskazać, skąd pochodzi.
