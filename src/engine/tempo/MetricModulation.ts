import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { MetronomeMark } from './MetronomeMark'

/**
 * MetricModulation —— 拍子转换。
 *
 * 表示两个 MetronomeMark 间的等价关系（如 quarter=eighth）。导出为
 * `<direction><direction-type><metronome parentheses="no"><beat-unit>...
 * </beat-unit><beat-unit>...</beat-unit></metronome></direction-type></direction>`
 * 。
 */
export class MetricModulation extends SongXmlObject {
  static className = 'MetricModulation'
  override classSortOrder = -24
  /** 旧速度。 */
  oldMetronome: MetronomeMark | undefined
  /** 新速度。 */
  newMetronome: MetronomeMark | undefined
  /** 是否加括号。 */
  parentheses = false
  /** 位置。 */
  placement: 'above' | 'below' | undefined = 'above'

  /**
   * 产出 `<metronome parentheses="no"><beat-unit>old</beat-unit>
   * <beat-unit>new</beat-unit></metronome>` 包在 direction 内。
   */
  override toElement(): ReactElement {
    const metroChildren: ReactElement[] = []
    const subs = [this.oldMetronome, this.newMetronome]
    for (const sub of subs) {
      if (isNil(sub)) continue
      metroChildren.push(el('beat-unit', undefined, sub.beatUnit))
    }
    const metroAttrs: Record<string, unknown> = {
      parentheses: this.parentheses ? 'yes' : 'no',
    }
    return el('direction',
      { placement: defaultTo(this.placement, 'above') },
      el('direction-type', undefined,
        el('metronome', metroAttrs, ...metroChildren),
      ),
    )
  }

  protected override _reprInternal(): string {
    const old = isNil(this.oldMetronome) ? '?' : `${this.oldMetronome.beatUnit}`
    const ns = isNil(this.newMetronome) ? '?' : `${this.newMetronome.beatUnit}`
    return `${old}=${ns}`
  }
}
