# 検索条件テストケース生成ツール 仕様書

最終更新: 2026-11-27

---

## 1. 目的

自社システムの検索画面に対して、検索条件の組み合わせを網羅的にテストするための条件一覧を生成する。

- 検索条件を項目ごとに「固定」「すべて」「範囲」「個別選択」「順列／組合せ」で指定する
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
| UI | Bootstrap 5（Tailwindは使用しない） |
| 設定ファイル | YAML |
| DB接続 | `mssql`（SQL Server） |
| 入力検証 | Zod |
| テスト | Vitest |
| 実行形態 | ローカル起動（`npm run dev` / `npm run build` + `npm start`） |

DBへ接続するのは、ドロップダウン／複数選択の選択肢取得SQLの実行時のみ。検索対象のSQLは実行しない。

---

## 3. 用語

| 用語 | 意味 |
|---|---|
| 項目（field） | 検索条件の入力欄1つ。日付、工場、品番など |
| 候補値（candidate） | ある項目が取り得る値。NULLや空選択を含む |
| 条件ケース（row / case） | 全項目に1つずつ値を割り当てた1行 |
| 直積 | 各項目の候補値の全組み合わせ |
| ペアワイズ | 任意の2項目間の値の組み合わせを網羅する最小限のケース集合 |
| 親項目 | 条件付きドロップダウンの引数供給元の項目 |
| 子項目 | 引数を持つ条件付きドロップダウン／複数選択 |

---

## 4. 設定ファイル仕様

### 4.1 配置

- 既定パス: `config/search-fields.yaml`
- 環境変数 `CONFIG_PATH` で変更可能
- サーバー起動中にファイルが更新された場合は、mtimeを検知して再読み込みする

### 4.2 全体構造

```yaml
version: 1

defaults:
  dateFormat: "yyyy/MM/dd"
  minDate: "2000/01/01"
  maxDate: "3000/01/01"
  emptyLabel: "(未選択)"
  maxCases: 100000
  multiSelectEmpty: "empty"   # "empty" | "null"

fields:
  - id: ...
    label: ...
    param: ...
    type: ...
```

| キー | 必須 | 説明 |
|---|---|---|
| `version` | ○ | 設定フォーマットのバージョン。現在は `1` |
| `defaults.dateFormat` | ○ | 日付表示形式。`yyyy/MM/dd` 固定 |
| `defaults.minDate` | ○ | カレンダーの最小日 |
| `defaults.maxDate` | ○ | カレンダーの最大日 |
| `defaults.emptyLabel` | ○ | 画面・CSVで未選択を表す表示名 |
| `defaults.maxCases` | ○ | 生成ケース数の上限（既定10万件） |
| `defaults.multiSelectEmpty` | - | 複数選択の空選択の扱い。`empty`（空文字列）または `null`。既定 `empty` |

### 4.3 項目共通プロパティ

| キー | 必須 | 説明 |
|---|---|---|
| `id` | ○ | 内部ID。英数字・アンダースコア。設定内で一意 |
| `label` | ○ | 画面表示名 |
| `param` | ○ | テスト対象システムへ渡すパラメータ名。CSVヘッダーに使用。一意 |
| `type` | ○ | `checkbox` / `calendar` / `radio` / `dropdown` / `multiSelect` |
| `nullable` | - | NULL（未選択）を候補に含められるか。既定 `false`。`checkbox` は常にNULLを含む |
| `args` | - | 条件付きドロップダウンの引数定義。`dropdown` / `multiSelect` で使用可能 |

### 4.4 項目タイプ別仕様

#### checkbox

```yaml
- id: onlyActive
  label: 有効のみ
  param: onlyActive
  type: checkbox
```

- 値は `'Y'` または `NULL` の2択
- 実行時の指定で「すべて」または「個別（'Y' / NULL）」を選ぶ
- 引数に使用する場合、型は `string` 固定

#### calendar

