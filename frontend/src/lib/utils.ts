import { ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number | null | undefined, currency: string = "INR"): string {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  if (currency === "INR") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(safe);
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatKWh(units: number | null | undefined): string {
  const num = Number(units);
  const safe = Number.isFinite(num) ? num : 0;
  return `${safe.toLocaleString("en-IN", { maximumFractionDigits: 1 })} kWh`;
}
