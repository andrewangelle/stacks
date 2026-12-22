import { expect, type Locator } from '@playwright/test';
import { BasePage } from '~test/helpers/BasePage';
import { resetDb } from '~test/helpers/resetDb';
import { seedBoard, seedCard, seedListCard } from '~test/helpers/seed';

const slideProgress = [0, 0.25, 0.5];

type Slide = {
  heights: number[];
  end: number;
};

/**
 * What to step through: a CSS transition on `property`, or the element's
 * keyframe animation when `property` is `'animation'`.
 */
type DrivenTransition = {
  testId: string;
  property: string;
};

/** The layout value read at each step, from `testId`'s bounding box. */
type TransitionReading = {
  testId: string;
  edge: 'top' | 'width' | 'height';
};

export type ChecklistSeed = {
  title: string;
  items: string[];
};

export class CardPage extends BasePage {
  async setup(cardTitle: string) {
    await resetDb(this.request);
    const board = await seedBoard(this.request, 'Sprint Board');
    const { card } = await seedCard(this.request, {
      boardId: board.id,
      listTitle: 'To Do',
      cardTitle,
    });

    await this.page.goto(`/board/${board.id}/card/${card.id}`);
    await this.waitForCardModal();
    return {
      board,
      card,
    };
  }

  async setupWithDescription() {
    const seeded = await this.setup('Write docs');

    await this.waitForInteractiveTrigger(
      '[data-testid="DescriptionInput"]',
      '[data-testid="DescriptionPlaceholder"]',
    );
    await this.page
      .getByTestId('DescriptionInput')
      .pressSequentially('Add acceptance criteria.');

    await this.waitForInteractiveTrigger(
      '[data-testid="CardDescriptionText"]',
      '[data-testid="SaveDescriptionButton"]',
    );

    return seeded;
  }

  async seedBoardsScenario() {
    await resetDb(this.request);
    const source = await seedBoard(this.request, 'Sprint Board');
    const { card } = await seedCard(this.request, {
      boardId: source.id,
      listTitle: 'To Do',
      cardTitle: 'Write docs',
    });
    const target = await seedBoard(this.request, 'Backlog');
    await seedCard(this.request, {
      boardId: target.id,
      listTitle: 'Later',
      cardTitle: 'Existing card',
    });
    return { source, target, card };
  }

  async seedListsScenario() {
    await resetDb(this.request);
    const board = await seedBoard(this.request, 'Sprint Board');
    const { card } = await seedCard(this.request, {
      boardId: board.id,
      listTitle: 'To Do',
      cardTitle: 'Write docs',
    });
    await seedCard(this.request, {
      boardId: board.id,
      listTitle: 'Doing',
      cardTitle: 'Plan sprint',
    });
    return { board, card };
  }

  async setupWithChecklists(checklists: ChecklistSeed[]) {
    await resetDb(this.request);
    const board = await seedBoard(this.request, 'Sprint Board');
    const { card } = await seedListCard(this.request, {
      boardId: board.id,
      listTitle: 'To Do',
      cardTitle: 'Ship feature',
      checklists,
    });

    await this.page.goto(`/board/${board.id}/card/${card.id}`);
    await expect(this.page.getByTestId('CardModalContent')).toBeVisible();
    await expect(
      this.page.getByTestId('ChecklistContainer').first(),
    ).toBeVisible();

    await expect(this.page.getByTestId('ActivityListViewport')).toBeAttached();

    return { board, card };
  }

  async waitForCardModal() {
    await expect(async () => {
      await expect(this.page.getByTestId('CardModalContent')).toBeVisible();
    }).toPass();
  }

  async waitForCardTitleToBeUpdated() {
    const cardTitle = this.page
      .getByTestId('CardModalTitleContainer')
      .getByTestId('CardModalTitle')
      .first();

    return this.waitForHydratedAction(
      () => this.page.getByTestId('DescriptionPlaceholder').click(),
      async () =>
        (await cardTitle.count()) > 0 &&
        (await cardTitle.textContent())?.trim() === 'Write E2E docs',
    );
  }

  async selectBlockType(label: string) {
    await this.page.getByTestId('RichTextBlockSelect').click();
    await this.page
      .getByTestId('RichTextBlockSelectMenu')
      .getByRole('option', { name: label })
      .click();
  }

  async waitForCardCompleted() {
    const completionCircle = this.modalCompletionCircle();

    return this.waitForHydratedAction(
      () => completionCircle.click(),
      async () =>
        (await completionCircle.getAttribute('data-completed')) === '',
    );
  }

