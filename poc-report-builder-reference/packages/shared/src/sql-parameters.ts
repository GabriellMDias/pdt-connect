export interface ReplacedNamedParameters {
  sql: string;
  values: unknown[];
  parameterOrder: string[];
}

export function extractNamedParameters(sqlText: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();

  scanSql(sqlText, (name) => {
    if (!seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
    return `:${name}`;
  });

  return names;
}

export function replaceNamedParameters(
  sqlText: string,
  parameterValues: Record<string, unknown>
): ReplacedNamedParameters {
  const values: unknown[] = [];
  const parameterOrder: string[] = [];
  const indexes = new Map<string, number>();

  const sql = scanSql(sqlText, (name) => {
    if (!Object.prototype.hasOwnProperty.call(parameterValues, name)) {
      throw new Error(`Missing value for named SQL parameter: ${name}`);
    }

    let position = indexes.get(name);
    if (position === undefined) {
      values.push(parameterValues[name]);
      parameterOrder.push(name);
      position = values.length;
      indexes.set(name, position);
    }

    return `$${position}`;
  });

  return { sql, values, parameterOrder };
}

function scanSql(sqlText: string, replaceParameter: (name: string) => string): string {
  let output = "";

  for (let index = 0; index < sqlText.length; index += 1) {
    const char = sqlText[index];
    const next = sqlText[index + 1];

    if (char === "'") {
      const end = consumeSingleQuotedString(sqlText, index);
      output += sqlText.slice(index, end + 1);
      index = end;
      continue;
    }

    if (char === '"') {
      const end = consumeDoubleQuotedIdentifier(sqlText, index);
      output += sqlText.slice(index, end + 1);
      index = end;
      continue;
    }

    if (char === "$") {
      const end = consumeDollarQuotedString(sqlText, index);
      if (end !== null) {
        output += sqlText.slice(index, end + 1);
        index = end;
        continue;
      }
    }

    if (char === "-" && next === "-") {
      const end = consumeLineComment(sqlText, index);
      output += sqlText.slice(index, end + 1);
      index = end;
      continue;
    }

    if (char === "/" && next === "*") {
      const end = consumeBlockComment(sqlText, index);
      output += sqlText.slice(index, end + 1);
      index = end;
      continue;
    }

    if (char === ":" && sqlText[index - 1] !== ":" && next !== ":" && isIdentifierStart(next)) {
      const nameStart = index + 1;
      let nameEnd = nameStart + 1;
      while (isIdentifierPart(sqlText[nameEnd])) {
        nameEnd += 1;
      }

      const name = sqlText.slice(nameStart, nameEnd);
      output += replaceParameter(name);
      index = nameEnd - 1;
      continue;
    }

    output += char;
  }

  return output;
}

function consumeSingleQuotedString(sqlText: string, start: number): number {
  for (let index = start + 1; index < sqlText.length; index += 1) {
    if (sqlText[index] === "'" && sqlText[index + 1] === "'") {
      index += 1;
      continue;
    }
    if (sqlText[index] === "'") {
      return index;
    }
  }
  return sqlText.length - 1;
}

function consumeDoubleQuotedIdentifier(sqlText: string, start: number): number {
  for (let index = start + 1; index < sqlText.length; index += 1) {
    if (sqlText[index] === '"' && sqlText[index + 1] === '"') {
      index += 1;
      continue;
    }
    if (sqlText[index] === '"') {
      return index;
    }
  }
  return sqlText.length - 1;
}

function consumeDollarQuotedString(sqlText: string, start: number): number | null {
  const match = /^(?:\$\$|\$[A-Za-z_][A-Za-z0-9_]*\$)/.exec(sqlText.slice(start));
  if (!match) {
    return null;
  }

  const tag = match[0];
  const closingIndex = sqlText.indexOf(tag, start + tag.length);
  return closingIndex === -1 ? sqlText.length - 1 : closingIndex + tag.length - 1;
}

function consumeLineComment(sqlText: string, start: number): number {
  const end = sqlText.indexOf("\n", start + 2);
  return end === -1 ? sqlText.length - 1 : end;
}

function consumeBlockComment(sqlText: string, start: number): number {
  const end = sqlText.indexOf("*/", start + 2);
  return end === -1 ? sqlText.length - 1 : end + 1;
}

function isIdentifierStart(value: string | undefined): boolean {
  return Boolean(value && /[A-Za-z_]/.test(value));
}

function isIdentifierPart(value: string | undefined): boolean {
  return Boolean(value && /[A-Za-z0-9_]/.test(value));
}
