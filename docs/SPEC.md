# 検索条件テストケース生成ツール 仕様書

最終更新: 2026-11-28

---

## 1. 目的

自社システムの検索画面に対して、検索条件の組み合わせを網羅的にテストするための条件一覧を生成する。

- 検索条件を「固定」「すべて」「範囲」「個別選択」「順列／組合せ」で指定する
- 指定内容から、検索条件の全組み合わせ（直積）またはペアワイズのケース一覧を生成する
- 生成結果を画面で確認し、CSVとして出力する
- 検索そのものの実行は行わない（条件生成のみ）

### 対象外

- 自社システムへの検索リクエスト送信
- 検索結果の検証
- テスト自動実行

---

## 2. システム構成

| 項目 | 内容 |
|---|---|
| フレームワーク | Next.js（App Router） |
| 言語 | JavaScript + JSDoc（TypeScriptファイルは使用しない） |
| 型定義 | `src/types.js` に `@typedef` を集約。`jsconfig.json` の `checkJs` でエディタ補助 |
| UI | Bootstrap 5 |
| 設定取得 | 同じSQL Serverの設定用テーブルから直接読み込む（YAMLは使用しない） |
| DB接続 | `mssql`（SQL Server） |
| テスト | Vitest |
| 実行形態 | ローカル起動（`npm run dev` / `npm run build` + `npm start`） |

DBへ接続するのは以下のみ。

- 設定用テーブルからの設定読み込み
- ドロップダウン／複数選択の選択肢取得SQLの実行

検索対象のSQLは実行しない。

---

## 3. 用語

| 用語 | 意味 |
|---|---|
| 項目（field） | 設定用テーブルの1行。条件項目またはラベル項目 |
| パラメータ項目 | `is_parameter = true`。対象SQLへ渡す値。CSV出力対象 |
| ラベル項目 | `is_parameter = false`。画面表示専用。CSV出力対象外 |
| グループ（dimension） | テストの選択単位。共有ドロップダウンの項目群、または単一の非ドロップダウン項目 |
| 複合キー | グループ内のパラメータ項目の値の組。選択肢の識別に使用 |
| 条件ケース（row） | 全項目に1つずつ値を割り当てた1行 |
| 直積 | 各ディメンションの候補値の全組み合わせ |
| ペアワイズ | 任意の2ディメンション間の値の組み合わせを網羅するケース集合 |

---

## 4. 設定の読み込み

### 4.1 SQLファイル

設定取得SQLは1ファイルにまとめ、**2つの結果セット（recordset）**で受け取る。

```text
config/sql/load-config.sql
```

- サンプルは `config/sql/load-config.example.sql`。コピーして `config/sql/load-config.sql` を作成する（`.env.example` と同じ扱い）
- `config/sql/load-config.sql` は `.gitignore` 対象（ローカル用の実ファイル）
- 環境変数 `CONFIG_SQL_PATH` で変更可能
- 1つ目の結果セット: 検索条件項目
- 2つ目の結果セット: ドロップダウン設定
- 設定は初回アクセス時に読み込み、メモリにキャッシュする
- 設定SQLファイルのmtimeが変わった場合は、次回読み込み時に再実行する
- 更新検知（TTL・バージョン監視）は行わない
- 画面の「設定を再読込」ボタン、または `POST /api/config/reload` で即時再読み込みする
- 設定SQLは読み取り専用SELECTのみ許可する（設定SQL専用の検証で複数ステートメントを許可）

### 4.2 既定値

設定DBからは取得せず、アプリ側の既定値・環境変数を使用する。

| キー | 既定値 | 環境変数 |
|---|---|---|
| `dateFormat` | `yyyy/MM/dd` | - |
| `minDate` | `2000/01/01` | - |
| `maxDate` | `3000/01/01` | - |
| `emptyLabel` | `(未選択)` | - |
| `maxCases` | `100000` | `MAX_CASES` |
| `multiSelectEmpty` | `empty` | `MULTI_SELECT_EMPTY` |

---

## 5. 設定取得SQLの結果セット

### 5.1 1つ目の結果セット: 検索条件項目

1行 = 1項目。パラメータ項目とラベル項目の両方を含める。

