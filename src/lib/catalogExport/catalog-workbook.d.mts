export const PRODUCT_COLUMNS:string[];
export const VARIANT_COLUMNS:string[];
export const INSTRUCTIONS:string[][];
export function makeWorkbook(products?:Record<string,unknown>[],variants?:Record<string,unknown>[]):Uint8Array<ArrayBuffer>;
export function readWorkbook(buffer:ArrayBuffer):Promise<unknown>;
