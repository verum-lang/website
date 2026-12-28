---
sidebar_position: 20
title: "Координата MSFS (Framework, ν, τ)"
description: "Документация Verum: координата MSFS (Framework, ν, τ)."
locale: "ru"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/ru/docs/verification/msfs-coord"
---

# Координата MSFS — решётка `(Framework, ν, τ)` для теорем {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Каждая теорема в Verum имеет каноническую координату MSFS
> `(Framework, ν, τ)`: от каких богатых (Rich) оснований она зависит, на
> какой ν-страте Diakrisis она живёт и является ли её доказательство
> интенсиональным (τ=1) или экстенсиональным (τ=0). Координата
> вычисляется во время аудита и проецирует теорему в
> классифицирующий 2-стек `𝔐` теории MSFS.


---

## Быстрый старт {#quick-start}

Представьте конечную тройку ординальных координат и сравните позиции страт MSFS лексикографически:

```verum
/// Finite ordinal coordinate triple modeling an MSFS stratum position.
type Coord is { foundation: Int, stratum: Int, level: Int };

fn coord_le(a: &Coord, b: &Coord) -> Bool {
    if a.foundation != b.foundation { return a.foundation < b.foundation; }
    if a.stratum != b.stratum { return a.stratum < b.stratum; }
    a.level <= b.level
}

fn main() {
    let c0 = Coord { foundation: 0, stratum: 1, level: 0 };
    let c1 = Coord { foundation: 0, stratum: 2, level: 1 };
    assert(coord_le(&c0, &c1));
    print(f"msfs-coord ordered: ({c0.foundation},{c0.stratum},{c0.level}) <= ({c1.foundation},{c1.stratum},{c1.level})");
}
```

## 1. Классификатор MSFS {#1-the-msfs-classifier}

`𝔐` — это пространство модулей формальных систем, классифицирующий
2-стек MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)):
его точками являются классы эквивалентности Мориты *богатых оснований* (Rich foundations)
(формальных теорий, удовлетворяющих (R1)–(R5)), а его k-морфизмами —
точные интерпретации и доказуемые естественные эквивалентности.

Теорема T имеет *координату* `(Fw, ν, τ)` в `𝔐`:

- **Fw** — охват фреймворков (framework footprint): множество аксиом `@framework(name,
  citation)`, от которых зависит T. Вычисляется обходом CoreTerm теоремы T
  и извлечением каждого узла `FrameworkAxiom`.
- **ν** — ординал стратификации глубины Diakrisis: насколько
  M-итерированным является рассуждение T. Конечный для обычных индуктивных
  доказательств; ω для доказательств, обращающихся к ∞-категорной инфраструктуре;
  ω·n+k для доказательств, комбинирующих несколько зависимостей ω-страты.
- **τ** — флаг интенсиональности: `true` (интенсиональный, срез MLTT)
  для доказательств, уважающих интенсиональное равенство; `false`
  (экстенсиональный, срез ETT) для доказательств, зависящих от операторно-алгебраического
  или дефиниционального коллапса (например, реконструкция
  Конна, классификация Петца).

Координата вычисляется и выводится с помощью:

```bash
verum audit --coord               # обычный вывод
verum audit --coord --format json # удобный для CI формат
```

Команда обходит каждый файл `.vr` в каталоге текущего манифеста проекта
(позиционный аргумент пути не принимается).

---

## 2. Тип Ordinal {#2-the-ordinal-type}

ν — это *счётный ординал*; `core.theory_interop.coord` поставляет
кодировку, охватывающую всё ниже ε₀ — гораздо больше, чем
требуется стандартному набору six-pack. Кодировка представляет собой канонический
префикс нормальной формы Кантора ниже ε₀:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ конечный; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // аддитивный остаток
};
```

Пара `(omega_coefficient, finite_offset)` кодирует ординал
`ω·omega_coefficient + finite_offset`, так что:

| Ординал | `omega_coefficient` | `finite_offset` |
|---------|---------------------|-----------------|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Конструкторы:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

Сравнение `ord_lt(a, b)` является лексикографическим по паре —
строго верным отношению `<` ординалов вплоть до ε₀:
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` возвращает лексикографический максимум; `ord_eq` — структурное равенство.

