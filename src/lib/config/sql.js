/**
 * 設定SQL・選択肢SQLの読み取り専用チェック。
 */

/**
 * 文字列リテラルとコメントを取り除く。
 * @param {string} sql
 * @returns {string}
 */
export function stripSqlLiteralsAndComments(sql) {
  return sql
    .replace(/--[^\n\r]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:''|[^'])*'/g, "''")
    .replace(/"(?:""|[^"])*"/g, '""');
}

/**
 * SELECT / WITH 以外や更新系キーワードを検出する。
 * @param {string} sql
 * @param {string} context
 * @param {{allowMultiple?: boolean}} [options]
 */
export function assertReadOnlySql(sql, context, options = {}) {
  const allowMultiple = Boolean(options.allowMultiple);
  const withoutLeadingComments = sql
    .replace(/^\s*(?:--[^\n\r]*[\n\r]+|\/\*[\s\S]*?\*\/\s*)*/g, '')
    .trim();

  if (!withoutLeadingComments) {
    throw new Error(`${context}: SQLが空です`);
  }

  const stripped = stripSqlLiteralsAndComments(withoutLeadingComments);
  const statements = stripped
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);

  if (!allowMultiple && statements.length > 1) {
    throw new Error(`${context}: 複数ステートメントは使用できません`);
  }

  for (const statement of statements) {
    if (!/^(SELECT|WITH)\b/i.test(statement)) {
      throw new Error(`${context}: SQLはSELECTまたはWITHで始めてください`);
    }
  }

  const forbidden = /\b(INSERT|UPDATE|DELETE|MERGE|DROP|ALTER|CREATE|TRUNCATE|EXEC|EXECUTE|GRANT|REVOKE|DENY|BACKUP|RESTORE)\b/i;
  const match = stripped.match(forbidden);
  if (match) {
    throw new Error(`${context}: 更新系キーワード「${match[1]}」は使用できません`);
  }
}
