import { createClubAutomationAdapter } from "./club-automation";
import { createCourtReserveAdapter } from "./courtreserve";
import { createDeepLinkClubAdapter, type DeepLinkClubOptions } from "./deep-link";
import type { ClubApiOptions } from "./http";
import { createPlayByPointAdapter } from "./playbypoint";
import { createRecAdapter } from "./rec";
import type { ClubAdapter, ClubApiProvider } from "./types";
import { invalidClubRequest } from "./validation";

export * from "./types";
export * from "./club-automation";
export * from "./courtreserve";
export * from "./playbypoint";
export * from "./rec";
export * from "./deep-link";
export type { ClubApiOptions } from "./http";

export type ClubAdapterConfig =
  | ({ provider: "deep_link" } & DeepLinkClubOptions)
  | ({ provider: ClubApiProvider; hasApiAccess?: boolean } & Partial<ClubApiOptions & DeepLinkClubOptions>);

const apiAdapters = {
  courtreserve: createCourtReserveAdapter,
  playbypoint: createPlayByPointAdapter,
  club_automation: createClubAutomationAdapter,
  rec: createRecAdapter,
};

export function createClubAdapter(config: ClubAdapterConfig): ClubAdapter {
  if (config.provider === "deep_link") return createDeepLinkClubAdapter(config);
  if (!Object.hasOwn(apiAdapters, config.provider)) {
    throw invalidClubRequest("deep_link", "An unsupported club booking provider was requested.");
  }
  if (config.hasApiAccess === false || (!config.apiKey?.trim() && config.bookingUrl !== undefined)) {
    if (!config.bookingUrl) throw invalidClubRequest(config.provider, "A club booking URL is required without API access.");
    return createDeepLinkClubAdapter({ bookingUrl: config.bookingUrl, cancelUrl: config.cancelUrl });
  }
  return apiAdapters[config.provider]({ ...config, apiKey: config.apiKey ?? "" });
}
