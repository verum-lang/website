---
sidebar_position: 34
title: Prawa języka
description: "Reguły poprawności konstrukcji uniemożliwiające wyrażenie całych klas defektów — horyzont widoczności konstruktorów oraz jednoznaczność równości logicznych."
locale: "pl"
canonicalId: "language/language-laws"
canonicalSha256: "0f3ed8c6aa88bf0e"
slug: "/pl/docs/language/language-laws"
---

# Prawa języka {#language-laws}

Filozofia projektowa języka Verum zakłada, że najcenniejsze gwarancje
to te, których złamanie język czyni **niemożliwym do wyrażenia** — nie
wyłapywanym przez linter ani naprawianym przez kompilator, lecz po prostu
nieobecnym w języku. Niniejsza strona dokumentuje *prawa języka*
(language laws): reguły poprawności konstrukcji nałożone na gramatykę.
Żadne prawo nigdy nie zmienia priorytetu operatorów ani sposobu
parsowania — odrzuca jedynie programy, których znaczenie byłoby po cichu
zaskakujące.

Prawa wprowadzane są w trzech etapach: **warn** (domyślny — naruszenia
kompilują się z ostrzeżeniem diagnostycznym), **strict**
(`VERUM_LANGUAGE_LAWS=strict` — naruszenia są błędami), a docelowo tryb
ścisły jako domyślny z udokumentowaną furtką zgodności wstecznej.
Ustawienie `VERUM_LANGUAGE_LAWS=legacy` całkowicie je wycisza.

:::caution{title="Tryb jest wyłącznie zmienną środowiskową"}
Nie istnieje flaga `--language-laws`. Wywołanie
`verum check --language-laws=strict` kończy się komunikatem
`error: unexpected argument '--language-laws' found`; zmienna jest
odczytywana raz na proces, więc należy ustawić ją bezpośrednio przy
poleceniu:

```bash
VERUM_LANGUAGE_LAWS=strict verum check my_file.vr
```
:::

**Tryb ostrzeżeń oznacza, że program nadal się kompiluje, a wątpliwe
wiązanie nazwy nadal zachodzi.** Taki właśnie jest cel tego etapu i warto
to zobaczyć przed lekturą samych praw poniżej. Ten plik niczego nie
deklaruje, a mimo to wymienia konstruktor należący do typu z biblioteki
standardowej, którego nigdy nie importuje przez `mount`:

```verum
fn main() {
    let x = AdjointReversible;   // ERROR w trybie ścisłym: goły konstruktor spoza horyzontu mount
    print("built");
}
```

```
$ verum check probe.vr
warning<E430>: bare constructor 'AdjointReversible' resolves outside
               this file's mount horizon to 'Reversibility'

$ VERUM_LANGUAGE_LAWS=strict verum check probe.vr
error<E100>: unbound variable: AdjointReversible
error: compilation failed with 1 error
```

Warto zwrócić uwagę, co tryb ścisły robi, a czego nie robi: wycofuje on
rozwiązywanie nazw spoza horyzontu, więc nazwa nie ma już z czym się
związać, a odrzucenie przychodzi jako zwykły błąd **niezwiązanej
zmiennej** (`unbound variable`). Nie pojawia się jako `E430` i nie
zawiera żadnej z podpowiedzi tego prawa („zakwalifikuj albo zaimportuj
przez `mount`”). Gdy w trybie ścisłym trzeba zrozumieć, *dlaczego* nazwa
stała się niezwiązana, warto zajrzeć do komunikatu ostrzeżenia.

## Prawo 1 — Horyzont widoczności konstruktorów {#law-1-constructor-visibility-horizon}

Niekwalifikowany (goły) konstruktor wariantu jest legalny wyłącznie wtedy,
gdy typ sumaryczny będący jego właścicielem znajduje się w *horyzoncie
importów* (`mount` horizon) danego pliku:

* typ jest **zadeklarowany w tym samym pliku**, albo
* typ jest **wymieniony w jawnym `mount`** tego pliku (bezpośrednio lub
  na liście w nawiasach klamrowych — zaimportowanie nazwy wariantu
  wprowadza do horyzontu jego typ nadrzędny), albo
* typ jest jednym z trzech **nośników preludium**: `Maybe`, `Result`,
  `Ordering` — których konstruktory (`Some`, `None`, `Ok`, `Err`, `Less`,
  `Equal`, `Greater`) są wszędzie dostępne bez kwalifikacji.

