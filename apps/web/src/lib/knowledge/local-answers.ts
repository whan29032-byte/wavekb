import type { AnswerTopic } from "./answer-index";
import { normalizeForSearch } from "./search-text";

function normalize(value: string) {
  return normalizeForSearch(value.normalize("NFKC"))
    .replace(/[^\p{L}\p{N}]/gu, "")
    .replace(/(锯齿|平台)形/g, "$1")
    .replace(/怎么办|请问|可以|怎么|如何|怎样|有什么|是什么|区分|区别|还是|能否|的|吗|和|与/g, "");
}

function ngrams(value: string) {
  const terms = new Set<string>();
  for (let start = 0; start < value.length - 1; start++) {
    terms.add(value.slice(start, start + 2));
    if (start + 2 < value.length) terms.add(value.slice(start, start + 3));
  }
  return terms;
}

// Nearest example per topic, using binary TF-IDF and cosine similarity.
// Include unseen query terms in its norm so stray common words cannot win on their own.
export function createLocalMatcher(topics: AnswerTopic[]) {
  const samples = topics.flatMap((topic) =>
    [topic.question, ...topic.examples, ...topic.units.flatMap((unit) => [unit.title, unit.text])]
      .map((line) => ({ topic, terms: ngrams(normalize(line)) })));
  const frequency = new Map<string, number>();
  for (const { terms } of samples) {
    for (const term of terms) frequency.set(term, (frequency.get(term) ?? 0) + 1);
  }
  const weight = (term: string) => (1 + Math.log((samples.length + 1) / ((frequency.get(term) ?? 0) + 1))) ** 2;
  const norm = (terms: Set<string>) => Math.sqrt([...terms].reduce((sum, term) => sum + weight(term), 0));
  const vectors = samples.map(({ topic, terms }) => ({ topic, terms, length: norm(terms) }));

  return (input: string) => {
    const text = normalize(input);
    const query = ngrams(text);
    const length = norm(query);
    const scores = new Map<AnswerTopic, number>();
    if (length) for (const vector of vectors) {
      if (vector.terms.size === 1 && query.size > 1) continue;
      let dot = 0;
      for (const term of vector.terms) if (query.has(term)) dot += weight(term);
      if (dot) scores.set(vector.topic, Math.max(scores.get(vector.topic) ?? 0, dot / (length * vector.length)));
    }
    const ranked = [...scores].sort((a, b) => b[1] - a[1]);
    const [topic, score] = ranked[0] ?? [null, 0];
    const outOfScope = /买入|卖出|开仓|平仓|做多|做空|喊单|实时行情|明天.*涨|明天.*跌/.test(text);
    // Abstain on weak matches, near ties and incomplete evidence.
    const answer = !outOfScope && topic?.units.length && score >= 0.32 && score - (ranked[1]?.[1] ?? 0) >= 0.06 ? topic : null;
    const related = answer
      ? topics.filter((item) => answer.relatedIds.includes(item.id))
      : ranked.filter(([, value]) => value >= 0.12).slice(0, 3).map(([item]) => item);
    return { answer, related };
  };
}
