---
sidebar_position: 11
title: Katalog taktyk
description: "Dokumentacja Verum: Katalog taktyk."
locale: "pl"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/pl/docs/tooling/tactic-catalogue"
---

# `verum tactic` — Przemysłowy katalog kombinatorów taktyk {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

Ta strona stanowi kompletną dokumentację referencyjną systemu taktyk
Verum — napisaną z myślą o programiście, który nigdy wcześniej nie
udowodnił żadnego twierdzenia. Zaczynamy od podstaw (czym *jest*
taktyka? dlaczego są nam potrzebne?), budujemy model myślowy stosu
celów, a dopiero potem przechodzimy do 15 kanonicznych kombinatorów
i ich praw algebraicznych.

Po lekturze będziesz wiedzieć:

- Czym jest cel dowodowy i jak Verum go reprezentuje.
- Dlaczego dowody buduje się po jednej taktyce naraz, przy czym jądro
  dowodzenia sprawdza każdy krok.
- Jakie 15 kanonicznych kombinatorów składa się na dowolny dowód w Verum.
- Jakie 12 praw algebraicznych wykorzystuje uproszczacz dowodów do
  kanonizacji wyrażeń taktycznych.
- W jaki sposób `verum tactic list / explain / laws` udostępnia ten
  katalog programowo.

Jeśli znasz już Coq / Lean / Isabelle, przejdź od razu do sekcji
**[15 kanonicznych kombinatorów](#the-15-canonical-combinators)**.
Jeśli nigdy nie pisałeś dowodu, zacznij tutaj.

---

## Szybki start {#quick-start}

Rozstrzygnij dwa twierdzenia o tożsamościach algebraicznych za pomocą `proof by auto`
w tym samym module co uruchamialna funkcja `fn main()`:

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## Czym jest taktyka? {#what-is-a-tactic}

**Twierdzenie** to teza: „dla każdej liczby całkowitej `x`, jeśli
`x > 0`, to `succ(x) > 0`”. **Dowód** to konstrukcja uzasadniająca tę
tezę.

W języku programowania bez wsparcia dla dowodów teza jest jedynie
komentarzem. W Verum zapisujesz twierdzenie obok jego dowodu, a **jądro**
— niewielki, zaufany rdzeń Verum — akceptuje dowód wyłącznie wtedy,
gdy każdy krok wnioskowania jest poprawny. Gdy jądro zaakceptuje dowód,
twierdzenie staje się częścią korpusu na zawsze i żadna przyszła zmiana
nie zdoła go podważyć.

Ale jak *zbudować* ten dowód? Mógłbyś napisać ręcznie cały term
dowodowy — każde wiązanie zmiennej, każde podniesienie typu, każde
wywołanie reguły jądra. Dla jednowierszowego twierdzenia da się to
zrobić; w prawdziwym korpusie jest to niewykonalne. Typowe twierdzenie
w Verum generuje pod spodem dziesiątki zastosowań reguł jądra.

**Taktyka** to krótka instrukcja mówiąca: „wykonaj ten krok dowodowy na
bieżącym celu”. Przykłady:

- `intro` — „jeśli celem jest `forall x. P(x)`, wprowadź `x` i
  zredukuj cel do `P(x)`”.
- `apply succ_pos` — „lemat `succ_pos` dowodzi czegoś, czego konkluzja
  pasuje do mojego celu; użyj go”.
- `auto` — „wypróbuj standardową automatyzację: upraszczanie,
  zwrotność, procedury decyzyjne itd.”

Dowody zapisujesz jako **sekwencje taktyk**. Jądro przechodzi każdą
taktykę, weryfikuje jej efekt i albo ją akceptuje (cel zostaje
zamknięty), albo odrzuca (błąd informuje, co poszło nie tak). Nigdy nie
konstruujesz termów jądra bezpośrednio — taktyki robią to za Ciebie.

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // wprowadź x oraz hipotezę x > 0
        apply add_pos_pos        // succ(x) = x + 1; oba składniki dodatnie
        auto                     // zamknij wszelkie pozostałe trywialne cele
    };
