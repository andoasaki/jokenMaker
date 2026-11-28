# 検索条件テストケース生成ツール（jokenMaker）

自社システムの検索画面に対するテスト条件の組み合わせを生成し、画面確認とCSV出力を行うローカルWebツールです。検索そのものの実行は行いません。

詳細な仕様は [docs/SPEC.md](docs/SPEC.md) を参照してください。

---

## 主な機能

- 検索項目をYAMLで宣言（チェックボックス／カレンダー／ラジオ／ドロップダウン／複数選択）
- 項目ごとに「すべて」「固定」「範囲」「個別選択」「順列／組合せ」を指定
- カレンダーは日・週・月の繰り返しに対応（毎週月曜、毎月末など）
- 条件付きドロップダウン（親の値に応じて選択肢が変わる）
- 複数選択はカンマ区切りの1文字列として出力（例: `HIN001,HIN002`）
- 直積（全組み合わせ）とペアワイズの切り替え
- 件数見積もり、警告、画面テーブル、CSVダウンロード
- SQL Serverは読み取り専用ユーザーで接続し、値はすべてパラメータ化

---

## 必要環境

- Node.js 20以上（開発時は Node.js 22 で確認）
- SQL Server（ドロップダウン／複数選択の選択肢取得に使用）
- 読み取り専用のDBユーザーを推奨

DBを使わずに画面とAPIを確認したい場合は、`config/search-fields.offline.yaml` を利用できます（ドロップダウンなし）。

---

## セットアップ

```bash
npm install
cp .env.example .env.local
```

`.env.local` にDB接続情報を設定します。

```env
DB_SERVER=localhost
DB_PORT=1433
DB_DATABASE=TESTDB
DB_USER=readonly_user
DB_PASSWORD=change_me
DB_ENCRYPT=true
DB_TRUST_SERVER_CERTIFICATE=true
```

接続情報はリポジトリにコミットしないでください。

---

## 設定ファイル

`config/search-fields.yaml` に検索項目を定義します。

```yaml
version: 1

defaults:
  dateFormat: "yyyy/MM/dd"
  minDate: "2000/01/01"
  maxDate: "3000/01/01"
  emptyLabel: "(未選択)"
  maxCases: 100000

fields:
  - id: date
    label: 日付
    param: date
    type: calendar

  - id: factory
    label: 工場
    param: factoryCd
    type: dropdown
    sql: |
      SELECT FACTORY_CD AS value, FACTORY_NAME AS label
      FROM M_FACTORY
      WHERE DEL_FLG = '0'
      ORDER BY FACTORY_CD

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
      ORDER BY PART_NO
```

### 項目タイプ

| type | 内容 |
|---|---|
| `checkbox` | `'Y'` または `NULL` |
| `calendar` | `yyyy/MM/dd`。固定日または範囲＋繰り返し |
| `radio` | 2〜4択。値は `'0'` から始まる連番 |
| `dropdown` | SQLの結果（`value`, `label` 列） |
| `multiSelect` | SQLの結果から任意の行を任意の順に選択。値はカンマ区切り文字列 |

### 引数（条件付きドロップダウン）

```yaml
args:
  - name: factoryCd       # SQL内の @factoryCd
    from: factory         # 値を供給する項目ID
    type: string          # string / decimal / date
```

- `checkbox` / `radio` / `multiSelect` は `string` 固定
- `calendar` は `date` 固定
- `dropdown` は `string` または `decimal`
- `decimal` は `decimal(25,10)` でバインド
- `multiSelect` の親値はカンマ区切り文字列のまま渡す（SQL側で `STRING_SPLIT` する想定）

### SQLのルール

- `SELECT` または `WITH` で始まること
- 更新系キーワード（`INSERT`, `UPDATE`, `DELETE` など）を含まないこと
- `value` と `label` の2列を返すこと
- 値はすべて `req.input` でパラメータ化される（画面入力をSQLに連結しない）

---

## 起動

```bash
npm run dev
```

ブラウザで `http://localhost:3000` を開きます。

DBなしで確認する場合:

