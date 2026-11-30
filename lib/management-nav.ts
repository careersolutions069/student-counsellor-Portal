import type { NavItem } from "@/components/shell";
/** Sidebar for management pages outside the main dashboard (Calling desk, Daily Reports, Analytics). */
export function managementNav(role: "owner" | "centre_head", current: "analytics" | "daily" | "calling"): NavItem[] {
  const base = role === "owner" ? "/owner" : "/branch";
  const tab = (key: string, label: string): NavItem => ({ href: `${base}?tab=${key}&page=1`, label, current: false });
  return [
    tab("students", "Students & Enquiries"),
    tab("staff", role === "owner" ? "Staff" : "Branch Staff"),
    tab("appointments", "F2F Appointments"),
    ...(role === "owner"
      ? [tab("branches", "Branches"), tab("reports", "Conversion & Revenue Reports")]
      : [{ href: "/branch/calling", label: "Calling desk", current: current === "calling" }]),
    tab("history", "Student Transfers"),
    { href: "/calling-report", label: "Daily Reports", current: current === "daily" },
    { href: "/analytics", label: "Analytics", current: current === "analytics" },
  ];
}
