import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import isNil from 'lodash/isNil'

/**
 * 装饰法基类。
 *
 * 五大分类：
 * - LengthArticulation（改变音长）
 * - DynamicArticulation（改变力度）
 * - PitchArticulation（改变音高）
 * - TimbreArticulation（改变音色）
 * - TechnicalIndication（演奏技法）
 *
 * MusicXML 导出：每个子类通过 {@link Articulation.xmlTag} 静态属性声明 XML tag
 * 产出 `<articulations><tag /></articulations>` 或 `<technical><tag /></technical>`。
 */

/** 放置位置。 */
export type T_ArticulationPlacement = 'above' | 'below'

/** Articulation 配置。 */
export interface I_ArticulationConfig {
  placement?: T_ArticulationPlacement
}

export class Articulation extends SongXmlObject {
  static className = 'Articulation'
  override classSortOrder = 30

  /** MusicXML tag 名（子类覆盖）。 xmlObjects*/
  static readonly xmlTag: string | undefined = undefined
  /** XML 容器：'articulations' 或 'technical'。 */
  static readonly xmlCategory: string = 'articulations'

  placement: T_ArticulationPlacement | undefined
  volumeShift = 0
  lengthShift = 1
  tieAttach: 'first' | 'last' = 'first'

  constructor(config: I_ArticulationConfig = {}) {
    super()
    this.placement = config.placement
  }

  /** 类名 → 可读名。 */
  get name(): string {
    return camelToHyphen(this.constructor.name)
  }

  /**
   * 产出单个 articulation 元素（如 `<accent placement="below" />`）。
   * 不含 `<articulations>`/`<technical>` 容器——容器由 Note.buildNotations 包裹。
   *  toMusicXml articulationToXmlArticulation。
   */
  override toElement(): ReactElement {
    const ctor = this.constructor as typeof Articulation
    const tag = ctor.xmlTag
    if (isNil(tag)) return el('other-articulation')
    const attrs: Record<string, unknown> = {}
    if (isDefined(this.placement)) attrs.placement = this.placement
    // strong-accent 默认 type="up"
    if (tag === 'strong-accent' && isNil(attrs.type)) attrs.type = 'up'
    return el(tag, attrs)
  }

  protected override _reprInternal(): string {
    return this.name
  }
}

/** 改变音长的装饰法。 */
export class LengthArticulation extends Articulation {
  static className = 'LengthArticulation'
  override tieAttach: 'first' | 'last' = 'last'
}

/** 改变力度的装饰法。 */
export class DynamicArticulation extends Articulation {
  static className = 'DynamicArticulation'
}

/** 改变音高的装饰法。 */
export class PitchArticulation extends Articulation {
  static className = 'PitchArticulation'
}

/** 改变音色的装饰法。 */
export class TimbreArticulation extends Articulation {
  static className = 'TimbreArticulation'
}

/** 演奏技法。 */
export class TechnicalIndication extends Articulation {
  static className = 'TechnicalIndication'
  static override readonly xmlCategory: 'articulations' | 'technical' = 'technical'
}

/** camelCase → 'hyphen name'。 */
function camelToHyphen(s: string): string {
  return s.replace(/([A-Z])/g, ' $1').trim().toLowerCase().replace(/\s+/g, '-')
}
