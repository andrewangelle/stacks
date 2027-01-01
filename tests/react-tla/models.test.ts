import { expect, test } from '@playwright/test';
import { checkModel, type ModelCheck } from '~test/react-tla/checkModel';

const models: ModelCheck[] = [
  {
    module: 'CardDraft',
    bounds: [
      { Cards: '{"A", "B"}', MaxToken: '3' },
      { Cards: '{"A", "B", "C"}', MaxToken: '4' },
    ],
    fixed: { KeyedByCard: 'TRUE' },
    broken: { KeyedByCard: 'FALSE' },
    invariants: {
      SavedToOwner: 'A draft is only saved to the card it was typed on.',
    },
    unreachable: 'NeverSaved',
  },
  {
    module: 'Placeholder',
    bounds: [{ Items: '{1, 2}' }, { Items: '{1, 2, 3}' }],
    fixed: { UniqueTempIds: 'TRUE' },
    broken: { UniqueTempIds: 'FALSE' },
    invariants: {
      KeysAccepted: 'React accepts the sibling keys of every frame.',
      EveryItemOnce: 'Each saved item is listed exactly once.',
    },
    unreachable: 'NeverAllSaved',
  },
  {
    module: 'CreateLog',
    bounds: [{ Cards: '{1, 2}' }, { Cards: '{1, 2, 3}' }],
    fixed: { LogFromHook: 'FALSE' },
    broken: { LogFromHook: 'TRUE' },
    invariants: {
      EveryCardLogged: 'Every created card gets its activity entry.',
    },
    unreachable: 'NeverTwo',
  },
  {
    module: 'MovePosition',
    bounds: [
      { HomeSize: '3', OtherSize: '1' },
      { HomeSize: '3', OtherSize: '0' },
      { HomeSize: '4', OtherSize: '5' },
    ],
    fixed: { ReadsIndex: 'TRUE', FollowsList: 'TRUE' },
    broken: { ReadsIndex: 'FALSE', FollowsList: 'FALSE' },
    invariants: {
      OffersSelected: 'The selected position is one the form offers.',
      OpensAtCurrent: 'The form opens at the real position of the card.',
    },
    unreachable: 'NeverOther',
  },
  {
    module: 'Rollback',
    bounds: [
      { Writes: '{1, 2}', SameField: 'FALSE' },
      { Writes: '{1, 2, 3}', SameField: 'FALSE' },
      { Writes: '{1, 2, 3}', SameField: 'TRUE' },
    ],
    fixed: { WholeTreeSnapshot: 'FALSE' },
    broken: { WholeTreeSnapshot: 'TRUE' },
    invariants: {
      KeepsCommitted: 'A saved write is still on screen once all settle.',
      DropsFailed: 'A failed write is gone once all settle.',
    },
    unreachable: 'NeverMixed',
  },
  {
    module: 'RollbackRefetch',
    bounds: [
      { Writes: '{1, 2}', MaxFetches: '1' },
      { Writes: '{1, 2}', MaxFetches: '2' },
    ],
    fixed: { RefetchAfterOverlap: 'TRUE', KeepsPending: 'TRUE' },
    broken: { RefetchAfterOverlap: 'FALSE', KeepsPending: 'FALSE' },
    invariants: {
      SettlesOnServer: 'The cache matches the server once all settle.',
      PendingStaysVisible: 'A refetch never hides a pending write.',
    },
    unreachable: 'NeverOverlapped',
  },
];

test.describe('TLA+ models', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'No browser is involved, so one engine is enough',
  );

  for (const model of models) {
    test(`${model.module} holds with the fix and breaks without it`, () => {
      const verdict = checkModel(model);

      expect(verdict.pass, verdict.expected).toBe(true);
    });
  }
});
