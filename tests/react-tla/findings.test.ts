import type { Page } from '@playwright/test';
import { expect, test } from '~test/fixtures';
import { BoardPageDrag } from '~test/helpers/BoardPageDrag';
import { CardPageChecklists } from '~test/helpers/CardPageChecklists';
import { resetDb } from '~test/helpers/resetDb';
import { seedBoard, seedCard } from '~test/helpers/seed';

/** The combobox shows its selection as the placeholder, leaving the input free to filter. */
function expectSelectedPosition(page: Page, position: string) {
  return expect(
    page.getByRole('combobox', { name: 'Position' }),
  ).toHaveAttribute('placeholder', position);
}

// Each test describes the correct behavior. `test.fail()` sits right before the
// assertion its bug breaks, so a failure during setup still fails the run.
// Remove it when the bug is fixed. See .agents/plans/react-tla-bug-fixes.md.
test.describe('tla checks', () => {
  test.describe.configure({ timeout: 60_000 });
  test.skip(({ isMobile }) => isMobile, 'Covers the desktop card modal');

  let boardPage: BoardPageDrag;
  let cardPage: CardPageChecklists;

  test.beforeEach(async ({ page, request }) => {
    boardPage = new BoardPageDrag(page, request);
    cardPage = new CardPageChecklists(page, request);
  });

  async function seedList(cardTitles: string[]) {
    await resetDb(cardPage.request);
    const board = await seedBoard(cardPage.request, 'Sprint Board');
    const cards = [];
    let listId: string | undefined;

    for (const cardTitle of cardTitles) {
      const { card } = await seedCard(cardPage.request, {
        boardId: board.id,
        listId,
        listTitle: 'To Do',
        cardTitle,
      });
      listId = card.listId;
      cards.push(card);
    }

    return { board, cards };
  }

  test.describe('drafts across a card link', () => {
    test.beforeEach(async () => {
      const { board } = await cardPage.setupWithChecklists([
        { title: 'Launch', items: ['Deploy to staging', 'Notify team'] },
      ]);

      const item = cardPage.page
        .getByTestId('ChecklistCheckboxContainer')
        .first();

      await cardPage.waitForHydratedAction(
        async () => {
          await item.getByTestId('ChecklistContentColumn').hover();
          await item.getByTestId('ChecklistItemOptionsEllipsis').click();
        },
        () => cardPage.page.getByTestId('PopoverOptionsContent').isVisible(),
      );

      await cardPage.waitForChecklistItemConverted();
      await cardPage.page.goto(`/board/${board.id}`);
      await cardPage.openCardFromBoard('Deploy to staging');
    });

    async function followLinkToShipFeature() {
      await cardPage.page
        .getByTestId('CardActivityColumn')
        .getByText('Ship feature', { exact: true })
        .click();

      await expect(cardPage.page.getByTestId('CardModalTitle')).toHaveText(
        'Ship feature',
      );
    }

    test('does not carry a description draft to the linked card', async () => {
      await cardPage.waitForInteractiveTrigger(
        '[data-testid="DescriptionInput"]',
        '[data-testid="DescriptionPlaceholder"]',
      );

      await cardPage.page
        .getByTestId('DescriptionInput')
        .pressSequentially('Notes for staging');

      await followLinkToShipFeature();

      test.fail();

      await expect(
        cardPage.page.getByTestId('UnsavedChangesBadge'),
      ).toHaveCount(0);

      await expect(cardPage.page.getByTestId('DescriptionInput')).toHaveCount(
        0,
      );
    });

    test('does not carry a comment draft to the linked card', async () => {
      await cardPage.waitForInteractiveTrigger(
        '[data-testid="AddCommentInput"]',
        '[data-testid="AddCommentTrigger"]',
      );
      await cardPage.page
        .getByTestId('AddCommentInput')
        .pressSequentially('Comment for staging');

      await followLinkToShipFeature();

      test.fail();

      await expect(cardPage.page.getByTestId('AddCommentInput')).toHaveCount(0);
    });
  });

  test('lists both checklist items when the second is added before the first saves', async () => {
    await cardPage.setupWithChecklists([{ title: 'Shopping', items: [] }]);
    const milk = await cardPage.holdWrite('milk');
    const eggs = await cardPage.holdWrite('eggs');

    for (const label of ['milk', 'eggs']) {
      await cardPage.waitForInteractiveTrigger(
        '[data-testid="AddChecklistItemInput"]',
        '[data-testid="AddChecklistItemButton"]',
      );
      const input = cardPage.page.getByTestId('AddChecklistItemInput');
      await input.fill(label);
      await input.press('Enter');
    }

    await milk.release();
    await eggs.release();

    test.fail();

    await expect(cardPage.page.getByTestId('CheckboxLabel')).toHaveText([
      'milk',
      'eggs',
    ]);
  });

  test('logs both cards when the second is added before the first saves', async () => {
    const { board } = await seedList(['Existing']);
    await boardPage.page.goto(`/board/${board.id}`);
    await boardPage.waitForListCard('Existing');
    const first = await boardPage.holdWrite('First card');
    const second = await boardPage.holdWrite('Second card');

    for (const title of ['First card', 'Second card']) {
      await boardPage.waitForInteractiveTrigger(
        '[data-testid="AddCardInput"]',
        '[data-testid="AddCardText"]',
      );
      const input = boardPage.page.getByTestId('AddCardInput');
      await input.fill(title);
      await input.press('Enter');
    }

    await first.release();
    await second.release();
    await boardPage.expectListCardCount(3);
    await boardPage.page.waitForLoadState('networkidle');

    async function expectCreationLogged(title: string) {
      await cardPage.openCardFromBoard(title);
      await expect(
        cardPage.page
          .getByTestId('ActivityCommentContainer')
          .filter({ hasText: 'added this card' }),
      ).toBeVisible();
      await cardPage.closeCardWithEscape();
    }

    await expectCreationLogged('Second card');

    test.fail();

    await expectCreationLogged('First card');
  });

  test.describe('move form position', () => {
    async function openMoveForm(cardTitle: string) {
      await cardPage.openCardFromBoard(cardTitle);
      await cardPage.waitForInteractiveTrigger(
        '[data-testid="MoveCardMenuContent"]',
        '[data-testid="MoveCardMenuTrigger"]',
      );
    }

    test('starts at the top of a newly chosen list', async () => {
      const { board, cards } = await seedList(['Alpha', 'Bravo', 'Charlie']);
      await seedCard(cardPage.request, {
        boardId: board.id,
        listTitle: 'Doing',
        cardTitle: 'Existing',
      });

      await cardPage.openMoveMenu(board.id, cards[2].id);
      await expectSelectedPosition(cardPage.page, '3');
      await cardPage.selectMoveList('Doing');

      test.fail();

      await expectSelectedPosition(cardPage.page, '1');
    });

    test('follows a card that was dragged', async () => {
      const { board } = await seedList(['Alpha', 'Bravo', 'Charlie']);
      await boardPage.gotoSettled(`/board/${board.id}`);

      const draggable = (title: string) =>
        boardPage.page.getByTestId('DraggableCard').filter({ hasText: title });

      const reordered = boardPage.waitForServerFnResponse();
      await boardPage.dragToLocator(draggable('Alpha'), draggable('Charlie'));
      await reordered;
      await cardPage.expectListOrder('To Do', ['Bravo', 'Charlie', 'Alpha']);
      await openMoveForm('Alpha');

      test.fail();

      await expectSelectedPosition(cardPage.page, '3');
    });

    test('ignores the gap a deleted card leaves', async () => {
      const { board, cards } = await seedList(['Alpha', 'Bravo', 'Charlie']);
      await boardPage.gotoSettled(`/board/${board.id}`);

      const bravo = boardPage.page
        .getByTestId('ListCardContainer')
        .filter({ hasText: 'Bravo' });

      await bravo.hover();

      await boardPage.waitForHydratedAction(
        () => bravo.getByTestId('EditCardPopoverTrigger').click(),
        () => boardPage.page.getByTestId('EditCardPopoverContent').isVisible(),
      );

      const archived = boardPage.waitForServerFnResponse();

      await boardPage.page
        .getByTestId('EditCardActionOption')
        .filter({ hasText: 'Archive' })
        .click();

      await archived;

      await cardPage.openMoveMenu(board.id, cards[2].id);

      test.fail();

      await expectSelectedPosition(cardPage.page, '2');
    });

    test('starts at the front of a newly chosen board', async () => {
      const { board } = await seedList(['Alpha']);

      for (const listTitle of ['Doing', 'Done']) {
        await seedCard(boardPage.request, { boardId: board.id, listTitle });
      }

      const target = await seedBoard(boardPage.request, 'Backlog');

      await seedCard(boardPage.request, {
        boardId: target.id,
        listTitle: 'Later',
      });

      await boardPage.gotoSettled(`/board/${board.id}`);
      await boardPage.openMoveListMenu('To Do');
      await boardPage.selectMoveListPosition('3');
      await boardPage.selectMoveListBoard('Backlog');

      test.fail();
      await expectSelectedPosition(boardPage.page, '1');
    });
  });

  test.describe('overlapping writes', () => {
    async function completeThenRename() {
      await cardPage.setup('Write docs');
      const completion = await cardPage.holdWrite('isCompleted');
      const rename = await cardPage.holdWrite('Renamed');

      await cardPage.waitForCardCompleted();

      const title = cardPage.page.getByTestId('CardModalTitleContainer');
      await title.getByTestId('CardModalTitle').click();
      await title.getByRole('textbox').fill('Renamed');
      await title.getByRole('textbox').press('Enter');

      return { completion, rename };
    }

    test('keeps a saved rename when an earlier write fails', async () => {
      const { completion, rename } = await completeThenRename();

      await rename.release();
      await completion.fail();

      await expect(cardPage.modalCompletionCircle()).not.toHaveAttribute(
        'data-completed',
      );

      test.fail();

      await expect(cardPage.page.getByTestId('CardModalTitle')).toHaveText(
        'Renamed',
      );
    });

    test('drops both writes when both fail', async () => {
      const { completion, rename } = await completeThenRename();

      await completion.fail();
      await rename.fail();

      await expect(cardPage.page.getByTestId('CardModalTitle')).toHaveText(
        'Write docs',
      );

      test.fail();

      await expect(cardPage.modalCompletionCircle()).not.toHaveAttribute(
        'data-completed',
      );
    });
  });
});
