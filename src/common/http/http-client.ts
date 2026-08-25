import axios, { AxiosInstance } from "axios";

export function createHttpClient(opts: { baseURL: string; timeoutMs: number }): AxiosInstance {
  return axios.create({
    baseURL: opts.baseURL,
    timeout: opts.timeoutMs,
  });
}
