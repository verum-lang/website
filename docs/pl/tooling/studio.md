---
sidebar_position: 4
title: Verum Studio
description: Przeglądarkowy graficzny obszar roboczy do lokalnej i zdalnej edycji kodu Verum, interaktywnego debugowania VBC, podglądu dowodów Proof Infoview, promocji referencji CBGR, punktów kontrolnych oraz nadzorowanej współpracy z agentami.
locale: "pl"
canonicalId: "tooling/studio"
canonicalSha256: "87516fbf362d7ece"
slug: "/pl/docs/tooling/studio"
---

# Verum Studio {#verum-studio}

Verum Studio otwiera obszar roboczy w przeglądarce. Możesz w nim edytować kod
źródłowy Verum, uruchamiać skrypty, sprawdzać moduły oraz weryfikować
twierdzenia lub skończone kontrakty funkcji, mając kod źródłowy i wyniki stale
widoczne obok siebie. Aby zobaczyć wizualną prezentację z zestawionymi zrzutami
ekranu w motywie ciemnym i jasnym, zapoznaj się z
**[przeglądem Verum Studio](/pl/studio)**.

<StudioShot view="workspace" hydrate="visible" locale="pl" />

## 5-minutowe wprowadzenie do Studio {#five-minute-studio-tour}

Zaczynasz pracę z Verum Studio? Wykonaj te pięć kroków, aby przejść od uruchomienia do debugowania na żywo i inspekcji dowodów:

1. **Uruchom:** wykonaj `verum studio ./my-project` (lub samodzielnie `verum-studio --workspace ./my-project`) i otwórz adres URL z tokenem `http://127.0.0.1:<port>/#<token>` wypisany w terminalu.
2. **Edytuj i sprawdzaj:** otwórz dowolny plik `.vr` w drzewie obszaru roboczego; diagnostyka, typy pod kursorem (hover) oraz uzupełnianie działają na wspólnym indeksie kompilatora i LSP.
3. **Uruchamiaj lub debuguj VBC:** uruchom wykonanie, aby strumieniować stdout/stderr w panelu wyjścia, lub ustaw punkt przerwania na marginesie i uruchom interaktywny debugger VBC, aby badać ramki i zmienne lokalne.
4. **Sprawdzaj dowody i CBGR:** ustaw kursor na `theorem`, kontrakcie `requires`/`ensures` lub referencji, aby obok siebie podejrzeć zobowiązania w Proof Infoview oraz podpowiedzi promocji poziomów CBGR.
5. **Zapisuj punkty kontrolne i przeglądaj:** utwórz punkt kontrolny obszaru roboczego przed większą refaktoryzacją lub recenzowanymi zmianami agenta, a następnie porównuj różnice lub przywracaj stan bezpośrednio z panelu punktów kontrolnych.

## Uruchamianie obszaru roboczego {#start-a-workspace}

