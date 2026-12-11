// The path of a spec schema URL of version 1
const SCHEMA_V1 = /\/schema\/v1\.json$/;

type Kind = "window" | "image" | "text";

// The default padding of version 1, which a window with only x or only y has as its other edge
const V1_PADDING = 64;

// The layer order of version 1 for a layer without z
const KIND_Z: Record<Kind, number> = { window: 0, image: 1, text: 2 };

type Item = { kind: Kind; index: number; layer: Record<string, unknown> };

/**
 * The group of layers whose order in version 1 is a place in the layout and not only a paint order:
 * the windows that follow direction and gap, and the texts and images of each stack above or below
 * the windows. Layers with x or y have a fixed place and no group.
 */
function flowGroup(item: Item): string | undefined {
  if (item.layer.x !== undefined || item.layer.y !== undefined) return undefined;
  if (item.kind === "window") return "flow";
  return `stack-${(item.layer.position as string | undefined) ?? "top"}`;
}

/**
 * Changes a valid spec of version 1 into version 2. The windows, images and texts go into one list
 * of layers, in the order that version 1 paints them by z. In version 2, the order of the list is
 * also the order of the windows that follow direction and gap, and of the stacks of texts and
 * images. So the members of each such group keep their order of version 1 in the places that the
 * group has in the list. These layers do not overlap each other, so only their order to the layers
 * with a fixed place can change, and only when a z of version 1 put them between those layers.
 * Keys of other tools stay.
 */
export function v1ToV2(input: Record<string, unknown>): Record<string, unknown> {
  const { v: _version, $schema, windows, images, texts, ...rest } = input;
  const list = (value: unknown) => (value ?? []) as Array<Record<string, unknown>>;
  // The order of version 1 for layers with the same z: the windows, the images, then the texts
  const items: Array<Item> = [
    ...list(windows).map((layer, index) => ({ kind: "window" as const, index, layer })),
    ...list(images).map((layer, index) => ({ kind: "image" as const, index, layer })),
    ...list(texts).map((layer, index) => ({ kind: "text" as const, index, layer })),
  ];
  const z = (item: Item) => (item.layer.z as number | undefined) ?? KIND_Z[item.kind];
  const painted = items.toSorted((a, b) => z(a) - z(b));

  for (const group of new Set(items.map(flowGroup))) {
    if (group === undefined) continue;
    const members = items.filter((item) => flowGroup(item) === group);
    const places = painted.flatMap((item, place) => (flowGroup(item) === group ? [place] : []));
    places.forEach((place, i) => (painted[place] = members[i]!));
  }

  // Version 2 needs both x and y. A missing one gets the value that version 1 gave it.
  const layers = painted.map(({ kind, layer }) => {
    const { z: _z, ...fields } = layer;
    if (fields.x === undefined && fields.y === undefined) return { type: kind, ...fields };
    const missing = kind === "window" ? ((rest.padding as number | undefined) ?? V1_PADDING) : 0;
    return { type: kind, ...fields, x: fields.x ?? missing, y: fields.y ?? missing };
  });
  return {
    ...(typeof $schema === "string" && { $schema: $schema.replace(SCHEMA_V1, "/schema/v2.json") }),
    v: 2,
    ...rest,
    layers,
  };
}
