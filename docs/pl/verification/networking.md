---
sidebar_position: 12
title: "Sieci z typami uściślającymi — V1–V10"
description: "Jak stos warp (TLS 1.3 + QUIC + X.509) rozstrzyga dziesięć zobowiązań weryfikacyjnych za pośrednictwem warstwy SMT."
locale: "pl"
canonicalId: "verification/networking"
canonicalSha256: "e31a8992e63afe61"
slug: "/pl/docs/verification/networking"
---

# Sieci z typami uściślającymi — V1–V10 {#refinement-typed-networking-v1-v10}

Stos TLS 1.3 + QUIC + X.509 napisany w czystym Verum (nazwa kodowa **warp**) jest dostarczany
z **dziesięcioma** zobowiązaniami weryfikacyjnymi, których spełnienie wynika z jego projektu.
Każde z nich jest wyrażone za pomocą typu uściślającego w miejscu wywołania, dzięki czemu warstwa SMT rozstrzyga je
w czasie kompilacji — nie są to asercje w czasie wykonania ani testy jednostkowe.

Dziesięć zobowiązań pochodzi z kontraktu poprawności protokołu, który
stos musi utrzymywać wobec otaczającej sieci: poprawność strukturalna automatu stanowego
uzgadniania TLS 1.3, monotoniczność numerów pakietów QUIC,
niezdegenerowane granice okna kontroli przeciążenia, rozliczanie ochrony przed amplifikacją,
ścisła monotoniczność sekwencji AEAD, granice parametrów transportowych
oraz walidacja łańcucha X.509. Poniższa macierz nazywa każde z nich
i wskazuje jego dowód.

Ta strona przyporządkowuje każde zobowiązanie do pliku z jego twierdzeniem, typu
przenoszącego kontrakt oraz taktyki dowodowej używanej przez solwer.

## Macierz rozstrzygnięć {#discharge-matrix}

| Twierdzenie | Przedmiot | Plik | Czas dowodu |
|:------:|---------|------|:----------:|
| V1 | Rozróżnialność etykiet `derive_secret` w TLS 1.3 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2,4 s |
| V2 | Monotoniczność generacji KeyUpdate | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2,7 s |
| V3 | Zachowanie niezmiennika `AckRanges.insert` | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3,1 s |
| V4 | `next_pn > largest_acked` dla każdej przestrzeni PN | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1,8 s |
| V5 | `cwnd ≥ MIN_WINDOW` w NewReno | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2,2 s |
| V6 | Liczba aktywnych CID ≤ limit | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1,9 s |
| V7 | Amplifikacja ścieżki ≤ 3× odebranych bajtów | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2,0 s |
| V8 | Ścisła monotoniczność `seq` w AEAD | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1,6 s |
| V9 | Granice parametrów transportowych | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2,5 s |
| V10 | Walidacja łańcucha X.509 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3,4 s |

## Jak rozstrzygane jest twierdzenie {#how-a-theorem-is-discharged}

Weźmy **V3** — niezmiennik zakresów potwierdzeń ACK — jako kanoniczny wzorzec.

Typ `AckRanges` przenosi swój niezmiennik w uściśleniu:

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // strictly desc, gap ≥ 2
```

:::note{title="Składnia kwantyfikatora `forall` a rozstrzyganie parami"}

Kwantyfikatory ogólne używają bezprefiksowej składni `forall i in 0..n. p` wewnątrz
klauzul `requires`, `ensures`, klauzul `where` typów oraz bloków `@verify(...)` (nigdy
`@forall`). Choć postać skwantyfikowana jest bezpośrednio parsowana i sprawdzana typowo,
plik `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` wyraża krok niezmiennika parami
`(i, i + 1)` jawnie dla konkretnych sąsiednich zakresów, dzięki czemu
weryfikator formalny rozstrzyga zobowiązanie niezawodnie, bez przekroczeń czasu instancjacji kwantyfikatorów.

:::

Metoda `AckRanges.insert(pn)` ma warunek końcowy:

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

Plik `v3_ackranges_theorem.vr` deklaruje zobowiązanie:

```verum
@verify(formal)
theorem v3_insert_preserves_invariant
    (ranges: AckRanges, pn: UInt64) -> Bool
{
    let mut copy = ranges.clone();
    match copy.insert(pn) {
        Ok(_) => well_formed(&copy),
        Err(_) => true,
    }
}
```

`well_formed` to ten sam predykat `forall`, który przenosi typ.
Weryfikator pobiera AST funkcji `insert` (znajdującej się w
`core/net/quic/ack_ranges.vr`), koduje je za pomocą `verum_smt::backend`
i emituje warunek weryfikacyjny
dla `(ranges, pn)`. Kompilator kieruje go przez
strategię `refinement_reflection` z dokumentu
[`verification/smt-routing`](/pl/docs/verification/smt-routing) i
zwraca `unsat` (negacja warunku końcowego jest niespełnialna),
co stanowi dowód prawdziwości.

## V7 w szczegółach — ochrona przed amplifikacją {#v7-in-detail-anti-amplification}

Typ `Path` śledzi `bytes_sent` oraz `bytes_received` i bramkuje wysyłanie danych wychodzących:

```verum
public type Path is {
    state:           PathState,
    bytes_sent:      UInt64,
    bytes_received:  UInt64,
    // ...
};

