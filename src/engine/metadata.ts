import type { ReactElement } from 'react'
import isDefined from '@engine/common/isDefined'
import { el } from '@engine/musicxml/renderToXml'
import { SongXmlObject } from '@engine/base'
import defaultTo from 'lodash/defaultTo'
import isNil from 'lodash/isNil'
import isString from 'lodash/isString'
import isObject from 'lodash/isObject'
import isArray from 'lodash/isArray'

import { DateSingle, DateRelative, Text } from '@engine/metadata/primitives'
import {
  NAMESPACE_NAME_TO_UNIQUE_NAME,
  UNIQUE_NAME_TO_PROPERTY_DESCRIPTION,
  UNIQUE_NAME_TO_NAMESPACE_NAME,
} from '@engine/metadata/properties'

/**
 * 内部存储 key → miscellaneous 输出用的 namespace:name。
 *
 * 本库不保留 humdrum 格式（properties.ts 排除 humdrum 39 条），但  的
 * `<miscellaneous>` 用 humdrum 命名空间发这些字段（localeOfComposition→humdrum:OPC 等）。
 * 此映射仅用于 toElements 的 misc 输出，不引入 humdrum 格式逻辑。
 * 标准 dcterms/marcrel 字段走 UNIQUE_NAME_TO_NAMESPACE_NAME。
 */
const MISC_FIELD_NAMESPACE: Record<string, string> = {
  localeOfComposition: 'humdrum:OPC',
  dedicatedTo: 'humdrum:ODE',
  commissionedBy: 'humdrum:OCO',
  opusNumber: 'humdrum:OPS',
  volumeNumber: 'humdrum:OVM',
  alternativeTitle: 'dcterms:alternative',
  number: 'humdrum:ONM',
}

/**
 * 把日期字符串规范化为  DateSingle 的 str 表示
 * 。
 *
 * 该函数已降为 {@link DateSingle}（即 SongXmlDate.loadStr）的对外便捷封装
 * 内部直接构造 DateSingle 并取其 str，确保与 Date 子系统完全一致。
 *
 * 例：'1808' → '1808/--/--'；'1808/5/12' → '1808/05/12'。
 */
export function normalizeDateString(value: string): string {
  // 仅当各块为「数字 + 可选近似符号（~ x ? z < { > }）」时才交给 DateSingle 规范化
  // 含字母等无法解析的字符则原样返回（与原 normalizeDateString 行为一致）。
  const allowedSymbol = new Set(['~', 'x', '?', 'z', '<', '{', '>', '}'])
  const parts = value.split('/')
  const ok = parts.every(p => [...p].every(ch => ch >= '0' && ch <= '9' || allowedSymbol.has(ch)))
  if (!ok) return value
  return new DateSingle(value).toString()
}

/**
 * 元数据模块。
 *
 * Metadata: 乐谱元信息（标题/作曲/版权/日期等）。
 * Contributor: 贡献者（角色 + 姓名）。
 *
 * 简化：不还原完整的 properties/primitives 子系统
 * 保留核心的 title/composer/copyright 等 getter/setter。
 */

/** Contributor。 */
export class Contributor {
  static className = 'Contributor'
  role: string
  name: string

  constructor(role: string, name: string) {
    this.role = role
    this.name = name
  }

  toString(): string {
    return `${this.role}:${this.name}`
  }
}

/** Metadata 配置。 */
export interface I_MetadataConfig {
  title?: string
  composer?: string | string[]
  lyricist?: string
  arranger?: string
  translator?: string
  copyright?: string
  dateCreated?: string
  dateModified?: string
  movementName?: string
  movementNumber?: number
  volumeNumber?: number
  numberOfVolumes?: number
  dedicatedTo?: string
  commissionedBy?: string
  publisher?: string
  sourcePath?: string
  otl?: string  // title abbreviation
}

/**
 * 元数据。
 *
 * 存储乐谱的标题、作曲者、版权等信息。
 */
