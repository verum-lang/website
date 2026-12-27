---
sidebar_position: 18
title: 屬性
description: "Verum 中的編譯期 @name 註解：衍生實作、記憶體配置、驗證、FFI、最佳化、測試與條件編譯。"
locale: "zh-tw"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/zh-tw/docs/language/attributes"
---

# 屬性 {#attributes}

屬性（寫作 `@name` 或 `@name(args)`）是附加於緊接其後的宣告、區塊、欄位、變體、匹配分支或迴圈上的編譯期註解。它們控制協定衍生、記憶體配置、驗證策略、FFI 連結、最佳化提示、測試以及條件編譯。

本頁是使用指南。完整的各屬性一覽表與驗證錯誤碼，請參閱**[屬性登錄表](/zh-tw/docs/reference/attribute-registry)**。

## 快速開始 {#quick-start}

在單一可執行檔案中，將 `@derive(Clone, PartialEq, Eq)`、`@repr(C)` 與 `@inline(always)` 結合套用至型別與輔助函式：

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## 語法 {#syntax}

```verum
@derive(Clone, PartialEq)                  // 用於型別上
@verify(thorough)                          // 用於函式上
@cfg(feature = "gpu")                      // 用於任何項目或區塊上
@test                                      // 標記單元測試
public fn api_entry() { ... }
```

形式：

- `@name` — 單純屬性（bare attribute）。
- `@name(arg1, arg2)` — 位置引數。
- `@name(key = value)` 或 `@name(key: value)` — 具名引數（新程式碼建議使用 `=`；語法同時接受 `=` 與 `:`）。

屬性一律附加在**緊接其後**的項目上。模組層級屬性（例如 `@profile(systems)`、`@no_implicit_prelude` 或 `@cfg(...)`）則直接置於 `module` 標頭上方。Verum 統一使用 `@` 前綴，沒有方括號形式的屬性語法。

## 常見屬性家族 {#common-attribute-families}

### 衍生實作 — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

在一般原始碼編譯路徑上，編譯器會展開：

- 具名記錄與和型別的 `Clone`（`Copy` 欄位可選配 `@clone(copy)`）、`PartialEq`、`Eq` 與 `Hash`。
- 非空專案記錄的 `Ord` 與 `Default`（`PartialOrd` 由標準程式庫針對 `Ord` 的覆蓋實作自動提供）。

在 `@derive(...)` 中請求不支援的協定會發出警告 `W0507`；請改用 `implement Proto for T { ... }` 明確實作該協定。請參閱**[衍生協定實作](/zh-tw/docs/language/meta/derives)**。

### 記憶體配置 — `@repr`、`@align`、`@packed`、`@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // 與 C 相容的記憶體配置
@repr(transparent) type Wrapper is (Int);                   // 與內部型別完全相同的配置
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // 強制 16 位元組對齊
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // 移除欄位間填充（padding）

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` **僅適用於型別**（絕不可用於函式）。`@bitfield` 無法與 `@repr` 或 `@packed` 同時使用。

### 驗證 — `@verify` {#verification-verify}

```verum
@verify(runtime)           // 僅執行期斷言
@verify(static)            // 靜態型別層級與 CBGR 檢查
@verify(formal)            // 完整 SMT 驗證（建議的正式環境預設值）
@verify(fast)              // 短逾時；對困難目標可能會放棄
@verify(proof)             // 使用者提供的策略證明，由可信核心重新檢查
@verify(thorough)          // 具延長逾時與終止檢查的組合競速（portfolio race）
@verify(reliable)          // thorough + 雙求解器一致同意
@verify(certified)         // reliable + 可匯出的可信核心重檢證明憑證
@verify(synthesize)        // 從規格合成項（term）
@verify(complexity_typed)  // 有界算術多項式時間驗證
@verify(coherent_static)   // 靜態操作一致性檢查
@verify(coherent_runtime)  // coherent_static + 執行期監視器發出
@verify(coherent)          // 完整的雙向靜態 + 執行期一致性驗證
```

策略控制你想要的**保證類型**；求解器子系統則透過權能路由器挑選**哪個後端**來清償驗證義務。

**策略語意：**

| 策略 | SMT？ | 逾時倍率 | 交叉驗證 | 憑證匯出 | 適用時機 |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | 不適用 | — | — | 開發／除錯，接受執行期成本 |
| `static` | — | 不適用 | — | — | 僅結構／CBGR 檢查 |
| `formal` | ✓ | 1× | — | — | 精化義務的預設策略 |
| `proof` | ✓ / 策略 | 1× | 核心重檢 | — | 使用者提供的策略證明 |
| `fast` | ✓ | 0.3× | — | — | IDE／輸入即時檢查，接受部分覆蓋率 |
| `thorough` | ✓ | 2× | 組合（portfolio） | — | 發行建置，強制不變量與終止檢查 |
| `reliable` | ✓ | 2× | 雙求解器一致同意 | — | 需要求解器一致同意的高保證程式碼 |
| `certified` | ✓ | 3× | 組合 + 核心重播 | ✓ | 隨附發佈可匯出證明憑證 |
| `synthesize` | ✓ | 5× | — | — | 從規格推導函式主體 |
| `complexity_typed` | ✓ | 有界 | — | — | 有界算術多項式時間片段 |
| `coherent_static` | ✓ | 1× | — | — | 編譯期操作一致性檢查 |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` 加上執行期監視器發出 |
| `coherent` | ✓ | 2× | 雙向 | — | 完整靜態 + 執行期一致性驗證 |