| 列名 | 必須 | 内容 |
|---|---|---|
| `field_id` | ○ | 項目ID。パラメータ項目の場合は対象SQLのパラメータ名（`@HINBAN` の `HINBAN`）を兼ねる |
| `label` | ○ | 画面表示名 |
| `is_parameter` | ○ | `Y` / `1` = パラメータ項目、`NULL` / `0` = ラベル項目 |
| `display_order` | ○ | 表示順 |
| `field_type` | ○ | `checkbox` / `calendar` / `radio` / `dropdown` / `multiSelect` |
| `data_type` | ○ | `varchar` / `date` / `decimal` |
| `dropdown_id` | - | `dropdown` / `multiSelect` のとき必須 |
| `option_labels` | - | ラジオ／チェックボックスのラベル。カンマ区切り |
| `nullable` | - | NULL許容。既定0 |

#### 型の正規化

- `field_type`
  - `radio(3)` のような形式も受け付ける（`radio` として扱う）
  - `multi` / `multiSelect` は `multiSelect`
- `data_type`
  - `string` / `varchar` → `varchar`
  - `date` / `datetime` → `date`
  - `int` / `decimal` / `numeric` → `decimal`

#### ラジオ・チェックボックス

- ラジオ
  - `option_labels` を左から順に `'0'`, `'1'`, `'2'` … の表示名として使う
  - テスト対象SQLへ渡る値は `'0'`, `'1'`, `'2'`
  - 2〜4択を検証
- チェックボックス
  - テスト対象SQLへ渡る値は `'Y'` または `NULL`
  - `option_labels` は画面表示専用

### 5.2 2つ目の結果セット: ドロップダウン設定

1行 = 1ドロップダウン。

| 列名 | 必須 | 内容 |
|---|---|---|
| `dropdown_id` | ○ | ドロップダウンID。一意 |
| `dropdown_name` | - | 表示用の名前 |
| `option_sql` | ○ | 選択肢取得SQL |
| `arg_field_ids` | - | 引数になる条件項目ID。カンマ区切り |

#### `option_sql` の要件

- グループ内の**全項目（パラメータ＋ラベル）**と同名の列を返す
- 列順は自由。列名で値を取得する
- 値列 = パラメータ項目の列
- ラベル列 = ラベル項目の列
- 余分な列は無視する
- `label` という特別な列名は存在しない

```sql
-- D_KOUJYO: パラメータ KOUJYO_CD / ラベル KOUJYO
SELECT KOUJYO_CD, KOUJYO FROM M_KOUJYO

-- D_HKN_ALL: パラメータ KOUJYO_CD, HKN_CD / ラベル KOUJYO, HKN
SELECT H.KOUJYO_CD, KOUJYO, HKN_CD, HKN
FROM M_HKN H
JOIN M_KOUJYO K ON K.KOUJYO_CD = H.KOUJYO_CD
```

#### `arg_field_ids`

- カンマ区切りで複数指定可能（例: `KOUJYO_CD,HINBAN`）
- 各IDは**そのままSQLの `@パラメータ名`**になる
- 参照先はパラメータ項目であること
- グループ自身の項目を引数にすることはできない（自己依存エラー）
- 引数型は親項目の種類・`data_type` から決定
  - `calendar` → `date`
  - `multiSelect` → `varchar`
  - `checkbox` / `radio` → `varchar`
  - `dropdown` → 親の `data_type`（`varchar` / `decimal` / `date`）

---

## 6. グループ化と複合キー

### 6.1 グループ化

- `field_type` が `dropdown` / `multiSelect` の項目は、`dropdown_id` でグループ化する
- 同じ `dropdown_id` の項目は、すべて同じ `field_type` であること
- グループには少なくとも1つのパラメータ項目が必要
- グループ内の項目は `is_parameter` でパラメータ項目とラベル項目に分ける
- `calendar` / `checkbox` / `radio` は単一項目のディメンション
- `calendar` / `checkbox` / `radio` に `dropdown_id` が付いていたら設定エラー
- ラベル項目は `dropdown` / `multiSelect` のグループにのみ存在できる

### 6.2 複合キー

- グループ内の**パラメータ項目だけ**で複合キーを作る
- ラベル項目はキーに含めない
- キーの正規化順序は `field_id` の昇順（大文字小文字を無視）
- SQLの列順・表示順には依存しない
- キーはJSON文字列として保持する