```yaml
- id: date
  label: 日付
  param: date
  type: calendar
  nullable: false
```

- 値は `yyyy/MM/dd` 形式
- 最小 `2000/01/01`、最大 `3000/01/01`
- 実行時の指定で「固定日」または「範囲＋繰り返し」を選ぶ
- 引数に使用する場合、型は `date` 固定

#### radio

```yaml
- id: kbn
  label: 区分
  param: kbn
  type: radio
  options:
    - { value: "0", label: 通常 }
    - { value: "1", label: 特別 }
```

- 2〜4択
- `options[].value` は `'0'` から始まる連番（`'0'`, `'1'`, ...）であること
- 値は文字列として扱う
- 引数に使用する場合、型は `string` 固定

#### dropdown

```yaml
- id: factory
  label: 工場
  param: factoryCd
  type: dropdown
  sql: |
    SELECT FACTORY_CD AS value, FACTORY_NAME AS label
    FROM M_FACTORY
    WHERE DEL_FLG = '0'
    ORDER BY FACTORY_CD
```

- `sql` は必須
- SQLは `value` と `label` の2列を返すこと
- 引数を持たない場合は全行が選択肢
- 引数を持つ場合は条件付きドロップダウン
- 引数に使用する場合、型は `string` または `decimal`
- `nullable: true` の場合、NULLを候補に追加できる

#### multiSelect

```yaml
- id: part
  label: 品番
  param: HINBAN
  type: multiSelect
  args:
    - name: factoryCd
      from: factory
      type: string
  sql: |
    SELECT PART_NO AS value, PART_NAME AS label
    FROM M_PART
    WHERE FACTORY_CD = @factoryCd
      AND DEL_FLG = '0'
    ORDER BY PART_NO
```

- `sql` は必須。`value` と `label` の2列を返す
- 選択された値は**カンマ区切りの1文字列**として扱う（例: `HIN001,HIN002`）
- 選択順を保持する
- 引数を持つ場合、親の値をそのまま1つの `string` パラメータとして渡す
- 引数に使用する場合、型は `string` 固定
- 選択肢の `value` にカンマが含まれる場合は設定エラー（カンマ区切り形式で表現できないため）

### 4.5 引数定義（args）

```yaml
args:
  - name: factoryCd
    from: factory
    type: string
```

| キー | 必須 | 説明 |
|---|---|---|
| `name` | ○ | SQL内のパラメータ名（`@factoryCd` の `factoryCd`）。英数字・アンダースコア。項目内で一意 |
| `from` | ○ | 値を供給する項目の `id` |
| `type` | - | `string` / `decimal` / `date`。既定は親項目の種類に応じた値 |

#### 引数型の制約

| 親項目の種類 | 指定可能な型 | 既定 |
|---|---|---|
| checkbox | `string` のみ | `string` |
| radio | `string` のみ | `string` |
| multiSelect | `string` のみ | `string` |
| calendar | `date` のみ | `date` |
| dropdown | `string` / `decimal` | `string` |

- 上記以外の組み合わせは設定エラー
- `decimal` は `decimal(25,10)` 固定
- `date` は `yyyy/MM/dd` を検証し、`yyyy-MM-dd` に正規化して `sql.Date` でバインド
- NULLは全型でSQL NULLとしてバインド
- 複数選択の親は、カンマ区切り文字列をそのまま `string` でバインドする

### 4.6 設定検証

読み込み時に以下を検証し、違反があれば項目名・該当箇所付きでエラーを返す。

- `id` / `param` の一意性
- ラジオの選択肢数（2〜4）と値の連番
- `args[].name` の一意性
- `args[].from` の参照先存在
- 引数型の組み合わせ
- 依存関係の循環参照
- SQLが `SELECT` または `WITH` で始まること
- SQLに更新系キーワード（`INSERT`, `UPDATE`, `DELETE`, `MERGE`, `DROP`, `ALTER`, `CREATE`, `TRUNCATE`, `EXEC`, `EXECUTE`, `GRANT`, `REVOKE`, `DENY`, `BACKUP`, `RESTORE`）が含まれないこと（簡易チェック）
- 複数選択の選択肢値にカンマが含まれないこと（実行時の選択肢取得後に検証）

