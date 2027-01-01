export interface AccountNavItem {
  href: string;
  labelKey: "myDay" | "myOverview" | "myNotifications" | "myProfile" | "mySettings";
}

// Behind the picture in the header (#1115): what the ☰ menu had under Mitt
// GoodTribes, in the same words (Nav in messages).
export const ACCOUNT_NAV_ITEMS: AccountNavItem[] = [
  { href: "/my-goodtribes", labelKey: "myDay" },
  { href: "/my-goodtribes?tab=overview", labelKey: "myOverview" },
  { href: "/notifications", labelKey: "myNotifications" },
  { href: "/profile", labelKey: "myProfile" },
  { href: "/settings", labelKey: "mySettings" },
];
