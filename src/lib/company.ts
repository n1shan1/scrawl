export const COMPANY = {
  name: "Harrow & Pike Roofing",
  phone: "(614) 555-0142",
  email: "office@example.com",
  address: "Columbus, OH",
  timeZone: "America/New_York",
};

/** Today where the business is, as YYYY-MM-DD. */
export const businessToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: COMPANY.timeZone }).format(now);

/** For a plain date such as "2026-12-23". */
export const formatDay = (day: string) =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** For a moment in time, shown in the business's time zone. */
export const formatMoment = (time: string) =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: COMPANY.timeZone }).format(new Date(time));
