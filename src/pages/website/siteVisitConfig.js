
export const defaults = {
  enabled: true,

  maxVisitors: 10,

  pickups: [
    "Vijayawada Bus Stand - Opposite E Three",
    "Varadhi",
    "R Dream Office",
  ].map((value) => ({
    value,
    enabled: true,
  })),

  days: [0, 1, 2, 3, 4, 5, 6],

  holidays: [],

  times: Array.from(
    { length: 9 },
    (_, i) => ({
      value:
        String(i + 9).padStart(2, "0") + ":00",
      enabled: true,
    })
  ),

  ventures: [
    "Totaravulapadu",
    "Gudimetla",
    "Konyapalem",
  ].map((value) => ({
    value,
    enabled: true,
  })),

  instructions: "",

  declaration:
    "I confirm that the information provided is correct and agree to be contacted by R Dream Infra Developers regarding my site visit request. I understand that my visit is subject to confirmation.",

  message:
    "Dear {name},\n" +
    "Your site visit with R Dream Infra Developers is confirmed.\n" +
    "Venture: {venture}\n" +
    "Date: {date}\n" +
    "Time: {time}\n" +
    "Pickup: {pickup}\n" +
    "Visitors: {visitors}\n" +
    "Thank you.",
};

// Load saved settings with default values
export function settings(data = {}) {
  return {
    ...defaults,

    ...(data.config || {}),

    ...(!data.config
      ? {
          enabled: !/^(false|no|off|disabled)$/i.test(
            String(data["Accept requests"])
          ),

          maxVisitors: Math.max(
            1,
            Math.min(
              10,
              Number.parseInt(
                data["Maximum visitors"],
                10
              ) || 10
            )
          ),

          instructions:
            data["Booking instructions"] ||
            defaults.instructions,

          declaration:
            data["Customer declaration"] ||
            defaults.declaration,

          message:
            data["Confirmation message"] ||
            defaults.message,
        }
      : {}),
  };
}

// Return only enabled options
export const active = (rows) =>
  rows
    .filter((x) => x.enabled)
    .map((x) => x.value);

// Check whether the selected date is allowed
export function allowedDate(date, s) {
  return (
    !!date &&
    s.days.includes(
      new Date(
        date + "T00:00:00Z"
      ).getUTCDay()
    ) &&
    !s.holidays.includes(date)
  );
}
