---
sidebar_position: 6
title: "協定"
description: "Verum 文件：協定（Protocols）。"
locale: "zh-tw"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/zh-tw/docs/language/protocols"
---

# 協定 {#protocols}

**協定（protocol）**是 Verum 的介面機制——一組型別可以實作的方法與關聯型別簽章。協定是你所要求的靜態多型與編譯器所安排之分派之間的橋樑。

## 分派形式一覽 {#dispatch-forms-at-a-glance}

| 形式 | 語法 | 分派方式 | 最適合用於 |
|---|---|---|---|
| **靜態泛型約束** | `fn f<T: Display>(x: &T)` | 單態化（0 ns） | 熱路徑、集合、零開銷抽象 |
| **存在型別回傳** | `fn items() -> some I: Iterator<Item = Int>` | 隱藏於協定背後的靜態具體型別 | 簡潔地回傳複雜的迭代器／future 轉接器 |
| **動態協定物件** | `&dyn Widget`、`Heap<dyn Shape>` | 虛擬方法表（vtable）間接呼叫 | 異質集合、外掛程式、執行期擴充性 |
| **上下文協定** | `context type Logger is protocol { ... }` | 任務區域 DI（`using [Logger]` / `provide`） | 跨呼叫樹的可抽換服務（DB、Clock、Logger、HTTP） |

## 定義協定 {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` 用於宣告協定。
- 方法簽章使用沒有主體的 `fn name(...) -> ReturnType`。
- **關聯型別（associated types）**（`type Item;`）讓實作能提供型別層級的參數。
- `Self` 指向實作該協定的型別；`Self.Item` 則指向其實作的關聯型別。

:::warning{title="單獨使用 protocol P { ... } 並不符合語法規範"}

文法僅透過型別定義觸及 `protocol`，因此 `type P is protocol { ... };` 才是標準語法表面。如下寫法：

```verum
public protocol P {           // not the grammar
    fn f(&self) -> Int;
}
```

雖然仍會被解析器接受且可能在其所屬檔案內通過型別檢查，但裸 `protocol` 宣告無法在模組匯入之間可靠地匯出。

請務必使用 `type P is protocol { ... };` 形式。

:::

## 實作協定 {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

當具體接收者（concrete receiver）擁有適用的固有方法（inherent method）時，即使某個協定定義了同名的成員，呼叫如 `g.reading()` 仍會選擇該固有方法。兩個實作的順序不影響選擇結果。在帶有 `T: Sample` 的泛型函式中，檢查器會使用 `Sample` 所宣告的簽章來檢查對 `T` 的呼叫。

具體實作會保留其參數與結果所宣告的和型別（sum types）。其實例方法與關聯方法可交換相同和型別的值。即使兩個獨立宣告列出了相同變體（variant）與相同的酬載型別，它們仍保持彼此區分。

多個協定可以為同一具體接收者繼承相同的方法。當它們指向同一個宣告且接收者只有單一實作時，該實作決定傳回的參考指向何處。例如，`ListIter<Int>.next()` 可以產生指向原始清單的參考。在使用該元素的期間，該清單必須維持存活。

自動清理機制使用標準 `core.base.protocols.Drop` 宣告的實作；限定路徑與重新命名的 `mount` 皆會保留該身份識別。名為 `Drop` 的無關協定或名為 `drop` 的固有方法不會註冊自動清理。

## 協定繼承 {#protocol-inheritance}

協定可以擴展其他協定：

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Marker: types are trivially copyable. No new methods.
};
```

## 預設方法 {#default-methods}

`PartialEq` 宣告比較方法。`Eq` 則加上反身性（reflexivity）契約。

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Default methods — overridable in implementations.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

帶有主體的方法會提供實作可覆寫的預設實作。不帶主體的方法則為必要方法。在 `PartialEq` 中實作 `eq`，並在 `Ord` 中實作 `cmp`。`Eq` 的實作亦必須滿足 `PartialEq`，而 `Ord` 的實作亦必須滿足 `Eq`。每一項父協定義務都會搭配所宣告的型別引數與關聯繫結進行檢查。

在預設方法內部，`Self.number()` 會呼叫實作型別所提供的無接收者 `number` 方法。協定可以自行宣告該方法，或從父協定繼承。此呼叫會檢查父協定所套用的型別引數以及任何所需的 `using` 上下文。若兩個父協定各自宣告了獨立的同名方法，該呼叫便會產生歧義。

舉例而言，整數鍵值可以提供其比較運算，接著宣告反身相等性。

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` 會使用預設的比較主體。若將 `eq` 放入標記實作內，則會產生缺少 `PartialEq` 實作的診斷訊息。

