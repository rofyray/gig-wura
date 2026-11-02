import { ghana_region } from "./enums";
export const regions = ghana_region.map((value) => ({
  value,
  labelKey: `common.region.${value}`,
}));
