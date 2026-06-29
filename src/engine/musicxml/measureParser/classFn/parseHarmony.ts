/**
 * parseHarmony 全家：MusicXML <harmony> → ChordSymbol + offset/insert 工具。
 * 从 MeasureParser 提取（music12 风格）。
 *
 * 依赖实例状态：
 * - parseHarmony / xmlToOffset: 需 divisions。
 * - insertCoreAndRef: 需 addToStaffReference（通过 parser 调委托桩）。
 * - xmlTransposeToInterval: 纯函数。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { type I_XmlNode, findChild, findChildren, findText, getAttr } from '../../import/xmlUtils'
import { setPrintStyle, setPrintObject } from '../styleHelpers'
import { CHORD_ALIASES, xmlKindToKindStr } from '../../import/importHelpers'
import { Measure } from '@engine/stream/measure'
import { tryHarmony } from '@engine/registry'
import type { SongXmlObject } from '@engine/base'

/** MeasureParser 上本模块用到的字段子集。 */
interface HarmonyParserLike {
  divisions: number
  addToStaffReference(staffSource: I_XmlNode | undefined, scoreObj: SongXmlObject): void
}

/**
 * 把 MusicXML `<transpose>` 转为 Interval。
 *
 * 解析 diatonic/chromatic/octave-change，转成 Interval。
 * 简化：若同时有 diatonic+chromatic，用 chromatic+octaveChange 作为半音数构造
 * （足够用于 toSoundingPitch/toWrittenPitch，diatonic 用于音名选择但本库简化）。
 */
export function xmlTransposeToInterval(mxTranspose: I_XmlNode): { semitones: number; diatonic: number } {
  const mxDiatonic = findChild(mxTranspose, 'diatonic')
  const mxChromatic = findChild(mxTranspose, 'chromatic')
  const mxOctaveChange = findChild(mxTranspose, 'octave-change')
  let diatonicStep = 0
  let chromaticStep = 0
  if (isDefined(mxDiatonic) && isDefined(mxDiatonic.textContent)) {
    diatonicStep = defaultTo(parseInt(mxDiatonic.textContent, 10), 0)
  }
  if (isDefined(mxChromatic) && isDefined(mxChromatic.textContent)) {
    chromaticStep = defaultTo(parseInt(mxChromatic.textContent, 10), 0)
  }
  // octave change 同时影响 diatonic（×7）和 chromatic（×12）
  if (isDefined(mxOctaveChange) && isDefined(mxOctaveChange.textContent)) {
    const oc = defaultTo(parseInt(mxOctaveChange.textContent, 10), 0)
    diatonicStep += 7 * oc
    chromaticStep += 12 * oc
  }
  return { semitones: chromaticStep, diatonic: diatonicStep }
}

/**
 * 从 mxObj 中找 <offset> 并转为 quarterLength。
 * `<offset>100</offset>` + divisions=40 → 2.5。
 */
export function xmlToOffset(parser: HarmonyParserLike, mxObj: I_XmlNode): number {
  const mxOffset = findChild(mxObj, 'offset')
  if (isNil(mxOffset) || isNil(mxOffset.textContent)) return 0.0
  const offsetVal = parseFloat(mxOffset.textContent.trim())
  if (isNaN(offsetVal)) return 0.0
  return offsetVal / parser.divisions
}

/**
 * 解析 <harmony>。
 * 返回 ChordSymbol 对象，支持完整的 root/kind/bass/degree/inversion/offset/placement 解析。
 */