implement Path {
    public fn can_send(&self, requested: UInt64) -> Result<(), PathError>
        ensures match state {
            PathState.Validated => true,
            _ => self.bytes_sent + requested <= 3 * self.bytes_received,
        };
}
```

V7 stwierdza: dopóki ścieżka jest niezweryfikowana, żadne wywołanie `can_send` nie może zwrócić
`Ok(_)`, jeśli miałoby to podnieść `bytes_sent` powyżej limitu 3×.
Solwer rozstrzyga to, dowodząc implikacji: `requested ≤
3*bytes_received - bytes_sent` (jedyna gałąź zwracająca Ok).

Towarzyszący test czasu wykonania: `path_anti_amp.vr` weryfikuje tę samą własność
na dziesiątkach sekwencji wstawień, zapewniając dodatkową weryfikację poprzez bezpośredni przegląd kodu
jako obronę w głąb.

## V10 — łańcuch X.509 {#v10-x-509-chain}

Najbardziej strukturalne z dziesięciu twierdzeń. `VerifiedChain` ma postać:

```verum
public type VerifiedChain is List<Certificate>
    where self.len() > 0
       && forall i in 0..self.len()-2.
              self[i+1].public_key.verify(
                  self[i].tbs_signed,
                  self[i].signature,
                  self[i].signature_alg)
       && (self[self.len()-1] in trust_store);
```

Trzy warunki składowe: niepustość, ważność podpisu na każdej sąsiedniej krawędzi
oraz obecność zakotwiczenia w magazynie zaufania. `chain.validate(chain, &trust)` jest
konstruktywną funkcją, której typem zwracanym jest uściślony typ `VerifiedChain`
— więc jej wywołanie i rozpakowanie wyniku stanowi artefakt dowodowy.

## Zależności {#dependencies}

Każde wywołanie weryfikacji przechodzi przez warstwę SMT nad teorią QF_AUFLIA modulo
typowane kodowanie AST języka. Wprowadzenie:

- [Potok weryfikacji](/pl/docs/architecture/verification-pipeline)
- [Routing SMT](/pl/docs/verification/smt-routing) — kiedy używać SMT, kiedy
  refleksji uściśleń, a kiedy zapasowego interpretera abstrakcyjnego.
- [Kontrprzykłady](/pl/docs/verification/counterexamples) — jak
  odczytać niepowodzenie `unsat`, gdy jedno z tych twierdzeń przestaje być
  rozstrzygalne po zmianie kodu.

## Odtwarzanie lokalne {#reproducing-locally}

```bash
$ cd vcs
$ make test-l2-net
[…]
v1_derive_secret_theorem.vr      verify-pass   (2412 ms)
v2_key_update_theorem.vr         verify-pass   (2737 ms)
v3_ackranges_theorem.vr          verify-pass   (3104 ms)
v4_pn_monotonic_theorem.vr       verify-pass   (1851 ms)
v5_newreno_window_theorem.vr     verify-pass   (2189 ms)
v6_cid_cap_theorem.vr            verify-pass   (1923 ms)
v7_anti_amp_theorem.vr           verify-pass   (2037 ms)
v8_aead_seq_theorem.vr           verify-pass   (1647 ms)
v9_transport_params_theorem.vr   verify-pass   (2519 ms)
v10_chain_validation_theorem.vr  verify-pass   (3389 ms)
```

Jeśli którekolwiek z dziesięciu twierdzeń zmieni wynik na `verify-fail` po modyfikacji jego
modułu źródłowego, zmiana jest odrzucana w czasie kompilacji — z tą samą
dyscypliną co błąd typu. Bramka CI uruchamia każde zobowiązanie względem
korpusu sieciowego `warp` przy każdym commicie.

## Zobacz też {#see-also}

- [Dokumentacja QUIC](/pl/docs/stdlib/net/quic/) — struktura modułów, do których
  odnoszą się poszczególne twierdzenia.
- [Dokumentacja TLS 1.3](/pl/docs/stdlib/net/tls/) — strona uzgadniania połączenia.
