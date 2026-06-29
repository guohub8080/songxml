/**
 * 字符串工具。
 */
import defaultTo from 'lodash/defaultTo'

/**
 * 从字符串提取数字和剩余字符。
 * 返回 [数字字符串, 剩余字符]。
 */
export function getNumFromStr(usrStr: string): [string, string] {
  const found: string[] = []
  const remain: string[] = []
  for (const char of usrStr) {
    if (char >= '0' && char <= '9') {
      found.push(char)
    } else {
      remain.push(char)
    }
  }
  return [found.join(''), remain.join('')]
}

/**
 * hyphen 连接 → camelCase。
 * 'movement-name' → 'movementName'
 */
export function hyphenToCamelCase(usrStr: string, replacement = '-'): string {
  const parts = usrStr.split(replacement)
  let post = defaultTo(parts[0], '')
  for (let i = 1; i < parts.length; i++) {
    post += parts[i].charAt(0).toUpperCase() + parts[i].slice(1)
  }
  return post
}

/**
 * camelCase → hyphen 连接。
 * 'movementName' → 'movement-name'
 */
export function camelCaseToHyphen(usrStr: string, replacement = '-'): string {
  if (replacement.length !== 1) {
    throw new Error('Replacement must be a single character.')
  }
  if (replacement !== replacement.toLowerCase()) {
    throw new Error('Replacement cannot be an uppercase character.')
  }
  const s1 = usrStr.replace(/(.)([A-Z][a-z]+)/g, `$1${replacement}$2`)
  return s1.replace(/([a-z0-9])([A-Z])/g, `$1${replacement}$2`).toLowerCase()
}

/**
 * camelCase → 空格分隔。
 * 'movementName' → 'movement Name'
 */
export function spaceCamelCase(usrStr: string): string {
  const numbers = '0123456789.'
  const post: string[] = []
  let lastIsNum = false

  for (const char of usrStr) {
    const isNum = numbers.includes(char)
    if (post.length > 0) {
      if (char === char.toUpperCase() && char !== char.toLowerCase()) {
        // 大写字母
        post.push(' ')
      } else if (isNum && !lastIsNum) {
        // 数字开始
        post.push(' ')
      } else if (!isNum && lastIsNum) {
        // 字母开始（前面是数字）
        post.push(' ')
      }
    }
    post.push(char)
    lastIsNum = isNum
  }
  return post.join('')
}

/**
 * 去除重音符号。
 */
export function stripAccents(usrStr: string): string {
  return usrStr.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

/**
 * 格式化字符串。
 * 去除首尾空白，内部空白压缩为单空格。
 */
export function formatStr(usrStr: string): string {
  return usrStr.trim().replace(/\s+/g, ' ')
}

/**
 * 空白相等比较。
 * 去除所有空白后比较。
 */
export function whitespaceEqual(a: string, b: string): boolean {
  return a.replace(/\s/g, '') === b.replace(/\s/g, '')
}

/**
 * 括号匹配检查。
 * 返回是否匹配 + 首个不匹配位置。
 */
export function parenthesesMatch(usrStr: string): [boolean, number] {
  let depth = 0
  for (let i = 0; i < usrStr.length; i++) {
    if (usrStr[i] === '(') depth++
    else if (usrStr[i] === ')') {
      depth--
      if (depth < 0) return [false, i]
    }
  }
  return [depth === 0, usrStr.length]
}
