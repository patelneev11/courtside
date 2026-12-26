export type ClubApiProvider = "courtreserve" | "playbypoint" | "club_automation" | "rec";
export type ClubProvider = ClubApiProvider | "deep_link";

export interface ClubAvailabilityRequest {
  clubId: string;
  startsAt: string;
  endsAt: string;
}

export interface ClubSlot {
  slotId: string;
  courtId: string;
  startsAt: string;
  endsAt: string;
  priceCents: number;
  currency: string;
}

interface ClubMutationRequest {
  clubId: string;
  idempotencyKey?: string;
}

export interface ClubHoldRequest extends ClubMutationRequest {
  slotId: string;
}

export interface ClubBookingRequest extends ClubMutationRequest {
  holdId: string;
}

export interface ClubCancelRequest extends ClubMutationRequest {
  bookingId: string;
}

interface ClubDeepLinkResult {
  status: "deep_link";
  deepLinkUrl: string;
}

export type ClubAvailabilityResult = { status: "available"; slots: ClubSlot[]; deepLinkUrl?: never } | ClubDeepLinkResult;
export type ClubHoldResult = { status: "held"; holdId: string; expiresAt: string; deepLinkUrl?: never } | ClubDeepLinkResult;
export type ClubBookingResult = { status: "booked"; bookingId: string; deepLinkUrl?: never } | ClubDeepLinkResult;
export type ClubCancelResult = { status: "cancelled"; bookingId: string; deepLinkUrl?: never } | ClubDeepLinkResult;

export interface ClubAdapter {
  readonly provider: ClubProvider;
  readonly mode: "sandbox" | "live" | "deep_link";
  getAvailability(input: ClubAvailabilityRequest): Promise<ClubAvailabilityResult>;
  hold(input: ClubHoldRequest): Promise<ClubHoldResult>;
  book(input: ClubBookingRequest): Promise<ClubBookingResult>;
  cancel(input: ClubCancelRequest): Promise<ClubCancelResult>;
}
