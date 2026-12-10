/**
 * A category as the screens pass it around. The field to pick one is
 * `CategorySelect` / `CategoryMultiSelect` in `./category-select`.
 */
export interface CategoryOption {
  id: string;
  name: string;
  color: string | null;
}
