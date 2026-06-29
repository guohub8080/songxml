import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import { el } from '@engine/musicxml/renderToXml'
import { Barline } from '@engine/bar/Barline'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

/**
 * 反复记号。
 *
 * 多继承 RepeatMark + Barline（TS 单继承 → 直接继承 Barline）。
 *
 * 用法：
 * - `new Repeat('start')` → 左反复号（type=heavy-light）
 * - `new Repeat('end')` → 右反复号（type=final）
 * - `new Repeat('end', { times: 3 })` → 反复 3 次
 *
 * direction='start' 时不可设 times。
 */

/** 反复方向。 */
export type T_RepeatDirection = 'start' | 'end'

/** Repeat 配置。 */
export interface I_RepeatConfig {
  /** 反复次数（仅 end 可设，≥0）。 */
  times?: number
}

export class Repeat extends Barline {
  static className = 'Repeat'
  readonly direction: T_RepeatDirection
  readonly times: number | undefined

  constructor(direction: T_RepeatDirection = 'start', config: I_RepeatConfig = {}) {
    // direction 决定 barline type。
    super(direction === 'start' ? 'heavy-light' : 'final', undefined)
    this.direction = direction
    this.times = validateTimes(config.times, direction)
  }

  override toElement(): ReactElement {
    const location = this.direction === 'start' ? 'left' : 'right'
    //
    // 不发 <bar-style>（与 实测一致；普通 Barline 才发 bar-style）。
    const repeatAttrs: Record<string, unknown> = {
      direction: this.direction === 'end' ? 'backward' : 'forward',
    }
    if (isDefined(this.times)) {
      repeatAttrs.times = this.times
    }
    return el('barline', { location },
      el('repeat', repeatAttrs),
    )
  }

  /**
   * 返回描述反复次数的文字表达式字符串。
   *
   *     Repeat('end', times=3).getTextExpression → '3x'
   *     Repeat('start').getTextExpression → 'Nonex'（times 为 None）
   *
   *  返回 TextExpression 对象；本实现简化为返回字符串。
   * @param prefix 前缀
   * @param postfix 后缀（默认 'x'）
   */
  getTextExpression(prefix = '', postfix = 'x'): string {
    return `${prefix}${defaultTo(this.times, 'None')}${postfix}`
  }

  protected override _reprInternal(): string {
    let msg = `direction=${this.direction}`
    if (isDefined(this.times)) msg += ` times=${this.times}`
    return msg
  }
}

/** 校验 times。 */
function validateTimes(value: number | undefined, direction: T_RepeatDirection): number | undefined {
  if (isNil(value)) return undefined
  if (value < 0) {
    throw new Error(`反复次数不能小于 0：${value}`)
  }
  if (direction === 'start') {
    throw new Error('start 方向的 Repeat 不能设置 times')
  }
  return value
}
