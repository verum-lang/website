---
sidebar_position: 1
title: FAQ
description: Odpowiedzi na pytania, które pojawiają się jeszcze przed instalacją.
locale: "pl"
canonicalId: "guides/faq"
canonicalSha256: "447b7e531c7b521b"
slug: "/pl/docs/guides/faq"
---

# Często zadawane pytania {#frequently-asked-questions}

## Język {#language}

### Jaka jest obecna stabilność języka? {#what-is-the-current-stability}

Udokumentowany zestaw funkcji jest zaimplementowany i przetestowany: typy
uściślające, typy zależne, kubiczna teoria typów homotopijnych (cubical HoTT),
weryfikacja SMT, interpreter VBC (kodu bajtowego Verum) oraz kompilacja AOT
przez LLVM — wszystko to dostarczane jest w jednym pliku binarnym `verum`.
1 506 z 1 507 testów zgodności kończy się pomyślnie (99,93 %). Nowsze
obszary (normalizacja kubiczna, MLIR GPU) wciąż mogą wymagać dopracowania.
Należy liczyć się z drobnymi niedogodnościami wczesnej fazy adopcji.

### Jak szybki jest Verum? {#how-fast-is-it}

Kompilacje LLVM AOT utrzymują **poziom parytetu z natywnym językiem C (1×)** —
każde obciążenie działające wolniej niż odpowiednik w C traktowane jest jako
defekt do usunięcia, a nie akceptowalny kompromis.
[Model referencji CBGR](/pl/docs/language/cbgr) (referencje generacyjne oparte
na uprawnieniach) dodaje 1,2–1,7 ns (zmierzone w benchmarku `production_targets`,
znacznie poniżej projektowego celu ≤ 15 ns) do nieawansowanych dereferencji —
jest to niezauważalne w większości kodu, a mierzalne w ciasnych pętlach (gdzie
analiza ucieczki i tak zazwyczaj ten narzut eliminuje).

### Czy mogę używać go w systemach wbudowanych / bare-metal? {#can-i-use-it-for-embedded-bare-metal-work}

Tak. Plik `verum.toml` obsługuje `runtime = "embedded"` (alokator stosowy,
bez sterty) oraz `runtime = "no_runtime"` (jądro systemu / bootloader).
Wygenerowane programy AOT wymagają bezpośrednich wywołań systemowych w Linux/FreeBSD,
`libSystem` w macOS, `kernel32`/`ntdll` w Windows oraz warstwy bare-metal dla celów
wbudowanych. Nadal istnieją luki w natywnej implementacji; przed użyciem
artefaktów w środowiskach bez systemu operacyjnego zapoznaj się ze
[statusem AOT bez libc](/pl/docs/architecture/no-libc-architecture).
Narzędzie CLI hosta i interpreter mają osobne wymaganie zgodności z czystą
instalacją systemu operacyjnego i mogą korzystać z libc.

### Czy Verum ma odśmiecacz pamięci (GC)? {#does-it-have-garbage-collection}

Nie. Modelem pamięci jest CBGR: wyłączna własność (`Heap<T>`), współdzielenie
z atomowym zliczaniem referencji (`Shared<T>`) oraz pożyczane referencje (`&T`),
które niosą licznik generacji sprawdzany przy dereferencji (1,2–1,7 ns).
Brak przerw związanych z GC.

### Co z programowaniem asynchronicznym? {#what-about-async}

Jest wspierane natywnie: `async fn`, `.await`, egzekutor typu work-stealing,
asynchroniczne kanały / muteksy / blokady rwlock, współbieżność strukturalna
poprzez `nursery` oraz `select` jako wyrażenie ze słowem kluczowym. Zobacz
[async](/pl/docs/stdlib/async).

### Czy działa w systemach Windows / macOS / Linux? {#does-it-work-on-windows-macos-linux}

Na wszystkich trzech, a ponadto na WASM, platformach wbudowanych i w trybie
`no_runtime`. Cele iOS i Android nie są jeszcze obsługiwane.

---

## Weryfikacja {#verification}

### Czy to narzędzie do dowodzenia twierdzeń? {#is-this-a-theorem-prover}

Verum *potrafi* przeprowadzać dowody na poziomie narzędzi do dowodzenia twierdzeń
(zobacz [dowody](/pl/docs/verification/proofs)), ale nie musisz z tego
korzystać. Większość kodu używa [typów uściślających](/pl/docs/language/refinement-types)
w połączeniu z `@verify(formal)`, co w praktyce przypomina „bardzo silne
sprawdzanie typów”, a nie „dowodzenie twierdzeń”.

### Czy muszę udowodnić wszystko? {#do-i-have-to-prove-everything}

