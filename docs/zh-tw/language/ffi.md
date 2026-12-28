---
sidebar_position: 19
title: 外部函式介面（FFI）
description: "Verum 文件：外部函式介面（FFI）。"
locale: "zh-tw"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/zh-tw/docs/language/ffi"
---

# 外部函式介面 {#foreign-function-interface}

Verum 使用 C 語言介面溝通。每一個 FFI 邊界皆採用 C ABI —— 不是 C++、不是 Rust 的 `extern "Rust"`，也不是隱藏封送（marshalling）細節的高階繫結。這正是應用於互通性上的**語意誠實（semantic honesty）**：邊界本身就是一份系統級合約，而 Verum 拒絕掩飾這一點。

## 快速開始 {#quick-start}

定義一個與 C ABI 相容的 `@repr(C)` 記錄（`CMetrics`），搭配固定位寬的 FFI 欄位（`Int64`、`Float64`），準備好跨過 `extern "C"` 邊界：

```verum
@repr(C)
type CMetrics is {
    samples: Int64,
    sum: Float64,
};

fn mean_c(m: &CMetrics) -> Float64 {
    if m.samples == 0 { 0.0 } else { m.sum / (m.samples as Float64) }
}

fn main() {
    let m = CMetrics { samples: 4, sum: 10.0 };
    assert_eq(mean_c(&m), 2.5);
    print(f"ffi-lang ok: mean={mean_c(&m)}");
}
```

## `extern "C"` 區塊 {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

宣告可供 Verum 使用的 C 函式。這些宣告不會產生程式碼 —— 它們僅描述外部符號的簽章。

:::caution{title="Text 並非 C 字串"}

可變參數呼叫可以正常運作 —— `snprintf(buf, 32, fmt, 42)` 在兩個執行層級皆會回傳 2 並寫入 `42` —— 但上述的格式引數是 C 的 `const char *`，而 `Text.as_ptr()` 並不會給你這種指標。`Text` 採用長度前綴且沒有終止符，因此被呼叫端會持續越界讀取，直到在堆積某處碰到零位元組為止。

是否失敗取決於相鄰的堆積記憶體狀態，這讓問題極容易被忽略。長度完全相同的字串，可能會因為記憶體中緊跟在後的位元組不同而表現迥異：

```
"%ld"      若後方緊接 0 則成功      "%d"       若後方緊接 0 則成功
"%ld-x"    若後方緊接 0 則成功      "abcde"    若後方緊接 0 則成功
"%ld-%ld"  會越界讀取相鄰的位元組
```

請自行建構結尾帶有明確 `0` 位元組的 C 字串，或在被呼叫端支援時將位元組切片與其長度一併傳入。

:::

:::note{title="可變參數尾端的位元寬度"}

尾端的引數沒有宣告的型別，因此它們會以 Verum 自身的位元寬度傳遞：`Int` 為 64 位元、`Float` 為 64 位元。這與 `%ld`、`%lld`、`%f` 及 `%p` 讀取的寬度相符，但與讀取 32 位元的 `%d` **不相符** —— 且截斷會靜默發生：

```
%d   傳入 4294967338   輸出 42
%ld  傳入 4294967338   輸出 4294967338
```

請改用 64 位元格式指定子，或在呼叫前自行將數值縮窄。

:::

## 呼叫慣例 {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

支援的呼叫慣例：`C`、`stdcall`、`fastcall`、`sysv64`、`system`、`interrupt` 以及 `naked`（用於組合語言互通）。

## 將 Verum 公開給 C {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

`@extern("C") public fn` 會以 C 連結（linkage）方式輸出。其名稱必須是有效的 C 識別字。

## 邊界合約 {#boundary-contracts}

每一個 FFI 邊界都必須宣告一份邊界合約 —— 不僅包含型別，還包含保證條件：

```verum
ffi MyLib {
    @extern("C")
    fn my_lib_process(
        input: *const Byte,
        len:   Int,
        out:   *mut Byte,
    ) -> Int;

    requires      len >= 0 && len <= 1024;
    requires      !out.is_null();
    ensures       result >= 0 => bytes_written_up_to(out, result);
    memory_effects = Reads(input);
    memory_effects = Writes(out);
    thread_safe   = true;
    errors_via    = ReturnCode(result < 0);
    @ownership(transfer_to = "caller")
}
```

合約組成元素：