```bash
CONFIG_PATH=config/search-fields.offline.yaml npm run dev
```

本番ビルド:

```bash
npm run build
npm start
```

---

## 画面の使い方

1. 各項目の条件を指定します。
   - カレンダー: 固定日、または範囲＋繰り返し（日／週／月）
   - ラジオ／ドロップダウン: 「すべて」または「個別に指定」
   - 複数選択: 対象行、選ぶ個数（1〜n／全件／指定）、順序（順列／組合せ）、空選択の有無
   - 条件付き項目は「選択肢を取得」で現在の親条件での選択肢を取得
2. 組み合わせ方式（直積／ペアワイズ）を選びます。
3. 「見積もり」で件数・内訳・警告を確認します。
4. 「生成」で先頭200件をテーブル表示します（ページ送り可能）。
5. 「CSVダウンロード」で条件一覧をCSV出力します。

### CSV仕様

- UTF-8（BOM付き）、CRLF
- 1行目: `caseId` + 各項目の `param`
- `caseId`: `TC000001` 形式
- NULL・空選択: 空セル
- 複数選択: 選択順を保持したカンマ区切り文字列（CSV上はクォートされる）

```csv
caseId,date,factoryCd,HINBAN,kbn,onlyActive
TC000001,2026/11/01,A,"HIN001,HIN002",0,Y
TC000002,2026/11/01,A,"HIN002,HIN001",1,
```

---

## API

| メソッド | パス | 用途 |
|---|---|---|
| GET | `/api/fields` | 項目定義のメタ情報 |
| POST | `/api/options` | ドロップダウン／複数選択の選択肢取得 |
| POST | `/api/estimate` | 件数・内訳・サンプル・警告 |
| POST | `/api/generate` | 条件ケースのページング取得 |
| POST | `/api/export` | CSVストリーミング |

リクエスト例:

```json
{
  "specs": {
    "date": {
      "mode": "range",
      "range": {
        "from": "2026/11/01",
        "to": "2026/11/30",
        "repeat": { "unit": "day", "interval": 1 }
      }
    },
    "factory": { "mode": "all" },
    "part": {
      "mode": "multi",
      "multi": {
        "items": "all",
        "sizeMode": "all",
        "order": "permutation",
        "includeEmpty": false
      }
    }
  },
  "mode": "full"
}
```

---

## テスト

```bash
npm test
```

- 日付（日／週／月、月末、うるう年、存在しない日）
- 複数選択（順列・組合せ・件数・カンマ）
- 依存関係・親NULL・条件付き項目
- 直積件数・ペアワイズ網羅
- CSVクォート・BOM
- 設定検証（ラジオ、引数型、循環、SQL）

---

## 制約

- ペアワイズは直積をスキャンする方式です。直積がスキャン上限（既定300,000件）を超える場合は利用できません。
- ペアワイズは項目間の削減であり、複数選択内の順列自体は削減しません。
- 複数選択の選択肢値にカンマを含めることはできません。
- カレンダーを子SQLの引数にする場合、型は `date` 固定です。文字列比較が必要な場合はSQL側で `CONVERT` してください。
- 条件付き項目の選択肢union取得は、親の組み合わせ数上限（既定1,000件）の影響を受けます。

上限は `.env.local` で変更できます。

```env
MAX_CASES=100000
PAIRWISE_SCAN_LIMIT=300000
MAX_PARENT_COMBOS=1000
MAX_OPTION_ROWS=10000
MAX_OPTION_UNION_ROWS=20000
MAX_OPTION_QUERIES=5000
```

---

## ディレクトリ構成

```text
config/                 YAML設定（本番用・オフライン確認用）
docs/SPEC.md            仕様書
src/app/                画面・APIルート
src/components/         画面コンポーネント（Bootstrap）
src/lib/config/         設定読込・検証
src/lib/db/             SQL Server接続・選択肢取得・キャッシュ
src/lib/enumerate/      日付・複数選択・依存解決・件数・ペアワイズ
src/lib/csv/            CSVシリアライズ
src/test/               単体テスト
```

---

## ライセンス

社内利用を想定しています。
