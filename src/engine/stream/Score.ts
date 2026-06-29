import defaultTo from "lodash/defaultTo"
import isDefined from '@engine/common/isDefined'
import type { ReactElement } from 'react'
import { el, renderToXml } from '@engine/musicxml/renderToXml'
import { Stream } from '@engine/stream/base'
import { Measure } from '@engine/stream/measure'
import { makeNotation } from '@engine/stream/makeNotation'
import { scoreToMidiBytes } from '@engine/midi/midiExport'
import { GeneralObjectExporter } from '@engine/musicxml/toMusicXml'
import isNil from 'lodash/isNil'
import { Clef, clefFromSign } from '@engine/clef/Clef'
import { KeySignature, Key } from '@engine/key/KeySignature'
import { TimeSignature } from '@engine/meter/TimeSignature'
import { MetronomeMark, type I_MetronomeMarkConfig } from '@engine/tempo/MetronomeMark'
import type { Metadata } from '@engine/metadata'

/** 调号配置：fifths（升降号数）或 tonic+mode（自动算 fifths）。 */
export type T_KeyConfig = { fifths: number } | { tonic: string; mode?: string; alter?: number }

/** 拍号配置。 */
export type T_TimeConfig = { beats: number; beatType: number }

/** 谱号配置：sign 字符串（'G'/'F'/'C'/'percussion'/'none'）。 */
export type T_ClefConfig = string

/** Part 配置。 */
export interface I_PartConfig {
  /** Part id，如 'P1'。默认按创建顺序自增。 */
  id?: string
  /** 乐器显示名（用于 `<part-name>`）。可选。 */
  name?: string
  /** 谱号：'G'(高音)/'F'(低音)/'C'(中音)/'percussion'/'none'。 */
  clef?: T_ClefConfig
  /** 调号：{fifths:2} 或 {tonic:'D', mode:'major'}。 */
  key?: T_KeyConfig
  /** 拍号：{beats:4, beatType:4}。 */
  time?: T_TimeConfig
  /** 速度：{number:120} 或 {number:120, text:'Allegro'}。 */
  tempo?: I_MetronomeMarkConfig
}

let partIdSeq = 0

/** 把调号配置转成 KeySignature / Key 对象。 */
function resolveKey(key: T_KeyConfig): KeySignature {
  if ('fifths' in key) return new KeySignature({ fifths: key.fifths })
  return new Key({ tonic: key.tonic, mode: key.mode, alter: key.alter })
}

/**
 * 声部。
 *
 * 继承 {@link Stream}，元素（clef/key/time/note/...）用 {@link Part.append} 追加。
 * {@link Part.toElement} 时由 {@link makeNotation} 自动切成 `<measure>` 序列。
 *
 * 属性（clef/key/time/tempo）也可在构造时通过配置对象一次给定。
 */
export class Part extends Stream {
  static className = 'Part'
  readonly id: string
  readonly name: string | undefined
  /** Part 递归类型：flatten。 */
  override readonly recursionType = 'flatten' as const

  constructor(config: I_PartConfig = {}) {
    super()
    this.id = defaultTo(config.id, `P${++partIdSeq}`)
    this.name = config.name
    // 配置对象里的属性转成对象，按 offset 0 追加（classSortOrder 决定排序）
    if (isDefined(config.clef)) this.append(clefFromSign(config.clef))
    if (isDefined(config.key)) this.append(resolveKey(config.key))
    if (isDefined(config.time)) this.append(new TimeSignature(config.time))
    if (isDefined(config.tempo)) this.append(new MetronomeMark(config.tempo))
  }

  /** 产出 `<part>` 元素（内部由 makeNotation 切成多个 `<measure>`）。 */
  override toElement(): ReactElement {
    const measuresStream = makeNotation(this)
    const measures = measuresStream.getElementsByClass(Measure)
    return el('part', { id: this.id }, ...measures.map(m => m.toElement()))
  }
}

/** Score 配置。 */
export interface I_ScoreConfig {
  /** 乐谱标题（`<work-title>`），可选。 */
  title?: string
  /** 作曲者，可选。 */
  composer?: string
}

/**
 * 乐谱。
 *
 * 继承 {@link Stream}，用 {@link Score.append} 追加 {@link Part}
 * {@link toMusicXML} 产出完整 MusicXML 文档字符串。
 */
export class Score extends Stream {
  static className = 'Score'
  readonly title: string | undefined
  readonly composer: string | undefined
  /** Score 递归类型：elementsOnly。 */
  override readonly recursionType = 'elementsOnly' as const

  constructor(config: I_ScoreConfig = {}) {
    super()
    this.title = config.title
    this.composer = config.composer
  }

  /** 所有 Part。 */
  get parts(): Part[] {
    return this.getElementsByClass(Part)
  }

  /**
   * 转为完整 MusicXML 文档字符串。
   *
   * 委托给 {@link GeneralObjectExporter}（相当于 score.write('musicxml')）。
   * 即库的最终出口：`const xml = score.toMusicXML`。
   *
   * @param options.disablePadding 【仅供对比/调试】临时关闭小节补尾休止符
   *   以便逐字节比对输出（默认不补尾）。默认 false（保留用户要求的补尾行为）。
   */
  toMusicXML(options: { disablePadding?: boolean } = {}): string {
    return new GeneralObjectExporter(this, { disablePadding: options.disablePadding }).parse()
  }

  /** 覆盖 base.toMusicXmlString，走 toMusicXML。 */
  protected override toMusicXmlString(): string {
    return this.toMusicXML()
  }

  /**
   * 覆盖 Stream.makeNotation：对每个 Part 分别调 makeNotation，
   * 而非把整个 Score 当 flat stream 处理（会把 Part 当普通元素）。
   */
  override makeNotation(inPlace = false, bestClef = false): Stream {
    const target = inPlace ? this : (this.clone() as Score)
    for (const s of target._elements) {
      if (s instanceof Part) {
        s.makeNotation(true, bestClef)
      }
    }
    return target
  }

  /**
   * 导出为 MIDI 二进制（Uint8Array）。
   * 纯二进制，不碰文件系统，浏览器可下载。
   *  midi/translate
   */
  toMidi(): Uint8Array {
    return scoreToMidiBytes(this)
  }

  /** 产出 `<score-partwise>` 根元素。 */
  override toElement(): ReactElement {
    const partElements = this.parts.map(p => p.toElement())
    return el('score-partwise', { version: '4.0' },
      ...this.buildPartList(),
      ...partElements,
    )
  }

  /** 构建 `<part-list>`（每个 part 一个 `<score-part>`）。 */
  private buildPartList(): ReactElement[] {
    return [
      el('part-list', undefined,
        ...this.parts.map(p => el('score-part', { id: p.id },
          el('part-name', undefined, p.name),
        )),
      ),
    ]
  }
}

/**
 * PartStaff。
 *
 * Part 子类，表示一个多 staff Part 中的单个 staff。
 * 与 Part 的唯一区别是语义性的（标记这是 staff 而非独立 part）。
 */
export class PartStaff extends Part {
  static className = 'PartStaff'
  /** PartStaff 递归类型：flatten（与 Part 一致）。 */
  override readonly recursionType = 'flatten' as const

  constructor(config: I_PartConfig = {}) {
    super(config)
  }
}
