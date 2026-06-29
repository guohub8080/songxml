/**
 * converter 调度层。
 *
 * 顶层入口：`parse` / `parseData` / `parseFile` 按格式（musicxml/midi）嗅探
 * 委托给 SubConverter；`write` 反向导出。
 *
 * 源：converter/__init__
 * **范围**：仅 musicxml + midi；不做 pickle/freezeThaw/URL 下载/外部 launch。
 */
import isDefined from '@engine/common/isDefined'
import isString from 'lodash/isString'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'

import { Score } from '@engine/stream/Score'
import type { Stream } from '@engine/stream/base'
import { SongXmlException } from '@engine/exceptions21'

import { SubConverter, ConverterMusicXML, ConverterMidi } from './subConverters'
export { SubConverter, ConverterMusicXML, ConverterMidi } from './subConverters'
export { ArchiveManager } from './archiveManager'

/**
 * 子转换器注册表。
 * 按「格式名」与「输入扩展名」两套索引登记。
 */
interface I_RegistryEntry {
  subConverterClass: new () => SubConverter
  formats: readonly string[]
  inputExtensions: readonly string[]
}

const DEFAULT_SUBCONVERTERS: I_RegistryEntry[] = [
  {
    subConverterClass: ConverterMusicXML,
    formats: ConverterMusicXML.registerFormats,
    inputExtensions: ConverterMusicXML.registerInputExtensions,
  },
  {
    subConverterClass: ConverterMidi,
    formats: ConverterMidi.registerFormats,
    inputExtensions: ConverterMidi.registerInputExtensions,
  },
]

let registeredSubConverters: I_RegistryEntry[] = [...DEFAULT_SUBCONVERTERS]

/**
 * 注册一个 SubConverter。
 */
export function registerSubConverter(subConverterClass: new () => SubConverter): void {
  const entry: I_RegistryEntry = {
    subConverterClass,
    formats: defaultTo((subConverterClass as unknown as { registerFormats: readonly string[] }).registerFormats, []),
    inputExtensions: defaultTo((subConverterClass as unknown as { registerInputExtensions: readonly string[] }).registerInputExtensions, []),
  }
  registeredSubConverters.push(entry)
}

/**
 * 注销 SubConverter。
 * 传 'all' 重置为默认（含 musicxml + midi）。
 */
export function unregisterSubConverter(
  subConverterClassOrName: 'all' | (new () => SubConverter) | string,
): void {
  if (subConverterClassOrName === 'all') {
    resetSubConverters()
    return
  }
  registeredSubConverters = registeredSubConverters.filter(e => {
    if (isString(subConverterClassOrName)) {
      return !(e.formats.includes(subConverterClassOrName)
        || e.inputExtensions.includes(subConverterClassOrName))
    }
    return e.subConverterClass !== subConverterClassOrName
  })
}

/**
 * 重置注册表为默认（musicxml + midi）。
 */
export function resetSubConverters(): void {
  registeredSubConverters = [...DEFAULT_SUBCONVERTERS]
}

/**
 * Converter —— 格式调度器。
 *
 * parse/parseData/parseFile 嗅探格式 → setSubConverterFromFormat → 委托 SubConverter。
 * `stream` 存放解析结果。
 */
export class Converter {
  static className = 'Converter'
  subConverter: SubConverter | undefined
  protected stream: Stream | undefined

  /**
   * 按格式名/扩展名选定 SubConverter。
   */
  setSubConverterFromFormat(fmt: string | undefined): void {
    if (isNil(fmt)) {
      throw new ConverterException('no format specified and could not be determined')
    }
    const entry = defaultTo(findSubConverterByFormat(fmt), findSubConverterByExtension(fmt))
    if (isNil(entry)) {
      throw new ConverterException(`no converter for format: ${fmt}`)
    }
    this.subConverter = new entry.subConverterClass()
  }

  /**
   * 规范化格式名：别名折叠，如 'xml'→'musicxml'。
   */
  regularizeFormat(fmt: string): string {
    return Converter.regularizeFormat(fmt)
  }

  /** 静态版 regularizeFormat（供模块函数与内部调用）。 */
  static regularizeFormat(fmt: string): string {
    const lower = fmt.toLowerCase()
    if (lower === 'xml') return 'musicxml'
    if (lower === 'mid') return 'midi'
    return lower
  }

  /**
   * 从文件扩展名推断格式。
   */
  getFormatFromFileExtension(fp: string): string | undefined {
    return Converter.getFormatFromFileExtension(fp)
  }

  /** 静态版 getFormatFromFileExtension（供模块函数调用）。 */
  static getFormatFromFileExtension(fp: string): string | undefined {
    const ext = extractExtension(fp)
    if (isNil(ext)) return undefined
    const entry = findSubConverterByExtension(ext)
    return isNil(entry) ? undefined : entry.formats[0]
  }

  /**
   * 从数据头嗅探格式。
   * '<?xml' / '<score-partwise' / '<!DOCTYPE' → musicxml；'MThd' → midi。
   */
  formatFromHeader(dataStr: string): string | undefined {
    return Converter.formatFromHeader(dataStr)
  }

  /** 静态版 formatFromHeader（供模块函数调用）。 */
  static formatFromHeader(dataStr: string): string | undefined {
    const head = dataStr.slice(0, 64).trimStart().toLowerCase()
    if (head.startsWith('<?xml') || head.startsWith('<!doctype') || head.includes('score-partwise')) {
      return 'musicxml'
    }
    if (dataStr.startsWith('MThd')) return 'midi'
    return undefined
  }

