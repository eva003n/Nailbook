export class DeliveryError extends Error {
  constructor(message: string, readonly canRetry: boolean) {
    super(message);
    this.name = "DeliveryError";
  }
}

export class NotConfiguredError extends DeliveryError {
  constructor(channel: string) {
    super(`${channel} is not set up, so this was not sent`, false);
    this.name = "NotConfiguredError";
  }
}
