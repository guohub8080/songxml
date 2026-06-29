/**
 * 导出侧 style helper（ toMusicXml* 系列）。
 *
 * 与 toSongXml 导入侧 helper 对称：从 scoreObj.style 读取属性，写入 el 的 attrs。
 * 这些函数**被各 toElement 调用**（不是平行死代码），用于补充 style/print-style 属性输出。
 *
 * 源：toMusicXml
 */
import isDefined from '@engine/common/isDefined'
import isString from 'lodash/isString'
import isNil from 'lodash/isNil'
import isObject from 'lodash/isObject'

/** CSS3 颜色名 → hex（webcolors.name_to_hex 子集*/
const CSS3_COLOR_TO_HEX: Record<string, string> = {
  black: '#000000', white: '#FFFFFF', red: '#FF0000', green: '#008000', blue: '#0000FF',
  yellow: '#FFFF00', cyan: '#00FFFF', magenta: '#FF00FF', gray: '#808080', grey: '#808080',
  silver: '#C0C0C0', maroon: '#800000', purple: '#800080', fuchsia: '#FF00FF', lime: '#00FF00',
  olive: '#808000', navy: '#000080', teal: '#008080', aqua: '#00FFFF', orange: '#FFA500',
  pink: '#FFC0CB', brown: '#A52A2A', gold: '#FFD700', darkred: '#8B0000', darkgreen: '#006400',
  darkblue: '#00008B', lightblue: '#ADD8E6', lightgray: '#D3D3D3', lightgrey: '#D3D3D3',
  greenyellow: '#ADFF2F', violet: '#EE82EE', indigo: '#4B0082', coral: '#FF7F50',
  darkorange: '#FF8C00', deepskyblue: '#00BFFF', dodgerblue: '#1E90FF', firebrick: '#B22222',
  forestgreen: '#228B22', gainsboro: '#DCDCDC', goldenrod: '#DAA520', hotpink: '#FF69B4',
  lavender: '#E6E6FA', lawngreen: '#7CFC00', lemonchiffon: '#FFFACD', lightcoral: '#F08080',
  lightgreen: '#90EE90', lightpink: '#FFB6C1', lightsalmon: '#FFA07A', lightseagreen: '#20B2AA',
  mediumblue: '#0000CD', midnightblue: '#191970', orangered: '#FF4500',
  palegreen: '#98FB98', paleturquoise: '#AFEEEE', palevioletred: '#DB7093', peru: '#CD853F',
  plum: '#DDA0DD', rosybrown: '#BC8F8F', royalblue: '#4169E1', saddlebrown: '#8B4513',
  salmon: '#FA8072', sandybrown: '#F4A460', seagreen: '#2E8B57', sienna: '#A0522D',
  slateblue: '#6A5ACD', slategray: '#708090', slategrey: '#708090', steelblue: '#4682B4',
  tan: '#D2B48C', thistle: '#D8BFD8', tomato: '#FF6347', turquoise: '#40E0D0',
  wheat: '#F5DEB3', whitesmoke: '#F5F5F5', yellowgreen: '#9ACD32', aliceblue: '#F0F8FF',
  antiquewhite: '#FAEBD7', aquamarine: '#7FFFD4', azure: '#F0FFFF', beige: '#F5F5DC',
  bisque: '#FFE4C4', blanchedalmond: '#FFEBCD', blueviolet: '#8A2BE2', burlywood: '#DEB887',
  cadetblue: '#5F9EA0', chartreuse: '#7FFF00', chocolate: '#D2691E', cornflowerblue: '#6495ED',
  cornsilk: '#FFF8DC', crimson: '#DC143C', darkcyan: '#008B8B', darkgoldenrod: '#B8860B',
  darkgray: '#A9A9A9', darkkhaki: '#BDB76B', darkmagenta: '#8B008B', darkolivegreen: '#556B2F',
  darkorchid: '#9932CC', darksalmon: '#E9967A', darkseagreen: '#8FBC8F', darkslateblue: '#483D8B',
  darkslategray: '#2F4F4F', darkturquoise: '#00CED1', darkviolet: '#9400D3',
  deeppink: '#FF1493', dimgray: '#696969', dimgrey: '#696969',
}