```text
パラメータ: KOUJYO_CD, HKN_CD
キー: [["HKN_CD","01"],["KOUJYO_CD","A"]]
```

### 6.3 ラベル

- グループ内のラベル項目の `field_id` と `option_sql` の列名が一致する列をラベル値として使う
- ラベル項目が複数ある場合は、表示順に ` / ` で連結
- ラベル項目がない場合は、パラメータ項目の値を表示用に使う
- ラベルは画面表示専用。CSVには含めない

### 6.4 nullable

- グループ内の**パラメータ項目同士**の `nullable` が一致すること
- 一致しない場合は設定エラー
- ラベル項目の `nullable` は無視
- グループの `nullable` はパラメータ項目の共通値
- `dropdown` グループで `nullable = true` の場合、全項目をNULLにする候補を追加
- `multiSelect` グループは `includeEmpty` で空選択を制御

---

## 7. 実行時の条件指定

### 7.1 リクエスト形式

`specs` は**ディメンションID**をキーにしたオブジェクト。

| ディメンション | ID |
|---|---|
| 非ドロップダウン項目 | `field_id` |
| 共有ドロップダウン | `dd:<dropdown_id>` |

```json
{
  "ST_BI": { "mode": "range", "range": { "from": "2026/11/01", "to": "2026/11/30", "repeat": { "unit": "day", "interval": 1 } } },
  "dd:D_KOUJYO": { "mode": "all" },
  "dd:D_HKN": { "mode": "all", "includeNull": true },
  "CHK": { "mode": "all" }
}
```

### 7.2 単一項目（checkbox / calendar / radio）

#### checkbox

| mode | 内容 |
|---|---|
| `all` | `'Y'` と `NULL` の両方 |
| `selected` | `values` に `'Y'` を含めるか、`includeNull: true` |

#### calendar

| mode | 内容 |
|---|---|
| `fixed` | `date` の1日 |
| `range` | `from`〜`to` を `repeat` に従って列挙 |

`repeat`:

```json
{ "unit": "day",   "interval": 1 }
{ "unit": "week",  "interval": 1, "weekday": 1 }
{ "unit": "month", "interval": 1, "day": 1, "invalidDay": "skip" }
```

- 範囲は開始・終了を含む
- 週の起点は日曜
- 月の起点は `from` の月
- 存在しない日（29〜31日）は既定でスキップ。`endOfMonth` で月末に丸め
- 日付は `2000/01/01`〜`3000/01/01`

#### radio

| mode | 内容 |
|---|---|
| `all` | 全選択肢 |
| `selected` | `values` の値＋ `includeNull` |

### 7.3 ドロップダウングループ

```json
{
  "mode": "all",
  "includeNull": false
}
```

```json
{
  "mode": "selected",
  "values": ["[[\"HKN_CD\",\"01\"],[\"KOUJYO_CD\",\"A\"]]"],
  "includeNull": false
}
```

- `values` は複合キー文字列
- `includeNull` はグループの `nullable` が true のときのみ有効

### 7.4 複数選択グループ

```json
{
  "mode": "multi",
  "multi": {
    "items": "all",
    "sizeMode": "range",
    "sizeMin": 2,
    "sizeMax": 3,
    "order": "permutation",
    "includeEmpty": false
  }
}
```

| キー | 説明 |
|---|---|
| `items` | `"all"` または複合キーの配列 |
| `sizeMode` | `"all"`（1〜n個）または `"range"`（`sizeMin`〜`sizeMax` 個） |
| `sizeMin` | `sizeMode: "range"` のときの選択数の下限（1以上） |
| `sizeMax` | `sizeMode: "range"` のときの選択数の上限（`sizeMin` 以上） |
| `order` | `"permutation"`（順序を区別）または `"combination"`（順序を無視） |
| `includeEmpty` | 空選択を含めるか |

