---
sidebar_position: 20
title: "Координата MSFS (Framework, ν, τ)"
description: "Документація Verum: Координата MSFS (Framework, ν, τ)."
locale: "uk"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/uk/docs/verification/msfs-coord"
---

# Координата MSFS — ґратка `(Framework, ν, τ)` для теорем {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Кожна теорема у Verum має канонічну координату MSFS
> `(Framework, ν, τ)`: від яких багатих фундаментів (Rich foundations) вона залежить, на
> якій ν-страті Diakrisis вона живе та чи є її доведення
> інтенсіональним (τ=1) або екстенсіональним (τ=0). Координата
> обчислюється під час аудиту та проєктує теорему в
> класифікувальний 2-стек `𝔐` теорії MSFS.


---

## Швидкий старт {#quick-start}

Подайте скінченну трійку ординальних координат і порівняйте позиції страт MSFS лексикографічно:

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

## 1. Класифікатор MSFS {#1-the-msfs-classifier}

`𝔐` — це простір модулів формальних систем — класифікувальний
2-стек MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)):
його точками є класи Моріта-еквівалентності *багатих фундаментів*
(формальних теорій, що задовольняють (R1)–(R5)), а його k-морфізмами є
вірні інтерпретації та довідні природні еквівалентності.

Теорема T має *координату* `(Fw, ν, τ)` у `𝔐`:

- **Fw** — фреймворковий слід: множина аксіом `@framework(name,
  citation)`, від яких залежить T. Обчислюється обходом CoreTerm теореми T
  та видобуванням кожного вузла `FrameworkAxiom`.
- **ν** — ординал стратифікації глибини Diakrisis: наскільки
  M-ітерованим є міркування T. Скінченний для звичайних індуктивних
  доведень; ω — для доведень, що залучають ∞-категорійну інфраструктуру;
  ω·n+k — для доведень, які компонують кілька залежностей ω-страти.
- **τ** — інтенсіональний прапорець: `true` (інтенсіональний, MLTT-зріз)
  для доведень, що поважають інтенсіональну рівність; `false`
  (екстенсіональний, ETT-зріз) для доведень, що залежать від операторно-алгебричного
  або дефініційного колапсу (наприклад, реконструкція Конна,
  класифікація Петца).

Координата обчислюється та виводиться через:

```bash
verum audit --coord               # звичайний вивід
verum audit --coord --format json # зручний для CI
```

Команда обходить кожен файл `.vr` у каталозі поточного маніфесту проєкту
(позиційний аргумент шляху не приймається).

---

## 2. Тип Ordinal {#2-the-ordinal-type}

ν є *зліченним ординалом*; `core.theory_interop.coord` постачає
кодування, яке охоплює все нижче ε₀ — значно більше, ніж потрібно
стандартній шістці (six-pack). Кодування є канонічним префіксом
нормальної форми Кантора нижче ε₀:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ скінченний; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // адитивний залишок
};
```

Пара `(omega_coefficient, finite_offset)` кодує ординал
`ω·omega_coefficient + finite_offset`, отже:

| Ординал | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Конструктори:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

Порівняння `ord_lt(a, b)` є лексикографічним за парою —
суворо точним щодо відношення `<` ординалів аж до ε₀:
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` повертає лексикографічний максимум; `ord_eq` — структурна рівність.

Таке саме кодування міститься в `crates/verum_cli/src/commands/audit.rs`
(`CliOrdinal`), тож стандартна бібліотека `.vr` та CLI
збігаються побайтово у відображенні ν. Спільне кодування є
єдиним джерелом істини.

---

## 3. Таблиця ν для стандартної шістки {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework` (що використовується функцією
`core.theory_interop.coord.coord_of`) постачає курований
пошук `(framework, ν, τ)` для стандартних фундаментних пакетів
([поверхня верифікації](framework-axioms.md)) плюс `owl2_fs` і нейтральна
артикуляція Actic:

| Фреймворк | ν | Обґрунтування |
|---|---|---|
| `actic.raw` | 0 | Без фундаменту; нейтральний елемент ґратки. |
| `lurie_htt` | ω | ∞-категорійні поповнення, інфраструктура ω-страти. |
| `schreiber_dcct` | ω + 2 | Когезивний ∞-топос розширює `lurie_htt` за допомогою `∫ ⊣ ♭ ⊣ ♯` (дві додаткові модальності). |
| `connes_reconstruction` | ω | Операторно-алгебричне ∞-подання; та сама глибина, що й у Lurie HTT. |
| `petz_classification` | 2 | Скінченновимірні матричні метрики; обмежений аналіз. |
| `arnold_catastrophe` | 2 | Класифікатор нормальних форм ковимірності ≤ 4; обмежена ковимірність. |
| `baez_dolan` | ω + 1 | n-категорії з гіпотезою стабілізації. |
| `owl2_fs` | 1 | Розв'язний фрагмент дескрипційної логіки SROIQ; першопорядковий з обмеженою модальною глибиною. |