```

Trzy taktyki → twierdzenie zaakceptowane przez jądro. Ani śladu
surowych termów dowodowych.

---

## Model stosu celów {#the-goal-stack-model}

Gdy jądro rozpoczyna sprawdzanie dowodu, przedstawia Ci jeden **cel**:
twierdzenie, które próbujesz udowodnić (klauzula `ensures` połączona z
kontekstem lokalnym — zmiennymi, hipotezami i lematami w zasięgu).

Każda taktyka robi jedną z trzech rzeczy:

1. **Zamyka cel** — jądro oznacza dowód tego celu jako ukończony.
   Brak dalszej pracy.
2. **Zastępuje cel mniejszym celem** — np. `intro` dla `P -> Q`
   redukuje cel do `Q` (przenosząc `P` do kontekstu hipotez).
3. **Dzieli cel na wiele celów** — np. `split` dla `A ∧ B` wytwarza
   dwa cele: `A` oraz `B`. Każdy musi zostać zamknięty osobno.

Zatem w dowolnym momencie stan Twojego dowodu jest **stosem otwartych
celów**. Ciało dowodu musi zakończyć się z pustym stosem. Jeśli taktyka
zamknie jeden z trzech celów, zostają Ci dwa; kolejna taktyka działa na
wierzchołku stosu.

To stanowi fundament poniższych **kombinatorów skupienia**
(`all_goals`, `index_focus`, `named_focus`, `per_goal_split`):
pozwalają one kierować uwagę na wybrane miejsca stosu otwartych celów,
a nie wyłącznie na jego wierzchołek.

---

## Co oznacza „sprawdzone przez jądro”? {#what-does-kernel-checked-mean}

Verum przestrzega **zasady LCF**: tylko niewielki rdzeń (jądro
dowodzenia) jest zaufany w zakresie konstruowania termów dowodowych.
Każda taktyka, niezależnie od tego, jak jest sprytna, ostatecznie
emituje zastosowanie reguły jądra, które jądro sprawdza. Jeśli jądro
je odrzuci, taktyka zawodzi — nie ma możliwości zatwierdzenia
fałszywego dowodu.

Oznacza to, że:

- Błędna taktyka zdefiniowana przez użytkownika może głośno zawieść,
  ale nie może wyprodukować fałszywego twierdzenia.
- Krok dowodowy wygenerowany przez LLM (zobacz **[Protokół taktyk
  LLM](/pl/docs/tooling/llm-tactic)**) jest ponownie sprawdzany przez
  jądro; halucynacje LLM nie mogą skazić korpusu.
- Źle skonfigurowana automatyzacja (`auto` zwracające błędny term) jest
  wyłapywana na granicy, a nie po zatwierdzeniu dowodu.

Jądro jest małe (stały zbiór reguł wnioskowania — 17 reguł typowania i
konwersji w przenośnym natywnym `proof_checker`, 25 audytowanych reguł
udostępnianych przez `verum audit --kernel-rules` oraz 38 typowanych wariantów
w `verum_kernel::proof_tree::KernelRule`; zobacz
**[Zaufane jądro](/pl/docs/verification/trusted-kernel)**). Wszystko, o czym
czytasz na tej stronie, znajduje się **poza** jądrem: taktyki, kombinatory,
uproszczacze, przeszukiwanie dowodów. Jądro nie obchodzi, która taktyka
wyprodukowała term; sprawdza jedynie, czy term jest poprawnie uformowany.
Ta separacja sprawia, że granica zaufania Verum jest szczelna.

---

## Dlaczego kombinatory? {#why-combinators}

Niewielki zbiór taktyk obsługuje pojedyncze cele, lecz musisz je
komponować: „zrób to, potem tamto”; „spróbuj tego, w razie porażki
przejdź do tamtego”; „powtarzaj to, aż cel przestanie się zmieniać”;
„wykonaj to na każdym pozostałym celu”. Takie złożenia to właśnie
**kombinatory**.

Verum dostarcza dokładnie 15 kanonicznych kombinatorów, ponieważ
pokrywają one każdy wzorzec kompozycji bez nakładania się i bez luk:

| Potrzeba | Kombinator |
|---|---|
| wykonaj dwie taktyki po kolei | `seq` (`a ; b`) |
| spróbuj `a`; jeśli zawiedzie, spróbuj `b` | `orelse` (`a \|\| b`) |
| wypróbuj kilka alternatyw, zachowaj pierwszą działającą | `first_of` (`first { … }`) |
| uruchamiaj taktykę aż do punktu stałego | `repeat` |
| to samo, ale ograniczone liczbą powtórzeń | `repeat_n` |
| spróbuj taktyki; nie rób nic, jeśli zawiedzie | `try` |
| zobowiąż się do pełnego zamknięcia celu | `solve` |
| taktyka, która zawsze kończy się sukcesem, nic nie robiąc | `skip` |
| taktyka, która zawsze kończy się niepowodzeniem | `fail` |
| wykonaj taktykę na każdym otwartym celu | `all_goals` |
| skup się na i-tym otwartym celu | `index_focus` |
| skup się na celu według etykiety | `named_focus` |
| rozdziel gałęzie jeden-do-jednego na otwarte cele | `per_goal_split` |
| wprowadź pośredni fakt w stylu w przód (forward) | `have` |
| zastosuj lemat z jawnymi argumentami | `apply_with` |

Razem tworzą małą, kompletną algebrę. Uproszczacz dowodów używa
poniższych praw algebraicznych do kanonizacji wyrażeń taktycznych,
zanim zobaczy je jądro — `skip ; t` staje się `t`, `(t || u) || v`
staje się `t || (u || v)` itd.

---

## Kompletny przykład od początku do końca {#end-to-end-worked-example}

Udowodnijmy twierdzenie od zera, używając wyłącznie kanonicznych
kombinatorów.

Teza: **dla każdej liczby całkowitej x, jeśli x jest dodatnie, to x + 1
jest również dodatnie**.

```verum
mount core.proof.tactics.*;          // wprowadź standardowe taktyki do zasięgu

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // Krok 1: wprowadź hipotezę `x > 0` do kontekstu lokalnego
        // jako nazwaną hipotezę `h`.
        intro h

        // Krok 2: przepisz cel za pomocą prostej arytmetyki.
        // `linarith` to procedura decyzyjna dla arytmetyki liniowej
        // na liczbach całkowitych — widzi `h : x > 0` i dowodzi
        // `x + 1 > 0`.
        linarith
    };
