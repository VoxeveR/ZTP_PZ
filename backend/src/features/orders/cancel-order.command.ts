/**
 * Command Pattern: the intent "cancel this order of this user". It carries only data; CancelOrderHandler
 * performs the steps.
 */
export class CancelOrderCommand {
  static readonly commandName = 'CancelOrderCommand';

  constructor(
    readonly userId: number,
    readonly orderId: number,
    readonly reason = 'Cancelled by the customer.',
  ) {}

  get commandName(): string {
    return CancelOrderCommand.commandName;
  }
}
