/**
 * MusicXmlParser 的无状态 score-meta 解析方法。
 * 从 toSongXml.ts 提取：这些方法不访问实例字段（this），仅读 XML 参数并构造对象。
 *
 * 原 this.xmlMetadata → xmlMetadata，依此类推。类骨架调用处去掉 this. 前缀。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { type I_XmlNode, findChild, findChildren, findText, getAttr, cleanXmlText, applyFontAttrs } from '../../import/xmlUtils'
import { TextBox } from '@engine/text'
import { TextStyle } from '@engine/style'
import { PageLayout, SystemLayout, ScoreLayout } from '@engine/layout'
import { Part } from '@engine/stream/Score'
import type { Score } from '@engine/stream/Score'
import { Instrument, instrumentFromMidiProgram, fromString as instrumentFromString } from '@engine/instrument'
import { numToIntOrFloat } from '@engine/common'

/** 从 <score-partwise> 提取 metadata（ xmlMetadata）。 */
export function xmlMetadata(mxScore: I_XmlNode): string | undefined {
  const work = findChild(mxScore, 'work')
  if (isDefined(work)) {
    const workTitle = findText(work, 'work-title')
    if (isDefined(workTitle)) return workTitle
  }
  const movementTitle = findText(mxScore, 'movement-title')
  return movementTitle
}

/**
 * 把 MusicXML `<credit>` 转为 TextBox。
 *
 * 解析 page 属性、credit-words（多个用 \n 连接）、print-style-align、justify。
 * 空 credit-words（如 Capella 生成）不崩溃，返回空内容。
 */
export function xmlCreditToTextBox(mxCredit: I_XmlNode): TextBox {
  const tb = new TextBox()
  // 清除默认的 align
  const tbStyle = (tb as unknown as { style: Record<string, unknown> }).style
  tbStyle.alignHorizontal = undefined
  tbStyle.alignVertical = undefined

  // page 属性
  const pageAttr = getAttr(mxCredit, 'page')
  ;(tb as unknown as { page: number }).page = isDefined(pageAttr) ? parseInt(pageAttr, 10) : 1

  // 收集所有 credit-words 文本
  const creditWords = findChildren(mxCredit, 'credit-words')
  const content: string[] = []
  for (const cw of creditWords) {
    if (isDefined(cw.textContent) && cw.textContent !== '') {
      content.push(cw.textContent)
    }
  }
  ;(tb as unknown as { content: string }).content = content.join('\n')

  // 取第一个 credit-words 的格式
  if (creditWords.length > 0) {
    const cw1 = creditWords[0]
    applyFontAttrs(cw1, tb.style as unknown as TextStyle)
    const justify = getAttr(cw1, 'justify')
    if (isDefined(justify)) tbStyle.justify = justify
    const halign = getAttr(cw1, 'halign')
    const valign = getAttr(cw1, 'valign')
    if (isDefined(halign)) tbStyle.alignHorizontal = halign
    if (isDefined(valign)) tbStyle.alignVertical = valign
    // default-x/default-y/relative-x/relative-y
    const defaultX = getAttr(cw1, 'default-x')
    const defaultY = getAttr(cw1, 'default-y')
    const relativeX = getAttr(cw1, 'relative-x')
    const relativeY = getAttr(cw1, 'relative-y')
    if (isDefined(defaultX)) tbStyle.absoluteX = parseFloat(defaultX)
    if (isDefined(defaultY)) tbStyle.absoluteY = parseFloat(defaultY)
    if (isDefined(relativeX)) tbStyle.relativeX = parseFloat(relativeX)
    if (isDefined(relativeY)) tbStyle.relativeY = parseFloat(relativeY)
    // credit-type
    const creditType = findChild(mxCredit, 'credit-type')
    if (isDefined(creditType) && isDefined(creditType.textContent)) {
      tbStyle.creditType = creditType.textContent.trim()
    }
    // color
    const color = getAttr(cw1, 'color')
    if (isDefined(color)) tbStyle.color = color
  }
  return tb
}