Та же кодировка находится в `crates/verum_cli/src/commands/audit.rs`
(`CliOrdinal`), поэтому стандартная библиотека `.vr` и CLI
побайтово согласуются в отображении ν. Общая кодировка является
единым источником истины.

---

## 3. Таблица ν стандартного набора six-pack {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework` (используемая в
`core.theory_interop.coord.coord_of`) поставляет курируемую таблицу
поиска `(framework, ν, τ)` для стандартных фундаментальных пакетов
([поверхность верификации](framework-axioms.md)) плюс `owl2_fs` и нейтральную
артикуляцию Actic:

| Фреймворк | ν | Обоснование |
|-----------|---|-------------|
| `actic.raw` | 0 | Без основания; нейтральный элемент решётки. |
| `lurie_htt` | ω | ∞-категорные пополнения, инфраструктура ω-страты. |
| `schreiber_dcct` | ω + 2 | Когезивный ∞-топос расширяет `lurie_htt` посредством `∫ ⊣ ♭ ⊣ ♯` (две дополнительные модальности). |
| `connes_reconstruction` | ω | Операторно-алгебраическое ∞-представление; та же глубина, что и в Lurie HTT. |
| `petz_classification` | 2 | Конечноразмерные матричные метрики; ограниченный анализ. |
| `arnold_catastrophe` | 2 | Классификатор нормальных форм коразмерности ≤ 4; ограниченная коразмерность. |
| `baez_dolan` | ω + 1 | n-категории с гипотезой стабилизации. |
| `owl2_fs` | 1 | Разрешимый фрагмент SROIQ DL; логика первого порядка с ограниченной модальной глубиной. |

Неизвестные / пользовательские фреймворки отображаются в `MsfsCoordOrigin.Unregistered`
(а `"diakrisis"` отображается в `MsfsCoordOrigin.MetaClassifier`), для которых
`coord_label()` возвращает `Maybe.None` вместо кортежа `(0, intensional)` по
умолчанию. Курируемый каталог в `core/theory_interop/coord.vr` в настоящее время
охватывает 28 записей фреймворков плюс `"diakrisis"`.

---

## 4. Флаг τ {#4-the-τ-flag}

τ разделяет *интенсиональные* основания (Пер Мартин-Лёф — типы
суть утверждения, равенство есть путь) и *экстенсиональные* основания
(Бишоп — типы суть множества, равенство разрешимо). Ядро Verum
имеет τ=1 (интенсиональное, кубическая база CCHM); пакет аксиом
фреймворка имеет τ=1, если его тело говорит об интенсиональной структуре
(эквивалентность, пути, гомотопия), и τ=0, если оно говорит об
экстенсиональной структуре (операторные алгебры, проекции гильбертовых
пространств, ограниченные матричные метрики).

| Фреймворк | τ | Примечания |
|-----------|---|------------|
| `actic.raw` | extensional | Тривиально экстенсиональный — без основания. |
| `lurie_htt` | intensional | Квазикатегории, ∞-категорная эквивалентность. |
| `schreiber_dcct` | intensional | Примитивы когезивного ∞-топоса — это пути. |
| `connes_reconstruction` | extensional | Дефинициональный коллапс спектральных троек. |
| `petz_classification` | extensional | Операторно-монотонные функции, разрешимые с точностью до дефиниционального равенства. |
| `arnold_catastrophe` | intensional | Топологические нормальные формы катастроф. |
| `baez_dolan` | intensional | n-категорная инфраструктура интенсиональна. |
| `owl2_fs` | intensional | Синтаксическое дерево DL несёт интенсиональную информацию о путях. |

Функция `coord_of(α)` возвращает `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`,
где `origin` имеет вид `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`;
вызовите `coord_label(c)` для проекции `Maybe<MsfsLabel>` (`{ ordinal, tau }`).

---

## 5. Проекция `theorem_coord` {#5-the-theoremcoord-projection}