Poza horyzontem konstruktor należy zapisać w postaci kwalifikowanej:
`Type.Variant`. Importy wieloznaczne (`mount m.*`) importują typy
i funkcje, ale **nie** rozszerzają horyzontu gołych konstruktorów.

```verum
mount core.database.sqlite.native.hooks_api.op.{UpdateOp, UoInsert};

fn ok() -> UpdateOp {
    UoInsert                    // w horyzoncie: zaimportowano jawnie
}

fn also_ok() -> core.database.sqlite.native.hooks_api.op.UpdateOp {
    UpdateOp.UoInsert           // kwalifikowany: zawsze legalny
}

fn flagged() -> SomeOtherEnum {
    StrayCase                   // E430: goły konstruktor poza horyzontem
                                // importów swojego typu — zapisz
                                // `SomeOtherEnum.StrayCase` albo użyj `mount`.
                                // OSTRZEŻENIE na etapie domyślnym: ta
                                // funkcja się kompiluje, a `StrayCase`
                                // wiąże się z typem wybranym przez
                                // mechanizm rozwiązywania właściciela.
                                // Błąd tylko przy `VERUM_LANGUAGE_LAWS=strict`.
}
```

### Dlaczego {#why}

Dwa różne moduły biblioteczne mogą całkiem zasadnie używać tych samych
nazw wariantów (`UoInsert` jako operacja haka aktualizacji *oraz* jako
zdarzenie audytu; kilkanaście typów definiujących wariant `IoError`).
Bez reguły horyzontu rozwiązywanie gołego konstruktora wymagałoby
globalnych heurystyk rozstrzygania remisów — a każda heurystyka czasem
wybiera niewłaściwego właściciela *po cichu*, tworząc wartość złego typu
lub ze złym znacznikiem. Horyzont sprawia, że właściciel jest **lokalnym,
deterministycznym faktem pliku**: albo dokładnie jeden zaimportowany typ
deklaruje daną nazwę, albo program wskazuje ją jawnie.

Diagnostyka: `E430` (poza horyzontem, z podpowiedzią wymieniającą
kandydujących właścicieli) oraz `E431` (dwa typy w horyzoncie deklarują
ten sam konstruktor — zakwalifikuj, aby rozstrzygnąć niejednoznaczność).

```verum
public type A is Pending | Done;
public type B is Pending | Failed;

let x = Pending;      // E431: goły konstruktor 'Pending' jest niejednoznaczny między widocznymi właścicielami A, B
let y = A.Pending;    // jawna kwalifikacja: jednoznaczna
```

Błąd `E431` jest emitowany niezależnie od kolejności deklaracji —
zamiana `A` i `B` miejscami daje ten sam komunikat niejednoznaczności
zamiast cichego wyboru jednego właściciela. W domyślnym etapie **warn**
sprawdzanie typów zgłasza `E431`, a obniżanie do kodu bajtowego nadal
odrzuca nierozwiązany niejednoznaczny konstruktor; w trybie
`VERUM_LANGUAGE_LAWS=strict` `E431` jest twardym błędem. Podanie
oczekiwanego typu właściciela (np. przez parametr funkcji lub adnotację
typu zwracanego) albo zakwalifikowanie konstruktora (`A.Pending`)
rozwiązuje problem jednoznacznie.

## Prawo 2 — Jednoznaczność równości logicznych {#law-2-boolean-equality-clarity}

Wewnątrz gołego łańcucha `&&` / `||` operator `==` lub `!=`, którego
**oba operandy mają typ `Bool`**, musi zostać ujęty w nawiasy, jeśli
sąsiedni człon koniunkcji lub alternatywy również jest atomem logicznym:

```verum
fn law(a: Bool) -> Bool
    ensures (a && a) == a       // jawnie: w porządku
{
    a
}

fn vacuous(a: Bool) -> Bool
    ensures a && a == a         // E432: parsuje się jako `a && (a == a)`,
                                // co upraszcza się do `a` — przy operandach Bool
                                // OBIE interpretacje przechodzą sprawdzanie typów,
                                // więc błędne parsowanie pozostaje niezauważone
{
    a
}
```

Zwykłe porównania pozostają nienaruszone — zapisy `x == a || x == b`
oraz `n >= 0 && flag == true` działają dokładnie tak jak dotychczas.

### Dlaczego {#why-1}

