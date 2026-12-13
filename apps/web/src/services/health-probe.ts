import {
    describeServiceScope,
    type ServiceItem,
} from "@hsin19/content";
import type { ServiceHealth } from "../contracts/dashboard.ts";

export interface HealthProbe {
    checkAll(services: ServiceItem[]): Promise<Record<string, ServiceHealth>>;
}

/**
 * v1 static-safe probe: reports scope availability without triggering browser CORS errors.
 * Used as fallback when the Worker /api/telemetry/overview endpoint is unavailable locally.
 */
export class StaticHealthProbe implements HealthProbe {
    async checkAll(services: ServiceItem[]): Promise<Record<string, ServiceHealth>> {
        const checkedAt = new Date().toISOString();
        const result: Record<string, ServiceHealth> = {};

        for (const service of services) {
            const baseline = describeServiceScope(service.scope);
            result[service.id] = {
                serviceId: service.id,
                scope: service.scope,
                state: baseline.state,
                label: baseline.label,
                checkedAt,
            };
        }

        return result;
    }
}

export const healthProbe: HealthProbe = new StaticHealthProbe();
