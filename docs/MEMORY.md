# Local learning in ouput fault_

Run a trusted check, index its evidence, then opt into ordering on another check.

```sh
fault check
fault learn
fault memory insights
fault check --adaptive
fault memory export
```

`fault learn MC-<id>` selects an older check. Supply its original `--config` if
it used another configuration file. Learning verifies the public report identity
and recorded snapshot. A working run requires the same working files and HEAD.
Learning never executes project code or reads private blind cases. Repeating
the command for one ID replaces the record. Incremental cache hits contribute
no new observations.

## Reading the evidence

Each run includes its Git revision, tree, time, runtime and configuration
fingerprints, seed, review plan digest, duration and process count. Observations
identify a case, property or mutation, module, callable when available, outcome,
source and dependency fingerprints, and measured attempt costs. A matching
configuration supplies direct export names and property targets absent from
the report. Without it, property observations are omitted.

`fault memory insights` compares records with current working files and the
default project configuration when available. It lists stale observations,
invalid record count, risks by module and function, and suggested follow-up.
Inspect the contributing run IDs before treating repeated failures as a trend.
Different runs can exercise the same underlying defect. Detection rate divides
suite detections by detections plus survivors. An additional case that catches a
survivor is tracked separately. A missed test requires focused coverage evidence.
An unresolved survivor merits review. Equivalence applies only within the
declared finite domain. Use `fault memory review MC-ID M-ID false-positive`
to record a human assessment, or use `equivalent` or `confirmed` for another
disposition. These assessments appear separately in the export and never
change the measured score.

Confidence describes the method. `repeated` records observations checked in
fresh processes, `sampled` marks successful generated searches, and `uncertain`
marks differences, instability, timeouts or incomplete evidence. These labels
are descriptive and carry no probability estimate.

## Ordering and invalidation

`--adaptive` requires a reachable revision, matching configuration, runtime,
review plan and seed. Each affected module loses priority when its source or
transitive relative imports change. Named cases include their test and control.
Suite file discovery, probe modules and imports also guard mutation priorities.
Without matching probe configuration the entire tree must match. Manifest,
compiler configuration and lockfile changes invalidate dependency fingerprints.
Unresolved imports and detected computed imports fall back to the whole tree.
Static inspection cannot account for every runtime dependency, installed
package, environment variable or file read.

The `dependencies` list stores relative import edges for inspected files.
`dependencyChanges` shows edges added or removed on previously observed files
since each run. It can reveal a new dependency between modules. It covers only
the inspected portion of the project.

Each eligible regression or persistent failure adds three points to the case.
Each verified fix or additional detection adds one. A suite survivor adds one
point to the mutation, or two with a witnessed input. Scores sum across distinct
run IDs. Stable ties preserve the existing order. Regression cards, Project DNA
and per-file budget rotation retain precedence. Timing never affects ranking.
The same limits, repetitions, thresholds and exit rules apply. A tight budget
can change which checks finish. Replay freezes the recorded order without
consulting learning records. Incremental reuse remains a separate option.

## Storage and privacy

Version 1 uses one atomically replaced JSON file per run under
`.missedcase/learning/`. This matches existing local evidence storage, permits
inspection and deletion by run, and avoids database migrations. SQLite would
provide indexed queries for larger histories. The current implementation
scans records on demand. Remove a record to forget its contribution. This
leaves original reports, regression cards and DNA intact.

Records contain project identifiers and digests, including fingerprints of
edge inputs. They omit raw arguments, outputs, test bodies, criteria and logs.
Digests can reveal guessable inputs. Use synthetic data and inspect exports
before sharing. The full memory export also includes existing regression
cards. Integrity checks detect accidental edits and do not authenticate a
local writer. Only use evidence from trusted projects.

## Human review

Use `fault memory review MC-ID M-ID false-positive` with real run and mutation identifiers. Other labels are `equivalent` and `confirmed`. Review applies only to a survivor or an equivalent within a tested domain. Each judgment has its own timestamp, evidence digest and revision under `.missedcase/dispositions/`. A later disagreement preserves earlier reviews. Both `memory insights` and `memory export` include these annotations. The engine applies no score adjustment or suppression.

For a historical verified fix, `fault generate MC-ID --case ID` rechecks the public contract and tests a generated Node regression against both revisions. [Project DNA](project-dna.md) independently confirms historical inverse edits.

## Revisiting an older check

Use `fault verify --adaptive --incremental` to try a learned archive after the latest report no longer matches. This fallback is limited to committed dependency-free probe suites. The index can suggest a previous MC identifier. The engine reads the original report, checks its identity, full environment including Git revisions, review, seed, repeats and fresh baseline, then applies the existing mutation cache eligibility checks. It runs missing work normally. A review annotation can never authorize reuse. See the [revisit experiment](BENCHMARKS.md#follow-up-experiment-on-returning-to-a-known-revision).