Operator `==` wiąże w Verum silniej niż `&&`, podobnie jak w większości
języków, i to się nie zmieni — zmiana priorytetu po cichu zmieniłaby
sposób parsowania istniejących programów, co stanowi zagrożenie
migracyjne gorsze od jakiegokolwiek błędu kompilacji. Problem jest
węższy: gdy operandy są logiczne, *obie* interpretacje przechodzą
kontrolę typów, więc nic nie sygnalizuje, że program znaczy coś innego,
niż sugeruje zapis. W klauzulach `requires`/`ensures` jest to najgorszy
możliwy tryb awarii — błędnie zapisane prawo logiczne może stać się
tautologią i *dowieść się w sposób pusty (vacuously)*. To prawo zamienia
taką cichą rozbieżność w błąd `E432`, który wypisuje rzeczywiste drzewo
parsowania obok obu wersji z nawiasami.

## Prawo 3 — Wiązanie nieodrzucalne {#law-3-irrefutable-binding}

Trzy pozycje wiążą dokładnie raz z dokładnie jedną wartością, więc użyty
w nich wzorzec musi dopasować się za każdym razem: **parametr funkcji**
(dopasowywany do wszystkiego, co przekaże wywołujący), zwykłe **`let`**
oraz klauzula **`let` w wyrażeniu składanym (comprehension)** (wiązana
raz na wiersz).

```verum
let n = 5;
let 7 = n;                       // E429: literał pasuje do jednej wartości spośród wielu
let 1..=9 = n;                   // E429: zakres — ten sam zarzut
let 1 | 2 = n;                   // E429: alternatywa może zawieść

set{ y for x in xs let 7 = x }   // E429: klauzula wiąże raz na wiersz
```

Przypadek odrzucalny (refutable) ma własną konstrukcję —
`let … else { … }` — a wyrażenie składane filtruje klauzulą `if`,
*zanim* dokona wiązania:

```verum
let Maybe.Some(x) = v else { return; };

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)
     let pair = email.split_once(&"@").unwrap() }
```

### Dlaczego {#why-2}

Wzorzec, który się nie dopasuje, nie wiąże niczego, a nic o tym nie
informuje. W pozycji parametru niesprawdzane dopasowanie, takie jak
`fn handle(Event.Keypress(code): Event)` wywołane z argumentem
`Event.Click(999)`, ujawniłoby surowy uchwyt wariantu jako `Int` zamiast
poprawnego ładunku. W wyrażeniu składanym odrzucalna klauzula `let`
obniża się do bezwarunkowego wiązania bez testu dopasowania, pozostawiając
wiązaną zmienną z niesprawdzonym gniazdem ładunku, którego pierwszy odczyt
pola dereferencjuje nieprawidłowy adres.

W przeciwieństwie do praw 1 i 2 to prawo nie jest wprowadzane etapami —
`E429` jest błędem we wszystkich trzech pozycjach, bez trybu ostrzeżeń,
ponieważ nie istnieje żadna interpretacja, przy której taki program
mógłby działać poprawnie.

:::caution{title="Kwalifikowane a niekwalifikowane wzorce wariantów"}
Kwalifikowane wzorce wariantów, takie jak `let Maybe.Some(x) = v;` bez
gałęzi `else`, są odrzucane z błędem `error<E429>` we wszystkich trzech
pozycjach nieodrzucalnych (`let`, parametry funkcji oraz klauzule `let`
w wyrażeniach składanych). Gołe, niekwalifikowane wzorce wariantów,
takie jak `let Some(x) = v;`, nie są jeszcze sprawdzane składniowo,
ponieważ rozstrzygnięcie odrzucalności bez kwalifikatora wymaga
rozwiązanych informacji o typie. Zawsze pisz
`let Type.Variant(...) = v else { ... };`, gdy analizowany typ ma więcej
niż jeden wariant.
:::

## Współdziałanie z weryfikacją {#interaction-with-verification}

Prawa 1 i 2 istnieją przede wszystkim na potrzeby powierzchni dowodowej.
Pusta (vacuous) klauzula `ensures` jest gorsza niż klauzula zawodząca;
konstruktor związany z niewłaściwym właścicielem formułuje zobowiązanie
dotyczące niewłaściwego typu. Weryfikując kod z `@verify(thorough)` lub
profilem `research`, uruchamiaj kompilator z `VERUM_LANGUAGE_LAWS=strict`,
aby naruszenia horyzontu konstruktorów oraz równości logicznych były
odrzucane jako twarde błędy. Prawo 3 nie potrzebuje etapowania — wiązanie,
do którego nie doszło, nie może nieść zobowiązania dowodowego dotyczącego
własnej wartości.
