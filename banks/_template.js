/*!
 * 刷题小站 · 科目模板
 * ------------------------------------------------------------
 * 这是「用代码新增科目」的模板文件，本身不会被页面加载。
 *
 * 添加步骤：
 *   1. 复制本文件并重命名，例如 banks/economic-law.js
 *   2. 修改下面的 id / name / tag / accent / questions
 *   3. 打开 index.html，在「内置科目」处照样加一行：
 *        <script src="banks/economic-law.js"></script>
 *   4. 刷新页面即可生效（纯静态，无需构建、无需安装依赖）
 *
 * 更省事的方式：直接在网页上点「添加科目」粘贴题目，不用改代码；
 * 在「已导入 → 导出 .js」下载文件放进 banks/ 目录，也能变成永久内置科目。
 *
 * 字段说明：
 *   id       唯一标识，小写字母 / 数字 / - / _，不能与已有科目重复
 *   name     科目名称（必填）
 *   tag      简称（可选，默认取名称前 4 个字）
 *   accent   主题色，形如 '#0ea5a4'（可选）
 *   questions 题目数组（必填）：
 *     id     题号（可选，缺省按顺序自动编号）
 *     type   'single' 单选 | 'multiple' 多选 | 'judge' 判断
 *     stem   题干
 *     options 选项：
 *              - 对象数组 [{ key: 'A', text: '选项一' }, ...]
 *              - 或简写为字符串数组 ['选项一', '选项二', ...]（自动分配 A、B、C…）
 *              - 判断题可省略 options（选项固定为 正确 / 错误）
 *     answer 答案：单选 'A'；多选 'AB'（顺序随意）；判断 '正确' 或 '错误'
 *     note   解析（可选），会显示在判定结果和错题回顾里，支持换行
 */
registerBank({
  id: 'my-subject',
  name: '我的科目',
  tag: '新科目',
  accent: '#0ea5a4',
  description: '一句话介绍这个科目（可选）',
  questions: [
    {
      id: 1,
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
      type: 'multiple',
      stem: '这是一道多选题的题干（ ）。',
      // options 也可以直接写字符串数组
      options: ['第一个选项', '第二个选项', '第三个选项', '第四个选项'],
      answer: 'ABD',
      note: '多选题答案写成 "ABD" 即可，顺序随意。'
    },
    {
      id: 3,
      type: 'judge',
      stem: '这是一道判断题的题干。',
      answer: '正确'
      // 判断题不用写 options；答案写 正确 / 错误
    }
  ]
});
