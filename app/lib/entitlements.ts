export type Plan = "none" | "basic" | "pro" | "elite";

export type Entitlements = {
  maxSubscriptions: number;
  maxProfiles: number;
  canExportCsv: boolean;
  canExportIcs: boolean;
  canViewInsights: boolean;
  canPaymentsHistory: boolean;
  canRules: boolean;
};

export function planLabel(plan: Plan) {
  if (plan === "basic") return "Basic";
  if (plan === "pro") return "Pro";
  if (plan === "elite") return "Elite";
  return "Brak";
}

export function getEntitlements(plan: Plan): Entitlements {
  if (plan === "elite") {
    return {
      maxSubscriptions: Number.POSITIVE_INFINITY,
      maxProfiles: 10,
      canExportCsv: true,
      canExportIcs: true,
      canViewInsights: true,
      canPaymentsHistory: true,
      canRules: true,
    };
  }

  if (plan === "pro") {
    return {
      maxSubscriptions: Number.POSITIVE_INFINITY,
      maxProfiles: 5,
      canExportCsv: true,
      canExportIcs: true,
      canViewInsights: true,
      canPaymentsHistory: true,
      canRules: false,
    };
  }

  if (plan === "basic") {
    return {
      maxSubscriptions: 20,
      maxProfiles: 1,
      canExportCsv: true,
      canExportIcs: false,
      canViewInsights: false,
      canPaymentsHistory: false,
      canRules: false,
    };
  }

  return {
    maxSubscriptions: 0,
    maxProfiles: 0,
    canExportCsv: false,
    canExportIcs: false,
    canViewInsights: false,
    canPaymentsHistory: false,
    canRules: false,
  };
}