- `sizeMode: "range"` で `sizeMax` が対象行数 `n` を超える場合は、`n` 個までに丸める
- `sizeMin` が対象行数 `n` を超える場合はエラー
- 対象行が0件の場合、`includeEmpty: true` のときのみ空選択の候補を作る
- 選択対象は「行」の集合。項目数は件数に掛けない
- 各パラメータ項目の値は、選択行の同じ列を選択順にカンマ結合
- ラベル項目も同じ行から取得し、画面表示用にカンマ結合
- パラメータ項目の値にカンマが含まれる場合はエラー（複数選択グループのみ）

```text
グループ項目: HINBAN（パラメータ）, HINMEI（ラベル）
選択行: (H001, 部品1), (H002, 部品2)
→ HINBAN = 'H001,H002'
   HINMEI = '部品1,部品2'
```

---

## 8. 依存関係と条件付きドロップダウン

### 8.1 展開順序

- `arg_field_ids` を辺とする依存グラフを構築する
- 依存は**ディメンション単位**で解決する
- トポロジカルソートした順にディメンションを展開する
- 循環参照は設定エラー
- グループ自身の項目を引数にすることはできない

### 8.2 親がNULLの場合

- 特別扱いせず、NULLをパラメータとして子SQLを常に実行する
- 子SQLが0行を返すことは想定内
- 子が0行の場合:
  - 子グループが `nullable` でNULLを含める指定、または複数選択で `includeEmpty: true` の場合、空の候補を1件として条件を生成する
  - それ以外の場合、その親値では条件を生成せず、警告に表示する

### 8.3 複数選択を親にした場合

例: `HINBAN` が `KOUJYO_CD` に依存する場合

```text
HINBAN = 'HIN001,HIN002'
  → 子SQLに @HINBAN = 'HIN001,HIN002' を渡す
  → SQL側は STRING_SPLIT(@HINBAN, ',') で分解する
```

- 選択順を含めた文字列をそのまま渡す
- 引数型は `varchar`

### 8.4 条件付き版と一発版

同じ条件項目でも、設定DBの `dropdown_id` によって挙動が変わる。

#### 条件付き版

```text
工場:     D_KOUJYO  （パラメータ: KOUJYO_CD、ラベル: KOUJYO）
保管場所: D_HKN     （パラメータ: HKN_CD、ラベル: HKN、引数: KOUJYO_CD）
```

- 別ディメンション
- 件数 = 工場の選択肢数 × 工場ごとの保管場所数

#### 一発版

```text
工場＋保管場所: D_HKN_ALL
  パラメータ: KOUJYO_CD, HKN_CD
  ラベル    : KOUJYO, HKN
  引数      : なし
```

- 1ディメンション
- 件数 = 選択肢行数
- 1操作で両方の値が同じ行から設定される

### 8.5 初期値セット

- 工場選択時に保管場所の初期値がセットされるようなUI挙動は、テストケース列挙では考慮しない
- 初期値は、保管場所ドロップダウンの選択肢の1つとして自然にカバーされる
- 「初期値のまま」と「同じ値を明示的に選び直した」は同一テストケースとみなす

---

## 9. 組み合わせ生成

### 9.1 直積（full）

- トポロジカル順に各ディメンションの候補値を再帰的に展開する
- グループは1ディメンションとして扱い、グループ内の全項目を同時に設定する
- 生成順は決定的（表示順、選択肢のSQL順、値の昇順、順列は辞書順）

### 9.2 ペアワイズ（pairwise）

- 任意の2ディメンション間の値の組み合わせを網羅する
- グループ内の項目同士は独立に変化しないため、ペアワイズの対象にしない
- 実装:
  1. 直積の全ケースを列挙する（スキャン上限まで）
  2. 各ケースが持つ2ディメンション間の値ペアを計算する
  3. 未カバーのペアを1つ以上含むケースを採用する
  4. 逆順に冗長ケースを削除する
- スキャン上限（既定300,000件）を超える場合はエラー
- 複数選択内の順列は削減対象外

### 9.3 件数上限

- 直積・CSV出力: `maxCases`（既定100,000件）
- ペアワイズ: スキャン上限（既定300,000件）と `maxCases`

---

## 10. 件数計算

- ディメンション単位で候補数を掛け合わせる
- 条件付きディメンションは、親の割り当てごとに再帰集計する
- 件数は `BigInt`
- 同じ親条件に対する部分木はメモ化する

### 複数選択グループ

