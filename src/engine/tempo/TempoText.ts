import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

/**
 * TempoText —— 文本速度标记。
 *
 * 如 'Allegro'/'Adagio'。导出为 `<direction><direction-type>
 * <words font-weight="bold">text</words></direction-type></direction>`
 * 。
 *
 * 实测：TempoText('Allegro') →
 *   <direction><direction-type><words default-y="45" font-weight="bold">Allegro</words>
 *   </direction-type></direction>
 */
export class TempoText extends SongXmlObject {
  static className = 'TempoText'
  override classSortOrder = -25
  /** 显示文本。 */
  private _text: string
  /** 位置。 */
  placement: 'above' | 'below' | undefined = 'above'
  /** 是否加粗。 */
  fontWeight: 'bold' | 'normal' = 'bold'

  constructor(text: string = '') {
    super()
    this._text = text
  }

  /** 文本内容。 */
  get text(): string { return this._text }
  set text(value: string) { this._text = value }

  /**
   * 产出 `<direction><direction-type><words font-weight="bold">text</words>
   * </direction-type></direction>`。
   */
  override toElement(): ReactElement {
    const wordsAttrs: Record<string, unknown> = {}
    if (this.fontWeight === 'bold') wordsAttrs['font-weight'] = 'bold'
    const directionTypeChildren: ReactElement[] = [
      el('words', Object.keys(wordsAttrs).length > 0 ? wordsAttrs : undefined, this._text),
    ]
    return el('direction',
      { placement: defaultTo(this.placement, 'above') },
      el('direction-type', undefined, ...directionTypeChildren),
    )
  }

  protected override _reprInternal(): string {
    return isNil(this._text) ? '' : `'${this._text}'`
  }
}