export class Metadata extends SongXmlObject {
  static className = 'Metadata'
  override classSortOrder = -30
  private _data: Record<string, string> = {}
  private _contributors: Contributor[] = []
  /**
   * date 字段的真 DateSingle（或 DatePrimitive 子类）内部表示
   * 。
   * _data['dateCreated'] 同步保存其 str，供 misc 输出与 dateCreated getter。
   */
  private _dateSingle: DateSingle | DateRelative | undefined

  constructor(config: I_MetadataConfig = {}) {
    super()
    if (isDefined(config.title)) this.title = config.title
    if (isDefined(config.otl)) this.title = config.otl
    if (isDefined(config.composer)) {
      if (Array.isArray(config.composer)) {
        config.composer.forEach(c => this.addContributor('composer', c))
      } else {
        this.composer = config.composer
      }
    }
    if (isDefined(config.lyricist)) this.lyricist = config.lyricist
    if (isDefined(config.arranger)) this.arranger = config.arranger
    if (isDefined(config.translator)) this.translator = config.translator
    if (isDefined(config.copyright)) this.copyright = config.copyright
    if (isDefined(config.dateCreated)) this.dateCreated = config.dateCreated
    if (isDefined(config.movementName)) this.movementName = config.movementName
    if (isDefined(config.movementNumber)) this.movementNumber = String(config.movementNumber)
    if (isDefined(config.publisher)) this.publisher = config.publisher
  }

  // ---- 核心 getter/setter ----

  get title(): string | undefined { return this._data['title'] }
  set title(v: string | undefined) { if (isDefined(v)) this._data['title'] = v }

  get composer(): string | undefined {
    const c = this._contributors.find(c => c.role === 'composer')
    return defaultTo(c?.name, this._data['composer'])
  }
  set composer(v: string | undefined) { if (isDefined(v)) this._data['composer'] = v }

  get lyricist(): string | undefined { return this._data['lyricist'] }
  set lyricist(v: string | undefined) { if (isDefined(v)) this._data['lyricist'] = v }

  get arranger(): string | undefined { return this._data['arranger'] }
  set arranger(v: string | undefined) { if (isDefined(v)) this._data['arranger'] = v }

  get translator(): string | undefined { return this._data['translator'] }
  set translator(v: string | undefined) { if (isDefined(v)) this._data['translator'] = v }

  get copyright(): string | undefined { return this._data['copyright'] }
  set copyright(v: string | undefined) { if (isDefined(v)) this._data['copyright'] = v }

  get dateCreated(): string | undefined { return this._data['dateCreated'] }
  set dateCreated(v: string | undefined) { if (isDefined(v)) this._data['dateCreated'] = v }

  /**
   * 创作日期。
   * 内部用真 {@link DateSingle}（或 DatePrimitive 子类）存储。
   * setter 接受 string | DateSingle | DateRelative；getter 返回其 str 表示
   * （year/month/day 以 '/' 连接，缺失补 '--'
   */
  get date(): string | undefined {
    return isNil(this._dateSingle) ? this._data['dateCreated'] : this._dateSingle.toString()
  }
  set date(v: string | DateSingle | DateRelative | undefined) {
    if (isNil(v)) return
    if (v instanceof DateSingle) {
      this._dateSingle = v
      this._data['dateCreated'] = v.toString()
    } else if (v instanceof DateRelative) {
      this._dateSingle = v
      this._data['dateCreated'] = v.toString()
    } else {
      this._dateSingle = new DateSingle(v)
      this._data['dateCreated'] = normalizeDateString(v)
    }
  }

  get movementName(): string | undefined { return this._data['movementName'] }
  set movementName(v: string | undefined) { if (isDefined(v)) this._data['movementName'] = v }

  get movementNumber(): string | undefined { return this._data['movementNumber'] }
  set movementNumber(v: string | undefined) { if (isDefined(v)) this._data['movementNumber'] = v }