- **`requires`** —— 呼叫端必須保證的前置條件。
- **`ensures`** —— 程式庫承諾的後置條件。
- **`memory_effects`** —— 該呼叫會讀取、寫入、配置或釋放的對象。選項包含：
  - `Pure` —— 無記憶體副作用（不會進行讀取、寫入、配置或釋放）。
  - `Reads(path, ...)` —— 從指定的記憶體區域讀取（即時剖析器接受逗號分隔的路徑；`grammar/verum.ebnf` 列出單一路徑的基礎形式）。
  - `Writes(path, ...)` —— 寫入至指定的記憶體區域。
  - `Allocates` —— 配置新的堆積記憶體（由呼叫端取得所有權）。
  - `Deallocates(path)` —— 釋放位於 `path` 的記憶體。
  - 可使用 `+` 組合：`Reads(input) + Writes(out) + Allocates`。
- **`thread_safe`** —— 布林值。表示在無外部同步的情況下，是否可安全地並行呼叫。
- **`errors_via`** —— 錯誤的回報方式：
  - `None` —— 不會失敗。
  - `Errno` —— 執行緒區域的 `errno`。
  - `ReturnCode(pattern)` —— 哨兵回傳值。除了來自 `grammar/verum.ebnf` 的模式形式之外，即時剖析器亦接受比較運算式，例如 `ReturnCode(result < 0)`（「負的回傳值為錯誤」）。
  - `ReturnValue(expr)` —— 呼叫會回傳特定區別值；若等於 `expr`，即代表發出錯誤訊號。選用的 `with Errno` 後綴表示由 errno 攜帶錯誤碼：`ReturnValue(0) with Errno`（或針對指標回傳檢查 `result.is_null()`）。
  - `Exception` —— FFI 錯誤協定文法中的外部展開／例外邊界（`extern "C++"` 本身不受支援；請將 C++ 程式庫包裝於 `extern "C"` 墊片中）。
- **`@ownership(...)`** —— 為邊界宣告單一所有權模式：
  - `transfer_to = "caller"` —— 呼叫會回傳一個被擁有的資源；呼叫端必須負責釋放。
  - `transfer_from = "caller"` —— 呼叫會接管某個引數的所有權；呼叫端之後不得再使用它。
  - `borrow` —— 不改變所有權；呼叫端保留所有權。
  - `shared` —— 雙方各自保留一個參考計數檢視。

這些合約在每一個呼叫點都會轉換為 SMT 義務。

## 原始指標 {#raw-pointers}

```verum
*const T            // 不可變原始指標
*mut T              // 可變原始指標
*volatile T         // volatile 讀取
*volatile mut T     // volatile 寫入
```

- 解參考屬於 `unsafe` 操作。
- 原始指標可以為空指標 —— 請使用 `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` 建構並以 `ptr.is_null()` 檢查（Verum 沒有 `null` 關鍵字）。
- 沒有 CBGR（基於權能與世代的參考）保護 —— 這些都是純粹的記憶體位址。
- **指標別名上的可變輸出參數（out-parameter）**：對型別為原始指標別名（例如 `type Handle is *mut Byte;` 或 `PthreadT`）的可變區域變數或參數取 `&mut handle as *mut Handle` 時，定址的是該繫結的堆疊槽位，而非其內儲存的指標值。會寫入輸出參數（`*mut Handle`）的 C 函式在 Tier 0 與 Tier 1 AOT 中皆會將新控制代碼直接寫回呼叫端的繫結，而不可變借用（`&ptr`）則持續強制唯讀存取。

## 記憶體佈局 {#layout}

