/** MusicXML 导入异常。从 toSongXml.ts 提取，供 import/ 各模块共用。 */
export class MusicXMLImportException extends Error {
  static className = 'MusicXMLImportException'
  constructor(message: string) {
    super(message)
    this.name = 'MusicXMLImportException'
  }
}