## 特化（Specialisation） {#specialisation}

泛型實作可以擁有更具體的覆寫版本：

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // generic
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // memcpy fast path
        /* ... */
    }
}
```

編譯器會在每次編譯時執行相干性（coherence）階段，該階段受 `Verum.toml` 中的 `[protocols].coherence` 控制（預設為 `strict`，另可選用 `lenient` 與 `unchecked`）。它會檢查三項規則：

- **重疊（Overlap）** —— 在沒有 `@specialize` 的情況下，兩個實作不得套用於同一組 `(protocol, type)` 配對。在預設的 `strict` 模式下，重疊的實作會以 `error<E405>` 被拒絕（在 `lenient` 模式下則降級為警告）。
- **明確選擇加入（Opt-in）** —— 重疊的特化實作必須標註 `@specialize`。
- **孤兒規則（Orphan rule）** —— 實作必須位於定義該協定或定義該型別的所在處（目前會回報為 `[coherence]` 警告；請參閱 [相干性（孤兒規則）](#coherence-orphan-rule)）。

它**不會**檢查的是契約等價性。沒有任何機制會驗證特化後的主體是否滿足與泛型版本相同的契約：行為與泛型實作不同的 `@specialize` 覆寫仍會被接受——維持兩者可互換性是你必須自行保證的責任。

## 關聯型別投影 —— `Self.Item` {#associated-type-projections-self-item}

關聯型別屬於宣告它的協定。在以下範例中，`Samples` 宣告了 `Item`。其子協定 `Readable` 則使用同一型別作為 `read` 的結果。

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

方法的 `where` 子句會使用其宣告協定所屬的關聯型別。若 `Supplier` 與 `Sibling` 兩者皆為同一具體型別定義了 `Item`，帶有 `where Self.Item: Enabled` 的 `Supplier` 方法會檢查由 `Supplier` 所選定的型別。當協定來自匯入的模組時，適用相同規則。

當實作宣告了 `S: Source` 與 `P: fn(&S.Item) -> Bool` 時，`Source` 約束會決定傳遞給 `P` 的引數。對於同時具有 `Source.Item = Int` 與 `Alternate.Item = Bool` 的型別，該述詞接收的將是 `&Int`。在編譯器檢查該述詞之前，關聯型別等式可提供 `S` 的具體型別。

方法可以解構形狀已由關聯型別等式固定的項目。若設定 `where Self.Piece = (Int, Int)`，讀取 `Self.Piece` 的方法便可透過 `let (left, right) = self.read();` 將其拆解。若設定 `where Self.Piece = Choice<Int>`，則可比對 `Choice.Value(value)` 與 `Choice.Empty`。欄位可見度依循所宣告的和型別。

預設方法可將其項目傳遞給受約束的泛型函式。對於宣告為 `fn identity<T: Mark>(value: T) -> T` 的函式，`identity(value)` 與 `identity<Self.Item>(value)` 兩者皆會使用該方法的 `Self.Item: Mark` 約束。

協定方法可以將關聯型別作為受約束記錄的引數。例如，資料庫 `Pool` 宣告了 `type Conn: Connection`。該約束使其 `acquire` 方法能夠在 `Result` 內部傳回 `PoolHandle<Self.Conn>`，因為 `PoolHandle<C>` 要求 `C: Connection`。
[資料庫連線池協定](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

針對 `Sample<T>`，每當 `T: Sensor` 成立時，`Samples` 的實作便將 `Item` 設為 `T`。`Readable` 實作上相同的約束則確立了其 `read` 方法傳回所需的型別。移除該約束會使父協定的實作無法獲得證明。

實作在替換其協定引數與關聯型別後，必須保留每一個適用的方法簽章，包含繼承而來的簽章。選擇 `Item = Bool` 時，無法以傳回 `Int` 的方法去滿足應傳回 `Self.Item` 的方法。接收者的所有權與非同步模式亦須一致。方法區域泛型名稱可以不同，但實作不得要求比協定呼叫端所必須提供的更強約束。此項檢查的是型別一致性；行為定律仍需要各自獨立的證明。

針對整數精化，方法一致性要求相同的基礎型別，且雙向皆須具備受檢的蘊含關係。在不同宣告中重複 `Int{>=0}` 會保留該定義域；將其替換為 `Int{>0}` 則否。位於支援證明片段之外的述詞需要已確立的共同識別，例如同一個已宣告的別名；僅僅文字相符並不足夠。關於支援的述詞與拒絕情況，請參閱[自動蘊含檢查](/zh-tw/docs/language/refinement-types#automatic-implication-checks)。

關聯型別上的約束會將其方法提供給泛型呼叫端。若 `Source` 宣告了 `type Failure: Render;` 與 `issue(&self) -> Self.Failure`，當 `Render` 宣告了 `status` 時，受 `S: Source` 約束的呼叫端便能呼叫 `sample.issue().status()`。所選用的實作屬於實際的錯誤型別。繼承而來的 `Source<Int>` 約束也會保留 `Render<Int>` 的 `Int` 引數。若兩個約束宣告了相同的方法，未加限定的呼叫便會產生歧義。

### 投影下的方法區域泛型 {#method-local-generics-under-projection}

協定方法可以引入自己的泛型，並在同一個簽章中與協定的關聯型別組合：

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` 來自迭代器實作。每次呼叫會選定 `U`。簽章檢查會保留這兩個作用域。然而在標準程式庫的 `Rev.fold` 中，如 `self.iter.rfold(init, f)` 這樣的呼叫（其中接收者是透過協定約束得知，且所選方法擁有自己的型別參數）目前仍會被 VBC 降階拒絕。

