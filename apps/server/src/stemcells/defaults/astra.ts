/** Prefer High for Astra 6.3 only when the available effort choices permit it. */
export function astraEffort(
  family: string,
  choices?: ReadonlyArray<{ readonly reasoningEffort: string }>,
) {
  return family === "gpt-6.3-astra" &&
    (choices === undefined || choices.some((choice) => choice.reasoningEffort === "high"))
    ? "high"
    : undefined;
}