Теорема обычно зависит от **нескольких** аксиом фреймворков.
`theorem_coord` сворачивает список координат MSFS в
`MsfsTheoremCoord`:

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = интенсиональный, false = экстенсиональный
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

Теоретико-решёточная семантика:

- **`dependencies`** (`dependency_coords`) — сохраняет каждый входной
  `MsfsCoord` по порядку вместе с его `MsfsCoordOrigin`.
- **`dependency_max.ordinal`** — супремум (лексикографический максимум) ординалов
  по всем аксиомам, когда каждая зависимость имеет допустимую метку. Теорема,
  использующая `lurie_htt` (ω) и `petz_classification` (2), имеет ν = ω;
  использующая `schreiber_dcct` (ω+2) и `lurie_htt` (ω), имеет ν = ω+2.
- **`dependency_max.tau`** — *конъюнктивная* величина: теорема интенсиональна
  только в том случае, если интенсиональна каждая зависимость. Единственная
  экстенсиональная зависимость переключает всю теорему в экстенсиональную —
  экстенсиональность является *поглощающим* элементом τ-конъюнкции.

Пустые входные данные — или любой входной список, содержащий запись
`Unregistered`, `MetaClassifier` или недопустимый ординал — возвращают
`dependency_max: Maybe.None` (`"Empty inputs have no maximum"`).

### 5.1 Разобранный пример {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// sup над { ω, ω+2, 2 } = ω+2, а petz_classification экстенсионален (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Записаны три зависимости.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. CLI `verum audit --coord` {#6-the-verum-audit-coord-cli}

`verum audit --coord` обходит каждый маркер `@framework(name, "citation")`
в проекте (теоремы, леммы, следствия, аксиомы) и
проецирует каждый уникальный фреймворк в его координату `(Framework, ν, τ)`.
Обычный вывод группирует по фреймворку с разделом сводки по каждой теореме;
вывод JSON (`schema_version: 3`) выдаёт `parsed_files`,
`skipped_files`, `frameworks` (каждый с `origin` и структурированной парой
`ordinal_omega_coefficient` / `ordinal_finite_offset`),
`per_theorem`, `malformed` и `invalid_verify`:

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

Declared MSFS framework labels (Framework, ν, τ)
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 4 theorem-level marker(s) across 4 framework(s):

  ▸ connes_reconstruction  ν=ω  τ=extensional  (1 marker)
    · axiom spectral_reconstruction  —  Connes-Chamseddine 2008  (src/lib.vr)

  ▸ lurie_htt  ν=ω  τ=intensional  (1 marker)
    · axiom yoneda_full  —  Lurie 2009 — HTT 6.2.2.7  (src/lib.vr)

  ▸ petz_classification  ν=2  τ=extensional  (1 marker)
    · axiom monotone_metrics  —  Petz 1996  (src/lib.vr)

  ▸ schreiber_dcct  ν=ω+2  τ=intensional  (1 marker)
    · axiom cohesive_modalities  —  Schreiber arXiv:1310.7930  (src/lib.vr)
```

Вывод JSON (усечённый):

```json
{
  "schema_version": 3,
  "parsed_files": 1,
  "skipped_files": 0,
  "frameworks": [
    {
      "framework": "lurie_htt",
      "origin": "catalogue",
      "ordinal": "ω",
      "ordinal_omega_coefficient": 1,
      "ordinal_finite_offset": 0,
      "tau": true,
      "usages": [
        {
          "item_kind": "axiom",
          "item_name": "yoneda_full",
          "citation": "Lurie 2009 — HTT 6.2.2.7",
          "file": "src/lib.vr"
        }
      ]
    }
  ],
  "per_theorem": [],
  "malformed": [],
  "invalid_verify": []
}
```

Структурированная пара `(ordinal_omega_coefficient,
ordinal_finite_offset)` позволяет информационным панелям корректно сортировать
`{ω, ω+2, 2, 0}` без разбора глифов Юникода.

---

## 7. Три операции межтеорийного взаимодействия {#7-the-three-theory-interop-operations}

`core.theory_interop.core` предоставляет три основные операции
межтеорийного взаимодействия:

```verum
public fn load_theory(
    registry: &mut TheoryRegistry,
    theory: Theory,
) -> Maybe<LoadedTheory>;                                    // §10.1

