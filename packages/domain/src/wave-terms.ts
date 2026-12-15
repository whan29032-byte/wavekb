// Applied to reading and search views only. The PDF text, citations and stored
// pattern identifiers retain their original spelling. Some PDF lines split a word.
export function canonicalWaveTerms(text: string): string {
  return text.replace(/(引导|终结|收缩|扩散)\s+(?=斜\s*[纹紋])/gu, "$1")
    .replace(/斜\s*[纹紋](?:\s*浪)?/gu, "楔形");
}

export const wedgeRuleNote = "第 11 版 PDF 第 112 页与第 44 页的表述相反，疑为误植。按第 44 页的驱动浪规则，浪 3 必须沿推进方向越过浪 1 的终点。";
