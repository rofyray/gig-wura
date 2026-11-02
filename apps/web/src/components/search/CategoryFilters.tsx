"use client";
import { useState } from "react";
type Option = { value: string; label: string };
export function CategoryFilters({
  initialCategory,
  initialSub,
  categories,
  subcategories,
  categoryLabel,
  subLabel,
  anyLabel,
}: {
  initialCategory: string;
  initialSub: string;
  categories: Option[];
  subcategories: (Option & { category: string })[];
  categoryLabel: string;
  subLabel: string;
  anyLabel: string;
}) {
  const [category, setCategory] = useState(initialCategory);
  const [sub, setSub] = useState(initialSub);
  return (
    <>
      <div className="dis-field">
        <label htmlFor="filter-category">{categoryLabel}</label>
        <select
          id="filter-category"
          name="category"
          value={category}
          onChange={(event) => {
            setCategory(event.target.value);
            setSub("");
          }}
        >
          <option value="">{anyLabel}</option>
          {categories.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="dis-field">
        <label htmlFor="filter-sub">{subLabel}</label>
        <select
          id="filter-sub"
          name="sub"
          value={sub}
          onChange={(event) => setSub(event.target.value)}
        >
          <option value="">{anyLabel}</option>
          {subcategories
            .filter((option) => !category || option.category === category)
            .map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
        </select>
      </div>
    </>
  );
}
