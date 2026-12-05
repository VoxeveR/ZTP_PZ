/**
 * Command Pattern: everything needed to complete one order, as one object instead of a long parameter list.
 * New options (e.g. another channel) become new fields here; the handler signature stays the same.
 */
export class CompleteOrderCommand {
  static readonly commandName = 'CompleteOrderCommand';

  constructor(
    readonly userId: number,
    readonly orderId: number,
    readonly idempotencyKey: string,
    /** E-mail of the user who completes the order; the EMAIL notification goes there. */
    readonly completedBy: string,
    readonly source: 'API' = 'API',
    readonly notifyEmail = true,
    readonly notifyPush = true,
    readonly note?: string,
  ) {}

  get commandName(): string {
    return CompleteOrderCommand.commandName;
  }
}
