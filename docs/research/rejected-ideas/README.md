# Rejected ideas

| Idea | Why it was dropped | Reconsider when |
| --- | --- | --- |
| Ranking weights tuned on the current corpus | Adaptive ordering found no additional defects in the [fixed corpus](../../BENCHMARKS.md). Tuning on it would only fit the sample. | An independent multi-project corpus exists |
| Node 22 support in 0.1 | Four months of remaining support against extra runtime branches ([FD-002](../../decisions/FD-002-node-support.md)) | Early users ask for it |
| A wide set of mutation operators | StrykerJS already does this well | A missing operator hides a real, reported bug |
| An MCP tool that runs checks | Execution would move behind a model's tool call. The CLI keeps the client's own permission prompt visible. | A client offers verifiable human approval |
| SQLite for local history | No measured slowdown with JSON files | A profile shows one |
