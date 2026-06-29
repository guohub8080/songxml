/**
 * PartGroup：跟踪一组 part 的元数据。
 * 从 toSongXml.ts 提取。group-name/group-symbol/group-barline/number。
 */
import isDefined from '@engine/common/isDefined'
import isNil from 'lodash/isNil'

import { type I_XmlNode, findText, getAttr, cleanXmlText } from '../import/xmlUtils'

export class PartGroup {
  static className = 'PartGroup'
  number: number
  mxPartGroup: I_XmlNode
  partIds: string[] = []
  constructor(mxPartGroup: I_XmlNode) {
    this.mxPartGroup = mxPartGroup
    const numAttr = getAttr(mxPartGroup, 'number')
    this.number = isDefined(numAttr) ? parseInt(numAttr, 10) : 1
  }
  add(partId: string): void {
    this.partIds.push(partId)
  }
  /** group-name。 */
  get groupName(): string | undefined {
    return cleanXmlText(findText(this.mxPartGroup, 'group-name'))
  }
  /** group-symbol。 */
  get groupSymbol(): string | undefined {
    return findText(this.mxPartGroup, 'group-symbol')
  }
  /** group-barline。 */
  get groupBarline(): string | undefined {
    return findText(this.mxPartGroup, 'group-barline')
  }
}
