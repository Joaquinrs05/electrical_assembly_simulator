import { TestBed } from '@angular/core/testing';
import {
  CLASS_PANEL,
  LAST_CLOCK_S,
  blockById,
  clockAt,
  parseAssembly,
  programOf,
} from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { ASSEMBLY_STORAGE } from '../browser-storage';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { LogoEditorStore } from './logo-editor-store';

function setup() {
  TestBed.configureTestingModule({
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: null },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
  const assembly = TestBed.inject(AssemblyStore);
  assembly.startPlacing('logo-230rce');
  assembly.placeAt({ x: 200, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
  return { assembly, editor: TestBed.inject(LogoEditorStore) };
}

describe('LogoEditorStore', () => {
  it('builds a program block by block and joins an output to an input', () => {
    const { editor } = setup();
    editor.openFor('d1');
    expect(editor.isOpen()).toBe(true);
    expect(editor.label()).toBe('U1');
    editor.add('input');
    editor.add('not');
    editor.add('output');
    editor.pickOutput('B001');
    editor.pickInput('B002', 0);
    editor.pickOutput('B002');
    editor.pickInput('B003', 0);
    expect(blockById(editor.program(), 'B003')?.inputs).toEqual(['B002']);
    expect(editor.dirty()).toBe(true);
  });

  it('says why a join or a value is refused', () => {
    const { editor } = setup();
    editor.openFor('d1');
    editor.add('on-delay');
    editor.pickOutput('B001');
    editor.pickInput('B001', 0);
    expect(editor.message()).toBe('Un bloque no se puede unir consigo mismo.');
    editor.select('B001');
    expect(editor.setParam('delayS', -2)).toBe(false);
    expect(editor.message()).toBe('Ese valor está fuera de rango.');
    expect(editor.setParam('delayS', 4)).toBe(true);
    expect(editor.selectedBlock()?.params).toEqual({ delayS: 4 });
  });

  it('selects a join by its input pin and deletes it, or deletes a block', () => {
    const { editor } = setup();
    editor.openFor('d1');
    editor.add('input');
    editor.add('output');
    editor.pickOutput('B001');
    editor.pickInput('B002', 0);
    editor.pickInput('B002', 0);
    expect(editor.selection()).toEqual({ kind: 'link', to: 'B002', pin: 0 });
    editor.deleteSelected();
    expect(blockById(editor.program(), 'B002')?.inputs).toEqual([null]);
    editor.select('B001');
    editor.deleteSelected();
    expect(editor.program().blocks.map((block) => block.id)).toEqual(['B002']);
    editor.deleteSelected();
    expect(editor.program().blocks).toHaveLength(1);
  });

  it('moves blocks on the grid, never off the canvas', () => {
    const { editor } = setup();
    editor.openFor('d1');
    editor.add('and');
    editor.move('B001', { x: 31, y: -7 });
    expect(blockById(editor.program(), 'B001')?.at).toEqual({ x: 32, y: 0 });
  });

  it('tries the program out with the inputs switched by hand and time passing', () => {
    const { editor } = setup();
    editor.openFor('d1');
    editor.add('input');
    editor.add('on-delay');
    editor.add('output');
    editor.pickOutput('B001');
    editor.pickInput('B002', 0);
    editor.pickOutput('B002');
    editor.pickInput('B003', 0);
    editor.toggleTest();
    expect(editor.testing()).toBe(true);
    editor.bench.toggleInput(0);
    editor.bench.tick(2.5);
    expect(editor.bench.outputs()[0]).toBe(false);
    editor.bench.tick(0.6);
    expect(editor.bench.outputs()[0]).toBe(true);
    expect(editor.bench.values().get('B002')).toBe(true);
    editor.toggleTest();
    expect(editor.testing()).toBe(false);
    expect(editor.bench.values().size).toBe(0);
  });

  it('loads the program into the LOGO, and exports and imports it', () => {
    const { assembly, editor } = setup();
    editor.openFor('d1');
    editor.add('hi');
    editor.save();
    expect(programOf(assembly.assembly(), 'd1').blocks).toHaveLength(1);
    expect(editor.dirty()).toBe(false);
    expect(editor.message()).toBe('Programa cargado en U1.');
    const text = editor.exportJson();
    editor.openFor('d1');
    editor.deleteSelected();
    editor.importJson('not json');
    expect(editor.message()).toBe('Ese archivo no es un programa de LOGO del simulador.');
    editor.add('lo');
    editor.importJson(text);
    expect(editor.program().blocks.map((block) => block.kind)).toEqual(['hi']);
    editor.close();
    expect(editor.isOpen()).toBe(false);
  });

  it('keeps the clock inside its calendar, so the panel can be read again', () => {
    const { assembly, editor } = setup();
    editor.openFor('d1');
    editor.setClock(clockAt(21_000_101, 0));
    editor.save();
    expect(editor.program().clockS).toBe(LAST_CLOCK_S);
    expect(parseAssembly(assembly.exportJson()).ok).toBe(true);
  });
});
