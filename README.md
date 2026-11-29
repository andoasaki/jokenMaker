# 検索条件テストケース生成ツール（jokenMaker）

自社システムの検索画面に対するテスト条件の組み合わせを生成し、画面確認とCSV出力を行うローカルWebツールです。検索そのものの実行は行いません。

詳細な仕様は [docs/SPEC.md](docs/SPEC.md) を参照してください。

---

## 主な機能

- 設定用テーブルから検索条件を直接読み込む（YAML不要）
- パラメータ項目と表示用ラベル項目を分けて読み込む
- 同じ `dropdown_id` を持つ項目を1つの「共有ドロップダウン」として扱う
- 複合キー（例: `KOUJYO_CD` + `HKN_CD`）に対応
- カレンダーは日・週・月の繰り返しに対応（毎週月曜、毎月末など）
- 条件付きドロップダウン（親の値に応じて選択肢が変わる）
- 複数選択はカンマ区切りの1文字列として出力
- 直積（全組み合わせ）とペアワイズの切り替え
- 件数見積もり、警告、画面テーブル、CSVダウンロード
- SQL Serverは読み取り専用ユーザーで接続し、値はすべてパラメータ化

---

## 必要環境

- Node.js 20以上（開発時は Node.js 22 で確認）
- SQL Server（設定用テーブルと選択肢取得SQL）
- 読み取り専用のDBユーザーを推奨

---

## セットアップ

```bash
npm install
cp .env.example .env.local
cp config/sql/load-config.example.sql config/sql/load-config.sql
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
`config/sql/load-config.sql` はローカル用の実ファイルのため、同様にコミットしないでください（`.gitignore` 済み）。

---

## 設定読み込みSQL

設定は **同じSQL Serverの設定用テーブル** から読み込みます。  
`config/sql/load-config.example.sql` をコピーして `config/sql/load-config.sql` を作成し、**2つの結果セット**を返すSQLを書きます。

```text
1つ目: 検索条件項目（パラメータ項目＋ラベル項目）
2つ目: ドロップダウン設定
```

### 1つ目の結果セット

| 列名 | 必須 | 内容 |
|---|---|---|
| `field_id` | ○ | 項目ID。パラメータ項目は `@パラメータ名` と一致 |
| `label` | ○ | 画面表示名 |
| `is_parameter` | ○ | `Y`/`1` = パラメータ、`NULL`/`0` = 表示用ラベル |
| `display_order` | ○ | 表示順 |
| `field_type` | ○ | `checkbox` / `calendar` / `radio` / `dropdown` / `multiSelect` |
| `data_type` | ○ | `varchar` / `date` / `decimal` |
| `dropdown_id` | - | `dropdown` / `multiSelect` のとき必須 |
| `option_labels` | - | ラジオ／チェックボックスのラベル。カンマ区切り |
| `nullable` | - | NULL許容。既定0 |

- `radio(3)` のような形式も受け付けます
- `string` は `varchar` として扱います
- ラジオの値は `option_labels` の左から `'0'`, `'1'`, `'2'`
- チェックボックスの値は `'Y'` / `NULL`。`option_labels` は表示用

### 2つ目の結果セット

| 列名 | 必須 | 内容 |
|---|---|---|
| `dropdown_id` | ○ | ドロップダウンID。一意 |
| `dropdown_name` | - | 表示用の名前 |
| `option_sql` | ○ | 選択肢取得SQL（単一のSELECT） |
| `arg_field_ids` | - | 引数になる条件項目ID。カンマ区切り |

- `arg_field_ids` の各IDは、そのままSQLの `@パラメータ名` になります
- `option_sql` は、同じ `dropdown_id` を持つ**全項目（パラメータ＋ラベル）と同名の列**を返してください
- 列順は自由です
- 値列 = パラメータ項目の列
- ラベル列 = ラベル項目の列

```sql
-- D_KOUJYO: パラメータ KOUJYO_CD / ラベル KOUJYO
SELECT KOUJYO_CD, KOUJYO FROM M_KOUJYO

-- D_HKN_ALL: パラメータ KOUJYO_CD, HKN_CD / ラベル KOUJYO, HKN
SELECT H.KOUJYO_CD, KOUJYO, HKN_CD, HKN
FROM M_HKN H
JOIN M_KOUJYO K ON K.KOUJYO_CD = H.KOUJYO_CD
```

---

## 共有ドロップダウンと複合キー

同じ `dropdown_id` を持つ項目は、1回の選択で同時に設定されます。

```text
D_HKN_ALL
  パラメータ: KOUJYO_CD, HKN_CD
  ラベル    : KOUJYO, HKN
```

- テスト件数は**ドロップダウン1つ分**（2項目でも2乗しない）
- 複合キーは**パラメータ項目のみ**で作り、`field_id` 昇順に正規化
- SQLの列順には依存しない
- ラベル項目は画面表示専用で、CSVには含めない

### 条件付き版と一発版

- 条件付き版: 工場 `D_KOUJYO`、保管場所 `D_HKN`（引数: `KOUJYO_CD`）  
  → 別ディメンション。件数は掛け算
- 一発版: 工場＋保管場所 `D_HKN_ALL`（引数なし）  
  → 1ディメンション。件数は選択肢行数分

---

## 起動

```bash
npm run dev
```

ブラウザで `http://localhost:3000` を開きます。