---

## 5. 実行時の条件指定

### 5.1 リクエスト形式

`specs` は項目IDをキーにしたオブジェクト。

```json
{
  "date":    { "mode": "range", "range": { "from": "2026/11/01", "to": "2026/11/30", "repeat": { "unit": "day", "interval": 1 } } },
  "factory": { "mode": "all" },
  "part":    { "mode": "multi", "multi": { "items": "all", "sizeMode": "all", "order": "permutation", "includeEmpty": false } },
  "kbn":     { "mode": "selected", "values": ["0", "1"], "includeNull": false },
  "onlyActive": { "mode": "all" }
}
```

### 5.2 項目タイプ別の指定

#### checkbox

| mode | 内容 |
|---|---|
| `all` | `'Y'` と `NULL` の両方 |
| `selected` | `values` に `'Y'` を含めるか、`includeNull: true` でNULLを含める |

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

| キー | 説明 |
|---|---|
| `unit` | `day` / `week` / `month` |
| `interval` | 1以上の整数 |
| `weekday` | 0=日曜, 1=月曜, ..., 6=土曜（`week` のみ） |
| `day` | 1〜31 または `"end"`（月末）（`month` のみ） |
| `invalidDay` | `skip`（既定）または `endOfMonth`（29〜31日が存在しない月を月末に丸める） |

- 範囲は開始・終了を含む
- `from <= to` であること
- 日付は `minDate`〜`maxDate` の範囲内であること
- 週の起点は日曜
- 月の起点は `from` の月
- 生成結果が0件の場合は警告

#### radio / dropdown

| mode | 内容 |
|---|---|
| `all` | 選択肢の全値（`nullable` なら `includeNull` でNULLも追加） |
| `selected` | `values` の値（存在するもののみ）＋ `includeNull` のNULL |

#### multiSelect

```json
{
  "mode": "multi",
  "multi": {
    "items": "all",
    "sizeMode": "all",
    "order": "permutation",
    "includeEmpty": false
  }
}
```

| キー | 説明 |
|---|---|
| `items` | `"all"` または選択した値の配列。配列の場合は選択肢に存在する値のみ使用 |
| `sizeMode` | `"all"`（1〜n個）または `"fixed"`（`size` 個） |
| `size` | `sizeMode: "fixed"` のときの選択数。1以上 |
| `order` | `"permutation"`（順序を区別）または `"combination"`（順序を無視） |
| `includeEmpty` | 空選択（空文字列）を含めるか |

- 既定は `items: "all"`, `sizeMode: "all"`, `order: "permutation"`, `includeEmpty: false`
- 「全件のみ」は `sizeMode: "fixed"`, `size: n` で表現する
- 順列モードでは `HIN001,HIN002` と `HIN002,HIN001` は別ケース
- 組合せモードでは同一ケースとして1件にまとめる

---

## 6. 依存関係と条件付きドロップダウン

### 6.1 展開順序

- `args[].from` を辺とする依存グラフを構築する
- トポロジカルソートした順に項目を展開する
- 循環参照は設定エラー

### 6.2 親がNULLの場合

- 特別扱いせず、**NULLをパラメータとして子SQLを常に実行する**
- 子SQLが0行を返すことは想定内
- 子が0行の場合:
  - 子が `nullable` でNULLを含める指定、または複数選択で `includeEmpty: true` の場合、空の候補を1件として条件を生成する
  - それ以外の場合、その親値では条件を生成せず、警告に表示する

### 6.3 複数選択を親にした場合

例: `part` が `factory` に依存し、`category` が `part` に依存する場合