対象行数を `n`、選択数を `k`、範囲を `kmin..kmax` とする。

- 順列: `Σ P(n,k)`
- 組合せ: `Σ C(n,k)`
- 空選択を含める場合は `+1`

例:

| 条件 | 件数 |
|---|---|
| n=3, k=1..3, 順列 | 15 |
| n=3, k=1..3, 組合せ | 7 |
| n=10, k=1..10, 順列 | 9,864,100 |

- グループ内の項目数は件数に掛けない

---

## 11. API仕様

すべてNode.jsランタイム。`Content-Type: application/json`。

### 11.1 GET /api/fields

設定のメタ情報を返す。SQLと接続情報は返さない。

```json
{
  "version": 1,
  "defaults": { ... },
  "fields": [
    {
      "id": "KOUJYO_CD",
      "label": "工場CD",
      "isParameter": true,
      "displayOrder": 3,
      "dataType": "varchar",
      "type": "dropdown",
      "dropdownId": "D_KOUJYO",
      "nullable": false
    }
  ],
  "dimensions": [
    {
      "id": "dd:D_KOUJYO",
      "kind": "dropdownGroup",
      "type": "dropdown",
      "label": "工場",
      "dropdownId": "D_KOUJYO",
      "fieldIds": ["KOUJYO_CD", "KOUJYO"],
      "parameterFieldIds": ["KOUJYO_CD"],
      "labelFieldIds": ["KOUJYO"],
      "nullable": false,
      "hasArgs": false,
      "args": []
    }
  ]
}
```

### 11.2 POST /api/options

選択肢を取得する。

```json
{
  "dimensionId": "dd:D_HKN_ALL",
  "specs": { ... },
  "parents": { "KOUJYO_CD": "A" },
  "refresh": false
}
```

- `parents` を指定した場合、その親値でSQLを実行
- 省略した場合、現在の `specs` から親ディメンションの候補を列挙し、全組み合わせの選択肢をunion
- 親の組み合わせ数が上限（既定1,000）を超える場合は `truncated: true`

レスポンス:

```json
{
  "options": [
    {
      "value": "[[\"HKN_CD\",\"01\"],[\"KOUJYO_CD\",\"A\"]]",
      "label": "A工場 / 棚1",
      "values": { "KOUJYO_CD": "A", "HKN_CD": "01", "KOUJYO": "A工場", "HKN": "棚1" }
    }
  ],
  "comboCount": 1,
  "truncated": false,
  "warnings": []
}
```

### 11.3 POST /api/estimate

```json
{ "specs": { ... }, "mode": "full" }
```

```json
{
  "mode": "full",
  "total": 19500,
  "fullTotal": 19500,
  "pairwiseComputed": false,
  "maxCases": 100000,
  "sampleRows": [ ... ],
  "dimensionSummaries": [
    {
      "id": "dd:D_KOUJYO",
      "label": "工場",
      "dependent": false,
      "count": 10,
      "fieldIds": ["KOUJYO_CD", "KOUJYO"],
      "parameterFieldIds": ["KOUJYO_CD"],
      "labelFieldIds": ["KOUJYO"]
    }
  ],
  "warnings": []
}
```

### 11.4 POST /api/generate

```json
{ "specs": { ... }, "mode": "full", "offset": 0, "limit": 200 }
```

- 結果行の `values` は全項目（パラメータ＋ラベル）
- `limit` は1〜500

### 11.5 POST /api/export

CSVをストリーミング出力する。

```json
{ "specs": { ... }, "mode": "full", "header": "param" }
```

- CSVは**パラメータ項目のみ**
- `header` は `param`（既定）または `label`

### 11.6 POST /api/config/reload

設定キャッシュを破棄し、設定SQLを再実行する。

---

## 12. CSV仕様

- UTF-8（BOM付き）
- 改行: CRLF
- 1行目: `caseId` + パラメータ項目の `field_id`（または表示名）
- `caseId`: `TC000001` 形式
- NULL・空選択: 空セル
- 複数選択のパラメータ項目: 選択順を保持したカンマ区切り文字列
- ラベル項目はCSVに含めない
- カンマ・ダブルクォート・改行を含む値は RFC 4180 に従ってクォートする