```

Dwie taktyki. Jądro przez nie przechodzi:

- `intro h` — widzi `forall x. x > 0 -> x + 1 > 0` (cel po elaboracji);
  wprowadza `x` i wiąże `x > 0` jako `h`; nowy cel: `x + 1 > 0`.
- `linarith` — widzi cel `x + 1 > 0` z `h : x > 0` w zasięgu; uruchamia
  procedurę decyzyjną arytmetyki liniowej; produkuje zamknięty dowód;
  stos celów jest teraz pusty.

Dowód ukończony. Jądro emituje certyfikat, skrót domknięcia zostaje
zapisany (zobacz **[Pamięć przyrostowa](/pl/docs/tooling/incremental-cache)**),
a twierdzenie staje się trwałym elementem korpusu.

Jeśli napiszesz błędną taktykę — powiedzmy `apply some_nonsense_lemma` —
jądro wygeneruje ustrukturyzowane odrzucenie wskazujące, który krok
zawiódł i dlaczego. Zobacz **[Naprawa dowodów](/pl/docs/tooling/proof-repair)**,
aby poznać silnik ustrukturyzowanych sugestii, który zamienia takie
odrzucenia w praktyczne poprawki.

---

## 15 kanonicznych kombinatorów {#the-15-canonical-combinators}

Katalog jest **jedynym źródłem prawdy** dla systemu taktyk Verum.
Autouzupełnianie w IDE, generator dokumentacji, uproszczacz dowodów
oraz utrwalanie kształtów w CI czytają z niego. Podpolecenie
`verum tactic` udostępnia katalog programowo.

### Kategorie {#categories}

15 kombinatorów dzieli się na 5 kategorii pojęciowych:

| Kategoria | Elementy | Rola |
|---|---|---|
| **identity** | `skip`, `fail` | Elementy neutralne dla `seq` / `orelse` (neutralność algebraiczna). |
| **composition** | `seq`, `orelse`, `first_of` | Łączą wiele taktyk w jedną. |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | Sterują przepływem ewaluacji (pętle, miękkie niepowodzenie, strażnik całkowitego zamknięcia). |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | Kierują uwagę na wybrane miejsca stosu otwartych celów. |
| **forward** | `have`, `apply_with` | Wnioskowanie w przód w stylu Lean / SSReflect. |

`verum tactic list --category <C>` filtruje według kategorii;
`verum tactic explain <name>` wyświetla pełną dokumentację pojedynczego
kombinatora.

### Kategoria identity {#identity}

#### `skip` {#skip}

Taktyka tożsamościowa. Zawsze kończy się sukcesem, pozostawiając stan
dowodu bez zmian. Element neutralny dla `seq`: `skip ; t ≡ t ≡ t ; skip`.

Nigdy nie napisałbyś `skip` samodzielnie, ale jest kluczowa w
kombinatorach warunkowych:

```verum
if has_hypothesis(h) { intro } else { skip }
```

Jeśli `h` jest w zasięgu, wykonuje się `intro`; w przeciwnym razie
instrukcja warunkowa zapada się do operacji pustej.

#### `fail` {#fail}

Taktyka zawsze kończąca się niepowodzeniem. Element neutralny dla
`orelse`: `fail || t ≡ t`. Wymusza na użytkowniku podanie gałęzi
kończącej się sukcesem w łańcuchach, gdzie przejście dalej i „nie
robienie niczego” byłoby błędem:

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      MUSI zamknąć cel; brak gałęzi awaryjnej.
```