/**
 * 把 MusicXML `<defaults>` 转为 ScoreLayout。
 *
 * 解析 scaling（millimeters/tenths）、page-layout、system-layout。
 */
export function xmlDefaultsToScoreLayout(mxDefaults: I_XmlNode): ScoreLayout {
  const scoreLayout = new ScoreLayout()
  // scaling
  const mxScaling = findChild(mxDefaults, 'scaling')
  if (isDefined(mxScaling)) {
    const millimeters = findText(mxScaling, 'millimeters')
    const tenths = findText(mxScaling, 'tenths')
    if (isDefined(millimeters)) {
      ;(scoreLayout as unknown as { scalingMillimeters: number }).scalingMillimeters = parseFloat(millimeters)
    }
    if (isDefined(tenths)) {
      ;(scoreLayout as unknown as { scalingTenths: number }).scalingTenths = parseFloat(tenths)
    }
  }
  // page-layout
  const mxPageLayout = findChild(mxDefaults, 'page-layout')
  if (isDefined(mxPageLayout)) {
    const pl = new PageLayout()
    const pageHeight = findText(mxPageLayout, 'page-height')
    const pageWidth = findText(mxPageLayout, 'page-width')
    if (isDefined(pageHeight)) {
      ;(pl as unknown as { pageHeight: number }).pageHeight = parseFloat(pageHeight)
    }
    if (isDefined(pageWidth)) {
      ;(pl as unknown as { pageWidth: number }).pageWidth = parseFloat(pageWidth)
    }
    ;(scoreLayout as unknown as { pageLayout: PageLayout }).pageLayout = pl
  }
  // system-layout
  const mxSystemLayout = findChild(mxDefaults, 'system-layout')
  if (isDefined(mxSystemLayout)) {
    const sl = new SystemLayout()
    const sysDistance = findText(mxSystemLayout, 'system-distance')
    const topSysDistance = findText(mxSystemLayout, 'top-system-distance')
    if (isDefined(sysDistance)) {
      ;(sl as unknown as { systemDistance: number }).systemDistance = parseFloat(sysDistance)
    }
    if (isDefined(topSysDistance)) {
      ;(sl as unknown as { topSystemDistance: number }).topSystemDistance = parseFloat(topSysDistance)
    }
    ;(scoreLayout as unknown as { systemLayout: SystemLayout }).systemLayout = sl
  }
  return scoreLayout
}

/**
 * 解析 <appearance> 的 line-width / note-size / distance / other-appearance
 * 到 style 对象。
 */
export function xmlAppearanceToStyle(
  mxAppearance: I_XmlNode,
  stStyle: {
    lineWidths: Array<[string, number]>
    noteSizes: Array<[string, number]>
    distances: Array<[string, number]>
    otherAppearances: Array<[string, string]>
  },
): void {
  for (const mxLineWidth of findChildren(mxAppearance, 'line-width')) {
    const lwType = getAttr(mxLineWidth, 'type')
    const lwText = mxLineWidth.textContent
    if (isDefined(lwType) && isDefined(lwText)) {
      stStyle.lineWidths.push([lwType, numToIntOrFloat(lwText)])
    }
  }
  for (const mxNoteSize of findChildren(mxAppearance, 'note-size')) {
    const nsType = getAttr(mxNoteSize, 'type')
    const nsText = mxNoteSize.textContent
    if (isDefined(nsType) && isDefined(nsText)) {
      stStyle.noteSizes.push([nsType, numToIntOrFloat(nsText)])
    }
  }
  for (const mxDistance of findChildren(mxAppearance, 'distance')) {
    const dType = getAttr(mxDistance, 'type')
    const dText = mxDistance.textContent
    if (isDefined(dType) && isDefined(dText)) {
      stStyle.distances.push([dType, numToIntOrFloat(dText)])
    }
  }
  for (const mxOther of findChildren(mxAppearance, 'other-appearance')) {
    const oType = getAttr(mxOther, 'type')
    const oValue = defaultTo(mxOther.textContent, '')
    if (isDefined(oType)) {
      stStyle.otherAppearances.push([oType, oValue])
    }
  }
}

