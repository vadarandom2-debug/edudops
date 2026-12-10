// Details for the Privacy Policy and Terms of Use (India).
// Anything still in [square brackets] shows a "draft" warning on both pages until it's filled in.
export const OPERATOR = {
  name: "Shiva B", // runs EduDops (the "Data Fiduciary")
  email: "shivadevops5279@gmail.com",
  city: "Chittoor, Andhra Pradesh", // courts here have jurisdiction under the Terms
};

// Grievance Officer (IT Rules 2011, Rule 5(9); DPDP Act 2023, s. 8(10) and s. 13).
export const GRIEVANCE = {
  name: "Shiva B",
  email: "shivadevops5279@gmail.com",
};

export const LEGAL_UPDATED = "10 December 2026";

export const legalIsDraft = [...Object.values(OPERATOR), ...Object.values(GRIEVANCE)].some((v) => v.startsWith("["));
