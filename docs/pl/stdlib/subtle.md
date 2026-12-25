---
sidebar_position: 8
title: "subtle — operacje stałoczasowe, zerowanie"
description: "Operacje zdefiniowane przez to, czego maszyna NIE może zrobić — ujawnić zależności czasowej ani pominąć czyszczenia pamięci."
status: partial
locale: "pl"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/pl/docs/stdlib/subtle"
---

# `core.subtle` — operacje zdefiniowane przez to, co NIE może się wydarzyć {#core-subtle-operations-defined-by-what-must-not-happen}

Zwykły kod jest specyfikowany przez wartość, jaką oblicza. Operacje
tutaj są specyfikowane przez to, co **nie** może się wydarzyć podczas ich
obliczania — dlatego pozornie oczywiste przepisanie cicho je psuje.

* `constant_time` — porównanie i selekcja, których czas wykonania nie
  zależy od tajnych danych. Operator `==` na dwóch ciągach bajtów kończy
  działanie przy pierwszej różnicy, więc jego czas wykonania ujawnia długość
  poprawnego prefiksu: to wystarcza, aby podrobić znacznik MAC bajt po bajcie.
* `zeroize` — czyszczenie pamięci, które przetrwa optymalizację. Kompilator
  może usunąć zapis do pamięci, która nigdy więcej nie jest odczytywana —
  a dokładnie tak wygląda wymazanie klucza przed zwolnieniem.

Losowość znajduje się w [`core.random`](/pl/docs/stdlib/random), gdzie
wybór między CSPRNG (`core.random.secure`) a generatorem deterministycznym
(`core.random.deterministic`) odbywa się jawnie w linii `mount`.

Tutaj znajdują się dwa małe prymitywy potrzebne każdemu programowi
kryptograficznemu — użycie naiwnej alternatywy (zwykłego `==` lub prostego
czyszczenia usuwanego przez eliminację martwych zapisów) przechodzi zwykłe
testy, a jednocześnie powoduje wyciek sekretów na produkcji.

## Dlaczego właśnie te dwie? {#why-these-two}