  modalCompletionCircle() {
    return this.page
      .getByTestId('CardModalTitleContainer')
      .getByTestId('CardTitleModalTriggerCircle');
  }

  async expectCompletedCheckmark() {
    const completionCircle = this.modalCompletionCircle();
    await expect(completionCircle).toHaveAttribute('data-completed', '');

    const completionCheckmark = completionCircle.getByTestId(
      'CardCompletedIndicatorCheckmark',
    );
    await expect(completionCheckmark).toBeVisible();
  }

  async expectCardCompletionActivity(
    content: 'marked this card complete' | 'marked this card incomplete',
  ) {
    const activityColumn = this.page.getByTestId('CardActivityColumn');
    const toggleButton = activityColumn.getByTestId('HideActivityButton');

    if (await toggleButton.getByText('Show details').isVisible()) {
      await toggleButton.click();
    }

    await expect(async () => {
      await expect(
        activityColumn
          .getByTestId('ActivityCommentContainer')
          .filter({ hasText: content }),
      ).toBeVisible();
    }).toPass();
  }

  async waitForCardIncomplete() {
    const completionCircle = this.modalCompletionCircle();

    return this.waitForHydratedAction(
      () => completionCircle.click(),
      async () =>
        (await completionCircle.getAttribute('data-completed')) !== '',
    );
  }

  async expectIncompleteCheckmark() {
    await expect(this.modalCompletionCircle()).not.toHaveAttribute(
      'data-completed',
      '',
    );
    await expect(
      this.modalCompletionCircle().getByTestId(
        'CardCompletedIndicatorCheckmark',
      ),
    ).toHaveCount(0);
  }

  async descriptionTitlePlacement() {
    const title = await this.page.getByTestId('DescriptionTitle').boundingBox();
    const row = await this.page
      .getByTestId('DescriptionHeadingRow')
      .boundingBox();

    if (!title || !row) {
      throw new Error('Description heading is not on screen');
    }

    return {
      offsetX: title.x - row.x,
      offsetY: title.y - row.y,
      width: title.width,
      height: title.height,
      rowWidth: row.width,
      rowHeight: row.height,
    };
  }

  async descriptionBodyHeight() {
    const box = await this.page
      .getByTestId('DescriptionBodyInner')
      .boundingBox();
    return box?.height ?? 0;
  }

  async openDescriptionEditor(): Promise<Locator> {
    await this.setup('Write docs');

    await this.waitForInteractiveTrigger(
      '[data-testid="DescriptionInput"]',
      '[data-testid="DescriptionPlaceholder"]',
    );

    return this.page.getByTestId('DescriptionInput');
  }

  async saveDescription() {
    await this.page.getByTestId('SaveDescriptionButton').click();
    await expect(this.page.getByTestId('CardDescriptionText')).toBeVisible();
  }

  async selectedText() {
    return this.page.evaluate(() => window.getSelection()?.toString() ?? '');
  }

  async gotoSettled(url: string) {
    await this.page.goto(url);
    await this.page.waitForLoadState('networkidle');
  }

  async openMoveMenu(boardId: string, cardId: string) {
    await this.page.goto(`/board/${boardId}/card/${cardId}`);
    await this.waitForCardModal();
    await this.waitForInteractiveTrigger(
      '[data-testid="MoveCardMenuContent"]',
      '[data-testid="MoveCardMenuTrigger"]',
    );
    await expect(this.page.getByTestId('MoveCardMenuContent')).toBeVisible();
  }

  async openSelect(triggerTestId: string) {
    const trigger = this.page.getByTestId(triggerTestId);
    await expect(async () => {
      if ((await trigger.getAttribute('aria-expanded')) !== 'true') {
        await trigger.focus();
        await trigger.press('Space');
      }
      await expect(trigger).toHaveAttribute('aria-expanded', 'true', {
        timeout: 1000,
      });
    }).toPass();
  }

  async selectMoveBoard(boardTitle: string) {
    await this.openSelect('Board-ComboboxToggleButton');
    await this.page.getByTestId(`ComboboxItem-${boardTitle}`).click();
    await expect(this.page.getByTestId('MoveCardButton')).toBeEnabled();
  }

  async selectMoveList(listTitle: string) {
    await this.openSelect('List-ComboboxToggleButton');
    await this.page.getByTestId(`ComboboxItem-${listTitle}`).click();
    await expect(this.page.getByTestId('MoveCardButton')).toBeEnabled();
  }

  async selectMovePosition(position: string) {
    await this.openSelect('Position-ComboboxToggleButton');
    await this.page.getByTestId(`ComboboxItem-${position}`).click();
  }

