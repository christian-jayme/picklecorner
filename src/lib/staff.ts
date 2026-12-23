/** Staff roles and what each one can open. Used by the server checks and the menu alike. */
export type Role = "owner" | "front_desk"; // owner covers managers too: same access

export interface Staff {
  id: string;
  name: string;
  email: string;
  role: Role;
}

/** What a staff action sends back: nothing when it worked. */
export type Result = { error?: string };

export interface StaffAccount extends Staff {
  active: boolean;
}

export const ROLES: Record<Role, { label: string; home: string; can: string }> = {
  owner: { label: "Owner / Manager", home: "/admin", can: "Everything, including staff accounts" },
  front_desk: { label: "Front desk", home: "/admin/desk", can: "Check-ins, walk-ins and the booking board" },
};

const ALL: Role[] = ["owner", "front_desk"];
const OWNER: Role[] = ["owner"];

export const PAGES = {
  "/admin": OWNER,
  "/admin/desk": ALL,
  "/admin/bookings": ALL,
  "/admin/reports": OWNER,
  "/admin/pricing": OWNER,
  "/admin/promotions": OWNER,
  "/admin/content": OWNER,
  "/admin/staff": OWNER,
  "/admin/account": ALL,
} satisfies Record<string, Role[]>;
export type StaffPage = keyof typeof PAGES;

export const isRole = (v: unknown): v is Role => typeof v === "string" && Object.hasOwn(ROLES, v);

/** Pages missing from the list are closed to everyone. */
export const canOpen = (role: Role, path: string) => Object.hasOwn(PAGES, path) && (PAGES[path as StaffPage] as Role[]).includes(role);