### 預設方法主體 {#default-method-bodies}

預設方法主體是依據它們所宣告的投影介面進行檢查，而非依據實作者後續的精化。傳回 `Maybe<Self.Item>` 的預設主體會在協定宣告時進行一次型別檢查，並於每個實作時重新具現化；該主體不能相依於特定實作者對 `Item` 的選擇。

## 泛型關聯型別（GAT） {#generic-associated-types-gats}

關聯型別可以接受型別或值參數。GAT 預設為啟用（`Verum.toml` 中的 `[protocols].generic_associated_types = true`，且需要 `associated_types = true`）；停用該旗標的專案會拒絕泛型關聯型別宣告。以下協定將每個輸入型別映射至一個輸出型別。

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

實作必須使用與協定所宣告**相同數量**的參數來繫結該關聯型別。針對已宣告的 `type Out<T>` 繫結 `type Out = Int` 屬於一致性錯誤（`E405`），會在該繫結處回報。

關聯型別預設值可以包含精化：`type Size = Int{it > 0};` 會將述詞套用於預設型別。`:` 後方的約束用於命名協定；純量精化並非協定約束。關聯宣告可以將其 `where` 子句放在預設值之前或之後，但不能同時放在兩個位置。

### 關聯型別族的約束 {#bounds-on-associated-families}

針對由一般型別參數化的型別族，原始碼檢查器會為每一個被允許的引數檢查協定約束與關聯型別等式。像 `type Rows<R>: Stream<Item = R>;` 這樣的宣告承諾所選定的型別族實作了 `Stream`，且其 `Item` 恰好為 `R`。實作不能以任意 `R` 皆為 `Text` 串流的方式來滿足此承諾，也不能使用需要未宣告 `R: Row` 假設的條件式實作。當該要求屬於 API 的一部分時，請將其宣告在協定型別族上。即使該型別族沒有結果約束，實作也不得強化該要求。