  async submitMove() {
    const moveButton = this.page.getByTestId('MoveCardButton');
    await expect(moveButton).toBeEnabled();
    const moved = this.page.waitForResponse(
      (response) =>
        response.url().includes('/_serverFn') &&
        response.request().method() === 'POST',
    );
    await moveButton.click();
    await moved;
  }

  async expectListOrder(listTitle: string, cardTitles: string[]) {
    const list = this.page
      .getByTestId('ListContainer')
      .filter({ hasText: listTitle });
    await expect(async () => {
      const cards = list.getByTestId('ListCardContainer');
      await expect(cards).toHaveCount(cardTitles.length);
      for (let index = 0; index < cardTitles.length; index++) {
        await expect(cards.nth(index)).toContainText(cardTitles[index]);
      }
    }).toPass();
  }

  async expectTransferEntries(links: { from: string; to: string }) {
    const activity = this.page.getByTestId('CardActivityColumn');
    await expect(
      activity
        .getByTestId('ActivityCommentContainer')
        .filter({ hasText: `transferred this card from ${links.from}` }),
    ).toBeVisible();
    await expect(
      activity
        .getByTestId('ActivityCommentContainer')
        .filter({ hasText: `transferred this card to ${links.to}` }),
    ).toBeVisible();
  }

  async expectLinkNavigatesToBoard(linkText: string, boardId: string) {
    await this.page
      .getByTestId('CardActivityColumn')
      .getByTestId('ActivityCommentContainer')
      .filter({ hasText: `transferred this card from ${linkText}` })
      .getByText(linkText)
      .click();
    await expect(this.page).toHaveURL(
      new RegExp(`/board/${boardId.slice(0, 8)}`),
    );
  }

  async driveSlide(act: () => Promise<void>): Promise<Slide> {
    const sliding = this.page.evaluate((progress) => {
      const body = document.querySelector('[data-testid="DescriptionBody"]');
      const inner = document.querySelector(
        '[data-testid="DescriptionBodyInner"]',
      );

      if (!body || !inner) {
        throw new Error('Description body is not mounted');
      }

      const readHeight = () => inner.getBoundingClientRect().height;

      // Polled rather than driven off `transitionrun`, so the measurement leans
      // on one API instead of two. Catching the slide late costs nothing: it is
      // paused and rewound before anything is read.
      const findSlide = () =>
        body
          .getAnimations()
          .find(
            (candidate) =>
              (candidate as Animation & { transitionProperty?: string })
                .transitionProperty === 'grid-template-rows',
          );

      return new Promise<Slide>((resolve, reject) => {
        const start = performance.now();

        function pollForSlide() {
          const animation = findSlide();

          if (!animation) {
            if (performance.now() - start > 5_000) {
              reject(
                new Error('grid-template-rows never started transitioning'),
              );
            } else {
              setTimeout(pollForSlide);
            }
            return;
          }

          animation.pause();

          const duration = Number(
            animation.effect?.getComputedTiming().duration,
          );

          if (!Number.isFinite(duration) || duration <= 0) {
            reject(new Error(`Slide has no duration: ${duration}`));
            return;
          }

          const heights = progress.map((fraction) => {
            animation.currentTime = duration * fraction;
            return readHeight();
          });

          animation.finish();

          resolve({ heights, end: readHeight() });
        }

        pollForSlide();
      });
    }, slideProgress);

    await act();

    return sliding;
  }

  /**
   * The body leaves `from`, is somewhere strictly between the two resting heights
   * at every point sampled after that, and is still moving the same way each
   * time. A snap would sit on `to` from the first sample on.
   */
  expectSlide(slide: Slide, { from, to }: { from: number; to: number }) {
    expect(slide.heights[0]).toBeCloseTo(from, 0);

    const [low, high] = from < to ? [from, to] : [to, from];

    for (const height of slide.heights.slice(1)) {
      expect(height).toBeGreaterThan(low);
      expect(height).toBeLessThan(high);
    }

    for (const [index, height] of slide.heights.slice(1).entries()) {
      expect(Math.sign(height - slide.heights[index])).toBe(
        Math.sign(to - from),
      );
    }

    expect(slide.end).toBeCloseTo(to, 0);
  }