Невідомі / користувацькі фреймворки відображаються у `MsfsCoordOrigin.Unregistered`
(а `"diakrisis"` відображається у `MsfsCoordOrigin.MetaClassifier`), для яких
`coord_label()` повертає `Maybe.None` замість кортежу за замовчуванням `(0, intensional)`.
Курований каталог у `core/theory_interop/coord.vr` наразі охоплює
28 записів фреймворків плюс `"diakrisis"`.

---

## 4. Прапорець τ {#4-the-τ-flag}

τ розділяє *інтенсіональні* фундаменти (Пер Мартін-Леф — типи
є висловленнями, рівність є шляхом) від *екстенсіональних* фундаментів
(Бішоп — типи є множинами, рівність є розв'язною). Ядро Verum
має τ=1 (інтенсіональне, кубічна база CCHM); пакет фреймворкових аксіом
має τ=1, якщо його тіло говорить про інтенсіональну структуру
(еквівалентність, шляхи, гомотопія), і τ=0, якщо воно говорить про
екстенсіональну структуру (операторні алгебри, проєкції гільбертового простору,
обмежені матричні метрики).

| Фреймворк | τ | Примітки |
|---|---|---|
| `actic.raw` | extensional | Тривіально екстенсіональний — без фундаменту. |
| `lurie_htt` | intensional | Квазікатегорії, ∞-категорійна еквівалентність. |
| `schreiber_dcct` | intensional | Примітиви когезивного ∞-топоса є шляхами. |
| `connes_reconstruction` | extensional | Дефініційний колапс спектральної трійки. |
| `petz_classification` | extensional | Операторно-монотонні функції, розв'язувані з точністю до дефініційної рівності. |
| `arnold_catastrophe` | intensional | Топологічні нормальні форми катастроф. |
| `baez_dolan` | intensional | n-категорійна інфраструктура є інтенсіональною. |
| `owl2_fs` | intensional | Синтаксичне дерево DL несе інтенсіональну інформацію про шляхи. |

Функція `coord_of(α)` повертає `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`,
де `origin` — це `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`;
викличте `coord_label(c)`, щоб спроєктувати `Maybe<MsfsLabel>` (`{ ordinal, tau }`).

---

## 5. Проєкція `theorem_coord` {#5-the-theoremcoord-projection}

Теорема зазвичай залежить від **кількох** фреймворкових аксіом.
`theorem_coord` згортає список координат MSFS у
`MsfsTheoremCoord`:

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = інтенсіональна, false = екстенсіональна
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

Ґратково-теоретична семантика:

- **`dependencies`** (`dependency_coords`) — зберігає кожен вхідний
  `MsfsCoord` за порядком разом із його `MsfsCoordOrigin`.
- **`dependency_max.ordinal`** — супремум (лексикографічний максимум) ординалів
  кожної аксіоми, коли кожна залежність має дійсну мітку. Теорема, що залучає
  `lurie_htt` (ω) та `petz_classification` (2), має ν = ω; теорема, що залучає
  `schreiber_dcct` (ω+2) та `lurie_htt` (ω), має ν = ω+2.
- **`dependency_max.tau`** — *кон'юнктивний*: теорема є інтенсіональною
  лише тоді, коли кожна залежність інтенсіональна. Одна єдина екстенсіональна
  залежність перемикає всю теорему в екстенсіональну — екстенсіональність є
  *поглинальним* елементом τ-кон'юнкції.

Порожні вхідні дані — або будь-який вхідний список, що містить запис
`Unregistered`, `MetaClassifier` чи недійсний ординал — повертають
`dependency_max: Maybe.None` (`"Empty inputs have no maximum"`).

### 5.1 Розібраний приклад {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// супремум над { ω, ω+2, 2 } = ω+2, а petz_classification є екстенсіональним (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Зафіксовано три залежності.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. Інтерфейс командного рядка `verum audit --coord` {#6-the-verum-audit-coord-cli}

`verum audit --coord` обходить кожен маркер `@framework(name, "citation")`
у проєкті (теореми, леми, наслідки, аксіоми) та
проєктує кожен унікальний фреймворк у його координату `(Framework, ν, τ)`.
Звичайний вивід групує за фреймворками із підсумковим розділом
за теоремами; JSON-вивід (`schema_version: 3`) видає `parsed_files`,
`skipped_files`, `frameworks` (кожен із `origin` та структурованою парою
`ordinal_omega_coefficient` / `ordinal_finite_offset`),
`per_theorem`, `malformed` та `invalid_verify`:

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

JSON-вивід (скорочений):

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

Структурована пара `(ordinal_omega_coefficient,
ordinal_finite_offset)` дає інформаційним панелям змогу коректно сортувати
`{ω, ω+2, 2, 0}` без розбору гліфів Unicode.

---

## 7. Три операції взаємодії теорій {#7-the-three-theory-interop-operations}

`core.theory_interop.core` надає три основні операції взаємодії теорій:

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

### 7.1 `load_theory` — вкладення Йонеди {#7-1-loadtheory-yoneda-embedding}

Реєструє іменовану `Theory` (твердження та граф залежностей) у
`TheoryRegistry` і повертає `Maybe.Some(LoadedTheory)` із монотонним
дескриптором реєстру (повертаючи `Maybe.None`, якщо ім'я порожнє або вже
зареєстроване).

### 7.2 `translate` — розширення Кана {#7-2-translate-kan-extension}

Обчислює консервативні/оптимістичні межі тверджень і ступінь обструкції
`Obs(F) ∈ [0, 1]` на основі часткового відображення індексів тверджень
`partial_map` між `source` і `target`, повертаючи `Maybe.Some(TranslationResult)`
(або `Maybe.None` у разі некоректних індексів чи дублікатів джерел).

Порогування вердикту за §10.2 (у
`core.theory_interop.coord.TranslationVerdict`):

| Діапазон | Вердикт | Допускає? |
|---|---|---|
| `Obs(F) == 0` | Свідок Моріта-еквівалентності | так |
| `(0, 0.05]` | Сильна трансляція | так |
| `(0.05, 0.20]` | Помірна трансляція | так |
| `(0.20, 0.50]` | Слабка трансляція | так |
| `(0.50, 1]` | Нетрансльована (відхилити) | ні |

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

Перевіряє зареєстровані попарні трансляції, перелічені в `translation_pairs`,
відносно `registry` та верифікує трикутну/композиційну когерентність на
перекриттях, повертаючи `CoherenceResult` із зафіксованими порушеннями та
ступенем обструкції.

Це **операція спуску**, яка дає *мережі* трансляцій теорій
змогу утворити глобально узгоджену картину: трансляції
узгоджуються на потрійних перекриттях, отже вони склеюються в єдиний глобальний
переріз.

---

## 8. Де шукати в кодовій базі {#8-where-to-look-in-the-codebase}

| Поверхня | Джерело |
|---------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` та `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` і `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` верхня межа для багатьох фреймворків | `core/theory_interop/coord.vr` |
| `verum audit --coord` звичайний + JSON-вивід | `crates/verum_cli/src/commands/audit.rs` |
| Структурований тип `Ordinal` (нормальна форма Кантора) | `core/theory_interop/coord.vr` |
| Допоміжні функції збереження автоматично індукованого ε(α) | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. Подальше читання {#9-further-reading}

- [Фреймворкові аксіоми](framework-axioms.md) — система `@framework(name,
  citation)`, яка породжує Articulations, споживані тут.
- [Дуальна стандартна бібліотека OC / DC](actic-dual.md) — залежнісно-центричний бік
  дуальності; джерело `Articulation` та `Enactment`.
- [Гігієна артикуляції](articulation-hygiene.md) — поверхнева гігієна
  для самореферентних конструкцій, які взаємодіють із шаром
  фреймворкових аксіом.
- [Довірене ядро](trusted-kernel.md) — правила ядра
  (`K-FwAx`, `K-Refine`), що споживають фреймворкові аксіоми.
- Специфікація MSFS — визначає 2-стек модулів `𝔐` та
  проєкцію `(Fw, ν, τ)`, якої дотримується API цього модуля. Первинний
  документ (препринт Sereda, MSFS) є нормативним
  джерелом для чотирьох страт `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs`
  та доведення AFN-T, що `L_Abs == ∅`.
