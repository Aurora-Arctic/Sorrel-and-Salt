export type Input = Record<string, unknown>;

export interface CreateVariables {
  input: Input;
}

export interface UpdateVariables {
  id: string;
  input: Input;
}

export interface ShownVariables {
  id: string;
  shown: boolean;
}