### Kategoria composition {#composition}

#### `seq` (`t1 ; t2`) {#seq-t1-t2}

Kompozycja sekwencyjna: wykonaj `t1`, a następnie wykonaj `t2` na każdym
wynikowym podcelu. Łączna; uproszczacz kanonizuje ją do łączności
prawostronnej.

```verum
intro ; split ; auto
```

Uruchamia `intro`, następnie na każdym otwartym celu uruchamia `split`,
a potem na każdym wynikowym celu uruchamia `auto`.

#### `orelse` (`t1 || t2`) {#orelse-t1-t2}

Wybór: spróbuj `primary`; jeśli zawiedzie, spróbuj `fallback`. Wygrywa
pierwszy sukces. Szeroko używana w łańcuchach dyspozycji:

```verum
ring || nlinarith
```

`ring` jest szybki, ale obsługuje wyłącznie tożsamości pierścieniowe;
`nlinarith` jest wolniejszy, ale ogólniejszy. Najpierw spróbuj `ring`;
w razie niepowodzenia cofnij się do drugiego rozwiązania.

#### `first_of` (`first { t1; t2; … }`) {#firstof-first-t1-t2}

Wybór pierwszego sukcesu z listy. Równoważna zagnieżdżonemu `orelse`,
lecz czytelniejsza przy trzech lub więcej alternatywach. Postać
jednoelementowa redukuje się: `first_of([t]) ≡ t`.

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// Akceptuje również postać listy z przecinkami:
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### Kategoria control {#control}

#### `repeat` {#repeat}

Nieograniczone powtarzanie. Zatrzymuje się w punkcie stałym albo gdy
ciało zawiedzie lub nie poczyni postępu. Zakończenie gwarantuje detektor
„cel bez zmian” menedżera stanu dowodu — każda taktyka, która nie
posuwa stanu naprzód, zatrzymuje pętlę.

```text
repeat { simp ; rewrite_with(assoc) }
```

Kontynuuje upraszczanie i przepisywanie, aż term się ustabilizuje.

#### `repeat_n` (`repeat_n(count, body)`) {#repeatn-repeatn-count-body}

Ograniczone powtarzanie; wykonuje `body` co najwyżej `count` razy. Dwa
skróty algebraiczne wykorzystywane przez uproszczacz:

- `repeat_n(0, t) ≡ skip` — zero iteracji nie może wykonać żadnej
  pracy, więc redukują się do pustej operacji.
- `repeat_n(1, t) ≡ t` — pojedyncza iteracja to samo ciało; narzut
  pętli jest obserwowalny dopiero dla `n ≥ 2`.

