import type { ServiceItem } from "@hsin19/content";
import type { ServiceHealth } from "../contracts/dashboard.ts";

export interface HealthProbe {
    checkAll(services: ServiceItem[]): Promise<Record<string, ServiceHealth>>;
}

/**
 * v1 static-safe probe: reports scope availability without triggering browser CORS errors.
 * Swap with a Cloudflare Workers or Homelab Hono /api/health endpoint when backend is added.
 */
export class StaticHealthProbe implements HealthProbe {
    async checkAll(services: ServiceItem[]): Promise<Record<string, ServiceHealth>> {
        const checkedAt = new Date().toISOString();
        const result: Record<string, ServiceHealth> = {};

        for (const service of services) {
            if (service.scope === "homelab") {
                result[service.id] = {
                    serviceId: service.id,
                    scope: service.scope,
                    state: "standby",
                    label: "HOMELAB · TUNNEL",
                    checkedAt,
                };
            } else if (service.scope === "edge") {
                result[service.id] = {
                    serviceId: service.id,
                    scope: service.scope,
                    state: "ready",
                    label: "CF EDGE",
                    checkedAt,
                };
            } else {
                result[service.id] = {
                    serviceId: service.id,
                    scope: service.scope,
                    state: "ready",
                    label: "PUBLIC",
                    checkedAt,
                };
            }
        }

        return result;
    }
}

export const healthProbe: HealthProbe = new StaticHealthProbe();
