/**
 * ArchiveManager —— .mxl/.zip 归档解压。
 *
 * 浏览器环境：接收 Uint8Array（用户通过 fetch/FileReader/input[type=file] 拿到）
 * 用 fflate（纯 JS，浏览器友好）解压。不依赖 Node fs/zlib。
 *
 * .mxl 本质是 zip，内含一个 META-INF/container.xml + 实际 MusicXML 数据条目。
 * getData 取首个非 META-INF 数据条目（复刻 getData 行为）。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'
import defaultTo from 'lodash/defaultTo'
import { unzipSync } from 'fflate'

import { SongXmlException } from '@engine/exceptions21'

/** 本地文件头签名（PK\x03\x04）。 */
const LOCAL_FILE_HEADER_SIG = 0x04034b50

/** 读取小端 uint32（用于 isArchive 判断）。 */
function readUint32LE(buf: Uint8Array, offset: number): number {
  return (defaultTo(buf[offset], 0))
    | ((defaultTo(buf[offset + 1], 0)) << 8)
    | ((defaultTo(buf[offset + 2], 0)) << 16)
    | ((defaultTo(buf[offset + 3], 0)) >>> 0)
}

/**
 * .mxl/.zip 归档管理器。
 *
 * 浏览器用法：
 *   const buf = new Uint8Array(await file.arrayBuffer)  // 用户上传的 .mxl
 *   const arch = new ArchiveManager(buf)
 *   if (arch.isArchive) {
 *     const xml = arch.getData
 *   }
 */
export class ArchiveManager {
  static className = 'ArchiveManager'
  /** 归档原始字节（Uint8Array）。 */
  data: Uint8Array
  archiveType: string

  constructor(data: Uint8Array, archiveType: string = 'zip') {
    this.data = data
    this.archiveType = archiveType
  }

  /**
   * 是否为 zip 归档。
   * 通过检查本地文件头签名（PK\x03\x04）判断。
   */
  isArchive(): boolean {
    if (this.archiveType !== 'zip') {
      throw new SongXmlException(`no support for archiveType: ${this.archiveType}`)
    }
    if (this.data.length < 4) return false
    return readUint32LE(this.data, 0) === LOCAL_FILE_HEADER_SIG
  }

  /**
   * 返回归档内所有条目名。
   */
  getNames(): string[] {
    const entries = this.extractAll()
    return Object.keys(entries)
  }

  /**
   * 取归档内首个非 META-INF 数据条目并解压。
   * @returns 解压后的 XML 字符串
   */
  getData(): string {
    const entries = this.extractAll()
    let result: string | undefined
    let firstAny: string | undefined
    for (const name of Object.keys(entries)) {
      const text = new TextDecoder('utf-8').decode(entries[name])
      const isNonMeta = !name.startsWith('META-INF/') && !name.endsWith('/')
      if (isNil(firstAny)) firstAny = text
      if (isNonMeta && isNil(result)) result = text
    }
    if (isNil(result) && isDefined(firstAny)) return firstAny
    if (isNil(result)) {
      throw new SongXmlException('No data in archive')
    }
    return result
  }

  /** 用 fflate 解压全部条目，返回 {文件名: 字节} 映射。 */
  private extractAll(): Record<string, Uint8Array> {
    return unzipSync(this.data)
  }
}
