---
sidebar_position: 12
title: "Сетевой стек с типами-уточнениями — V1–V10"
description: "Как стек warp (TLS 1.3 + QUIC + X.509) закрывает десять обязательств верификации через SMT-слой."
locale: "ru"
canonicalId: "verification/networking"
canonicalSha256: "41becc62dcd2315f"
slug: "/ru/docs/verification/networking"
---

# Сетевой стек с типами-уточнениями — V1–V10 {#refinement-typed-networking-v1-v10}

Чистый Verum-стек TLS 1.3 + QUIC + X.509 (кодовое имя **warp**) поставляется
с **десятью** обязательствами верификации, выполнения которых требует его архитектура.
Каждое из них выражено типами-уточнениями в точке вызова, поэтому SMT-слой закрывает их
на этапе компиляции — это не проверки времени выполнения и не модульные тесты.

Десять обязательств проистекают из контракта корректности протокола, который
стек должен соблюдать по отношению к окружающей сети: корректность автомата
состояний рукопожатия TLS 1.3, монотонность номеров пакетов QUIC,
невырожденные границы окна управления перегрузкой, учёт защиты
от усиления (anti-amplification), строгая монотонность последовательности AEAD,
границы транспортных параметров и валидация цепочки X.509. Матрица ниже называет каждое из них
и ссылается на его доказательство.

Эта страница сопоставляет каждое обязательство с файлом его теоремы, типом, который
несёт контракт, и тактикой доказательства, используемой решателем.

## Матрица закрытия {#discharge-matrix}

| Теорема | Предмет | Файл | Время доказательства |
|:------:|---------|------|:----------:|
| V1 | Различность меток `derive_secret` в TLS 1.3 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 s |
| V2 | Монотонность поколений KeyUpdate | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 s |
| V3 | Сохранение инварианта `AckRanges.insert` | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 s |
| V4 | `next_pn > largest_acked` в каждом пространстве номеров пакетов | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 s |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 s |
| V6 | Количество активных CID ≤ лимита | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 s |
| V7 | Усиление пути ≤ 3× полученных байт | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 s |
| V8 | Строгая монотонность `seq` в AEAD | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 s |
| V9 | Границы транспортных параметров | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 s |
| V10 | Валидация цепочки X.509 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 s |

## Как закрывается теорема {#how-a-theorem-is-discharged}

Возьмём **V3** — инвариант диапазонов подтверждения (ACK-ranges) — в качестве канонического примера.

Тип `AckRanges` несёт свой инвариант в уточнении:

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // строго убывает, разрыв ≥ 2
```

:::note{title="Запись `@forall` была ошибочной; в языке используется `forall`"}

Более ранняя ревизия этой страницы содержала `@forall … => …`, и предупреждение
здесь фиксировало, что это не разбирается парсером — `error<E018>: expected identifier
or keyword after @`. Эта часть была верной, и такое написание не принадлежит
языку:

```
grep -rn '@forall' grammar/ core/ vcs/
# одно совпадение, и это КОММЕНТАРИЙ в самой цитируемой ниже спецификации, говорящий, что
# квантифицированной форме «нужен @forall над List» — пожелание, а не продукция грамматики
```

Это единственное совпадение стоит прочитать, а не просто подсчитывать. Отпечаток
присутствия сам по себе ничего не доказывает; здесь это слово встречается именно
потому, что комментарий просит о нём.

В чём предупреждение ошиблось, так это в выводе. Форма без префикса ЯВЛЯЕТСЯ
синтаксисом: `forall i in 0..n. p` разбирается в
`requires`, в `ensures`, в клаузе `where` у типа и внутри
`@verify(...)`. Восемь вхождений на этой странице теперь записаны как `forall … .`,
и блоки компилируются.

С другой стороны, остаётся одна оговорка. В наборе соответствия
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` формулирует
попарный шаг над двумя конкретными диапазонами вместо квантифицированной формы,
поскольку Z3 закрывает шаг (i, i+1), а не квантор. Разобрать
его и ДОКАЗАТЬ его — разные вопросы, и данное примечание касается только
первого.

:::

`AckRanges.insert(pn)` несёт постусловие:

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` объявляет обязательство:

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

`well_formed` — это тот же предикат `forall`, который несёт тип. Верификатор
берёт AST функции `insert` (которая находится в
`core/net/quic/ack_ranges.vr`), кодирует его через `verum_smt::backend`
и порождает условие верификации
над `(ranges, pn)`. Компилятор направляет его через
стратегию `refinement_reflection` из
[`verification/smt-routing`](/ru/docs/verification/smt-routing) и
возвращает `unsat` (отрицание постусловия невыполнимо),
что является доказательством общезначимости.

## V7 в деталях — защита от усиления {#v7-in-detail-anti-amplification}

`Path` отслеживает `bytes_sent` и `bytes_received` и ограничивает исходящую
передачу:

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

V7 гласит: пока путь не валидирован, ни один вызов `can_send` не может вернуть
`Ok(_)`, если это поднимет `bytes_sent` выше потолка в 3×. Решатель
закрывает это, доказывая импликацию: `requested ≤
3*bytes_received - bytes_sent` (единственная ветвь, возвращающая Ok).

Спутник времени выполнения: `path_anti_amp.vr` проверяет то же свойство
на десятках последовательностей вставки для эшелонированной защиты при
визуальной перепроверке.

## V10 — цепочка X.509 {#v10-x-509-chain}

Наиболее структурная из десяти. `VerifiedChain` несёт:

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

Три подусловия: непустота, валидность подписи на каждом смежном ребре,
якорь в хранилище доверия. `chain.validate(chain, &trust)` — это
конструктивная функция, чьим типом возвращаемого значения является уточнённый `VerifiedChain` —
поэтому её вызов и извлечение значения и являются артефактом доказательства.

## Зависимости {#dependencies}

Каждый вызов верификации проходит через SMT-слой над QF_AUFLIA по модулю
кодировки типизированного AST языка. Предыстория:

- [Конвейер верификации](/ru/docs/architecture/verification-pipeline)
- [Маршрутизация SMT](/ru/docs/verification/smt-routing) — когда использовать SMT,
  отражение уточнений (refinement reflection) или резервный абстрактный интерпретатор.
- [Контрпримеры](/ru/docs/verification/counterexamples) — как
  читать сбой `unsat`, когда одна из этих теорем перестаёт
  закрываться после изменения кода.

## Локальное воспроизведение {#reproducing-locally}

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

Если какая-либо из десяти теорем переходит в `verify-fail` после изменения её
базового модуля, изменение отклоняется на этапе компиляции — та же
дисциплина, что и при ошибке типов. Шлюз CI прогоняет каждое обязательство на
сетевом корпусе `warp` при каждом коммите.

## См. также {#see-also}

- [Справочник по QUIC](/ru/docs/stdlib/net/quic/) — структура модулей, к которой
  относится каждая теорема.
- [Справочник по TLS 1.3](/ru/docs/stdlib/net/tls/) — сторона рукопожатия.
