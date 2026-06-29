/**
 * parseNote + parseNoteExtras：MusicXML <note> → Note/Rest/Chord。
 * 从 MeasureParser 提取（music12 风格：this 参数化）。
 *
 * - parseNote: 调用类骨架上的委托桩（parser.xmlToRest/xmlToDuration/...）
 *   故首参为 parser。
 * - parseNoteExtras: 不访问任何实例字段（仅用已外提的 style 自由函数）
 *   故为纯函数，无需 parser。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { type I_XmlNode, findChild, findChildren, findText, getAttr } from '../../import/xmlUtils'
import { setStyleAttributes, setPosition, setColor, setPrintObject } from '../styleHelpers'
import { Duration } from '@engine/duration/Duration'
import { Fraction } from '@engine/common/Fraction'
import { Note } from '@engine/note/Note'
import type { Rest } from '@engine/note/Rest'
import type { Chord } from '@engine/chord/Chord'
import type { Lyric } from '@engine/note/Lyric'
import { Accidental } from '@engine/pitch/Accidental'
import { Beam } from '@engine/beam/Beam'

/** MeasureParser 上本模块用到的字段子集（委托桩所在）。 */
interface NoteParserLike {
  xmlToRest(mxNote: I_XmlNode): unknown
  xmlToUnpitched(mxNote: I_XmlNode): unknown
  xmlToDuration(mxNote: I_XmlNode): Duration
  xmlToPitch(mxNote: I_XmlNode): { step: string; octave: number | undefined; alter: number | undefined } | undefined
  xmlToLyric(mxLyric: I_XmlNode): unknown
  xmlToAccidental(mxAccidental: I_XmlNode): Accidental
  parseNotations(mxNotations: I_XmlNode, note: Note): void
}

/**
 * 解析 note 的额外属性（beam/notehead/grace/stem/voice）。
 *
 * 提取为公共函数供 pitched 和 unpitched note 共用。不访问实例状态。
 */
