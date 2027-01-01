import type { Page } from '@playwright/test';
import { expect, test } from '~test/fixtures';
import { BoardPageDrag } from '~test/helpers/BoardPageDrag';
import { CardPageActivity } from '~test/helpers/CardPageActivity';
import { CardPageChecklists } from '~test/helpers/CardPageChecklists';
import { resetDb } from '~test/helpers/resetDb';
import { seedBoard, seedCard } from '~test/helpers/seed';

/** The combobox shows its selection as the placeholder, leaving the input free to filter. */
function expectSelectedPosition(page: Page, position: string) {
  return expect(
    page.getByRole('combobox', { name: 'Position' }),
  ).toHaveAttribute('placeholder', position);
}

// Regressions for the bugs the models in this folder found. Each test holds
// server replies to force the order that used to break.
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

      await expectSelectedPosition(cardPage.page, '3');
    });

    test('ignores the gap a deleted card leaves', async () => {
      const { board, cards } = await seedList(['Alpha', 'Bravo', 'Charlie']);
      await boardPage.gotoSettled(`/board/${board.id}`);

      await boardPage.openCardFrontMenu('Bravo');

      const archived = boardPage.waitForServerFnResponse();

      await boardPage.page
        .getByTestId('EditCardActionOption')
        .filter({ hasText: 'Archive' })
        .click();

      await archived;

      await cardPage.openMoveMenu(board.id, cards[2].id);

      await expectSelectedPosition(cardPage.page, '2');
    });

    test('marks the current position from the card front', async () => {
      const { board } = await seedList(['Alpha', 'Bravo', 'Charlie']);
      await boardPage.gotoSettled(`/board/${board.id}`);
      await boardPage.openCardFrontMenu('Bravo');
      await boardPage.page
        .getByTestId('EditCardActionOption')
        .filter({ hasText: 'Move' })
        .click();
      await boardPage.openSelect('Position-ComboboxToggleButton');

      await expect(
        boardPage.page
          .getByTestId('Position-ComboboxMenu')
          .getByRole('option')
          .filter({ hasText: '(current)' }),
      ).toHaveText('2(current)');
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

      await expect(cardPage.modalCompletionCircle()).not.toHaveAttribute(
        'data-completed',
      );
    });

    test('saves a description without sending the title', async () => {
      await cardPage.setup('Write docs');
      await cardPage.waitForInteractiveTrigger(
        '[data-testid="DescriptionInput"]',
        '[data-testid="DescriptionPlaceholder"]',
      );
      await cardPage.page
        .getByTestId('DescriptionInput')
        .pressSequentially('Acceptance criteria');

      const saved = cardPage.waitForServerFnResponse();
      await cardPage.saveDescription();
      const body = (await saved).request().postData();

      expect(body).toContain('Acceptance criteria');
      expect(body).not.toContain('Write docs');
    });

    test('keeps a card reorder when another write fails', async () => {
      const { board } = await seedList(['Alpha', 'Bravo', 'Charlie']);
      await boardPage.gotoSettled(`/board/${board.id}`);
      const completion = await boardPage.holdWrite('isCompleted');
      const alpha = boardPage.cardFront('Alpha');
      const circle = alpha.getByTestId('CardTitleModalTriggerCircle');

      await alpha.hover();
      await circle.click();
      await expect(circle).toHaveAttribute('data-completed', '');

      const reordered = boardPage.waitForServerFnResponse();
      await boardPage.dragToLocator(alpha, boardPage.cardFront('Charlie'));
      await reordered;
      await completion.fail();

      await expect(circle).not.toHaveAttribute('data-completed');
      await cardPage.expectListOrder('To Do', ['Bravo', 'Charlie', 'Alpha']);
    });

    test('drops a card archived before its move saves', async () => {
      const { board } = await seedList(['Alpha', 'Bravo']);
      await seedCard(boardPage.request, {
        boardId: board.id,
        listTitle: 'Doing',
        cardTitle: 'Existing',
      });
      await boardPage.gotoSettled(`/board/${board.id}`);
      const move = await boardPage.holdWrite('targetListId');

      await boardPage.dragToLocator(
        boardPage.cardFront('Alpha'),
        boardPage.cardFront('Existing'),
      );
      await boardPage.expectCardInList('Doing', ['Alpha', 'Existing']);

      await boardPage.openCardFrontMenu('Alpha');
      await boardPage.page
        .getByTestId('EditCardActionOption')
        .filter({ hasText: 'Archive' })
        .click();
      await expect(boardPage.cardFront('Alpha')).toHaveCount(0);

      await move.release();
      await boardPage.page.waitForLoadState('networkidle');
      await expect(boardPage.cardFront('Alpha')).toHaveCount(0);
    });

    test('keeps a checked item checked when it moves before saving', async () => {
      await boardPage.setupChecklistDrag();
      await boardPage.page.waitForLoadState('networkidle');
      const check = await boardPage.holdWrite('isCompleted');
      const item = (label: string) =>
        boardPage.page
          .getByTestId('DraggableChecklistItem')
          .filter({ hasText: label });
      const checkbox = item('Item to move').getByTestId('CheckboxRoot');

      await checkbox.click();
      await expect(checkbox).toHaveAttribute('data-state', 'checked');

      const moved = boardPage.waitForServerFnResponse();
      await boardPage.dragToLocator(
        item('Item to move'),
        item('Existing item'),
      );
      await moved;
      await expect(
        boardPage.page
          .getByTestId('ChecklistContainer')
          .filter({ hasText: 'QA' })
          .getByTestId('CheckboxLabel'),
      ).toHaveCount(2);

      await check.release();
      await boardPage.page.waitForLoadState('networkidle');
      await expect(checkbox).toHaveAttribute('data-state', 'checked');
    });
  });

  test.describe('failed comment writes', () => {
    let activityPage: CardPageActivity;

    test.beforeEach(async ({ page, request }) => {
      activityPage = new CardPageActivity(page, request);
      await activityPage.setupActivity();
    });

    function expectComments(comments: string[]) {
      return expect(
        activityPage.page.getByTestId('ActivityCommentContent'),
      ).toHaveText(comments);
    }

    test('a failed delete keeps a comment added meanwhile', async () => {
      await activityPage.addComment('First');
      const deletion = await activityPage.holdWrite('activityId');
      await activityPage.waitForInteractiveTrigger(
        '[data-testid="PopoverOptionsContent"]',
        '[data-testid="ActivityCommentContainer"] [data-testid="DeleteCommentLink"]',
      );
      await activityPage.page
        .getByTestId('DeleteChecklistPopoverButton')
        .filter({ hasText: /^Delete$/ })
        .click();
      await expectComments([]);

      await activityPage.addComment('Second');
      await deletion.fail();

      await expectComments(['Second', 'First']);
      await expect(
        activityPage.commentCountOnCardFront('Ship feature'),
      ).toHaveText('2');
    });

    test('a failed edit keeps a comment added meanwhile', async () => {
      const comment = await activityPage.addComment('First');
      const edit = await activityPage.holdWrite('activityId');
      await comment.getByTestId('EditCommentLink').click();
      await comment.getByTestId('AddCommentInput').fill('Edited');
      await activityPage.waitForSaveButton(comment);
      await expectComments(['Edited']);

      await activityPage.addComment('Second');
      await edit.fail();

      await expectComments(['Second', 'First']);
    });
  });
});
