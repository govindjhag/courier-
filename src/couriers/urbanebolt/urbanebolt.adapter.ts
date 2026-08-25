import { config } from "../../config/config";
import { retryWithBackoff } from "../../common/retry/retry-with-backoff";
import { registerCourier } from "../courier.registry";
import { CourierAuthError, isRetryableCourierError } from "../errors";
import type {
  ICourierAdapter,
  NormalizedCancelResult,
  NormalizedOrderInput,
  NormalizedShipmentResult,
  NormalizedTrackingResult,
} from "../types";
import { UrbaneBoltClient } from "./urbanebolt.client";
import { mapUrbaneBoltStatus, toUrbaneBoltCreateRequest } from "./urbanebolt.mapper";

class UrbaneBoltAdapter implements ICourierAdapter {
  readonly courierPartner = "urbanebolt";
  private client: UrbaneBoltClient;
  private tokenCache: { token: string; expiresAt: number } | null = null;

  constructor(private opts = config.couriers.urbanebolt) {
    this.client = new UrbaneBoltClient({
      baseUrl: opts.baseUrl,
      apiKey: opts.apiKey,
      apiSecret: opts.apiSecret,
      timeoutMs: opts.timeoutMs,
    });
  }

  async authenticate(): Promise<void> {
    const res = await this.client.authenticate();
    this.tokenCache = {
      token: res.access_token,
      expiresAt: Date.now() + res.expires_in * 1000,
    };
  }

  private async getToken(): Promise<string> {
    if (!this.tokenCache || this.tokenCache.expiresAt <= Date.now()) {
      await this.authenticate();
    }
    // authenticate() always populates tokenCache or throws.
    return this.tokenCache!.token;
  }

  /// Retries CourierServerError/CourierTimeoutError with exponential
  /// backoff. On CourierAuthError (expired/invalid token), forces a fresh
  /// authenticate() and retries the call exactly once more — independent of
  /// the backoff loop below, per the spec's "automatic re-authentication and
  /// one retry" requirement.
  private async callWithReauth<T>(fn: (token: string) => Promise<T>): Promise<T> {
    const token = await this.getToken();
    try {
      return await fn(token);
    } catch (err) {
      if (err instanceof CourierAuthError) {
        await this.authenticate();
        return await fn(this.tokenCache!.token);
      }
      throw err;
    }
  }

  private withRetry<T>(fn: () => Promise<T>): Promise<T> {
    return retryWithBackoff(fn, {
      maxAttempts: this.opts.retry.maxAttempts,
      baseDelayMs: this.opts.retry.baseDelayMs,
      isRetryable: isRetryableCourierError,
    });
  }

  async createShipment(input: NormalizedOrderInput): Promise<NormalizedShipmentResult> {
    const payload = toUrbaneBoltCreateRequest(input);
    const response = await this.withRetry(() =>
      this.callWithReauth((token) => this.client.createShipment(token, payload)),
    );
    return {
      courierOrderId: response.shipment_id,
      awbNumber: response.awb_number ?? null,
      status: mapUrbaneBoltStatus(response.status),
      rawRequest: payload,
      rawResponse: response,
    };
  }

  async trackShipment(input: { courierOrderId: string }): Promise<NormalizedTrackingResult> {
    const response = await this.withRetry(() =>
      this.callWithReauth((token) => this.client.trackShipment(token, input.courierOrderId)),
    );
    return {
      status: mapUrbaneBoltStatus(response.status),
      events: response.history.map((event) => ({
        status: mapUrbaneBoltStatus(event.status),
        occurredAt: new Date(event.timestamp),
        rawPayload: event,
      })),
      rawResponse: response,
    };
  }

  async cancelShipment(input: { courierOrderId: string }): Promise<NormalizedCancelResult> {
    const response = await this.withRetry(() =>
      this.callWithReauth((token) => this.client.cancelShipment(token, input.courierOrderId)),
    );
    return {
      status: mapUrbaneBoltStatus(response.status),
      rawRequest: { shipment_id: input.courierOrderId },
      rawResponse: response,
    };
  }
}

registerCourier("urbanebolt", () => new UrbaneBoltAdapter());

export { UrbaneBoltAdapter };
