# FR-012 · What agent-written tests actually check

## 1. Sources
- D. Banik, K. Chowdhury, S. I. Shamim, "All Smoke, No Alarm: Oracle Signals in Agent-Authored Test Code", https://arxiv.org/abs/2606.18168
- A. Hora, R. Robbes, "Are Coding Agents Generating Over-Mocked Tests? An Empirical Study", MSR 2026, https://arxiv.org/abs/2602.00409
- Z. Chen et al., "Rethinking the Value of Agent-Generated Tests for LLM-Based Software Engineering Agents", https://arxiv.org/abs/2602.07900

## 2. Version and read scope
Analyzed 2026-12-31. Banik v1 (16 Jun 2026): method, main results, threats. Hora and Robbes v1 (30 Jan 2026): abstract, introduction, threats. Chen v3 (9 Nov 2026): abstract, introduction, prompt experiment, discussion, threats.

## 3. Problem
A pull request with test files can look verified while checking little.

## 4. Method
Repository mining with syntactic classification (the first two) and analysis of 5,000 agent runs on SWE-bench Verified plus a controlled prompt change (the third).

## 5. Evidence (as reported)
- 86,156 test-file patches from agent pull requests: 80.2% had weak or no explicit oracle signals; strong-oracle share on newly added files ranged from 18% to 67% by agent (regex classifier, 86.7% agreement with humans).
- Of commits that modify tests, 36% of agent commits add mocks against 26% of non-agent commits; agents modify tests in more of their commits (23% vs. 13%).
- Agent test files contained more value-printing statements than assertions. Encouraging or discouraging test writing changed resolved counts by 0 to 13 of 500, not statistically significant, while token use changed substantially.

## 6. Limitations
Syntax is not semantics: a diff classified as weak may sit in a file with existing assertions, and a value assertion may check the wrong thing. Mining attributes authorship from commit traces. One scaffold and Python only in the third study.

## 7. What Fault can learn
- `audit` counts assertions (`fewer-assertions`) but not their strength; `mock-audit` covers one specific pattern (asserting on the mocked value).
- A green run of agent-written tests is weak evidence; the mutation step and independent examples are what measure it.
- Do not reward the number of tests anywhere in Fault's output.

## 8. Implementation
Advisory `audit` signal `weak-oracle`: a test added or changed whose only checks are existence, truthiness, mock-call or snapshot forms (`toBeDefined`, `toBeTruthy`, `toHaveBeenCalled`, `toMatchSnapshot`, or none). Path and line only, exit code unchanged, with a `fix` text asking for the expected value from the requirement. Custom assertion helpers will cause false findings; document that.

## 9. Experimental validation
Label a sample of tests from public JS/TS repositories by two people; report precision and recall of the signal. Then check whether flagged tests kill fewer mutants than unflagged ones in the same files. If they do not, drop the signal.

## 10. Ouput article?
**Maybe**, if the mutation correlation is measured on JS/TS. The prevalence findings belong to the cited studies.
