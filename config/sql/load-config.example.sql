-- ============================================================================
-- 検索条件テストケース生成ツール: 設定読み込みSQL（サンプル）
-- ============================================================================
-- このファイルをコピーして config/sql/load-config.sql を作成し、
-- 実際の設定用テーブル名・列名に合わせて書き換えてください。
-- （load-config.sql は .gitignore 対象です）
--
-- 1つのSQLで2つの結果セットを返します。
--   1つ目: 検索条件項目
--   2つ目: ドロップダウン設定
--
-- 設定は同じSQL Server・同じデータベースから読み込みます。
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1つ目の結果セット: 検索条件項目（パラメータ項目＋ラベル項目）
-- ----------------------------------------------------------------------------
-- 必須列:
--   field_id       : 項目ID（パラメータ項目は @パラメータ名 と一致）
--   label          : 画面表示名
--   is_parameter   : Y/1 = パラメータ項目、NULL/0 = ラベル項目
--   display_order  : 表示順
--   field_type     : checkbox / calendar / radio / dropdown / multiSelect
--   data_type      : varchar / date / decimal
-- 任意列:
--   dropdown_id    : dropdown / multiSelect のとき必須
--   option_labels  : radio / checkbox のラベル（カンマ区切り）
--   nullable       : NULL許容（0/1）
-- ----------------------------------------------------------------------------
SELECT
  ST_CD          AS field_id,
  ST_NAME        AS label,
  PARAM_FLAG     AS is_parameter,
  ST_ORDER       AS display_order,
  OP_TYPE        AS field_type,
  DATA_TYPE      AS data_type,
  DD_ID          AS dropdown_id,
  LABELS         AS option_labels,
  NULLABLE_FLG   AS nullable
FROM SEARCH_CONDITION
ORDER BY ST_ORDER;

-- ----------------------------------------------------------------------------
-- 2つ目の結果セット: ドロップダウン設定
-- ----------------------------------------------------------------------------
-- 必須列:
--   dropdown_id    : ドロップダウンID（一意）
--   option_sql     : 選択肢取得SQL（単一のSELECT）
-- 任意列:
--   dropdown_name  : 表示用の名前
--   arg_field_ids  : 引数になる条件項目ID（カンマ区切り）
--
-- option_sql は、同じ dropdown_id を持つ全項目（パラメータ＋ラベル）と
-- 同名の列を返してください。列順は自由です。
--
-- 例:
--   D_KOUJYO  : SELECT KOUJYO_CD, KOUJYO FROM M_KOUJYO
--   D_HKN_ALL : SELECT H.KOUJYO_CD, KOUJYO, HKN_CD, HKN
--               FROM M_HKN H
--               JOIN M_KOUJYO K ON K.KOUJYO_CD = H.KOUJYO_CD
-- ----------------------------------------------------------------------------
SELECT
  DD_ID          AS dropdown_id,
  DD_NAME        AS dropdown_name,
  OPTION_SQL     AS option_sql,
  ARG_FIELD_IDS  AS arg_field_ids
FROM DROPDOWN_CONFIG
ORDER BY DD_ID;
