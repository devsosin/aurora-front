export declare const KOGL_1: string;
export declare function isKogl(title: string): boolean;
export declare function koglFile(choice: { file: string; licence?: string; author?: string }): {
  title: string;
  source: string;
  thumb: string;
  author: string;
  licence: string;
};
export declare function byPlaceId<T>(
  choices: Record<string, T>,
  ids: Record<string, number>,
): { known: Record<string, T>; waiting: string[] };
export declare function checkWidth(file: string, original: Uint8Array): Promise<void>;
export declare function encode(
  folder: string,
  id: string,
  original: Uint8Array,
  crop?: number[],
  smallCrop?: number[],
): Promise<void>;