#### `try` (`try { t }`) {#try-try-t}

Miękkie niepowodzenie. Wykonuje `body`; jeśli zawiedzie, stan dowodu
pozostaje bez zmian, a `try` nadal kończy się sukcesem. Rozwija się
do `t || skip`.

```verum
try { norm_num } ; auto
```

Wykonuje `norm_num`, jeśli ma zastosowanie; w przeciwnym razie
pozostawia stan nietknięty i przechodzi dalej. Przydatne jako
opcjonalny prefiks.

#### `solve` (`solve { t }`) {#solve-solve-t}

**Strażnik całkowitego zamknięcia.** Wykonuje `body`; jeśli jakikolwiek
cel pozostaje otwarty, CAŁA taktyka KOŃCZY SIĘ NIEPOWODZENIEM. Jest to
najsilniejszy kontrakt, jaki może zadeklarować kombinator: zobowiązuje
się do całkowitego zamknięcia bieżącego celu.

```verum
solve { intro ; auto }   // zobowiązuje się do pełnego zamknięcia celu
```

Prawo algebraiczne: `solve { skip } ≡ fail`, ilekroć zbiór celów
pozostaje niepusty. Używaj `solve` w liściach dowodu, gdzie oczekujesz
całkowitego zamknięcia — jeśli Twoja „automatyzacja” przez pomyłkę
zostawi otwarty cel, `solve` ujawni to zamiast pozwolić dowodowi po
cichu częściowo przejść.

### Kategoria focus {#focus}

#### `all_goals` (`all_goals { t }`) {#allgoals-allgoals-t}

Zastosuj `body` niezależnie do każdego otwartego celu. Kończy się
niepowodzeniem, jeśli `body` zawiedzie na którymś z celów. Często
łączony z taktykami rozgałęziającymi:

```verum
split ; all_goals { auto }
```

Gdy `split` wyprodukuje dwa cele (`A` oraz `B`), `all_goals { auto }`
uruchamia `auto` na każdym z nich.

`all_goals { skip } ≡ skip` — zastosowanie `skip` do każdego celu
operacyjnie niczego nie zmienia.

#### `index_focus` (`i: t`) {#indexfocus-i-t}

Skupia się na `i`-tym celu (indeksowanym od 1). Wykonuje `body`
wyłącznie na tym celu; pozostałe cele są zachowane na później.

```text
split ; 1: { auto } ; 2: { ring }
```

Gdy `split` wyprodukuje dwa cele, uruchamia `auto` na pierwszym oraz
`ring` na drugim.

#### `named_focus` (`case label => t`) {#namedfocus-case-label-t}

Skupia się na celu oznaczonym etykietą `label`. Etykiety celów pochodzą
z wprowadzeń `intro_as` / `case`.

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

Gdy `destruct h` wytworzy dwa nazwane cele (`left` i `right`), każda
gałąź obsługująca wykonuje się wyłącznie na odpowiadającej jej
etykiecie.

#### `per_goal_split` (`[t1; t2; t3]`) {#pergoalsplit-t1-t2-t3}

Rozdziela gałęzie jeden-do-jednego na otwarte cele. Kończy się
niepowodzeniem, jeśli liczba celów różni się od liczby gałęzi —
ścisłe dopasowanie jest celowe: ciche porzucenie gałęzi, gdy liczba
celów jest mniejsza niż oczekiwana, ukrywa błędy logiczne.

```verum
split ; [ auto ; ring ]
```

Pierwsza gałąź obsługuje pierwszy cel, druga gałąź obsługuje drugi.
Jeśli `split` wytworzył trzy cele zamiast dwóch, taktyka natychmiast
kończy się niepowodzeniem.

### Kategoria forward {#forward}

Kombinatory stylu w przód wprowadzają fakty pośrednie, do których
reszta dowodu może odwoływać się po nazwie. Stanowi to przeciwieństwo
wnioskowania wstecz (`intro` / `apply`), które działa od celu w tył.

#### `have` (`have h : T := { proof }`) {#have-have-h-t-proof}

Wprowadzanie hipotezy w stylu w przód. Dowodzi `T` za pomocą `proof`,
wiąże je jako `h` i kontynuuje z pierwotnym celem.

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

