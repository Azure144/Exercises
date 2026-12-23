/*!
 * Exercises · 科目模板
 * ------------------------------------------------------------
 * 本站是纯静态网站，题库只能通过仓库里的 banks/*.js 文件添加。
 *
 * 添加一个新科目的步骤：
 *   1. 复制本文件并重命名，例如 banks/economic-law.js
 *   2. 修改下面的 id / name / tag / chapters / questions / calculations
 *   3. 打开 index.html，在「内置科目」处照样加一行：
 *        <script src="banks/economic-law.js"></script>
 *   4. 提交并推送（或重新上传到 Cloudflare Pages）即可生效
 *
 * 字段说明：
 *   id        唯一标识，小写字母 / 数字 / - / _，不能与已有科目重复
 *   name      科目名称（必填）
 *   tag       简称（可选，默认取名称前 4 个字）
 *   description  一句话简介（可选）
 *   chapters  章节数组（可选）：[{ id: 'ch1', name: '第一章 章节名' }, ...]
 *             声明顺序就是设置页「章节范围」的展示顺序；不写或只有一章时不显示章节选择
 *   questions 题目数组（必填）：
 *     id      题号（可选，缺省按顺序自动编号）
 *     chapter 所属章节 id（可选，对应 chapters 里的 id；未标注的题会归入「其他」）
 *     type    'single' 单选 | 'multiple' 多选 | 'judge' 判断
 *     stem    题干
 *     options 选项：
 *               - 对象数组 [{ key: 'A', text: '选项一' }, ...]
 *               - 或简写为字符串数组 ['选项一', '选项二', ...]（自动分配 A、B、C…）
 *               - 判断题可省略 options（选项固定为 正确 / 错误）
 *     answer  答案：单选 'A'；多选 'AB'（顺序随意）；判断 '正确' 或 '错误'
 *     note    解析（可选），显示在判定结果和错题回顾里，支持换行
 *   calculations  计算题 / 综合题数组（可选，不参与刷题与正确率统计）：
 *     id      题号（可选，缺省按顺序自动编号）
 *     chapter 所属章节 id（可选，建议复用上面的 chapters，用于主观题专区按章节分组）
 *     kind    '计算题'（缺省）/ '综合题' / '简答题' / '案例题' 等，会作为标签显示
 *     stem    题干（支持多行，一行显示为一段）
 *     solution  答案与解析（必填，支持多行分步过程）
 *
 * 提示：题库文件加载时会自动校验，格式有误会跳过该科目并在控制台给出中文原因。
 */
registerBank({
  id: 'my-subject',
  name: '我的科目',
  tag: '新科目',
  description: '一句话介绍这个科目（可选）',
  chapters: [
    { id: 'ch1', name: '第一章 示例章节' },
    { id: 'ch2', name: '第二章 示例章节' }
  ],
  questions: [
    {
      id: 1,
      chapter: 'ch1',
      type: 'single',
      stem: '这是一道单选题的题干（ ）。',
      options: [
        { key: 'A', text: '选项一' },
        { key: 'B', text: '选项二' },
        { key: 'C', text: '选项三' },
        { key: 'D', text: '选项四' }
      ],
      answer: 'A',
      note: '解析写在这里，可选。'
    },
    {
      id: 2,
      chapter: 'ch1',
      type: 'multiple',
      stem: '这是一道多选题的题干（ ）。',
      // options 也可以直接写字符串数组
      options: ['第一个选项', '第二个选项', '第三个选项', '第四个选项'],
      answer: 'ABD',
      note: '多选题答案写成 "ABD" 即可，顺序随意。'
    },
    {
      id: 3,
      chapter: 'ch2',
      type: 'judge',
      stem: '这是一道判断题的题干。',
      answer: '正确'
      // 判断题不用写 options；答案写 正确 / 错误
    }
  ],
  // 可选：计算题 / 综合题单独成区，不计入刷题与正确率统计
  calculations: [
    {
      id: 1,
      chapter: 'ch1',
      kind: '计算题',
      stem: '计算题题干（可多行，例如列出业务资料与要求）。',
      solution: '答案与解析（分步计算过程，可换行）。'
    }
  ]
});