跨越 FFI 邊界的型別必須具有穩定的記憶體佈局。請使用 `@repr(C)`：

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // 以 null 結尾的 UTF-8
    padding: [UInt8; 4],
};
```

`@repr(C)` 記錄與外部參考記錄中的內聯固定大小陣列欄位 `[T; N]`，在原始碼編譯與序列化的 VBC（Verum 位元組碼）傳輸格式中皆保有精確的 C ABI 範圍、對齊與元素儲存配置，包含記錄陣列與巢狀陣列。佈局解析會一路展開經過已宣告的型別別名（例如 `type CcBytes is [Byte; 20];`）、透明單欄位新型別（`type Handle is (*mut Byte);`）、帶有明確整數表示法的單元列舉（`@repr(UInt8)`、`@repr(Int32)` 及其他固定寬度整數表示法）、巢狀內聯模組，以及除了 `extern "C"` 與 `ffi` 區塊之外的單一函式 `@ffi("...") extern fn` 宣告。

直譯器會在宣告的 C 佈局與即時 Verum 元素儲存之間進行雙向封送；內聯固定陣列會直接配置在記錄內部，而非被替換為指標。

佈局驗證會在編譯時期採安全失敗（fail closed）機制，而非靜默偽造指標大小的欄位：

- 陣列長度必須解析為佈局大小上限內的正數常數，且聚合巢狀與別名展開深度受限（最多 8 層）。
- 不支援的非 C 欄位型別 —— `Tuple`、未定大小的 `Slice`、`Text`、泛型型別、未解析的型別路徑、未帶有明確整數 `@repr(...)` 的和型別、循環或過深的型別別名，以及遞迴傳值記錄 —— 皆屬於編譯時期錯誤。
- 固定陣列 `[T; N]`（無論直接宣告或透過型別別名）皆不可在外部函式簽章中以傳值方式傳入或回傳。請改傳指標或參考：`&[T; N]`、`&mut [T; N]`、`&unsafe [T; N]`、`*const [T; N]` 與 `*mut [T; N]` 仍是有效的指標參數。

在 64 位元 ARM 與 x86 目標架構上，AOT 呼叫端可將區域建構、僅含布林與整數欄位的扁平 `@repr(C)` 記錄借用給固定簽章的外部函式。編譯器會將各欄位配置在其宣告的 C 偏移量上；針對可變參數，呼叫結束後會將欄位複製寫回。例如，Darwin 的 `kevent` 針對包含四個位元組的管線會回報四個可用位元組，其帶號篩選器與完整的指標寬度使用者值都能正確送達呼叫端。

原生 AOT 後端必須能識別該記錄的配置並比對其宣告的欄位名稱與型別。面對傳值聚合回傳、需要欄位配接的傳值聚合參數、未配接的可變參數或間接聚合呼叫、儲存來源不明的記錄，以及含有內聯陣列或需要轉換之巢狀記錄的佈局時，原生降階會採安全失敗處理 —— 而非傳遞原始的 Verum 物件標頭。

`@repr(transparent)` 用於新型別（newtype）包裝器：

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## 字串互通 {#string-interop}

C 字串為 `*const Byte`（以 null 結尾）。Verum 沒有提供 `from_c_str`：指標不是切片，因此你必須提供長度並明確解碼。

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` 回傳 `Result<Text, Utf8Error>` —— 驗證結果是你必須處理的值，而非在轉換過程中無聲無息地發生。`Text.from_utf8_lossy` 則改以替換字元取代無效序列。未以 null 結尾的原始位元組序列請使用 `&unsafe [Byte]`。

## 回呼 {#callbacks}

將具名 Verum 函式傳入 `extern "C"` 宣告的函式型別參數。原生編譯器會依據參數與結果型別產生 C 進入點。以下比較函式接收兩個指向即時位元組的指標，並回傳負、零或正的 `Int32`。

```verum
extern "C" {
    fn bsearch(key: *const Byte, base: *const Byte, count: USize, width: USize,
               compare: fn(*const Byte, *const Byte) -> Int32) -> *mut Byte;
}

fn compare_bytes(left: *const Byte, right: *const Byte) -> Int32 {
    let a = @intrinsic("load_byte", left as Int);
    let b = @intrinsic("load_byte", right as Int);
    if a < b { -1 } else if a == b { 0 } else { 1 }
}
```

回呼可接收原始指標與支援的純量值，且其引數與回傳值必須符合宣告的 C 簽章。原生進入點具有整個程式的生命期。呼叫端必須確保透過指標存取的任何資料在每次呼叫期間皆保持存活。包含擷取狀態、執行時期上下文、非同步函式、會拋出錯誤的簽章或傳值聚合型別時，則需要其他介面形式。

## 建置系統整合 {#build-system-integration}

`Verum.toml`（小寫的 `verum.toml` 仍可作為舊版相容備援接受）：

```toml
[linker]
library_paths = ["/usr/local/lib"]
libraries = ["ssl", "crypto"]
extra_flags = ["-Wl,--as-needed"]

[linker.linux]
libraries = ["ssl", "crypto"]

[linker.macos]
extra_flags = ["-framework", "Security"]

[linker.windows]
libraries = ["kernel32", "user32"]
```