```csv
caseId,KOUJYO_CD,HKN_CD
TC000001,A,01
TC000002,A,02
TC000003,A,
```

---

## 13. 画面仕様

### 13.1 構成

1. ヘッダー（設定再読込ボタン）
2. ディメンション設定カード
3. 組み合わせ方式（直積 / ペアワイズ）
4. 見積もり・生成・CSVダウンロード
5. 見積もり結果（件数、内訳、警告、サンプル）
6. 結果テーブル（全項目、ページング）

### 13.2 ディメンションカード

| 種類 | 表示 |
|---|---|
| checkbox | 「すべて」または「個別（'Y' / NULL）」 |
| calendar | 「固定日」または「範囲」＋繰り返し |
| radio | 「すべて」または「個別」＋NULLを含める |
| dropdown グループ | 1枚のカードにまとめる。パラメータ項目・ラベル項目を表示 |
| multiSelect グループ | 1枚のカードにまとめる。対象行、選択数（下限〜上限）、順序、空選択 |

共有ドロップダウンのカード例:

```text
工場＋保管場所（共有ドロップダウン / 2項目）
  パラメータ: KOUJYO_CD, HKN_CD
  表示用    : KOUJYO, HKN

  ( ) すべて
  ( ) 個別に指定
      [ ] A工場 / 棚1
      [ ] B工場 / 棚2
```

- 選択肢の表示はラベル項目の値
- 複数ラベルは ` / ` で連結
- ラベル項目がない場合はパラメータ項目の値を表示
- 条件付き項目は「親条件ごとに選択肢が変わる」旨を表示

### 13.3 結果テーブル

- 全項目（パラメータ＋ラベル）を表示
- ラベル項目のヘッダーに「表示用」バッジ
- 複数選択のパラメータ項目はカンマ区切りの値を表示
- ページング（先頭200件ずつ）

### 13.4 エラー表示

- 設定DB接続エラー: 再試行ボタン
- 設定SQLの結果セット不足・必須列不足: 詳細表示
- 設定検証エラー: 項目ID・理由付き
- 件数超過: 上限値と絞り込みの案内
- 選択肢SQLエラー: 項目・欠落列を表示

---

## 14. セキュリティ・制約

- DBユーザーは**読み取り専用**
- 設定SQL・選択肢SQLは信頼済みの設定DB由来のみ実行
- 実行時の値はすべて `req.input` でパラメータ化
- 設定SQLは `SELECT` / `WITH` のみ（複数ステートメントは設定SQL専用の検証）
- 選択肢SQLは単一の `SELECT` / `WITH` のみ
- 選択肢取得のタイムアウト（既定30秒）と最大行数（既定10,000行）
- 1リクエストあたりの選択肢クエリ数の上限（既定5,000回）
- 生成上限（既定100,000件）、ペアワイズスキャン上限（既定300,000件）
- 接続情報は `.env.local` に置き、リポジトリにコミットしない

### 既知の制約

- ペアワイズは直積をスキャンする方式のため、直積がスキャン上限を超える場合は利用できない
- 複数選択内の順列はペアワイズでは削減されない
- 複数選択のパラメータ値にカンマを含めることはできない
- カレンダーを子SQLの引数にする場合、型は `date` 固定
- 1つの条件項目が複数のドロップダウンに同時に属することはできない（設定DBの `dropdown_id` で1つに決まる）
- 初期値セットはテストケース列挙では考慮しない

---

## 15. ディレクトリ構成

