import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import { Spanner } from '@engine/spanner/Spanner'
import defaultTo from 'lodash/defaultTo'
import isNil from 'lodash/isNil'

/**
 * 布局模块。
 *
 * LayoutBase: 所有布局对象的基类。
 * ScoreLayout/PageLayout/SystemLayout/StaffLayout: 页面/系统/谱表布局。
 * StaffGroup: 谱表组（Spanner 子类，在 spanner 模块也有引用）。
 */

/** LayoutBase。 */
export abstract class LayoutBase extends SongXmlObject {
  static className = 'LayoutBase'
  override classSortOrder = -10
  abstract override toElement(): ReactElement
}

/** ScoreLayout 配置。 */
export interface I_ScoreLayoutConfig {
  scalingMillimeters?: number
  scalingTenths?: number
  musicFont?: string
  wordFont?: string
  pageLayout?: PageLayout
  systemLayout?: SystemLayout
  staffLayoutList?: StaffLayout[]
}

/** ScoreLayout。 */
export class ScoreLayout extends LayoutBase {
  static className = 'ScoreLayout'
  scalingMillimeters: number | undefined
  scalingTenths: number | undefined
  pageLayout: PageLayout | undefined
  systemLayout: SystemLayout | undefined
  staffLayoutList: StaffLayout[] = []
  musicFont: string | undefined
  wordFont: string | undefined

  constructor(config: I_ScoreLayoutConfig = {}) {
    super()
    this.scalingMillimeters = config.scalingMillimeters
    this.scalingTenths = config.scalingTenths
    this.pageLayout = config.pageLayout
    this.systemLayout = config.systemLayout
    this.musicFont = config.musicFont
    this.wordFont = config.wordFont
    if (isDefined(config.staffLayoutList)) this.staffLayoutList = config.staffLayoutList
  }

  /** tenths → 毫米转换。 */
  tenthsToMillimeters(tenths: number): number {
    if (isNil(this.scalingMillimeters) || isNil(this.scalingTenths)) return 0
    return Math.round((this.scalingMillimeters / this.scalingTenths) * tenths * 1e6) / 1e6
  }

  override toElement(): ReactElement {
    const children: ReactElement[] = []
    if (isDefined(this.scalingMillimeters) && isDefined(this.scalingTenths)) {
      children.push(
        el('scaling', undefined,
          el('millimeters', undefined, this.scalingMillimeters),
          el('tenths', undefined, this.scalingTenths),
        ),
      )
    }
    return el('defaults', undefined, ...children)
  }
}

/** PageLayout 配置。 */
export interface I_PageLayoutConfig {
  pageNumber?: number
  leftMargin?: number
  rightMargin?: number
  topMargin?: number
  bottomMargin?: number
  pageHeight?: number
  pageWidth?: number
  isNew?: boolean
}

/** PageLayout。 */
export class PageLayout extends LayoutBase {
  static className = 'PageLayout'
  pageNumber: number | undefined
  leftMargin: number | undefined
  rightMargin: number | undefined
  topMargin: number | undefined
  bottomMargin: number | undefined
  pageHeight: number | undefined
  pageWidth: number | undefined
  isNew: boolean | undefined

  constructor(config: I_PageLayoutConfig = {}) {
    super()
    this.pageNumber = config.pageNumber
    this.leftMargin = config.leftMargin
    this.rightMargin = config.rightMargin
    this.topMargin = config.topMargin
    this.bottomMargin = config.bottomMargin
    this.pageHeight = config.pageHeight
    this.pageWidth = config.pageWidth
    this.isNew = config.isNew
  }

  override toElement(): ReactElement {
    const attrs: Record<string, unknown> = {}
    if (isDefined(this.pageNumber)) attrs['page-number'] = this.pageNumber
    const children: ReactElement[] = []
    if (isDefined(this.pageHeight)) children.push(el('page-height', undefined, this.pageHeight))
    if (isDefined(this.pageWidth)) children.push(el('page-width', undefined, this.pageWidth))
    if (isDefined(this.leftMargin)) children.push(el('left-margin', undefined, this.leftMargin))
    if (isDefined(this.rightMargin)) children.push(el('right-margin', undefined, this.rightMargin))
    if (isDefined(this.topMargin)) children.push(el('top-margin', undefined, this.topMargin))
    if (isDefined(this.bottomMargin)) children.push(el('bottom-margin', undefined, this.bottomMargin))
    return el('page-layout', attrs, ...children)
  }
}

