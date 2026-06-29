import defaultTo from "lodash/defaultTo"
import isDefined from '@engine/common/isDefined'
import type { ReactElement } from 'react'
import { el } from '@engine/musicxml/renderToXml'
import { printObjectStyleAlignAttrs } from '@engine/musicxml/exportStyle'
import { SongXmlObject } from '@engine/base'
import isNil from 'lodash/isNil'

/**
 * 谱号体系。
 *
 * 继承关系：
 * Clef → PitchClef → {GClef, CClef, FClef, TabClef} → 各叶类
 * Clef → PercussionClef / NoClef → JianpuClef
 *
 * 每个叶类只设 sign/line/octaveChange。
 */

/** Clef 配置（octaveChange 覆盖用）。 */
export interface I_ClefOptions {
  /** 八度位移：-1 = 8vb, 1 = 8va。默认 0（不输出 clef-octave-change）。 */
  octaveChange?: number
}

/**
 * 谱号基类。
 *
 * 持有 sign / line / octaveChange，产出 `<clef>` 元素。
 * classSortOrder = 0。
 */
export class Clef extends SongXmlObject {
  static className = 'Clef'
  override classSortOrder = 0

  readonly sign: string | undefined
  line: number | undefined
  private _octaveChange = 0

  constructor(options: { octaveChange?: number } = {}) {
    super()
    if (isDefined(options.octaveChange)) this.octaveChange = options.octaveChange
  }

  get octaveChange(): number {
    return this._octaveChange
  }
  set octaveChange(value: number) {
    this._octaveChange = value
  }

  override toElement(): ReactElement {
    const children: ReactElement[] = []
    if (isDefined(this.sign)) children.push(el('sign', undefined, this.sign))
    if (isDefined(this.line)) children.push(el('line', undefined, this.line))
    if (this.octaveChange !== 0) {
      children.push(el('clef-octave-change', undefined, this.octaveChange))
    }
    // print-style + print-object
    const attrs = printObjectStyleAlignAttrs(this)
    return el('clef', Object.keys(attrs).length > 0 ? attrs : undefined, ...children)
  }

  protected override _reprInternal(): string {
    return `${defaultTo(this.sign, '?')} clef`
  }
}

/**
 * 音高谱号基类。
 * 设 lowestLine=31（E4）。
 *
 * 注：里 octaveChange 变化会联动 lowestLine，但 lowestLine 仅用于音高计算
 * 不影响 toXml 输出，此处暂不还原该联动（保持简单）。
 */
export class PitchClef extends Clef {
  static className = 'PitchClef'
  lowestLine = 31
}

/** G 谱号基类。 */
export class GClef extends PitchClef {
  static className = 'GClef'
  override readonly sign = 'G'
}

/** C 谱号基类。 */
export class CClef extends PitchClef {
  static className = 'CClef'
  override readonly sign = 'C'
}

/** F 谱号基类。 */
export class FClef extends PitchClef {
  static className = 'FClef'
  override readonly sign = 'F'
}

/** Tab 谱号。 */
export class TabClef extends PitchClef {
  static className = 'TabClef'
  override readonly sign = 'TAB'
  override line = 5
}

/**
 * 由 sign 字符串创建谱号（内部用，Part 配置便利层）。
 * 'G'→TrebleClef, 'F'→BassClef, 'C'→AltoClef 等。
 */
export function clefFromSign(sign: string): Clef {
  switch (sign.toUpperCase()) {
    case 'G': return new TrebleClef()
    case 'F': return new BassClef()
    case 'C': return new AltoClef()
    case 'PERCUSSION': return new PercussionClef()
    case 'NONE': return new NoClef()
    default: throw new Error(`未知的谱号 sign：${sign}`)
  }
}

// ---- GClef 叶类 ----

/** 法国小提琴谱号（G on line 1）。 */
export class FrenchViolinClef extends GClef {
  static className = 'FrenchViolinClef'
  override line = 1
  override lowestLine = 33
}

/** 高音谱号（G on line 2）。 */
export class TrebleClef extends GClef {
  static className = 'TrebleClef'
  override line = 2
  override lowestLine = 31
}

/** 高音降八度谱号（吉他/男高音）。 */
export class Treble8vbClef extends TrebleClef {
  static className = 'Treble8vbClef'
  constructor(options: I_ClefOptions = {}) {
    super(options)
    this.octaveChange = -1
    this.lowestLine = 24
  }
}

/** 高音升八度谱号（短笛）。 */
export class Treble8vaClef extends TrebleClef {
  static className = 'Treble8vaClef'
  constructor(options: I_ClefOptions = {}) {
    super(options)
    this.octaveChange = 1
    this.lowestLine = 24
  }
}

/** G 女高音谱号（G on line 3）。 */
export class GSopranoClef extends GClef {
  static className = 'GSopranoClef'
  override line = 3
  override lowestLine = 29
}

// ---- CClef 叶类 ----

/** 女高音谱号（C on line 1）。 */
export class SopranoClef extends CClef {
  static className = 'SopranoClef'
  override line = 1
  override lowestLine = 29
}

/** 次女高音谱号（C on line 2）。 */
export class MezzoSopranoClef extends CClef {
  static className = 'MezzoSopranoClef'
  override line = 2
  override lowestLine = 27
}

/** 中音谱号（C on line 3，中提琴）。 */
export class AltoClef extends CClef {
  static className = 'AltoClef'
  override line = 3
  override lowestLine = 25
}

/** 次中音谱号（C on line 4）。 */
export class TenorClef extends CClef {
  static className = 'TenorClef'
  override line = 4
  override lowestLine = 23
}

/** C 上低音谱号（C on line 5）。 */
export class CBaritoneClef extends CClef {
  static className = 'CBaritoneClef'
  override line = 5
  override lowestLine = 21
}

// ---- FClef 叶类 ----

/** F 上低音谱号（F on line 3）。 */
export class FBaritoneClef extends FClef {
  static className = 'FBaritoneClef'
  override line = 3
  override lowestLine = 21
}

/** 低音谱号（F on line 4）。 */
export class BassClef extends FClef {
  static className = 'BassClef'
  override line = 4
  override lowestLine = 19
}

/** 低音降八度谱号。 */
export class Bass8vbClef extends FClef {
  static className = 'Bass8vbClef'
  constructor(options: I_ClefOptions = {}) {
    super(options)
    this.octaveChange = -1
  }
}

/** 低音升八度谱号。 */
export class Bass8vaClef extends FClef {
  static className = 'Bass8vaClef'
  constructor(options: I_ClefOptions = {}) {
    super(options)
    this.octaveChange = 1
  }
}

/** 倍低音谱号（F on line 5）。 */
export class SubBassClef extends FClef {
  static className = 'SubBassClef'
  override line = 5
  override lowestLine = 17
}

// ---- 特殊谱号 ----

/** 打击谱号。 */
export class PercussionClef extends Clef {
  static className = 'PercussionClef'
  override readonly sign = 'percussion'
}

/** 无谱号。 */
export class NoClef extends Clef {
  static className = 'NoClef'
  override readonly sign: string = 'none'
}

/** 简谱谱号。 */
export class JianpuClef extends NoClef {
  static className = 'JianpuClef'
  override readonly sign = 'jianpu'
}
