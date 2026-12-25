import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Checker } from './checker';

describe('Checker', () => {
  it('avisa cuando se marca la casilla', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [Checker],
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(Checker);
    fixture.componentRef.setInput('label', 'Mostrar mi nombre');
    fixture.componentRef.setInput('checkId', 'mostrar-nombre');
    const seen: boolean[] = [];
    fixture.componentInstance.checkedChange.subscribe(value => seen.push(value));
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('#mostrar-nombre') as HTMLInputElement;
    input.checked = true;
    input.dispatchEvent(new Event('change'));
    expect(seen).toEqual([true]);
    expect(fixture.nativeElement.textContent).toContain('Mostrar mi nombre');
  });
});
