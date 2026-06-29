/**
 * SubConverter 基类 + 保留格式子转换器。
 *
 * 本库仅保留两个格式：MusicXML 与 MIDI。每个 SubConverter 封装该格式的
 * parseData/parseFile/write，由 {@link Converter} 按格式嗅探后委托调用。
 *
 * 源：converter/subConverters
 * **范围**：仅 musicxml + midi；不做 pickle/URL/外部 launch。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'
import defaultTo from 'lodash/defaultTo'

import { Score } from '@engine/stream/Score'
import type { Stream } from '@engine/stream/base'
import { MusicXmlParser } from '@engine/musicxml/toSongXml'
import { GeneralObjectExporter } from '@engine/musicxml/toMusicXml'
import { scoreToMidiBytes } from '@engine/midi'
import { parseMidiBytes } from '@engine/midi/midiImport'
import { ArchiveManager } from './archiveManager'

/**
 * SubConverter 基类。
 *
 * 子类声明 registerFormats / registerInputExtensions / registerOutputExtensions
 * 并实现 parseData / parseFile / write。`stream` 存放解析结果。
 */
export class SubConverter {
  static className = 'SubConverter'
  /** 该 SubConverter 处理的格式名。 */
  static readonly registerFormats: readonly string[] = []
  /** 可读的文件扩展名。 */
  static readonly registerInputExtensions: readonly string[] = []
  /** 可写的文件扩展名。 */
  static readonly registerOutputExtensions: readonly string[] = []
  /** 子格式扩展名映射（如 { png: 'png', pdf: 'pdf' }）。 */
  static readonly registerOutputSubformatExtensions: Record<string, string> = {}

  /** 透传给子转换器的 keywords。 */
  keywords: Record<string, unknown> = {}
  /** 解析后的 Stream。 */
  stream: Stream | undefined

  parseData(_dataString: string, _number?: number): void {
    throw new Error('Not implemented')
  }

  parseFile(_filePath: string, _number?: number): void {
    throw new Error('Not implemented')
  }

  /**
   * 取该 SubConverter 的默认输出扩展名。
   */
  static getExtensionForSubformats(subformats: readonly string[] = []): string {
    const sub = subformats[0]
    if (isDefined(sub) && isDefined(this.registerOutputSubformatExtensions[sub])) {
      return this.registerOutputSubformatExtensions[sub]
    }
    return defaultTo(this.registerOutputExtensions[0], '')
  }

  /**
   * 写出对象为字符串/字节。
   * 返回 { data, ext }；不发 fp 参数则不落盘。
   */
  write(_obj: Stream, _fmt: string, _subformats: readonly string[] = []): { data: string | Uint8Array; ext: string } {
    throw new Error('Not implemented')
  }
}

/**
 * MusicXML 子转换器。
 *
 * parseData/parseFile → MusicXmlParser；write → GeneralObjectExporter。
 */
export class ConverterMusicXML extends SubConverter {
  static className = 'ConverterMusicXML'
  static override readonly registerFormats = ['musicxml', 'xml'] as const
  static override readonly registerInputExtensions = ['xml', 'mxl', 'musicxml'] as const
  static override readonly registerOutputExtensions = ['musicxml', 'xml', 'mxl'] as const
  static override readonly registerOutputSubformatExtensions: Record<string, string> = {}

  override parseData(xmlString: string): void {
    const importer = new MusicXmlParser()
    this.stream = importer.parseXmlText(xmlString)
  }

  override parseFile(_filePath: string, _number?: number): void {
    // 浏览器环境不支持直接读文件。请用 parseData(xmlString) 传入 XML 字符串
    // 若需解析 .mxl 归档，先用 fetch/FileReader 读取为 Uint8Array，再用 ArchiveManager 解压。
    throw new Error(
      'parseFile is not supported in browser environment. Use parseData(xmlString) instead. ' +
      'For .mxl archives, read the file into Uint8Array and use ArchiveManager to decompress.'
    )
  }

  override write(obj: Stream, fmt: string, subformats: readonly string[] = []): { data: string; ext: string } {
    void fmt
    const score = obj instanceof Score ? obj : new Score()
    if (!(obj instanceof Score)) {
      score.append(obj as never)
    }
    const data = new GeneralObjectExporter(score).parse()
    return { data, ext: ConverterMusicXML.getExtensionForSubformats(subformats) }
  }
}

/**
 * MIDI 子转换器。
 *
 * parseData/parseFile → parseMidiBytes；write → scoreToMidiBytes。
 */
export class ConverterMidi extends SubConverter {
  static className = 'ConverterMidi'
  static override readonly registerFormats = ['midi'] as const
  static override readonly registerInputExtensions = ['mid', 'midi'] as const
  static override readonly registerOutputExtensions = ['mid'] as const

  override parseData(strData: string | Uint8Array | number[]): void {
    const bytes = isString(strData)
      ? Array.from(strData).map(c => c.charCodeAt(0) & 0xff)
      : Array.from(strData)
    this.stream = parseMidiBytes(bytes)
  }

  override parseFile(_filePath: string): void {
    // 浏览器环境不支持直接读文件。请用 parseData(midiBytes) 传入 MIDI 字节数据。
    throw new Error(
      'parseFile is not supported in browser environment. Use parseData(midiBytes) instead.'
    )
  }

  override write(obj: Stream, fmt: string, subformats: readonly string[] = []): { data: Uint8Array; ext: string } {
    void fmt
    const score = obj instanceof Score ? obj : new Score()
    if (!(obj instanceof Score)) {
      score.append(obj as never)
    }
    const data = scoreToMidiBytes(score)
    return { data, ext: ConverterMidi.getExtensionForSubformats(subformats) }
  }
}