Po tym kroku `h` jest hipotezą, którą możesz przywołać dalej w
dowodzie. Kończy się niepowodzeniem, jeśli `proof` nie zamknie `T` —
związana nazwa trafia do zasięgu wyłącznie w razie sukcesu.

#### `apply_with` (`apply X with [a, b, …]`) {#applywith-apply-x-with-a-b}

Zastosowanie lematu z jawną instancjacją. Używane, gdy wnioskowanie
typów nie potrafi dobrać właściwego świadka. Argumenty podstawiają się
do zmiennych typowych lematu w kolejności deklaracji; niezgodna
arność powoduje natychmiastowy błąd.

```text
apply add_comm with [a, b]
```

Odpowiada w założeniu sekwencji `apply add_comm; instantiate(a); instantiate(b)`,
lecz w jednym wierszu.

---

## 12 praw algebraicznych {#the-12-algebraic-laws}

Uproszczacz dowodów wykorzystuje poniższe tożsamości do kanonizacji
wyrażeń taktycznych przed ewaluacją. Ich znajomość przydaje się przy
czytaniu lub debugowaniu termu dowodowego — uproszczacz mógł przepisać
to, co napisałeś.

| Prawo | Stwierdzenie |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

Każde prawo jest powiązane ze swoimi uczestniczącymi kombinatorami w
poniższym schemacie JSON.

:::note{title="Co oznacza, że te prawa &quot;zachodzą&quot;"}
Osiem z dwunastu praw ma dedykowany predykat
(`check_andthen_left_identity` i pokrewne w
`crates/verum_smt/src/tactic_laws.rs`), rozstrzygający je na poziomie
równości strukturalnej drzew kombinatorów; pozostałe cztery są
ćwiczone przez funkcję `normalize()`. Zestaw testów jednostkowych
pokrywa je dla taktyk prymitywnych, a dwa spośród nich utrwalają sam
inwentarz — że `SIMPLIFIER_APPLIES` ma dokładnie dwanaście wpisów oraz
że każde prawo z katalogu w nim występuje — dzięki czemu żadne prawo nie
może po cichu stać się wyłącznie opisem w dokumentacji.

Są one sprawdzane jako **tożsamości reguł przepisywania w algebrze
kombinatorów**, czyli na poziomie, na którym konsumuje je uproszczacz.
Nie są one maszynowo zweryfikowane jako równoważności semantyczne nad
stanami dowodu: kombinatory taktyk nie mają dziś korpusu dowodowego po
stronie Verum, a `core/proof/tactics/` nie zawiera żadnego `theorem`.
:::

---

## Interfejs CLI {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

Wypisuje każdy kombinator z kanonicznego katalogu wraz z jednowierszowym
podsumowaniem semantyki. Wyjście JSON dostarcza stabilny schemat:

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

Bez `--category` wartość `count` wynosi zawsze 15. Z `--category <C>`
wartość `count` jest licznością tej kategorii. Pięć kategorii sumuje
się do 15.

### `verum tactic explain <name>` {#verum-tactic-explain}

Pełna dokumentacja pojedynczego kombinatora: sygnatura, semantyka,
przykład, prawa algebraiczne, w których ten kombinator uczestniczy (z
zapisem `lhs ≡ rhs` i uzasadnieniem) oraz stabilny `doc_anchor`
używany przez generator dokumentacji.

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

Nieznane nazwy zwracają niezerowy kod wyjścia:

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

12 kanonicznych praw algebraicznych jako ustrukturyzowana lista.
Każde prawo przywoływane z wpisu kombinatora MUSI występować w tym
inwentarzu — katalog jest jedynym źródłem prawdy zarówno dla
generatora dokumentacji, jak i dla uproszczacza dowodów.

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## Drzewo importów biblioteki standardowej {#standard-library-mount-tree}

Biblioteka standardowa Verum dostarcza osiem modułów tematycznych pod
`core.proof.tactics`. Każdy moduł eksportuje deklaracje `tactic`, które
opakowują kanoniczne kombinatory w nazwy specyficzne dla dziedziny:

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

Globalny import wprowadza do zasięgu całą bibliotekę:

