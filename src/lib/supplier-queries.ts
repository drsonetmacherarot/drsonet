import { queryOptions } from "@tanstack/react-query";
import { listHiddenSuppliers, listSavedSuppliers } from "./suppliers.functions";

/** Keys of suppliers the owner deleted from সাপ্লাইয়ার খতিয়ান. */
export const hiddenSuppliersOptions = queryOptions({
  queryKey: ["hidden-suppliers"],
  queryFn: () => listHiddenSuppliers(),
});

/** Suppliers kept by name after the owner's reset. */
export const savedSuppliersOptions = queryOptions({
  queryKey: ["saved-suppliers"],
  queryFn: () => listSavedSuppliers(),
});
