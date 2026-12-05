/**
 * Command Pattern: describes the intent "check out the cart of this user". It carries only data;
 * CheckoutHandler performs the steps.
 */
export class CheckoutCommand {
  constructor(readonly userId: number) {}
}