  /**
   * `driveSlide` for any element and property: catches the transition `act`
   * starts, pauses it, and reads `read` at fixed fractions of its duration
   * instead of sampling frames. The element may not exist yet when this is
   * called, as with a menu that mounts on open.
   */
  async driveTransition(
    transition: DrivenTransition,
    read: TransitionReading,
    act: () => Promise<void>,
  ): Promise<Slide> {
    const sliding = this.page.evaluate(
      ({ transition, read, progress }) => {
        const readValue = () => {
          const element = document.querySelector(
            `[data-testid="${read.testId}"]`,
          );

          if (!element) {
            throw new Error(`${read.testId} is not mounted`);
          }

          return element.getBoundingClientRect()[read.edge];
        };

        const findAnimation = () =>
          document
            .querySelector(`[data-testid="${transition.testId}"]`)
            ?.getAnimations()
            .find((candidate) =>
              transition.property === 'animation'
                ? candidate instanceof CSSAnimation
                : (candidate as Animation & { transitionProperty?: string })
                    .transitionProperty === transition.property,
            );

        return new Promise<Slide>((resolve, reject) => {
          const start = performance.now();

          function pollForAnimation() {
            const animation = findAnimation();

            if (!animation) {
              if (performance.now() - start > 15_000) {
                reject(
                  new Error(
                    `${transition.testId} ${transition.property} never started`,
                  ),
                );
              } else {
                setTimeout(pollForAnimation);
              }
              return;
            }

            animation.pause();

            const duration = Number(
              animation.effect?.getComputedTiming().duration,
            );

            if (!Number.isFinite(duration) || duration <= 0) {
              reject(new Error(`Animation has no duration: ${duration}`));
              return;
            }

            const heights = progress.map((fraction) => {
              animation.currentTime = duration * fraction;
              return readValue();
            });

            animation.finish();

            resolve({ heights, end: readValue() });
          }

          pollForAnimation();
        });
      },
      { transition, read, progress: slideProgress },
    );

    await act();

    return sliding;
  }

  async settleAnimations(testId: string) {
    await this.page.evaluate(async (testId) => {
      const element = document.querySelector(`[data-testid="${testId}"]`);
      await Promise.all(
        (element?.getAnimations() ?? []).map((animation) => animation.finished),
      );
    }, testId);
  }

  async readEdge({ testId, edge }: TransitionReading) {
    const box = await this.page.getByTestId(testId).boundingBox();

    if (!box) {
      throw new Error(`${testId} has no box`);
    }

    return { top: box.y, width: box.width, height: box.height }[edge];
  }

  async seedCommentsScenario() {
    await resetDb(this.request);
    const board = await seedBoard(this.request, 'Sprint Board');
    const { card } = await seedCard(this.request, {
      boardId: board.id,
      listTitle: 'To Do',
      cardTitle: 'Write docs',
    });
    const { card: otherListCard } = await seedCard(this.request, {
      boardId: board.id,
      listTitle: 'Doing',
      cardTitle: 'Plan sprint',
    });
    const otherBoard = await seedBoard(this.request, 'Backlog');
    const { card: otherBoardCard } = await seedCard(this.request, {
      boardId: otherBoard.id,
      listTitle: 'Later',
      cardTitle: 'Existing card',
    });
    return { board, card, otherListCard, otherBoard, otherBoardCard };
  }

  commentsToggle() {
    return this.page
      .getByTestId('ToggleCommentsMenuOptionContainer')
      .getByTestId('DisplayMenuToggleButton');
  }

  async toggleComments(pressed: boolean) {
    const toggle = this.commentsToggle();

    await this.waitForHydratedAction(
      () => toggle.click(),
      async () => (await toggle.getAttribute('aria-pressed')) === `${pressed}`,
    );
  }

  async openCardFromBoard(cardTitle: string) {
    await this.waitForHydratedAction(
      () =>
        this.page
          .getByTestId('CardModalTrigger')
          .filter({ hasText: cardTitle })
          .click(),
      () => this.page.getByTestId('CardModalContent').isVisible(),
    );
  }

  async closeCardWithEscape() {
    await this.waitForHydratedAction(
      () => this.page.keyboard.press('Escape'),
      async () =>
        !(await this.page.getByTestId('CardModalContent').isVisible()),
    );
  }

  async expectListCardCount(count: number) {
    const list = this.page.getByTestId('ListContainer');
    await expect(list.getByTestId('ListCardContainer')).toHaveCount(count);
    await this.expectListHeaderCardCount(count);
  }

  async expectListHeaderCardCount(count: number) {
    const list = this.page.getByTestId('ListContainer');
    await expect(list.getByTestId('ListHeaderCardCount')).toHaveText(
      `${count} `,
    );
  }

  listByTitle(listTitle: string) {
    return this.page.getByTestId('ListContainer').filter({
      has: this.page.getByTestId('ListName').filter({ hasText: listTitle }),
    });
  }
}