```text
part = 'HIN001,HIN002'
  → category の SQL に @hinbanList = 'HIN001,HIN002' を渡す
  → SQL側は STRING_SPLIT(@hinbanList, ',') で分解する
```

- 順序を含めた文字列をそのまま渡す
- 選択順が異なる場合は別のクエリとして扱う（キャッシュキーも文字列そのもの）

### 6.4 子SQLの引数バインド

| 型 | 検証 | バインド |
|---|---|---|
| `string` | 文字列 | `sql.NVarChar(sql.MAX)` |
| `decimal` | 数値形式（整数・小数） | `sql.Decimal(25, 10)`。文字列で受け渡し |
| `date` | `yyyy/MM/dd` | `yyyy-MM-dd` に正規化し `sql.Date` |

- NULLはSQL NULL
- 変換不可の値は項目名・値付きでエラー

---

## 7. 組み合わせ生成

### 7.1 直積（full）

- トポロジカル順に各項目の候補値を再帰的に展開する
- 条件付き項目は、親の割り当て値に応じて候補値を取得する
- 生成順は決定的（設定ファイルの項目順、選択肢のSQL順、値の昇順、順列は辞書順）

### 7.2 ペアワイズ（pairwise）

- 任意の2項目間の値の組み合わせを網羅するケース集合を生成する
- 実装:
  1. 直積の全ケースを列挙する（スキャン上限まで）
  2. 各ケースが持つ2項目間の値ペアを計算する
  3. 未カバーのペアを1つ以上含むケースを採用する
  4. 逆順に冗長ケースを削除する
- スキャン上限（既定300,000件）を超える場合はエラーとし、条件の絞り込みを促す
- 複数選択内の順列は削減対象外。候補数が多すぎる場合は、対象品番・選択個数・組合せモードで削減する
- ペアワイズ結果が `maxCases` を超える場合はエラー

### 7.3 件数上限

- 直積・CSV出力: `maxCases`（既定100,000件）を超える場合は生成しない
- ペアワイズ: スキャン上限（既定300,000件）と `maxCases` の両方をチェック
- 上限は `config.defaults.maxCases`、環境変数 `MAX_CASES`、`PAIRWISE_SCAN_LIMIT` で変更可能

---

## 8. 件数計算

### 8.1 基本

- 各項目の候補数を掛け合わせる
- 条件付き項目がある場合は、親の割り当てごとに候補数が変わるため、再帰的に合計する
- 件数は `BigInt` で計算する
- 同じ親条件に対する部分木の件数はメモ化する

### 8.2 複数選択

対象行数を `n`、選択数を `k`、選択数の範囲を `kmin..kmax` とする。

- 順列: `Σ P(n,k) = Σ n! / (n-k)!`
- 組合せ: `Σ C(n,k)`
- 空選択を含める場合は `+1`

例:

| 条件 | 件数 |
|---|---|
| n=3, k=1..3, 順列 | 3 + 6 + 6 = 15 |
| n=3, k=1..3, 組合せ | 3 + 3 + 1 = 7 |
| n=10, k=1..10, 順列 | 9,864,100 |
| n=10, k=10, 順列 | 3,628,800 |

---

## 9. API仕様

すべてNode.jsランタイム。`Content-Type: application/json`。

### 9.1 GET /api/fields

設定のメタ情報を返す。SQLと接続情報は返さない。

```json
{
  "version": 1,
  "defaults": { ... },
  "fields": [
    {
      "id": "factory",
      "label": "工場",
      "param": "factoryCd",
      "type": "dropdown",
      "nullable": false,
      "hasArgs": false,
      "args": []
    }
  ]
}
```

### 9.2 POST /api/options

選択肢を取得する。

リクエスト:

```json
{
  "fieldId": "part",
  "specs": { ... },
  "parents": { "factory": "A" },
  "refresh": false
}
```

