/**
 * アプリ全体で共有するJSDoc型定義。
 * TypeScriptファイルは使用せず、jsconfig.json の checkJs で補助する。
 */

/**
 * @typedef {'checkbox'|'calendar'|'radio'|'dropdown'|'multiSelect'} FieldType
 */

/**
 * @typedef {'varchar'|'decimal'|'date'} DataType
 */

/**
 * @typedef {'varchar'|'decimal'|'date'} ArgType
 */

/**
 * @typedef {'permutation'|'combination'} OrderMode
 */

/**
 * @typedef {'day'|'week'|'month'} RepeatUnit
 */

/**
 * 選択肢。
 * - 単一項目（radio）: value は '0','1',...
 * - ドロップダウングループ: value は複合キー、values はグループ内の全項目値
 * @typedef {Object} Option
 * @property {string} value
 * @property {string} label
 * @property {Object.<string, string|null>} [values]
 */

/**
 * @typedef {Object} ArgConfig
 * @property {string} name SQL内のパラメータ名（@name）
 * @property {string} from 値を供給する項目ID
 * @property {ArgType} type
 */

/**
 * @typedef {Object} FieldConfig
 * @property {string} id
 * @property {string} label
 * @property {boolean} isParameter
 * @property {number} displayOrder
 * @property {DataType} dataType
 * @property {FieldType} type
 * @property {string|null} dropdownId
 * @property {string[]|null} optionLabels
 * @property {boolean} nullable
 * @property {Option[]} [options] radio の選択肢
 */

/**
 * @typedef {Object} DimensionConfig
 * @property {string} id
 * @property {'field'|'dropdownGroup'} kind
 * @property {FieldType} type
 * @property {string} label
 * @property {string[]} fieldIds
 * @property {string[]} parameterFieldIds
 * @property {string[]} labelFieldIds
 * @property {string[]} keyFieldIds 複合キーを作るパラメータ項目（field_id順）
 * @property {boolean} nullable
 * @property {string|null} [dropdownId]
 * @property {string|null} [dropdownName]
 * @property {string} [sql]
 * @property {ArgConfig[]} [args]
 * @property {Option[]} [options] 単一radio用
 * @property {FieldConfig} [field] 単一項目用
 * @property {FieldConfig[]} fields グループ／単一項目の構成項目
 */

/**
 * @typedef {Object} Defaults
 * @property {string} dateFormat
 * @property {string} minDate
 * @property {string} maxDate
 * @property {string} emptyLabel
 * @property {number} maxCases
 * @property {'empty'|'null'} [multiSelectEmpty]
 */

/**
 * @typedef {Object} AppConfig
 * @property {number} version
 * @property {Defaults} defaults
 * @property {FieldConfig[]} fields 出力対象を含む全項目
 * @property {DimensionConfig[]} dimensions テスト次元
 */

/**
 * @typedef {Object} RepeatSpec
 * @property {RepeatUnit} unit
 * @property {number} interval
 * @property {number} [weekday] week のとき 0=日曜〜6=土曜
 * @property {number|'end'} [day] month のとき 1〜31 または 'end'
 * @property {'skip'|'endOfMonth'} [invalidDay] month のとき存在しない日の扱い
 */

/**
 * @typedef {Object} RangeSpec
 * @property {string} from
 * @property {string} to
 * @property {RepeatSpec} [repeat]
 */

/**
 * @typedef {Object} MultiSpec
 * @property {'all'|string[]} items 複合キーの配列
 * @property {'all'|'range'} sizeMode
 * @property {number} [sizeMin] sizeMode が 'range' のときの選択数の下限
 * @property {number} [sizeMax] sizeMode が 'range' のときの選択数の上限
 * @property {OrderMode} order
 * @property {boolean} includeEmpty
 */

/**
 * @typedef {Object} FieldSpec
 * @property {'all'|'selected'|'fixed'|'range'|'multi'} mode
 * @property {string[]} [values] スカラー値または複合キー
 * @property {boolean} [includeNull]
 * @property {string} [date]
 * @property {RangeSpec} [range]
 * @property {MultiSpec} [multi]
 */

/**
 * @typedef {Object.<string, FieldSpec>} Specs
 */

/**
 * @typedef {Object} Candidate
 * @property {Object.<string, string|null>} values
 * @property {string|null} optionKey
 * @property {string} key
 */

/**
 * @typedef {Object} GeneratedRow
 * @property {string} caseId
 * @property {Object.<string, string|null>} values
 */

/**
 * @typedef {Object} OptionResult
 * @property {Option[]} options
 * @property {boolean} truncated
 * @property {string[]} [warnings]
 */

/**
 * @typedef {Object} EngineContext
 * @property {AppConfig} config
 * @property {(dimension: DimensionConfig, argValues: Object.<string, string|null>) => Promise<OptionResult>} optionProvider
 * @property {Map<string, Candidate[]>} candidateCache
 * @property {Map<string, bigint>} [countCache]
 * @property {Set<string>} warnings
 */

/**
 * @typedef {Object} Plan
 * @property {AppConfig} config
 * @property {DimensionConfig[]} order
 * @property {Map<string, DimensionConfig>} byDimensionId
 * @property {Map<string, DimensionConfig>} dimensionByFieldId
 * @property {Map<string, string[]>} deps 子ディメンションID → 親ディメンションID
 * @property {Map<string, number>} position ディメンションID → 展開順
 * @property {Map<string, number>} fieldPosition 項目ID → 所属ディメンションの展開順
 */

export {};
