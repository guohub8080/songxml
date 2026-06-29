import isNil from 'lodash/isNil'

/**
 * 非空判断（类型守卫，收窄为 NonNullable<T>）。
 * 自写工具，基于 lodash/isNil。
 */
function isDefined<T>(value: T | null | undefined): value is T {
  return !isNil(value)
}

export default isDefined