export function parseNoteExtras(mxNote: I_XmlNode, note: Note, typeText: string | undefined, dots: number): void {
  // beam
  const mxBeams = findChildren(mxNote, 'beam')
  for (const mxBeam of mxBeams) {
    const beamType = mxBeam.textContent as 'start' | 'continue' | 'stop' | 'begin' | 'forward hook' | 'backward hook' | null
    const beamNumber = parseInt(defaultTo(getAttr(mxBeam, 'number'), '1'), 10)
    const beamFan = getAttr(mxBeam, 'fan')
    if (isDefined(beamType)) {
      // forward/backward hook → partial
      if (beamType === 'forward hook' || beamType === 'backward hook') {
        const b = new Beam('partial', beamType === 'forward hook' ? 'right' : 'left', beamNumber)
        note.beams.push(b)
      } else {
        note.beams.push(new Beam(beamType === 'begin' ? 'start' : beamType, undefined, beamNumber))
      }
      // fan 属性— tremolo 风扇状连杠
      if (isDefined(beamFan)) {
        ;(note as unknown as { _beamFan?: string })._beamFan = beamFan
      }
    }
  }

  // notehead
  const mxNotehead = findChild(mxNote, 'notehead')
  if (isDefined(mxNotehead)) {
    ;(note as unknown as { notehead: string }).notehead = defaultTo(mxNotehead.textContent, 'normal')
    // filled / parentheses / color
    const filledAttr = getAttr(mxNotehead, 'filled')
    if (isDefined(filledAttr)) {
      ;(note as unknown as { noteheadFill: boolean }).noteheadFill = filledAttr === 'yes'
    }
    const parenthesesAttr = getAttr(mxNotehead, 'parentheses')
    if (isDefined(parenthesesAttr)) {
      ;(note as unknown as { noteheadParenthesis: boolean }).noteheadParenthesis = parenthesesAttr === 'yes'
    }
    const colorAttr = getAttr(mxNotehead, 'color')
    if (isDefined(colorAttr)) {
      ;(note as unknown as { _noteheadColor: string })._noteheadColor = colorAttr
    }
  }

  // grace
  const mxGrace = findChild(mxNote, 'grace')
  if (isDefined(mxGrace)) {
    ;(note as unknown as { isGrace: boolean }).isGrace = true
    //
    // getGrace 创建 GraceDuration（quarterLength=0 但保留 type，）
    const graceDur = new Duration(0)
    if (isDefined(typeText) && typeText.trim() !== '') {
      // 保留 <type> 标签的值（eighth/quarter 等），但 quarterLength 强制保持 0（unlinked）
      ;(graceDur as unknown as { type: string }).type = typeText.trim()
      ;(graceDur as unknown as { linked: boolean }).linked = false
      // set type 会重算 quarterLength，需重置回 0（grace 不占时长）
      ;(graceDur as unknown as { _quarterLength: Fraction })._quarterLength = Fraction.from(0)
    }
    note.duration = graceDur
    ;(note.duration as unknown as { _isGrace: boolean })._isGrace = true
    // slash 属性
    // slash='yes' 或 None（默认）→ True；slash='no' → False
    const slashAttr = getAttr(mxGrace, 'slash')
    const slashValue = slashAttr !== 'no'  // 默认 true
    ;(note.duration as unknown as { slash: boolean }).slash = slashValue
    // steal-time-previous / steal-time-following
    // 除以 100（MIDI percentage → fraction）
    const stealPrev = getAttr(mxGrace, 'steal-time-previous')
    if (isDefined(stealPrev)) {
      const val = parseInt(stealPrev, 10) / 100
      ;(note.duration as unknown as { stealTimePrevious: number }).stealTimePrevious = val
    }
    const stealNext = getAttr(mxGrace, 'steal-time-following')
    if (isDefined(stealNext)) {
      const val = parseInt(stealNext, 10) / 100
      ;(note.duration as unknown as { stealTimeFollowing: number }).stealTimeFollowing = val
    }
  }

  // stem
  const mxStem = findChild(mxNote, 'stem')
  if (isDefined(mxStem)) {
    const stemType = mxStem.textContent
    if (stemType === 'up' || stemType === 'down' || stemType === 'none' || stemType === 'double') {
      ;(note as unknown as { stemDirection: string }).stemDirection = stemType
    }
    // stem 的 color
    const stemColor = getAttr(mxStem, 'color')
    if (isDefined(stemColor)) {
      if (isNil((note as unknown as { style?: Record<string, unknown> }).style)) {
        ;(note as unknown as { style: Record<string, unknown> }).style = {}
      }
      ;(note as unknown as { style: Record<string, unknown> }).style.stemColor = stemColor
    }
  }

  // voice
  const voiceText = findText(mxNote, 'voice')
  if (isDefined(voiceText)) {
    ;(note as unknown as { voice: number }).voice = parseInt(voiceText, 10) || 1
  }

  // dynamics 属性
  // MIDI Note On velocity：dynamics 百分比 → velocityScalar
  const dynamicsAttr = getAttr(mxNote, 'dynamics')
  if (isDefined(dynamicsAttr) && !(note as unknown as { isRest?: boolean }).isRest) {
    const dynamFloat = parseFloat(dynamicsAttr) * (90 / 12700)
    const vol = (note as unknown as { volume?: { velocityScalar: number } }).volume
    if (isDefined(vol)) {
      vol.velocityScalar = dynamFloat
    }
  }

  // pizzicato 属性
  if (getAttr(mxNote, 'pizzicato') === 'yes') {
    // Pizzicato 作为 articulation
    ;(note as unknown as { _pizzicato?: boolean })._pizzicato = true
  }

  // <type> size 属性 → noteSize
  const mxType = findChild(mxNote, 'type')
  if (isDefined(mxType)) {
    setStyleAttributes(mxType, note, ['size'], ['noteSize'])
  }

  // print-style / print-object
  // 从 <note> 属性读取 default-x/y, relative-x/y, color, print-object
  setPosition(mxNote, note)
  setColor(mxNote, note)
  setPrintObject(mxNote, note)
  // TODO: attr attack/end-dynamics/release/time-only（ 也未实现）
  // dots 参数当前未直接使用（xmlToDuration 内部处理），保留以兼容调用签名
  void dots
}

/**
 * 解析 <note>（ parseNote）。
 * 通过 parser 上的委托桩调用 xmlToRest/xmlToDuration/xmlToPitch/parseNotations 等。
 */