```text
jokenMaker/
├─ config/
│  └─ sql/
│     ├─ load-config.example.sql  サンプル（コピーして load-config.sql を作成）
│     └─ load-config.sql          実ファイル（gitignore対象）
├─ docs/
│  └─ SPEC.md
├─ src/
│  ├─ types.js
│  ├─ app/
│  │  ├─ layout.js
│  │  ├─ page.js
│  │  ├─ globals.css
│  │  └─ api/
│  │     ├─ fields/route.js
│  │     ├─ options/route.js
│  │     ├─ estimate/route.js
│  │     ├─ generate/route.js
│  │     ├─ export/route.js
│  │     └─ config/reload/route.js
│  ├─ components/
│  │  ├─ App.jsx
│  │  ├─ DimensionCard.jsx
│  │  ├─ CalendarSpecEditor.jsx
│  │  ├─ MultiSelectSpecEditor.jsx
│  │  ├─ ResultTable.jsx
│  │  └─ CountSummary.jsx
│  ├─ lib/
│  │  ├─ config/
│  │  │  ├─ build.js
│  │  │  ├─ load.js
│  │  │  ├─ sql.js
│  │  │  └─ sanitize.js
│  │  ├─ db/
│  │  │  ├─ pool.js
│  │  │  ├─ select.js
│  │  │  └─ optionCache.js
│  │  ├─ enumerate/
│  │  │  ├─ date.js
│  │  │  ├─ multi.js
│  │  │  ├─ plan.js
│  │  │  ├─ specs.js
│  │  │  ├─ resolve.js
│  │  │  ├─ count.js
│  │  │  └─ pairwise.js
│  │  ├─ csv/
│  │  │  └─ serialize.js
│  │  └─ api/
│  │     ├─ context.js
│  │     ├─ errors.js
│  │     ├─ handler.js
│  │     ├─ limits.js
│  │     ├─ pairwiseCache.js
│  │     └─ serialize.js
│  └─ test/
│     ├─ config.test.js
│     ├─ date.test.js
│     ├─ multi.test.js
│     ├─ resolve.test.js
│     ├─ pairwise.test.js
│     └─ csv.test.js
├─ .env.example
├─ jsconfig.json
├─ next.config.mjs
├─ package.json
├─ vitest.config.js
└─ README.md
```

---

## 16. 起動・設定

### 16.1 環境変数

```env
# 設定SQL（実ファイルは load-config.example.sql をコピーして作成）
CONFIG_SQL_PATH=config/sql/load-config.sql

# 生成上限
MAX_CASES=100000
PAIRWISE_SCAN_LIMIT=300000

# SQL Server（読み取り専用ユーザー）
DB_SERVER=localhost
DB_PORT=1433
DB_DATABASE=TESTDB
DB_USER=readonly_user
DB_PASSWORD=change_me
DB_ENCRYPT=true
DB_TRUST_SERVER_CERTIFICATE=true
DB_REQUEST_TIMEOUT=30000
DB_CONNECT_TIMEOUT=15000
DB_POOL_MAX=5

# 選択肢取得
MAX_OPTION_ROWS=10000
MAX_OPTION_UNION_ROWS=20000
MAX_OPTION_QUERIES=5000
MAX_PARENT_COMBOS=1000
OPTION_CACHE_TTL_MS=300000
OPTION_CACHE_MAX=1000

# 件数計算・ペアワイズ
MAX_COUNT_ITERATE=1000000
PAIRWISE_CACHE_TTL_MS=300000
PAIRWISE_CACHE_MAX=20
PAIRWISE_CACHE_MAX_ROWS=50000

# 複数選択の空選択
MULTI_SELECT_EMPTY=empty
```

### 16.2 コマンド

```bash
npm install
npm run dev
npm test
npm run build
npm start
```

---

## 17. テスト方針

### 単体テスト

- 設定DB行→内部設定のマッピング
  - パラメータ／ラベル項目
  - 共有ドロップダウンのグループ化
  - 複合キー
  - 型の正規化
  - radio のラベル採番
  - 自己依存・循環・型不一致・必須項目不足
- 日付（日／週／月、月末、うるう年、存在しない日）
- 複数選択（順列・組合せ・件数・カンマ）
- 共有ドロップダウン
  - 2項目でも件数が2乗にならない
  - 複数選択で各項目がカンマ結合される
  - 複合キーが列順に依存しない
- 条件付き項目・親NULL
- ペアワイズ（ディメンション単位の網羅）
- CSV（パラメータのみ、クォート、BOM）

### 手動確認

- 設定DBから設定を読み込む
- 「設定を再読込」で変更が反映される
- 共有ドロップダウンの1カード表示
- 結果テーブルにラベル項目が表示される
- CSVにラベル項目が含まれない

---

## 18. 変更履歴

| 日付 | 内容 |
|---|---|
| 2026-11-27 | 初版作成 |
| 2026-11-28 | 設定DB直読み、共有ドロップダウン、パラメータ／ラベル項目、複合キーに対応 |
