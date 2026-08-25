import type { AxiosInstance } from "axios";
import axios from "axios";
import { createHttpClient } from "../../common/http/http-client";
import { CourierAuthError, CourierClientError, CourierServerError, CourierTimeoutError } from "../errors";
import type {
  UrbaneBoltAuthResponse,
  UrbaneBoltCancelResponse,
  UrbaneBoltCreateShipmentRequest,
  UrbaneBoltCreateShipmentResponse,
  UrbaneBoltTrackResponse,
} from "./urbanebolt.types";

const PARTNER = "urbanebolt";

/// Thin HTTP wrapper — raw request/response only, no business logic. Every
/// method throws one of the four typed courier errors so callers never
/// touch axios error shapes directly.
///
/// TODO: confirm exact endpoint paths and auth mechanism (bearer token vs.
/// API-key header vs. HMAC signing) against the real UrbaneBolt UAT docs —
/// paths below are placeholders.
export class UrbaneBoltClient {
  private http: AxiosInstance;

  constructor(
    private opts: { baseUrl: string; apiKey: string; apiSecret?: string; timeoutMs: number },
  ) {
    this.http = createHttpClient({ baseURL: opts.baseUrl, timeoutMs: opts.timeoutMs });
  }

  private handleError(err: unknown): never {
    if (axios.isAxiosError(err)) {
      if (err.code === "ECONNABORTED" || err.code === "ETIMEDOUT") {
        throw new CourierTimeoutError(PARTNER, "UrbaneBolt request timed out", err);
      }
      const status = err.response?.status;
      if (status === 401 || status === 403) {
        throw new CourierAuthError(PARTNER, "UrbaneBolt authentication failed", err);
      }
      if (status !== undefined && status >= 500) {
        throw new CourierServerError(PARTNER, `UrbaneBolt server error (${status})`, err);
      }
      if (status !== undefined && status >= 400) {
        throw new CourierClientError(
          PARTNER,
          "UrbaneBolt rejected the request",
          JSON.stringify(err.response?.data),
          err,
        );
      }
      throw new CourierTimeoutError(PARTNER, "UrbaneBolt network error", err);
    }
    throw new CourierServerError(PARTNER, "Unexpected UrbaneBolt client error", err);
  }

  async authenticate(): Promise<UrbaneBoltAuthResponse> {
    try {
      const res = await this.http.post<UrbaneBoltAuthResponse>("/auth/token", {
        api_key: this.opts.apiKey,
        api_secret: this.opts.apiSecret,
      });
      return res.data;
    } catch (err) {
      this.handleError(err);
    }
  }

  async createShipment(
    token: string,
    payload: UrbaneBoltCreateShipmentRequest,
  ): Promise<UrbaneBoltCreateShipmentResponse> {
    try {
      const res = await this.http.post<UrbaneBoltCreateShipmentResponse>("/shipments", payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    } catch (err) {
      this.handleError(err);
    }
  }

  async trackShipment(token: string, shipmentId: string): Promise<UrbaneBoltTrackResponse> {
    try {
      const res = await this.http.get<UrbaneBoltTrackResponse>(`/shipments/${shipmentId}/track`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    } catch (err) {
      this.handleError(err);
    }
  }

  async cancelShipment(token: string, shipmentId: string): Promise<UrbaneBoltCancelResponse> {
    try {
      const res = await this.http.post<UrbaneBoltCancelResponse>(
        `/shipments/${shipmentId}/cancel`,
        {},
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data;
    } catch (err) {
      this.handleError(err);
    }
  }
}