Zbuduj samodzielny serwer Studio oraz proces roboczy dowodzenia źródeł (source
proof worker) z repozytorium Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Otwórz adres URL wypisany przez proces. Adres URL zawiera poświadczenie sesji —
zachowaj go dla siebie. Zasoby edytora są wbudowane, więc edycja i lokalne
uruchamianie nie wymagają sieci CDN ani uruchomionej usługi Node.js. Aby
uruchomić Studio na zdalnym serwerze programistycznym, kompilacyjnym lub węźle
GPU, przekaż flagi `--host` oraz `--port` (zobacz
[Hosting lokalny i na zdalnych węzłach](#local-and-remote-node-hosting)
poniżej).

Bez tokenu Studio wyświetla stronę połączenia. Obszar roboczy otwiera się
dopiero po zaakceptowaniu poświadczenia przez serwer; klawisz Escape nie omija
tego kroku. Token jest przechowywany w bieżącej karcie przeglądarki i sprawdzany
przy każdym żądaniu API. Odrzucony dostęp do sesji ponownie blokuje obszar
roboczy, zachowując jednak wersję roboczą w edytorze.

Kompilacje CLI zawierające Studio udostępniają również polecenie
`verum studio [WORKSPACE]`, z aliasem `verum playground`. Użyj `--codex` lub
`--agy`, aby wybrać lokalny plik wykonywalny dostawcy, oraz `--proof`, aby
wybrać proces roboczy dowodzenia źródeł. Studio wyszukuje domyślne nazwy plików
wykonywalnych w zmiennej `PATH`.

### Hosting lokalny i na zdalnych węzłach {#local-and-remote-node-hosting}

Zarówno `verum studio [WORKSPACE]` (alias `verum playground`), jak i samodzielny
plik wykonywalny `verum-studio` obsługują lokalne sesje na jednym hoście oraz
hosting na zdalnych serwerach programistycznych, kompilacyjnych lub GPU:

| Flaga CLI | Zmienna środowiskowa | Wartość domyślna | Przeznaczenie |
| --- | --- | --- | --- |
| `--host <IP_OR_HOST>` | `VERUM_STUDIO_HOST` | `127.0.0.1` | Adres IP lub nazwa hosta interfejsu nasłuchującego (`127.0.0.1`, `::1`, `0.0.0.0`, `::` albo konkretny adres IP w sieci LAN / WireGuard / Tailscale). |
| `--port <PORT>` | — | `0` | Jawny port nasłuchiwania TCP dla węzłów zdalnych, odwrotnych serwerów proxy lub kontenerów (`0` wybiera wolny port). |
| `--public-origin <ORIGIN>` (powtarzalna) | `VERUM_STUDIO_PUBLIC_ORIGIN` (rozdzielana przecinkami) | *(brak)* | Przypięcie dozwolonych nagłówków `Host` i `Origin` za odwrotnym serwerem proxy HTTPS (np. `https://studio.node1.example.com`). |
| `--token <TOKEN>` | `VERUM_STUDIO_TOKEN` | *(generowany)* | Opcjonalny współdzielony token sesji (`>= 24` drukowalnych znaków bez białych spacji). Gdy zostanie pominięty, Studio generuje podczas uruchamiania nowy 256-bitowy token CSPRNG. |

Domyślnie Studio wiąże się z adresem `127.0.0.1` przy ścisłej ochronie przed
atakami DNS-rebinding i akceptuje zarówno `127.0.0.1:<port>`, jak i
`localhost:<port>`, co działa bezpośrednio przez przekierowanie portów SSH.

**1. Przekierowanie portów SSH (domyślne wiązanie z pętlą zwrotną):**

```bash
# On the remote node
verum studio /srv/project --port 7788

# On your local machine
ssh -L 7788:127.0.0.1:7788 user@remote-node
```

Otwórz wypisany adres URL `http://127.0.0.1:7788/...` (lub
`http://localhost:7788/...`) w lokalnej przeglądarce.

**2. Bezpośrednie wiązanie z interfejsem WireGuard lub Tailscale:**

```bash
verum studio /srv/project \
  --host 100.64.0.12 \
  --port 7788
```

Po związaniu z konkretnym adresem IP innym niż pętla zwrotna bez opcji
`--public-origin`, Studio przypina nagłówek `Host` do tego interfejsu i wymaga,
aby nagłówki `Origin` przeglądarki odpowiadały temu samemu hostowi i portowi.

**3. Odwrotny serwer proxy HTTPS (nginx, Caddy, Traefik, Tailscale Serve):**

```bash
verum studio /srv/project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com \
  --token "$VERUM_STUDIO_TOKEN"
```

Studio przypina zarówno `Host`, jak i `Origin` do zadeklarowanych publicznych
źródeł (origin) i automatycznie wysyła nagłówek `X-Accel-Buffering: no` w
strumieniu Server-Sent Events (`GET /events`), aby odwrotne serwery proxy
dostarczały aktualizacje na żywo bez buforowania.

**4. Wiązanie z interfejsem wieloznacznym (`0.0.0.0` lub `::`) dla kontenerów
lub węzłów zdalnych:**

```bash
verum studio /srv/project \
  --host 0.0.0.0 \
  --port 7788 \
  --token "$VERUM_STUDIO_TOKEN"
```

Po związaniu z adresem wieloznacznym bez `--public-origin`, Studio akceptuje
dowolny składniowo poprawny nagłówek `Host`, pod warunkiem że `Origin`
przeglądarki odpowiada temu samemu hostowi i portowi. Dodawaj `--public-origin`
zawsze wtedy, gdy chcesz ograniczyć `Host` i `Origin` do konkretnych publicznych
punktów końcowych. Podczas uruchamiania Studio wypisuje adres URL dostępu z
tokenem (`http://<bind>/#<token>` lub `<public-origin>/#<token>` obok
`Listening on: http://<bind>`) oraz wyświetla przypomnienie o transporcie w
trybie zdalnym, gdy wiązanie wykracza poza pętlę zwrotną.

:::caution{title="Granice bezpieczeństwa i wykonywania"}
Uwierzytelnianie tokenem Bearer w czasie stałym jest obowiązkowe dla każdego
żądania `/api` oraz `/events`, a żądania CSRF z innych źródeł są odrzucane.
Studio komunikuje się czystym protokołem HTTP na związanym porcie nasłuchującym:
w przypadku udostępniania Studio poza pętlę zwrotną zawsze zakańczaj szyfrowanie
transportu przez odwrotny serwer proxy HTTPS, WireGuard, Tailscale lub tunel
SSH. Przesłane programy wykonują się z uprawnieniami systemowymi konta na
zdalnym hoście — otwieraj i uruchamiaj wyłącznie kod, któremu ufasz. Zewnętrzne
budżety czasu rzeczywistego i rozmiaru wyjścia są limitami zasobów, a nie
piaskownicą systemu operacyjnego. Współbieżna edycja przez wielu użytkowników
nie jest obsługiwana.
:::

## Układanie obszaru roboczego {#arrange-your-workspace}

Strzałki w nagłówkach paneli zwijają Eksploratora i Współpracownika do wąskich
pasków ze statusem plików i agenta, a Wyniki do paska podsumowania. Wybierz
pasek lub strzałkę Wyników, aby przywrócić panel. Przeciągnij separator, aby
zmienić rozmiar panelu; gdy separator ma fokus, użyj klawiszy strzałek, Home lub
End albo Enter, aby go zwinąć. Rozmiary paneli i preferencje zwijania są
zapisywane w tej przeglądarce.
Nagłówek zapewnia dostęp do palety poleceń, przełączników paneli, zmiany motywu
oraz Ustawień. Najedź kursorem na ikonę akcji lub ustaw na niej fokus
klawiaturą, aby zobaczyć jej etykietę. Przycisk motywu przełącza bezpośrednio
między opcjami Systemowy, Jasny i Ciemny; tryb Systemowy podąża za preferencją
systemu operacyjnego.

Studio zachowuje miejsce dla edytora w miarę zwężania okna. Rozwinięcie panelu
bocznego daje mu pierwszeństwo, gdy oba panele boczne nie mogą się zmieścić. Na
małych ekranach używaj dolnej nawigacji do przełączania widoków. W niskich
oknach rozwinięcie Wyników wykorzystuje obszar centralny; ich zwinięcie
przywraca edytor. Paski przewijania pozostają subtelne w stanie spoczynku i
pojawiają się podczas interakcji.

Edytor obsługuje **pasek wielu kart** umożliwiający jednoczesne utrzymywanie
otwartych kilku plików obszaru roboczego, a także ustawienia **rozmiaru
czcionki** i **ligatur programistycznych** w **Ustawieniach** (zapisywane dla
danej przeglądarki wraz z układem paneli i wyborem motywu).

## Polecenia klawiaturowe {#keyboard-commands}

<StudioShot view="commands" hydrate="visible" locale="pl" />

Otwórz **Paletę poleceń** skrótem Command/Ctrl + Shift + P lub jej ikoną w
nagłówku. Wyszukuj po przetłumaczonej nazwie polecenia albo stabilnym
identyfikatorze polecenia, używaj strzałek góra/dół do wyboru i klawisza Enter
do wykonania. Escape zamyka paletę i przywraca fokus. Niedostępne polecenia
pozostają widoczne, ale nie mogą zostać wykonane. Polecenia palety i przyciski
paska narzędzi korzystają z tych samych akcji i sprawdzeń dostępności.

| Akcja | Domyślny skrót |
| --- | --- |
| Paleta poleceń | Command/Ctrl + Shift + P |
| Skróty klawiszowe | F1 |
| Ustawienia | Command/Ctrl + Comma |
| Znajdź plik projektu | Command/Ctrl + P |
| Przełącz Eksplorator | Command/Ctrl + B |
| Przełącz Współpracownika | Command/Ctrl + Shift + B |
| Przełącz Wyniki | Command/Ctrl + J |
| Fokus na edytor / współpracownika / wyniki | Alt + 1 / 2 / 3 |
| Zapisz źródło | Command/Ctrl + S |
| Uruchom źródło (gdy fokus jest w edytorze) | Command/Ctrl + Enter |
| Sprawdź moduł (gdy fokus jest w edytorze) | Command/Ctrl + Shift + Enter |
| Sprawdź deklarację (gdy fokus jest w edytorze) | Alt + Shift + Enter |
| Znajdź w źródle | Command/Ctrl + F |
| Wyszukiwanie w obszarze roboczym | Command/Ctrl + Shift + F |
| Przejdź do wiersza | Alt + G |
| Przejdź do definicji | F12 |
| Podgląd definicji | Alt + F12 |
| Przejdź do implementacji | Alt + Shift + F12 |
| Znajdź wszystkie odwołania | Shift + F12 |
| Symbole dokumentu / Symbole obszaru roboczego | Command/Ctrl + Shift + O / Alt + Shift + O |
| Hierarchia wywołań | Alt + Shift + H |
| Pokaż typ i dokumentację | Command/Ctrl + Shift + Space |
| Nawiguj wstecz / dalej | Ctrl + F12 / Ctrl + Shift + F12 |
| Następna / poprzednia diagnostyka w edytorze | F8 / Shift + F8 |
| Zmień nazwę symbolu w plikach | F2 |
| Formatuj dokument | Alt + Shift + F |
| Żądaj uzupełnienia | Ctrl + Space |
| Przełącz punkt przerwania | F9 |
| Debugger: kontynuuj / krok nad / krok do / krok z / zatrzymaj | F5 / F10 / F11 / Shift + F11 / Shift + F5 |
| Otwórz Proof Infoview i mapę cieplną CBGR | Alt + Shift + P |
| Inspekcja analizy ucieczki CBGR | Alt + Shift + E |
| Awansuj bezpieczną referencję CBGR (`&T` → `&checked T`) | Alt + Shift + C |
| Wyślij wiadomość do agenta (gdy fokus jest w edytorze wiadomości) | Command/Ctrl + Enter |

**Pokaż typ i dokumentację** otwiera to samo okno podglądu LSP, którego używa
mysz, wraz ze sformatowanymi sygnaturami i dokumentacją. Naciśnij Escape, aby je
zamknąć. Przesunięcie kursora lub edycja dokumentu zamyka wyskakujące okno
klawiaturowe. Polecenie to jest także dostępne w palecie i może zostać
przypisane do innego skrótu.

**Formatuj dokument** korzysta ze wspólnej operacji formatowania Verum LSP i
skonfigurowanego pliku wykonywalnego Verum. Edytuje bieżący bufor bez
zapisywania i tworzy jeden krok cofania. Jeśli dokument zmieni się w trakcie
formatowania, Studio odrzuca nieaktualny wynik. Nieprawidłowe zakresy,
nakładające się edycje oraz edycje rozcinające znak Unicode są odrzucane przed
zastosowaniem jakiejkolwiek zmiany. Formater utrzymuje komentarze przy tych
samych tokenach kodu i zachowuje pisownię literałów. Sortowanie importów jest
pomijane w plikach zawierających komentarze lub tokeny wielowierszowe. Błąd
formatera zgłasza swoją przyczynę i pozostawia bufor bez zmian.

Otwórz **Ustawienia → Skróty klawiszowe** lub naciśnij F1, aby wyszukiwać,
edytować lub resetować przypisania. Wprowadź kombinację taką jak `Mod+Shift+K`
lub `F6`, a następnie naciśnij Enter w tym polu lub wybierz ikonę Zastosuj.
`Mod` podąża za platformą: Command na macOS i Ctrl w pozostałych systemach.
`Ctrl` i `Meta` wybierają jawne modyfikatory; `Alt` i `Shift` mogą
doprecyzowywać klawisz. Znaki interpunkcyjne używają fizycznych nazw klawiszy,
takich jak `Slash` lub `Comma`. Przypisania śledzą fizyczne pozycje klawiszy
niezależnie od układu klawiatury. Puste przypisanie wyłącza skrót; reset
przywraca wartość domyślną. Pierwotne kombinacje Studio pozostają zarezerwowane
po zmianie przypisania, aby nie wywoływały nieoczekiwanie akcji przeglądarki,
takich jak Zapisz stronę.

Konfliktujące przypisania Studio w nakładających się kontekstach są odrzucane.
Edytor kodu i edytor wiadomości agenta mogą współdzielić skrót, ponieważ ich
konteksty wprowadzania są rozdzielne. Podstawowe polecenia edytora, w tym
cofanie, ponawianie, wyszukiwanie i uzupełnianie, uczestniczą w tym rejestrze;
ich poprzednie przypisania przestają działać po zmianie. Natywne zaznaczanie
tekstu, ruch kursora i pozostałe skróty edycyjne działają nadal. Niestandardowe
przypisania mają pierwszeństwo przed tymi domyślnymi ustawieniami edytora.
Rezerwacje przeglądarki i systemu operacyjnego mogą nadal uniemożliwić dotarcie
niektórych kombinacji do strony.

Preferencje są przechowywane w tej przeglądarce. Etykietki narzędzi i
podpowiedzi skrótów dla ułatwień dostępu odzwierciedlają aktywne przypisania.
Okna dialogowe i kompozycja metod wprowadzania (IME) wstrzymują obsługę skrótów
obszaru roboczego. Tab przełącza między kontrolkami; w drzewie plików, kartach
wyników i na separatorach z fokusem używaj klawiszy strzałek. Escape, a
następnie Tab pozwala opuścić edytor bez wstawiania wcięcia. Lokalne kontrolki
drzewa i palety również uwzględniają kompozycję metod wprowadzania oraz dokładne
modyfikatory klawiszy. Przytrzymanie Enter nie otwiera wielokrotnie plików ani
nie wykonuje wielokrotnie poleceń palety; nawigacja strzałkami może się
powtarzać. W drzewie plików Alt + Enter otwiera podgląd zmian zmodyfikowanego
pliku i nie robi nic dla pliku niezmienionego.

## Nawigacja po projekcie i przeglądanie zmian {#navigate-a-project-and-review-changes}

Nawigacja po kodzie źródłowym przechowuje lokalizacje w plikach i zaznaczenia
dla bieżącej sesji. Użyj ikon Wstecz/Dalej lub przypisanych im poleceń
klawiaturowych, aby wracać z definicji, diagnostyki i odnośników architektury.
Edycje przeliczają lokalizacje w bieżącym buforze. Anulowanie przełączenia pliku
zachowuje wersję roboczą i cel w historii. Jeśli zapisany plik zmienił się
zewnętrznie, Studio otwiera bieżące źródło i informuje, że nie przywróciło
nieaktualnego zaznaczenia. Polecenia te można ponownie przypisać w **Ustawienia
→ Skróty klawiszowe**.

Eksplorator ładuje katalogi w momencie ich rozwijania i obsługuje zarządzanie
plikami obszaru roboczego (**tworzenie**, **zmianę nazw** oraz **usuwanie**
plików i folderów, z potwierdzeniem oraz walidacją bezpieczeństwa ścieżek).
Zamknięte poddrzewa nie wymagają początkowego skanowania rekurencyjnego. Stan
rozwinięcia folderów jest zapamiętywany dla każdego obszaru roboczego. Używaj
klawiszy strzałek do nawigacji, Lewo/Prawo do zwijania lub rozwijania, Enter do
otwierania pliku oraz Home/End do przejścia do pierwszej lub ostatniej widocznej
pozycji. Wpisanie prefiksu nazwy pliku przenosi fokus w obrębie widocznego
drzewa. **Zwiń foldery** przywraca widok główny.

Filtr plików wyszukuje ścieżki w całym projekcie, w tym w zamkniętych folderach.
Po naciśnięciu Command/Ctrl + P wpisz ścieżkę i naciśnij Enter, aby otworzyć
pierwszy pasujący plik. Strzałki Dół/Góra przenoszą fokus na pierwszą/ostatnią
widoczną pozycję drzewa w celu dalszej nawigacji klawiaturą. Wyniki zachowują
hierarchię folderów. Wyszukiwanie zatrzymuje się po 200 trafieniach lub 50 000
odwiedzonych wpisów i zgłasza obcięcie; zawęź zapytanie, aby ograniczyć wynik.
Pojedynczy katalog może zawierać najwyżej 10 000 udostępnionych wpisów. Ukryte
ścieżki, dowiązania symboliczne, `target`, `node_modules` oraz `llvm` są
wykluczone z nawigacji.

**Zmiany** filtrują drzewo do zmian Git, w tym plików usuniętych i
nieśledzonych. Liczniki folderów sumują zmienione elementy potomne. Dwuznakowe
oznaczenia zachowują oddzielnie status indeksu i drzewa roboczego Git: `M`
oznacza zmodyfikowany, `A` dodany, `D` usunięty, `R` ze zmienioną nazwą, a `??`
nieśledzony; kropka oznacza brak zmian po danej stronie. Stany konfliktów
pozostają widoczne. Stopka odróżnia gałąź Git, obszar roboczy bez Git oraz
niedostępny podgląd Git.

Wybierz oznaczenie zmiany lub naciśnij Alt+Enter na zmienionym pliku, aby go
przejrzeć. **Przygotowane (Staged)** porównuje indeks z HEAD; **Drzewo robocze**
porównuje zapisane pliki z indeksem. Plik nieśledzony wyświetla cały swój
zapisany tekst. Niezapisane wersje robocze w edytorze mają osobną kropkę i nie
wchodzą w skład żadnego z porównań Git. Z widoku zmian Studio obsługuje
bezpośrednie **dodawanie do poczekalni** (`workspace.git_stage`), **wycofywanie
z poczekalni** (`workspace.git_unstage`) oraz **zatwierdzanie**
(`workspace.git_commit`) przejrzanych zmian; destrukcyjne operacje resetowania i
odrzucania pozostają poza Studio.
Status odświeża się automatycznie przez zdarzenia obszaru roboczego na żywo, gdy
strona jest widoczna; **Odśwież pliki** wymusza natychmiastową aktualizację.
Odświeżenie zachowuje istniejące wiersze plików, fokus klawiatury i przyciski
przeglądu zmian. Jeśli plik z fokusem zniknie, fokus przenosi się na zachowany
element nadrzędny lub sąsiedni wiersz; puste drzewo przywraca fokus do filtra
plików.
Status Git i łatki opisują moment ich odczytu, a nie atomową migawkę
repozytorium.

### Punkty kontrolne i wyszukiwanie w obszarze roboczym {#checkpoints-and-workspace-search}

**Wyszukiwanie w obszarze roboczym** (`Command/Ctrl + Shift + F`) otwiera
dokowalny panel wyszukiwania w zapisanych plikach obszaru roboczego z obsługą
wyrażeń regularnych, dopasowania całych słów, przełączników czułości na wielkość
liter oraz filtrów ścieżek uwzględnianych/wykluczanych. Wybranie trafienia
przenosi bezpośrednio do pliku i wiersza.

**Punkty kontrolne** zapisują migawki stanu plików obszaru roboczego w katalogu
`.verum-studio/checkpoints/`, umożliwiając bezpieczne eksperymentowanie przed
szerokimi edycjami lub refaktoryzacjami:

- `checkpoint.create` zapisuje nazwaną migawkę śledzonych plików obszaru
  roboczego.
- `checkpoint.list` przegląda zachowane punkty kontrolne wraz ze znacznikami
  czasu i liczbą plików.
- `checkpoint.diff` wyświetla na żywo podgląd zunifikowanej różnicy (unified
  diff) między punktem kontrolnym a bieżącym obszarem roboczym.
- `checkpoint.restore` przywraca pliki do punktu kontrolnego i czysto
  przeładowuje dotknięte otwarte karty edytora.

Edycje wieloplikowe (takie jak zmiana nazwy `F2` między plikami oraz
zweryfikowane zestawy edycji agenta) tworzą automatyczny punkt kontrolny przed
zastosowaniem zmian na dysk.

Studio utrzymuje również obserwatora systemu plików połączonego z serwerem
językowym (`didChangeWatchedFiles`) i wypycha diagnostykę na żywo, zdarzenia
obserwatora, aktualizacje Git oraz powiadomienia o debugowaniu i testach do
połączonych kart przez uwierzytelniony strumień Server-Sent Events
(`GET /events`).

Nadzorowane narzędzia agenta `verum_files` i `verum_changes` korzystają z tych
samych usług katalogów, wyszukiwania ścieżek i Git. Wykrywanie plików w systemie
plików nie stanowi potwierdzenia analizy kompilatora ani pokrycia dowodowego.
Propozycje zmian źródeł Verum zachowują swoją możliwość operowania wyłącznie na
kodzie źródłowym oraz sprawdzanie rewizji.

Otwieranie, ponowne ładowanie lub tworzenie dokumentu sprawdza, czy bieżąca
wersja robocza nie uległa zmianie podczas oczekiwania na odczyt lub
potwierdzenie. Jeśli nadal piszesz, Studio zachowuje tę wersję roboczą i
informuje, że operację trzeba ponowić. Zapisanie wersji roboczej również
zachowuje edycje wprowadzone w trakcie trwania żądania zapisu.

## Przeglądanie lintu projektu {#review-project-lint}

<StudioShot view="diagnostics" hydrate="visible" locale="pl" />

Otwórz **Wyniki → Diagnostyka** i wybierz **Lint projektu**. Studio skanuje
zapisane źródła Verum w całym obszarze roboczym i stosuje konfigurację lintu
każdego pakietu. Wyszukuj po ścieżce pliku, regule, komunikacie lub sugestii.
Wybierz poziom ważności, aby zawęzić wyniki. Karta wyświetla liczbę dopasowań i
sumę całkowitą, gdy filtr jest aktywny. Podsumowanie pokazuje również, ile
dopasowań jest na ekranie oraz ile plików zaakceptował parser. Wybierz
znalezisko, aby otworzyć jego lokalizację w źródle.

Używaj podwójnych cudzysłowów, aby wyszukać dokładną frazę w jednym polu. Możesz
łączyć frazę z oddzielnymi słowami. Na przykład `main.vr "unused import"`
dopasowuje ścieżkę oraz frazę w tym samym znalezisku. Dopasowywanie ignoruje
wielkość liter. Otwierający cudzysłów grupuje resztę tekstu podczas wpisywania.

Naciśnij **Enter** w polu wyszukiwania projektu, aby otworzyć pierwsze
wyświetlone znalezisko. **Shift + Enter** otwiera ostatnie wyświetlone
znalezisko. Wybierz **Pokaż więcej znalezisk**, aby włączyć następną grupę do
nawigacji klawiaturą.

Użyj **Kopiuj widoczną diagnostykę** obok filtrów projektu, aby skopiować
wyświetlone znaleziska w kolejności. **Pokaż więcej znalezisk** dodaje kolejne
dopasowania do raportu. Każdy wpis zawiera ważność, regułę, ścieżkę względną
względem obszaru roboczego i komunikat, a także numer wiersza i kolumny liczony
od jedynki oraz **Sugerowaną akcję**, gdy jest dostępna. Raport pomija ładunki
edycji, skróty źródeł oraz niezapisane zmiany. Odśwież inspekcję po zmianie
zapisanych źródeł.

Rozwiń **Pliki, których nie udało się sparsować**, aby otworzyć dowolny
dotknięty plik, nawet gdy jego znaleziska są odfiltrowane lub znajdują się na
dalszej stronie. Jeśli parsowanie pliku nie powiodło się, a raport nie zawiera
dla niego diagnostyki parsera, Studio zlicza dla tego pliku jeden błąd. Reguły
skanujące tekst mogą nadal zgłaszać inne znaleziska.

**Sugerowana akcja** wyświetla poradę lintera pod komunikatem. Gdy linter
dostarcza także edycje, wybierz **Przejrzyj sugerowaną edycję**, aby sprawdzić
dokładny tekst, który reguła zamierza zmienić. **Zastosuj w edytorze** tworzy
pojedynczą edycję możliwą do cofnięcia. Zapisz plik, gdy zmiana będzie gotowa.
Jeśli źródło zmieniło się po inspekcji, odśwież raport przed zastosowaniem
edycji.

Paleta poleceń udostępnia **Sprawdź projekt linterem**. Agenci używają
`verum_lint`, a klienci wiersza poleceń `verum lint --inspect`. Każdy raport
zawiera skrót SHA-256 źródła oraz zakresy edycji UTF-16 dla każdego dotkniętego
pliku. W raporcie JSON opcjonalne pole `finding.suggestion` przechowuje zwykły
tekst. Znalezisko może mieć sugestię bez edycji możliwych do automatycznego
zastosowania. Serwer językowy umieszcza sugestię w osobnym wierszu komunikatu
diagnostycznego.

### Natywny moduł uruchamiania testów {#native-test-runner}

Studio integruje **Natywny moduł uruchamiania testów (Native Test Runner)** w
panelu Wyników do wykrywania i uruchamiania zestawów `@test` w całym obszarze
roboczym bez opuszczania edytora. Filtruj testy po nazwie lub module, sprawdzaj
status zaliczenia/niepowodzenia/pominięcia oraz diagnostykę błędów dla każdego
testu i przechodź bezpośrednio do asercji, które zawiodły. Agenci wywołują ten
sam mechanizm poprzez `verum_test`.

## Wybór języka interfejsu {#choose-an-interface-language}

Otwórz **Ustawienia**, aby wybrać język angielski lub rosyjski oraz sprawdzić
ścieżkę obszaru roboczego, adres serwera i stan połączenia.
Studio początkowo dostosowuje się do obsługiwanego języka przeglądarki i
zapamiętuje jawny wybór. Przełączenie aktualizuje interfejs, etykiety ułatwień
dostępu i wyszukiwanie w edytorze bez przeładowywania obszaru roboczego ani
odrzucania wersji roboczych, historii cofania czy aktywnych operacji. Kod
źródłowy, diagnostyka kompilatora, raporty dowodowe i odpowiedzi agentów
zachowują swój oryginalny tekst.

## Inspekcja kompilacji biblioteki standardowej {#inspect-a-standard-library-build}

W **Ustawienia → Raport biblioteki standardowej** wybierz lokalny dziennik
kompilacji z pojedynczym wierszem `[stdlib-unavailable]` lub plik JSON
zawierający raport z tego wiersza. Przeglądarka odczytuje wybrany plik lokalnie.
Sumy opisują kompilację, która wygenerowała raport. Pusta lista oznacza, że
zachowanie w czasie wykonania nie zostało przetestowane.

Filtruj po dowolnym fragmencie nazwy modułu, funkcji lub operacji. Wyszukiwanie
ignoruje wielkość liter. Pasujące grupy rozwijają się, a przefiltrowana liczba
pojawia się oddzielnie od sum kompilacji. Każdy wpis podaje przesunięcie bajtowe
w źródle modułu użytym w tej kompilacji. **Wyczyść filtr** przywraca poprzednie
grupy. Wybranie innego bieżącego raportu czyści wyszukiwanie.

Aby porównać kompilacje, wybierz starszy plik w polu **Poprzedni raport
(opcjonalnie)**. Studio wymienia, które operacje się pojawiły, które zniknęły, a
które pozostały. Grupuje powtarzające się wywołania według modułu, funkcji i
operacji. Przesunięcie wywołania pod inny offset bajtowy pozostawia jego licznik
bez zmian.

Porównanie obejmuje oba pełne raporty. Pole wyszukiwania filtruje wyłącznie
bieżący raport. Wybierz **Usuń poprzedni raport**, aby wrócić do pojedynczej
kompilacji. Wywołanie może zniknąć, gdy moduł opuści kompilację, dlatego użyj
osobnego testu uruchomieniowego, aby potwierdzić, że dana funkcja działa.

## Praca ze skryptem {#explore-a-script}

Startowy eksperyment to kompletny skrypt Verum:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Wybierz **Uruchom**, aby wykonać go przez punkt wejścia skryptowego stdin w CLI.
Wynik to `42`. Przesłany bufor jest wykonywany nawet wtedy, gdy nie został
jeszcze zapisany. Tryb skryptowy używa tej samej implementacji języka i
biblioteki standardowej co CLI; Studio nie tłumaczy eksperymentów na inny język.

Otwórz **Opcje wykonywania**, aby wybrać **Tryb źródła**, budżet czasu
rzeczywistego i uprawnienia skryptu. **Deklaracje źródłowe** zachowują składnię
modułu i rozpoznają nagłówek skryptu. **Wejście skryptowe** jawnie zezwala na
instrukcje najwyższego poziomu w bieżącym dokumencie. Wybór ten dotyczy
jednocześnie analizy w edytorze, Uruchomienia i Sprawdzenia; nie zmienia sposobu
parsowania importowanych plików. Wybór obowiązuje przez czas trwania bieżącej
karty przeglądarki. Użyj nagłówka skryptu, gdy intencja musi podróżować razem z
plikiem. Operacje dowodzenia wymagają **Deklaracji źródłowych**.

**Domyślne ustawienia źródła / CLI** zachowują politykę frontmattera z CLI; bez
jawnej polityki wykonanie może być nieograniczone. **Odmów wszystkich
uprawnień** przekazuje `--deny-all`, czyszcząc uprawnienia, w tym te z
frontmattera. **Zezwól na wszystkie uprawnienia** przekazuje `--allow-all`. Są
to mechanizmy polityki interpretera, a nie izolacja na poziomie systemu
operacyjnego: pokrycie zależy od operacji uruchomieniowej i nie ogranicza
każdego wywołania FFI ani zagnieżdżonej ścieżki wykonania. Uruchamiaj wyłącznie
zaufany kod.

**Sprawdź plan uruchomienia** pokazuje skrót źródła, plik wykonywalny, budżet i
wybrany tryb bez uruchamiania procesu. Edycja źródła lub ustawień wykonania
unieważnia wyświetlony plan. Każde uruchomienie zachowuje ten sam kontrakt w
swoim potwierdzeniu wykonania (receipt); starsze potwierdzenie bez zapisanego
trybu uprawnień jest pokazywane jako **Niezapisano**. Sprawdzenia modułów i
dowodów odrzucają nadpisania uprawnień skryptu zamiast po cichu je ignorować.
Narzędzia agenta korzystają z tego samego planera i mechanizmu uruchamiającego:
`verum_plan` sprawdza żądanie, podczas gdy samo wykonanie nadal przechodzi przez
istniejący proces przeglądu przez człowieka.

**Sprawdź moduł** uruchamia `verum check` na migawce źródła. Użyj go dla kodu
źródłowego modułu, takiego jak:

```verum
fn main() {
    print(42);
}
```

Nagłówek skryptu wybiera parsowanie skryptowe dla CLI, LSP i Studio. Gołe
instrukcje najwyższego poziomu wymagają w Studio trybu **Wejście skryptowe**.
Przełączenie trybu unieważnia analizę i plany nawet wtedy, gdy bajty źródła
pozostają niezmienione. Potwierdzenia wykonania zapisują tryb: inny tryb lub
starsze potwierdzenie bez zapisanego trybu nie mogą zostać przedstawione jako
dowód dla bieżącego dokumentu.

Studio serializuje własne zapisy i przed zastąpieniem pliku porównuje rewizję na
dysku z rewizją, którą otworzyłeś. Wykryta edycja zewnętrzna odrzuca zapis i
pozostawia Twoją wersję roboczą do przejrzenia. Jest to optymistyczne wykrywanie
konfliktów: niezależny proces zapisujący nadal może wyścignąć operację
zastąpienia w systemie plików. Unikaj równoczesnych zapisów podczas stosowania
zmian. Edytor otwiera i zapisuje także zwykłe tekstowe pliki projektu w UTF-8 o
rozmiarze do 512 KiB. Uruchom, Sprawdź i Udowodnij dotyczą źródeł `.vr`;
pomocnicze pliki tekstowe korzystają ze zwykłej edycji tekstu bez diagnostyki
Verum. Ukryte ścieżki, przechodzenie do katalogu nadrzędnego, zawartość binarna
oraz dowiązania symboliczne są odrzucane.

## Interaktywny debugger VBC {#interactive-vbc-debugger}

Studio zawiera zintegrowany **interaktywny debugger VBC (kodu bajtowego Verum)
Poziomu 0** do krokowego wykonywania programów Verum bezpośrednio z edytora:

- **Punkty przerwania**: Kliknij margines edytora lub naciśnij **F9**, aby
  przełączyć punkty przerwania w wierszach wykonywalnych.
- **Sterowanie wykonaniem**: Uruchom lub kontynuuj klawiszem **F5**, wykonaj
  krok nad (**F10**), krok do (**F11**), krok z (**Shift + F11**), zatrzymaj
  (**Shift + F5**) albo wstrzymaj uruchomioną sesję (`debug.pause`).
- **Stos wywołań, zmienne i rejestry**: Sprawdzaj aktywne ramki stosu, lokalne
  wiązania i rejestry VBC przy każdym zatrzymaniu. Referencje CBGR (referencje
  generacyjne oparte na uprawnieniach) wyświetlają wbudowane **znaczniki
  referencji CBGR** pokazujące poziom (`&T`, `&checked T`, `&unsafe T`), rodzaj
  referencji, generację, epokę, uprawnienia oraz stan żywotności.
- **Konsola i ewaluator wyrażeń**: Śledź przechwycone wyjście `stdout` i
  `stderr` na żywo obok **ewaluatora wyrażeń** (`debug.evaluate`) do odpytywania
  wartości w aktywnej ramce.
- **Liczniki telemetrii CBGR**: Monitoruj na żywo liczbę sprawdzeń CBGR, podział
  na poziomy oraz liczbę błędów na pasku telemetrii debuggera podczas wykonania.

## Inspekcja diagnostyki uruchomieniowej {#inspect-runtime-diagnostics}

Wybierz **Uruchom z diagnostyką uruchomieniową** w palecie poleceń albo włącz
**Rejestruj diagnostykę uruchomieniową** w Opcjach wykonywania. Polecenie to
może mieć własny skrót w Skrótach klawiszowych. Nadzorowane narzędzie agenta
`verum_run` przyjmuje tę samą opcję `runtime_diagnostics: true` i zwraca to samo
potwierdzenie wykonania. Użyj pliku wykonywalnego Verum obsługującego flagę
`--runtime-report`.

**Pomiary wywołań metod** rejestrują wykonane wywołania VBC `CallM` w tym
interpreterze. Każdy wiersz identyfikuje instancję modułu, wywołującego, pozycję
w kodzie bajtowym, selektor metody i wynik, wraz z liczbą wywołań oraz
łącznym/maksymalnym czasem obsługi w nanosekundach. Wiersze są posortowane
według łącznego czasu obsługi. Jest to czas wewnątrz procedury obsługi wywołania
metody: wywołanie wchodzące w ramkę innej funkcji nie obejmuje późniejszego
wykonania tej funkcji. Synchroniczne wywołania zagnieżdżone mogą się nakładać,
więc zsumowanie wszystkich wierszy nie daje łącznego czasu programu. Ograniczony
zrzut zachowuje do 64 unikalnych wierszy miejsce/wynik i jawnie raportuje
pominięte wywołania. Wywołania rozwiązane statycznie oraz inne instrukcje nie są
zliczane jako `CallM`.

Operacja zachowuje ograniczony raport błędów CBGR zwróconych przez dyspozytor
tablicowy tego interpretera. Sprawdzaj rodzaj błędu, rejestr lub
nieprzezroczysty adres, wartości generacji lub epoki (gdy są dostępne), funkcję
oraz lokalizację w kodzie bajtowym. Liczniki pozostają łańcuchami dziesiętnymi,
aby czytniki JSON ich nie zaokrąglały. Raport określa, czy sprawdzenia CBGR były
włączone w momencie rozpoczęcia rejestracji. Zachowywanych jest najwyżej 256
obserwacji dyspozycji; pełny zrzut jawnie raportuje pominięte obserwacje.
Pojedynczy błąd może pojawić się na kilku granicach wywołań.

**Kolejka zadań** pokazuje migawkę do 64 ostatnich zadań kooperatywnych, w tym
zadań, których uchwyty zostały odrzucone. Każdy wiersz zachowuje identyfikator
zadania, bieżący status planisty oraz rzeczywistą funkcję wejściową, jeśli
wejście w ramkę nastąpiło. Zadania zakończone błędem pokazują ten sam
zarejestrowany błąd interpretera, który otrzymuje oczekujący wywołujący. Tekst
błędu jest ograniczony do 2048 bajtów UTF-8; obcięcie oraz pominięte starsze
zadania są wykazywane jawnie. Ukończone zadanie może zwrócić wartość błędu
aplikacji. Ukończenie nie stanowi dowodu poprawności.

Migawka jest zbierana w momencie zakończenia uruchomienia CLI; nie jest to
telemetria na żywo z działającego serwera. Zadania typu nursery oraz natywne
wątki robocze znajdują się poza zakresem tego zrzutu. Starszy plik wykonywalny
może całkowicie pomijać obserwacje zadań; ich brak nie oznacza, że nie
uruchomiono żadnego zadania. Rejestracja nie zmienia szeregowania, nie propaguje
błędu odłączonego zadania do rodzica ani nie skraca czasu życia uchwytów zadań.

Zserializowany raport JSON ma wspólny limit **1 MiB**. Escapowanie JSON wlicza
się do tego limitu. W razie potrzeby eksport usuwa całe obserwacje i raportuje
osobne liczniki pominiętych rekordów CBGR, miejsc metod oraz wyników zadań. Są
to wartości dodatkowe względem liczników pominiętych wywołań i starszych zadań z
samej rejestracji. Zachowane błędy i pomiary nie są przepisywane, aby zmieścić
się w limicie. Tożsamość źródła i uruchomienia pozostaje nienaruszona. Rekordy
CBGR i metod zachowują swój pierwotny prefiks; rekordy zadań zachowują najnowsze
wpisy. Puste sekcje z pominięciami nie dowodzą, że nie wystąpiły żadne błędy.

Koperta `verum.runtime-report/2` wymaga rozliczenia `export_loss`, w tym
liczników zerowych. Studio odczytuje również raporty wersji 1, których brakujące
rozliczenie eksportu nie daje gwarancji budżetu bajtowego. Odbiorcy rozumiejący
wyłącznie wersję 1 muszą odrzucać wersję 2 zamiast po cichu ignorować jej
metadane o stratach.

Raport musi zgadzać się zarówno z identyfikatorem operacji, jak i ze skrótem
przesłanego źródła. Brakujące, uszkodzone lub niezgodne raporty pozostają
niedostępne. Nie mogą zamienić się w pusty udany zrzut. Są to rekordy
diagnostyczne z zaufanego procesu lokalnego, a nie odporne na manipulację
certyfikaty dla wrogich programów.

**Pokaż wiersz źródłowy** otwiera zapisany plik obszaru roboczego, gdy dokładny
wpis mapy źródeł go identyfikuje. Studio sprawdza rewizję źródła przed
zaznaczeniem wiersza i uwzględnia syntetyczny nagłówek skryptu dodawany przez
CLI. Dla zależności i pamięci podręcznej kodu bajtowego bez pasującej mapy
źródeł raport wyświetla lokalizacje w kodzie bajtowym.

Zrzut ten nie śledzi czasów życia alokacji, udanych sprawdzeń referencji, innych
instancji interpretera ani wykonania natywnego/AOT. Pusty zrzut CBGR bez
pominięć rejestracji lub eksportu oznacza, że nie zaobserwowano żadnego objętego
nim błędu CBGR; nie jest to dowód bezpieczeństwa pamięci.

## Inspekcja dowodów weryfikacyjnych {#inspect-proof-evidence}

<StudioShot view="proof" hydrate="visible" locale="pl" />

Otwórz przykład `identity`. W **Opcjach wykonywania** wybierz **Twierdzenie
logiczne** w polu **Zakres dowodu**, wybierz `identity` w polu **Deklaracja
dowodu** i kliknij **Sprawdź deklarację**:

```verum
theorem identity(A: Type, x: A): A proof = x;
```

Proces roboczy źródeł sprawdza tę deklarację przy użyciu jawnego
[profilu logicznego `verum-source-pi-id/1`](./native-proof-replay.md).
Lista wyboru deklaracji pochodzi z bieżącej analizy kompilatora. Oferuje
twierdzenia logiczne, lematy i wnioski dla zakresu logicznego oraz funkcje z
warunkami końcowymi dla zakresu skończonego. Aksjomaty i niejednoznaczne
duplikaty nazw nie są oferowane. Wykrycie deklaracji nie oznacza, że jest ona
obsługiwana lub udowodniona; wybrany weryfikator sprawdza ją niezależnie.

Studio zapamiętuje zakres dowodu i wybór osobno dla każdego dokumentu w ramach
połączonej sesji. Pojedynczy jednoznaczny cel jest wybierany przy pierwszym
użyciu. Edycja unieważnia akcje dowodowe do czasu nadejścia świeżej analizy.
Usunięcie lub zmiana nazwy wybranej deklaracji wymaga wskazania bieżącego celu;
Studio nie podstawia automatycznie innej deklaracji. Zablokowanie sesji czyści
wybory.

Zmiana termu dowodowego z `x` na `A` powoduje odrzucenie. Jest to osąd dowodu
logicznego; nie ustanawia on zgodności z implementacją uruchomieniową ani
empirycznej użyteczności.

Aby sprawdzić ciało zwykłej funkcji oraz jej kontrakty, wybierz **Skończony
kontrakt funkcji** i wskaż funkcję.
[Skończony profil źródłowy](./native-proof-replay.md#finite-source-function-contracts)
sprawdza funkcje boolowskie oraz funkcje operujące na wariantach bezpólnych
(fieldless-variant), w tym strzeżone wywołania pomocników z kontraktami.
Pomyślny wynik wymienia sprawdzone kontrakty funkcji oraz zobowiązania wywołań
wraz z ich właścicielami i wywoływanymi funkcjami. Rozwiń **Pełny raport
weryfikatora**, aby przejrzeć dokładne zakresy źródłowe i pakiet dowodowy.

Dla skończonego kontraktu włącz **Sprawdź dopuszczalność wejść**, aby zażądać
osobnego dowodu, że pewne argumenty spełniają `requires`. Jeśli dziedzina jest
pusta, Studio oznacza to sprawdzenie jako niezaliczony test nawet wtedy, gdy
sama implikacja jest prawdziwa. Uruchom sprawdzenie ponownie, aby potwierdzić
zapisany wynik.

Użyj **Pokaż lokalizację dowodu** obok deklaracji, zobowiązania lub
zlokalizowanej diagnostyki, aby zaznaczyć jej dokładne źródło. Zobowiązania
wywołań wskazują miejsce wywołania; kontrakty funkcji wskazują swoją deklarację.
Nawigacja może ponownie otworzyć zapisany plik. Studio weryfikuje skróty źródła
i zakresów, zachowuje granice znaków Unicode i ponownie sprawdza rewizję edytora
przed przesunięciem zaznaczenia.

Każdy wynik rejestruje wybrany profil, deklarację i rewizję źródła. Edycja
bufora oznacza starszy wynik jako należący do innej rewizji. Studio waliduje
odpowiedź procesu roboczego względem tego żądania, bieżących tożsamości
elaboratora źródeł i natywnego weryfikatora oraz kompletnych, spójnych natywnych
dowodów. Zakresy deklaracji i zależności muszą mieć skrót zgodny z przechwyconym
źródłem; zakresy wywołań muszą leżeć wewnątrz przechwyconej deklaracji
nadrzędnej i odnosić się do przechwyconej funkcji wywoływanej. Sam kod wyjścia
zero lub pole statusu `verified` nie wystarczą. Zachowany sukces pozbawiony tego
powiązania — w tym dowody z innej wersji weryfikatora — staje się
nierozstrzygnięty po przywróceniu. Skonfigurowany proces roboczy oraz lokalny
magazyn dowodów pozostają zaufane; te sprawdzenia spójności nie są podpisami
cyfrowymi ani niezależnym dowodem poprawności implementacji procesu roboczego.

Nieobsługiwane konstrukcje źródłowe pozostają odróżnione od odrzuconych
kontraktów. Awaria procesu roboczego, niezgodny lub brakujący raport daje wynik
nierozstrzygnięty; wyczerpanie limitu zasobów nie jest odrzuconym twierdzeniem.
Artefakty dowodowe mają własny budżet wyjścia procesu roboczego źródeł,
oddzielny od zwykłego tekstu procesu, dzięki czemu kompletne sprawdzone pakiety
nie są obcinane do limitu strumienia konsoli. Studio dekoduje raporty procesu
roboczego (`SourceReport::decode_for`) oraz utrwalone potwierdzenia zadań
dowodowych (`decode_bounded_json` z limitami strukturalnymi
`RECEIPT_JSON_NESTING_LIMIT` oraz `AdmissionLimits`) poprzez ograniczone
iteracyjne sprawdzanie koperty JSON na zwykłych stosach, więc głębokie raporty
dowodowe przekraczające 128 kontenerów JSON przechodzą walidację czysto zarówno
na żywo, jak i po przeładowaniu po restarcie.

### Proof Infoview i mapa cieplna CBGR {#proof-infoview-and-cbgr-heatmap}

Obok odtwarzania dowodów powiązanego ze źródłem, Studio udostępnia dwa
działające na żywo panele metod formalnych zasilane analizą kompilatora:

- **Interaktywny Proof Infoview** (**Alt + Shift + P**): Podąża za kursorem
  wewnątrz twierdzeń, lematów i funkcji z kontraktami, wyświetlając otwarte cele
  dowodowe, hipotezy oraz niezależne od solvera sugestie taktyk. Wbudowany
  **REPL testowania taktyk** pozwala wypróbować kandydatów taktyk na bieżącym
  celu bez modyfikowania bufora, a banery uczciwości ujawniają wszelkie
  ostrzeżenia o **aksjomatach przechodnich** lub **nieudowodnionych
  zależnościach** (`admit` / `sorry` / niezweryfikowani wywoływani) wpływających
  na deklarację.
- **Analiza ucieczki i mapa cieplna referencji CBGR** (**Alt + Shift + E** dla analizy ucieczki; **Alt + Shift + P** dla Proof Infoview i mapy cieplnej CBGR): Nakłada poziomy
  analizy ucieczki (escape analysis) bezpośrednio w edytorze, dzięki czemu można
  jednym rzutem oka odróżnić domyślne referencje `&T` (Poziom 0), udowodnione
  przez kompilator `&checked T` (Poziom 1) oraz `&unsafe T` (Poziom 2). Dla
  referencji udowodnionych przez kompilator jako bezpieczne względem ucieczki
  naciśnij **Alt + Shift + C** (lub użyj wbudowanej akcji kodu), aby jednym
  kliknięciem bezpiecznie awansować `&T` do `&checked T`.

## Praca z agentem {#work-with-an-agent}

W panelu Współpracownika wybierz dostawcę, a następnie **Połącz**. Codex
korzysta z lokalnego Codex CLI z app-server v2 i dynamicznymi narzędziami.
Antigravity używa lokalnego `agy` CLI obsługującego Agent Client Protocol (ACP)
przez `agy acp`. Nawiązanie połączenia sprawdza protokół i zapisaną sesję
dostawcy. **Zaloguj się** uruchamia własny przepływ konta dostawcy: ChatGPT dla
Codex lub Google dla Antigravity. Studio przechowuje osobny profil dla każdego
dostawcy w lokalnym katalogu danych aplikacji systemu operacyjnego w podkatalogu
`VerumStudio`. Obowiązują ograniczenia dostępu do konta i limity subskrypcji.

Antigravity otrzymuje wysyłany przez Ciebie tekst i korzysta z domyślnego modelu
konta. Działa w prywatnym katalogu roboczym. Studio sprawdza ograniczenia
narzędziowe profilu przed przekazaniem polecenia (promptu). Wiodący znak `/`
wywołuje składnię poleceń CLI, dlatego Studio odrzuca takie wejście w
konwersacji tekstowej.

Wybierz rolę przed wysłaniem pierwszej wiadomości. **Autor** w Codex otrzymuje
wybrany bufor edytora wraz z niezapisanymi edycjami oraz jego zapisaną rewizję.
Może zaproponować zastąpienie źródła albo poprosić o uruchomienie, sprawdzenie
lub dowód Verum. Przejrzyj dokładną propozycję przed jej zaakceptowaniem.
Zastąpienie wymaga podania oczekiwanej rewizji na dysku.

Dla `verum_run`, `verum_check` i `verum_proof` host buduje plan z dokładnego
żądania oczekującego na zatwierdzenie w aktywnej turze autora. Rozwiń **Sprawdź
dokładne źródło**, aby przeczytać przesłany tekst. Zweryfikuj jego ścieżkę i
SHA-256, plik wykonywalny, tryb parsowania oraz limit czasu. Uruchomienia
pokazują także tryb uprawnień skryptu i ustawienie diagnostyki uruchomieniowej.
Sprawdzenia dowodów pokazują deklarację i profil dowodowy. Podgląd pozostawia
żądanie w stanie oczekiwania. Jeśli zakończy się błędem, **Odrzuć** jest jedyną
dostępną akcją.
Po zakończeniu operacji odpowiedź narzędzia zawiera pełne potwierdzenie
wykonania i zgłasza sukces wyłącznie dla statusu `succeeded`. Przeczytaj raport
weryfikatora, aby poznać werdykt dowodowy. Potwierdzenie rejestruje połączenie,
konwersację i turę oraz wydany przez hosta identyfikator `review_id` dla
zatwierdzonego żądania. Wybierz **Otwórz potwierdzenie operacji** na ukończonym
żądaniu, aby zobaczyć je w panelu **Wyniki**. Dołączenie operacji do pakietu
dowodowego włącza te identyfikatory zgodnie z zapisem. W starszych
potwierdzeniach agenta bez identyfikatora przeglądu najdokładniejszym dostępnym
identyfikatorem jest tura.

Użyj roli **Recenzent** w Codex, aby uzyskać świeżą ocenę. Podaj pytanie,
oczekiwane zachowanie oraz identyfikatory uruchomień, które ma zbadać. Studio
wysyła wraz z zadaniem wybraną ścieżkę i zapisaną rewizję. Recenzent może
sprawdzać zapisany kod, zmiany Git, diagnostykę kompilatora, definicje oraz
zachowane potwierdzenia operacji. Host ogranicza tę rolę do nadzorowanych
odczytów przez całą konwersację. Aby przeprowadzić niezależny przegląd w trakcie
pracy autora, wybierz **Nowa konwersacja**, wybierz **Recenzent** i wyślij
pytanie do przeglądu. Użyj selektora **Konwersacja** lub polecenia
klawiaturowego **Przełącz konwersację**, aby przełączać się między nimi. Każda
konwersacja przechowuje własną wersję roboczą, transkrypt i historię zdarzeń.
Żądanie przeglądu w tle pojawia się w panelu współpracownika. Przełącz się na
jego konwersację, aby je sprawdzić i zatwierdzić. **Zatrzymaj** przerywa wybraną
turę. Konwersacje te należą do bieżącej karty przeglądarki i sesji dostawcy.

Użyj **Przekaż wiadomość…** na ukończonej odpowiedzi agenta, aby udostępnić ją
innej konwersacji. Wybierz odbiorcę i sprawdź dokładny tekst. Studio
identyfikuje zarówno nadawcę, jak i odbiorcę po połączeniu dostawcy i
identyfikatorze konwersacji, wybiera odpowiedź po numerze sekwencyjnym zdarzenia
i sprawdza skrót SHA-256 jej tekstu UTF-8. **Wyślij do skrzynki** zapisuje
zatwierdzoną wiadomość w skrzynce pocztowej projektu. Otwórz **Współdzielone
wiadomości**, aby przeczytać dostarczony tekst. Opcja **Cały projekt** pozwala
operatorowi odnaleźć przekaz po zakończeniu pierwotnej sesji dostawcy.
Dostarczenie pozostawia kolejną turę odbiorcy w rękach operatora.

Autor Codex może zaproponować przekazanie za pomocą `verum_handoff`. Operator
przegląda tę samą wiadomość przed dostarczeniem. Autor lub recenzent Codex może
wywołać `verum_inbox`, aby odczytać własną skrzynkę. W konwersacji Antigravity
otwórz **Współdzielone wiadomości** i wstaw otrzymany cytat do wersji roboczej
przed wysłaniem.

Rozwiń **Kolejność akcji** w panelu Współpracownika, aby sprawdzić wybraną
konwersację. Host śledzi każdy identyfikator `review_id` w przeplatanych
wywołaniach. Sprawdza, czy zatwierdzenie poprzedza wysłanie do wykonania oraz
czy wynik należy do tego samego narzędzia, tury i przeglądu. Odrzucenie żądania
kończy je przed wysłaniem do wykonania. Sekwencja **sprawdzona** może zawierać
nieudane wywołanie lub odmowę przed wysłaniem. Host zachowuje do 128 kroków na
konwersację. **Niekompletna** wskazuje na oczekującą decyzję, niedokończone
wywołanie, pominięte kroki lub ukończone wykonanie pozbawione potwierdzenia albo
tożsamości przeglądu. **Naruszenie** wskazuje pierwszą sprzeczną obserwację.

Autorzy i recenzenci Codex mogą wywołać `verum_action_sequence` bez argumentów,
aby sprawdzić własną konwersację. Zwrócona migawka wyklucza ten trwający odczyt
i podaje jego identyfikator przeglądu w polu `inspecting_review`. Panel
operatora uwzględnia ten odczyt w kolejności akcji konwersacji.

Z widoku architektury wybierz **Sprawdź dowody dokumentu** lub przycisk dowodów
obok deklaracji. Pakiet pokazuje dokładną rewizję źródła, zakres analizy
kompilatora, liczbę diagnostyk dokumentu oraz kontrakty lub pola wybranej
deklaracji. Rozwiń **Dowody czytelne maszynowo**, aby przejrzeć pełny pakiet,
lub użyj **Kopiuj pakiet**, aby przekazać go recenzentowi.

Nadzorowane narzędzie `verum_evidence` przyjmuje ścieżkę obszaru roboczego oraz
`expected_source_hash`. Użyj identyfikatora deklaracji i rewizji projektu z
`verum_analyze`, aby przypiąć ten sam wybór. Opcjonalny parametr `operation_id`
dołącza zachowaną operację do jej dokładnego dokumentu wejściowego. Aby przypiąć
ją do konkretnej deklaracji, raport weryfikatora musi także identyfikować tę
deklarację po nazwie, zakresie bajtowym UTF-8 i skrócie. Rewizja projektu dla
uruchomienia nie jest rejestrowana. Pakiet raportuje rewizję projektu
kompilatora oddzielnie. Użyj **Sprawdź dowody operacji** w Wynikach, gdy edytor
odpowiada danym wejściowym operacji.

Na przykład poproś recenzenta o zbadanie uruchomienia za pomocą `verum_receipt`.
Podaj dokładny identyfikator uruchomienia oraz — przy ocenie konkretnego źródła
— jego `expected_source_hash`. Niezgodny skrót jest odrzucany. Pomyślne
wykonanie skryptu ustala zaobserwowany wynik dla tego wywołania. Dla twierdzenia
sprawdź deklarację, profil dowodowy i wynik weryfikatora. Dla tezy dotyczącej
wykonania natywnego sprawdź dodatkowe dowody łączące model z tą implementacją.

### Synchroniczna bramka weryfikacji i zestaw narzędzi agenta {#synchronous-verify-gate-and-agent-toolset}

Zanim zestaw edycji zaproponowany przez agenta zostanie przedstawiony do
akceptacji, Studio uruchamia **synchroniczną bramkę weryfikacji** na
kandydującej rewizji i sygnalizuje naruszenia polityki oraz architektury
bezpośrednio na propozycji:

- **Sprawdzenia uczciwości reguł architektury (`ARH-001`..`ARH-009`)** oraz
  **antywzorców ATS-V (`ATS-V-AP-043`)** chroniące przed pustymi kontraktami,
  cichymi wyciekami aksjomatów lub `admit` oraz złamanymi granicami
  architektonicznymi.
- **Sprawdzenia regresji CBGR (`CBGR-REG-001`, `CBGR-REG-002`)** wykrywające
  niezamierzoną degradację referencji z Poziomu 1 do Poziomu 0 lub
  niezweryfikowane wprowadzenie `unsafe`.
- **Sprawdzenia eskalacji uprawnień (`CAP-ESC-001`)** sygnalizujące nowo dodane
  konteksty `using`, które rozszerzają uprawnienia deklaracji.

Oprócz `verum_files`, `verum_changes`, `verum_lint`, `verum_plan`, `verum_run`,
`verum_check`, `verum_proof`, `verum_analyze`, `verum_project`, `verum_format`,
`verum_evidence`, `verum_receipt`, `verum_handoff`, `verum_inbox` i
`verum_action_sequence`, Studio udostępnia następujące nadzorowane narzędzia
agenta:

| Narzędzie | Przeznaczenie |
| --- | --- |
| `verum_test` | Uruchamia w obszarze roboczym natywny moduł uruchamiania testów z opcjonalnymi filtrami nazwy/modułu i zwraca ustrukturyzowaną diagnostykę zaliczeń/niepowodzeń. |
| `verum_grep` | Przeszukuje zapisane pliki obszaru roboczego z obsługą wyrażeń regularnych, całych słów, wielkości liter i filtrów ścieżek. |
| `verum_cbgr` | Sprawdza poziomy analizy ucieczki (escape analysis) CBGR oraz kandydatów do bezpiecznej promocji `&T` → `&checked T` w pliku. |
| `verum_proof_view` | Odpytuje stan celu Proof Infoview, hipotezy, sugestie taktyk oraz ostrzeżenia o aksjomatach przechodnich/nieudowodnionych zależnościach w pozycji kursora. |
| `verum_verify_proposal` | Uruchamia synchroniczną bramkę weryfikacji (`ARH-001`..`009`, `CBGR-REG-001/002`, `CAP-ESC-001`, `ATS-V-AP-043`) na proponowanym zestawie edycji przed przeglądem. |
| `verum_explain` | Wyszukuje ustrukturyzowane wyjaśnienia i wskazówki naprawcze dla kodów diagnostycznych kompilatora, lintera oraz weryfikacji. |

Lokalni klienci korzystają z udokumentowanych protokołów dostawców:
[Uwierzytelnianie i narzędzia Codex app-server](https://learn.chatgpt.com/docs/app-server)
·
[Antigravity CLI i ACP](https://antigravity.google/docs/cli/acp).
Integracja z subskrypcją Claude nie jest dostarczana:
[dokumentacja Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)
wymaga zgody firmy Anthropic dla produktów firm trzecich oferujących logowanie
subskrypcją Claude. Studio nie zastępuje tego wymogu przepływem z kluczem API.

## Zachowanie możliwości inspekcji eksperymentu {#keep-an-experiment-inspectable}

Studio przechowuje każde przesłane źródło oraz potwierdzenie wykonania w
katalogu `.verum-studio/runs/` w obszarze roboczym. Potwierdzenie zapisuje
operację, skrót źródła, ścieżkę pliku wykonywalnego, budżet czasu, wyjście,
informacje o zakończeniu oraz raport dowodowy, gdy jest dostępny. Ostatnie
wyniki są przywracane po restarcie; uruchomienie przerwane zamknięciem jest
nierozstrzygnięte.

Wiąże to wynik ze źródłem wejściowym, a nie z zamrożoną kopią wszystkich
zależności projektu, binarki kompilatora czy systemu operacyjnego. Importowane
pliki mogą zmieniać się niezależnie. Zachowuj te artefakty osobno, gdy
odtwarzalne twierdzenie obejmujące cały projekt tego wymaga.

Współbieżnie działają najwyżej dwie operacje. Każdy strumień wyjściowy jest
ograniczony; zewnętrzny limit czasu rzeczywistego można konfigurować do pięciu
minut. Anulowanie kończy proces potomny; w systemach Unix kończy także jego
grupę procesów. Proces roboczy dowodzenia dodatkowo wymusza własne limity
przyjmowania zadań i procesów. Te ograniczenia nie dowodzą, że każda wewnętrzna
operacja arytmetyczna jest przerywalna lub rozliczana w budżecie pracy
semantycznej.

## Inspekcja analizy językowej i struktury projektu {#inspect-language-analysis-and-project-structure}

<StudioShot view="architecture" hydrate="visible" locale="pl" />

Studio uruchamia tę samą usługę LSP, z której korzysta `verum lsp`, na
dedykowanym procesie roboczym analizy z **priorytetowymi kolejkami szybką i
wolną**: interaktywne zapytania (podgląd typu, uzupełnianie, pomoc dotycząca
sygnatur, nawigacja oraz tokeny semantyczne) pozostają responsywne na szybkim
torze, podczas gdy pełne sprawdzenia obszaru roboczego i weryfikacja działają na
wolnym torze, a obserwator systemu plików rozgłasza zewnętrzne zmiany plików
poprzez `didChangeWatchedFiles`. Diagnostyka odnosi się do bieżącego bufora, w
tym niezapisanych edycji.

W edytorze serwer językowy napędza **semantyczne podświetlanie tokenów**
(wizualnie odróżniające symbole `&checked`, `&unsafe`, `deprecated` oraz
`async`), **zwijanie kodu LSP**, **Pomoc dotyczącą sygnatur** ze śledzeniem na
żywo parametru `activeParameter`, **Podpowiedzi śródliniowe** (wywnioskowane
typy i nazwy parametrów), **Hierarchię wywołań** (**Alt + Shift + H**),
**Hierarchię typów**, **Przejdź do definicji typu**, **Przejdź do
implementacji** (**Alt + Shift + F12**; **Alt + F12** otwiera **Podgląd
definicji**), **Symbole dokumentu i obszaru roboczego**
(**Command/Ctrl + Shift + O** / **Alt + Shift + O**) oraz **Znajdź wszystkie
odwołania** (**Shift + F12**).
Wybierz wskaźnik analizy na pasku stanu edytora, aby otworzyć **Diagnostykę**.
Diagnostyka z importowanej deklaracji pokazuje plik zależności oraz jej własny
zakres źródłowy. Nie podkreśla tekstu w pliku importującym. Jej wybranie otwiera
zależność i sprawdza jej skrót źródła oraz rewizję projektu przed zaznaczeniem
zakresu; zmienione źródła wymagają świeżej analizy.

W zakładce **Bieżący plik** wyszukuj po kodzie diagnostyki, komunikacie lub
ścieżce. Wyszukiwanie obejmuje notatki kompilatora i powiązane lokalizacje.
Wpisz kilka słów, aby wymagać wystąpienia wszystkich z nich, w dowolnej
kolejności. Podobnie jak w lincie projektu, podwójne cudzysłowy utrzymują frazę
razem. Na przykład `E400 "type mismatch"` wymaga zarówno kodu, jak i frazy.
Wybierz poziom ważności, aby dodatkowo zawęzić wyniki. Licznik na karcie
pokazuje pasujące znaleziska oraz sumę całkowitą wraz z zależnościami.

W polu wyszukiwania diagnostyki naciśnij **Enter**, aby otworzyć pierwsze
wyświetlone dopasowanie, lub **Shift + Enter**, aby otworzyć ostatnie. Oba
skróty mogą otworzyć zależność. Wyszukiwanie pozostaje na miejscu po powrocie do
listy.

**F8** i **Shift + F8** przechodzą między pasującymi znaleziskami w otwartym
pliku. Gdy jedyne dopasowanie jest już zaznaczone, oba klawisze otwierają jego
etykietkę (tooltip). Wybierz znalezisko z zależności na liście, aby otworzyć
jego źródło. Użyj **Resetuj filtry** lub naciśnij **Escape** w kontrolkach
filtra, aby ponownie wyświetlić wszystkie znaleziska. **Lint projektu**
zachowuje własne ustawienia wyszukiwania i ważności. Gdy ten widok jest otwarty,
**F8** i **Shift + F8** nawigują po całej diagnostyce w bieżącym pliku. Przełącz
z powrotem na **Bieżący plik**, aby wrócić do jego filtrów.

Wybierz diagnostykę, aby przejść do jej zakresu źródłowego. Rozwiń **Szczegóły
kompilatora** obok znaleziska, aby przeczytać notatki kompilatora i sugerowaną
akcję. Edytor wyświetla te same szczegóły w etykietce diagnostycznej. Dla błędów
wewnątrz funkcji notatka podaje nazwę otaczającej deklaracji, gdy kompilator
potrafi ją zlokalizować. Narzędzie analizy agenta otrzymuje te notatki i
sugestie wraz z diagnostyką.

Zapisana operacja może zawierać komunikaty w **Diagnostyce / standardowym
wyjściu błędów**. Studio udostępnia podgląd dla każdego z ośmiu pierwszych
unikalnych kodów w sformatowanych wierszach błędów i ostrzeżeń. Wybierz kod, aby
przeczytać jego wyjaśnienie. Po zakończeniu operacji wybierz lokalizację taką
jak `src/main.vr:2:19`, aby otworzyć odpowiedni wiersz i kolumnę. Studio
wyświetla do ośmiu unikalnych lokalizacji w plikach Verum w obszarze roboczym.
Dla operacji **Sprawdź** tymczasowa nazwa pliku mapuje się z powrotem na
sprawdzany plik. Zarówno dla **Sprawdź**, jak i **Uruchom**, plik wejściowy musi
nadal odpowiadać zarejestrowanemu źródłu, wliczając niezapisane edycje. Jeśli
kompilator oznacza wyrażenie znakami daszka (`^`), a cały wiersz źródłowy
pasuje, Studio zaznacza to wyrażenie. Na przykład gdy diagnostyka podkreśla obie
cyfry liczby `42`, odnośnik zaznacza obie cyfry. Jeśli podkreślenie jest
nieobecne lub niejednoznaczne, odnośnik ustawia kursor w zgłoszonej kolumnie.
Lokalizacja w zależności odnosi się do otwartego bufora lub wersji na dysku.

Program również może wypisywać tekst w tym formacie. Studio zachowuje oryginalne
wyjście i status operacji. Otwarcie lokalizacji lub wyjaśnienia pozostawia
źródło bez zmian.

Wybierz **Szybka poprawka / Akcje kodu** obok znaleziska w otwartym pliku, aby
zażądać akcji wyłącznie dla tego znaleziska. Edytor zachowuje zaznaczenie. Dla
znaleziska w zależności najpierw otwórz zależność.

Gdy kompilator dostarcza edycję tekstu, **Szczegóły kompilatora** pokazują jej
tytuł. Możesz wyszukać tytuł w filtrze diagnostyki. Wybierz tytuł w otwartym
pliku, aby podejrzeć edycję. Studio pyta usługę językową o bieżącą akcję i
sprawdza, czy jej plik, zakres i tekst zastępujący nadal pasują. Jeśli akcja się
zmieniła lub pasuje kilka akcji, wybierz bieżące znalezisko ponownie.

Na przykład kompilator może zaproponować poprawę literówki w nazwie pola, gdy
wśród widocznych pól istnieje jedno bliskie dopasowanie. W przypadku skróconego
inicjalizatora sprawdź, czy podgląd zachowuje oryginalną zmienną po prawej
stronie dwukropka.

Dla nieznanego kontekstu na liście `using`, klawisz **F8** zaznacza nazwę.
Naciśnij **Ctrl + .** (**Cmd + .** na macOS), aby zażądać akcji kodu dla
zaznaczenia. Studio wysyła diagnostykę z tego zaznaczenia do usługi językowej.
Na liście mogą pojawić się również refaktoryzacje.

Wybierz edycję tekstu, aby przejrzeć jej lokalizacje, usunięty tekst i wstawiony
tekst. **F2** otwiera zunifikowany wieloplikowy podgląd różnic po wpisaniu nowej
nazwy symbolu. Dla edycji jednoplikowych przycisk **Zastosuj w edytorze**
aktualizuje bieżący bufor, abyś mógł zapisać plik, gdy będzie gotowy; **Anuluj**
pozostawia bufor nietknięty.

Wieloplikowa zmiana nazwy `F2` oraz refaktoryzacje obejmujące wiele plików
korzystają z atomowego zastosowania compare-and-swap (`workspace.apply_edits`):
Studio weryfikuje oczekiwaną rewizję każdego pliku docelowego, tworzy
automatyczny punkt kontrolny przed zastosowaniem w `.verum-studio/checkpoints/`,
stosuje wszystkie edycje razem i wycofuje się czysto przy dowolnej niezgodności
rewizji, dzięki czemu częściowe zmiany nazw nigdy nie trafiają na dysk. Jeśli
edytowałeś docelowy bufor podczas oczekiwania, wywołaj akcję ponownie.

W **Diagnostyce** wybierz **Bieżący plik** i kliknij **Kopiuj widoczną
diagnostykę** obok filtrów, aby skopiować raport w kolejności wyświetlania. Aby
zebrać same błędy z zależności, wybierz **Błąd** i wpisz jej ścieżkę w polu
wyszukiwania. Możesz także ustawić fokus na przycisku kopiowania i nacisnąć
**Enter**. Kopiowanie jest dostępne, gdy bieżąca analiza ma co najmniej jedno
pasujące znalezisko. Ten widok obejmuje diagnostykę zależności. Dla zapisanych
źródeł w całym obszarze roboczym zobacz
[Przeglądanie lintu projektu](#review-project-lint).

Użyj **Kopiuj diagnostykę** obok jednego znaleziska w zakładce **Bieżący plik**,
aby przygotować zgłoszenie błędu. Tekst zawiera ważność, kod (gdy jest
dostępny), plik oraz numer wiersza i kolumny liczony od jedynki. Zawiera pełny
komunikat, notatki, sugerowane akcje i powiązane lokalizacje, nawet gdy
**Szczegóły kompilatora** są zwinięte. Lokalizacje plików używają ścieżek
względnych względem obszaru roboczego. Jeśli Studio nie może rozwiązać ścieżki w
obszarze roboczym, zachowuje wiersz i kolumnę oraz pomija ścieżkę.

Studio sprawdza przed kopiowaniem, czy analiza jest aktualna. Jeśli przeglądarka
blokuje schowek, zezwól na dostęp do schowka i spróbuj ponownie. Przejrzyj
raport przed udostępnieniem. Studio nie dołącza bufora edytora, lecz komunikaty
kompilatora mogą cytować fragmenty Twojego źródła.

Gdy zapis unieważniłby zależnego świadka (dependent witness), główna diagnostyka
zaznacza cel zapisu lub nazwę metody mutującej. Powiązana lokalizacja zaznacza
wcześniejszą projekcję pola, która ustanowiła typ świadka. Oba zakresy śledzą
edycje w bieżącym buforze.

Uzupełnianie i podgląd typu korzystają z serwera językowego, a **F12**
przechodzi do definicji. Nawigacja do innego pliku zachowuje istniejący proces
przeglądu dla niezapisanych zmian.

**Struktura** rzutuje deklaracje, wymagania kontekstowe, warunki wstępne i
warunki końcowe ze sparsowanego drzewa AST serwera językowego. Wybierz
deklarację lub klauzulę, aby wrócić do jej dokładnego zakresu źródłowego. Karty
twierdzeń, lematów i wniosków udostępniają akcję dowodu logicznego; funkcje z
warunkami końcowymi udostępniają akcję skończonego kontraktu. Akcje te
korzystają z tego samego bieżącego modelu deklaracji co selektor dowodu.
Inspektor projektu łączy inwentarz plików obszaru roboczego ze zanalizowanymi
migawkami dokumentów. Każda migawka niesie swoją wersję dokumentu, skrót źródła
oraz skrót generacji projektu. Zamknięte zależności mogą być oznaczone jako
**Zaindeksowane źródło**: ich deklaracje są dostępne dla importów, podczas gdy
ich ciała nie przeszły sprawdzenia otwartego bufora. Pozostałe pliki są
oznaczone jako nieprzeanalizowane.
Nieprawidłowe lub oczekujące rewizje źródeł nie wyświetlają starszej struktury
jako bieżącej.

Otwórz **Pliki projektu** w sekcji **Architektura źródeł**, aby przeglądać
źródła obszaru roboczego w kolejności ścieżek. **Wczytaj więcej plików
źródłowych** dopisuje następną stronę i zachowuje poprzednie pliki. Narzędzie
agenta `verum_project` używa tego samego inwentarza. Przekaż `workspace.next`
jako `after`, aby kontynuować. Kursor `null` oznacza ostatnią stronę.

**Struktura** wyświetla również deklaracje
[`@arch_module`](../architecture-types/index.md) na ich nadrzędnym module lub
elemencie. **Zadeklarowana architektura** oznacza, że atrybut został
zinterpretowany przez ten sam parser jądra, którego używa kompilator. Nie
oznacza to, że zadeklarowane ograniczenia zostały sprawdzone ani że moduł został
udowodniony. Jawne argumenty, takie jak `foundation`, `stratum` oraz
`lifecycle`, zachowują swoją pisownię źródłową. Wybierz wartość argumentu lub
nazwę atrybutu, aby przejść do jej dokładnego zakresu w przechwyconej rewizji.

Rozwiń **Interpretacja jądra i wartości domyślne**, aby przejrzeć postać
kanoniczną, w tym wartości dostarczone przez parser. Te wartości domyślne są
oddzielone od jawnych argumentów źródłowych. **Nieprawidłowa deklaracja
architektury** zachowuje swoje argumenty i zgłasza błąd interpretacji bez
prezentowania postaci kanonicznej. Jeśli pliku nie można sparsować, deklaracje
architektury są niedostępne; brak adnotacji nie dowodzi poprawności
architektonicznej.

Analiza agenta i żądania dowodów otrzymują te same stany deklaracji, argumenty i
zakresy źródłowe w migawce powiązanej z rewizją. Diagnostyka kompilatora,
wykonania i wyniki dowodów pozostają osobnymi dowodami; adnotacja cyklu życia
nie może zastąpić pomyślnego sprawdzenia dowodu.

Wspólna usługa rozwiązuje importy ścieżek modułów względem przechwyconych źródeł
projektu oraz lokalnych zależności ścieżkowych, korzystając z rejestru modułów i
przygotowania deklaracji kompilatora. **Struktura** wyświetla rozwiązane
wiązania importów oraz wywnioskowane typy deklaracji; importowane definicje
nawigują do swojego źródła deklarującego, także poprzez aliasy i reeksporty.
Edycje zależności zmieniające eksportowany interfejs ponownie sprawdzają
dotkniętych odbiorców, podczas gdy edycje wyłącznie ciała ponownie wykorzystują
zapisane w pamięci podręcznej sprawdzenia odbiorców poprzez niewrażliwy na
rozpiętość znaków odcisk palca interfejsu (interface fingerprinting) i
odświeżają zakresy definicji w miejscu. Użyj przycisku odświeżania projektu po
zmianach zewnętrznych; przywrócenie fokusu również odświeża bieżącą analizę
źródła.

Otwórz **Architektura źródeł** na zapisanym pliku projektu, aby zbadać wybrany
moduł. **Importowany przez** wymienia moduły importujące z niego wiązania,
wliczając pliki zamknięte w edytorze. **Importuje z** grupuje rozwiązane nazwy
wybranego modułu według dostawcy. Rozwiń moduł, aby zobaczyć oryginalną
instrukcję `mount` oraz jej nazwy lokalne. Wybierz `mount`, aby przejść do jego
zakresu źródłowego, lub nazwę z definicją w obszarze roboczym, aby przejść do
jej deklaracji.

**Pośredni zależni odbiorcy importów** wymieniają moduły osiągalne przez dwa lub
więcej rozwiązanych importów, uporządkowane według najkrótszej odległości.
Rozwiń moduł, aby zbadać jeden najkrótszy łańcuch, i wybierz `mount`, aby
odwiedzić jego źródło. Widok korzysta z tych samych krawędzi resolvera
powiązanych z rewizją, które są udostępniane narzędziom agenta; nie wnioskuje
powiązań z dopasowania tekstu ani konwencji nazewnictwa. Cykle nie powtarzają
modułów. Jest to osiągalność importów, a nie dowód, że edycja zmienia
zachowanie. Nierozwiązane importy i źródła spoza indeksu mogą ukrywać dodatkowe
ścieżki.

Wiersz pokrycia pokazuje zbadane moduły względem zaindeksowanych źródeł,
nierozwiązane importy oraz źródła, których nie udało się zbadać. Rozwiń go, aby
zobaczyć luki parsowania lub rejestracji modułów oraz błędy resolvera, w tym w
plikach zamkniętych. Filtruj listę i odsłaniaj kolejne wpisy bez renderowania
całego indeksu naraz. Wybierz źródło lub `mount`, aby przejść do jego
lokalizacji. Pusta lista rozwiązanych krawędzi nie dowodzi izolacji, gdy
pokrycie jest niepełne.
Wybrany moduł pokazuje również własne błędy oraz ich komunikaty resolvera.
Konfiguracja określa, które importy są aktywne. Relacje opisują rozwiązywanie
nazw dla wyświetlanej rewizji projektu. Aby ustalić, czy ścieżka się wykonuje
lub czy kontrakt zachodzi, uruchom odpowiednie wykonanie lub dowód. Narzędzia
agenta otrzymują te same relacje w `import_topology` z `verum_project`.
Topologia identyfikuje swój zakres jako `indexed-source-mounts`, przenosi
rewizję projektu i dołącza przechwyconą tożsamość źródła do każdej relacji lub
błędu. Studio odmawia łączenia tych wyników z inną rewizją projektu lub skrótem
źródła. Wersje edytora są odświeżane nawet wtedy, gdy bajty źródła pozostają
niezmienione. Są to relacje importów; nie stwierdzają przepływu danych,
kolejności wykonania ani pokrycia dowodowego.

Manifest projektu wybiera układ projektu: `src/` jest katalogiem głównym źródeł,
gdy taki katalog istnieje. Bez manifestu katalog główny źródeł stanowi katalog
obszaru roboczego; zagnieżdżony `src/` pozostaje zwykłą przestrzenią nazw
modułów i nie ukrywa skryptów leżących obok niego.

Nowy niezapisany wpis może nadal korzystać z importów projektu, typów oraz
nawigacji do definicji, również wtedy, gdy jego ścieżka znajduje się poza
`src/`, lecz wewnątrz obszaru roboczego. Jego tożsamość modułu i bufor edytora
są przechwytywane razem. Wpisy spoza układu źródeł uczestniczą poprzez swoje
sesje dokumentów bez konieczności istnienia pliku na dysku. Konfliktujący
właściciel modułu jest diagnozowany zamiast wybierania według kolejności plików.
Te same zasady obowiązują dla trybu skryptowego zadeklarowanego w źródle oraz
jawnego.

`verum studio` korzysta z wbudowanych metadanych biblioteki standardowej
kompilatora wydaniowego. Samodzielny serwer akceptuje
`--stdlib-metadata /path/to/runtime.core_metadata` z pasującego wydania. Edytor,
widok Struktury oraz nadzorowane narzędzia agenta współdzielą tę samą tożsamość
metadanych i analizę typów. Eksportowane typy deklaracji zachowują swój moduł
deklarujący poprzez importy ze zmianą nazwy, wliczając zagnieżdżone referencje i
argumenty generyczne. Prywatna pisownia importu biblioteki nie tworzy nowego
typu publicznego. Publiczne reeksporty zachowują właściciela deklaracji
źródłowej zamiast modułu archiwum zawierającego skopiowany deskryptor;
niepowiązane deklaracje o tej samej nazwie nie ustanawiają tożsamości. Symbole
biblioteczne bez tekstu źródłowego wyświetlają swoje typy i moduł deklarujący
bez celu nawigacji.
W **Diagnostyce** zakres analizy wskazuje pliki źródłowe i informacje o
bibliotece użyte dla bieżącej rewizji. Gdy Studio użyło metadanych wydaniowych,
rozwiń zakres, aby zobaczyć jego wersję schematu oraz skrót SHA-256. Edycja
dokumentu czyści poprzedni zakres do czasu zakończenia analizy.

Zainstalowane binarne cogi oraz wyłącznie źródłowe ogólne zasiewanie protokołów
(blanket protocol seeding) pozostają poza tą ścieżką edytora. Akceptacja
budowania całego projektu i dowodów nadal wymaga odpowiedniej operacji CLI.
Żądania analizy mają wspólny budżet 30 sekund, wliczając czas oczekiwania w
kolejce. Wygasłe lub porzucone żądania sygnalizują kooperatywne anulowanie
analizie kompilatora; wygasłe żądania w kolejce są pomijane. Punkty kontrolne
kompilatora zatrzymują przerwane prace bez publikowania pomyślnego werdyktu ani
zachowywania częściowej informacji o typach. Jest to anulowanie kooperatywne, a
nie gwarancja wykonania w czasie rzeczywistym. Otwarcie innego niezmienionego
zapisanego źródła ponownie wykorzystuje ważną analizę dla już otwartych
dokumentów. Niepowiązane edycje również ponownie wykorzystują ukończone
sprawdzenia, gdy obserwowane wejścia modułów nadal się zgadzają; edycje
wyłącznie ciała w zależności ponownie wykorzystują zapisane w pamięci podręcznej
sprawdzenia odbiorców poprzez niewrażliwy na rozpiętość znaków odcisk palca
interfejsu i odświeżają zakresy definicji bez ponownego sprawdzania typów
niezmienionych odbiorców, podczas gdy zmiany interfejsu wyzwalają ponowne
sprawdzenia dotkniętych zależnych modułów. Analiza, która przekroczyła limit
czasu, nie jest pomyślnym sprawdzeniem.
Widok deklaracji/kontekstu jest projekcją źródłową do eksploracji Architektury
jako Typu; nie stanowi dowodu zgodności z implementacją uruchomieniową. Zobacz
[Zakres analizy LSP](./lsp.md#diagnostics), aby poznać limity przechwytywania
źródeł i pokrycie zależności.
Analiza na żywo oraz planer operacji współdzielą wybrany tryb źródła. Żądania
agenta przyjmują `source_mode: "source"` lub `source_mode: "script"`, domyślnie
`source`; pakiet dowodowy wymaga tego samego trybu w swojej analizie i
zachowanej operacji.

Nadzorowane narzędzia agenta `verum_analyze` i `verum_project` korzystają z tej
samej usługi oraz formatu migawki. Analiza może zbadać przesłane źródło bez
zapisywania go na dysk; pominięcie źródła analizuje zapisany plik. Inspekcja
języka nie może wykonywać dowolnych poleceń LSP ani omijać ograniczeń ścieżek
obszaru roboczego. Nadzorowane narzędzie `verum_format` zwraca edycje powiązane
z rewizją poprzez ten sam formater bez zapisywania plików; zastosowanie
propozycji pozostaje osobnym przeglądem.

Transport MCP, pełny między-modułowy graf architektury, import natywnych
artefaktów przypadków testowych oraz trwałe wznawianie konwersacji nie są
zintegrowane ze Studio. Istniejące narzędzia terminalowe pozostają osobnymi
mechanizmami.
