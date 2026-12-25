---
sidebar_position: 5
title: 相依型別
description: "Verum 文件：相依型別。"
locale: "zh-tw"
canonicalId: "language/dependent-types"
canonicalSha256: "d140ff99a80e2c05"
slug: "/zh-tw/docs/language/dependent-types"
---

# 相依型別 {#dependent-types}

Verum 支援完整的相依型別（dependent types）——即依賴於數值的型別。實際應用包括長度索引陣列、攜帶證明的 API，以及立方高階歸納型別（cubical higher-inductive types）。

:::caution{title="路徑型別章節代表預期表面語法，目前尚未可運作"}

本頁中的 Σ 型別、Π 型別與長度索引範例皆可運作。而後方的**路徑 / HoTT** 區塊存在兩個讀者會立即遇到的問題。

**匯入隨附的程式庫會在型別檢查器階段受阻。**
`core/math/hott.vr` 中將該型別命名為 `HottPath`，而非 `Path`：

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**自行撰寫宣告可以編譯並執行——但不會檢查任何東西。** `@builtin_*` 呼叫確實會抵達真正的 `CubicalExtended` 位元組碼，因此以這種方式建構的程式會產出數值。然而，它所產生的型別卻能與任何型別合一：

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

該檔案能通過檢查、執行並印出 `x=nil`——路徑型別在要求 `Int` 的位置被接受，並回傳空值。這並非因為檢查器看不見這種形態；在相同位置使用一般型別會遭到拒絕：

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — 此程式區塊為反例；遭到拒絕正是重點所在。
```

這個拒絕機制特別在透過 `@builtin_path` 宣告的型別上失效，其原因在於型別檢查器而非程式碼產生階段。`@builtin_*` 是一個開放的命名空間，其語意位於標準程式庫的宣告位置，因此推論器會為其下的任何名稱賦予一個*全新的型別變數（fresh type variable）*——該變數可與 `Int`、與 `Wrapped`，或與周圍簽章恰好宣告的任何型別合一。

過去常伴隨這些呼叫出現的 `warning<E0410>: unknown meta-function` 已經移除，且它原本就不是正確的診斷訊息：當時語法剖析器缺少了型別檢查器與屬性驗證器皆具備的前綴規則，才會誤報編譯器刻意接受的名稱。取而代之的機制僅在沒有任何實作對應某個名稱時才發出訊息，且改由程式碼產生階段（只有在該階段才能確定此事實）發出。

因此，現在的**數值**是真實的——`@builtin_refl(x)` 會抵達其 `CubicalExtended` 分支，而不會編譯成 `nil`。但**型別**仍然是上述的全新變數，這就是為何下方範例在不該通過的地方通過了型別檢查。請將此處展示的保證（而非當前的通過行為）視為設計意圖。
:::

## Sigma 型別（相依配對） {#sigma-types-dependent-pairs}

```verum
// 長度作為型別一部分的向量。
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

在 `type ... is` 位置中使用 `name: Type` 語法會引入相依繫結。第二個及後續成分可以參考先前的名稱。

## Pi 型別（相依函式） {#pi-types-dependent-functions}

```verum
// 回傳型別相依於其引數的函式。
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// 呼叫端
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Π 型別自然地衍生自精化型別：回傳型別 `[T; n]` 相依於*數值* `n`，而非型別層級的數字。

### Π 的兩種表面形式 {#the-two-surface-forms-of-π}

Verum 允許以兩種等價的方式撰寫相依函式。兩者在核心中都會展開（elaborate）為相同的核心相依函式（`Π`）型別，且兩者皆已先經編譯驗證才寫入本文件。

**1. 值相依的 `fn` 簽章** —— 日常寫法：

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. `where` / `ensures` 子句** —— 當關係較為複雜，或想為證明賦予獨立名稱時較佳：

```verum
fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

:::caution{title="沒有顯式的 `Pi` 表面語法"}
`Π` 是核心對相依函式型別的內部名稱，而非開發者直接撰寫的語法。`type ReplicateOf<T> is Pi (n: Int) . [T; n];` 會導致語法剖析錯誤——語法剖析器會在 `.` 處停止。請直接以上述兩種形式之一撰寫相依函式本身，讓系統進行展開推演。

