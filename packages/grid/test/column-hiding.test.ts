import { expect } from '@vaadin/chai-plugins';
import { fixtureSync, nextFrame } from '@vaadin/testing-helpers';
import sinon from 'sinon';
import '../all-imports.js';
import type { Grid, GridColumnVisibilityChangeEvent } from '../vaadin-grid.js';
import type { GridColumn } from '../vaadin-grid-column.js';
import type { GridColumnGroup } from '../vaadin-grid-column-group.js';
import { flushGrid, getCellContent, getRowCells, getRows } from './helpers.js';

type TestGrid = Grid & {
  $: { header: HTMLElement; items: HTMLElement };
  _setColumnsHidden(columns: GridColumn[], hidden: boolean): void;
  _renderColumnTree(): void;
  _resetKeyboardNavigation(): void;
};

describe('column hiding', () => {
  let grid: TestGrid;
  let columns: GridColumn[];

  beforeEach(async () => {
    grid = fixtureSync(`
      <vaadin-grid>
        <vaadin-grid-column path="first"></vaadin-grid-column>
        <vaadin-grid-column-group header="Address">
          <vaadin-grid-column path="street"></vaadin-grid-column>
          <vaadin-grid-column path="city"></vaadin-grid-column>
        </vaadin-grid-column-group>
        <vaadin-grid-column path="last"></vaadin-grid-column>
      </vaadin-grid>
    `);
    columns = [...grid.querySelectorAll('vaadin-grid-column')];
    flushGrid(grid);
    await nextFrame();
  });

  describe('hidingDisabled', () => {
    it('should be false by default', () => {
      expect(columns[0].hidingDisabled).to.be.false;
    });

    it('should set hidingDisabled from the hiding-disabled attribute', () => {
      columns[0].setAttribute('hiding-disabled', '');
      expect(columns[0].hidingDisabled).to.be.true;
    });

    it('should not prevent hiding the column with the hidden property', () => {
      columns[0].hidingDisabled = true;
      columns[0].hidden = true;
      expect(columns[0].hidden).to.be.true;
    });
  });

  describe('setting columns hidden on behalf of the user', () => {
    let spy: sinon.SinonSpy;

    beforeEach(() => {
      spy = sinon.spy();
      grid.addEventListener('column-visibility-change', spy);
    });

    function getEventColumns(): GridColumn[] {
      return (spy.firstCall.args[0] as GridColumnVisibilityChangeEvent<unknown>).detail.columns;
    }

    it('should hide the columns', () => {
      grid._setColumnsHidden([columns[0], columns[3]], true);
      expect(columns[0].hidden).to.be.true;
      expect(columns[3].hidden).to.be.true;
    });

    it('should show the columns', () => {
      columns[0].hidden = true;
      columns[3].hidden = true;
      grid._setColumnsHidden([columns[0], columns[3]], false);
      expect(columns[0].hidden).to.be.false;
      expect(columns[3].hidden).to.be.false;
    });

    it('should fire one column-visibility-change event with the changed columns', () => {
      grid._setColumnsHidden([columns[0], columns[3]], true);
      expect(spy).to.be.calledOnce;
      expect(getEventColumns()).to.eql([columns[0], columns[3]]);
    });

    it('should not bubble the column-visibility-change event', () => {
      grid._setColumnsHidden([columns[0]], true);
      expect(spy.firstCall.args[0].bubbles).to.be.false;
    });

    it('should not change columns with hidingDisabled', () => {
      columns[0].hidingDisabled = true;
      grid._setColumnsHidden([columns[0], columns[3]], true);
      expect(columns[0].hidden).to.be.false;
      expect(getEventColumns()).to.eql([columns[3]]);
    });

    it('should not show a hidden column with hidingDisabled', () => {
      columns[0].hidden = true;
      columns[0].hidingDisabled = true;
      grid._setColumnsHidden([columns[0]], false);
      expect(columns[0].hidden).to.be.true;
    });

    it('should leave out columns that are already in the requested state', () => {
      columns[0].hidden = true;
      grid._setColumnsHidden([columns[0], columns[3]], true);
      expect(getEventColumns()).to.eql([columns[3]]);
    });

    it('should not fire column-visibility-change event when no column changes', () => {
      columns[0].hidden = true;
      columns[3].hidingDisabled = true;
      grid._setColumnsHidden([columns[0], columns[3]], true);
      expect(spy).to.be.not.called;
    });

    it('should not fire column-visibility-change event when the hidden property is set', () => {
      columns[0].hidden = true;
      expect(spy).to.be.not.called;
    });

    it('should hide the column group when all of its columns are hidden', () => {
      const group = grid.querySelector<GridColumnGroup>('vaadin-grid-column-group')!;
      grid._setColumnsHidden([columns[1], columns[2]], true);
      expect(group.hidden).to.be.true;
      expect(getEventColumns()).to.eql([columns[1], columns[2]]);
    });

    it('should update the visible columns of the grid', () => {
      grid._setColumnsHidden([columns[1]], true);
      flushGrid(grid);
      const headerRow = grid.shadowRoot!.querySelector('#header tr:last-child')!;
      expect(headerRow.querySelectorAll('[part~="cell"]')).to.have.lengthOf(3);
    });
  });

  describe('many hidden changes at once', () => {
    let renderSpy: sinon.SinonSpy;

    beforeEach(async () => {
      grid = fixtureSync('<vaadin-grid></vaadin-grid>');
      for (let i = 0; i < 20; i++) {
        const column = document.createElement('vaadin-grid-column');
        column.header = `Header ${i}`;
        column.renderer = (root, _column, model) => {
          root.textContent = `${i}-${(model.item as { name: string }).name}`;
        };
        grid.appendChild(column);
      }
      grid.items = [{ name: 'a' }, { name: 'b' }];
      columns = [...grid.querySelectorAll('vaadin-grid-column')];
      flushGrid(grid);
      await nextFrame();
      renderSpy = sinon.spy(grid, '_renderColumnTree');
    });

    function getRowTexts(row: HTMLTableRowElement): string[] {
      return getRowCells(row).map((cell) => getCellContent(cell).textContent);
    }

    function getHeaderTexts(): string[] {
      return getRowTexts(getRows(grid.$.header).at(-1)!);
    }

    function getBodyTexts(index: number): string[] {
      return getRowTexts(
        getRows(grid.$.items).find((row) => (row as HTMLTableRowElement & { index: number }).index === index)!,
      );
    }

    it('should render the column tree once when the hidden property of many columns is set', async () => {
      columns.forEach((column) => {
        column.hidden = true;
      });
      await nextFrame();
      expect(renderSpy).to.be.calledOnce;
    });

    it('should render the column tree once when many columns are hidden on behalf of the user', async () => {
      grid._setColumnsHidden(columns, true);
      await nextFrame();
      expect(renderSpy).to.be.calledOnce;
    });

    it('should render the column tree once when many columns are shown on behalf of the user', async () => {
      grid._setColumnsHidden(columns, true);
      await nextFrame();
      renderSpy.resetHistory();

      grid._setColumnsHidden(columns, false);
      await nextFrame();
      expect(renderSpy).to.be.calledOnce;
    });

    it('should not reset keyboard navigation for each hidden change', () => {
      const resetSpy = sinon.spy(grid, '_resetKeyboardNavigation');
      grid._setColumnsHidden(columns, true);
      expect(resetSpy).to.be.not.called;
    });

    it('should render the remaining columns after many columns are hidden', () => {
      grid._setColumnsHidden(
        columns.filter((_column, i) => i % 2 === 1),
        true,
      );
      flushGrid(grid);
      expect(getHeaderTexts()).to.eql(columns.map((_column, i) => `Header ${i}`).filter((_text, i) => i % 2 === 0));
      expect(getBodyTexts(1)).to.eql(columns.map((_column, i) => `${i}-b`).filter((_text, i) => i % 2 === 0));
    });

    it('should remove the cell content of hidden columns from the grid', () => {
      const hiddenColumns = columns.slice(5);
      grid._setColumnsHidden(hiddenColumns, true);
      flushGrid(grid);
      const contents = [...grid.querySelectorAll('vaadin-grid-cell-content')];
      // Header, footer, sizer and two body cells for each of the 5 visible columns
      expect(contents).to.have.lengthOf(5 * 5);
    });

    it('should remove the cell content of all hidden columns before detaching their cells', () => {
      const [firstCell, ...otherCells] = getRowCells(getRows(grid.$.items)[0]);
      const lastContent = getCellContent(otherCells.at(-1)!);
      let isFirstCellConnected: boolean | undefined;
      sinon.stub(lastContent, 'remove').callsFake(() => {
        isFirstCellConnected ??= firstCell.isConnected;
        lastContent.parentNode?.removeChild(lastContent);
      });
      grid._setColumnsHidden(columns, true);
      flushGrid(grid);
      expect(isFirstCellConnected).to.be.true;
    });

    it('should render all columns again after many columns are hidden and shown', () => {
      grid._setColumnsHidden(columns, true);
      flushGrid(grid);

      grid._setColumnsHidden(columns, false);
      flushGrid(grid);
      expect(getHeaderTexts()).to.eql(columns.map((_column, i) => `Header ${i}`));
      expect(getBodyTexts(0)).to.eql(columns.map((_column, i) => `${i}-a`));
      expect(getBodyTexts(1)).to.eql(columns.map((_column, i) => `${i}-b`));
    });

    it('should move the focusable body cell to a visible column after many columns are hidden', () => {
      getRowCells(getRows(grid.$.items)[0])[0].focus();
      grid._setColumnsHidden(columns.slice(0, 10), true);
      flushGrid(grid);
      const focusableCell = grid.$.items.querySelector<HTMLElement & { _column: GridColumn }>('[tabindex="0"]')!;
      expect(focusableCell._column).to.equal(columns[10]);
    });
  });
});
