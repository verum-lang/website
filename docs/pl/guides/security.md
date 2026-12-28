---
sidebar_position: 6
title: Bezpieczeństwo
description: Tworzenie bezpiecznych programów w języku Verum — oraz na co należy zwracać uwagę.
locale: "pl"
canonicalId: "guides/security"
canonicalSha256: "d41fbed87df95440"
slug: "/pl/docs/guides/security"
---

# Bezpieczeństwo {#security}

System typów oraz potok weryfikacji w Verum eliminują całe klasy podatności.
Ten przewodnik omawia dostępne mechanizmy oraz ryzyka szczątkowe.

:::caution{title="Co zaleca ten przewodnik, a co wykonuje obecna wersja kompilatora"}

Tabela przedstawia poziomy wykonania dostępne dla każdego prymitywu.

| Zalecane tutaj | Stan w obecnej kompilacji |
|---|---|
| Podpisy ML-DSA, wymiana ML-KEM-768 | Implementacje FIPS 203 / 204 / 205 w czystym Verum w `core.security.pq` (zweryfikuj docelowy poziom wykonania dla każdego algorytmu). |
| Wymiana kluczy X25519 | Wyznaczanie klucza publicznego i obliczanie wspólnego sekretu działają w interpreterze. Kompilacja natywna tych wywołań publicznych może zatrzymać się podczas obniżania tablic stałego rozmiaru. |
| HKDF, HMAC, SHA-2 | Czysty Verum; zweryfikowane w interpreterze; natywne wykonanie AOT ma ograniczenia obniżania tablic stałego rozmiaru. |
| Szyfr blokowy AES-128 / AES-256 | Zweryfikowane względem wektorów testowych FIPS-197 zarówno na Poziomie 0, jak i w natywnym AOT Poziomu 1. |
| ChaCha20, Poly1305, algorytmy AEAD | Czysty Verum; zweryfikowane w interpreterze; natywne wykonanie AOT ma ograniczenia obniżania tablic stałego rozmiaru. |

Dlatego zalecenia dotyczące AEAD obowiązują projektowo, lecz obecnie wykonują
się wyłącznie pod kontrolą `verum run`. Sprawdź [`security/overview`](/pl/docs/stdlib/security/overview)
zanim zaplanujesz wdrożenie w oparciu o którykolwiek z wierszy — znajdują się
tam pomiary dla poszczególnych prymitywów aktualizowane w miarę zamykania luk.

:::

## Czego Verum zapobiega z konstrukcji {#what-verum-prevents-by-construction}

| Klasa błędu | Mechanizm |
|---|---|
| Use-after-free | Sprawdzenia generacji [CBGR](/pl/docs/language/cbgr) |
| Double-free | CBGR śledzi bieżącą generację |
| Dereferencja `null` | Brak `null`; `Maybe<T>` wymusza obsługę |
| Przepełnienie bufora | Indeksowanie ze sprawdzaniem granic; typy uściślające dowodzące poprawności zakresu |
| Przepełnienie liczb całkowitych | Jawne interfejsy `checked_*` / `saturating_*` / `wrapping_*` |
| Odczyt niezainicjalizowanej pamięci | `MaybeUninit<T>` + sprawdzanie ucieczki |
| Pomylenie typów (type confusion) | Typy nominalne; jawne konwersje |
| Wyścigi danych | `Send` / `Sync` wymuszają bezpieczeństwo wątkowe w czasie kompilacji |
| Wstrzykiwanie poleceń powłoki | `sh#"..."` automatycznie escapuje interpolowane argumenty; `Command.new(...).arg(...)` unika parsowania przez powłokę |
| Wstrzykiwanie SQL / HTML | Parametryzowane API zapytań (`core.database`) oraz jawne kodery HTML (w domyślnym potoku CLI tylko `json#` i `sh#` wykonują sprawdzenia w czasie parsowania) |
| Niezgodność deserializacji | Jawne implementacje `Deserialize` połączone z typami uściślającymi |
| Niezwalidowane dane użytkownika | Typy uściślające wymuszają walidację na granicach systemu |