求解器端的調整參數（逾時、記憶體上限、量詞策略、快取）位於 `verum.toml` 的 `[verify.solver]` 區段下 — 請參閱**[驗證 → 求解器調校](/zh-tw/docs/verification/solver-tuning)** 與**[驗證 → SMT 路由](/zh-tw/docs/verification/smt-routing)**。

**優先順序**（由高至低）：

1. CLI 旗標（`verum verify --mode thorough` 或 `-m thorough`）。
2. 若設定了 `--verify-profile <name>`，則採用 `[verify.profiles.<name>]`。
3. 項目上的 `@verify(<strategy>)` 屬性。
4. 頂層的 `[verify].default_strategy`。
5. 內建預設值（`formal`）。

:::note{title="每個模組的資訊清單覆寫"}
`[verify.modules."<path>"]` 會被 `verum.toml` 資訊清單剖析器接受為保留的未來擴充區段，但每個模組的分派目前尚未接線至驗證管線。請使用項目層級的 `@verify(...)` 屬性，或搭配 `--verify-profile` 使用具名的 `[verify.profiles.<name>]` 設定檔來進行有效覆寫。
:::

`@verify` 不可重複（在同一項目上疊加兩次會產生 `W0403`）。若要串接後備策略，請寫在單一屬性中（`@verify([proof, static, runtime])`）：

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... 形式化證明主體 ...
}
```

專案層級的後備驗證會在 `verum.toml` 中透過 `[verify].default_strategy`（用於驗證管線）與 `[profile.<name>].verification`（用於建置設定檔）進行組態：

```toml
[verify]
default_strategy = "formal"       # 13 種文法策略中的任一種

[profile.release]
verification = "certified"        # 任一策略或 "none"（小寫，不含底線）
```

| 設定 | 預設值 | 可接受的值 |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | 13 種文法策略中的任一種（`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、`synthesize`、`complexity_typed`、`coherent_static`、`coherent_runtime`、`coherent`）。 |
| `[profile.<name>].verification` | `"runtime"` | `"none"` 或任何以小寫序列化的驗證層級（`runtime`、`static`、`fast`、`formal`、`proof`、`thorough`、`reliable`、`certified`、`synthesize`、`complexitytyped`、`coherentstatic`、`coherentruntime`、`coherent`）。 |

### 決定性 — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // 對非決定性被呼叫端發出警告（預設）
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // 對非決定性被呼叫端產生錯誤
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` 是一項**承重級的浮點決定性契約**，將函式鎖定為逐位元可重現（bit-for-bit reproducible）的浮點數語意：

1. **捨入模式** — 採四捨五入至最接近偶數（round-to-nearest-even）；主體不可開啟 `with_rounding(...)` 作用域。
2. **禁止 FMA 收縮** — 即使在具備原生 FMA 指令的硬體上，程式碼產生器仍會分別發出 `mul` + `add` 指令。
3. **數學程式庫限制** — 超越函式（transcendental）呼叫僅限於標準的 [`core.math.ieee754_deterministic`](/zh-tw/docs/stdlib/math) 子集。呼叫平台 `libm` 函式將會被標記警示。

此屬性具傳遞性：呼叫非 `deterministic_fp` 的被呼叫端，在 `@deterministic_fp` 下會發出警告，在 `@deterministic_fp(strict)` 下則會產生硬錯誤。

#### 為何此屬性與 `pure fn` 分開 {#why-this-is-separate-from-pure-fn}

`pure fn`（及其 `@pure` 別名）宣告的是編譯期的 `Pure` 計算屬性（無副作用、零執行期成本）。浮點決定性則是獨立的維度：函式可以是純函式但卻相依於硬體（使用 FMA 或平台 `libm`），或是非純函式但具浮點決定性（在將浮點運算限制於決定性子集的同時記錄日誌）。

| 路徑 | 建議 |
|---|---|
| 共識區塊雜湊／狀態根計算 | `@deterministic_fp(strict)` |
| 整體（holon）密度矩陣上的 CPTP / Lindbladian 步進 | `@deterministic_fp(strict)` |
| STARK / Halo2 追蹤多項式產生 | `@deterministic_fp(strict)` |
| 可重現建置的數值核心 | `@deterministic_fp(strict)` |
| 效能受限的 UI 繪製、模擬熱迴圈 | 維持未註記（允許 FMA 與原生數學函式） |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### 最佳化 — `@inline`、`@cold`、`@hot`、`@vectorize`、`@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` 在迴圈或函式上可接受 `@vectorize`、`@vectorize(force)` 或 `@vectorize(width: N)`。
- `@unroll(N)` 與 `@unroll(full)` 適用於**迴圈**（`@no_unroll` 則停用展開）。
- 相互衝突的組合（`@cold` + `@hot`、`@cold` + `@inline`、`@likely` + `@unlikely`、`@vectorize` + `@no_vectorize`、`@unroll` + `@no_unroll`）會發出 `W0402`。

### 測試 — `@test`、`@property`、`@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### 條件編譯 — `@cfg` {#conditional-compilation-cfg}