這同樣適用於下文所述的隱式繫結（implicit-binder）寫法：`Pi { k: K } (m: Map<K, V>) . Maybe<V>` 亦無法通過語法剖析。隱式參數是寫在函式自身的泛型參數上。在透過 `verum-source-pi-id/1` 展開的定理簽章中，高階相依定律假設（law hypotheses）亦可寫為僅限編譯時期（meta-only）的二階多型函式型別 `fn<i: meta X>() -> E(...)`，並透過顯式項套用 `law(j)` 進行具現化，對應原生重播下的 `forall i: X. ...`。
:::

### 隱式參數 {#implicit-parameters}

以大括號撰寫的 Π 繫結為**隱式（implicit）**的——於呼叫端由推論自動填入，方式如同 Agda 與 Lean：

在 Verum 中，該繫結即為函式自身的泛型參數清單——沒有額外獨立的 `Pi` 語法可供撰寫：

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

呼叫端撰寫 `lookup(my_map)`，編譯器便會從引數合成 `K` 與 `V`。對於不應使呼叫端顯得雜亂的證明相關索引，請使用隱式參數。

### Π 的宇宙層級 {#universe-of-a-π}

Π 型別預設位於 `max(u_domain, u_codomain)` 宇宙中，其中兩者分別為繫結與主體所屬的宇宙層級。若主體落入 `Prop`，則整個 Π 亦落入 `Prop`——這正是使命題具備非直謂性（impredicative）的 `imax` 規則。完整說明請參閱[宇宙](./universes.md)。

### 與精化型別的關係 {#relationship-to-refinement-types}

精化型別 `T { P(self) }` 精確對應一個 Σ（相依配對）`Σ (x: T) . P(x)`，其中 `P(x) : Prop`。其對偶概念——函式*輸出*上的精化——則精確對應一個 Π：`Π (x: A) . { y: B | Q(x, y) }`。此處兩者皆以數學符號表示，而非 Verum 語法。精化型別與相依型別是**同一套機制下的兩種語法**。

## 型別層級計算 {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<const R: Int, const C: Int, T> is
    { data: [[T; C]; R] };

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // 形狀於型別層級進行檢查
    ...
}
```

以不相容的形狀呼叫 `mul` 會產生編譯時期錯誤，而非執行時期恐慌（panic）。

## 路徑型別（立方型別論） {#path-types-cubical}

`Path<A>(a, b)` 是一項證明，代表 `a` 與 `b` 作為 `A` 的元素彼此相等。路徑型別在 Verum 中具有計算意義——相等性證明即是可沿其進行傳輸（transport）的*資料*。

```verum
// 自反性：每個值皆與自身路徑相等。
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// 對稱性：翻轉一條路徑。
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// 沿路徑傳輸：將值從一個相等型別移至另一個型別。
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

如同上述的 `@builtin_refl`，`@builtin_sym` 與 `@builtin_transport` 皆會抵達其 `CubicalExtended` 位元組碼分支且不觸發 `warning<E0410>`，但目前型別推論仍會將 `@builtin_*` 呼叫指派為全新的型別變數——因此請將此區塊視為預期的表面語法，而非已強制執行的型別層級路徑相等性。

標準程式庫在 `core/math/hott.vr` 中提供這些定義，名稱為 `HottPath`——此處為了可讀性寫作 `Path`，因此實際使用時請從程式庫複製名稱，而非直接複製此區塊。右側的 `@builtin_*` 內建函式確實由編譯器繫結至 `CubicalExtended` VBC 操作碼家族，分別對應 `verum_vbc::codegen::expressions::try_compile_builtin` 中的一個分支。

目前尚未就位的是它們的**型別**——而原因比「沒有對應分支」更具體。推論器針對整個 `builtin_` 前綴設有一個專屬分支，該分支回傳的是一個*全新的型別變數*：該名稱的真實型別存在於標準程式庫的宣告位置，而非編譯器內部的查表，因此雙向型別檢查原本應將此變數與周圍簽章所宣告的型別進行合一。全新變數能與任何型別合一，這正是為何簽章能在主體完全未與之矛盾的情況下通過檢查——代價為何請見本頁頂端的提示框。