## Co nadal wymaga dyscypliny {#what-still-requires-discipline}

- **Poprawność kryptograficzna** — korzystaj ze sprawdzonych prymitywów
  kryptograficznych biblioteki standardowej w [`core.security`](/pl/docs/stdlib/security/overview):
  [`aead`](/pl/docs/stdlib/security/aead) do szyfrowania uwierzytelnionego,
  [`ecc`](/pl/docs/stdlib/security/ecc) dla X25519, [`pq`](/pl/docs/stdlib/security/pq)
  dla ML-KEM / ML-DSA, [`kdf`](/pl/docs/stdlib/security/kdf) dla HKDF.
  Nie pisz własnych prymitywów — wybór błędnego trybu lub obcinanie tagów
  katastrofalnie osłabia bezpieczeństwo.
- **Kod stałoczasowy** — kompilator nie gwarantuje domyślnie odporności na
  ataki kanałem bocznym. Prymitywy kryptograficzne biblioteki standardowej są
  stałoczasowe z konstrukcji, a funkcja
  [`core.subtle.constant_time.constant_time_eq`](/pl/docs/stdlib/subtle) jest obowiązkowa przy
  każdym porównaniu tajnych bajtów. Nie wykonuj rozgałęzień zależnych od tajnych
  bajtów we własnym kodzie.
