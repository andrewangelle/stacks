import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  checkModule,
  consumerVerdict,
  moduleIndex,
  moduleLibraries,
  stageProfile,
  tree,
  withScratch,
} from '@0no-co/react-tla';

const modelsDir = path.resolve(import.meta.dirname, '../react-tla/models');
const packageModules = moduleIndex(tree);

type Constants = Record<string, string>;

export type ModelCheck = {
  module: string;
  /** Sizes to explore. The first is graded; the rest only have to pass. */
  bounds: Constants[];
  /** Constants that describe the design with and without the fix. */
  fixed: Constants;
  broken: Constants;
  /** What must always hold, by invariant name. */
  invariants: Record<string, string>;
  /** An invariant that must be violated, proving the interesting state is reached. */
  unreachable: string;
};

function toConfig(constants: Constants, invariants: string[]) {
  return [
    'SPECIFICATION Spec',
    'CHECK_DEADLOCK FALSE',
    ...Object.entries(constants).map(
      ([name, value]) => `CONSTANT ${name} = ${value}`,
    ),
    `INVARIANTS ${invariants.join(' ')}`,
    '',
  ].join('\n');
}

/**
 * Checks that the fixed design keeps every invariant and that the broken one
 * violates each of them, so an invariant that can never fail is caught too.
 */
export function checkModel({
  module,
  bounds: [bounds, ...otherBounds],
  fixed,
  broken,
  invariants,
  unreachable,
}: ModelCheck) {
  const source = readFileSync(path.join(modelsDir, `${module}.tla`), 'utf8');
  const names = Object.keys(invariants);

  return withScratch('stacks-models-', (scratch) => {
    let runs = 0;

    function run(constants: Constants, checked: string[]) {
      const home = path.join(scratch, String(runs++));
      const config = toConfig(constants, checked);
      const file = stageProfile(home, module, source, config);
      const libraries = moduleLibraries(tree, packageModules, file);

      return {
        file,
        config,
        result: checkModule(
          `${module}.tla`,
          `${module}.cfg`,
          home,
          1,
          libraries,
        ),
      };
    }

    const design = run({ ...bounds, ...fixed }, names);

    return consumerVerdict({
      pristine: design.result,
      pristineConfig: design.config,
      modelFiles: [design.file],
      projection: 'every frame',
      properties: names.map((name) => ({ name, statement: invariants[name] })),
      faults: Object.fromEntries(
        names.map((name) => [
          name,
          run({ ...bounds, ...broken }, [name]).result,
        ]),
      ),
      witnesses: [
        {
          name: unreachable,
          run: run({ ...bounds, ...fixed }, [unreachable]).result,
        },
      ],
      alternates: otherBounds.map(
        (other) => run({ ...other, ...fixed }, names).result,
      ),
    });
  });
}
