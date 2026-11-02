import { DomainError } from "../errors";
export function machine<const S extends string>(
  name: string,
  transitions: Readonly<Record<S, readonly S[]>>,
) {
  const canTransition = (from: S, to: S) => transitions[from].includes(to);
  const assertTransition = (from: S, to: S): void => {
    if (!canTransition(from, to))
      throw new DomainError("ILLEGAL_TRANSITION", { machine: name, from, to });
  };
  return { transitions, canTransition, assertTransition };
}
