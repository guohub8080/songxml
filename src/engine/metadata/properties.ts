/**
 * 元数据属性描述表。
 *
 * 数据驱动的标准元数据属性清单 + 命名空间查找表。
 * 每条 PropertyDescription 描述一个标准元数据属性（Dublin Core / MARC Relator /
 *  自有 / songxmlFileInfo），供 {@link Metadata} 做 `md['namespace:name']`
 * 命名空间访问与 uniqueName 解析。
 *
 * 源：metadata/properties
 * **范围**：含 dcterms(46) + marcrel(41) + musicxml(1) + songxmlFileInfo(4)
 * 共 92 条；排除 humdrum(39)（本库不保留 humdrum 格式）。
 */
import defaultTo from 'lodash/defaultTo'

/** 属性值的运行时类型标识。 */
export const DATE_PRIMITIVE = 'DatePrimitive' as const
export const TEXT = 'Text' as const
export type T_ValueType = typeof DATE_PRIMITIVE | typeof TEXT

/** 单条标准元数据属性描述。 */
export interface I_PropertyDescription {
  uniqueName?: string
  name: string
  namespace: string
  legacyAbbrev?: string
  legacyWorkId?: string
  valueType: T_ValueType
  needsArticleNormalization?: boolean
  isContributor?: boolean
}

/** 取属性的 uniqueName（有则用，否则用 name）。 */
export function uniqueNameOf(prop: I_PropertyDescription): string {
  return defaultTo(prop.uniqueName, prop.name)
}

/** 取属性的 namespace:name。 */
export function namespaceNameOf(prop: I_PropertyDescription): string {
  return `${prop.namespace}:${prop.name}`
}

/**
 * 标准元数据属性清单。
 * 92 条（排除 humdrum）。从  v10.5.0 源提取，字段语义一致。
 */
