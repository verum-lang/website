---
sidebar_position: 2
title: "精化反射"
description: "純函式會成為 SMT 定義，讓精化與定理能夠使用程式既有的詞彙來表達。"
locale: "zh-tw"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/zh-tw/docs/verification/refinement-reflection"
---

# 精化反射 {#refinement-reflection}

精化述詞與定理目標可以呼叫你自己的函式——但唯有當該函式已被**反射（reflected）**進 SMT 邏輯中，驗證引擎才知道該呼叫*代表什麼意義*。反射正是 Verum 用程式已定義的述詞來擴展精化詞彙的機制。

本頁說明哪些函式會被反射、反射後的函式會轉變成什麼形式，以及目前的反射邊界位於何處。

## 快速開始 {#quick-start}

定義一個純且無上下文的述詞（`is_even`），並直接將其用於 `@verify(formal)` 的後置條件（`where ensures is_even(result)`）：

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## 問題背景 {#the-problem}

精化語言被刻意設計為可判定的：算術、布林值與比較。這也是為什麼 `self.len() > 0` 不需要任何額外標註。

切合實務的不變量需要領域述詞。見證（witness）是否完整？樹是否平衡？組態是否滿足其層級條件？這些都是由你定義的；除非被告知，否則驗證引擎並不認識它們。

*如何*告知至關重要。未被反射的 `p(w)` 送達驗證引擎時只是一個沒有定義公理的不透明應用：提及它的目標既非真也非假，而是完全不受約束——這會表現為即使事實已原封不動作為假設存在，目標仍無法得證。

## 哪些函式會被反射 {#what-gets-reflected}

反射是自動進行的——不需要撰寫任何屬性。模組中的每一個函式都會提交給反射器，當一個函式符合以下條件時，便會獲得一條定義公理：

- **無上下文（Context-free）** —— 未宣告任何上下文（使用 `using [...]` 會使函式失去資格；其結果可能取決於被注入的狀態）。
- **具參數且有函式主體** —— 零元（nullary）函式屬於常數而非可展開的定義，而沒有主體的宣告則無從展開。
- **可摺疊為單一運算式** —— 主體為單一運算式，或是一個以尾運算式結尾的區塊，且其中的陳述式僅由 `let` 綁定、對區域引入變數的單純 `=` 重新指派、提前返回守衛（`if c { return e; }`），以及固定迭代次數的 `while` 迴圈（在摺疊的 256 條陳述式與預設 200,000 節點的 `VERUM_FOLD_TERM_BUDGET` 節點預算內展開）所組成。
- **可表達** —— 摺疊後的主體可轉譯為下述的 SMT-LIB 片段。

當一個宣告為 `pure`（且非 `async`、產生器、`extern` 或 `throws`）的函式，其主體無法被摺疊或轉譯——例如帶有動態邊界的迴圈或是不受支援的運算子——反射會發出一條**不透明宣告** `(declare-fun f (S…) R)`，不附帶定義公理。這能保留同餘性質（`f(x) == f(x)`）並讓命名 `f` 的目標保持良構（well-formed），同時不會冒著產生不健全公理的風險。非 `pure`、零元、無主體或帶有上下文的函式則會被完全拒絕。編譯器絕不會發出錯誤的公理——轉譯器寧可拒絕或保持不透明，也絕不進行近似。

```verum
// 可反射：pure、單一運算式、具參數。
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// 可反射：`let` 綁定會摺疊進尾運算式。
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// 可反射：提前返回守衛會變成巢狀的 `if … else`，這正是
// 字典序比較的典型寫法。
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// 可反射：對記錄見證進行欄位存取。
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// 可反射：對其他已反射函式的聚合。
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## 轉譯器可表達的語法 {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` 涵蓋以下語法：

