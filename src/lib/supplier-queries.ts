import { queryOptions } from "@tanstack/react-query";
import { listHiddenSuppliers } from "./suppliers.functions";

/** Keys of suppliers the owner deleted from সাপ্লাইয়ার খতিয়ান. */
export const hiddenSuppliersOptions = queryOptions({
  queryKey: ["hidden-suppliers"],
  queryFn: () => listHiddenSuppliers(),
});
