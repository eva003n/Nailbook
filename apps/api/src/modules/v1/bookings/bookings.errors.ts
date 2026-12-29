import {
  BookingConflictError as CoreConflict,
  BookingMissingError,
  BookingPastDateError,
  BookingTransitionError,
  BusinessClosedError as CoreClosed,
  CustomerNotFoundError as CoreCustomerNotFound,
  OutsideBusinessHoursError as CoreOutsideHours,
  RulesNotAcceptedError,
  ServiceInactiveError as CoreServiceInactive,
  SlotAlignmentError,
} from "@nailbook/core";
import {
  BookingConflictError,
  BookingNotFoundError,
  BusinessClosedError,
  CustomerNotFoundError,
  InvalidStatusTransitionError,
  OutsideBusinessHoursError,
  ServiceInactiveError,
  UnprocessableError,
} from "../../../shared/types/errors.js";

/** Core's domain errors as HTTP errors. Anything else is rethrown unchanged. */
export function translateBookingError(error: unknown): never {
  if (error instanceof CoreConflict) throw new BookingConflictError();
  if (error instanceof CoreOutsideHours) throw new OutsideBusinessHoursError(error.appointmentAt);
  if (error instanceof CoreClosed) throw new BusinessClosedError();
  if (error instanceof CoreServiceInactive) throw new ServiceInactiveError();
  if (error instanceof CoreCustomerNotFound) throw new CustomerNotFoundError(error.customerId);
  if (error instanceof BookingMissingError) throw new BookingNotFoundError();
  if (error instanceof BookingTransitionError) throw new InvalidStatusTransitionError(error.currentStatus, error.action);
  if (error instanceof BookingPastDateError) throw new UnprocessableError("INVALID_APPOINTMENT_AT", "Pick a time in the future");
  if (error instanceof SlotAlignmentError) throw new UnprocessableError("INVALID_APPOINTMENT_AT", "Pick one of the offered times");
  if (error instanceof RulesNotAcceptedError) {
    throw new UnprocessableError("RULES_NOT_ACCEPTED", "Please read and accept the salon's booking rules first");
  }
  throw error;
}
