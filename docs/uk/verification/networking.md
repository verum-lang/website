---
sidebar_position: 12
title: "Мережеві протоколи з типами-уточненнями — V1–V10"
description: "Як стек warp для TLS 1.3 + QUIC + X.509 закриває десять зобов'язань верифікації через шар SMT."
locale: "uk"
canonicalId: "verification/networking"
canonicalSha256: "41becc62dcd2315f"
slug: "/uk/docs/verification/networking"
---

# Мережеві протоколи з типами-уточненнями — V1–V10 {#refinement-typed-networking-v1-v10}

Чисто Verum-реалізація стека TLS 1.3 + QUIC + X.509 (кодова назва **warp**) постачається
з **десятьма** зобов'язаннями верифікації, виконання яких вимагає її проєкт.
Кожне з них задано через тип-уточнення в місці виклику, тому шар SMT закриває їх
під час компіляції — це не перевірки часу виконання (assert) і не модульні тести.

Десять зобов'язань походять із контракту коректності протоколу, який
стек має підтримувати щодо навколишньої мережі: коректна сформованість автомата станів
рукостискання TLS 1.3, монотонність номерів пакетів QUIC,
невироджені межі вікна контролю перевантаження, облік захисту від посилення (anti-amplification),
сувора монотонність послідовності AEAD, межі транспортних параметрів
та валідація ланцюжка X.509. Матриця нижче називає кожне зобов'язання
та посилається на його доведення.

Ця сторінка зіставляє кожне зобов'язання з файлом його теореми, типом, який
несе контракт, та тактикою доведення, яку використовує солвер.

## Матриця закриття {#discharge-matrix}

| Теорема | Предмет | Файл | Час доведення |
|:-------:|---------|------|:-------------:|
| V1 | Розрізнюваність міток `derive_secret` у TLS 1.3 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 с |
| V2 | Монотонність покоління KeyUpdate | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 с |
| V3 | Збереження інваріанта `AckRanges.insert` | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 с |
| V4 | `next_pn > largest_acked` у межах простору номерів пакетів | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 с |
| V5 | `cwnd ≥ MIN_WINDOW` у NewReno | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 с |
| V6 | Кількість активних CID ≤ ліміту | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 с |
| V7 | Посилення шляху ≤ 3× отриманих байтів | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 с |
| V8 | Сувора монотонність `seq` в AEAD | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 с |
| V9 | Межі транспортних параметрів | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 с |
| V10 | Валідація ланцюжка X.509 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 с |

## Як закривається теорема {#how-a-theorem-is-discharged}

Візьмемо **V3** — інваріант діапазонів підтвердження (ACK-ranges) — як канонічний зразок.

Тип `AckRanges` несе свій інваріант в уточненні:

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // суворо спадний порядок, розрив ≥ 2
```

:::note{title="Правопис `@forall` був хибним; `forall` — справжній синтаксис"}

Попередня редакція цієї сторінки містила `@forall … => …`, і попередження
тут фіксувало, що це не розбирається парсером — `error<E018>: expected identifier
or keyword after @`. У цьому воно мало рацію, такий запис не належить
мові:

```
grep -rn '@forall' grammar/ core/ vcs/
# один збіг, і це КОМЕНТАР у самій зазначеній нижче специфікації, де сказано, що
# квантифікована форма "needs @forall over a List" — побажання, а не продукція
```

Цей єдиний збіг варто прочитати, а не просто порахувати. Сама наявність рядка
нічого не доводить; тут слово трапляється саме тому,
що коментар його просить.

Помилковим у тому попередженні був висновок. Форма без префікса Є
синтаксисом: `forall i in 0..n. p` розбирається в
`requires`, в `ensures`, у клаузі `where` на типі та всередині
`@verify(...)`. Вісім входжень на цій сторінці тепер мають вигляд `forall … .`,
і блоки компілюються.

Залишається одне застереження з іншого боку. Файл
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` у наборі тестів відповідності формулює
попарний крок над двома конкретними діапазонами, а не квантифіковану форму,
оскільки Z3 закриває крок (i, i+1), а не квантор. Розбір
синтаксису та його ДОВЕДЕННЯ — різні питання, і ця примітка стосується лише
першого.

:::

`AckRanges.insert(pn)` несе постумову:

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` оголошує зобов'язання:

```verum
@verify(smt-backend)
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

`well_formed` — це той самий предикат `forall`, який несе тип. Верифікатор
бере AST функції `insert` (що міститься в
`core/net/quic/ack_ranges.vr`), кодує його через `verum_smt::backend`
і генерує умову верифікації
над `(ranges, pn)`. Компілятор спрямовує її через стратегію
`refinement_reflection` із
[`verification/smt-routing`](/uk/docs/verification/smt-routing) і
повертає `unsat` (заперечення постумови є невиконуваним),
що і є доведенням загальнозначимості.

## V7 детально — захист від посилення {#v7-in-detail-anti-amplification}

`Path` відстежує `bytes_sent` і `bytes_received` та обмежує вихідне
надсилання:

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

V7 стверджує: поки шлях не валідований, жоден виклик `can_send` не може повернути
`Ok(_)`, якщо це підніме `bytes_sent` вище межі 3×. Солвер
закриває це, доводячи імплікацію: `requested ≤
3*bytes_received - bytes_sent` (єдина гілка, що повертає Ok).

Супутник часу виконання: `path_anti_amp.vr` перевіряє ту саму властивість
на десятках послідовностей вставки для подвійного контролю очима
та глибинного захисту.

## V10 — ланцюжок X.509 {#v10-x-509-chain}

Найбільш структурне з десяти зобов'язань. `VerifiedChain` несе:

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

Три підумови: непорожність, валідність підпису на кожному суміжному ребрі,
якір у сховищі довіри. `chain.validate(chain, &trust)` є
конструктивною функцією, типом повернення якої є уточнений `VerifiedChain`
— тож її виклик і розгортання результату є артефактом доведення.

## Залежності {#dependencies}

Кожен виклик верифікації проходить через шар SMT над QF_AUFLIA за модулем
типізованого AST-кодування мови. Контекст:

- [Конвеєр верифікації](/uk/docs/architecture/verification-pipeline)
- [Маршрутизація SMT](/uk/docs/verification/smt-routing) — коли використовувати SMT,
  відображення уточнень (refinement reflection) або резервний абстрактний інтерпретатор.
- [Контрприклади](/uk/docs/verification/counterexamples) — як
  читати збій `unsat`, коли одна з цих теорем перестає
  закриватися після зміни коду.

## Локальне відтворення {#reproducing-locally}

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

Якщо будь-яка з десяти теорем перейде у стан `verify-fail` після зміни у відповідному
модулі, зміна відхиляється під час компіляції — за тією ж
дисципліною, що й помилка типів. Перевірка CI запускає кожне зобов'язання проти
мережевого корпусу `warp` на кожному коміті.

## Див. також {#see-also}

- [Довідник QUIC](/uk/docs/stdlib/net/quic/) — структура модулів, до якої
  застосовується кожна теорема.
- [Довідник TLS 1.3](/uk/docs/stdlib/net/tls/) — частина, що стосується рукостискання.
