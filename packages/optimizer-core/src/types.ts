export type BunnyParamValue = string | number | boolean;

export type BunnyGravity =
  | 'center'
  | 'north'
  | 'south'
  | 'east'
  | 'west'
  | 'northeast'
  | 'northwest'
  | 'southeast'
  | 'southwest';

export type BunnyFormat = 'webp' | 'avif' | 'jpeg' | 'png' | 'gif';

/** @see https://bunny.net/docs/optimizer/dynamic-images */
export interface BunnyParams<Class extends string = string> {
  width?: number;
  /** With `width`, the image fits inside both. */
  height?: number;
  /** `resampling` allows enlarging, up to 24 megapixels. */
  upscaling?: 'off' | 'resampling';
  /** `width,height`, or `width,height,x,y` from the top left. Applied before resizing. */
  crop?: `${number},${number}` | `${number},${number},${number},${number}`;
  crop_gravity?: BunnyGravity;
  aspect_ratio?: `${number}:${number}`;
  /** `width,height,x,y`, with `x` and `y` in pixels or from 0 to 1. */
  focus_crop?: string;
  /** `true`, or `width,height` centred on detected faces. */
  face_crop?: boolean | `${number},${number}`;
  /** 1 to 100. The integrations clamp `quality` to this range. */
  quality?: number;
  format?: BunnyFormat;
  sharpen?: boolean;
  /** 0 to 100. */
  blur?: number;
  /** -100 to 100. */
  brightness?: number;
  /** -100 to 100. */
  gamma?: number;
  /** -100 (greyscale) to 100. */
  saturation?: number;
  /** 0 to 100. */
  hue?: number;
  /** -100 to 100. */
  contrast?: number;
  /** Hex without `#`, e.g. `aaffff`. */
  tint?: string;
  /** 0 to 100. */
  sepia?: number;
  /** Mirrors vertically. */
  flip?: boolean;
  /** Mirrors horizontally. */
  flop?: boolean;
  /** Degrees clockwise. */
  rotate?: -270 | -180 | -90 | 0 | 90 | 180 | 270;
  class?: Class;
  [param: string]: BunnyParamValue | undefined;
}