/**
 * 从 <defaults> 提取 appearance / font 信息到 score.style
 * 。
 * 含 <appearance>、<music-font>、<word-font>、<lyric-font>（多个）、<lyric-language>。
 */
export function styleFromXmlDefaults(mxDefaults: I_XmlNode, score: { style: unknown }): void {
  const stStyle = score.style as unknown as {
    lineWidths: Array<[string, number]>
    noteSizes: Array<[string, number]>
    distances: Array<[string, number]>
    otherAppearances: Array<[string, string]>
    musicFont?: TextStyle
    wordFont?: TextStyle
    lyricFonts: Array<[string, TextStyle]>
    lyricLanguages: Array<[string, string]>
  }

  const mxAppearance = findChild(mxDefaults, 'appearance')
  if (isDefined(mxAppearance)) {
    xmlAppearanceToStyle(mxAppearance, stStyle)
  }

  // music-font → TextStyle
  const mxMusicFont = findChild(mxDefaults, 'music-font')
  if (isDefined(mxMusicFont)) {
    const ts = new TextStyle()
    applyFontAttrs(mxMusicFont, ts)
    stStyle.musicFont = ts
  }

  // word-font → TextStyle
  const mxWordFont = findChild(mxDefaults, 'word-font')
  if (isDefined(mxWordFont)) {
    const ts = new TextStyle()
    applyFontAttrs(mxWordFont, ts)
    stStyle.wordFont = ts
  }

  // lyric-font（多个）→ [name, TextStyle]
  for (const mxLyricFont of findChildren(mxDefaults, 'lyric-font')) {
    const ts = new TextStyle()
    applyFontAttrs(mxLyricFont, ts)
    stStyle.lyricFonts.push([defaultTo(getAttr(mxLyricFont, 'name'), ''), ts])
  }

  // lyric-language（多个）→ [name, lang]
  for (const mxLyricLang of findChildren(mxDefaults, 'lyric-language')) {
    let lang = 'en'
    // xml:lang 属性可能以 "xml:lang" 或命名空间前缀出现
    const direct = getAttr(mxLyricLang, 'xml:lang')
    if (isDefined(direct)) {
      lang = direct
    } else {
      for (const key of Object.keys(mxLyricLang.attributes)) {
        if (key.endsWith('}lang') || key === 'lang') {
          lang = mxLyricLang.attributes[key]
          break
        }
      }
    }
    stStyle.lyricLanguages.push([defaultTo(getAttr(mxLyricLang, 'name'), ''), lang])
  }
}

/**
 * 解析 `<score-part>` 完整属性。
 * 含 part-name/part-abbreviation/print-object/groups。
 */
export function parseScorePart(mxScorePart: I_XmlNode): {
  partName: string | undefined
  partAbbreviation: string | undefined
  printPartName: boolean
  printPartAbbreviation: boolean
  partId: string | undefined
} {
  const partName = cleanXmlText(findText(mxScorePart, 'part-name'))
  const partAbbreviation = cleanXmlText(findText(mxScorePart, 'part-abbreviation'))
  const mxPartName = findChild(mxScorePart, 'part-name')
  const mxPartAbbr = findChild(mxScorePart, 'part-abbreviation')
  const printPartName = isNil(mxPartName) ? true : getAttr(mxPartName, 'print-object') !== 'no'
  const printPartAbbreviation = isNil(mxPartAbbr) ? true : getAttr(mxPartAbbr, 'print-object') !== 'no'
  return {
    partName,
    partAbbreviation,
    printPartName,
    printPartAbbreviation,
    partId: getAttr(mxScorePart, 'id'),
  }
}

