import { STORAGE_KEY_RESTORE_CHOICE } from "../config";
import { reportRecoverableError } from "../core/diagnostics";
import { createReportedStorage } from "./reported";
import { isObjectRecord, reasoningScope } from "./reasoning-memory";

const choiceStore = createReportedStorage("localStorage", (failure) => {
  reportRecoverableError(
    failure.operation === "write" ? "save restore choice" : "load restore choice",
    failure.error,
  );
});

export type RestoreChoice = "reasoning" | "tools";
type RestoreChoiceMemory = Record<string, RestoreChoice>;

function loadRestoreChoices(): RestoreChoiceMemory {
  try {
    const raw = choiceStore.read(STORAGE_KEY_RESTORE_CHOICE);
    const parsed: unknown = raw === null || raw === "" ? {} : JSON.parse(raw);
    if (!isObjectRecord(parsed)) return {};
    const choices: RestoreChoiceMemory = {};
    for (const [scope, choice] of Object.entries(parsed)) {
      if (choice === "reasoning" || choice === "tools") choices[scope] = choice;
    }
    return choices;
  } catch (error: unknown) {
    reportRecoverableError("load restore choice", error);
    return {};
  }
}

export function readRestoreChoice(): RestoreChoice | null {
  const choices = loadRestoreChoices();
  return choices[reasoningScope()] ?? choices[location.hostname] ?? null;
}

export function writeRestoreChoice(choice: RestoreChoice): void {
  const choices = loadRestoreChoices();
  const scope = reasoningScope();
  choices[scope] = choice;
  if (scope !== location.hostname) delete choices[location.hostname];
  choiceStore.writeJson(STORAGE_KEY_RESTORE_CHOICE, choices);
}

export function canRestoreChoice(choice: RestoreChoice): boolean {
  const latest = readRestoreChoice();
  return latest === null || latest === choice;
}