  get publisher(): string | undefined { return this._data['publisher'] }
  set publisher(v: string | undefined) { if (isDefined(v)) this._data['publisher'] = v }

  // ---- 补全字段----

  /** composer 复数。返回元组。 */
  get composers(): readonly string[] {
    const fromContributors = this._contributors.filter(c => c.role === 'composer').map(c => c.name)
    if (fromContributors.length > 0) return fromContributors
    const c = this._data['composer']
    return isNil(c) ? [] : [c]
  }

  /** lyricist 复数。 */
  get lyricists(): readonly string[] {
    const fromContributors = this._contributors.filter(c => c.role === 'lyricist').map(c => c.name)
    if (fromContributors.length > 0) return fromContributors
    const l = this._data['lyricist']
    return isNil(l) ? [] : [l]
  }

  /** librettist。 */
  get librettist(): string | undefined { return this._data['librettist'] }
  set librettist(v: string | undefined) { if (isDefined(v)) this._data['librettist'] = v }

  /** librettist 复数。 */
  get librettists(): readonly string[] {
    const l = this._data['librettist']
    return isNil(l) ? [] : [l]
  }

  /** 副标题。 */
  get alternativeTitle(): string | undefined { return this._data['alternativeTitle'] }
  set alternativeTitle(v: string | undefined) { if (isDefined(v)) this._data['alternativeTitle'] = v }

  /** 作品号。 */
  get opusNumber(): string | undefined { return this._data['opusNumber'] }
  set opusNumber(v: string | undefined) { if (isDefined(v)) this._data['opusNumber'] = v }

  /** 创作地点。 */
  get localeOfComposition(): string | undefined { return this._data['localeOfComposition'] }
  set localeOfComposition(v: string | undefined) { if (isDefined(v)) this._data['localeOfComposition'] = v }

  /** 题献。 */
  get dedicatedTo(): string | undefined { return this._data['dedicatedTo'] }
  set dedicatedTo(v: string | undefined) { if (isDefined(v)) this._data['dedicatedTo'] = v }

  /** 委托人。 */
  get commissionedBy(): string | undefined { return this._data['commissionedBy'] }
  set commissionedBy(v: string | undefined) { if (isDefined(v)) this._data['commissionedBy'] = v }

  /** 卷号。 */
  get volumeNumber(): number | undefined {
    const v = this._data['volumeNumber']
    return isNil(v) ? undefined : Number(v)
  }
  set volumeNumber(v: number | undefined) {
    if (isDefined(v)) this._data['volumeNumber'] = String(v)
  }

  /** 总卷数。 */
  get numberOfVolumes(): number | undefined {
    const v = this._data['numberOfVolumes']
    return isNil(v) ? undefined : Number(v)
  }
  set numberOfVolumes(v: number | undefined) {
    if (isDefined(v)) this._data['numberOfVolumes'] = String(v)
  }

  /** 编号。 */
  get number(): string | undefined { return this._data['number'] }
  set number(v: string | undefined) { if (isDefined(v)) this._data['number'] = v }

  /** 软件标识。 */
  get software(): readonly string[] {
    const s = this._data['software']
    return isNil(s) ? ['songxml'] : [s]
  }

  /** 最佳标题。优先 title，否则 movementName。 */
  get bestTitle(): string | undefined {
    return defaultTo(this._data['title'], this._data['movementName'])
  }

  /** 最佳乐章标题。 */
  get bestMovementTitle(): string | undefined {
    return defaultTo(this._data['movementName'], this._data['title'])
  }

  /**
   * 跨字段搜索。
   * 返回所有含指定字符串的字段值。
   */
  all(searchString?: string): string[] {
    const allValues = Object.values(this._data).filter((v): v is string => isDefined(v))
    if (isNil(searchString)) return allValues
    return allValues.filter(v => v.includes(searchString))
  }

  /**
   * 搜索。
   * 返回所有匹配的字段名。
   */
  search(searchString: string): string[] {
    return Object.entries(this._data)
      .filter(([, v]) => isDefined(v) && v.includes(searchString))
      .map(([k]) => k)
  }

