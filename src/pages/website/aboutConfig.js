
export const sections = [
  "Page Banner",
  "Company Overview",
  "Vision & Mission",
  "Management Team",
  "Company Statistics",
  "Why Choose Us",
  "Achievements & Certificates",
  "Our Ventures",
  "Call to Action",
];

export const defaults = {
  Heading: "Building Dreams.",

  "Highlighted Text": "Creating Landmarks.",

  Description:
    "Your journey towards owning your dream property starts here.",

  "Banner image URL": "",

  "Company image URL": "/images/about-company.jpg",

  Introduction:
    "R Dream Infra Developers focuses on residential plotted developments, helping customers find land for their future homes and long-term goals.\n\nWe believe that owning a property is more than purchasing land. It is an important step towards building a future for you and your family.\n\nOur approach focuses on transparency, customer satisfaction and thoughtful development, making the property selection journey simpler and more convenient.",

  History: "",

  Mission:
    "To make property ownership simple, accessible and transparent by helping customers discover residential plots that suit their needs and future goals.",

  Vision:
    "To create thoughtfully developed spaces for future generations and build lasting relationships through customer-focused property development.",

  "Why choose us":
    "Our approach to your property ownership journey.",

  Team: "",
  Statistics: "",
  Achievements: "",
  Certificates: "",

  team: [],

  statistics: [],

  awards: [],

  values: [
    {
      id: "1",
      icon: "ShieldCheck",
      title: "Transparency",
      description:
        "Clear property information and a straightforward buying process.",
    },
    {
      id: "2",
      icon: "MapPin",
      title: "Thoughtful Locations",
      description:
        "Residential plotted developments for your future plans.",
    },
    {
      id: "3",
      icon: "Handshake",
      title: "Customer Trust",
      description:
        "Building lasting relationships through honest communication.",
    },
    {
      id: "4",
      icon: "Headset",
      title: "Customer Support",
      description:
        "Guidance throughout your property selection and booking journey.",
    },
  ],

  order: sections,

  visibility: {},
};

// Load and normalize About Us configuration

export function config(raw = {}) {
  const d = {
    ...defaults,
    ...raw,
  };

  // Ensure all editable collections are arrays

  for (const k of [
    "team",
    "statistics",
    "awards",
    "values",
  ]) {
    if (!Array.isArray(d[k])) {
      d[k] = defaults[k];
    }
  }

  // Preserve section ordering

  d.order = [
    ...new Set([
      ...(Array.isArray(d.order) ? d.order : []),
      ...sections,
    ]),
  ].filter((x) => sections.includes(x));

  // Section visibility settings

  d.visibility = d.visibility || {};

  return d;
}

// Validate uploaded and manually entered media URLs

export const safeUrl = (x) =>
  typeof x === "string" &&
  /^(https:\/\/[^\s]+|\/images\/[^\s]+)$/.test(x)
    ? x
    : "";