Nie. Weryfikacja tworzy [spektrum](/pl/docs/foundations/gradual-verification).
Domyślny poziom to `@verify(static)` — analiza przepływu danych, CBGR oraz
sprawdzanie typów uściślających bez użycia SMT. Na `@verify(formal)` lub wyższy
poziom decydujesz się tylko tam, gdzie ma to znaczenie.

### Jakiego solvera SMT używa Verum? {#which-smt-solver-does-it-use}

Warstwa języka jest niezależna od konkretnego silnika. Zestaw narzędzi zawiera
adaptery solverów ukryte za routerem możliwości — różne teorie (arytmetyka LIA /
wektory bitowe / tablice w porównaniu z napisami, arytmetyką nieliniową, SyGuS,
wyszukiwaniem modeli skończonych) są kierowane do odpowiednich adapterów;
`@verify(thorough)` krzyżowo weryfikuje wyniki między nimi.
Zobacz [trasowanie SMT](/pl/docs/verification/smt-routing).

### Co się dzieje, gdy solver przekroczy limit czasu? {#what-happens-when-the-solver-times-out}

Domyślny limit to 5 s na zobowiązanie. Po przekroczeniu limitu czasu mechanizm
awaryjny ponawia próbę z użyciem innego solvera. Limit można skonfigurować w
sekcji `[verify]` pliku `verum.toml` przez `solver_timeout_ms` oraz nadpisać dla
poszczególnych modułów w `[verify.modules."my.module"]`.

### Czy mogę sprawdzić dowody zewnętrznej biblioteki bez ponownej weryfikacji? {#can-i-check-proofs-of-an-external-library-without-re-verifying}