- **Zaufanie w łańcuchu dostaw** — zobacz [model zaufania](/pl/docs/tooling/cog-packages#trust-model)
  dla podpisów pakietów cog i biuletynów bezpieczeństwa.
- **Wyczerpanie zasobów** — ataki DoS przez pamięć, otwarte deskryptory plików,
  kolejki zadań. Używaj ograniczonych kanałów, semaforów i limitów `nursery`.
- **Błędy logiki biznesowej** — weryfikacja dowodzi *tego, co napisałeś*; jeśli
  specyfikacja jest błędna, dowód nie pomoże. Łącz weryfikowany kod z solidnymi
  testami.

## Praktyczna lista kontrolna {#practical-checklist}

### Dane wejściowe {#inputs}

- Wszystkie zewnętrzne dane wejściowe parsowane przez typowane implementacje
  `Deserialize` z typami uściślającymi lub, dla dowolnych kształtów JSON,
  przez `Data` + jawną walidację.
- Waliduj wyrażenia regularne jawnie przez `core.text.regex` (domyślny potok
  CLI nie uruchamia automatycznie walidacji `rx#`).
- Używaj parametryzowanych zapytań poprzez `core.database` zamiast interpolowania
  niezaufanego tekstu w ciągach SQL.
- Uruchamiaj polecenia powłoki przez `Command.new(...).arg(...)` lub tagowane
  literały `sh#"..."` (które automatycznie escapują interpolowane wartości) —
  nigdy nie sklejaj łańcuchów znaków.
- Escapuj niezaufany tekst jawnie przed renderowaniem HTML.

### Przykład sprawdzeń stałoczasowych i zerowania sekretów {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### Uwierzytelnianie i autoryzacja {#authentication-authorisation}

- Wrażliwe operacje wymagają `using [Auth]` — brak globalnego stanu uwierzytelniania.
- Stosuj typy o ograniczonych uprawnieniach: `Database with [Read]` dla widoków,
  które nie mogą zapisywać.
- [`security.labels`](/pl/docs/stdlib/security/labels) dostarcza znaczniki
  klasyfikacji czasu wykonania oraz jawne porównania. Wynik porównania etykiet
  zastosuj w polityce aplikacji; samo opakowanie wartości w `Labeled<T>` nie
  ogranicza automatycznie miejsc jej przepływu.

- Tożsamość obciążeń (K8s / multi-cluster / multi-cloud) —
  [`security.spiffe`](/pl/docs/stdlib/security/spiffe) zapewnia mTLS oparte na
  SPIFFE-ID z automatyczną rotacją.

### Sekrety {#secrets}

- Trzymaj sekrety z dala od logów i publicznych odpowiedzi. Znaczniki
  `Labeled<T>` czasu wykonania nie sprawiają, że logger odrzuca dane wrażliwe.
- Dla typów przechowujących materiał kluczowy zaimplementuj `Drop`, aby wyzerować
  bufor przed zwolnieniem za pomocą [`core.subtle.zeroize`](/pl/docs/stdlib/subtle)
  (`secure_zero` dla wycinków bajtów, `secure_zero_text` dla `Text`).
- Pobieraj sekrety z dedykowanego magazynu, a nie ze zmiennych środowiskowych:
  HashiCorp Vault, AWS Secrets Manager lub GCP Secret Manager poprzez
  [`security.secrets`](/pl/docs/stdlib/security/secrets).
- Zmienne środowiskowe są lepsze od jawnego tekstu na dysku; sekrety kontenera
  są lepsze od zmiennych środowiskowych tam, gdzie brakuje dedykowanego magazynu.

### Kryptografia {#crypto}

- **Szyfrowanie uwierzytelnione** — używaj warstwy AEAD:
  [AES-128/256-GCM lub ChaCha20-Poly1305](/pl/docs/stdlib/security/aead).
  Nigdy surowego AES ani surowego ChaCha20 — brakuje im uwierzytelnienia.
- **Podpisy** — [ML-DSA (postkwantowe)](/pl/docs/stdlib/security/pq) do
  podpisów odpornych na komputery kwantowe; implementacje w czystym Verum
  [Ed25519 i ECDSA-P256](/pl/docs/stdlib/security/ecc) dla interoperacyjności
  klasycznej i starszych systemów.
- **Wymiana kluczy** — [X25519](/pl/docs/stdlib/security/ecc) w parze z
  [ML-KEM-768](/pl/docs/stdlib/security/pq) jako tryb hybrydowy PQ to domyślny
  wybór dla TLS 1.3 / QUIC.
- **Funkcje wyprowadzania kluczy (KDF)** —
  [HKDF-SHA-256 / -SHA-384 / -SHA-512](/pl/docs/stdlib/security/kdf) do
  wyprowadzania kluczy z materiału wejściowego IKM o wysokiej entropii.
  Interfejs [Argon2id](/pl/docs/stdlib/security/auth-primitives#argon2id-support)
  waliduje profile, lecz funkcja wyprowadzająca zwraca
  `PasswordHashError.UnsupportedBackend`.
- **Kody MAC** — [HMAC-SHA-256](/pl/docs/stdlib/mac) to właściwy wybór domyślny
  do podpisywania ciasteczek i tokenów MAC. Zawsze weryfikuj tagi za pomocą
  `constant_time_eq`, nigdy operatorem `==`.
- **Nigdy** nie rzutuj przez `unsafe` między `[Byte; N]` a innymi typami bez
  uprzedniego wyzerowania.

### Sieć {#network}

- **Tylko TLS 1.3.** Stos TLS w czystym Verum pod [`core.net.tls13`](/pl/docs/stdlib/net/tls/)
  obsługuje wyłącznie wersję 1.3 z założenia projektowego; nie istnieje flaga
  `tls12_fallback`. Klienci wykrywają znaczniki obniżenia wersji zgodnie z
  RFC 8446 §4.1.3 (`"DOWNGRD\x01"` / `"DOWNGRD\x00"`) w `ServerHello.random` i
  przerywają połączenie błędem `ProtocolVersion`.
- Jawnie ładuj systemowy magazyn zaufanych certyfikatów:
  `ClientOptions.with_system_trust()` (H3) lub
  `QuicClientOptions.with_system_trust()` — oba opakowują `TrustStore.system()`
  z deterministycznym powrotem do pustego magazynu, jeśli backend macOS lub
  Windows zawiedzie.
- Przypinanie certyfikatów (pinning): zbuduj `TrustStore` ze swoich przypiętych
  łańcuchów DER przez `TrustStore.from_der(&[...])` i skonfiguruj go w swoim
  `ClientConfig` uzgadniania TLS 1.3 (zauważ, że `ClientOptions` oraz
  `QuicClientOptions` utrzymują obecnie swoje pola `trust` i `verify_hostname`
  jako prywatne oraz udostępniają `with_system_trust()` jako swój publiczny
  kreator zaufania).
- Weryfikacja nazwy hosta — domyślnie włączona wewnątrz `ClientOptions` /
  `QuicClientOptions` (`verify_hostname: true`) poprzez dopasowanie SAN zgodnie
  z RFC 6125 §6.4. Cofnięcie do pola CN **nie jest obsługiwane**
  (przestarzałe).
- [QUIC](/pl/docs/stdlib/net/quic/) ma ograniczenie antyamplifikacji do 3×
  odebranych bajtów (§21.1) przed zakończeniem walidacji ścieżki; nie wymaga
  konfiguracji — limit jest egzekwowany bezpośrednio w `path.vr`.
- Ograniczaj ruch przychodzący: `Semaphore` dla równoległych połączeń,
  algorytm leaky bucket dla przepustowości na adres IP.

### Współbieżność {#concurrency}

- Używaj `nursery` z `on_error: cancel_all`, aby ograniczać drzewa zadań.
- Kanały ograniczone (`bounded(N)`), aby limitować głębokość kolejek.
- Unikaj mutowalnego stanu współdzielonego; preferuj przekazywanie komunikatów.
- `@verify(static)` wykrywa naruszenia `Send` / `Sync` w czasie kompilacji.

### FFI {#ffi}

- Każdy blok `extern "C"` posiada kontrakt brzegowy (`requires`, `ensures`,
  `memory_effects`, `thread_safe`, `errors_via`, `@ownership`).
- Wskaźniki wejściowe: sprawdzaj, że nie są null oraz kontroluj długość zakresu.
- Wskaźniki wyjściowe: wyzeruj przed powrotem w razie zwracania błędu.
- Napisy przekraczające granicę FFI: `Text.from_utf8` — zwraca
  `Result<Text, Utf8Error>`, dzięki czemu niepoprawne dane są wartością do obsługi.

### Weryfikacja {#verification}

- Kod krytyczny dla bezpieczeństwa: `@verify(thorough)`.
- Lemmaty krytyczne dla bezpieczeństwa: `@verify(certified)` z termem dowodowym.
- `@verify(certified)` w CI dla każdego modułu dotykającego kryptografii,
  uwierzytelniania lub surowej pamięci.

## Audytowanie {#auditing}

```bash
verum audit                      # przeskanuj zależności względem bazy biuletynów
verum analyze --context          # powierzchnia kontekstów uprawnień na funkcję
verum analyze --escape           # rozkład poziomów referencji
verum analyze --refinement       # pokrycie typami uściślającymi / weryfikacją
verum analyze --all              # wszystko w jednym przebiegu
verum smt-stats                  # statystyki trasowania solverów z ostatniej kompilacji
```

## Zgłaszanie podatności {#reporting-vulnerabilities}

Problemy bezpieczeństwa w samym Verum zgłaszaj na adres
`security@verum-lang.org`, dołączając PoC. Zespół stosuje 90-dniową politykę
skoordynowanego ujawniania podatności.

## Zobacz także {#see-also}

- **[biblioteka standardowa security](/pl/docs/stdlib/security)** — etykiety, regiony.
- **[Narzędzia → pakiety cog → zaufanie](/pl/docs/tooling/cog-packages#trust-model)** — zaufanie w łańcuchu dostaw.
- **[Weryfikacja → strategia thorough](/pl/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — krzyżowa walidacja solverów.
- **[FFI](/pl/docs/language/ffi)** — kontrakty brzegowe.