public fn translate(
    source: &LoadedTheory,
    target: &LoadedTheory,
    partial_map: &List<(Int, Int)>,
) -> Maybe<TranslationResult>;                               // §10.2

public fn check_coherence(
    registry: &TheoryRegistry,
    translation_pairs: &List<(Text, Text)>,
) -> CoherenceResult;                                        // §10.3
```

### 7.1 `load_theory` — вложение Йонеды {#7-1-loadtheory-yoneda-embedding}

Регистрирует именованную теорию `Theory` (утверждения и граф зависимостей) в
`TheoryRegistry` и возвращает `Maybe.Some(LoadedTheory)` с монотонным
дескриптором реестра (или `Maybe.None`, если имя пустое или уже
зарегистрировано).

### 7.2 `translate` — расширение Кана {#7-2-translate-kan-extension}

Вычисляет консервативные/оптимистичные границы утверждений и степень препятствия
`Obs(F) ∈ [0, 1]` по частичному отображению индексов утверждений `partial_map`
между `source` и `target`, возвращая `Maybe.Some(TranslationResult)` (или
`Maybe.None` при недопустимых индексах или дублирующихся источниках).

Пороговые значения вердикта по §10.2 (в
`core.theory_interop.coord.TranslationVerdict`):

| Диапазон | Вердикт | Допускает? |
|----------|---------|------------|
| `Obs(F) == 0` | Свидетельство эквивалентности Мориты (Morita-equivalence witness) | да |
| `(0, 0.05]` | Сильная трансляция (Strong translation) | да |
| `(0.05, 0.20]` | Умеренная трансляция (Moderate translation) | да |
| `(0.20, 0.50]` | Слабая трансляция (Weak translation) | да |
| `(0.50, 1]` | Нетранслируемо (Untranslatable — отказ) | нет |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — спуск Чеха {#7-3-checkcoherence-čech-descent}

Проверяет зарегистрированные попарные трансляции, перечисленные в
`translation_pairs`, по `registry` и верифицирует треугольную/композиционную
когерентность на перекрытиях, возвращая `CoherenceResult` с зафиксированными
нарушениями и степенью препятствия.

Это **операция спуска**, которая позволяет *сети* трансляций теорий
образовать глобально согласованную картину: трансляции
согласуются на тройных перекрытиях, следовательно, они склеиваются в единое глобальное
сечение.

---

## 8. Где искать в кодовой базе {#8-where-to-look-in-the-codebase}

| Поверхность | Исходный код |
|-------------|--------------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` и `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` и `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 верхняя грань по нескольким фреймворкам `theorem_coord` | `core/theory_interop/coord.vr` |
| обычный вывод + вывод JSON `verum audit --coord` | `crates/verum_cli/src/commands/audit.rs` |
| Структурированный тип `Ordinal` (нормальная форма Кантора) | `core/theory_interop/coord.vr` |
| Вспомогательные функции сохранения автоиндуцированного ε(α) | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. Дополнительное чтение {#9-further-reading}

- [Аксиомы фреймворков](framework-axioms.md) — система `@framework(name,
  citation)`, порождающая используемые здесь Articulation.
- [Двойственная стандартная библиотека OC / DC](actic-dual.md) — сторона двойственности,
  ориентированная на зависимости; источник `Articulation` и `Enactment`.
- [Гигиена артикуляции](articulation-hygiene.md) — гигиена поверхности
  для самореферентных конструкций, взаимодействующих со
  слоем аксиом фреймворков.
- [Доверенное ядро](trusted-kernel.md) — правила ядра
  (`K-FwAx`, `K-Refine`), потребляющие аксиомы фреймворков.
- Спецификация MSFS — определяет 2-стек модулей `𝔐` и
  проекцию `(Fw, ν, τ)`, которой следует API этого модуля. Базовый
  документ (препринт Sereda, MSFS) служит нормативным
  источником для четырёх страт `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs`
  и доказательства AFN-T того, что `L_Abs == ∅`.