擁有者參數、型別族參數與方法參數各自擁有獨立的作用域。繼承而來的約束與關聯型別預設值會使用其宣告所在的作用域進行檢查。可能的特化實作必須保留該型別族所承諾的關聯型別等式。缺失、衝突或不支援的證據會產生一致性診斷訊息。

**實作邊界：** 帶有一般型別參數的型別族在原始碼檢查與 VBC 封存檔（archives）之間會保留各自獨立的接收者與區域參數作用域。套用時會替換實作自身的區域參數（包含重新命名或遮蔽的參數），而不會替換結果中的固定型別。重新排序的接收者參數會保留其身份識別。每次套用都會檢查其引數數量與所宣告的定義域；實作條件（包含可呼叫契約）亦須成立。繼承而來的型別族會保留其宣告協定的實際引數。

封存檔中繼資料會保留實作標頭以及型別族的區域參數與結果表達式。發佈與匯入會在其宣告模組中展開此簽章，並檢查協定與接收者所有權、所宣告的定義域以及結果約束。缺失或不一致的宣告證據將被拒絕。這些檢查驗證簽章與型別套用；執行時期實作的對應性則需要另外的驗證。

像 `type Cell<N: meta Int{>= 0}>;` 這樣的值參數會以特定的非負整數來索引結果。若實作將 `Cell<M>` 定義為 `Indexed<M>`，則 `Owner.Cell<3>` 的型別為 `Indexed<3>`。請求 `Indexed<4>` 的呼叫端會收到型別不符錯誤。相同規則亦適用於符號索引以及以 `meta Bool` 宣告的布林參數。實作必須接受協定所宣告定義域內的每一個值。編譯器會在發佈程式庫以及從其封存檔解析套用時檢查這些規則。

高階型別（higher-kinded）與生命週期型別族參數目前仍不支援。明確以協定限定的型別族套用，以及缺乏受檢證明的關聯結果精化皆會被拒絕。在協定自身宣告內部透過 `Self` 參考繼承而來的型別族目前尚未完全支援。

### 生命週期無法參數化 GAT {#lifetimes-do-not-parameterise-a-gat}

解析器會接受 `type Item<'a>`，但原始碼檢查會以 `E405` 拒絕該關聯型別族參數。它並非空參數清單，也不提供 Rust 風格的生命週期量化。若型別族的結果隨型別而變化，請改用型別參數。

## 靜態與動態分派 {#static-vs-dynamic-dispatch}

