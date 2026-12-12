// The parts of the API contract the website uses.

export type Persona = { id: string; name: string };
export type Options = {
  personas: Persona[];
  default_persona: string;
  features: { google: boolean; save_to_vault: boolean };
};
export type Session = { signed_in: boolean; google_connected: boolean };
