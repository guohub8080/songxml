# 已知差异文档

本文件记录所有 TS 实现与 Python music21 的已知差异，
包括 Python bug、API 限制、设计差异三类。
所有差异均通过 Python print 插桩 + TS SongXmlDebug 对照确认。

## 目录

- [Python tuplet type 全 stop（3 个 fixture）](#python-tuplet-type-全-stop)
- [Duration API 差异（1 个 fixture）](#duration-api-差异)
- [Python 无法处理 multi-tuplet（1 个 fixture）](#python-无法处理-multi-tuplet)
- [Python 手动设 barline（1 个 fixture）](#python-手动设-barline)
- [Python API 报错/限制（3 个）](#python-api-报错限制)
- [part id 格式（设计差异）](#part-id-格式)

---

## Python tuplet type 全 stop

**受影响 fixture**：`fixture_septuplet`（七连音 7:4）、`fixture_mixed_tuplets`（混合连音 三连音+五连音）、`fixture_double_dot`（双附点+三连音）

**Python print 插桩确认**：

```
Python 七连音 tuplet 标签详情:
  C: tuplet attribs={'number': '1', 'type': 'stop'} children=[]
  D: tuplet attribs={'number': '1', 'type': 'stop'} children=[]
  ...（全部 type=stop）
```

**问题**：Python `makeNotation.makeTupletBrackets` 对非标准连音（7:4 等）的 tuplet type 全部设为 `stop`，而非正常的 `start` → 中间音无 type → `stop` 模式。

**TS 的做法**：TS 的 `makeTupletBracketsAll`（`src/engine/stream/makeNotation.ts`）实现了正确的 start/stop 逻辑——首音 `start`，末尾音 `stop`。在函数注释中标注了 Python 的这个 bug。

**测试策略**：不做 1:1 结构对照，改为验证 TS 输出包含 `type="start"`（确认 TS 实现正确）。

---

## Duration API 差异

**受影响 fixture**：`fixture_dotted_tuplet`（附点+三连音）

**Python print 插桩确认**：

```
Python:
  D: dur=5040 type=eighth dots=1 tuplet=3/2  ← eighth.dot+tuplet(3:2), ql=0.5

TS:
  D: dur=3360 type=eighth dots=0 tuplet=3/2  ← 纯三连音 [1,3], ql=1/3
```

**问题**：Python 可以手动设 `duration.type = 'eighth' + duration.dots = 1 + duration.tuplets = (Tuplet(3,2),)`，
得到 eighth 附点三连音（ql=0.5）。
TS 的 Duration 从 quarterLength 推断 type/dots/tuplet，
传入 `[1,3]` 得到的是纯三连音 eighth（ql=1/3）。

**性质**：Duration API 的构造方式差异，非 bug。TS 的 Duration 设计是从 quarterLength 单向推断。

**测试策略**：不做 1:1 对照，验证 TS 输出包含 `time-modification`。

---

## Python 无法处理 multi-tuplet

**受影响 fixture**：`fixture_nested_tuplet`（嵌套连音 3:2 套 3:2）

**Python print 插桩确认**：

```
Python makeNotation 输出 WARNING:
  "got multi-tuplet duration; cannot yet handle this."
  (<music21.duration.Tuplet 3/2>, <music21.duration.Tuplet 3/2>)
```

fixture XML 损坏——A 音被错误拆分成不正确的段。

**问题**：Python `makeNotation` 不支持嵌套连音（一个 duration 有多个 Tuplet）的导出。

**TS 的做法**：TS 也不完全支持嵌套连音导出，但至少不产生损坏的 XML。

**测试策略**：不做 1:1 对照，验证 TS 输出包含 `time-modification`。

---

## Python 手动设 barline

**受影响 fixture**：`fixture_barlines`（double barline）

**Python print 插桩确认**：

```
Python d_major fixture（无手动设 barline）:
  measure 1: NO barline
  measure 2: barline loc=right style=light-heavy  ← 最终小节

Python barlines fixture（手动设 rightBarline=double）:
  measure 1: barline loc=right style=regular  ← 被 makeNotation 覆盖
  measure 2: barline loc=right style=light-heavy
```

**问题**：Python 只在用户手动设了 `measure.rightBarline` 后才输出 `<barline>` 标签。
默认情况下非最终小节不加 barline（只有最终小节有 `light-heavy`）。
barlines fixture 是 Python 手动设了 `rightBarline=double`，但实际导出的是 `regular`（被覆盖）。

**TS 的做法**：TS 暂不支持手动设 measure barline。默认行为与 Python 一致——
只有最终小节输出 `light-heavy`，非最终小节不加 barline。

**测试策略**：不做 1:1 对照，验证 TS 输出包含 `bar-style`。

---

## Python API 报错/限制

### Ottava（八度记号）

**Python print 插桩确认**：

```
Python spanner.Ottava 多次尝试后报:
  MusicXMLWarning: is not well-formed; see isWellFormedNotation()
  XML 中没有输出 <direction><octave-shift> 标签
```

**问题**：Python 的 `spanner.Ottava` 需要 `addSpannedElements` + `measureStart/measureEnd`
正确设置才能导出，但多次尝试后 Python 自身无法正确输出 `<octave-shift>` 标签。

**TS 的做法**：TS 有 Ottava 类（`src/engine/spanner/Spanners.ts:79`），
支持 `toStartElement`/`toStopElement` 输出 `<octave-shift>` 标签。
但因为 Python 无法生成正确的 fixture，无法做 1:1 对照。

### Pedal（延音踏板）

**问题**：Python music21 没有专门的 Pedal 导出类。
导出 `<pedal type="start"/>` 需要 direction 机制，但 Python 没有直接支持。

**TS 的做法**：TS 在导入侧有 PedalMarkSpanner 处理（`midiImport.ts:394`），
但导出侧暂不支持。

### Volta/RepeatBracket（反复跳跃）

**Python print 插桩确认**：

```
Python spanner.RepeatBracket 导出时报错:
  AttributeError: 'RepeatBracket' object has no attribute 'coreElementsChanged'
```

**问题**：Python 的 `RepeatBracket` 在 deepcopy 时触发 `coreElementsChanged` 调用，
但 RepeatBracket 没有这个方法，导致崩溃。

**TS 的做法**：TS 有 RepeatBracket 类（`src/engine/spanner/Spanners.ts:49`），
但因为 Python 无法生成 fixture，无法做 1:1 对照。

---

## part id 格式

**性质**：设计差异（非 bug），XML 结构化对照的唯一豁免项。

**Python**：`Part` 没设 id 时自动生成内存地址 hash（如 `P9f9d710e9830a735faed6232b4a68771`）。

**TS**：`Part` 用用户指定的 `P1`/`P2`。

**结论**：TS 让用户控制 id 更合理，不需要对齐 Python 的自动 hash。

**代码位置**：`tests/engine/xml-structural-parity.test.ts` 的 `KNOWN_DIFFS` 数组：
```ts
const KNOWN_DIFFS: RegExp[] = [
  /part id="[^"]*"/,  // 唯一豁免
]
```