在擁有具體接收者時，泛型呼叫會保留該接收者的型別。`dyn` 物件則讓呼叫端能在執行時期於不同接收者型別之間選擇。關聯型別等式讓方法簽章在跨越該邊界時維持可見。

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` 會使用 `R` 上的約束來檢查該呼叫。在 `read_dynamic` 中，呼叫端知道 `read()` 會傳回 `Int`，而物件會選擇對應的實作方法。`Item = Bool` 的實作無法傳遞給這兩個函式中的任何一個。

當方法傳回 `Self.Item` 時，請在物件上明確繫結 `Item`。當結果在元組（tuple）或其他型別內部包含該投影時亦同。關聯型別預設值會為實作者提供一個選項，實作者可加以覆寫。傳回接收者型別 `Self` 本身的方法則需要具體接收者。

物件參考在泛型呼叫處會保留其所宣告的協定證據。型別為 `&dyn Reading<Item = Int>` 的接收者亦可傳遞給 `read_static`。該證據包含定義協定、其精確的關聯等式，以及帶有各自宣告引數的繼承約束。編譯器在載入已編譯的程式庫時會保留這些要求。

物件標註中的位置式協定引數（例如 `dyn Policy<Int>`）目前會產生 `E405`。具名的關聯型別等式（例如 `dyn Reading<Item = Int>`）則描述了受支援的關聯型別契約。

當透過已宣告的 `Deref` 實作或別名解析接收者時，VBC 降階會保留完整的協定套用。物件隱藏的 `Self` 仍僅限於該物件的作用域內；它無法成為呼叫端的泛型參數。上述前端限制依然適用。一般的存在型別展開（existential opening）與任意關聯型別結果需要各自獨立且受支援的宣告見證。

擁有動態酬載需要具體的執行時期資源描述子。解譯器會以 `generic ownership requires a resolved declaration witness` 拒絕缺失或未解析的宣告見證。協定約束描述的是可用的操作；它們不會確立配置佈局或解構計畫。外層載體必須保留其自身所宣告的資源契約。借用物件的方法呼叫（包含傳回已繫結關聯型別的方法）會透過 VBC 執行，並在序列化後保留其契約。

具備所有權的 `Heap<dyn P>` 會保留 `Heap.new` 所使用的具體型別。當擁有者離開作用域時，解譯器與原生程式碼會為該具體值執行解構子（包含其擁有的欄位）。將該堆積傳遞給另一個函式會轉移同一個擁有者。

### 可變動態參考 {#mutable-dynamic-references}

直接的可變動態參考支援以 `&mut self` 宣告的方法。所選定的實作會操作具體接收者的儲存空間。像 `fn measure(&mut self, q: &Quota) -> Int64` 這樣的方法可以更新接收者，並從每次呼叫提供的記錄中讀取 `q.amount`。可變物件參考也可以轉發給泛型 `&mut T` 參數，只要該參數的約束宣告了所呼叫的方法即可。

指向名義容器（nominal containers）的可變參考會保留其精確的型別引數。對於記錄 `type Carrier<T> is { value: T };`，`&mut Carrier<Counter>` 無法成為 `&mut Carrier<dyn Reading<Item = Int>>`。這樣的參考將允許以不同的實作替換所儲存的 `Counter`。別名、顯式轉型與函式值轉換皆會保留此規則。此規則適用於受管理（managed）、受檢（checked）與不安全（unsafe）參考層級。

透過型別抹除參考（erased reference）進行的整體值複製（whole-value copying）目前仍有未解決的儲存檢查限制。執行 `*destination = *source` 指派的泛型函式可能會接受各自獨立抹除、但具體型別不同的接收者。方法分派檢查與容器不變性（invariance）並未確立該操作的正確性。透過參考複製或替換整個值時，請保留具體的被指涉型別（pointee type）。

## 否定約束 {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

讀作「`T` 必須是 `Send`，但**不得**是 `Sync`。」適用於每個執行緒單一擁有者的 API。

## 上下文協定 {#context-protocols}

協定可以宣告為上下文（context）：

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

上下文協定既可以由函式**要求**（`using [Logger]`），也可以由作為記錄器後端的型別**實作**。請參閱 **[上下文系統](/zh-tw/docs/language/context-system)**。

## 相干性（孤兒規則） {#coherence-orphan-rule}

實作 `implement P for T` 唯有在滿足以下條件之一時才具備相干性：
- 提供該實作的 cog 定義了協定 `P`，或
- 提供該實作的 cog 定義了型別 `T`。

若兩個 cog 同時提供 `implement P for T`，會使下游呼叫產生歧義，而這正是該規則旨在防止的情況。

在預設的 `strict` 模式下，針對同一具體型別但未標註 `@specialize` 的重疊實作會以 `error<E405>` 被拒絕。未重疊的孤兒實作目前會發出 `[coherence]` 警告，指出所涉及的 cog 並建議使用 newtype 包裝：

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

請將孤兒規則視為嚴格強制執行來撰寫程式碼——newtype 包裝才是可移植的形式。

## 標記協定 {#marker-protocols}

不帶任何方法、用於向型別檢查器傳達某項事實的協定。摘自 `core/base/protocols.vr`：

```verum
type Send  is protocol {};                  // safe to move across threads
type Sync  is protocol {};                  // safe to share across threads
type Copy  is protocol extends Clone {};    // trivial copy semantics
type Sized is protocol {};                  // statically sized
type Unpin is protocol {};                  // can be moved while pinned
```

編譯器會在可證明的情況下自動推導這些協定；你也可以使用 `!Send`、`!Sync` 等明確退出。
