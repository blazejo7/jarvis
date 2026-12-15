// The AI council: Claude, ChatGPT, Gemini and Grok (whichever are connected) each answer
// on their own, then review each other's answers blind and vote, then Claude writes the verdict.
import * as llm from './llm.js';

const obj = (props, req = Object.keys(props)) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const S = { type: 'string' };
const VOTE_SCHEMA = obj({ best: S, reason: S, corrections: { type: 'array', items: S } });
const VERDICT_SCHEMA = obj({ spoken: S, report: S, agreement: { type: 'string', enum: ['unanimous', 'majority', 'split'] } });

const letter = i => String.fromCharCode(65 + i);

/** Count votes; ignores self-votes and unknown letters. Returns { tally, winner }. */
export function tally(votes, n) {
  const tallyMap = {};
  for (const v of votes) {
    const k = String(v.best || '').trim().toUpperCase().slice(0, 1);
    const idx = k.charCodeAt(0) - 65;
    if (idx < 0 || idx >= n || idx === v.self) continue;
    tallyMap[k] = (tallyMap[k] || 0) + 1;
  }
  const winner = Object.entries(tallyMap).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  return { tally: tallyMap, winner };
}

/**
 * runCouncil(question, { debate, ask, emit, members })
 * debate=false: answer + verdict (fast). debate=true: answer + blind cross-review vote + verdict.
 */
export async function runCouncil(question, { debate = true, ask = llm.ask, emit = () => {}, members, context = '' } = {}) {
  let seats = members || llm.providers();
  if (seats.length < 2) seats = [...new Set([...seats, 'free'])]; // a free model makes it a real second opinion
  if (!seats.length) throw new Error('No AI is connected');
  emit({ type: 'council', members: seats });

  emit({ type: 'phase', phase: 'answering' });
  const answers = (await Promise.all(seats.map(async name => {
    emit({ type: 'agent_start', id: name, role: 'council member', provider: name });
    try {
      const r = await ask(name, {
        system: 'You sit on a council of AIs advising one person. Answer the question directly and accurately in under 250 words. Say plainly where you are unsure.',
        prompt: (context ? 'Context: ' + context + '\n\n' : '') + question, maxTokens: 900, timeoutMs: 40000,
      });
      emit({ type: 'agent_done', id: name, by: name, ms: r.ms, preview: r.text.slice(0, 200) });
      return { name, text: r.text, ms: r.ms };
    } catch (e) {
      emit({ type: 'agent_error', id: name, error: String(e.message || e) });
      return null;
    }
  }))).filter(a => a && a.text);
  if (!answers.length) throw new Error('No council member answered');

  const block = answers.map((a, i) => `Answer ${letter(i)}:\n${a.text}`).join('\n\n');
  let votes = [], result = { tally: {}, winner: null };
  if (debate && answers.length > 1) {
    emit({ type: 'phase', phase: 'debating' });
    votes = (await Promise.all(answers.map(async (a, self) => {
      try {
        const r = await ask(a.name, {
          system: `You are reviewing anonymous answers from a council. One of them (Answer ${letter(self)}) is yours: you may not vote for it. Pick the best other answer by letter and list factual corrections to any answer.`,
          prompt: `Question: ${question}\n\n${block}`, schema: VOTE_SCHEMA, maxTokens: 600, timeoutMs: 40000,
        });
        if (!r.json) return null;
        const v = { voter: a.name, self, ...r.json };
        emit({ type: 'vote', voter: a.name, best: v.best, reason: String(v.reason || '').slice(0, 200) });
        return v;
      } catch { return null }
    }))).filter(Boolean);
    result = tally(votes, answers.length);
  }

  emit({ type: 'phase', phase: 'verdict' });
  const judge = seats.includes('claude') ? 'claude' : answers[0].name;
  let verdict;
  try {
    const r = await ask(judge, {
      deep: true,
      system: 'You chair the council. Write the final answer: take what the members agree on, apply valid corrections, and state clearly where they disagree and who is more convincing. "report": markdown, naming members by their names. "spoken": 1-3 short sentences for Jarvis to say aloud, British-butler tone, leading with the answer.',
      prompt: `Question: ${question}\n\n${answers.map((a, i) => `Answer ${letter(i)} (${llm.LABELS[a.name] || a.name}):\n${a.text}`).join('\n\n')}`
        + (votes.length ? `\n\nVotes: ${JSON.stringify(result.tally)}\nCorrections raised:\n- ${votes.flatMap(v => v.corrections || []).join('\n- ') || 'none'}` : ''),
      schema: VERDICT_SCHEMA, maxTokens: 3000, timeoutMs: 90000,
    });
    verdict = r.json?.report ? r.json : { report: r.text, spoken: r.text.slice(0, 300), agreement: 'split' };
  } catch {
    const best = answers[(result.winner?.charCodeAt(0) ?? 65) - 65] || answers[0];
    verdict = { report: best.text, spoken: best.text.split(/(?<=[.!?])\s/).slice(0, 2).join(' '), agreement: 'split' };
  }

  return {
    question,
    answers: answers.map((a, i) => ({ letter: letter(i), name: a.name, label: llm.LABELS[a.name] || a.name, text: a.text, ms: a.ms })),
    votes: votes.map(({ voter, best, reason }) => ({ voter, best, reason })),
    ...result,
    final: verdict,
  };
}