- `parents` を指定した場合、その親値でSQLを実行
- `parents` を省略した場合、現在の `specs` から親項目の候補値の組み合わせを列挙し、全組み合わせの選択肢を union して返す
- 親の組み合わせ数が上限（既定1,000）を超える場合は `truncated: true` と警告を返す
- `refresh: true` でキャッシュを無視

レスポンス:

```json
{
  "options": [ { "value": "HIN001", "label": "品番1" } ],
  "comboCount": 1,
  "truncated": false,
  "warnings": []
}
```

### 9.3 POST /api/estimate

見積もり。

リクエスト:

```json
{ "specs": { ... }, "mode": "full" }
```

レスポンス:

```json
{
  "mode": "full",
  "total": 19500,
  "fullTotal": 19500,
  "sampleRows": [ ... ],
  "fieldSummaries": [
    { "id": "date", "label": "日付", "dependent": false, "count": 30 }
  ],
  "warnings": []
}
```

- ペアワイズの場合、スキャン上限内なら実際のペアワイズ件数を返す
- `sampleRows` は先頭5件

### 9.4 POST /api/generate

条件ケースをページング取得する。

リクエスト:

```json
{
  "specs": { ... },
  "mode": "full",
  "offset": 0,
  "limit": 200
}
```

レスポンス:

```json
{
  "mode": "full",
  "total": 19500,
  "offset": 0,
  "limit": 200,
  "rows": [
    { "caseId": "TC000001", "values": { "date": "2026/11/01", "factory": "A", "part": "HIN001,HIN002" } }
  ],
  "warnings": []
}
```

- `limit` は1〜500
- ペアワイズ結果はサーバー側で短時間キャッシュする

### 9.5 POST /api/export

CSVをストリーミング出力する。

リクエスト:

```json
{
  "specs": { ... },
  "mode": "full",
  "header": "param"
}
```

- `header` は `param`（既定）または `label`
- レスポンスは `text/csv; charset=utf-8`
- ファイル名は `joken_YYYYMMDD_HHmmss.csv`

---

## 10. CSV仕様

- 文字コード: UTF-8（BOM付き）
- 改行: CRLF
- 1行目: ヘッダー
  - `caseId` + 各項目の `param`（または `label`）
- `caseId`: `TC` + 6桁ゼロ埋めの連番（例: `TC000001`）
- NULL・空選択: 空セル
- 複数選択: 選択順を保持したカンマ区切り文字列
- カンマ・ダブルクォート・改行を含む値は RFC 4180 に従ってクォートする

例:

```csv
caseId,date,factoryCd,HINBAN,kbn,onlyActive
TC000001,2026/11/01,A,"HIN001,HIN002",0,Y
TC000002,2026/11/01,A,"HIN002,HIN001",1,
```

---

## 11. 画面仕様

### 11.1 構成

1. ヘッダー
2. 項目設定カード（設定ファイルの項目ごと）
3. 組み合わせ方式（直積 / ペアワイズ）
4. 見積もり・生成ボタン
5. 見積もり結果（件数、内訳、警告、サンプル）
6. 結果テーブル（ページング、CSVダウンロード）

### 11.2 項目設定

| 項目タイプ | 操作 |
|---|---|
| checkbox | 「すべて」または「個別（'Y' / NULL）」 |
| calendar | 「固定日」または「範囲」＋繰り返し（日／週／月） |
| radio | 「すべて」または「個別」＋NULLを含める |
| dropdown | 「すべて」または「個別」＋NULLを含める。個別時は選択肢を取得 |
| multiSelect | 「すべて」または「個別」で対象行を選択。選択数（1〜n / 全件 / 指定）、順序（順列 / 組合せ）、空選択の有無 |

- 条件付き項目は「親の値ごとに選択肢が変わる」旨を表示
- 個別選択時は「選択肢を取得」ボタンで `/api/options` を呼ぶ
- カレンダーは生成される日付の先頭5件と件数をプレビュー表示
- 複数選択は「この項目だけで X 通り」を表示

### 11.3 エラー表示

