---
sidebar_position: 13
title: "Moduły"
description: "Dokumentacja Verum: Moduły."
locale: "pl"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/pl/docs/language/modules"
---

# Moduły {#modules}

Domyślnie ścieżki modułów w Verum odwzorowują strukturę katalogów: każdy plik `.vr` jest modułem;
każdy katalog zawierający `mod.vr` jest modułem; importy są jawne
poprzez `mount`.

## Plik = moduł {#file-module}

```
src/
├── main.vr           // moduł `my_cog.main` (punkt wejścia aplikacji)
├── lib.vr            // moduł `my_cog.lib`
├── util.vr           // moduł `my_cog.util`
├── http/
│   ├── mod.vr        // moduł `my_cog.http`
│   ├── client.vr     // moduł `my_cog.http.client`
│   └── server.vr     // moduł `my_cog.http.server`
```

Nazwa pakietu (cog) z manifestu dostarcza prefiksu przestrzeni nazw. Łączniki stają się
podkreśleniami. Plik wnosi swój rdzeń nazwy, chyba że nazywa się `mod.vr` — w takim
przypadku ścieżkę modułu dostarcza otaczający go katalog. Funkcja wejściowa
jest sprawdzana w module własnego pliku, z takimi samymi regułami widoczności
jak jej moduły równorzędne. [Prześledź przykład z dwoma plikami](/pl/docs/getting-started/project-structure#mounting-modules).

Zdefiniuj moduł `my_cog.http` w pliku `src/http.vr` albo `src/http/mod.vr`. Jeśli oba pliki definiują ten moduł, polecenia `verum check` i `verum run` zgłaszają błąd `E_MODULE_PATH_COLLISION` i kończą działanie. Zachowaj tylko jedną definicję lub przenieś drugą do modułu o innej ścieżce.

Jawna, w pełni kwalifikowana deklaracja `module` określa deklarowaną przestrzeń nazw
pliku. Plik wejściowy używa tej tożsamości konsekwentnie na potrzeby importów oraz
spójności protokołów. Nie może ona zastąpić innego załadowanego źródła o tej samej
deklarowanej tożsamości modułu.

Sprawdzanie typów w kodzie źródłowym stosuje te same reguły dla biblioteki standardowej oraz kodu
projektu. Umieszczenie pliku w katalogu `core/`, w tym katalogu z `mod.vr`,
nie tłumi błędów typów ani nie akceptuje nierozwiązanych metod i pól.
Zależności muszą zostać rozwiązane do swoich deklaracji, zanim będzie można sprawdzić ich użycia.
Pomyślne sprawdzenie jednego pliku źródłowego nie oznacza, że całe
archiwum biblioteki zostało zbudowane i zweryfikowane.

## `mount` — import {#mount-import}

Nazwany `mount` wybiera deklaracje z modułu. W pakiecie (cog) o nazwie
`my-project`, `mount my_project.model.{read};` udostępnia wywołującemu funkcję `read`
z modułu modelu. Zamontowanie funkcji zachowuje również
typy w jej sygnaturze. Typy te są rozwiązywane w pliku deklarującym tę
funkcję, w tym za pośrednictwem własnych deklaracji `mount` tego pliku. Typ o tej samej nazwie
u wywołującego nie może zastąpić typu zwracanego.

Moduły użytkownika otrzymują prywatny niejawny `mount core.prelude.*;`. Udostępnia on
nazwy takie jak `Result` zarówno w pliku wejściowym, jak i w importowanych modułach projektu,
bez ich reeksportowania. Aby wyłączyć niejawny import dla pliku, umieść
`@no_implicit_prelude` bezpośrednio w jego nagłówku modułu:

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

Jawne deklaracje `mount` nadal obowiązują w tym module. Dla innych elementów biblioteki zamontuj
deklarację z modułu będącego jej właścicielem. Wzorzec globalny, taki jak `mount core.*;`,
żąda eksportów całego katalogu głównego i może znacząco zwiększyć
nakład pracy kompilacji.

Spakowany kontroler typów potrafi również rozwiązywać niektóre publiczne stałe archiwum spoza
preludium. Na przykład `fn main() { print(WAL_MAGIC_LE); }` przechodzi sprawdzanie bez
deklaracji `mount`. Użyj nazwanego `mount`, gdy zależność musi być jawna. Przegląd samej
listy `mount` pliku może pominąć takie nazwy z otoczenia.

## Widoczność {#visibility}

Zdefiniowane w źródle stałe powiązane zachowują swój typ deklarujący oraz widoczność
poprzez importy i przemianowane wiązania. Zaimportowanie typu nie ujawnia jego
prywatnych stałych. Lokalna wartość współdzieląca nazwę z typem ma pierwszeństwo;
dostęp do składowych używa wówczas tej wartości zamiast konstruktora typu.

Każde [pole rekordu](/pl/docs/language/types#field-visibility) ma własną widoczność.
Alias typu lub modułu oraz wartość zwrócona przez fabrykę zachowują pierwotne uprawnienia
do pól. Kompilator rozwiązuje względną ścieżkę w `pub(in path)` począwszy od
modułu deklarującego.

Modyfikatory widoczności dotyczą poszczególnych deklaracji. `public` i `pub`
są równoważnymi zapisami; nieoznaczona deklaracja jest prywatna. Gramatyka akceptuje
również ograniczone formy publiczne, `internal`, `protected` oraz jawne `private`.

Obecny moduł sprawdzania dostępu stosuje poniższe reguły, gdy dotrze do niego eksportowany element:

| Modyfikator | Reguła w module sprawdzania dostępu |
|-------------|-------------------------------------|
| (brak) lub `private` | Tylko moduł definiujący. |
| `pub(super)` | Wyłącznie bezpośredni moduł nadrzędny; nie daje dostępu modułom równorzędnym ani dalszym przodkom. |
| `pub(in path)` | Wskazany moduł i jego poddrzewo. |
| `pub(cog)` | Moduły w tym samym pakiecie (cog). |
| `public` lub `pub` | Dowolny moduł. |
| `internal` | W obecnej implementacji tylko moduł definiujący. |
| `protected` | W obecnej implementacji tylko moduł definiujący. |

**Ograniczenie implementacyjne:** `internal` jest parsowane jako odrębny modyfikator,
a nie alias `pub(cog)`. Choć wyraża zamierzoną widoczność wewnątrz
pakietu (cog), moduł sprawdzania dostępu nie nadaje mu takiego samego dostępu jak `pub(cog)`.
Podobnie `protected` nie przyznaje poprzez to sprawdzenie dostępu podmodułom ani typom
implementującym. Zobacz
[parser widoczności](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs),
[model deklaracji](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)
oraz [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs).

:::caution{title="Widoczność importów nie jest jednolita na wszystkich ścieżkach kompilatora"}

Zwykła ekstrakcja eksportów źródłowych zachowuje ograniczone deklaracje oraz ich
polityki dostępu. Importy nazwane i bezpośrednie importy wieloznaczne (wildcard) stosują te polityki
do modułu importującego: pomocnik `public(cog)` jest dostępny w swoim pakiecie (cog) i
pozostaje niedostępny z innego pakietu. Zaimportowanie jednej publicznej funkcji nie
wprowadza prywatnych funkcji jej modułu do zakresu gołych nazw wywołującego.

Skompilowane biblioteki zachowują również zadeklarowany zakres typów nominalnych oraz aliasów
typów. Moduł równorzędny w `core` może wskazać typ `public(in core)` poprzez jego
ścieżkę kwalifikowaną lub zamontować go pod lokalnym aliasem. Moduł spoza `core`
otrzymuje błąd widoczności lub importu dla obu zapisów.

Kompilator używa tej ekstrakcji zachowującej deklaracje dla zależności pakietów źródłowych (cog)
oraz międzyplikowej rejestracji modułów. Odrębna ścieżka ładowania plików projektu umieszcza
deklaracje niepubliczne w swojej tabeli eksportów jako publiczne. W konsekwencji
zaakceptowanie importu na jednej ścieżce nie gwarantuje, że prywatni pomocnicy
pozostaną ukryci na każdej ścieżce kompilacji. Są to obecne ograniczenia
implementacji.

Właściwe granice stanowią
[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs),
[ładowanie zależności i plików projektu](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)
oraz [rejestracja międzyplikowa](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs).

Istnieje również odrębny mechanizm awaryjnego rozwiązywania nazw w
[generatorze kodu](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs):
nieudane wyszukiwanie kwalifikowane może zamiast tego związać gołą nazwę. Ostrzeżenie `[mount-fallback]`
identyfikuje tę ścieżkę. Pomyślne wywołanie przez nią nie dowodzi,
że zapisana ścieżka modułu lub jej widoczność zostały zachowane.

:::

## Spójność protokołów {#protocol-coherence}

Dla dowolnego `implement P for T` co najmniej jeden z elementów `P` lub `T` musi być zdefiniowany
w pakiecie (cog) dostarczającym implementację. Jest to **reguła sierot (orphan rule)**.
Bez niej dwa pakiety mogłyby niezależnie dostarczyć `implement Display for
ThirdPartyType`, a dalsi użytkownicy mieliby niejednoznaczność co do tego, którą
instancję wywołać.

`CoherenceChecker` w Verum sprawdza w czasie kompilacji cztery gwarancje zgodnie z ustawieniem
`[protocols].coherence` (domyślnie `strict`, z dostępnymi opcjami `lenient` oraz
`unchecked`):

1. **Reguła sierot (Orphan)** — powyższa reguła współlokalizacji `P`/`T`. Obecnie
   nienakładająca się osierocona implementacja zgłasza ostrzeżenie `[coherence]`,
   zamiast przerywać kompilację.
2. **Wykrywanie nakładania (Overlap detection)** — dwa bloki implementacji, które mogą mieć zastosowanie do tego samego
   typu konkretnego bez `@specialize`, są odrzucane z błędem `error<E405>`
   w domyślnym trybie `strict` (i obniżane do ostrzeżeń w trybie
   `lenient`).
3. **Sprawdzanie specjalizacji** — `implement<T: A> P for List<T>`
   oraz bardziej szczegółowe `implement<T: A + B> P for List<T>` tworzą
   dobrze ufundowaną hierarchię; diamenty są sygnalizowane.
4. **Wykrywanie konfliktów między pakietami (cog)** — gdy dwa pakiety zależne dostarczają
   implementacje, linker sygnalizuje konflikt zamiast po cichu
   wybierać jedną z nich.

Jeśli musisz rozszerzyć obcy typ obcym protokołem, opakuj
typ w newtype:

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## Reeksporty {#re-exports}

```verum
public mount .self.internal.Tool;    // czyni `Tool` częścią API tego modułu
public mount .self.util.*;            // reeksportuje wszystko, co publiczne z `util`
```

Reeksporty pozwalają zbudować płaskie publiczne API z głębszej struktury
wewnętrznej.

Reeksport zachowuje pierwotną tożsamość typu nominalnego, w tym jego parametry
generyczne. W kompilacji źródeł VBC montowanie przestrzeni nazw lub alias przestrzeni nazw
może kwalifikować typ udostępniony poprzez to publiczne API. Przemianowanie importu nie
zmienia typu ani nie czyni prywatnej deklaracji publiczną. Brakujący lub
niejednoznaczny typ eksportowany jest odrzucany, nawet jeśli inny moduł deklaruje tę samą
krótką nazwę. Metadane biblioteki zachowują kanoniczny moduł deklarujący poprzez
importy nazwane, importy wieloznaczne i łańcuchy reeksportów. Ponowne ładowanie deklaracji
używa tych wiązań zamiast rozwiązywać nazwy typów u wywołującego.
Nierozwiązany jawny reeksport nie może zostać zastąpiony przez typ o tej samej nazwie z
drugiego importu wieloznacznego. Powyższe ograniczenia widoczności zależne od loadera nadal
obowiązują.

Symbol wieloznaczny (glob) — zarówno montowany, jak i reeksportowany — przenosi publiczne
typy, protokoły, stałe oraz wolne funkcje celu:

* `mount core.prelude.*`, a następnie `range(0, 5)` — działa;
* `mount core.base.iterator.*`, a następnie `range(0, 5)` — działa;
* `mount core.text.format.*`, a następnie `println_empty()` — działa.

Udokumentowane powyżej ograniczenia widoczności zależne od loadera nadal obowiązują.

## Użycie nazwy bez jej montowania {#using-a-name-without-mounting-it}

W pełni kwalifikowana ścieżka jest wyrażeniem, więc nazwy można użyć jednorazowo
bez wprowadzania jej do zakresu:

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

Jest to to samo rozwiązywanie, które wykonuje `mount`, uruchomione dla tego jednego
wystąpienia: moduł jest ładowany, a element rozwiązywany dokładnie tak, jak zrobiłby to
`mount`, ale krótka nazwa **nie** pozostaje potem związana. Jednokrotne napisanie
`core.a.b.NAME` nie czyni `NAME` widocznym w następnej linii — w tym celu
je zamontuj.

Preferuj `mount`, gdy nazwa jest używana więcej niż raz; forma kwalifikowana
sprawdza się tam, gdzie pojedyncze odwołanie wymusiłoby inaczej import,
który wyglądałby jak zależność, jakiej plik w rzeczywistości nie ma.

Oba zapisy ładują te same moduły i kompilują się w tym samym czasie, więc
wybór dotyczy wyłącznie czytelności.

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // wolna funkcja, w zakresie dzięki importowi glob
    let e: Range<Int> = r;    // typ, analogicznie
}
```

Metody własne (`List.push`) nie są nazwami na poziomie modułu i nigdy nie są
wprowadzane przez `mount` — dociera się do nich poprzez ich odbiorcę.

## Elementy na poziomie modułu {#module-level-items}

Następujące elementy są poprawne w zakresie modułu:

- `type T is ...` — definicje typów.
- `fn ...` — funkcje.
- `const X: T = v;` — stałe.
- `static X: T = v;` — zmienne statyczne (wymagają `unsafe` dla `mut`).
- `implement ...` — implementacje protokołów.
- `module M { ... }` — zagnieżdżone podmoduły wbudowane (inline).
- `extern "C" { ... }` — deklaracje FFI.
- `context ...` — definicje kontekstów.
- `mount ...` — importy.
- `public mount ...` — reeksporty.

## Cykliczne moduły {#cyclic-modules}

Cykliczny `mount` jest dozwolony — kompilator rozwiązuje cykle poprzez
wnioskowanie o kolejności deklaracji i opóźnioną elaborację. Praktycznym
ograniczeniem jest to, że cykliczne definicje **typów** wymagają pośrednictwa
(`Heap<T>` lub `Shared<T>`), aby przerwać cykl nieskończonego rozmiaru:

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

Gdy cyklu nie można rozwiązać, diagnostyka zawiera uszeregowaną listę
**strategii przerwania** wyprowadzonych z rzeczywistego grafu zależności:

| Strategia           | Co kompilator sugeruje zrobić |
|---------------------|-------------------------------|
| `ExtractInterface`  | Wydziel wspólny protokół do nowego modułu, od którego zależą obie strony. |
| `InvertDependency`  | Przekaż wywołanie zwrotne lub dostawcę zamiast bezpośredniego importu. |
| `LazyInit`          | Odrocz inicjalizację do funkcji pomocniczej pierwszego użycia. |
| `MergeModules`      | Połącz dwa ściśle sprzężone moduły w jeden. |
| `MoveItems`         | Przenieś problematyczne elementy, aby przerwać krawędź. |
| `RuntimeDependency` | Zaakceptuj cykl poprzez dynamiczne wywołanie w czasie wykonania (dyn / `@injectable`). |

Strategie są oceniane w skali 1–4 pod kątem złożoności refaktoryzacji (`MoveItems` ma 1;
`LazyInit` i `MergeModules` mają 2; `ExtractInterface` i
`InvertDependency` mają 3; `RuntimeDependency` ma 4), dzięki czemu możesz wybrać
najtańszą pasującą opcję.

## Moduły warunkowe {#conditional-modules}

Moduły mogą być bramkowane atrybutami `@cfg`; loader pomija bramkowane
moduły, których predykat ewaluuje się do fałszu, i w ogóle ich nie parsuje,
utrzymując minimalny graf zależności.

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

Używaj tego do opcjonalnych backendów, kodu specyficznego dla platformy oraz
implementacji zależnych od poziomu środowiska wykonawczego bez szumu w stylu IFDEF.

## Profile językowe {#language-profiles}

Każdy pakiet (cog) wybiera **profil**, który ogranicza obowiązujące funkcje
języka i domyślne ustawienia weryfikacji. Profil deklaruje się w sekcji `[language]`
w pliku `Verum.toml` (akceptowane jest także starsze pisanie małymi literami `verum.toml`) i
propaguje na każdy moduł pakietu.

| Profil        | `unsafe` | Domyślna weryfikacja | Typowy cel |
|---------------|----------|----------------------|------------|
| `application` | domyślnie niedozwolone | kontrole w czasie wykonania + typy uściślające | usługi, narzędzia CLI, aplikacje |
| `systems`     | dozwolone | kontrole w czasie wykonania + typy uściślające | alokatory, sterowniki, silniki |
| `research`    | domyślnie niedozwolone | weryfikacja formalna włączona | typy zależne, kod bogaty w dowody (`cubical`, `hott`) |

Cele bare-metal i bez środowiska wykonawczego są konfigurowane osobno poprzez
ustawienia celu/środowiska wykonawczego oraz atrybuty kompilacji warunkowej, takie jak
`@cfg(runtime = "embedded")`, a nie jako czwarta wartość profilu
`[language]`.

## Ładowanie przyrostowe i równoległe {#incremental-and-parallel-loading}

Loader modułów buforuje sparsowane źródła; analiza kompilatora osobno śledzi
zależności modułów i skróty elementów. Kompilacja biblioteki standardowej może sprawdzać
niezależne moduły źródłowe przy użyciu ograniczonej puli wątków roboczych, wybieranej przez
`verum stdlib precompile --threads N`. Każde wybrane źródło musi przejść pomyślnie przed
emisją archiwum, a końcowa diagnostyka zachowuje kolejność źródeł.

Są to odrębne etapy: ładowanie równoległe nie implikuje równoległego wykonywania
każdego przebiegu kompilatora ani stałego przyspieszenia. Zobacz
[kompilację przyrostową](/pl/docs/architecture/incremental-compilation), aby poznać granice
buforowania, sterowanie wątkami roboczymi i profilowanie.

## Prywatność dotyczy elementu, a nie pliku {#privacy-is-by-item-not-by-file}

`public` oznacza zamierzone eksportowane API deklaracji. Moduł musi również
zostać rozwiązany, a element musi trafić do swojej tabeli eksportów. Zobacz
[ograniczenia widoczności](#visibility), aby poznać obecne różnice między
importami źródłowymi a ładowaniem plików projektu; sam modyfikator nie gwarantuje,
że każda kwalifikowana ścieżka dostępu egzekwuje tę samą granicę.

## `cog` — pakiet {#cog-the-package}

Pakiet (cog) jest jednostką dystrybucji. Pakiety opisuje się w `Verum.toml`
(akceptowane jest także starsze pisanie małymi literami `verum.toml`); zobacz
**[Pakiety Cog](/pl/docs/tooling/cog-packages)** oraz
**[dokumentację verum.toml](/pl/docs/reference/verum-toml)**.

W ścieżce kwalifikowanej `cog` rozpoczyna się w korzeniu bieżącego pakietu.
Na przykład `cog.api` nazywa jego element `api`. Gołe `cog` w wyrażeniu
wartościowym odczytuje lokalne wiązanie o tej nazwie, więc `&cog` je pożycza.
To samo rozróżnienie dotyczy gołego `super` oraz ścieżki zaczynającej się od
modułu nadrzędnego, takiej jak `super.api`.

## Zarezerwowane nazwy modułów {#reserved-module-names}

- `core` — wbudowana biblioteka standardowa.
- `std` — alias dla `core` w czasie kompilacji.
- `meta` — biblioteka standardowa czasu kompilacji.
- `intrinsics` — funkcje wbudowane kompilatora (intrinsics).

Nazw tych nie można przesłaniać.

## Ostrzeżenia o przesłanianiu i przestarzałości {#shadowing-and-deprecation-warnings}

| Kod  | Znaczenie |
|------|-----------|
| W001 | `PreludeShadowing` — lokalna deklaracja przesłania element preludium o tej samej nazwie |
| W002 | `UnusedImport` — import nie wprowadza niczego do użycia |
| W003 | `GlobImportShadowing` — ta sama nazwa pochodzi z dwóch importów wieloznacznych (glob) |
| W004 | `DeprecatedItem` — zaimportowany element jest oznaczony jako `@deprecated` |
| W005 | `SelfShadowing` — definicja przesłania inną o tej samej nazwie w zewnętrznym zakresie |
| W006 | `ModuleNameCollision` — jedna nazwa modułu jest zadeklarowana zarówno przez plik, jak i wbudowanie (inline) |

Każdy kod można indywidualnie wyciszyć za pomocą `@allow(W0NN)` na
problematycznym module lub elemencie.

## Zobacz także {#see-also}

- **[Narzędzia → pakiety cog](/pl/docs/tooling/cog-packages)** — jak
  moduły odwzorowują się na jednostkę dystrybucji.
- **[Dokumentacja → verum.toml](/pl/docs/reference/verum-toml)** — deklaracja
  profilu, bramki funkcji, składnia zależności.
- **[Architektura → kompilacja przyrostowa](/pl/docs/architecture/incremental-compilation)**
  — mechanizmy pamięci podręcznej i ładowania równoległego.
- **[Poradnik → dodawanie weryfikacji](/pl/docs/cookbook/adding-verification)**
  — międzyzakładowe kontrakty uściślające między modułami.