  /**
   * 解析字符串数据。
   */
  parseData(dataStr: string, number?: number, fmt?: string): void {
    const useFormat = defaultTo(fmt, this.formatFromHeader(dataStr))
    this.setSubConverterFromFormat(useFormat)
    this.subConverter!.keywords = {}
    this.subConverter!.parseData(dataStr, number)
    this.stream = this.subConverter!.stream
  }

  /**
   * 解析文件。
   */
  parseFile(fp: string, number?: number, fmt?: string): void {
    const useFormat = defaultTo(fmt, Converter.getFormatFromFileExtension(fp))
    if (isNil(useFormat)) {
      throw new ConverterFileException(`Could not determine format from file: ${fp}`)
    }
    this.setSubConverterFromFormat(useFormat)
    this.subConverter!.keywords = {}
    this.subConverter!.parseFile(fp, number)
    this.stream = this.subConverter!.stream
  }

  /**
   * 自动嗅探解析：字符串先查文件、再查数据。
   */
  parse(value: string | Score, number?: number, fmt?: string): void {
    if (value instanceof Score) {
      this.stream = value
      return
    }
    if (!isString(value)) {
      throw new ConverterException(`Cannot parse value: ${value}`)
    }
    // 尝试当作文件路径
    if (fileExists(value)) {
      this.parseFile(value, number, fmt)
      return
    }
    // 否则当作数据
    this.parseData(value, number, fmt)
  }

  /**
   * 写出对象。
   */
  write(obj: Stream, fmt: string, subformats: readonly string[] = []): { data: string | Uint8Array; ext: string } {
    this.setSubConverterFromFormat(fmt)
    return this.subConverter!.write(obj, fmt, subformats)
  }

  /** 解析后的 Stream。 */
  get parsedStream(): Stream | undefined {
    return this.stream
  }
}

/**
 * 模块级 parse。
 * 自动嗅探：字符串先查文件、再查数据。
 */
export function parse(value: string | Score, number?: number, fmt?: string): Score | Stream {
  const v = new Converter()
  if (value instanceof Score) {
    return value
  }
  v.parse(value, number, fmt)
  if (isNil(v.parsedStream)) {
    throw new ConverterException('parse produced no stream')
  }
  return v.parsedStream
}

/**
 * 模块级 parseData。
 */
export function parseData(dataStr: string, number?: number, fmt?: string): Score | Stream {
  const v = new Converter()
  v.parseData(dataStr, number, fmt)
  if (isNil(v.parsedStream)) {
    throw new ConverterException('parseData produced no stream')
  }
  return v.parsedStream
}

/**
 * 模块级 parseFile。
 */
export function parseFile(fp: string, number?: number, fmt?: string): Score | Stream {
  const v = new Converter()
  v.parseFile(fp, number, fmt)
  if (isNil(v.parsedStream)) {
    throw new ConverterException('parseFile produced no stream')
  }
  return v.parsedStream
}

/**
 * 写出对象为字符串/字节。
 */
export function write(obj: Stream, fmt: string, subformats: readonly string[] = []): { data: string | Uint8Array; ext: string } {
  return new Converter().write(obj, Converter.regularizeFormat(fmt), subformats)
}

/**
 * 把数据写入文件。
 * 浏览器环境不支持文件写入。请用 write 拿到 data 字符串/字节后
 * 由外层浏览器代码处理下载（Blob + URL.createObjectURL）。
 */
export function writeFile(_data: string | Uint8Array, _fp: string): void {
  throw new ConverterException(
    'writeFile is not supported in browser environment. Use write() to get the data, ' +
    'then handle download in your browser code (e.g. Blob + URL.createObjectURL).'
  )
}

// ---- 辅助：注册表查找 / 扩展名 / 文件存在 ----

function findSubConverterByFormat(fmt: string): I_RegistryEntry | undefined {
  const lower = fmt.toLowerCase()
  return registeredSubConverters.find(e =>
    e.formats.includes(lower) || e.formats.includes(Converter.regularizeFormat(lower)))
}

function findSubConverterByExtension(ext: string): I_RegistryEntry | undefined {
  const lower = ext.toLowerCase().replace(/^\./, '')
  return registeredSubConverters.find(e => e.inputExtensions.includes(lower))
}

function extractExtension(fp: string): string | undefined {
  const base = defaultTo(fp.split('/').pop(), fp)
  const dot = base.lastIndexOf('.')
  if (dot < 0) return undefined
  return base.slice(dot + 1).toLowerCase()
}

/** 浏览器环境无文件系统，始终返回 false（直接走 parseData 路径）。 */
function fileExists(_fp: string): boolean {
  return false
}

// ---- 异常----

/** Converter 通用异常。 */
export class ConverterException extends SongXmlException {
  static className = 'ConverterException'
}
/** Converter 文件异常。 */
export class ConverterFileException extends SongXmlException {
  static className = 'ConverterFileException'
}

// ---- 注册到通用注册中心，供 base.write 委托（解 base ↔ converter 循环依赖）----
// 一旦本模块被加载（如 import { parse } from 'songxml'）
// base.write 即可委托到 converter 调度层。
import { register, tryResolve } from '@engine/registry'
if (tryResolve('writeRegistry') === undefined) {
  register('writeRegistry', {
    write(obj: unknown, fmt: string, fp?: string): string | Uint8Array {
      const result = write(obj as Stream, fmt)
      if (isDefined(fp)) {
        writeFile(result.data, fp)
      }
      return result.data
    },
  })
}
