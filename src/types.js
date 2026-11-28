/**
 * アプリ全体で共有するJSDoc型定義。
 * TypeScriptファイルは使用せず、jsconfig.json の checkJs で補助する。
 */

/**
 * @typedef {'checkbox'|'calendar'|'radio'|'dropdown'|'multiSelect'} FieldType
 */

/**
 * @typedef {'string'|'decimal'|'date'} ArgType
 */

/**
 * @typedef {'permutation'|'combination'} OrderMode
 */

/**
 * @typedef {'day'|'week'|'month'} RepeatUnit
 */

/**
 * @typedef {Object} Option
 * @property {string} value
 * @property {string} label
 */

/**
 * @typedef {Object} ArgConfig
 * @property {string} name SQL内のパラメータ名（@name）
 * @property {string} from 値を供給する項目ID
 * @property {ArgType} [type] 引数の型。設定検証時に既定値が補完される
 */

/**
 * @typedef {Object} BaseField
 * @property {string} id
 * @property {string} label
 * @property {string} param
 * @property {FieldType} type
 * @property {boolean} [nullable]
 * @property {ArgConfig[]} [args]
 */

/**
 * @typedef {BaseField & {type: 'checkbox'}} CheckboxField
 */

/**
 * @typedef {BaseField & {type: 'calendar'}} CalendarField
 */

/**
 * @typedef {BaseField & {type: 'radio', options: Option[]}} RadioField
 */

/**
 * @typedef {BaseField & {type: 'dropdown', sql: string}} DropdownField
 */

/**
 * @typedef {BaseField & {type: 'multiSelect', sql: string}} MultiSelectField
 */

/**
 * @typedef {CheckboxField|CalendarField|RadioField|DropdownField|MultiSelectField} FieldConfig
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
 * @property {FieldConfig[]} fields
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
 * @property {'all'|string[]} items
 * @property {'all'|'fixed'} sizeMode
 * @property {number} [size]
 * @property {OrderMode} order
 * @property {boolean} includeEmpty
 */

/**
 * @typedef {Object} FieldSpec
 * @property {'all'|'selected'|'fixed'|'range'|'multi'} mode
 * @property {string[]} [values]
 * @property {boolean} [includeNull]
 * @property {string} [date]
 * @property {RangeSpec} [range]
 * @property {MultiSpec} [multi]
 */

/**
 * @typedef {Object.<string, FieldSpec>} Specs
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
 */

/**
 * @typedef {Object} OptionProvider
 * @property {(field: FieldConfig, argValues: Object.<string, string|null>) => Promise<OptionResult>} getOptions
 */

/**
 * @typedef {Object} EngineContext
 * @property {AppConfig} config
 * @property {(field: FieldConfig, argValues: Object.<string, string|null>) => Promise<OptionResult>} optionProvider
 * @property {Map<string, string|null[]>} candidateCache
 * @property {Map<string, bigint>} [countCache]
 * @property {Set<string>} warnings
 */

/**
 * @typedef {Object} Plan
 * @property {AppConfig} config
 * @property {FieldConfig[]} order
 * @property {Map<string, FieldConfig>} byId
 * @property {Map<string, string[]>} deps
 * @property {Map<string, number>} position
 */

export {};