| Potrzeba | Naiwna alternatywa, która zawodzi | Czego użyć |
|---|---|---|
| Porównanie tajnego wycinka bajtów z wycinkiem podanym przez użytkownika | `==` | [`constant_time_eq`](#constant-time-equality) |
| Wyczyszczenie tajnych bajtów lub `Text` z pamięci przed porzuceniem | `= 0` / zwykłe `memset` | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

Motyw przewodni: każda z tych alternatyw wygląda poprawnie, działa w testach,
lecz ujawnia sekrety na produkcji pod wpływem praktycznych ataków.

---

## Równość stałoczasowa {#constant-time-equality}

### Problem {#the-problem}

Załóżmy, że weryfikujesz znacznik HMAC dołączony do żądania. Naiwne
sprawdzenie wygląda tak:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

Na współczesnych procesorach `==` dla wycinków bajtów przerywa działanie
przy pierwszej niezgodności (short-circuit). Czas wykonania tej funkcji
jest proporcjonalny do długości pasującego prefiksu:

- 0 pasujących bajtów → ~1 ns.
- 1 pasujący bajt → ~2 ns.
- 2 pasujące bajty → ~3 ns.
- ...

Atakujący mierzący czas odpowiedzi w wielu próbach poznaje znacznik
bajt po bajcie, zaczynając od pierwszego bajtu i posuwając się dalej.
32-bajtowy MAC (256 bitów bezpieczeństwa) pada po około 32 × 256 = 8192
próbach wysłanych do zdalnego serwera — jest to wykonalne w praktyce.

Ten atak nie jest czysto teoretyczny. [Odzyskanie klucza podpisującego
Xbox 360](https://www.youtube.com/watch?v=9Jrht_UwA7o), [atak Lucky-13
na TLS](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack) oraz [ataki
czasowe na OpenSSL ECDSA](https://eprint.iacr.org/2018/367) — wszystkie
wykorzystują tę samą klasę czasowego kanału bocznego.

### Rozwiązanie {#the-fix}

`constant_time_eq(a, b)` wykonuje się w tym samym czasie niezależnie od
tego, gdzie znajduje się pierwsza różnica. Implementacja:

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

Kluczowe własności:

1. **Brak wczesnego wyjścia.** Pętla wykonuje `a.len()` iteracji bez
   względu na dane.
2. **Akumulacja XOR do `diff`.** `diff` wynosi `0` wtedy i tylko wtedy,
   gdy każdy bajt się zgadza. Odczyt `diff == 0` na końcu jest jedynym
   miejscem, w którym wynik opuszcza domenę stałoczasową.
3. **Sprawdzenie długości NIE jest tajne.** Atakujący już zna długość
   swojej próby (sam ją wysłał), więc wczesny powrót przy niezgodności
   długości nie ujawnia niczego, czego już by nie wiedział.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Zwraca true wtedy i tylko wtedy, gdy oba wycinki mają równą długość ORAZ
/// każdy bajt jest zgodny. Czas wykonania to O(n) niezależnie od zawartości wejścia.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Porównanie trójwartościowe (-1 / 0 / +1 jak strcmp) — stałoczasowe.
/// Używane przez porównanie MPI w prymitywach kryptograficznych dużych liczb całkowitych.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

Atrybut `@verify(constant_time)` jest żądaniem skierowanym do backendu
generacji kodu, aby **odrzucił** każdą optymalizację, która ponownie
wprowadziłaby gałęzie lub odczyty pamięci zależne od danych. Kompilacje
produkcyjne z tą adnotacją wymuszają to ograniczenie w czasie kompilacji.

### Kiedy używać — za każdym razem, gdy porównujesz sekrety {#when-to-use-every-time-you-compare-secrets}

Zawsze używaj `constant_time_eq` (nigdy `==`), gdy:

- Weryfikujesz wyjściowy znacznik HMAC / Poly1305 / HKDF.
- Porównujesz znacznik AEAD z obliczoną wartością (własne `decrypt` w AEAD
  robi to wewnętrznie; jeśli napisałeś własną złożoną kryptografię, musisz
  zrobić to samo).
- Weryfikujesz „składowe całkowite” podpisu ECDSA / Ed25519 / ML-DSA
  względem oczekiwanego wzorca.
- Weryfikujesz hasła (choć dla haseł bardziej odpowiednie niż HMAC jest
  *haszowanie haseł*, np. Argon2).
- Sprawdzasz odciski palców certyfikatów.
- Porównujesz dowolny sekret kryptograficzny (klucz sesji, token bearer, …).

### Kiedy NIE używać {#when-not-to-use}

- Dla **danych jawnych** — ścieżek plików, adresów URL, nazw nagłówków,
  identyfikatorów protokołów. `==` jest w porządku i szybsze.
- Dla nieprzezroczystych bloków binarnych **walidowanych prefiksem długości**,
  gdzie sama długość jest sekretem — w takim przypadku najpierw dopełnij
  dane wejściowe do wspólnego rozmiaru, a potem porównaj.

### Szybki przykład — podpisywanie ciasteczka {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ NIE `expected == *tag`
}
```

### Przykład — weryfikacja znacznika AEAD (zrobione za Ciebie) {#example-verifying-an-aead-tag-done-for-you}

Wysokopoziomowe API AEAD (`Aes128Gcm.decrypt`, `ChaCha20Poly1305.decrypt`)
już używają `constant_time_eq` wewnętrznie. Musisz ją wywoływać tylko
wtedy, gdy pracujesz poniżej warstwy AEAD.

### Algorytm — dlaczego `diff == 0` jest bezpieczne {#algorithm-why-diff-0-is-safe}

Sprawdzenie `diff == 0` na końcu tworzy wartość `Bool` z 32-bitowej liczby
całkowitej. Na większości architektur CPU instrukcje `CMP` + `SETE`
kompilują to do pojedynczej sekwencji bez rozgałęzień. Na architekturach,
na których kompilator mógłby wstawić skok warunkowy, atrybut
`@verify(constant_time)` powoduje obniżenie w generacji kodu do operacji
bitowych (`diff |= (diff >> 16); diff |= (diff >> 8); …`), aby zachować
brak rozgałęzień.

---

## Zerowanie — czyszczenie sekretów z pamięci {#zeroise-clearing-secrets-from-memory}

### Problem {#the-problem-1}

Gdy wartość przechowująca sekret (klucz prywatny, klucz sesyjny, hasło)
opuszcza zakres, bajty pozostają w pamięci, dopóki coś innego ich nie
nadpisze. Stronicowana pamięć może trafić na dysk poprzez plik wymiany;
zrzuty pamięci (core dumps) mogą ją uchwycić; atakujący po fakcie (analiza
kryminalistyczna przejętego urządzenia) może je odzyskać.

Naiwne `buf = [0; 32]` nie pomaga — sprytny kompilator optymalizujący
zauważa, że `buf` nie jest już później odczytywany i całkowicie usuwa
czyszczenie w ramach „eliminacji martwych zapisów” (dead store elimination).
Dotknęło to kod kryptograficzny w każdym języku — OpenSSL musiał wprowadzić
`OPENSSL_cleanse`, libsodium ma `sodium_memzero`, a Rust ma skrzynkę `zeroize`.

### Rozwiązanie {#the-fix-1}

Funkcja `zeroise`, która:

1. Zapisuje zera do pamięci.
2. Ma widoczny dla kompilatora efekt uboczny zapobiegający eliminacji martwych zapisów (DSE).
3. W idealnym przypadku korzysta z wywołania systemowego specyficznego dla platformy
   (`explicit_bzero`, `memset_s`, `SecureZeroMemory`), gdy jest dostępne.

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize` kieruje wywołania przez prymityw kompilatora `secure_zero`,
który obniża się do ulotnej instrukcji LLVM `memset` (`llvm.memset.p0.i64(..., i1 true)`).
Ponieważ zapis jest ulotny (volatile), przebiegi optymalizacji — w tym eliminacja
martwych zapisów oraz `MemCpyOpt` — zachowują go na poziomach od `-O0` do `-O3` oraz przy LTO.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Zeruje wycinek bajtów przez ulotny memset. Puste wycinki nie robią nic.
public fn secure_zero(slice: &mut [Byte]);

/// Zastępuje każdy bajt w `text` znakiem NUL przy zachowaniu długości w bajtach.
/// Pamięć będąca własnością wartości jest czyszczona ulotnymi zapisami; pamięć
/// wspierana literałem lub współdzielona jest zastępowana nowym buforem wypełnionym zerami.
public fn secure_zero_text(text: &mut Text);

/// Zeruje `n` bajtów pod `ptr` przez ulotny memset.
/// Bezpieczeństwo: `ptr` musi być niepusty (non-null) i wskazywać na zapisywalny,
/// wyłączny obszar o rozmiarze co najmniej `n` bajtów.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Szybki przykład — czyszczenie tymczasowego bufora klucza {#quick-example-wiping-a-temporary-key-buffer}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

Kluczowe niezmienniki i pułapki:

- **Nie zwalnia pamięci.** `secure_zero` nadpisuje bajty w miejscu i nie
  dealokuje kontenera. Porzuć lub zwolnij wartość po wyczyszczeniu.
- **Obejmuje wyłącznie podany bufor.** Kopie utworzone przed wywołaniem
  `secure_zero` lub `secure_zero_text` zachowują swoje oryginalne bajty.
- **Nadpisywanie w czasie stałym.** Każdy bajt wycinka jest zapisywany bez
  gałęzi zależnych od danych.

### Dobre praktyki — obrona w głąb {#best-practices-defence-in-depth}

- **Krótko żyjące sekrety.** Trzymaj klucze w zakresie tak krótko, jak to
  możliwe. Wczytuj z magazynu kluczy tuż przed użyciem, zeruj po użyciu.
- **Zakaz wypisywania debugowego.** Nie implementuj formatowania `Debug` dla
  typów sekretnych. Przyszły atrybut `@opaque_debug` wymusi to statycznie.
- **Sprzętowe magazyny kluczy.** Dla kluczy długoterminowych idealnym miejscem
  jest całkowity brak obecności w pamięci procesu — sprzętowy moduł bezpieczeństwa
  (HSM), platformowy KMS lub obiekt zapieczętowany przez TPM deszyfrowany tylko
  w momencie użycia.
- **Unikaj pułapek Drop-on-panic.** Panika podczas porzucania może uniemożliwić
  wykonanie zerowania. Preferuj wzorce [`ScopeGuard`](/pl/docs/stdlib/runtime),
  które zerują pamięć przy wyjściu z zakresu niezależnie od okoliczności.

---

## Powiązania z innymi modułami {#relationship-to-other-modules}

- [`mac/hmac`](/pl/docs/stdlib/mac) — rodzina HMAC-SHA-2.
  Zawsze weryfikuj znaczniki funkcją `constant_time_eq`.
- [`aead`](/pl/docs/stdlib/security/aead) — deszyfrowanie AEAD już używa
  `constant_time_eq` wewnętrznie.
- [`random`](/pl/docs/stdlib/random) — kryptograficznie bezpieczne oraz
  deterministyczne generatory liczb losowych (`core.random.secure` /
  `core.random.deterministic`).

---

## Układ plików {#file-layout}

| Plik | Rola |
|---|---|
| `core/subtle/mod.vr` | Moduł parasolowy re-eksportujący `constant_time` i `zeroize` |
| `core/subtle/constant_time.vr` | Bezpieczna czasowo równość (`constant_time_eq`) i porównanie trójwartościowe (`constant_time_compare`) |
| `core/subtle/zeroize.vr` | Ulotne czyszczenie pamięci (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`) |

## Odnośniki {#references}

- [Praca Bernsteina o atakach czasowych](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — kanoniczny atak cache-timing na AES
- [Zasady projektowe `libsodium`](https://libsodium.gitbook.io/doc/)
- [Skrzynka `subtle` w języku Rust](https://docs.rs/subtle/) — podobne prymitywy stałoczasowe dla ekosystemu Rust