```verum
mount core.proof.tactics.*;
```

Dla każdej opakowanej taktyki bazowy kombinator jest udokumentowany na
tej stronie; dla samych nakładek zobacz dokumentację poszczególnych
modułów w sekcji **[Dokumentacja → taktyki](/pl/docs/reference/tactics)**.

---

## Komponowanie własnych kombinatorów {#composing-your-own-combinators}

Taktyki zdefiniowane przez użytkownika za pomocą `tactic` są
pierwszoplanowe — mogą przyjmować inne taktyki jako argumenty i
wywoływać dowolny kombinator z katalogu:

```verum
// Skrót dziedzinowy: wypróbuj ring, następnie linarith, a potem auto.
tactic algebra_try() {
    first { ring; linarith; auto }
}

// Wariant auto typu „rozwiąż lub zasygnalizuj błąd”.
tactic auto_solve() {
    solve { auto }
}

// Zastosuj lemat z maksymalnie dwoma wywnioskowanymi argumentami.
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

Uproszczacz stosuje 12 praw algebraicznych do każdego wyrażenia
taktycznego przed wykonaniem, więc `algebra_try() ; skip` automatycznie
redukuje się do samego `algebra_try()`.

---

## Zastosowanie w CI {#ci-usage}

Utrwalanie kształtu katalogu jest standardową bramką CI:

```bash
# Zablokuj każdy przyszły commit, który dodaje lub usuwa kombinator
# bez zaktualizowania reszty łańcucha narzędzi.
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

Wyłapuje to klasę błędów, w której powierzchnia taktyk ewoluuje bez
odpowiedniej aktualizacji potoków uproszczacza lub dokumentacji.

---

## Podsumowanie modelu pojęciowego {#mental-model-summary}

- **Taktyka** to krótka instrukcja dla pojedynczego kroku dowodowego.
- **Ciało dowodu** to sekwencja taktyk sprowadzająca stos otwartych
  celów do pustego stosu.
- **Jądro** weryfikuje każdy krok; taktyki poza jądrem nie mogą
  skonstruować fałszywych twierdzeń.
- **Kombinator** komponuje taktyki: sekwencjonowanie, wybór,
  iterację, skupienie, wnioskowanie w przód.
- Verum dostarcza 15 kanonicznych kombinatorów i 12 praw
  algebraicznych, wszystkie dostępne przez `verum tactic`.
- Katalog jest jedynym źródłem prawdy — IDE, dokumentacja,
  uproszczacz i CI czytają z niego.

---

## Odsyłacze {#cross-references}

- **[Weryfikacja → DSL taktyk](/pl/docs/verification/tactic-dsl)** —
  składnia powierzchniowa oraz semantyka poziomu makr do *pisania*
  własnych taktyk.
- **[Weryfikacja → dowody](/pl/docs/verification/proofs)** — gramatyka
  ciała dowodu oraz związek taktyk z jądrem.
- **[Dokumentacja → taktyki](/pl/docs/reference/tactics)** — pełny
  opis każdej taktyki `tactic` z `core.proof.tactics.*`.
- **[Generator auto-paper](/pl/docs/tooling/auto-paper)** — wykorzystuje
  pole `doc_anchor` dla stabilnych hiperłączy między formatami.
- **[Szkicowanie dowodów](/pl/docs/tooling/proof-drafting)** — gdy
  utkniesz na celu, zapytaj silnik sugestii, którą taktykę zastosować
  jako następną.
- **[Naprawa dowodów](/pl/docs/tooling/proof-repair)** — gdy jądro
  odrzuci taktykę, poproś silnik naprawczy o uszeregowane,
  ustrukturyzowane poprawki.
- **[Protokół taktyk LLM](/pl/docs/tooling/llm-tactic)** — pętla
  fail-closed w stylu LCF pozwalająca LLM-om proponować taktyki bez
  naruszania granicy zaufania jądra.
- **[Pamięć przyrostowa](/pl/docs/tooling/incremental-cache)** — po
  zaakceptowaniu dowodu skrót jego domknięcia trafia do pamięci
  podręcznej, dzięki czemu kolejne przebiegi pomijają ponowne
  sprawdzanie przez jądro.