/** SystemLayout 配置。 */
export interface I_SystemLayoutConfig {
  systemDistance?: number
  topSystemDistance?: number
  leftMargin?: number
  rightMargin?: number
  isNew?: boolean
}

/** SystemLayout。 */
export class SystemLayout extends LayoutBase {
  static className = 'SystemLayout'
  systemDistance: number | undefined
  topSystemDistance: number | undefined
  leftMargin: number | undefined
  rightMargin: number | undefined
  isNew: boolean | undefined

  constructor(config: I_SystemLayoutConfig = {}) {
    super()
    this.systemDistance = config.systemDistance
    this.topSystemDistance = config.topSystemDistance
    this.leftMargin = config.leftMargin
    this.rightMargin = config.rightMargin
    this.isNew = config.isNew
  }

  override toElement(): ReactElement {
    const children: ReactElement[] = []
    if (isDefined(this.topSystemDistance)) children.push(el('top-system-distance', undefined, this.topSystemDistance))
    if (isDefined(this.systemDistance)) children.push(el('system-distance', undefined, this.systemDistance))
    if (isDefined(this.leftMargin)) children.push(el('left-margin', undefined, this.leftMargin))
    if (isDefined(this.rightMargin)) children.push(el('right-margin', undefined, this.rightMargin))
    return el('system-layout', undefined, ...children)
  }
}

/** StaffLayout 配置。 */
export interface I_StaffLayoutConfig {
  number?: number
  staffDistance?: number
  staffLines?: number
  isNew?: boolean
}

/** StaffLayout。 */
export class StaffLayout extends LayoutBase {
  static className = 'StaffLayout'
  number: number = 1
  staffDistance: number | undefined
  staffLines: number | undefined
  isNew: boolean | undefined
  /** 谱表大小。 */
  staffSize: number | undefined
  /** 谱表隐藏。 */
  hidden: boolean | undefined
  /** 谱表类型。 */
  staffType: string | undefined

  constructor(config: I_StaffLayoutConfig = {}) {
    super()
    this.number = defaultTo(config.number, 1)
    this.staffDistance = config.staffDistance
    this.staffLines = config.staffLines
    this.isNew = config.isNew
  }

  override toElement(): ReactElement {
    const attrs: Record<string, unknown> = {}
    if (this.number !== 1) attrs.number = this.number
    const children: ReactElement[] = []
    if (isDefined(this.staffDistance)) children.push(el('staff-distance', undefined, this.staffDistance))
    return el('staff-layout', attrs, ...children)
  }
}

// ---- StaffGroup----

/** StaffGroup 异常。 */
export class StaffGroupException extends Error {
  static className = 'StaffGroupException'
  constructor(message: string) { super(message); this.name = 'StaffGroupException' }
}

/** StaffGroup 符号类型。 */
export type T_StaffGroupSymbol = 'bracket' | 'line' | 'brace' | 'square' | undefined

/** barTogether 类型。 */
export type T_BarTogether = boolean | null | 'Mensurstrich'

/**
 * 谱表组。
 *
 * 继承 Spanner，定义一组 Part 应一起显示（括号/花括号）。
 * MusicXML 的 `<part-group>` 由此导出。
 *
 *
 */
export class StaffGroup extends Spanner {
  static className = 'StaffGroup'
  /** 组名。 */
  name: string | undefined
  /** 组缩写。 */
  abbreviation: string | undefined
  private _symbol: T_StaffGroupSymbol = undefined
  private _barTogether: T_BarTogether = true

  constructor(
    spannedElements: SongXmlObject[] = [],
    {
      name,
      barTogether = true,
      abbreviation,
      symbol,
    }: {
      name?: string
      barTogether?: T_BarTogether
      abbreviation?: string
      symbol?: T_StaffGroupSymbol
    } = {},
  ) {
    super(spannedElements)
    this.name = defaultTo(name, abbreviation)
    this.abbreviation = abbreviation
    this.symbol = symbol
    this._barTogether = barTogether
  }

  /** 符号。 */
  get symbol(): T_StaffGroupSymbol { return this._symbol }
  set symbol(value: T_StaffGroupSymbol) {
    if (isNil(value) || ['bracket', 'line', 'brace', 'square'].includes(value)) {
      this._symbol = value
    }
  }

  /** 小节线是否贯通。 */
  get barTogether(): T_BarTogether { return this._barTogether }
  set barTogether(value: T_BarTogether | 'yes' | 'no') {
    if (value === 'yes') this._barTogether = true
    else if (value === 'no') this._barTogether = false
    else this._barTogether = value as T_BarTogether
  }
}