Tak — dzięki kodowi niosącemu dowód (proof-carrying code). Archiwum VBC
osadza obiekty `ProofCertificate` dla swoich zobowiązań; odbiorca weryfikuje
paczkę offline bez uruchamiania pełnego kompilatora. Zobacz
[proof → PCC](/pl/docs/stdlib/proof#proof-carrying-code-pcc-vr).

---

## Typy {#types}

### Czy typy uściślające naprawdę nie mają kosztu w czasie wykonania? {#do-refinement-types-really-have-zero-runtime-cost}

Tak. Każdy warunek uściślający jest wymazywany po sprawdzeniu typów. W czasie
wykonania wartość jest po prostu typem `Int` (lub innym typem bazowym).

### Czy mogę ich używać do modelowania domeny? {#can-i-use-them-for-domain-modelling}

To ich główne zastosowanie:

```verum
type Port     is Int  { 1 <= self && self <= 65535 };
type Email    is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type NonEmpty is List { self.len() > 0 };
```

Zobacz [wzorce typów uściślających](/pl/docs/cookbook/refinements).

### Jaka jest różnica między `List<T>` a `Vec<T>`? {#what-s-the-difference-between-list-and-vec}

W Verum nie ma typu `Vec`. Zgodnie z zasadą [uczciwości semantycznej](/pl/docs/foundations/semantic-honesty)
typy opisują znaczenie, a nie układ w pamięci. `List<T>` wyraża znaczenie
uporządkowanej kolekcji. Domyślną implementacją jest ciągły, rozszerzalny bufor;
w przyszłości może być ona inna — bez zmian w kodzie źródłowym.

### Czy nadal mogę pisać niebezpieczny kod niskopoziomowy? {#can-i-still-do-unsafe-low-level-stuff}

Tak: `&unsafe T`, `*const T`, `*mut T`, `*volatile T`, `unsafe fn`, bloki
`extern "C"`. Służą one do obsługi FFI, pamięciowo mapowanego I/O, implementacji
alokatorów oraz prymitywów wewnątrz `core.mem`.

---

## Narzędzia {#tooling}

### Jak wygląda wsparcie dla IDE? {#ide-support}

Pełna obsługa LSP 3.17. Dostępne są: rozszerzenie dla VS Code
([Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)),
konfiguracja dla Neovima oraz konfiguracja `lsp-mode` dla Emacsa w rozdziale
[Instalacja](/pl/docs/getting-started/installation). Funkcje obejmują diagnostykę
w czasie rzeczywistym z kontrprzykładami, autouzupełnianie, podpowiedzi typów
w treści kodu, podpowiedzi poziomów referencji CBGR, wskazówki dotyczące typów
uściślających oraz szybkie poprawki.

### Czy jest debuger? {#debugger}

Polecenie `verum dap` implementuje protokół Debug Adapter Protocol. Współpracuje
z każdym klientem zgodnym z DAP (VS Code, nvim-dap, IntelliJ).

### Co z rejestrem pakietów? {#package-registry}

Polecenia `verum package publish`, `search` i `install` korzystają z adresu URL
`[registry].index` z konfiguracji projektu. Usługa rejestru oraz pełny przepływ
od publikacji do kompilacji są w trakcie rozwoju. Publikacja źródeł akceptuje
wersjonowane zależności z rejestru; zależności lokalne i Git muszą zostać jawnie
zastąpione przed publikacją. Manifest CLI odrzuca pola zależności IPFS. Zobacz
[pakiety cog](/pl/docs/tooling/cog-packages), aby poznać obsługiwane polecenia
i ograniczenia.

### Czy mogę utworzyć jedną binarkę wywołującą kod w C? {#can-i-write-one-binary-that-calls-out-to-c}

Tak. Służy do tego blok `extern "C"` z kontraktem brzegowym (warunki wstępne,
efekty pamięciowe, bezpieczeństwo wątkowe, transfer własności, protokół błędów).
Zobacz [FFI](/pl/docs/language/ffi).

### Gdzie jest odpowiednik `cargo add`? {#where-s-cargo-add}

`verum deps add <dep>`. Pełna lista poleceń zestawu narzędzi znajduje się w
[dokumentacji CLI](/pl/docs/reference/cli-commands).

---

## Nauka {#learning}

### Od czego zacząć? {#where-do-i-start}

1. [Instalacja](/pl/docs/getting-started/installation) (`curl ... | sh`).
2. [Hello, World](/pl/docs/getting-started/hello-world) (5 minut).
3. [Przegląd języka](/pl/docs/getting-started/tour) (10 minut).
4. Wybierz [przepis z książki kucharskiej](/pl/docs/cookbook) pasujący do Twojego zadania.
5. Przeczytaj [filozofię projektu](/pl/docs/foundations/principles), jeśli chcesz
   zrozumieć *dlaczego* przyjęto takie rozwiązania.

### Znam Rust / TypeScript / Go. Gdzie znajdę tabelę szybkiego odniesienia? {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [Z języka Rust](/pl/docs/migrating/from-rust)
- [Z języka TypeScript](/pl/docs/migrating/from-typescript)
- [Z języka Go](/pl/docs/migrating/from-go)

### Jaka jest zalecana kolejność poznawania zaawansowanych funkcji? {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **Typy uściślające** — są używane wszędzie; zacznij od nich.
2. **System kontekstów** — `using [...]` zastępuje zmienne globalne.
3. **Współbieżność strukturalna** — `nursery`, `select`.
4. **Trzy poziomy referencji** — na początku CBGR jest niewidoczne; gdy liczy się
   wydajność, awansuj referencje do `&checked T`.
5. **`@verify(formal)`** — oznacz jedną krytyczną funkcję i zobacz, co wskaże solver.
6. **Typy zależne / teoria kubiczna** — sięgaj po nie, gdy masz konkretny powód.

---

## Projekt języka {#design}

### Dlaczego nie ma `null`? {#why-no-null}

Ponieważ domyślna dopuszczalność wartości pustej prowadzi do błędów wartych
miliardy dolarów. `Maybe<T>` czyni brak wartości jawnym przypadkiem, którego
obsługę wymusza kompilator.

### Dlaczego trzy poziomy referencji? {#why-three-reference-tiers}

Ponieważ jeden poziom oznaczałby albo stały koszt sprawdzenia (1,2–1,7 ns —
mało, ale nie za darmo w gorącej pętli), albo brak sprawdzeń (zbyt niebezpieczne
jako wartość domyślna). Analiza ucieczki automatycznie awansuje `&T` do
`&checked T`, gdy bezpieczeństwo da się udowodnić; zachowujesz wygodę zapisu,
a pracę wykonuje kompilator.

### Dlaczego `@`, a nie `!` dla makr? {#why-not-for-macros}

Ponieważ `!` (jak w języku Rust) jest w Verum operatorem logicznej negacji NOT,
a argumentów makr nie przekazuje się pozycyjnie; prefiks `@` jest spójny z
pozostałymi konstrukcjami czasu kompilacji (`@derive`, `@cfg`, `@verify` oraz
makrami użytkownika `@sql_query`).

### Dlaczego menedżer pakietów nazywa się `cog`? {#why-name-the-package-manager-cog}

Ponieważ słowo „package” jest przeciążone znaczeniowo, „crate” jest już zajęte,
a **cog** (koło zębate) to element zazębiający się z innymi, aby napędzać
większą maszynę. Ta metafora dobrze się sprawdza.

### Dlaczego łacina? {#why-latin}

*Verum* znaczy „prawda”. Język powstał wokół idei uczynienia prawd o programie
mechanicznie weryfikowalnymi. A przy tym to najkrótsza wyrazista nazwa, jaką
udało się znaleźć.

---

## Zobacz także {#see-also}

- **[Rozwiązywanie problemów](/pl/docs/guides/troubleshooting)** — gdy coś
  pójdzie nie tak.
- **[Dobre praktyki](/pl/docs/guides/best-practices)** — jak doświadczeni
  użytkownicy organizują kod.
- **[Filozofia](/pl/docs/foundations/principles)** — uzasadnienie decyzji projektowych.