本番ビルド:

```bash
npm run build
npm start
```

設定DBの内容を変更した場合は、画面右上の「設定を再読込」を押してください。  
設定SQLファイルのmtimeが変わった場合も、次回読み込み時に再実行されます。

---

## 画面の使い方

1. 各ディメンションの条件を指定します。
   - カレンダー: 固定日、または範囲＋繰り返し（日／週／月）
   - ラジオ: 「すべて」または「個別に指定」
   - ドロップダウングループ: 「すべて」または「個別に指定」
   - 複数選択グループ: 対象行、選ぶ個数（下限〜上限）、順序（順列／組合せ）、空選択
2. 組み合わせ方式（直積／ペアワイズ）を選びます。
3. 「見積もり」で件数・内訳・警告を確認します。
4. 「生成」で先頭200件をテーブル表示します（ページ送り可能）。
5. 「CSVダウンロード」でパラメータ項目のみをCSV出力します。

### CSV仕様

- UTF-8（BOM付き）、CRLF
- 1行目: `caseId` + パラメータ項目の `field_id`
- `caseId`: `TC000001` 形式
- NULL・空選択: 空セル
- 複数選択: 選択順を保持したカンマ区切り文字列
- **ラベル項目はCSVに含めない**
- カンマ・ダブルクォート・改行を含む値は RFC 4180 に従ってクォートする

```csv
caseId,KOUJYO_CD,HKN_CD
TC000001,A,01
TC000002,A,02
TC000003,A,
```

---

## API

| メソッド | パス | 用途 |
|---|---|---|
| GET | `/api/fields` | 項目・ディメンションのメタ情報 |
| POST | `/api/options` | ドロップダウングループの選択肢取得 |
| POST | `/api/estimate` | 件数・内訳・サンプル・警告 |
| POST | `/api/generate` | 条件ケースのページング取得 |
| POST | `/api/export` | CSVストリーミング |
| POST | `/api/config/reload` | 設定キャッシュの破棄と再読み込み |

`specs` は**ディメンションID**をキーにします。

- 非ドロップダウン項目: `field_id`
- 共有ドロップダウン: `dd:<dropdown_id>`

```json
{
  "specs": {
    "ST_BI": {
      "mode": "range",
      "range": {
        "from": "2026/11/01",
        "to": "2026/11/30",
        "repeat": { "unit": "day", "interval": 1 }
      }
    },
    "dd:D_KOUJYO": { "mode": "all", "includeNull": false },
    "dd:D_HINBAN": {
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

- 設定DB行→項目／ディメンションのマッピング
- パラメータ／ラベル項目、共有ドロップダウン、複合キー
- 日付（日／週／月、月末、うるう年、存在しない日）
- 複数選択（順列・組合せ・件数・カンマ）
- 共有グループの件数・複数選択のカンマ結合
- 条件付き項目・親NULL
- ペアワイズ（ディメンション単位の網羅）
- CSV（パラメータのみ、クォート、BOM）

---

## 制約

- ペアワイズは直積をスキャンする方式です。直積がスキャン上限（既定300,000件）を超える場合は利用できません
- ペアワイズはディメンション間の削減であり、複数選択内の順列自体は削減しません
- 複数選択のパラメータ値にカンマを含めることはできません
- カレンダーを子SQLの引数にする場合、型は `date` 固定です
- 1つの条件項目が複数のドロップダウンに同時に属することはできません
- 工場選択時の保管場所初期値のようなUI挙動は、テストケース列挙では考慮しません（同じ最終条件は同一ケース）

上限は `.env.local` で変更できます。

```env
MAX_CASES=100000
PAIRWISE_SCAN_LIMIT=300000
MAX_PARENT_COMBOS=1000
MAX_OPTION_ROWS=10000
MAX_OPTION_UNION_ROWS=20000
MAX_OPTION_QUERIES=5000
MULTI_SELECT_EMPTY=empty
```

---

## ディレクトリ構成

```text
config/sql/load-config.example.sql  設定読み込みSQLのサンプル（コピーして load-config.sql を作成）
config/sql/load-config.sql          実際の設定読み込みSQL（ローカル用・gitignore対象）
docs/SPEC.md                 仕様書
src/app/                     画面・APIルート
src/components/              画面コンポーネント（Bootstrap）
src/lib/config/              設定SQL実行・マッピング・検証・キャッシュ
src/lib/db/                  SQL Server接続・選択肢取得・キャッシュ
src/lib/enumerate/           日付・複数選択・依存解決・件数・ペアワイズ
src/lib/csv/                 CSVシリアライズ
src/test/                    単体テスト
```

---

## ライセンス

社内利用を想定しています。