| Verum | SMT-LIB |
|---|---|
| 整數／布林／浮點數常值 | `42`, `true`, `3.5` |
| 參數與變數 | 裸符號 |
| `+ - * / %` | `+ - * div mod` |
| 整數上的 `& \| ^` | 64 位元有號 `int2bv` / `bv2nat` 往返轉換 |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| 針對零元變體的 `match k { K.A => …, K.B => … }` | 由 `(= k path_K.A)` 守衛的由右至左 `ite` 鏈 |
| 綁定酬載（payload）的 `match r { K.A(x) => … }` | 由 `(Verum!is!K!A r)` 守衛，並將 `x` 綁定至 `(Verum!payload!K!A!0 r)` |
| `let x = e; …` 與單純區域重新指派 `x = e;` | 替換進後續運算式 |
| `if c { return t; } rest` | `(ite c t rest)` |
| 固定迭代次數的 `while` 迴圈 | 依目前綁定對條件進行常數摺疊並展開 |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0`（元組或新類型位置存取） | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]`（索引存取） | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`，包含鏈式呼叫 | `(Verum!method!P!method p args…)` |
| `e as T`（加寬轉型） | 直接轉譯 `e` |

帶有酬載的建構子不是常數，因此其分支不能直接測試與常數是否相等。它會取得一個**判別式（discriminant）**——一個作用於受檢值（scrutinee）的述詞——以及為每個酬載位置建立的**投影（projection）**，並伴隨三項事實：必有某個建構子成立、沒有兩個建構子會同時成立，且零元建構子的判別式恰好等同於與其常數相等。最後一項性質讓混用兩種分支的 `match` 能夠保持自我一致。

記錄、位置、索引與方法這幾列，正是讓針對**記錄見證**、**新類型（newtype）**或**協定接收者**的述詞得以被反射的關鍵。它們會降階為接收者類別（sort）上的未解釋投影符號：驗證引擎不會得知該欄位的*具體值*，只會知道同一個接收者永遠投影到同一個值——這恰好足以讓欄位合取主體與關於同一接收者的假設彼此銜接。

超出此片段的任何語法——迭代次數非固定的 `while` 迴圈、複合指派（`+=`）、對欄位或索引的寫入、解構 `let` 模式、帶有守衛的 `match` 分支、區塊內不只返回單一值的 `if`，或是超出摺疊預算的主體——都會回退為不透明宣告（針對 `pure` 函式）或拒絕反射，絕不會進行錯誤轉譯。執行時加上 `VERUM_LOG=debug` 即可查看函式觸及了哪一道閘門：

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

`let`、區域重新指派與守衛這幾列是直接替換進驗證引擎所信任的主體中，因此它們的**順序**是契約的一部分：一個守衛僅會使用寫在它之前的綁定來進行摺疊，而不會使用寫在它之後的綁定，因為接在守衛之後的綁定唯有在該守衛未觸發時才會到達——而這恰好對應於該守衛所轉換成的 else 分支。

## 類別（Sort） {#sorts}

反射簽章必須命名與目標端相同的類別（sort），否則兩端會發出相互衝突的符號，導致驗證引擎將它們視為毫無關聯。因此兩個轉譯器會從同一個權威來源取得答案：

| Verum 型別 | 類別（Sort） |
|---|---|
| `Int` 與整數家族 | `Int` |
| `Float` 家族 | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | `T` 的類別 —— 三個參考層級皆攜帶其所指對象的事實 |
| 精化型別 `T{ ... }` | `T` 的類別 |
| 記錄、變體、新類型或泛型實例化（`Witness`, `Hash<32>`, `List<T>`） | `Verum!<Name>`，未解釋（uninterpreted） |
| 變體常數 `K.A` | `Verum!K` —— 與其參數所攜帶的類別相同 |
| 函式自身的裸型別參數 `fn f<T>(x: T)` 中的 `T` | `Int` |
| 其他任何未命名的結構型別 | `Verum!<Tag>` —— 與目標轉譯器共用的形狀標籤 |

程式所宣告的型別是**以其自身名稱**作為不透明類別，絕不會是純量。這項區分至關重要：若將記錄替換為 `Int`，會把投影變成毫無意義的算術，而解除引擎甚至可能藉此「證明」出與其無關的結論。諸如 `Hash<32>` 或 `List<Authority>` 等泛型實例化會共用其基底建構子的不透明類別（`Verum!Hash`、`Verum!List`），使欄位與方法投影得以跨實例化解析。

函式自身的裸型別參數（例如 `fn ident<T>(x: T) -> T` 中的 `T`）則是另一種情況：它代表的是呼叫端的型別，而非模組中宣告的名義型別（nominal type），因此反射簽章與目標端都會將它映射至 `Int`，使兩者在每個呼叫點都能保持一致。

模組透過 `mount` 引入的型別亦視為已宣告：這些型別形狀來自檢查期間載入的所有模組，而非僅限於當前正在驗證的檔案。

## 反射後的函式形式 {#what-a-reflected-function-becomes}

每個函式對應兩行，加上其主體所需的任何宣告：

```smt2
; 主體所相依的宣告
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; 函式本身
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

類別宣告會在使用它們的函式之前發出，而來自多個函式的相同宣告只會發出一次。不透明的 `pure` 函式僅會發出其 `(declare-fun …)` 行以及任何必要的 `(declare-sort …)` 行，不會發出 `(assert (forall …))` 公理。

## 閉包閘門 {#the-closure-gate}

如果一個主體命名了區塊中從未宣告的符號，會導致驗證引擎拒絕**整個**區塊——亦即模組中的每一條反射，而非僅有出問題的那一條。因此註冊表會在呼叫圖下自行封閉：任何主體參考了既未宣告也未反射項目之條目都會被捨棄，並迭代至不動點為止，因為捨棄一個條目可能會讓呼叫它的函式跟著失去依賴。

每一次捨棄都會被回報，絕不靜默吞掉：

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

將這則警告解讀為「這個聚合函式不可反射」是錯誤的結論——警告指出的是失敗的*葉節點*。只要讓該葉節點成為可反射（或將其標記為 `pure` 使其獲得不透明宣告），聚合函式就會隨之通過。

## 查看驗證過程 {#seeing-what-happened}

當目標無法關閉時，證明器會說明原因：

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

追蹤輸出會列出策略、其面對的目標、引理如何被實例化，以及——當合一（unification）失敗時——失敗的雙邊內容。這套機制所屬的更廣泛規範請參閱**[證明誠實性](/zh-tw/docs/verification/proof-honesty)**。

## 反射邊界 {#current-boundary}

反射是**非遞迴的**：主體呼叫自身的函式不會被展開，目前也沒有受 `decreases` 檢查的遞迴編碼。因此針對遞迴資料的結構性述詞（樹的平衡性、串列的已排序性）是以協定方法或記錄欄位來陳述，並透過其投影進行推理，而非直接展開。

非固定迭代次數的迴圈、帶守衛的 `match` 分支、複合指派、對欄位或索引的寫入，以及收窄整數轉型同樣位於可展開片段之外。當述詞需要這些特性時，請讓該函式保持未反射（或在 `pure` 下保持不透明），並將其所保證的事實以明確的 `requires` / `ensures` 契約寫在使用它的函式或定理上。

## 相關文件 {#related}

- **[漸進式驗證](/zh-tw/docs/verification/gradual-verification)** —— 十三種策略與 SMT 層在階梯中的位置。
- **[SMT 路由](/zh-tw/docs/verification/smt-routing)** —— 驗證路由如何分派驗證義務，以及背後的依據。
- **[證明誠實性](/zh-tw/docs/verification/proof-honesty)** —— 判定結果被允許宣稱什麼，以及必須如何交代其來源。
