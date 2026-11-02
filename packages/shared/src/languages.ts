import { language_code } from "./enums";
export const languages = language_code.map((value) => ({
  value,
  labelKey: `common.language.${value}`,
}));