疊加在宣告上的條件必須全部成立。和型別變體（sum case）上的條件控制該變體是否存在。具名酬載（payload）欄位上的條件則控制建構子與模式可用的欄位。

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

在 macOS 上，`Data` 只有一個欄位且 `Darwin` 可用。在 Windows 上，`Data` 還擁有 `extra` 欄位，且在 AArch64 架構下 `ArmWindows` 可用。

`@cfg` 不僅限於宣告。它也能閘控一個**陳述式區塊**、`implement` 區塊內的**方法**，並可作為 **`Bool` 值**讀取：

```verum
fn tune() {
    // 陳述式區塊：被排除的區塊不會編譯，也不會進行型別檢查，
    // 因此可以參考僅限特定平台的名稱。
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // 值位置：述詞本身的真假值。
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

受閘控的區塊是**陳述式**且不產生值，因此一連串的 `@cfg` 區塊無法作為函式的尾端運算式：

```verum
// 錯誤 — 主體由兩個陳述式組成，因此 `pick` 產出 Unit：
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

請使用明確的 `return` 陳述式（並為未列出的平台提供後備尾端運算式），或者當各分支都是值時，將述詞提升至 `if` 運算式中：

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

在 `implement` 區塊內部，可直接為各平台的方法定義加上閘控：

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

被排除的主體會在型別檢查前被移除，因此可使用其目標平台專屬的匯入與內建函式（intrinsics）。任何僅供受閘控區塊使用的匯入項目，也應附上相符的 `@cfg(...)`。

### 序列化輔助 {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### 資料驗證 {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### 文件註解 {#documentation}

`///` 註解會去語法糖（desugar）為 `@doc("...")`。以程式化方式產生文件時，請明確附上 `@doc("...")`。

### 程式萃取 {#program-extraction}

```verum
// 將建構式證明萃取為可執行程式碼（預設 Verum 目標）。
@extract
public fn double(n: Int) -> Int { n + n }

// 萃取至 Lean 4。
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 將已驗證的規格繫結至執行期內建函式，而不遺失
// 經過證明檢查的表面簽章。
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

請參閱**[驗證 → 程式萃取](/zh-tw/docs/verification/program-extraction)** 與**[參考 → 屬性登錄表](/zh-tw/docs/reference/attribute-registry#program-extraction)**。

## 屬性目標 {#attribute-targets}

每個已註冊的屬性都會指定它可以註記哪些 AST 目標（函式、型別、欄位、變體、`implement` 區塊、協定、模組、迴圈、陳述式、運算式、參數或靜態變數）。

編譯器會直接強制執行目標規則：

- 將 `@repr(...)` 套用於函式時，在 `verum check`、`verum verify` 與 `verum run` 中皆會被**無條件拒絕**：

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- 其他目標不符的情況會發出 `W0401`（`@name is not valid on <target>`），未知的屬性名稱會發出 `W0400`（或在嚴格驗證模式下為 `W0402`），衝突會發出 `W0402`，而重複出現不可重複的屬性則會發出 `W0403`。

各屬性允許的目標請參閱**[屬性登錄表](/zh-tw/docs/reference/attribute-registry)**。

## 自訂屬性 {#custom-attributes}

編譯期處理常式是透過標準元上下文（`AstAccess`、`TypeInfo`、`CompileDiag`、`Hygiene`）撰寫為 `meta fn` 宣告，並以 `@derive_macro("Name")`、`@tagged_literal("tag")` 或 `@interpolation_handler("name")` 進行註冊。建議性質的屬性也可以直接透過 `core.meta.attribute.Attribute` 檢查。

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // 在編譯期驗證 `content` 並透過 `quote { ... }` 發出權杖（tokens）。
    quote { Bytes.from_hex($content) }
}
```

完整的註冊與展開模型請參閱**[元程式設計](/zh-tw/docs/language/meta/overview)** 與**[四種巨集種類](/zh-tw/docs/language/meta/macro-kinds)**。

## 堆疊使用 {#stacking}

多個屬性可由上而下堆疊在同一個宣告上：

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

編譯器會針對目標項目驗證堆疊中的每一個屬性，並檢查是否有衝突與不可重複項目的重複出現。