  // ---- 命名空间访问----

  /**
   * 把 key（uniqueName 或 'namespace:name'）解析为内部存储 key。
   * 命名空间形式（如 'dcterms:title'）→ uniqueName（如 'title'）
   * 已是 uniqueName 的原样返回；自定义 key 原样返回。
   */
  private resolveKey(key: string): string {
    if (isDefined(NAMESPACE_NAME_TO_UNIQUE_NAME[key])) {
      return NAMESPACE_NAME_TO_UNIQUE_NAME[key]
    }
    return key
  }

  /**
   * 字典式取值。
   * 支持 uniqueName 与 'namespace:name'，返回 Text 元组（与 一致）。
   * 非标准 key 抛 KeyError。
   */
  getValue(key: string): Text[] {
    if (!isString(key)) {
      throw new Error('metadata key must be str')
    }
    const resolved = this.resolveKey(key)
    const value = this._data[resolved]
    if (isNil(value)) return []
    return [new Text(value)]
  }

  /** getValue 的短别名。 */
  get(key: string): Text[] {
    return this.getValue(key)
  }

  /**
   * 字典式设值。
   * value 可为 string、Text 或其数组/元组（取首个非空）。
   */
  setValue(key: string, value: unknown): void {
    const resolved = this.resolveKey(key)
    const first = isArray(value) ? value[0] : value
    if (isNil(first)) {
      delete this._data[resolved]
      return
    }
    if (first instanceof Text) {
      this._data[resolved] = first.toString()
    } else if (isString(first)) {
      this._data[resolved] = first
    } else {
      this._data[resolved] = String(first)
    }
  }

  /** setValue 的短别名。 */
  set(key: string, value: unknown): void {
    this.setValue(key, value)
  }

  /**
   * 返回一个支持真索引访问 `[]` 的代理映射。
   *
   * 用法：`md.asMapping['dcterms:title']` → Text[]
   *      `md.asMapping['dcterms:title'] = ['desc']`。
   * 直接在 Metadata 实例上加索引签名会与众多命名 getter 的强类型冲突
   * 故用此 Proxy 工厂提供  风格的字典访问。
   */
  asMapping(): Record<string, Text[]> {
    const self = this
    return new Proxy({} as Record<string, Text[]>, {
      get(_t, prop: string) {
        if (!isString(prop)) return undefined
        return self.getValue(prop)
      },
      set(_t, prop: string, value: unknown) {
        if (isString(prop)) self.setValue(prop, value)
        return true
      },
    })
  }

  /**
   * 判断 uniqueName 是否为标准贡献者属性。
   */
  static isContributorUniqueName(uniqueName: string | undefined): boolean {
    if (isNil(uniqueName)) return true  // None 是合法的自定义贡献者角色
    const desc = UNIQUE_NAME_TO_PROPERTY_DESCRIPTION[uniqueName]
    return isDefined(desc) && desc.isContributor === true
  }

  /**
   * 命名空间名 → uniqueName。
   * 无此标准属性返回 undefined。
   */
  static namespaceNameToUniqueName(namespaceName: string): string | undefined {
    return NAMESPACE_NAME_TO_UNIQUE_NAME[namespaceName]
  }

  /**
   * uniqueName → 命名空间名。
   * 无此标准属性返回 undefined。本库额外补了 humdrum:OPC/ODE/OCO/OPS/OVM/ONM
   * 用于 miscellaneous 输出（见 MISC_FIELD_NAMESPACE）。
   */
  static uniqueNameToNamespaceName(uniqueName: string): string | undefined {
    if (isDefined(UNIQUE_NAME_TO_NAMESPACE_NAME[uniqueName])) {
      return UNIQUE_NAME_TO_NAMESPACE_NAME[uniqueName]
    }
    return MISC_FIELD_NAMESPACE[uniqueName]
  }

