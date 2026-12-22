/** A steady number between 0 and 1 for a place and a purpose, so that a picture falls the same way every time it is drawn. */
export const hash = (a: number, b: number, k: number) => { let h = (a * 374761393 + b * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; h ^= h >>> 16; return ((h >>> 0) % 10000) / 10000; };