/**
 * 规范化颜色为 hex（大写）。
 * 'red'→'#FF0000'，'#00ff00'→'#00FF00'，未知名原样大写。
 */
export function normalizeColor(color: string): string {
  if (color === '') return ''
  if (!color.includes('#')) {
    const lower = color.toLowerCase()
    if (isDefined(CSS3_COLOR_TO_HEX[lower])) return CSS3_COLOR_TO_HEX[lower]
    return color.toUpperCase()  // 未知颜色名原样大写
  }
  return color.toUpperCase()
}

/** 带 style 信息的对象的最小接口。 */
interface I_Styleable {
  hasStyleInformation?: boolean
  style?: I_Style
}

interface I_Style {
  color?: string
  absoluteX?: number
  absoluteY?: number
  relativeX?: number
  relativeY?: number
  fontFamily?: string[] | string
  fontStyle?: 'italic' | 'normal' | 'bold' | 'bolditalic'
  fontSize?: number | string
  fontWeight?: 'normal' | 'bold'
  hideObjectOnPrint?: boolean
  alignHorizontal?: 'left' | 'right' | 'center'
  alignVertical?: 'top' | 'middle' | 'bottom' | 'baseline'
  justify?: 'left' | 'center' | 'right' | 'full'
  textDecoration?: string
  textRotation?: number
  letterSpacing?: number
  lineHeight?: number
  language?: string
  textDirection?: string
  enclosure?: string
  [k: string]: unknown
}

/** 取 scoreObj 的 Style 对象。 */
function getStyleObj(scoreObj: unknown): I_Style | undefined {
  if (!isObject(scoreObj)) return undefined
  const obj = scoreObj as I_Styleable
  // Style 对象本身
  if (isDefined((obj as I_Style).absoluteX) || isDefined((obj as I_Style).color)
    || isDefined((obj as I_Style).hideObjectOnPrint)) {
    return obj as I_Style
  }
  if (obj.hasStyleInformation === false) return undefined
  return obj.style
}

/**
 * 从 scoreObj.style 读取指定属性，写入 attrs。
 * musicXMLNames 与 attrNames 一一。
 */
export function setStyleAttributes(
  attrs: Record<string, unknown>,
  scoreObj: unknown,
  musicXMLNames: readonly string[] | string,
  attrNames?: readonly string[] | string,
): void {
  const stObj = getStyleObj(scoreObj)
  if (isNil(stObj)) return
  const xmlNames = isString(musicXMLNames) ? [musicXMLNames] : musicXMLNames
  let mNames: readonly string[]
  if (isNil(attrNames)) {
    mNames = xmlNames.map(x => x.replace(/-([a-z])/g, (_, c) => c.toUpperCase()))
  } else {
    mNames = isString(attrNames) ? [attrNames] : attrNames
  }
  for (let i = 0; i < xmlNames.length; i++) {
    const xmlName = xmlNames[i]
    const attrName = mNames[i]
    if (isNil(attrName)) continue
    const attrValue = (stObj as Record<string, unknown>)[attrName]
    if (isNil(attrValue)) continue
    attrs[xmlName] = String(attrValue)
  }
}

/**
 * 设 position（default-x/y, relative-x/y）。
 */
export function setPosition(attrs: Record<string, unknown>, scoreObj: unknown): void {
  setStyleAttributes(attrs, scoreObj,
    ['default-x', 'default-y', 'relative-x', 'relative-y'],
    ['absoluteX', 'absoluteY', 'relativeX', 'relativeY'])
}

/**
 * 设 color（规范化为 hex）。
 */
