// Each link opens the first body page after the chapter title leaf in the eleventh edition.
export const originalChapters = [
  { page: 31, title: "总体概念" },
  { page: 81, title: "波浪构造准则" },
  { page: 127, title: "波浪理论的历史背景与数学背景" },
  { page: 169, title: "比率分析与斐波那契时间数列" },
  { page: 197, title: "长期浪及最新的合成走势图" },
  { page: 213, title: "股票与商品" },
  { page: 233, title: "股市的其他分析手段及其与波浪理论的关系" },
  { page: 253, title: "艾略特演说" },
] as const;

// The appendix starts on PDF page 268.
export const appendixPage = 268;
export const afterwordPage = 314;

export const originalBookGuide = [
  { page: originalChapters[0].page, title: "第一章 · 总体概念" },
  { page: 57, title: "锯齿形" },
  { page: 60, title: "平台形" },
] as const;