## 區間型別 {#interval-type}

區間 `I` 是路徑的定義域：`I` 具有兩個端點 `i0, i1` 與連續結構。

```verum
type PathLike<A> is fn(i: I) -> A;
// 其中 p(i0) = a 且 p(i1) = b
```

基本運算：
- `i0, i1` —— 端點。
- `meet(i, j)` —— 最小值。
- `join(i, j)` —— 最大值。
- `rev(i)` —— 反轉（`1 - i`）。

## 高階歸納型別 {#higher-inductive-types}

高階歸納型別（HITs）允許你宣告**路徑建構子**——不僅是數值，還包含數值之間的相等性。

Verum 接受兩種等價寫法來指定路徑建構子的端點中繼資料。區間（range）形式相當簡潔：

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // 從 Base 到 Base 的路徑

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

而**型別標註形式**則對應數學上的 `Path<C>(a, b)` 表達方式，亦為 `core/math/hott.vr` 通篇採用的寫法：

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

兩種形式在變體上皆會降階為相同的 `PathConstructor` 中繼資料，且兩者都支援建構子上的單元（unit）、元組與記錄酬載。變體名稱亦可取自 Verum 的關鍵字空間（`loop`、`merid` 等）——變體建構子存在於各自的命名空間中，絕不會與保留識別碼衝突。

對高階歸納型別進行模式比對時，必須同時處理點建構子與路徑建構子（並由編譯器檢查其一致性 coherence）。

## 單價公理（計算性） {#univalence-computational}

Verum 的立方正規化器（cubical normaliser）實作了**計算性單價公理（computational univalence）**——型別之間的等價性會成為它們之間的一條路徑，而沿著該路徑的傳輸則具有可執行的運算行為。

`ua` 在 Verum 中被公設為一條公理（標準單價公設），位於 `core/math/hott.vr`：

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> Path<Type>(A, B);
```

由於它是一條公理而非元內建函式（meta-intrinsic），任何對 `ua` 的使用對下游可信邊界工具皆完全可見。一旦具備具體等價性，便可接著進行傳輸：

```verum
// 現在我們可以沿著該等價性傳輸數值：
let p: Path<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// 立方正規化器會計算 transport 的實際行為——
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// ——因此不存在執行時期代理物件；等價性會由
// verum_smt.cubical_tactic 中的立方歸約規則在計算上消去。
```

## 證明抹除 {#proof-erasure}

相依型別機制會在 VBC 程式碼產生階段遭到**抹除（erased）**。路徑值、單價公理套用以及傳輸在位元組碼中皆會成為無操作（no-op）或恆等運算。其成本模型如下：

- 型別層級計算：僅限編譯時期。
- 證明項（proof terms）：編譯為恆等函式，並由最佳化器消除。
- 相依模式比對：與一般比對產生相同的程式碼。

## 何時應使用相依型別 {#when-to-reach-for-dependent-types}

- **重視形狀的陣列運算**：矩陣乘法、張量重塑（reshape）、靜態廣播（broadcasting）。
- **協定不變量**：「此狀態機必須先回到 `Idle`，才能接受下一個請求」。
- **零成本驗證**：型別中帶有長度的 `Vec` 意味著永遠不需要進行邊界檢查。
- **HoTT 風格推論**：商型別（quotient types）、局部化（localisations）、以等價性表達的效應處理器。

## 何時不該使用 {#when-not-to}

- 一般的 CRUD 程式碼。精化型別通常已足夠。
- 初次閱讀或學習 Verum 時。請先從精化型別開始，直到有明確理由時再進階至此。

## 張量——型別中的形狀 {#tensors-shape-in-the-type}

標準程式庫的 `Tensor<T: Numeric, meta Shape: [USize]>` 是相依型別在實務中的應用。形狀是一個編譯時期的大小清單；編譯器會針對它檢查每一項操作。

```verum
mount core.math.tensor.{Tensor, matmul, softmax, reshape};

fn attention<
    T: Numeric,
    const B: USize,          // 批次大小 (batch)
    const H: USize,          // 注意力頭數 (heads)
    const L: USize,          // 序列長度 (sequence length)
    const D: USize,          // 每個頭的維度 (per-head dimension)