export function setColor(attrs: Record<string, unknown>, scoreObj: unknown): void {
  setStyleAttributes(attrs, scoreObj, 'color', 'color')
  if (isDefined(attrs['color']) && isString(attrs['color'])) {
    attrs['color'] = normalizeColor(attrs['color'])
  }
}

/**
 * 设 font（font-style/size/weight/family，含 bold/bolditalic 处理）
 * 。
 */
export function setFont(attrs: Record<string, unknown>, scoreObj: unknown): void {
  setStyleAttributes(attrs, scoreObj,
    ['font-style', 'font-size', 'font-weight'],
    ['fontStyle', 'fontSize', 'fontWeight'])
  const stObj = getStyleObj(scoreObj)
  if (isNil(stObj)) return
  if (isDefined(stObj.fontStyle)) {
    // mxml 不支持 bold/bolditalic 作为 font-style
    if (stObj.fontStyle === 'bold') {
      attrs['font-weight'] = 'bold'
      delete attrs['font-style']
    } else if (stObj.fontStyle === 'bolditalic') {
      attrs['font-weight'] = 'bold'
      attrs['font-style'] = 'italic'
    }
  }
  if (isDefined(stObj.fontFamily)) {
    attrs['font-family'] = isArray(stObj.fontFamily) ? stObj.fontFamily.join(',') : stObj.fontFamily
  }
}

function isArray(v: unknown): v is readonly unknown[] {
  return Array.isArray(v)
}

/**
 * print-style：position + font + color。
 */
export function setPrintStyle(attrs: Record<string, unknown>, scoreObj: unknown): void {
  setPosition(attrs, scoreObj)
  setFont(attrs, scoreObj)
  setColor(attrs, scoreObj)
}

/**
 * print-style-align：print-style + halign/valign。
 */
export function setPrintStyleAlign(attrs: Record<string, unknown>, scoreObj: unknown): void {
  setPrintStyle(attrs, scoreObj)
  setStyleAttributes(attrs, scoreObj,
    ['valign', 'halign'],
    ['alignVertical', 'alignHorizontal'])
}

/**
 * print-object：hideObjectOnPrint → print-object="no" print-spacing="yes"。
 */
export function setPrintObject(attrs: Record<string, unknown>, scoreObj: unknown): void {
  const stObj = getStyleObj(scoreObj)
  if (isNil(stObj)) return
  if (stObj.hideObjectOnPrint === true) {
    attrs['print-object'] = 'no'
    attrs['print-spacing'] = 'yes'
  }
}

/**
 * text-formatting：justify/text-decoration/.../enclosure + print-style-align
 * 。
 */
export function setTextFormatting(attrs: Record<string, unknown>, scoreObj: unknown): void {
  setStyleAttributes(attrs, scoreObj,
    ['justify', 'text-decoration', 'text-rotation', 'letter-spacing',
      'line-height', 'lang', 'text-direction', 'enclosure'],
    ['justify', 'textDecoration', 'textRotation', 'letterSpacing',
      'lineHeight', 'language', 'textDirection', 'enclosure'])
  setPrintStyleAlign(attrs, scoreObj)
}

/**
 * 便捷：取 scoreObj 的 print-style attrs（用于 toElement 一行调用）。
 * 返回新 attrs 对象，调用方合并自己的 attrs。
 */
export function printStyleAttrs(scoreObj: unknown): Record<string, unknown> {
  const attrs: Record<string, unknown> = {}
  setPrintStyle(attrs, scoreObj)
  return attrs
}

/** 便捷：取 print-style-align attrs。 */
export function printStyleAlignAttrs(scoreObj: unknown): Record<string, unknown> {
  const attrs: Record<string, unknown> = {}
  setPrintStyleAlign(attrs, scoreObj)
  return attrs
}

/** 便捷：取 print-object + print-style-align attrs。 */
export function printObjectStyleAlignAttrs(scoreObj: unknown): Record<string, unknown> {
  const attrs: Record<string, unknown> = {}
  setPrintObject(attrs, scoreObj)
  setPrintStyleAlign(attrs, scoreObj)
  return attrs
}