export function parseHarmony(parser: HarmonyParserLike, mxHarmony: I_XmlNode): SongXmlObject | undefined {
  // 延迟获取 ChordSymbol 构造器（registry，避免循环依赖）
  const chordMod = tryHarmony()
  if (isNil(chordMod)) return undefined

  // ---- kind----
  const mxKind = findChild(mxHarmony, 'kind')
  let chordKind = ''
  let chordKindStr = ''
  if (isDefined(mxKind)) {
    const kindText = defaultTo(mxKind.textContent, '').trim()
    if (kindText !== '') chordKind = kindText
  }
  // CHORD_ALIASES
  if (chordKind in CHORD_ALIASES) {
    chordKind = CHORD_ALIASES[chordKind]
  }
  // <kind text="..."> 属性 → chordKindStr
  if (isDefined(mxKind)) {
    const kindTextAttr = getAttr(mxKind, 'text')
    if (isDefined(kindTextAttr) && !(kindTextAttr === '' && chordKind !== 'none')) {
      chordKindStr = kindTextAttr
    }
  }

  // ---- bass----
  const mxBass = findChild(mxHarmony, 'bass')
  let bassStr: string | undefined
  if (isDefined(mxBass)) {
    const bStep = findText(mxBass, 'bass-step')
    if (isDefined(bStep)) {
      const bAlterStr = findText(mxBass, 'bass-alter')
      // bass-alter 支持整数/浮点 → accidental modifier
      let bassMod = ''
      if (isDefined(bAlterStr)) {
        const bAlter = parseFloat(bAlterStr)
        if (!isNaN(bAlter)) {
          bassMod = bAlter > 0 ? '#'.repeat(bAlter) : bAlter < 0 ? '-'.repeat(-bAlter) : ''
        }
      }
      bassStr = bStep + bassMod
    }
  }

  // ---- inversion----
  const mxInversion = findChild(mxHarmony, 'inversion')
  let inversion: number | undefined
  if (isDefined(mxInversion)) {
    const invText = mxInversion.textContent
    if (isDefined(invText) && invText.trim() !== '') {
      inversion = parseInt(invText, 10)
    }
  }

  // ---- root----
  const mxRoot = findChild(mxHarmony, 'root')
  let rootStr = 'C'
  if (isDefined(mxRoot)) {
    const mxRS = findChild(mxRoot, 'root-step')
    // root-step 可能有 text 内容或 text= 属性
    let step = defaultTo(mxRS?.textContent, '')
    if (step === '' && isDefined(mxRS)) {
      step = defaultTo(getAttr(mxRS, 'text'), '')
    }
    if (step !== '') {
      // root-alter：支持整数/浮点
      const alterStr = findText(mxRoot, 'root-alter')
      let rootMod = ''
      if (isDefined(alterStr)) {
        const alter = parseFloat(alterStr)
        if (!isNaN(alter)) {
          rootMod = alter > 0 ? '#'.repeat(alter) : alter < 0 ? '-'.repeat(-alter) : ''
        }
      }
      rootStr = step + rootMod
    }
  }

  // ---- placement----
  const placement = getAttr(mxHarmony, 'placement') as 'above' | 'below' | undefined

  // ---- 构造 ChordSymbol ----
  const cs = new chordMod.ChordSymbol({
    root: rootStr,
    kind: xmlKindToKindStr(chordKind),
    bass: bassStr,
    chordKind,
    chordKindStr,
    inversion,
    placement,
  })

  // ---- degree----
  const mxDegrees = findChildren(mxHarmony, 'degree')
  for (const mxDegree of mxDegrees) {
    const hd = new chordMod.ChordStepModification()
    const degValue = findText(mxDegree, 'degree-value')
    if (isDefined(degValue)) {
      hd.degree = parseInt(degValue, 10)
    }
    if (isNil(hd.degree)) continue  //
    const degAlter = findText(mxDegree, 'degree-alter')
    if (isDefined(degAlter)) {
      hd.interval = defaultTo(parseInt(degAlter, 10), 0)
    }
    const degType = findText(mxDegree, 'degree-type')
    if (isDefined(degType)) {
      hd.modType = degType
    }
    // addChordStepModification
    ;(cs as unknown as { addChordStepModification: (hd: unknown) => void }).addChordStepModification(hd)
  }

  // ---- offset----
  const mxOffset = findChild(mxHarmony, 'offset')
  if (isDefined(mxOffset)) {
    const offsetText = mxOffset.textContent
    if (isDefined(offsetText) && offsetText.trim() !== '') {
      const soundOffset = parseInt(offsetText, 10) / parser.divisions
      if (!isNaN(soundOffset)) {
        cs.offset = soundOffset
      }
    }
  }

  // ---- print-style + print-object----
  setPrintStyle(mxHarmony, cs)
  setPrintObject(mxHarmony, cs)

  return cs
}

/** xmlToChordSymbol 是 parseHarmony 的别名。 */
export function xmlToChordSymbol(parser: HarmonyParserLike, mxHarmony: I_XmlNode): SongXmlObject | undefined {
  return parseHarmony(parser, mxHarmony)
}

/**
 * 解析 `<harmony>` 并插入 measure。
 */
export function xmlHarmony(parser: HarmonyParserLike, mxHarmony: I_XmlNode, measure: Measure, measureOffset: number): void {
  const cs = xmlToChordSymbol(parser, mxHarmony)
  if (isNil(cs)) return
  const chordOffset = xmlToOffset(parser, mxHarmony)
  cs.offset = measureOffset + chordOffset
  measure.insert(cs.offset, cs as never)
}

/**
 * 把对象插入 measure/staff 并登记 staffReference。
 *
 * 简化：直接按 offset insert 到 measure + addToStaffReference。
 */
export function insertCoreAndRef(parser: HarmonyParserLike, offset: number, staffSource: I_XmlNode | undefined, scoreObj: SongXmlObject): void {
  scoreObj.offset = offset
  // staffReference 登记
  parser.addToStaffReference(staffSource, scoreObj)
}

export default parseHarmony