>(
    q: &Tensor<T, [B, H, L, D]>,
    k: &Tensor<T, [B, H, L, D]>,
    v: &Tensor<T, [B, H, L, D]>,
) -> Tensor<T, [B, H, L, D]> {
    let kt = k.transpose<[0, 1, 3, 2]>();              // [B, H, D, L]
    let scores: Tensor<T, [B, H, L, L]> = matmul(q, &kt);
    let probs = softmax<_, _, 3>(&scores);             // 對最後一個維度執行 softmax
    matmul(&probs, v)
}
```

所有關鍵約束皆經過*型別檢查*：

- `matmul(a: [M, K], b: [K, N]) -> [M, N]` —— 維度不符將會是編譯錯誤，而非執行時期的 `DimensionError`。
- `transpose<Perm>` 帶有 `where meta Perm.is_permutation_of(0..ndim)`。
- `softmax<_, _, Dim>` 帶有 `where meta Dim < ndim`。
- `reshape<NewShape>` 帶有 `where meta Shape.product() == NewShape.product()`。

同一個 `Tensor` 型別即是 CPU SIMD、GPU（MLIR）與自動微分（`@differentiable`）的共用程式碼路徑。降回執行時期形狀則需顯式為之——使用 `DynTensor<T>`，並在邊界處透過 `try_static<Shape>() -> Maybe<Tensor<T, Shape>>` 進行轉換。

## 實戰範例——形狀安全的矩陣 API {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<const R: Int, const C: Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<const R: Int, const C: Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<const N: Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // 正確
    // let d = mul(&a, &a);                     // 編譯錯誤：4 != 3
}
```

形狀錯誤會成為型別不符錯誤，而非執行時期的 `DimensionError`。請參閱 **[實戰手冊 → 形狀安全的張量](/zh-tw/docs/cookbook/shape-safe)** 以了解泛化此模式的標準程式庫 `Tensor<Dims, T>`。

## 與可信核心的關係 {#relation-to-the-trusted-kernel}

Π、Σ、Path、自反 `Transport` 以及歸納消去在 `verum_kernel` 中皆有各自的專屬型別規則（而具名的 `HComp` 與 `Glue` 目前會以 `UnsupportedCubical` 遭到拒絕），可攜式 `verum-native/1` 憑證重播則位於 `verum_proof`。相依型別證明會以保留完整定義域／陪定義域結構的 `CoreTerm` 值送達核心，因此核心的 App 規則能以捕捉迴避（capture-avoiding）的方式將引數代換進陪定義域，而 Path 規則也會針對載體檢查端點型別。

該核心是**唯一**的可信檢查器——立方 NbE 求值器、相依展開器或某項策略中的程式錯誤絕不可能讓錯誤的定理通過驗證；它頂多只會無法建構有效的證明項，或在核心閘門處失敗。

完整的型別規則表請參閱 **[架構 → 可信核心](/zh-tw/docs/architecture/trusted-kernel)**。

## 延伸閱讀 {#see-also}

- **[立方與 HoTT](/zh-tw/docs/verification/cubical-hott)** —— 深入探討立方型別論特性。
- **[證明](/zh-tw/docs/verification/proofs)** —— 定理／引理／證明 DSL。
- **[框架公理](/zh-tw/docs/verification/framework-axioms)** —— 公設來自外部數學的相依結果（Lurie HTT ∞-topos 結果、Connes 重構等），使分層語料庫維持可稽核性。
- **[架構 → 可信核心](/zh-tw/docs/architecture/trusted-kernel)** —— LCF 風格的檢查迴圈、可攜式 `verum-native/1` 重播與核心規則邊界。
- **[實戰手冊 → 形狀安全的張量](/zh-tw/docs/cookbook/shape-safe)**
- **[實戰手冊 → 等式計算證明](/zh-tw/docs/cookbook/calc-proofs)** —— 使用 `Path` 與證明 DSL 撰寫等式證明。
- **[已驗證資料結構教學](/zh-tw/docs/tutorials/verified-data-structure)** —— 相依型別與 SMT 驗證不變量的結合。