或者在複雜設定時使用建置指令碼。請參閱 **[建置系統](/zh-tw/docs/tooling/build-system)**。

## Verum 不做的事 {#what-verum-does-not-do}

- **不提供 bindgen**：Verum 不會從 C 標頭檔自動產生 FFI 繫結。繫結一個 C 程式庫是有意識地撰寫邊界合約的行為。
- **不支援 `extern "C++"`**：ABI 繁雜的 C++ 不在支援範圍內。請將 C++ 包裝於 C 墊片（shim）中。
- **不進行自動封送**：`Text` 不會靜默變成 `char*`。必須由你親自撰寫轉換。

## 實戰範例 —— 最小化的 `libsodium` 繫結 {#worked-example-a-minimal-libsodium-binding}

```verum
ffi Sodium {
    @extern("C")
    fn sodium_init() -> Int;

    @extern("C")
    fn randombytes_buf(buf: *mut Byte, size: Int);

    @extern("C")
    fn crypto_secretbox_easy(
        ciphertext: *mut Byte,
        message:    *const Byte,
        message_len: Int,
        nonce:      *const Byte,
        key:        *const Byte,
    ) -> Int;

    requires      message_len >= 0;
    memory_effects = Reads(message, nonce, key);
    memory_effects = Writes(ciphertext);
    thread_safe   = true;
    errors_via    = ReturnCode(result != 0);
    @ownership(borrow)
}

const KEY_BYTES:     Int = 32;
const NONCE_BYTES:   Int = 24;
const MAC_BYTES:     Int = 16;
const MAX_MSG_BYTES: Int = 1024;

// FFI 位元組緩衝區必須以緊密排列的 `[Byte; N]` 陣列
// （或由緊密位元組儲存空間支援的子切片 `&[Byte]` / `&mut [Byte]`）跨越 C 邊界，
// 切勿使用 `List<Byte>.as_mut_ptr()`，因為 `List<Byte>` 儲存的是 8 位元組的
// NaN-boxed 槽位，而非連續的 `uint8_t` 位元組。
public fn seal(message: &[Byte], key: &[Byte; 32]) -> List<Byte> {
    assert(message.len() <= MAX_MSG_BYTES);
    assert(Sodium.sodium_init() >= 0);

    let mut nonce: [Byte; NONCE_BYTES] = [0_u8; NONCE_BYTES];
    unsafe {
        Sodium.randombytes_buf((&mut nonce[..]).as_mut_ptr(), NONCE_BYTES);
    }

    let out_len = message.len() + MAC_BYTES;
    let mut out_buf: [Byte; MAX_MSG_BYTES + MAC_BYTES] = [0_u8; MAX_MSG_BYTES + MAC_BYTES];
    let rc = unsafe {
        Sodium.crypto_secretbox_easy(
            (&mut out_buf[0..out_len]).as_mut_ptr(), message.as_ptr(), message.len(),
            (&nonce[..]).as_ptr(), (&key[..]).as_ptr(),
        )
    };
    assert(rc == 0);

    let mut framed: List<Byte> = List.with_capacity(NONCE_BYTES + out_len);
    let mut i = 0;
    while i < NONCE_BYTES {
        framed.push(nonce[i]);
        i = i + 1;
    }
    let mut j = 0;
    while j < out_len {
        framed.push(out_buf[j]);
        j = j + 1;
    }
    framed
}
```

每一個 unsafe 區塊的範圍都受到嚴格限制，邊界合約明確釘住了程式庫讀寫的範圍，而 SMT 會在每個呼叫點消解 `requires` 條件。如需包含跨邊界錯誤轉換的完整逐步解說，請參閱 **[實戰指南 → FFI](/zh-tw/docs/cookbook/ffi)**。

## 延伸閱讀 {#see-also}

- **[實戰指南 → FFI](/zh-tw/docs/cookbook/ffi)** —— 包含跨邊界錯誤轉換的端對端逐步解說。
- **[語言 → 屬性](/zh-tw/docs/language/attributes)** —— `@extern`、`@repr`。
- **[標準程式庫 → sys](/zh-tw/docs/stdlib/sys)** —— 使用相同 FFI 機制的 V-LLSI 核心啟動層。
- **[架構 → 程式碼產生](/zh-tw/docs/architecture/codegen)** —— LLVM 後端如何產生 FFI 跳板（trampoline）。
