// Typed by hand the way client-preset types a document, so the tests need no
// document under src/ that would ship in src/gql/.
export type OkQuery = { ok: boolean };
export type OkQueryVariables = { [key: string]: never };
export type EchoQuery = { echo: string };
export type EchoQueryVariables = { word: string };

export type Captured = { url: string; headers: Headers; body: unknown };

// What an address field does when it is left, written once for every form that asks for one. The address's own shape
// is tests/lib/email-address.test.ts's; this is each form's wiring of it. Each form's test keeps its submit behaviour.

export interface AddressForm {
  render: () => void;
  field: () => HTMLElement;
}

export interface Sent {
  contentType: string | null;
  body: unknown;
}

export type Values = { name: string; description: string };

/** The measured widths a use-measured-fit test stands in for layout with. */
export type Natural = { widths: number[] };
