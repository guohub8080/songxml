/**
 * 类工具函数。
 */

import isNumber from 'lodash/isNumber'
import isString from 'lodash/isString'
import isArray from 'lodash/isArray'

/**
 * 判断是否为数字。
 * 接受 number，拒绝 NaN/string/null。
 */
export function isNum(value: unknown): boolean {
  return isNumber(value) && !isNaN(value)
}

/**
 * 判断是否为列表类。
 */
export function isListLike(value: unknown): boolean {
  return isArray(value)
}

// 避免 unused
void isString