export const STANDARD_PROPERTY_DESCRIPTIONS: readonly I_PropertyDescription[] = [
  // ---- dcterms（Dublin Core，46 条）----
  { name: 'abstract', namespace: 'dcterms', valueType: TEXT },
  { name: 'accessRights', namespace: 'dcterms', valueType: TEXT },
  { uniqueName: 'alternativeTitle', name: 'alternative', namespace: 'dcterms', legacyAbbrev: 'ota', valueType: TEXT, needsArticleNormalization: true },
  { name: 'audience', namespace: 'dcterms', valueType: TEXT },
  { uniqueName: 'dateAvailable', name: 'available', namespace: 'dcterms', valueType: DATE_PRIMITIVE },
  { name: 'bibliographicCitation', namespace: 'dcterms', valueType: TEXT },
  { name: 'conformsTo', namespace: 'dcterms', valueType: TEXT },
  { uniqueName: 'dateCreated', name: 'created', namespace: 'dcterms', legacyWorkId: 'date', valueType: DATE_PRIMITIVE },
  { uniqueName: 'otherDate', name: 'date', namespace: 'dcterms', valueType: DATE_PRIMITIVE },
  { name: 'dateAccepted', namespace: 'dcterms', valueType: DATE_PRIMITIVE },
  { name: 'dateCopyrighted', namespace: 'dcterms', valueType: DATE_PRIMITIVE },
  { name: 'dateSubmitted', namespace: 'dcterms', valueType: DATE_PRIMITIVE },
  { name: 'description', namespace: 'dcterms', valueType: TEXT },
  { name: 'educationLevel', namespace: 'dcterms', valueType: TEXT },
  { name: 'extent', namespace: 'dcterms', valueType: TEXT },
  { name: 'format', namespace: 'dcterms', valueType: TEXT },
  { name: 'hasFormat', namespace: 'dcterms', valueType: TEXT },
  { name: 'hasPart', namespace: 'dcterms', valueType: TEXT },
  { name: 'hasVersion', namespace: 'dcterms', valueType: TEXT },
  { name: 'identifier', namespace: 'dcterms', valueType: TEXT },
  { name: 'instructionalMethod', namespace: 'dcterms', valueType: TEXT },
  { name: 'isFormatOf', namespace: 'dcterms', valueType: TEXT },
  { name: 'isPartOf', namespace: 'dcterms', valueType: TEXT },
  { name: 'isReferencedBy', namespace: 'dcterms', valueType: TEXT },
  { name: 'isReplacedBy', namespace: 'dcterms', valueType: TEXT },
  { name: 'isRequiredBy', namespace: 'dcterms', valueType: TEXT },
  { uniqueName: 'dateIssued', name: 'issued', namespace: 'dcterms', valueType: DATE_PRIMITIVE },
  { name: 'isVersionOf', namespace: 'dcterms', valueType: TEXT },
  { name: 'language', namespace: 'dcterms', valueType: TEXT },
  { name: 'license', namespace: 'dcterms', valueType: TEXT },
  { name: 'medium', namespace: 'dcterms', valueType: TEXT },
  { uniqueName: 'dateModified', name: 'modified', namespace: 'dcterms', valueType: DATE_PRIMITIVE },
  { name: 'provenance', namespace: 'dcterms', valueType: TEXT },
  { name: 'publisher', namespace: 'dcterms', valueType: TEXT, isContributor: true },
  { name: 'references', namespace: 'dcterms', valueType: TEXT },
  { name: 'relation', namespace: 'dcterms', valueType: TEXT },
  { name: 'replaces', namespace: 'dcterms', valueType: TEXT },
  { name: 'requires', namespace: 'dcterms', valueType: TEXT },
  { uniqueName: 'copyright', name: 'rights', namespace: 'dcterms', valueType: TEXT },
  { name: 'rightsHolder', namespace: 'dcterms', valueType: TEXT, isContributor: true },
  { name: 'source', namespace: 'dcterms', valueType: TEXT },
  { name: 'subject', namespace: 'dcterms', valueType: TEXT },
  { name: 'tableOfContents', namespace: 'dcterms', valueType: TEXT },
  { name: 'title', namespace: 'dcterms', legacyAbbrev: 'otl', valueType: TEXT, needsArticleNormalization: true },
  { name: 'type', namespace: 'dcterms', valueType: TEXT },
  { uniqueName: 'dateValid', name: 'valid', namespace: 'dcterms', valueType: DATE_PRIMITIVE },
  // ---- marcrel（MARC Relator 贡献者，41 条）----
  { uniqueName: 'adapter', name: 'ADP', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'analyst', name: 'ANL', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'annotator', name: 'ANN', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'arranger', name: 'ARR', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'quotationsAuthor', name: 'AQT', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'afterwordAuthor', name: 'AFT', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'dialogAuthor', name: 'AUD', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'introductionAuthor', name: 'AUI', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'calligrapher', name: 'CLL', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'collaborator', name: 'CLB', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'collotyper', name: 'CLT', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'commentaryAuthor', name: 'CWT', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'compiler', name: 'COM', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'composer', name: 'CMP', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'conceptor', name: 'CCP', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'conductor', name: 'CND', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'otherContributor', name: 'CTB', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'editor', name: 'EDT', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'engraver', name: 'EGR', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'etcher', name: 'ETR', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'illuminator', name: 'ILU', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'illustrator', name: 'ILL', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'instrumentalist', name: 'ITR', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'librettist', name: 'LBT', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'lithographer', name: 'LTG', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'lyricist', name: 'LYR', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'metalEngraver', name: 'MTE', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'musician', name: 'MUS', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'proofreader', name: 'PFR', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'platemaker', name: 'PLT', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'printmaker', name: 'PRM', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'producer', name: 'PRO', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'responsibleParty', name: 'RPY', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'scribe', name: 'SCR', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'singer', name: 'SNG', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'transcriber', name: 'TRC', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'translator', name: 'TRL', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'woodEngraver', name: 'WDE', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'woodCutter', name: 'WDC', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'accompanyingMaterialWriter', name: 'WAM', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  { uniqueName: 'distributor', name: 'DST', namespace: 'marcrel', valueType: TEXT, isContributor: true },
  // ---- musicxml / songxmlFileInfo ----
  { name: 'software', namespace: 'musicxml', valueType: TEXT },
  { name: 'fileFormat', namespace: 'songxmlFileInfo', valueType: TEXT },
  { name: 'filePath', namespace: 'songxmlFileInfo', valueType: TEXT },
  { name: 'corpusFilePath', namespace: 'songxmlFileInfo', valueType: TEXT },
  { name: 'fileNumber', namespace: 'songxmlFileInfo', valueType: TEXT },
]

// ---- 由 STANDARD_PROPERTY_DESCRIPTIONS 生成的查找表----

/** namespace:name → PropertyDescription。 */
export const NAMESPACE_NAME_TO_PROPERTY_DESCRIPTION: Record<string, I_PropertyDescription> = {}
for (const p of STANDARD_PROPERTY_DESCRIPTIONS) {
  NAMESPACE_NAME_TO_PROPERTY_DESCRIPTION[namespaceNameOf(p)] = p
}

/** namespace:name → uniqueName。 */
export const NAMESPACE_NAME_TO_UNIQUE_NAME: Record<string, string> = {}
for (const p of STANDARD_PROPERTY_DESCRIPTIONS) {
  NAMESPACE_NAME_TO_UNIQUE_NAME[namespaceNameOf(p)] = uniqueNameOf(p)
}

/** uniqueName → namespace:name。 */
export const UNIQUE_NAME_TO_NAMESPACE_NAME: Record<string, string> = {}
for (const p of STANDARD_PROPERTY_DESCRIPTIONS) {
  UNIQUE_NAME_TO_NAMESPACE_NAME[uniqueNameOf(p)] = namespaceNameOf(p)
}

/** uniqueName → PropertyDescription。 */
export const UNIQUE_NAME_TO_PROPERTY_DESCRIPTION: Record<string, I_PropertyDescription> = {}
for (const p of STANDARD_PROPERTY_DESCRIPTIONS) {
  UNIQUE_NAME_TO_PROPERTY_DESCRIPTION[uniqueNameOf(p)] = p
}

/** uniqueName → valueType。 */
export const UNIQUE_NAME_TO_VALUE_TYPE: Record<string, T_ValueType> = {}
for (const p of STANDARD_PROPERTY_DESCRIPTIONS) {
  UNIQUE_NAME_TO_VALUE_TYPE[uniqueNameOf(p)] = p.valueType
}

/** legacyAbbrev → namespace:name。 */
export const LEGACY_ABBREVIATION_TO_NAMESPACE_NAME: Record<string, string> = {}
for (const p of STANDARD_PROPERTY_DESCRIPTIONS) {
  if (p.legacyAbbrev) {
    LEGACY_ABBREVIATION_TO_NAMESPACE_NAME[p.legacyAbbrev] = namespaceNameOf(p)
  }
}

/** legacyWorkId → namespace:name。 */
export const LEGACY_WORK_ID_TO_NAMESPACE_NAME: Record<string, string> = {}
for (const p of STANDARD_PROPERTY_DESCRIPTIONS) {
  if (p.legacyWorkId) {
    LEGACY_WORK_ID_TO_NAMESPACE_NAME[p.legacyWorkId] = namespaceNameOf(p)
  }
}

/** legacyWorkId → uniqueName。 */
export const LEGACY_WORK_ID_TO_UNIQUE_NAME: Record<string, string> = {}
for (const p of STANDARD_PROPERTY_DESCRIPTIONS) {
  if (p.legacyWorkId) {
    LEGACY_WORK_ID_TO_UNIQUE_NAME[p.legacyWorkId] = uniqueNameOf(p)
  }
}

/** uniqueName → legacyWorkId。 */
export const UNIQUE_NAME_TO_LEGACY_WORK_ID: Record<string, string> = {}
for (const p of STANDARD_PROPERTY_DESCRIPTIONS) {
  if (p.legacyWorkId) {
    UNIQUE_NAME_TO_LEGACY_WORK_ID[uniqueNameOf(p)] = p.legacyWorkId
  }
}

/** 所有 uniqueName。 */
export const ALL_UNIQUE_NAMES: readonly string[] = Object.keys(UNIQUE_NAME_TO_NAMESPACE_NAME)

/** 所有 legacyWorkId。 */
export const ALL_LEGACY_WORK_IDS: readonly string[] = Object.keys(LEGACY_WORK_ID_TO_NAMESPACE_NAME)

/** 所有 legacyAbbrev。 */
export const ALL_LEGACY_ABBREVIATIONS: readonly string[] = Object.keys(LEGACY_ABBREVIATION_TO_NAMESPACE_NAME)

/** 所有 namespace:name。 */
export const ALL_NAMESPACE_NAMES: readonly string[] = Object.keys(NAMESPACE_NAME_TO_PROPERTY_DESCRIPTION)

/**
 * 'software' 是复数属性，排除出单数清单。
 */
const ALL_UNIQUE_NAMES_EXCEPT_SOFTWARE: readonly string[] = ALL_UNIQUE_NAMES.filter(n => n !== 'software')

/** 所有单数属性名。 */
export const ALL_SINGLE_ATTRIBUTE_NAMES: readonly string[] = [
  ...ALL_UNIQUE_NAMES_EXCEPT_SOFTWARE,
  ...ALL_LEGACY_WORK_IDS,
  ...ALL_LEGACY_ABBREVIATIONS,
  'fileFormat', 'filePath', 'fileNumber',
]

/** 所有复数属性名。 */
export const ALL_PLURAL_ATTRIBUTE_NAMES: readonly string[] = [
  'composers', 'librettists', 'lyricists', 'software',
]

/** 所有合法属性名。 */
export const ALL_LEGAL_ATTRIBUTES: readonly string[] = [
  ...ALL_SINGLE_ATTRIBUTE_NAMES,
  ...ALL_PLURAL_ATTRIBUTE_NAMES,
]
