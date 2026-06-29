import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import isArray from 'lodash/isArray'
import isNil from 'lodash/isNil'

/**
 * 连接线基类。
 *
 * Spanner 跨越多个音符（有起始和结束锚点），如 Slur/Crescendo/Diminuendo。
 * MusicXML 里用 `<notations><slur type="start"/></notations>` 在起始音
 * `<notations><slur type="stop"/></notations>` 在结束音表示。
 *
 * 构造接受 `*spannedElements`（单个对象或数组）。
 */

/** Spanner 配置。 */
export interface I_SpannerConfig {
  placement?: 'above' | 'below'
}

export class Spanner extends SongXmlObject {
  static className = 'Spanner'
  override classSortOrder = 40

  /** 跨越的元素列表。 */
  protected _spannedElements: SongXmlObject[] = []
  placement: 'above' | 'below' | undefined
  /** MusicXML local id（如 '1'）。 */
  idLocal: string | undefined
  /**
   * 完成状态标志。
   *
   * 导入配对时，stop 端出现即置 true；getByCompleteStatus 按此精确匹配
   * 用于把已配对完成的 spanner 收集进 part Stream。
   */
  completeStatus = false

  constructor(
    spannedElements?: SongXmlObject | SongXmlObject[],
    config: I_SpannerConfig = {},
  ) {
    super()
    this.placement = config.placement
    if (isDefined(spannedElements)) {
      this.addSpannedElements(spannedElements)
    }
  }

  /**
   * 添加跨越的元素。
   *
   * 同时维护反向引用：把 `this` 登记进被跨越元素的 `spannerSites`
   * 使被跨越元素能通过 `getSpannerSites` 反查到本 Spanner。
   * ：元素被 coreAppend 进 spannerStorage Stream 时
   * 该 Stream 自动登记进元素的 sites。JS 用 spannerSites 数组替代。
   * 已存在则不重复登记（与 hasSpannedElement 去重一致）。
   */
  addSpannedElements(elements: SongXmlObject | SongXmlObject[]): void {
    const list = isArray(elements) ? elements : [elements]
    for (const el of list) {
      if (isNil(el)) continue
      // 去重：已存在则不重复添加
      if (this.hasSpannedElement(el)) continue
      this._spannedElements.push(el)
      // 反向引用登记（去重）
      if (!el.spannerSites.includes(this)) {
        el.spannerSites.push(this)
      }
    }
  }

  /** 获取跨越的元素。 */
  getSpannedElements(): SongXmlObject[] {
    return this._spannedElements
  }

  /** 第一个元素。 */
  getFirst(): SongXmlObject | undefined {
    return this._spannedElements[0]
  }

  /** 最后一个元素。 */
  getLast(): SongXmlObject | undefined {
    return this._spannedElements[this._spannedElements.length - 1]
  }

  /**
   * 产出起始锚点的 notations（如 `<slur type="start"/>`）。
   * 子类覆盖。
   */
  toStartElement(): ReactElement {
    return el('spanner-start')
  }

  /**
   * 产出结束锚点的 notations（如 `<slur type="stop"/>`）。
   * 子类覆盖。
   */
  toStopElement(): ReactElement {
    return el('spanner-stop')
  }

  /** Spanner 本身在 Stream 里不直接产出 XML（由锚点元素产出）。 */
  override toElement(): ReactElement {
    return el('spanner')
  }

  protected override _reprInternal(): string {
    const n = this._spannedElements.length
    return `${n} element${n !== 1 ? 's' : ''}`
  }

// ============================================================================
// Spanner 方法补全
// ============================================================================

  /**
   * 按类过滤跨越的元素。
   */
  getSpannedElementsByClass(className: string): SongXmlObject[] {
    return this._spannedElements.filter(e => e.classes.includes(className))
  }

  /**
   * 获取跨越元素的 id 列表。
   */
  getSpannedElementIds(): Array<string | number | undefined> {
    return this._spannedElements.map(e => e.id)
  }

  /**
   * 在开头插入元素。
   *
   * 若元素已存在则不重复添加、也不移动（no-op）
   * 否则 addSpannedElements 后再把它从末尾移到开头。
   * 用于 MusicXML 导入：direction 中的 wedge/ottava 先于起始音出现
   * 起始音到达后需插到 spanner 最前。
   */
  insertFirstSpannedElement(element: SongXmlObject): void {
    const origNumElements = this._spannedElements.length
    this.addSpannedElements(element)
    if (origNumElements === 0) {
      // 空列表时已是首位，无需移动
      return
    }
    // 末尾是刚加入的元素（若已是成员则 addSpannedElements 是 no-op，末尾不是它）
    const last = this._spannedElements[this._spannedElements.length - 1]
    if (last === element) {
      this._spannedElements.pop()
      this._spannedElements.unshift(element)
    }
  }

  /**
   * 是否包含某元素。
   */
  hasSpannedElement(element: SongXmlObject): boolean {
    return this._spannedElements.includes(element)
  }

  /**
   * 替换跨越的元素。
   * 同步维护反向引用：移除旧元素的 spannerSites，登记新元素。
   */
  replaceSpannedElement(old: SongXmlObject, replacement: SongXmlObject): void {
    const idx = this._spannedElements.indexOf(old)
    if (idx >= 0) {
      this._spannedElements[idx] = replacement
      // 移除旧元素的反向引用（若旧元素不再被本 Spanner 跨越）
      if (!this._spannedElements.includes(old)) {
        const i = old.spannerSites.indexOf(this)
        if (i >= 0) old.spannerSites.splice(i, 1)
      }
      // 登记新元素的反向引用（去重）
      if (!replacement.spannerSites.includes(this)) {
        replacement.spannerSites.push(this)
      }
    }
  }

  /**
   * 填充元素到指定数量。
   * 用 undefined 填充不足的部分。
   */
  fill(count: number): void {
    while (this._spannedElements.length < count) {
      this._spannedElements.push(undefined as unknown as SongXmlObject)
    }
  }

  /**
   * 是否为第一个跨越元素。
   */
  isFirst(element: SongXmlObject): boolean {
    return this._spannedElements[0] === element
  }

  /**
   * 是否为最后一个跨越元素。
   */
  isLast(element: SongXmlObject): boolean {
    return this._spannedElements[this._spannedElements.length - 1] === element
  }


}
