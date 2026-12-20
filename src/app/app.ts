import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FileActionsComponent } from './workbench/toolbar/file-actions';
import { WorkOrderStore } from './workbench/work-order/work-order-store';

@Component({
  imports: [FileActionsComponent, RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly workOrders = inject(WorkOrderStore);

  protected readonly title = 'Simulador de montaje de paneles';
  /** What is on the bench: the class panel in free mode, or a work order. */
  protected readonly bench = computed(() => {
    const order = this.workOrders.order();
    if (order === null) {
      return 'Panel de clase, modo libre';
    }
    const mode = this.workOrders.mode() === 'exam' ? 'examen' : 'práctica';
    return `Orden de trabajo «${order.name}», ${mode}`;
  });
}
