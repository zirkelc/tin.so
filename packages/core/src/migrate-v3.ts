import { DEFAULT_LAYER_POSITION } from "./spec.ts";

// The path of a spec schema URL of version 2
const SCHEMA_V2 = /\/schema\/v2\.json$/;

/**
 * A text or an image of version 2 in version 3. A layer without a fixed place gets the place of
 * its row and its alignment, such as "bottom-right", and no position at the default place. Version 3 places it at that edge of the image,
 * not next to the windows. The offset goes away, so the layer gets the default margin. A text
 * keeps its alignment only with a fixed place, where it aligns the lines; elsewhere the side of
 * the place aligns them.
 */
function layerToV3(layer: Record<string, unknown>): Record<string, unknown> {
  const {
    position,
    align,
    offset: _offset,
    ...rest
  } = layer as Record<string, unknown> & {
    position?: string;
    align?: string;
  };
  if (rest.x !== undefined || rest.y !== undefined)
    return layer.type === "text" && align !== undefined ? { ...rest, align } : rest;
  const place = `${position ?? "top"}-${align ?? "center"}`;
  return place === DEFAULT_LAYER_POSITION ? rest : { ...rest, position: place };
}

/**
 * Changes a valid spec of version 2 into version 3. The background, its picture and its opacity go
 * into one object, and the texts and images get a place of version 3. Keys of other tools stay.
 */
export function v2ToV3(input: Record<string, unknown>): Record<string, unknown> {
  const {
    v: _version,
    $schema,
    background,
    backgroundImage,
    backgroundOpacity,
    layers,
    ...rest
  } = input;
  const fields = { color: background, image: backgroundImage, opacity: backgroundOpacity };
  const set = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
  return {
    ...(typeof $schema === "string" && { $schema: $schema.replace(SCHEMA_V2, "/schema/v3.json") }),
    v: 3,
    ...rest,
    ...(Object.keys(set).length > 0 && { background: set }),
    layers: (layers as Array<Record<string, unknown>>).map((layer) =>
      layer.type === "window" ? layer : layerToV3(layer),
    ),
  };
}
