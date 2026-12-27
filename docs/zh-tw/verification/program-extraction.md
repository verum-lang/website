---
sidebar_position: 14
title: "程式擷取"
description: "透過 Curry-Howard 對應將構造性證明提升為可執行程式碼（Verum / OCaml / Lean / Coq），並支援以 realize= 包裝原生繫結。"
locale: "zh-tw"
canonicalId: "verification/program-extraction"
canonicalSha256: "138abd368521dffd"
slug: "/zh-tw/docs/verification/program-extraction"
---

# 程式擷取 {#program-extraction}

`verum extract` 會走訪專案中每一個 `@extract` / `@extract_witness` / `@extract_contract` 標記，並將每個標記宣告的**計算內容（computational content）**發出為可執行的目標語言程式碼。它在操作層面上與 `verum export` 互補（後者會匯出 `typed-ir` 與 `owl2-fs`，並以結束代碼 `106` 拒絕外部證明輔助器憑證格式；請參閱[證明匯出](./proof-export.md)）。

## 快速開始 {#quick-start}

直接從經過形式化驗證且證明義務於執行期抹除的純函式擷取可執行程式碼：

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. 理論基礎 — Curry-Howard 對應 {#1-theoretical-underpinning-the-curry-howard-correspondence}

型別論將*證明*與*程式*視為同一件事的基礎認同，正是程式擷取得以成立的原因：

```text
                  邏輯面                         計算面
      ----------------------------       ------------------------------
      命題                A              型別                      A
      A 的證明            a : A          型別為 A 的項             a : A
      蘊涵                A → B          函式型別                  A → B
      合取（And）         A ∧ B          乘積型別                  A × B
      析取（Or）          A ∨ B          和型別                    A + B
      全稱量詞            ∀ x:A. P(x)    相依函式             Π x:A. P(x)
      存在量詞            ∃ x:A. P(x)    相依對偶             Σ x:A. P(x)
      否定                ¬A             映至 ⊥ 的函式             A → Empty
      等式（HoTT）        a = b          路徑型別             Path<A>(a,b)
      精化                {x:A | P(x)}   Bool 上的 Σ 型別     Σ x:A. P(x)
```

因此，`∀x. ∃y. P(x, y)` 的證明就是一個函式：給定任意 `x`，它會同時產生一個 `y` 以及 `P(x, y)` 成立的證據。其*計算內容*即為函式 `λ x → y` 本身；其餘部分則是驗證器所需的證據。

`verum extract` 會捨棄證據（`@extract` / `@extract_witness`），或者將其保留為執行期合約（`@extract_contract`），接著以你選擇的目標語言發出該函式。

### 實務上為何重要 {#why-this-matters-in-practice}

- 部署到正式環境的程式碼在 Verum 驗證器中*已經過正確性證明*。擷取並非額外的證明步驟——它是將已驗證的項投影至可執行的介面。
- 擷取出的程式碼在執行期不依賴 Verum；你可以將其部署至任何能編譯 OCaml / Lean / Coq 的環境，或直接透過 Verum 執行。
- 臭蟲風險面縮小至*降階器（lowerer）*、*目標編譯器*與*執行期系統*——這三者皆不在證明的可信運算基（TCB）之內。

## 2. 三種擷取模式 {#2-the-three-extraction-modes}

| 標記 | 發出內容 | 典型用途 |
|--------|-------------------|-------------|
| `@extract` | 完整函式主體或證明項 | 帶有已驗證前置／後置條件的具體演算法 |
| `@extract_witness` | 僅存在見證值（existential witness） | 構造性存在證明（判定程序） |
| `@extract_contract` | 函式主體 + 來自精化的執行期合約 | 跨越 FFI 或較弱型別邊界的程式碼 |

每個標記都接受：

- 一個可選的位置參數**目標（target）**：`verum`（預設）、`ocaml`、`lean` 或 `coq`。
- 一個可選的 **`realize="<fn_name>"`** 關鍵字參數，用於委派給手寫的原生函式，而非合成函式主體。

單一宣告可以擁有多個 `@extract` 標記；每個標記會在各自目標語言的目錄中發出獨立的檔案。

### 2.1 `@extract` — 完整函式主體擷取 {#2-1-extract-full-body-extraction}

當函式或定理具有實質的計算內容，且你希望取得其可執行程式碼時使用：

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

執行 `verum extract` 後，產生的 `extracted/factorial.vr` 可再次透過 `verum check` 驗證；若將目標切換為 `lean`，則會得到可在 `lake` 下重新檢查的 Lean 4 檔案。

### 2.2 `@extract_witness` — 僅擷取見證值 {#2-2-extractwitness-witness-only-extraction}

當某個值的*存在性*本身即為證明，而下游僅需該值本身時使用。證明義務會在 Verum 驗證階梯上解除，而不會在目標檔案中重新發出。

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

Coq 輸出會是單一一個傳回整數平方根的 `Definition`；`ensures` 子句的義務則留在 Verum 證明語料庫中。

### 2.3 `@extract_contract` — 保留合約的擷取 {#2-3-extractcontract-contract-preserving-extraction}

當精化約束在執行期至關重要時使用——通常發生在 FFI 邊界，或消費端無法執行驗證器的環境中：

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

OCaml 輸出會以斷言保護函式主體，在違反合約時觸發。在未加上 `_contract` 的 `@extract` 發射結果中，精化約束會被抹除；`_contract` 形式則會保留這道安全網。

## 3. 目標語言與各目標慣例 {#3-targets-and-per-target-conventions}

| 目標 | 副檔名 | 註解 | 區塊語法 | 模組形式 |
|--------|-----------|---------|--------------|--------------|
| `verum` | `.vr` | `//` | `{ … }` | 以 `verum check` 重新檢查 |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

輸出路徑預設為 `<project>/extracted/<decl-name>.<ext>`；可透過 `--output <dir>` 覆寫。

### 3.1 涵蓋率矩陣 {#3-1-coverage-matrix}

OCaml / Lean / Coq 降階器在設計上採*部分涵蓋（partial-coverage）*——它們會將純函式核心慣用地轉譯，而對於超出其詞彙範圍的語法形狀，則退回至中繼資料註解鷹架。`verum` 目標則是結構性的（完整保留簽章與主體），涵蓋所有 `verum check` 接受的語法。

| 語法建構 | Verum | OCaml | Lean 4 | Coq |
|-----------|:-----:|:-----:|:------:|:---:|
| 字面值（Int、Bool、Char、Text、Float） | ✓ | ✓ | ✓ | ✓ |
| 變數 / 路徑 | ✓ | ✓ (經修飾) | ✓ | ✓ |
| 二元運算（+ − * / %） | ✓ | ✓ | ✓ | ✓ (mod) |
| 比較（== != < ≤ > ≥） | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| 位元運算（&, \|, ^, <<, >>） | ✓ | `land` / `lor` 等 | `&&&` / `\|\|\|` | ✗ (僅支援前綴) |
| 邏輯運算 && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| 串接 `++` | ✓ | `@` | `++` | `++` |
| 一元運算 `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| 函式呼叫 | ✓ | ✓ | ✓ | ✓ |
| 方法呼叫 `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| 欄位存取 `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| 管線運算 `\|>` | ✓ | ✓ (原生) | ✓ (原生) | `(f x)` (改寫) |
| 元組 `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| 元組索引 `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| 索引 `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (需預設值) |
| 空值合併 `a ?? b` | ✓ | 對 Option 進行 match | 對 `some` 進行 match | 對 `Some` 進行 match |
| Match 運算式 | ✓ | ✓ | ✓ | ✓ |
| 閉包 `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Match 分支防衛條件（guard） | ✓ | ✗ | ✗ | ✗ |
| 帶有 `async` / `move` / 上下文的閉包 | ✓ | ✗ | ✗ | ✗ |
| 帶有 `<T>` 的泛型方法 | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| 可變狀態修改、async、await | ✓ | ✗ | ✗ | ✗ |
| 記錄模式 / 切片 / 範圍 | ✓ | ✗ | ✗ | ✗ |

當遇到不支援的子形狀時，降階器會傳回 `None`，而發射器會退回產生包含原始 Verum 原始碼的中繼資料註解，以便人工轉譯：

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

這能讓檔案在結構上保持良構（可作為存根編譯），而不會靜默發出錯誤的程式碼。

### 3.2 識別字修飾（Mangling） {#3-2-identifier-mangling}

OCaml 的識別字規則比 Verum 更嚴格：

- Verum 識別字由英數字與底線組成——這在 OCaml 中原本即屬合法。
- 以數字開頭的 Verum 名稱會加上 `_` 前綴（例如 `1foo` → `_1foo`）。
- 使用者定義名稱中的非英數字元會對應為 `_`（例如 `plus.comm` → `plus_comm`）。
- 大寫開頭的名稱會保持原樣（OCaml 接受其作為變體建構子）。

對於 Verum 詞法分析器所允許的識別字，Lean 與 Coq 皆不需要進行識別字修飾。

### 3.3 字串跳脫處理 {#3-3-string-escaping}

系統會遵循各目標語言的引號與跳脫慣例：

| 目標 | `"` | `\` | 換行 | 非 ASCII |
|--------|-----|-----|---------|-----------|
| OCaml  | `\"` | `\\` | `\n` | 直接通過（UTF-8） |
| Lean   | `\"` | `\\` | `\n` | 直接通過（UTF-8） |
| Coq    | `""` | 直接通過 | 直接通過 | 直接通過 |

## 4. `realize="<fn_name>"` 指令 {#4-the-realize-directive}

`realize=` 會短路跳過函式主體合成路徑：發射器不會降階證明項，而是產生一個輕量包裝函式，將呼叫委派給指定的原生函式。經過驗證的介面簽章會被完整保留；函式主體則成為單一的委派呼叫。

這是將已驗證規格繫結至執行期內建函式（intrinsic）、外部系統呼叫包裝函式，或手寫 SIMD/組合語言原語的標準模式——同時不會在邊界遺失經證明檢查的型別。

### 4.1 適用時機 {#4-1-when-to-use-it}

- 證明所捕捉的是另一套執行期環境（libc、OpenSSL、硬體內建指令）中已存在之原語的*合約*。
- Verum 主體只是佔位符或虛擬碼，並非預期的執行期路徑。
- 你希望驗證器在呼叫端強制實施精化約束，但實際計算必須走手工調校的實作。

### 4.2 各目標語言的包裝函式形式 {#4-2-per-target-wrapper-shapes}

| 目標 | 包裝形式 |
|--------|---------|
| Verum  | `@extracted public fn name(...) { native_fn() }` |
| OCaml  | `let name () = native_fn ()` |
| Lean   | `def name : Unit := native_fn ()` |
| Coq    | `Definition name := native_fn tt.` |

### 4.3 實戰範例 — X25519 繫結 {#4-3-worked-example-x25519-binding}

```verum
// `core/security/ecc/x25519.vr` ships a verified surface for
// X25519 scalar multiplication. The actual point arithmetic
// is provided by the runtime intrinsic `verum.x25519.scalar_mult`,
// which the runtime selects per target (fiat-crypto by default,
// hardware-AES variants on supported CPUs).

@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // Body is a placeholder — the realize binding takes over
    // at extract time. The verifier still type-checks the
    // surface, so callers get the proof-checked signature
    // without paying for the in-Verum reference port.
    ...
}
```

執行 `verum extract` 後的 OCaml 輸出為：

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(verum)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

你可以將明確指定的目標與 `realize=` 結合使用：

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 多目標共用單一繫結 {#4-4-multiple-targets-one-binding}

堆疊多個 `@extract` 標記，即可將單一 realize 繫結展開至多個目標語言家族：

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. CLI 工作流程 — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| 參數 | 意義 |
|----------|---------|
| （無參數） | 走訪清單檔目錄下的每一個 `.vr` 檔案 |
| `<file.vr>` | 僅掃描指定的檔案 |
| `--output <dir>` | 寫入 `<dir>/`（預設為 `extracted/`） |

結束代碼：

- `0` — 順利執行完畢（即使未找到任何標記亦然；該情況下會顯示 `info: no @extract markers found` 訊息）。
- 非零值 — I/O 錯誤、語法剖析錯誤，或嚴重的 CLI 參數錯誤。

此 CLI 具備良好的增量建置親和性：在未變動的原始碼上重新執行會產生位元組完全一致的輸出（檔案走訪與發出的鷹架順序皆為決定性）。你可以像一般的 `make` 風格相依項目一樣將它接進建置圖中。

## 6. 稽核軌跡與可信邊界 {#6-audit-trail-and-trusted-boundary}

每個發出的檔案都帶有標頭，註明以下五項資訊：

1. 擷取種類（`@extract` / `@extract_witness` / `@extract_contract`）。
2. 目標語言。
3. 該宣告所屬的來源 `.vr` 檔案。
4. 是否套用了 `realize=` 繫結，以及所繫結的原生函式名稱。
5. 主體降階是否成功，或已退回為中繼資料註解鷹架。

這五行內容格式穩定、可供機器讀取，專為下游稽核人員以 grep 檢索而設計：

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

Realize 繫結屬於可信邊界的一部分——驗證器證明的是*介面*，而非原生實作。請在你的供應鏈稽核中明確追蹤這些繫結。

## 7. 比較 — extract 與 export {#7-comparison-extract-vs-export}

| 面向 | `verum extract` | `verum export` |
|------|-----------------|----------------|
| 輸出 | 可執行程式碼／鷹架 | 版本化具型別 IR（`typed-ir`）或 OWL 2 函式語法本體（`owl2-fs`） |
| 預設目標 | Verum（可重新檢查） | 無（必須傳入 `--to`） |
| 支援目標 | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs`（外部證明輔助器格式 `dedukti`、`coq`、`lean`、`agda`、`metamath` 會在寫入前以結束代碼 `106` 拒絕） |
| 逐宣告驅動方式 | `@extract*` 型別化屬性 | 單一受檢檔案（`typed-ir`）或專案 `@owl2_*` 屬性（`owl2-fs`） |
| 預設輸出路徑 | `extracted/<decl>.<ext>` | `<source>.vtir`（`typed-ir`）或 `certificates/owl2-fs/export.ofn`（`owl2-fs`） |
| `realize=` 支援 | 是 | 否 |

當你需要從已驗證宣告衍生出**可執行程式碼**時，請使用 `verum extract`。當需要具型別 AST 或 OWL 2 本體論產物時，請使用 `verum export --to typed-ir` 或 `--to owl2-fs`；若需經檢查的原生證明憑證（`verum-native/1` / `.vproof`），請參閱[證明匯出](./proof-export.md)與[原生證明重播](../tooling/native-proof-replay.md)。

## 8. 常見模式與實作配方 {#8-common-patterns-and-recipes}

### 8.1 多目標擷取 {#8-1-multi-target-extraction}

透過堆疊 `@extract` 標記，將同一份已驗證的定義輸出至多個目標語言：

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

CI 管線：

```bash
verum extract --output build/extracted
coqc build/extracted/safe_div.v
lake build build/extracted/safe_div.lean
verum check build/extracted/safe_div.vr
```

### 8.2 保留精化的 FFI 匯出 {#8-2-refinement-preserving-ffi-export}

當消費端無法執行驗證器時，使用 `@extract_contract` 讓精化約束成為執行期檢查：

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

OCaml 檔案會在執行期斷言該邊界條件——來自較弱型別環境的呼叫端會觸發乾淨的 panic，而非未定義行為（UB）。

### 8.3 經驗證的規格搭配手工調校的實作 {#8-3-verified-spec-hand-tuned-implementation}

將已驗證的介面釘選至手工調校的常式，同時不遺失經證明檢查的簽章：

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // The Verum body proves the post-condition; the realize
    // binding routes runtime calls to the SIMD primitive.
    ...
}
```

### 8.4 選擇性擷取 {#8-4-selective-extraction}

僅走訪單一檔案：

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

適合用於快速內部 CI 迴圈，避免不必要的全專案走訪。

## 9. 常見陷阱 {#9-common-pitfalls}

- **降階器退回並非失敗。** OCaml/Lean/Coq 輸出中出現中繼資料註解鷹架，代表該建構超出了部分涵蓋子集；已驗證的 Verum 原始碼仍保留在註解中。你可以選擇手動轉譯，或維持使用 Verum 目標。
- **`realize=` 會完全略過主體降階。** 若你設定了 `realize="..."`，主體就會無條件地被替換為委派包裝函式——完全不會呼叫降階器。僅在你明確*想要*進行繫結時才使用此功能。
- **目標語法依各目標語言慣例產生，而非字面照搬 Verum。** `Eq` 在 OCaml 中降階為 `=`，在 Lean 中為 `==`（可判定的執行期等式），在 Coq 中為 `=?`（mathcomp 布林等式）。在依賴特定語法介面之前，請先閱讀第 3.1 節的涵蓋率表。
- **經修飾的識別字。** OCaml 輸出會將 `plus.comm` 修飾為 `plus_comm`。若你從外部 Coq/Lean 程式碼參考擷取出的名稱，請使用修飾後的形式。
- **Match 防衛條件會觸發退回。** 帶有 `when` 防衛條件的 `match` 分支會使降階器傳回 `None`（優雅退回）。若要讓部分降階器能夠處理，請將主體內部改寫為巢狀 `if`。

## 10. 延伸閱讀 {#10-see-also}

- **[參考手冊 → 屬性登錄表](/zh-tw/docs/reference/attribute-registry#program-extraction)** — 完整屬性一覽表。
- **[參考手冊 → CLI 指令](/zh-tw/docs/reference/cli-commands#verum-extract-file-output-dir)** — 旗標參考。
- **[驗證 → 證明匯出](/zh-tw/docs/verification/proof-export)** — 匯出*證明憑證*（而非程式內容）。
- **[驗證 → CLI 工作流程](/zh-tw/docs/verification/cli-workflow)** — 完整的驗證 CLI 介面。
- **[語言 → 屬性](/zh-tw/docs/language/attributes)** — 屬性使用指南。