/**
 * 从 <score-part> 的 <score-instrument>/<midi-instrument> 创建默认 Instrument
 * 。
 *
 * - 优先用 midi-program 创建（_adjustMidiData: program-1）
 * - 若有 instrument-name 且其 midiProgram 与 midi 匹配（或是 Piano），改用 name 推断
 * - 设置 instrumentName/instrumentAbbreviation/instrumentSound/partName/partAbbreviation
 */
export function getDefaultInstrument(mxScorePart: I_XmlNode, part: Part): Instrument | undefined {
  const adjustMidiData = (mc: string): number => {
    let n = parseInt(mc, 10) - 1
    if (n < 0) n = 0  // 0-indexed pianos
    return n
  }

  let inst: Instrument | undefined
  const mxMidiInstr = findChild(mxScorePart, 'midi-instrument')
  if (isDefined(mxMidiInstr)) {
    const midiProgramText = findText(mxMidiInstr, 'midi-program')
    if (isDefined(midiProgramText)) {
      try {
        inst = instrumentFromMidiProgram(adjustMidiData(midiProgramText))
      } catch {
        inst = new Instrument()
      }
      const midiChannel = findText(mxMidiInstr, 'midi-channel')
      if (isDefined(midiChannel) && isDefined(inst)) {
        ;(inst as unknown as { midiChannel: number }).midiChannel = adjustMidiData(midiChannel)
      }
    }
  }
  if (isNil(inst)) {
    inst = new Instrument()
  }

  // score-instrument → 按 instrument-name 重分类
  const mxScoreInstr = findChild(mxScorePart, 'score-instrument')
  if (isDefined(mxScoreInstr)) {
    const instrName = cleanXmlText(findText(mxScoreInstr, 'instrument-name'))
    if (isDefined(instrName)) {
      const fromName = instrumentFromString(instrName)
      if (isDefined(fromName)) {
        // midiProgram 匹配或是 Piano 时改用 name 推断
        const fromNameProg = (fromName as unknown as { midiProgram?: number }).midiProgram
        const instProg = (inst as unknown as { midiProgram?: number }).midiProgram
        const isPiano = inst.classes.includes('Piano') || inst.classes.includes('KeyboardInstrument')
        if (fromNameProg === instProg || isPiano) {
          inst = fromName
        }
      }
    }
  }

  // partId / partName / partAbbreviation
  ;(inst as unknown as { partName: string | undefined }).partName = part.name
  const partAbbr = (part as unknown as { abbreviation?: string }).abbreviation
  ;(inst as unknown as { partAbbreviation: string | undefined }).partAbbreviation = partAbbr

  // score-instrument 完整属性：instrument-name/abbreviation/sound
  if (isDefined(mxScoreInstr)) {
    const instrName = cleanXmlText(findText(mxScoreInstr, 'instrument-name'))
    if (isDefined(instrName)) inst.instrumentName = instrName
    const instrAbbr = cleanXmlText(findText(mxScoreInstr, 'instrument-abbreviation'))
    if (isDefined(instrAbbr)) {
      ;(inst as unknown as { instrumentAbbreviation: string }).instrumentAbbreviation = instrAbbr
    }
    const instrSound = findText(mxScoreInstr, 'instrument-sound')
    if (isDefined(instrSound)) inst.instrumentSound = instrSound
  }

  return inst
}

/**
 * 解析所有 `<credit>` 元素并插入 TextBox 到 score。
 * 每个 credit → xmlCreditToTextBox。
 */
export function parseCredits(mxScore: I_XmlNode, score: Score): void {
  const mxCredits = findChildren(mxScore, 'credit')
  for (const mxCredit of mxCredits) {
    const tb = xmlCreditToTextBox(mxCredit)
    score.insert(0, tb as never)
  }
}