- 設定エラー: ページ上部に項目パス付きで表示
- DBエラー: メッセージと再試行ボタン
- 件数超過: 上限値と絞り込みの案内

---

## 12. セキュリティ・制約

- DBユーザーは**読み取り専用**を前提とする
- SQLは設定ファイル由来のみ実行する
- 実行時の値はすべて `req.input` でパラメータ化する。SQL文字列に連結しない
- 設定ファイルのSQLは `SELECT` / `WITH` で始まることを検証する
- 更新系キーワードの簡易チェックを行う（多層防御）
- 選択肢取得のタイムアウト（既定30秒）と最大行数（既定10,000行）
- 1リクエストあたりの選択肢クエリ数の上限（既定5,000回）
- 生成上限（既定100,000件）、ペアワイズスキャン上限（既定300,000件）
- 接続情報は `.env.local` に置き、リポジトリにコミットしない

### 既知の制約

- ペアワイズは直積をスキャンする方式のため、直積がスキャン上限を超える場合は利用できない
- 複数選択内の順列はペアワイズでは削減されない
- 複数選択の値にカンマを含めることはできない
- カレンダーの引数型は `date` 固定
- 条件付き項目の選択肢union取得は、親の組み合わせ数上限の影響を受ける

---

## 13. ディレクトリ構成

```text
jokenMaker/
├─ config/
│  └─ search-fields.yaml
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
│  │     └─ export/route.js
│  ├─ components/
│  │  ├─ App.jsx
│  │  ├─ FieldCard.jsx
│  │  ├─ CalendarSpecEditor.jsx
│  │  ├─ MultiSelectSpecEditor.jsx
│  │  ├─ ResultTable.jsx
│  │  └─ CountSummary.jsx
│  ├─ lib/
│  │  ├─ config/
│  │  │  ├─ schema.js
│  │  │  ├─ load.js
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
│  │     ├─ errors.js
│  │     └─ handler.js
│  └─ test/
│     ├─ date.test.js
│     ├─ multi.test.js
│     ├─ resolve.test.js
│     ├─ pairwise.test.js
│     ├─ csv.test.js
│     └─ config.test.js
├─ .env.example
├─ jsconfig.json
├─ next.config.mjs
├─ package.json
├─ vitest.config.js
└─ README.md
```

---

## 14. 起動・設定

### 14.1 環境変数

`.env.example`:

```env
# 設定ファイル
CONFIG_PATH=config/search-fields.yaml

# 生成上限
MAX_CASES=100000
PAIRWISE_SCAN_LIMIT=300000

# SQL Server
DB_SERVER=localhost
DB_PORT=1433
DB_DATABASE=TESTDB
DB_USER=readonly_user
DB_PASSWORD=change_me
DB_ENCRYPT=true
DB_TRUST_SERVER_CERTIFICATE=true
DB_REQUEST_TIMEOUT=30000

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
```

### 14.2 コマンド

```bash
npm install
npm run dev
npm test
npm run build
npm start
```

---

## 15. テスト方針

### 単体テスト

- 日付: 固定、日次、週次（曜日指定）、月次（1日・月末・存在しない日のスキップ／月末丸め）、境界値、うるう年
- 複数選択: 順列・組合せの件数と生成値、空選択、n! の上限
- 依存解決: 親NULL、0行時、複数選択の親、引数型
- 組み合わせ: 直積の件数、条件付き項目の再帰集計
- ペアワイズ: 全ペアの網羅、冗長ケース削除
- CSV: クォート、BOM、NULL、複数選択のカンマ
- 設定: 不正なラジオ、引数型、循環参照、SQL検証

### 手動確認

- サンプル設定で画面から見積もり→生成→CSVダウンロード
- 条件付きドロップダウンの親NULL／複数選択親
- 上限超過時のエラー表示

---

## 16. 変更履歴

| 日付 | 内容 |
|---|---|
| 2026-11-27 | 初版作成 |