export function parseNote(parser: NoteParserLike, mxNote: I_XmlNode): Note | Rest | Chord | undefined {
  const isChord = isDefined(findChild(mxNote, 'chord'))
  const isRest = isDefined(findChild(mxNote, 'rest'))

  // pitch
  const mxPitch = findChild(mxNote, 'pitch')
  const mxUnpitched = findChild(mxNote, 'unpitched')

  // duration
  // type / dots 提前解析供后续 cooked/raw + unlinked 判定使用
  const typeText = findText(mxNote, 'type')
  const dots = findChildren(mxNote, 'dot').length

  // tie
  const mxTies = findChildren(mxNote, 'tie')
  let tieType: 'start' | 'stop' | 'continue' | undefined
  const typesFound: string[] = []
  for (const mxTie of mxTies) {
    const t = getAttr(mxTie, 'type')
    if (isDefined(t)) typesFound.push(t)
  }
  if (typesFound.length === 1) {
    tieType = typesFound[0] as 'start' | 'stop'
  } else if (typesFound.includes('stop') && typesFound.includes('start')) {
    //
    tieType = 'continue'
  }
  // 临时调试

  // <tied> 的 line-type/placement/orientation
  let tieStyle: string | undefined
  let tiePlacement: string | undefined
  const mxNotationsForTie = findChild(mxNote, 'notations')
  if (isDefined(mxNotationsForTie)) {
    const mxTiedList = findChildren(mxNotationsForTie, 'tied')
    if (mxTiedList.length > 0) {
      const firstTied = mxTiedList[0]
      const lineType = getAttr(firstTied, 'line-type')
      if (isDefined(lineType) && lineType !== 'wavy') {
        tieStyle = lineType
      }
      const placement = getAttr(firstTied, 'placement')
      if (isDefined(placement)) {
        tiePlacement = placement
      } else {
        // orientation → placement
        const orientation = getAttr(firstTied, 'orientation')
        if (orientation === 'over') tiePlacement = 'above'
        else if (orientation === 'under') tiePlacement = 'below'
      }
    }
  }

  // lyric
  const mxLyric = findChild(mxNote, 'lyric')
  let lyric: string | undefined
  if (isDefined(mxLyric)) {
    lyric = findText(mxLyric, 'text')
  }

  // 解析所有 <lyric> 元素
  const mxLyrics = findChildren(mxNote, 'lyric')

  if (isRest) {
    //
    return parser.xmlToRest(mxNote) as Note | Rest | Chord | undefined
  }

  // unpitched
  if (isDefined(mxUnpitched)) {
    // 创建 Unpitched
    const unpitched = parser.xmlToUnpitched(mxNote)
    ;(unpitched as unknown as { duration: Duration }).duration = parser.xmlToDuration(mxNote)
    parseNoteExtras(mxNote, unpitched as unknown as Note, typeText, dots)
    return unpitched as unknown as Note
  }

  if (isDefined(mxPitch)) {
    //
    const pitchInfo = parser.xmlToPitch(mxNote)
    if (isNil(pitchInfo)) return undefined
    const { step, octave, alter } = pitchInfo

    const pitchStr = step + (isNil(alter) ? '' : (alter > 0 ? '#'.repeat(alter) : '-'.repeat(-alter))) + defaultTo(octave, '')
    //
    const note = new Note(pitchStr, {
      tie: tieType,
      lyric,
    })
    note.duration = parser.xmlToDuration(mxNote)

    // 解析所有 <lyric> 元素
    // 支持多段歌词（verses）、syllabic、composite（elision）、number/identifier
    note.lyrics = []
    for (const mxL of mxLyrics) {
      const ly = parser.xmlToLyric(mxL) as Lyric | undefined
      if (isDefined(ly)) note.lyrics.push(ly)
    }

    // tie 的 style/placement 应用
    if (isDefined(note.tie) && (isDefined(tieStyle) || isDefined(tiePlacement))) {
      if (isDefined(tieStyle)) {
        ;(note.tie as unknown as { style: string }).style = tieStyle
      }
      if (isDefined(tiePlacement)) {
        ;(note.tie as unknown as { placement: string }).placement = tiePlacement
      }
    }

    // 解析 <accidental> 元素
    // <accidental> 存在时：创建 Accidental 对象，设 displayStatus=true
    // <accidental> 不存在但有 <alter>：创建 Accidental，displayStatus=false
    const mxAccidental = findChild(mxNote, 'accidental')
    const mxAccidentalText = isDefined(mxAccidental) ? defaultTo(mxAccidental.textContent, '') : ''
    if (isDefined(mxAccidental) && mxAccidentalText !== '') {
      //
      const accObj = parser.xmlToAccidental(mxAccidental)
      note.pitch.accidental = accObj
      note.pitch.accidental.displayStatus = true
      // 若 alter 与 accidental.alter 冲突，独立设 alter
      if (isDefined(alter) && alter !== accObj.alter) {
        accObj.setAttributeIndependently('alter', alter)
      }
    } else if (isDefined(alter)) {
      //
      try {
        note.pitch.accidental = new Accidental(alter)
        note.pitch.accidental.displayStatus = false
      } catch {
        // AccidentalException：忽略
      }
    }

    // duration 已由上方 xmlToDuration 重建（含 cooked/raw + unlinked + tuplets）。
    // 此处仅当 <time-modification> 存在但 xmlToDuration 未生成 tuplet 时（理论上不应发生）兜底。
    // xmlToTuplets 的副作用——更新 activeTuplets 状态——
    // 由 xmlToDuration 内部调用 xmlToTuplets 完成。

    // beam/notehead/grace/stem/voice 解析（提取为公共方法供 pitched/unpitched 共用）
    parseNoteExtras(mxNote, note, typeText, dots)

    // 解析 notations（articulations / expressions / tied）
    const mxNotations = findChild(mxNote, 'notations')
    if (isDefined(mxNotations)) {
      parser.parseNotations(mxNotations, note)
    }

    return note
  }

  // isChord 当前未直接使用（chord 累积在 parse 中处理），保留以兼容原逻辑标记
  void isChord
  return undefined
}

export default parseNote