  // ---- Contributors ----

  get contributors(): readonly Contributor[] { return this._contributors }

  addContributor(role: string, name: string): void {
    this._contributors.push(new Contributor(role, name))
  }

  getContributorsByRole(role: string): Contributor[] {
    return this._contributors.filter(c => c.role === role)
  }

  // ---- toElements / toElement（产出 MusicXML work/movement-number/movement-title/identification）----

  /**
   * 产出 MusicXML 顶层元素数组。
   *
   * 输出：`<work>`/`<movement-number>`/`<movement-title>`/`<identification>`
   * 都是 `<score-partwise>` 的**直接并列子元素**，无外层包裹。
   * 因此本方法返回多个并列元素，而非单一虚构根标签。
   *
   * @returns 顶层元素数组（work / movement-number / movement-title / identification）
   */
  toElements(): ReactElement[] {
    const children: ReactElement[] = []

    // <work><work-title>
    if (isDefined(this.title)) {
      children.push(el('work', undefined,
        el('work-title', undefined, this.title),
      ))
    }
    // <movement-number>（score-partwise 直接子元素， 实测）
    if (isDefined(this.movementNumber)) {
      children.push(el('movement-number', undefined, this.movementNumber))
    }
    // <movement-title>
    if (isDefined(this.movementName)) {
      children.push(el('movement-title', undefined, this.movementName))
    }

    // <identification>（creators + rights + miscellaneous 合并到同一 identification
    const idChildren: ReactElement[] = []
    // creators
    for (const c of this._contributors) {
      idChildren.push(el('creator', { type: c.role }, c.name))
    }
    if (isDefined(this.composer) && !this._contributors.some(c => c.role === 'composer')) {
      idChildren.push(el('creator', { type: 'composer' }, this.composer))
    }
    if (isDefined(this.lyricist)) {
      idChildren.push(el('creator', { type: 'lyricist' }, this.lyricist))
    }
    // rights/copyright
    if (isDefined(this.copyright)) {
      idChildren.push(el('rights', undefined, this.copyright))
    }

    // <miscellaneous>
    // 遍历 _data，跳过 software/title/movementName/movementNumber/copyright（已单独发或属 songxmlFileInfo）
    // 其余按 uniqueNameToNamespaceName 发 <miscellaneous-field name="ns:name">。
    const miscFields: ReactElement[] = []
    for (const [key, value] of Object.entries(this._data)) {
      if (isNil(value)) continue
      if (key === 'software' || key === 'title' || key === 'movementName'
        || key === 'movementNumber' || key === 'copyright' || key === 'composer'
        || key === 'lyricist') continue
      const namespaceName = defaultTo(Metadata.uniqueNameToNamespaceName(key), key)
      if (namespaceName.startsWith('songxmlFileInfo:')) continue
      miscFields.push(el('miscellaneous-field', { name: namespaceName }, String(value)))
    }
    if (miscFields.length > 0) {
      idChildren.push(el('miscellaneous', undefined, ...miscFields))
    }

    if (idChildren.length > 0) {
      children.push(el('identification', undefined, ...idChildren))
    }

    return children
  }

  /**
   * 单根序列化（保留 toElement 签名兼容）。
   *
   *  的这些元数据元素在 `<score-partwise>` 下是并列的，没有合法的单一根标签
   * （早期实现的 `identification-group` 是虚构标签，MusicXML 无此元素）。
   * 当只有一个元素时直接返回它；多个时用透明 Fragment 聚合（`renderToXml` 会展开数组）。
   */
  override toElement(): ReactElement {
    const elements = this.toElements()
    if (elements.length === 1) return elements[0]
    // 多元素：返回数组（renderToXml 支持数组子节点），用一个最外层合法容器无法表达并列语义
    // 故返回数组作为「多个并列元素」的表示。
    return elements as unknown as ReactElement
  }

  protected override _reprInternal(): string {
    return defaultTo(this.title, '')
  }
}
